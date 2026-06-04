import Foundation
import Supabase

/// Community leaderboard — top members by spotlight (reputation).
enum LeaderboardService {
    static func topProfiles(limit: Int = 50) async throws -> [Profile] {
        try await Supa.client.from("profiles")
            .select()
            .order("spotlight", ascending: false)
            .limit(limit)
            .execute().value
    }
}
