import Foundation
import Supabase

/// Lightweight author analytics computed from their articles.
enum AnalyticsService {
    struct Summary {
        var articleCount = 0
        var publishedCount = 0
        var totalViews = 0
        var totalComments = 0
    }

    static func summary(userId: UUID) async throws -> Summary {
        struct Row: Decodable { let status: ArticleStatus; let view_count: Int; let comment_count: Int }
        let rows: [Row] = try await Supa.client.from("articles")
            .select("status, view_count, comment_count")
            .eq("author_id", value: userId.uuidString)
            .is("deleted_at", value: nil)
            .execute().value
        var s = Summary()
        s.articleCount = rows.count
        s.publishedCount = rows.filter { $0.status == .published }.count
        s.totalViews = rows.reduce(0) { $0 + $1.view_count }
        s.totalComments = rows.reduce(0) { $0 + $1.comment_count }
        return s
    }
}
