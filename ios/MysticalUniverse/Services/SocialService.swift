import Foundation
import Supabase

/// The social graph: polymorphic follows (user / category / title / tag),
/// follower counts, and the personalized Following feed.
/// Mirrors `src/lib/actions/follows.ts`.
enum SocialService {

    static func isFollowing(targetType: FollowTarget, targetId: UUID, followerId: UUID) async throws -> Bool {
        struct Row: Decodable { let target_id: UUID }
        let rows: [Row] = try await Supa.client.from("follows")
            .select("target_id")
            .eq("follower_id", value: followerId.uuidString)
            .eq("target_type", value: targetType.rawValue)
            .eq("target_id", value: targetId.uuidString)
            .execute().value
        return !rows.isEmpty
    }

    @discardableResult
    static func toggleFollow(targetType: FollowTarget, targetId: UUID, followerId: UUID) async throws -> Bool {
        if targetType == .user && targetId == followerId { return false }
        if try await isFollowing(targetType: targetType, targetId: targetId, followerId: followerId) {
            _ = try await Supa.client.from("follows").delete()
                .eq("follower_id", value: followerId.uuidString)
                .eq("target_type", value: targetType.rawValue)
                .eq("target_id", value: targetId.uuidString)
                .execute()
            return false
        }
        struct New: Encodable { let follower_id: String; let target_type: String; let target_id: String }
        _ = try await Supa.client.from("follows")
            .insert(New(follower_id: followerId.uuidString, target_type: targetType.rawValue, target_id: targetId.uuidString))
            .execute()
        if targetType == .user {
            await Notifier.notify(recipientId: targetId, actorId: followerId, kind: .follow)
        }
        return true
    }

    static func followerCount(userId: UUID) async throws -> Int {
        let resp = try await Supa.client.from("follows")
            .select("follower_id", head: true, count: .exact)
            .eq("target_type", value: "user")
            .eq("target_id", value: userId.uuidString)
            .execute()
        return resp.count ?? 0
    }

    static func followingCount(userId: UUID) async throws -> Int {
        let resp = try await Supa.client.from("follows")
            .select("target_id", head: true, count: .exact)
            .eq("follower_id", value: userId.uuidString)
            .eq("target_type", value: "user")
            .execute()
        return resp.count ?? 0
    }

    /// Profiles who follow `userId`.
    static func followers(userId: UUID) async throws -> [Profile] {
        struct Row: Decodable { let follower_id: UUID }
        let rows: [Row] = try await Supa.client.from("follows")
            .select("follower_id").eq("target_type", value: "user").eq("target_id", value: userId.uuidString)
            .execute().value
        return try await profiles(ids: rows.map(\.follower_id))
    }

    /// Profiles `userId` follows.
    static func following(userId: UUID) async throws -> [Profile] {
        let ids = try await followedUserIds(followerId: userId)
        return try await profiles(ids: ids)
    }

    /// Suggested people to follow — top by spotlight, excluding self + already-followed.
    static func whoToFollow(userId: UUID, limit: Int = 20) async throws -> [Profile] {
        let top = try await LeaderboardService.topProfiles(limit: 60)
        let already = Set(try await followedUserIds(followerId: userId))
        return top.filter { $0.id != userId && !already.contains($0.id) }.prefix(limit).map { $0 }
    }

    private static func profiles(ids: [UUID]) async throws -> [Profile] {
        guard !ids.isEmpty else { return [] }
        return try await Supa.client.from("profiles").select().in("id", values: ids.map(\.uuidString)).execute().value
    }

    static func followedUserIds(followerId: UUID) async throws -> [UUID] {
        struct Row: Decodable { let target_id: UUID }
        let rows: [Row] = try await Supa.client.from("follows")
            .select("target_id")
            .eq("follower_id", value: followerId.uuidString)
            .eq("target_type", value: "user")
            .execute().value
        return rows.map(\.target_id)
    }

    /// Posts authored by people the user follows (the /feed "Following" stream).
    static func followingPosts(userId: UUID, limit: Int = 40) async throws -> [Post] {
        let ids = try await followedUserIds(followerId: userId)
        guard !ids.isEmpty else { return [] }
        let posts: [Post] = try await Supa.client.from("posts")
            .select(POST_SELECT)
            .in("author_id", values: ids.map(\.uuidString))
            .is("parent_id", value: nil)
            .order("created_at", ascending: false)
            .limit(limit)
            .execute().value
        return await FeedService.hydrateReposts(posts)
    }

    /// Recent articles by people the user follows.
    static func followingArticles(userId: UUID, limit: Int = 20) async throws -> [Article] {
        let ids = try await followedUserIds(followerId: userId)
        guard !ids.isEmpty else { return [] }
        return try await Supa.client.from("articles")
            .select(ARTICLE_SELECT)
            .in("author_id", values: ids.map(\.uuidString))
            .eq("status", value: "published")
            .order("published_at", ascending: false)
            .limit(limit)
            .execute().value
    }
}
