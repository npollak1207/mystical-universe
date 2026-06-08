import Foundation
import Supabase

/// Client for the web app's thin server endpoints (`/api/m/*`) that wrap
/// secret-bearing services: TMDB, GIFs, YouTube import, AI assist, push.
/// Every request carries the user's Supabase access token as a Bearer.
enum WebAPI {
    struct APIError: Error { let message: String }

    /// Shared session with sane timeouts. `waitsForConnectivity` lets a request
    /// park (briefly) instead of failing instantly when the network is flaky.
    private static let session: URLSession = {
        let config = URLSessionConfiguration.default
        config.timeoutIntervalForRequest = 15
        config.timeoutIntervalForResource = 30
        config.waitsForConnectivity = true
        return URLSession(configuration: config)
    }()

    private static let maxRetries = 3

    /// Returns a valid access token, attempting a session refresh before giving
    /// up. `auth.session` already refreshes when expired, but on a transient
    /// failure (or a session that's just been invalidated) we explicitly try
    /// `refreshSession()` once more before reporting "not signed in".
    private static func accessToken(forceRefresh: Bool = false) async -> String? {
        if !forceRefresh, let token = try? await Supa.client.auth.session.accessToken {
            return token
        }
        if let refreshed = try? await Supa.client.auth.refreshSession() {
            return refreshed.accessToken
        }
        return nil
    }

    /// Build the request URL. The `path` may already contain a query string
    /// (built via `URLComponents` at the call site), so we assemble against the
    /// base by string — `URL.appendingPathComponent` percent-escapes "?" and
    /// breaks routing.
    private static func makeURL(_ path: String) -> URL? {
        let base = Config.apiBaseURL.absoluteString.hasSuffix("/")
            ? String(Config.apiBaseURL.absoluteString.dropLast())
            : Config.apiBaseURL.absoluteString
        return URL(string: "\(base)/\(path)")
    }

    /// Append percent-encoded query items to a path. Keeps query construction
    /// out of string interpolation so special characters (spaces, `&`, `+`,
    /// unicode) are encoded correctly.
    private static func pathWithQuery(_ path: String, _ items: [URLQueryItem]) -> String {
        var components = URLComponents()
        components.queryItems = items
        let qs = components.percentEncodedQuery ?? ""
        return qs.isEmpty ? path : "\(path)?\(qs)"
    }

    private static func request(_ path: String, method: String = "GET", body: Encodable? = nil) async throws -> Data {
        guard let url = makeURL(path) else { throw APIError(message: "Bad URL.") }
        // Encode the body once; reused across retries.
        let encodedBody: Data? = try body.map { try JSONEncoder().encode(AnyEncodable($0)) }

        var attempt = 0
        var didRefreshFor401 = false
        var lastError: Error = APIError(message: "Request failed.")

        while attempt < maxRetries {
            attempt += 1

            guard let token = await accessToken() else { throw APIError(message: "Not signed in.") }
            var req = URLRequest(url: url)
            req.httpMethod = method
            req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
            if let encodedBody {
                req.setValue("application/json", forHTTPHeaderField: "Content-Type")
                req.httpBody = encodedBody
            }

            do {
                let (data, response) = try await session.data(for: req)
                guard let http = response as? HTTPURLResponse else {
                    throw APIError(message: "Bad response.")
                }
                let status = http.statusCode

                if (200..<300).contains(status) { return data }

                // 401: try one token refresh + retry before failing.
                if status == 401, !didRefreshFor401 {
                    didRefreshFor401 = true
                    _ = await accessToken(forceRefresh: true)
                    continue
                }

                // Other 4xx are client errors — not retryable.
                if (400..<500).contains(status) {
                    let msg = (try? JSONDecoder().decode([String: String].self, from: data))?["error"] ?? "Request failed."
                    throw APIError(message: msg)
                }

                // 5xx: server error — retry with backoff.
                let msg = (try? JSONDecoder().decode([String: String].self, from: data))?["error"] ?? "Server error."
                lastError = APIError(message: msg)
                if attempt < maxRetries { try? await backoff(attempt: attempt) }
                continue
            } catch let error as APIError {
                // Already-classified (e.g. 4xx) — propagate without retrying.
                throw error
            } catch {
                // Network/transport error (timeout, connection lost, etc.) — retry.
                if Task.isCancelled { throw error }
                lastError = error
                if attempt < maxRetries { try? await backoff(attempt: attempt) }
                continue
            }
        }
        throw lastError
    }

    /// Exponential backoff: ~0.5s, 1s, 2s … with a little jitter.
    private static func backoff(attempt: Int) async throws {
        let base = 0.5 * pow(2.0, Double(attempt - 1))
        let jitter = Double.random(in: 0...0.25)
        try await Task.sleep(nanoseconds: UInt64((base + jitter) * 1_000_000_000))
    }

    // MARK: TMDB

    static func tmdbSearch(query: String = "", tab: String = "trending") async throws -> [TmdbResult] {
        let items: [URLQueryItem] = query.isEmpty ? [.init(name: "tab", value: tab)] : [.init(name: "q", value: query)]
        let path = pathWithQuery("api/m/tmdb/search", items)
        struct Resp: Decodable { let results: [TmdbResult] }
        return try JSONDecoder().decode(Resp.self, from: try await request(path)).results
    }

    struct ImportedTitle: Decodable { let id: String; let slug: String }

    @discardableResult
    static func tmdbImport(tmdbId: Int, mediaType: String) async throws -> ImportedTitle {
        struct Body: Encodable { let tmdbId: Int; let mediaType: String }
        let data = try await request("api/m/tmdb/import", method: "POST", body: Body(tmdbId: tmdbId, mediaType: mediaType))
        return try JSONDecoder().decode(ImportedTitle.self, from: data)
    }

    // MARK: GIFs

    static func gifSearch(_ query: String) async throws -> [GifHit] {
        let path = pathWithQuery("api/m/gifs", [.init(name: "q", value: query)])
        struct Resp: Decodable { let gifs: [GifHit] }
        return try JSONDecoder().decode(Resp.self, from: try await request(path)).gifs
    }

    // MARK: YouTube import

    @discardableResult
    static func youtubeImport(channelId: String? = nil) async throws -> Int {
        struct Body: Encodable { let channelId: String? }
        struct Resp: Decodable { let created: Int }
        let data = try await request("api/m/youtube-import", method: "POST", body: Body(channelId: channelId))
        return try JSONDecoder().decode(Resp.self, from: data).created
    }

    // MARK: AI assist

    static func aiAssist(task: String, title: String = "", body: String = "", text: String = "") async throws -> String {
        struct Body: Encodable { let task: String; let title: String; let body: String; let text: String }
        struct Resp: Decodable { let result: String }
        let data = try await request("api/m/ai", method: "POST", body: Body(task: task, title: title, body: body, text: text))
        return try JSONDecoder().decode(Resp.self, from: data).result
    }

    // MARK: Push

    static func registerPush(token: String) async {
        struct Body: Encodable { let token: String; let platform: String }
        _ = try? await request("api/m/push/register", method: "POST", body: Body(token: token, platform: "ios"))
    }

    static func unregisterPush(token: String) async {
        let path = pathWithQuery("api/m/push/register", [.init(name: "token", value: token)])
        _ = try? await request(path, method: "DELETE")
    }

    // MARK: Collections (write through the server so the membership sync runs)

    struct SavedCollection: Decodable { let id: String; let slug: String }

    @discardableResult
    static func saveCollection(
        id: UUID?, name: String, description: String?, coverImageURL: String?,
        sortMode: String, maxItems: Int?, rules: CollectionRules?
    ) async throws -> SavedCollection {
        struct Body: Encodable {
            let id: String?; let name: String; let description: String?
            let coverImageUrl: String?; let sortMode: String; let maxItems: Int?
            let rules: CollectionRules?
        }
        let data = try await request("api/m/collections", method: "POST", body: Body(
            id: id?.uuidString, name: name, description: description, coverImageUrl: coverImageURL,
            sortMode: sortMode, maxItems: maxItems, rules: rules))
        return try JSONDecoder().decode(SavedCollection.self, from: data)
    }

    static func deleteCollection(id: UUID) async throws {
        let path = pathWithQuery("api/m/collections", [.init(name: "id", value: id.uuidString)])
        _ = try await request(path, method: "DELETE")
    }

    static func setCollectionOverride(collectionId: UUID, articleId: UUID, mode: String) async throws {
        struct Body: Encodable { let collectionId: String; let articleId: String; let mode: String }
        _ = try await request("api/m/collections/override", method: "POST",
            body: Body(collectionId: collectionId.uuidString, articleId: articleId.uuidString, mode: mode))
    }

    static func pinCollectionBySlug(collectionId: UUID, slug: String) async throws {
        struct Body: Encodable { let collectionId: String; let slug: String }
        _ = try await request("api/m/collections/override", method: "POST",
            body: Body(collectionId: collectionId.uuidString, slug: slug))
    }

    struct RulePreview: Decodable {
        let count: Int
        let sample: [Sample]
        struct Sample: Decodable, Hashable { let title: String; let slug: String }
    }

    static func previewCollectionRules(_ rules: CollectionRules) async throws -> RulePreview {
        let data = try await request("api/m/collections/preview", method: "POST", body: rules)
        return try JSONDecoder().decode(RulePreview.self, from: data)
    }

    static func suggestCollectionRules(
        name: String, description: String,
        categories: [NamedID], tags: [NamedID], titles: [NamedID], authors: [NamedID]
    ) async throws -> CollectionRules {
        struct Body: Encodable {
            let name: String; let description: String
            let categories: [NamedID]; let tags: [NamedID]; let titles: [NamedID]; let authors: [NamedID]
        }
        struct Resp: Decodable { let rules: CollectionRules }
        let data = try await request("api/m/collections/ai-rules", method: "POST",
            body: Body(name: name, description: description, categories: categories, tags: tags, titles: titles, authors: authors))
        return try JSONDecoder().decode(Resp.self, from: data).rules
    }

    // MARK: Servers (privileged create + invite redemption run server-side)

    struct CreatedServer: Decodable { let slug: String }

    @discardableResult
    static func createServer(
        name: String, description: String?, isPublic: Bool,
        iconUrl: String? = nil, template: String = "general", titleId: UUID? = nil
    ) async throws -> CreatedServer {
        struct Body: Encodable {
            let name: String; let description: String?; let isPublic: Bool
            let iconUrl: String?; let template: String; let titleId: String?
        }
        let data = try await request("api/m/servers", method: "POST",
            body: Body(name: name, description: description, isPublic: isPublic,
                       iconUrl: iconUrl, template: template, titleId: titleId?.uuidString))
        return try JSONDecoder().decode(CreatedServer.self, from: data)
    }

    @discardableResult
    static func acceptServerInvite(code: String) async throws -> String {
        struct Body: Encodable { let code: String }
        struct Resp: Decodable { let slug: String }
        let data = try await request("api/m/servers/accept-invite", method: "POST", body: Body(code: code))
        return try JSONDecoder().decode(Resp.self, from: data).slug
    }

    /// Pin/unpin a channel message. Goes server-side because pinning requires
    /// manager rights the message-row RLS (sender-only) doesn't grant.
    static func pinChannelMessage(channelId: UUID, messageId: UUID, pinned: Bool) async throws {
        struct Body: Encodable { let channelId: String; let messageId: String; let pinned: Bool }
        _ = try await request("api/m/channels/pin", method: "POST",
            body: Body(channelId: channelId.uuidString, messageId: messageId.uuidString, pinned: pinned))
    }

    // MARK: Voice (LiveKit token)

    struct VoiceToken: Decodable { let token: String; let url: String }

    static func voiceToken(channelId: UUID) async throws -> VoiceToken {
        struct Body: Encodable { let channelId: String }
        let data = try await request("api/m/livekit/token", method: "POST", body: Body(channelId: channelId.uuidString))
        return try JSONDecoder().decode(VoiceToken.self, from: data)
    }

    // MARK: Calls (CallKit / VoIP)

    static func registerVoipPush(token: String) async {
        struct Body: Encodable { let token: String; let platform: String }
        _ = try? await request("api/m/push/register", method: "POST", body: Body(token: token, platform: "ios-voip"))
    }

    static func callToken(conversationId: UUID) async throws -> VoiceToken {
        struct Body: Encodable { let conversationId: String }
        let data = try await request("api/m/calls/token", method: "POST", body: Body(conversationId: conversationId.uuidString))
        return try JSONDecoder().decode(VoiceToken.self, from: data)
    }

    static func startCall(conversationId: UUID) async throws {
        struct Body: Encodable { let conversationId: String }
        _ = try await request("api/m/calls/start", method: "POST", body: Body(conversationId: conversationId.uuidString))
    }
}

/// TMDB search result (mirrors the web `TmdbResult`).
struct TmdbResult: Codable, Identifiable, Hashable {
    let tmdbId: Int
    let mediaType: String
    let name: String
    let year: Int?
    let posterUrl: String?
    let rating: Double?
    let overview: String
    var id: Int { tmdbId }
}

struct GifHit: Codable, Identifiable, Hashable {
    let id: String
    let url: String
    let preview: String
    let alt: String
}

/// Type-erasing wrapper so `request` can take any Encodable body.
private struct AnyEncodable: Encodable {
    private let encodeFn: (Encoder) throws -> Void
    init(_ wrapped: Encodable) { encodeFn = wrapped.encode }
    func encode(to encoder: Encoder) throws { try encodeFn(encoder) }
}
