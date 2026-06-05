import Foundation
import Supabase

/// Read access for editorial content (articles, categories, titles,
/// collections). Mirrors the listing reads in `src/lib/queries.ts`.
enum ContentService {

    // MARK: Articles

    static func featuredArticles(limit: Int = 6) async throws -> [Article] {
        try await Supa.client
            .from("articles")
            .select(ARTICLE_SELECT)
            .eq("status", value: "published")
            .eq("featured", value: true)
            .order("published_at", ascending: false)
            .limit(limit)
            .execute()
            .value
    }

    static func latestArticles(limit: Int = 12, offset: Int = 0) async throws -> [Article] {
        try await Supa.client
            .from("articles")
            .select(ARTICLE_SELECT)
            .eq("status", value: "published")
            .order("published_at", ascending: false)
            .range(from: offset, to: offset + limit - 1)
            .execute()
            .value
    }

    /// "Trending this week" — backed by the `trending_articles` RPC (view
    /// rollup over the last N days). Returns flat rows (no embeds).
    static func trendingArticles(windowDays: Int = 7, max: Int = 6) async throws -> [Article] {
        try await Supa.client
            .rpc("trending_articles", params: ["window_days": windowDays, "max_rows": max])
            .execute()
            .value
    }

    static func article(id: UUID) async throws -> Article {
        try await Supa.client.from("articles").select(ARTICLE_SELECT).eq("id", value: id.uuidString).single().execute().value
    }

    static func article(slug: String) async throws -> Article {
        try await Supa.client
            .from("articles")
            .select(ARTICLE_SELECT)
            .eq("slug", value: slug)
            .eq("status", value: "published")
            .single()
            .execute()
            .value
    }

    static func articlesByCategory(categoryId: UUID, limit: Int = 24) async throws -> [Article] {
        try await Supa.client
            .from("articles")
            .select(ARTICLE_SELECT)
            .eq("status", value: "published")
            .eq("category_id", value: categoryId.uuidString)
            .order("published_at", ascending: false)
            .limit(limit)
            .execute()
            .value
    }

    static func articlesByAuthor(authorId: UUID, limit: Int = 24) async throws -> [Article] {
        try await Supa.client
            .from("articles")
            .select(ARTICLE_SELECT)
            .eq("author_id", value: authorId.uuidString)
            .eq("status", value: "published")
            .order("published_at", ascending: false)
            .limit(limit)
            .execute()
            .value
    }

    static func articlesByTag(tagId: UUID, limit: Int = 40) async throws -> [Article] {
        struct Row: Decodable { let article: Article? }
        let rows: [Row] = try await Supa.client
            .from("article_tags")
            .select("article:articles(\(ARTICLE_SELECT))")
            .eq("tag_id", value: tagId.uuidString)
            .limit(limit)
            .execute()
            .value
        return rows.compactMap(\.article).filter { $0.status == .published }
    }

    /// Articles linked to a movie/show title (its "related coverage").
    static func articlesForTitle(titleId: UUID, limit: Int = 20) async throws -> [Article] {
        try await Supa.client
            .from("articles")
            .select(ARTICLE_SELECT)
            .eq("title_id", value: titleId.uuidString)
            .eq("status", value: "published")
            .order("published_at", ascending: false)
            .limit(limit)
            .execute()
            .value
    }

    static func collection(slug: String) async throws -> Collection {
        try await Supa.client.from("collections").select().eq("slug", value: slug).single().execute().value
    }

    static func collectionArticles(collectionId: UUID, limit: Int = 40) async throws -> [Article] {
        struct Row: Decodable { let article: Article? }
        let rows: [Row] = try await Supa.client
            .from("article_collections")
            .select("position, article:articles(\(ARTICLE_SELECT))")
            .eq("collection_id", value: collectionId.uuidString)
            .order("position", ascending: true)
            .limit(limit)
            .execute()
            .value
        return rows.compactMap(\.article).filter { $0.status == .published }
    }

    static func tags(limit: Int = 80) async throws -> [Tag] {
        try await Supa.client.from("tags").select().order("name", ascending: true).limit(limit).execute().value
    }

    /// Full-text search over published articles (matches the web `fts` column).
    static func searchArticles(_ query: String, limit: Int = 24) async throws -> [Article] {
        guard !query.trimmingCharacters(in: .whitespaces).isEmpty else { return [] }
        return try await Supa.client
            .from("articles")
            .select(ARTICLE_SELECT)
            .eq("status", value: "published")
            .textSearch("fts", query: query, config: "english", type: .websearch)
            .limit(limit)
            .execute()
            .value
    }

    /// Increment the published view counter + daily rollup (SECURITY DEFINER RPC).
    static func recordView(slug: String) async {
        _ = try? await Supa.client
            .rpc("increment_article_views", params: ["article_slug": slug])
            .execute()
    }

    // MARK: Categories / Titles / Collections

    static func categories() async throws -> [Category] {
        try await Supa.client
            .from("categories")
            .select()
            .order("sort_order", ascending: true)
            .execute()
            .value
    }

    /// Staff (author/admin) profiles as {id, name} for the rule builder's
    /// "Author is" condition.
    static func staffAuthors() async throws -> [NamedID] {
        struct Row: Decodable { let id: UUID; let display_name: String }
        let rows: [Row] = try await Supa.client
            .from("profiles")
            .select("id, display_name")
            .in("role", values: ["author", "admin"])
            .order("display_name", ascending: true)
            .execute()
            .value
        return rows.map { NamedID(id: $0.id.uuidString, name: $0.display_name) }
    }

    static func titles(limit: Int = 40) async throws -> [Title] {
        try await Supa.client
            .from("titles")
            .select()
            .order("created_at", ascending: false)
            .limit(limit)
            .execute()
            .value
    }

    static func title(slug: String) async throws -> Title {
        try await Supa.client
            .from("titles")
            .select()
            .eq("slug", value: slug)
            .single()
            .execute()
            .value
    }

    static func collections() async throws -> [Collection] {
        try await Supa.client
            .from("collections")
            .select()
            .order("sort_order", ascending: true)
            .execute()
            .value
    }
}
