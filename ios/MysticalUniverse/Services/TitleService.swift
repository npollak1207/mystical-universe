import Foundation
import Supabase

/// Movie/show interactions: community ratings, watched marks, watchlist.
enum TitleService {

    struct RatingSummary {
        var average: Double?
        var count: Int = 0
        var mine: Double?
    }

    static func ratings(titleId: UUID, userId: UUID?) async throws -> RatingSummary {
        struct Row: Decodable { let user_id: UUID; let score: Double }
        let rows: [Row] = try await Supa.client.from("title_ratings")
            .select("user_id, score")
            .eq("title_id", value: titleId.uuidString)
            .execute().value
        var s = RatingSummary(count: rows.count)
        if !rows.isEmpty { s.average = rows.map(\.score).reduce(0, +) / Double(rows.count) }
        if let userId { s.mine = rows.first(where: { $0.user_id == userId })?.score }
        return s
    }

    static func setRating(titleId: UUID, userId: UUID, score: Double) async throws {
        struct Row: Encodable { let user_id: String; let title_id: String; let score: Double }
        _ = try await Supa.client.from("title_ratings")
            .upsert(Row(user_id: userId.uuidString, title_id: titleId.uuidString, score: score),
                    onConflict: "user_id,title_id")
            .execute()
    }

    static func clearRating(titleId: UUID, userId: UUID) async throws {
        _ = try await Supa.client.from("title_ratings").delete()
            .eq("user_id", value: userId.uuidString)
            .eq("title_id", value: titleId.uuidString)
            .execute()
    }

    static func isWatched(titleId: UUID, userId: UUID) async throws -> Bool {
        struct Row: Decodable { let title_id: UUID }
        let rows: [Row] = try await Supa.client.from("title_watch")
            .select("title_id")
            .eq("user_id", value: userId.uuidString)
            .eq("title_id", value: titleId.uuidString)
            .execute().value
        return !rows.isEmpty
    }

    @discardableResult
    static func toggleWatched(titleId: UUID, userId: UUID) async throws -> Bool {
        if try await isWatched(titleId: titleId, userId: userId) {
            _ = try await Supa.client.from("title_watch").delete()
                .eq("user_id", value: userId.uuidString)
                .eq("title_id", value: titleId.uuidString)
                .execute()
            return false
        }
        struct Row: Encodable { let user_id: String; let title_id: String }
        _ = try await Supa.client.from("title_watch")
            .insert(Row(user_id: userId.uuidString, title_id: titleId.uuidString))
            .execute()
        return true
    }

    /// Titles the user has added to their watchlist (follows of type `title`).
    static func watchlist(userId: UUID) async throws -> [Title] {
        struct Row: Decodable { let target_id: UUID }
        let rows: [Row] = try await Supa.client.from("follows")
            .select("target_id")
            .eq("follower_id", value: userId.uuidString)
            .eq("target_type", value: "title")
            .execute().value
        guard !rows.isEmpty else { return [] }
        return try await Supa.client.from("titles")
            .select()
            .in("id", values: rows.map(\.target_id.uuidString))
            .execute().value
    }
}
