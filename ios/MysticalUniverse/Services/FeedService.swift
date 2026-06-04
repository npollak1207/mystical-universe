import Foundation
import Supabase

/// The social layer: posts feed, likes, post creation, and notifications.
enum FeedService {

    /// Global reverse-chronological feed of top-level posts (no replies).
    /// RLS hides scheduled-but-not-yet-live posts from non-authors.
    static func latestPosts(limit: Int = 30, offset: Int = 0) async throws -> [Post] {
        let posts: [Post] = try await Supa.client
            .from("posts")
            .select(POST_SELECT)
            .is("parent_id", value: nil)
            .order("created_at", ascending: false)
            .range(from: offset, to: offset + limit - 1)
            .execute()
            .value
        return await hydrateReposts(posts)
    }

    /// Attach the original post to any reposts/quotes. Done as a separate fetch
    /// because a posts→posts embed empties the feed (matches the web).
    static func hydrateReposts(_ posts: [Post]) async -> [Post] {
        let ids = Array(Set(posts.compactMap { $0.repostOf }))
        guard !ids.isEmpty else { return posts }
        struct Row: Decodable {
            let id: UUID; let body: String; let image_url: String?
            let author: Profile?; let title_ref: TitleName?
            struct TitleName: Decodable { let name: String }
        }
        let rows: [Row] = (try? await Supa.client.from("posts")
            .select("id, body, image_url, author:profiles!posts_author_id_fkey(id, username, display_name, avatar_url), title_ref:titles(name)")
            .in("id", values: ids.map(\.uuidString))
            .execute().value) ?? []
        let byId = Dictionary(uniqueKeysWithValues: rows.map { ($0.id, RepostedPost(id: $0.id, author: $0.author, body: $0.body, titleName: $0.title_ref?.name, imageURL: $0.image_url)) })
        return posts.map { post in
            guard let rid = post.repostOf, let rep = byId[rid] else { return post }
            var p = post; p.reposted = rep; return p
        }
    }

    static func postsByAuthor(authorId: UUID, limit: Int = 30) async throws -> [Post] {
        let posts: [Post] = try await Supa.client
            .from("posts")
            .select(POST_SELECT)
            .eq("author_id", value: authorId.uuidString)
            .is("parent_id", value: nil)
            .order("created_at", ascending: false)
            .limit(limit)
            .execute()
            .value
        return await hydrateReposts(posts)
    }

    static func post(id: UUID) async throws -> Post {
        let post: Post = try await Supa.client.from("posts").select(POST_SELECT).eq("id", value: id.uuidString).single().execute().value
        return await hydrateReposts([post]).first ?? post
    }

    static func postsForTitle(titleId: UUID, limit: Int = 50) async throws -> [Post] {
        let posts: [Post] = try await Supa.client.from("posts")
            .select(POST_SELECT)
            .eq("title_id", value: titleId.uuidString)
            .is("parent_id", value: nil)
            .order("created_at", ascending: false)
            .limit(limit)
            .execute().value
        return await hydrateReposts(posts)
    }

    static func editPost(id: UUID, body: String) async throws {
        struct Patch: Encodable { let body: String; let edited: Bool }
        _ = try await Supa.client.from("posts").update(Patch(body: body, edited: true)).eq("id", value: id.uuidString).execute()
    }

    static func deletePost(id: UUID) async throws {
        _ = try await Supa.client.from("posts").delete().eq("id", value: id.uuidString).execute()
    }

    static func setPinnedPost(userId: UUID, postId: UUID?) async throws {
        struct Patch: Encodable { let pinned_post_id: String? }
        _ = try await Supa.client.from("profiles").update(Patch(pinned_post_id: postId?.uuidString)).eq("id", value: userId.uuidString).execute()
    }

    static func replies(to postId: UUID, limit: Int = 100) async throws -> [Post] {
        let posts: [Post] = try await Supa.client
            .from("posts")
            .select(POST_SELECT)
            .eq("parent_id", value: postId.uuidString)
            .order("created_at", ascending: true)
            .limit(limit)
            .execute()
            .value
        return await hydrateReposts(posts)
    }

    static func createPost(authorId: UUID, body: String, titleId: UUID? = nil, parentId: UUID? = nil) async throws {
        struct NewPost: Encodable {
            let author_id: String
            let body: String
            let title_id: String?
            let parent_id: String?
        }
        let payload = NewPost(
            author_id: authorId.uuidString,
            body: body,
            title_id: titleId?.uuidString,
            parent_id: parentId?.uuidString
        )
        _ = try await Supa.client.from("posts").insert(payload).execute()
    }

    /// Create a post and return its id (used when attaching a poll).
    @discardableResult
    static func createPostReturningId(authorId: UUID, body: String, titleId: UUID? = nil) async throws -> UUID {
        struct NewPost: Encodable { let author_id: String; let body: String; let title_id: String? }
        struct Inserted: Decodable { let id: UUID }
        let row: Inserted = try await Supa.client.from("posts")
            .insert(NewPost(author_id: authorId.uuidString, body: body, title_id: titleId?.uuidString))
            .select("id").single().execute().value
        return row.id
    }

    // MARK: Likes

    static func likedPostIds(userId: UUID, in postIds: [UUID]) async throws -> Set<UUID> {
        guard !postIds.isEmpty else { return [] }
        struct Row: Decodable { let post_id: UUID }
        let rows: [Row] = try await Supa.client
            .from("post_likes")
            .select("post_id")
            .eq("user_id", value: userId.uuidString)
            .in("post_id", values: postIds.map(\.uuidString))
            .execute()
            .value
        return Set(rows.map(\.post_id))
    }

    static func like(postId: UUID, userId: UUID) async throws {
        struct Like: Encodable { let post_id: String; let user_id: String }
        _ = try await Supa.client
            .from("post_likes")
            .insert(Like(post_id: postId.uuidString, user_id: userId.uuidString))
            .execute()
    }

    static func unlike(postId: UUID, userId: UUID) async throws {
        _ = try await Supa.client
            .from("post_likes")
            .delete()
            .eq("post_id", value: postId.uuidString)
            .eq("user_id", value: userId.uuidString)
            .execute()
    }

    // MARK: Notifications

    static func notifications(for userId: UUID, limit: Int = 50) async throws -> [AppNotification] {
        try await Supa.client
            .from("notifications")
            .select("*, actor:profiles!notifications_actor_id_fkey(id, username, display_name, avatar_url)")
            .eq("recipient_id", value: userId.uuidString)
            .order("created_at", ascending: false)
            .limit(limit)
            .execute()
            .value
    }

    static func unreadNotificationCount(for userId: UUID) async throws -> Int {
        let response = try await Supa.client
            .from("notifications")
            .select("id", head: true, count: .exact)
            .eq("recipient_id", value: userId.uuidString)
            .is("read_at", value: nil)
            .execute()
        return response.count ?? 0
    }

    static func markAllNotificationsRead(for userId: UUID) async throws {
        struct ReadPatch: Encodable { let read_at: String }
        let now = ISO8601DateFormatter().string(from: Date())
        _ = try await Supa.client
            .from("notifications")
            .update(ReadPatch(read_at: now))
            .eq("recipient_id", value: userId.uuidString)
            .is("read_at", value: nil)
            .execute()
    }
}
