import Foundation
import Supabase

/// Create/edit/manage the current user's articles (the open-authoring + Studio
/// surface). Any signed-in user can author; staff levers (feature/schedule) are
/// not exposed here yet.
enum AuthoringService {

    /// All of the user's articles including drafts (excludes trashed).
    static func myArticles(userId: UUID) async throws -> [Article] {
        try await Supa.client.from("articles")
            .select(ARTICLE_SELECT)
            .eq("author_id", value: userId.uuidString)
            .is("deleted_at", value: nil)
            .order("updated_at", ascending: false)
            .execute().value
    }

    struct Draft {
        var title: String
        var dek: String
        var body: String
        var kind: ArticleKind
        var categoryId: UUID?
        var reviewScore: Double?
        var publish: Bool
        var metaDescription: String = ""
        var ogImageURL: String = ""
        var scheduledAt: Date?
        var heroImageURL: String = ""
        var titleId: UUID?
        var tags: [String] = []
        var theme: ArticleTheme = ArticleTheme()
        var featured: Bool = false
        var reviewVerdict: String = ""
        var pros: [String] = []
        var cons: [String] = []
        var whereToWatch: String = ""
    }

    @discardableResult
    static func create(authorId: UUID, draft: Draft) async throws -> Article {
        struct Row: Encodable {
            let slug: String; let author_id: String; let status: String; let published_at: String?
            let title: String; let dek: String?; let body: String; let kind: String
            let category_id: String?; let review_score: Double?; let review_verdict: String?
            let pros: [String]?; let cons: [String]?; let where_to_watch: String?
            let hero_image_url: String?; let title_id: String?
            let meta_description: String?; let og_image_url: String?
            let scheduled_at: String?; let featured: Bool; let theme: ArticleTheme
        }
        let now = ISO8601DateFormatter().string(from: Date())
        let row = Row(
            slug: Slug.make(draft.title), author_id: authorId.uuidString,
            status: draft.publish ? "published" : "draft", published_at: draft.publish ? now : nil,
            title: draft.title, dek: draft.dek.isEmpty ? nil : draft.dek, body: draft.body, kind: draft.kind.rawValue,
            category_id: draft.categoryId?.uuidString,
            review_score: draft.kind == .review ? draft.reviewScore : nil,
            review_verdict: draft.reviewVerdict.isEmpty ? nil : draft.reviewVerdict,
            pros: draft.pros.isEmpty ? nil : draft.pros, cons: draft.cons.isEmpty ? nil : draft.cons,
            where_to_watch: draft.whereToWatch.isEmpty ? nil : draft.whereToWatch,
            hero_image_url: draft.heroImageURL.isEmpty ? nil : draft.heroImageURL,
            title_id: draft.titleId?.uuidString,
            meta_description: draft.metaDescription.isEmpty ? nil : draft.metaDescription,
            og_image_url: draft.ogImageURL.isEmpty ? nil : draft.ogImageURL,
            scheduled_at: draft.scheduledAt.map { ISO8601DateFormatter().string(from: $0) },
            featured: draft.featured, theme: draft.theme
        )
        let article: Article = try await Supa.client.from("articles").insert(row).select(ARTICLE_SELECT).single().execute().value
        try? await syncTags(articleId: article.id, names: draft.tags)
        try? await snapshot(articleId: article.id, editorId: authorId, draft: draft)
        return article
    }

    static func update(articleId: UUID, editorId: UUID, draft: Draft) async throws {
        struct Patch: Encodable {
            let title: String; let dek: String?; let body: String; let kind: String
            let category_id: String?; let review_score: Double?; let review_verdict: String?
            let pros: [String]?; let cons: [String]?; let where_to_watch: String?
            let hero_image_url: String?; let title_id: String?
            let meta_description: String?; let og_image_url: String?
            let scheduled_at: String?; let featured: Bool; let theme: ArticleTheme
        }
        let patch = Patch(
            title: draft.title, dek: draft.dek.isEmpty ? nil : draft.dek, body: draft.body, kind: draft.kind.rawValue,
            category_id: draft.categoryId?.uuidString,
            review_score: draft.kind == .review ? draft.reviewScore : nil,
            review_verdict: draft.reviewVerdict.isEmpty ? nil : draft.reviewVerdict,
            pros: draft.pros.isEmpty ? nil : draft.pros, cons: draft.cons.isEmpty ? nil : draft.cons,
            where_to_watch: draft.whereToWatch.isEmpty ? nil : draft.whereToWatch,
            hero_image_url: draft.heroImageURL.isEmpty ? nil : draft.heroImageURL,
            title_id: draft.titleId?.uuidString,
            meta_description: draft.metaDescription.isEmpty ? nil : draft.metaDescription,
            og_image_url: draft.ogImageURL.isEmpty ? nil : draft.ogImageURL,
            scheduled_at: draft.scheduledAt.map { ISO8601DateFormatter().string(from: $0) },
            featured: draft.featured, theme: draft.theme
        )
        _ = try await Supa.client.from("articles").update(patch).eq("id", value: articleId.uuidString).execute()
        try? await syncTags(articleId: articleId, names: draft.tags)
        try? await snapshot(articleId: articleId, editorId: editorId, draft: draft)
    }

    /// Replace an article's tag set: upsert tags by slug, relink article_tags.
    static func syncTags(articleId: UUID, names: [String]) async throws {
        _ = try? await Supa.client.from("article_tags").delete().eq("article_id", value: articleId.uuidString).execute()
        let unique = Array(Set(names.map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty })).prefix(20)
        for name in unique {
            let slug = Slug.tag(name)
            struct TagRow: Encodable { let slug: String; let name: String }
            _ = try? await Supa.client.from("tags").upsert(TagRow(slug: slug, name: name), onConflict: "slug").execute()
            struct IdRow: Decodable { let id: UUID }
            if let tag: IdRow = try? await Supa.client.from("tags").select("id").eq("slug", value: slug).single().execute().value {
                struct Link: Encodable { let article_id: String; let tag_id: String }
                _ = try? await Supa.client.from("article_tags")
                    .upsert(Link(article_id: articleId.uuidString, tag_id: tag.id.uuidString), onConflict: "article_id,tag_id")
                    .execute()
            }
        }
    }

    // MARK: Revisions

    private static func snapshot(articleId: UUID, editorId: UUID, draft: Draft) async throws {
        struct Row: Encodable { let article_id: String; let editor_id: String; let title: String; let dek: String?; let body: String }
        _ = try await Supa.client.from("article_revisions")
            .insert(Row(article_id: articleId.uuidString, editor_id: editorId.uuidString,
                        title: draft.title, dek: draft.dek.isEmpty ? nil : draft.dek, body: draft.body))
            .execute()
    }

    static func revisions(articleId: UUID) async throws -> [ArticleRevision] {
        try await Supa.client.from("article_revisions")
            .select()
            .eq("article_id", value: articleId.uuidString)
            .order("created_at", ascending: false)
            .execute().value
    }

    static func setPublished(articleId: UUID, published: Bool) async throws {
        struct Patch: Encodable { let status: String; let published_at: String? }
        let now = published ? ISO8601DateFormatter().string(from: Date()) : nil
        _ = try await Supa.client.from("articles")
            .update(Patch(status: published ? "published" : "draft", published_at: now))
            .eq("id", value: articleId.uuidString)
            .execute()
    }

    static func softDelete(articleId: UUID) async throws {
        struct Patch: Encodable { let deleted_at: String }
        _ = try await Supa.client.from("articles")
            .update(Patch(deleted_at: ISO8601DateFormatter().string(from: Date())))
            .eq("id", value: articleId.uuidString)
            .execute()
    }
}
