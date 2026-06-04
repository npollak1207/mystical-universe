import Foundation
import Supabase

/// Staff moderation queue across comment / post / article reports. RLS makes
/// these reads return empty for non-staff.
enum ModerationService {

    struct ModReport: Identifiable, Hashable {
        let id: UUID
        let kind: String          // "comment" | "post" | "article"
        let reason: String
        let preview: String
        let targetId: UUID?
        let reporterName: String
    }

    static func openReports() async throws -> [ModReport] {
        var out: [ModReport] = []

        struct CR: Decodable {
            let id: UUID; let reason: String
            let reporter: Profile?
            struct C: Decodable { let id: UUID; let body: String }
            let comment: C?
        }
        let comments: [CR] = (try? await Supa.client.from("comment_reports")
            .select("id, reason, reporter:profiles!comment_reports_reporter_id_fkey(id, username, display_name, avatar_url), comment:comments!comment_reports_comment_id_fkey(id, body)")
            .eq("status", value: "open").order("created_at", ascending: false).execute().value) ?? []
        out += comments.map { ModReport(id: $0.id, kind: "comment", reason: $0.reason,
                                         preview: $0.comment?.body ?? "(deleted)", targetId: $0.comment?.id,
                                         reporterName: $0.reporter?.displayName ?? "Someone") }

        struct PR: Decodable {
            let id: UUID; let reason: String
            let reporter: Profile?
            struct P: Decodable { let id: UUID; let body: String }
            let post: P?
        }
        let posts: [PR] = (try? await Supa.client.from("post_reports")
            .select("id, reason, reporter:profiles!post_reports_reporter_id_fkey(id, username, display_name, avatar_url), post:posts!post_reports_post_id_fkey(id, body)")
            .eq("status", value: "open").order("created_at", ascending: false).execute().value) ?? []
        out += posts.map { ModReport(id: $0.id, kind: "post", reason: $0.reason,
                                     preview: $0.post?.body ?? "(deleted)", targetId: $0.post?.id,
                                     reporterName: $0.reporter?.displayName ?? "Someone") }

        struct AR: Decodable {
            let id: UUID; let reason: String
            let reporter: Profile?
            struct A: Decodable { let id: UUID; let title: String }
            let article: A?
        }
        let articles: [AR] = (try? await Supa.client.from("article_reports")
            .select("id, reason, reporter:profiles!article_reports_reporter_id_fkey(id, username, display_name, avatar_url), article:articles!article_reports_article_id_fkey(id, title)")
            .eq("status", value: "open").order("created_at", ascending: false).execute().value) ?? []
        out += articles.map { ModReport(id: $0.id, kind: "article", reason: $0.reason,
                                        preview: $0.article?.title ?? "(deleted)", targetId: $0.article?.id,
                                        reporterName: $0.reporter?.displayName ?? "Someone") }
        return out
    }

    static func resolve(_ report: ModReport, status: String = "resolved") async throws {
        let table = report.kind == "comment" ? "comment_reports" : (report.kind == "post" ? "post_reports" : "article_reports")
        struct Patch: Encodable { let status: String }
        _ = try await Supa.client.from(table).update(Patch(status: status)).eq("id", value: report.id.uuidString).execute()
    }

    static func hideComment(id: UUID, hidden: Bool) async throws {
        struct Patch: Encodable { let hidden: Bool }
        _ = try await Supa.client.from("comments").update(Patch(hidden: hidden)).eq("id", value: id.uuidString).execute()
    }
}
