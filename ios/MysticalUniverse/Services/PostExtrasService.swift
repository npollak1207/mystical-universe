import Foundation
import Supabase

/// Poll voting, reposts, post bookmarks/reports, and block/mute safety.
enum PostExtrasService {

    // MARK: Polls

    struct PollResult {
        var counts: [UUID: Int] = [:]   // optionId -> votes
        var myOption: UUID?
        var total: Int { counts.values.reduce(0, +) }
    }

    static func pollResult(postId: UUID, userId: UUID?) async throws -> PollResult {
        struct Row: Decodable { let option_id: UUID; let user_id: UUID }
        let rows: [Row] = try await Supa.client.from("poll_votes")
            .select("option_id, user_id")
            .eq("post_id", value: postId.uuidString)
            .execute().value
        var r = PollResult()
        for v in rows {
            r.counts[v.option_id, default: 0] += 1
            if let userId, v.user_id == userId { r.myOption = v.option_id }
        }
        return r
    }

    static func votePoll(postId: UUID, optionId: UUID, userId: UUID) async throws {
        struct Row: Encodable { let post_id: String; let option_id: String; let user_id: String }
        // one vote per (post,user): upsert on the PK.
        _ = try await Supa.client.from("poll_votes")
            .upsert(Row(post_id: postId.uuidString, option_id: optionId.uuidString, user_id: userId.uuidString),
                    onConflict: "post_id,user_id")
            .execute()
    }

    static func createPoll(postId: UUID, options: [String]) async throws {
        struct Row: Encodable { let post_id: String; let label: String; let position: Int }
        let rows = options.enumerated().map { Row(post_id: postId.uuidString, label: $1, position: $0) }
        _ = try await Supa.client.from("poll_options").insert(rows).execute()
    }

    // MARK: Reposts

    static func repost(postId: UUID, userId: UUID) async throws {
        struct Row: Encodable { let author_id: String; let repost_of: String; let body: String }
        _ = try await Supa.client.from("posts")
            .insert(Row(author_id: userId.uuidString, repost_of: postId.uuidString, body: ""))
            .execute()
    }

    // MARK: Post bookmarks

    static func toggleBookmark(postId: UUID, userId: UUID) async throws -> Bool {
        struct Row: Decodable { let post_id: UUID }
        let existing: [Row] = try await Supa.client.from("post_bookmarks")
            .select("post_id").eq("post_id", value: postId.uuidString).eq("user_id", value: userId.uuidString)
            .execute().value
        if !existing.isEmpty {
            _ = try await Supa.client.from("post_bookmarks").delete()
                .eq("post_id", value: postId.uuidString).eq("user_id", value: userId.uuidString).execute()
            return false
        }
        struct New: Encodable { let post_id: String; let user_id: String }
        _ = try await Supa.client.from("post_bookmarks")
            .insert(New(post_id: postId.uuidString, user_id: userId.uuidString)).execute()
        return true
    }

    static func bookmarkedPosts(userId: UUID) async throws -> [Post] {
        struct Row: Decodable { let post: Post? }
        let rows: [Row] = try await Supa.client.from("post_bookmarks")
            .select("post:posts(\(POST_SELECT))")
            .eq("user_id", value: userId.uuidString)
            .order("created_at", ascending: false)
            .execute().value
        return rows.compactMap(\.post)
    }

    // MARK: Reporting

    static func report(postId: UUID, reporterId: UUID, reason: String) async throws {
        struct Row: Encodable { let post_id: String; let reporter_id: String; let reason: String }
        _ = try await Supa.client.from("post_reports")
            .insert(Row(post_id: postId.uuidString, reporter_id: reporterId.uuidString, reason: reason))
            .execute()
    }

    // MARK: Blocks / mutes

    static func block(userId: UUID, blocked: UUID) async throws {
        struct Row: Encodable { let blocker_id: String; let blocked_id: String }
        _ = try await Supa.client.from("user_blocks")
            .insert(Row(blocker_id: userId.uuidString, blocked_id: blocked.uuidString)).execute()
    }

    static func mute(userId: UUID, muted: UUID) async throws {
        struct Row: Encodable { let muter_id: String; let muted_id: String }
        _ = try await Supa.client.from("user_mutes")
            .insert(Row(muter_id: userId.uuidString, muted_id: muted.uuidString)).execute()
    }

    /// Ids the user has blocked or muted — used to filter feeds client-side.
    static func hiddenAuthorIds(userId: UUID) async throws -> Set<UUID> {
        struct B: Decodable { let blocked_id: UUID }
        struct M: Decodable { let muted_id: UUID }
        async let blocks: [B] = (try? await Supa.client.from("user_blocks").select("blocked_id").eq("blocker_id", value: userId.uuidString).execute().value) ?? []
        async let mutes: [M] = (try? await Supa.client.from("user_mutes").select("muted_id").eq("muter_id", value: userId.uuidString).execute().value) ?? []
        var set = Set<UUID>()
        for b in await blocks { set.insert(b.blocked_id) }
        for m in await mutes { set.insert(m.muted_id) }
        return set
    }
}
