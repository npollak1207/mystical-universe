import Foundation
import Supabase

/// Article-level interactions: reactions, comments (+ upvotes), bookmarks.
/// Mirrors the web server actions in `src/lib/actions/{reactions,comments,bookmarks}.ts`.
enum InteractionService {

    // MARK: - Reactions

    struct ReactionSummary {
        var counts: [ReactionKind: Int] = [:]
        var mine: Set<ReactionKind> = []
        var total: Int { counts.values.reduce(0, +) }
    }

    static func reactions(articleId: UUID, userId: UUID?) async throws -> ReactionSummary {
        struct Row: Decodable { let kind: ReactionKind; let user_id: UUID }
        let rows: [Row] = try await Supa.client
            .from("reactions")
            .select("kind, user_id")
            .eq("article_id", value: articleId.uuidString)
            .execute()
            .value
        var summary = ReactionSummary()
        for r in rows {
            summary.counts[r.kind, default: 0] += 1
            if let userId, r.user_id == userId { summary.mine.insert(r.kind) }
        }
        return summary
    }

    /// Toggle a reaction; returns true if now reacted. Notifies the author on add.
    @discardableResult
    static func toggleReaction(articleId: UUID, authorId: UUID, userId: UUID, kind: ReactionKind) async throws -> Bool {
        struct Existing: Decodable { let kind: ReactionKind }
        let existing: [Existing] = try await Supa.client
            .from("reactions")
            .select("kind")
            .eq("article_id", value: articleId.uuidString)
            .eq("user_id", value: userId.uuidString)
            .eq("kind", value: kind.rawValue)
            .execute()
            .value
        if !existing.isEmpty {
            _ = try await Supa.client.from("reactions").delete()
                .eq("article_id", value: articleId.uuidString)
                .eq("user_id", value: userId.uuidString)
                .eq("kind", value: kind.rawValue)
                .execute()
            return false
        }
        struct New: Encodable { let article_id: String; let user_id: String; let kind: String }
        _ = try await Supa.client.from("reactions")
            .insert(New(article_id: articleId.uuidString, user_id: userId.uuidString, kind: kind.rawValue))
            .execute()
        await Notifier.notify(recipientId: authorId, actorId: userId, kind: .reaction, articleId: articleId)
        return true
    }

    // MARK: - Comments

    static func comments(articleId: UUID) async throws -> [Comment] {
        try await Supa.client
            .from("comments")
            .select("*, author:profiles!comments_author_id_fkey(id, username, display_name, avatar_url)")
            .eq("article_id", value: articleId.uuidString)
            .eq("hidden", value: false)
            .order("created_at", ascending: true)
            .execute()
            .value
    }

    struct VoteInfo {
        var counts: [UUID: Int] = [:]
        var mine: Set<UUID> = []
    }

    static func commentVotes(commentIds: [UUID], userId: UUID?) async throws -> VoteInfo {
        guard !commentIds.isEmpty else { return VoteInfo() }
        struct Row: Decodable { let comment_id: UUID; let user_id: UUID }
        let rows: [Row] = try await Supa.client
            .from("comment_votes")
            .select("comment_id, user_id")
            .in("comment_id", values: commentIds.map(\.uuidString))
            .execute()
            .value
        var info = VoteInfo()
        for r in rows {
            info.counts[r.comment_id, default: 0] += 1
            if let userId, r.user_id == userId { info.mine.insert(r.comment_id) }
        }
        return info
    }

    @discardableResult
    static func addComment(articleId: UUID, articleAuthorId: UUID, userId: UUID, body: String, parentId: UUID? = nil, parentAuthorId: UUID? = nil) async throws -> UUID {
        struct New: Encodable {
            let article_id: String; let author_id: String; let parent_id: String?; let body: String
        }
        struct Inserted: Decodable { let id: UUID }
        let inserted: Inserted = try await Supa.client
            .from("comments")
            .insert(New(article_id: articleId.uuidString, author_id: userId.uuidString,
                        parent_id: parentId?.uuidString, body: body))
            .select("id")
            .single()
            .execute()
            .value

        // Notify the parent comment author (reply) or article author (top-level).
        let primaryRecipient = parentAuthorId ?? articleAuthorId
        await Notifier.notify(recipientId: primaryRecipient, actorId: userId, kind: .reply,
                              articleId: articleId, commentId: inserted.id)

        // @mentions
        let usernames = Notifier.mentions(in: body)
        if !usernames.isEmpty {
            struct P: Decodable { let id: UUID }
            let mentioned: [P] = (try? await Supa.client.from("profiles").select("id")
                .in("username", values: usernames).execute().value) ?? []
            for m in mentioned where m.id != primaryRecipient {
                await Notifier.notify(recipientId: m.id, actorId: userId, kind: .mention,
                                      articleId: articleId, commentId: inserted.id)
            }
        }
        return inserted.id
    }

    @discardableResult
    static func toggleCommentVote(commentId: UUID, userId: UUID) async throws -> Bool {
        struct Row: Decodable { let user_id: UUID }
        let existing: [Row] = try await Supa.client.from("comment_votes")
            .select("user_id")
            .eq("comment_id", value: commentId.uuidString)
            .eq("user_id", value: userId.uuidString)
            .execute().value
        if !existing.isEmpty {
            _ = try await Supa.client.from("comment_votes").delete()
                .eq("comment_id", value: commentId.uuidString)
                .eq("user_id", value: userId.uuidString)
                .execute()
            return false
        }
        struct New: Encodable { let comment_id: String; let user_id: String }
        _ = try await Supa.client.from("comment_votes")
            .insert(New(comment_id: commentId.uuidString, user_id: userId.uuidString))
            .execute()
        return true
    }

    static func editComment(id: UUID, body: String) async throws {
        struct Patch: Encodable { let body: String; let edited: Bool }
        _ = try await Supa.client.from("comments").update(Patch(body: body, edited: true)).eq("id", value: id.uuidString).execute()
    }

    static func deleteComment(id: UUID) async throws {
        _ = try await Supa.client.from("comments").delete().eq("id", value: id.uuidString).execute()
    }

    static func reportComment(commentId: UUID, reporterId: UUID, reason: String) async throws {
        struct Row: Encodable { let comment_id: String; let reporter_id: String; let reason: String }
        _ = try await Supa.client.from("comment_reports")
            .insert(Row(comment_id: commentId.uuidString, reporter_id: reporterId.uuidString, reason: reason)).execute()
    }

    static func reportArticle(articleId: UUID, reporterId: UUID, reason: String) async throws {
        struct Row: Encodable { let article_id: String; let reporter_id: String; let reason: String }
        _ = try await Supa.client.from("article_reports")
            .insert(Row(article_id: articleId.uuidString, reporter_id: reporterId.uuidString, reason: reason)).execute()
    }

    // MARK: - Bookmarks

    static func isBookmarked(articleId: UUID, userId: UUID) async throws -> Bool {
        struct Row: Decodable { let article_id: UUID }
        let rows: [Row] = try await Supa.client.from("bookmarks")
            .select("article_id")
            .eq("user_id", value: userId.uuidString)
            .eq("article_id", value: articleId.uuidString)
            .execute().value
        return !rows.isEmpty
    }

    @discardableResult
    static func toggleBookmark(articleId: UUID, userId: UUID) async throws -> Bool {
        if try await isBookmarked(articleId: articleId, userId: userId) {
            _ = try await Supa.client.from("bookmarks").delete()
                .eq("user_id", value: userId.uuidString)
                .eq("article_id", value: articleId.uuidString)
                .execute()
            return false
        }
        struct New: Encodable { let user_id: String; let article_id: String }
        _ = try await Supa.client.from("bookmarks")
            .insert(New(user_id: userId.uuidString, article_id: articleId.uuidString))
            .execute()
        return true
    }

    static func bookmarkedArticles(userId: UUID) async throws -> [Article] {
        struct Row: Decodable { let article: Article? }
        let rows: [Row] = try await Supa.client.from("bookmarks")
            .select("article:articles(\(ARTICLE_SELECT))")
            .eq("user_id", value: userId.uuidString)
            .order("created_at", ascending: false)
            .execute().value
        return rows.compactMap(\.article)
    }
}
