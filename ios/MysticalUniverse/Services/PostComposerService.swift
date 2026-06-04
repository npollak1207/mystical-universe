import Foundation
import Supabase

/// Rich post creation (media, attachments, scheduling, reply scope, quote) and
/// link unfurling — mirrors the web `post-composer` + `unfurl` action.
enum PostComposerService {

    struct NewPost {
        var body: String = ""
        var imageURLs: [String] = []
        var videoURL: String?
        var titleId: UUID?
        var articleId: UUID?
        var season: Int?
        var episode: Int?
        var replyScope: String = "everyone"
        var publishAt: Date?
        var repostOf: UUID?
        var link: LinkPreview?
        var pollOptions: [String] = []
    }

    @discardableResult
    static func create(authorId: UUID, post: NewPost) async throws -> UUID {
        struct Row: Encodable {
            let author_id: String
            let body: String
            let image_urls: [String]?
            let video_url: String?
            let title_id: String?
            let article_id: String?
            let season: Int?
            let episode: Int?
            let reply_scope: String
            let publish_at: String?
            let repost_of: String?
            let link_url: String?
            let link_title: String?
            let link_description: String?
            let link_image: String?
        }
        struct Inserted: Decodable { let id: UUID }
        let iso = post.publishAt.map { ISO8601DateFormatter().string(from: $0) }
        let row = Row(
            author_id: authorId.uuidString,
            body: post.body,
            image_urls: post.imageURLs.isEmpty ? nil : post.imageURLs,
            video_url: post.videoURL,
            title_id: post.titleId?.uuidString,
            article_id: post.articleId?.uuidString,
            season: post.season, episode: post.episode,
            reply_scope: post.replyScope,
            publish_at: iso,
            repost_of: post.repostOf?.uuidString,
            link_url: post.link?.url, link_title: post.link?.title,
            link_description: post.link?.description, link_image: post.link?.image
        )
        let inserted: Inserted = try await Supa.client.from("posts").insert(row).select("id").single().execute().value
        let opts = post.pollOptions.map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
        if opts.count >= 2 { try await PostExtrasService.createPoll(postId: inserted.id, options: opts) }
        return inserted.id
    }

    struct LinkPreview: Hashable {
        let url: String
        var title: String = ""
        var description: String = ""
        var image: String = ""
    }

    /// Best-effort client-side Open Graph unfurl.
    static func unfurl(_ urlString: String) async -> LinkPreview? {
        var s = urlString.trimmingCharacters(in: .whitespaces)
        if !s.hasPrefix("http") { s = "https://" + s }
        guard let url = URL(string: s) else { return nil }
        guard let (data, _) = try? await URLSession.shared.data(from: url),
              let html = String(data: data, encoding: .utf8) else { return nil }
        func meta(_ prop: String) -> String {
            let pattern = "<meta[^>]+(?:property|name)=[\"']\(prop)[\"'][^>]+content=[\"']([^\"']+)[\"']"
            guard let re = try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive]) else { return "" }
            let ns = html as NSString
            if let m = re.firstMatch(in: html, range: NSRange(location: 0, length: min(ns.length, 100_000))),
               let r = Range(m.range(at: 1), in: html) {
                return String(html[r]).replacingOccurrences(of: "&amp;", with: "&")
            }
            return ""
        }
        var preview = LinkPreview(url: s)
        preview.title = meta("og:title")
        preview.description = meta("og:description")
        preview.image = meta("og:image")
        return preview.title.isEmpty && preview.image.isEmpty ? LinkPreview(url: s, title: url.host ?? s) : preview
    }
}
