import Foundation
import Supabase

/// Reads for public member profiles (the `/author/[username]` pages).
enum ProfileService {

    static func profile(username: String) async throws -> Profile {
        try await Supa.client.from("profiles")
            .select()
            .eq("username", value: username)
            .single()
            .execute().value
    }

    static func profile(id: UUID) async throws -> Profile {
        try await Supa.client.from("profiles")
            .select()
            .eq("id", value: id.uuidString)
            .single()
            .execute().value
    }

    static func stats(userId: UUID) async throws -> ProfileStats {
        async let articles = articleCount(userId: userId)
        async let followers = SocialService.followerCount(userId: userId)
        async let following = SocialService.followingCount(userId: userId)
        return ProfileStats(
            articleCount: try await articles,
            followerCount: try await followers,
            followingCount: try await following
        )
    }

    static func articleCount(userId: UUID) async throws -> Int {
        let resp = try await Supa.client.from("articles")
            .select("id", head: true, count: .exact)
            .eq("author_id", value: userId.uuidString)
            .eq("status", value: "published")
            .execute()
        return resp.count ?? 0
    }
}
