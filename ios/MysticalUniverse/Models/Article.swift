import Foundation

/// An article / review / list. Decodes the embedded shape produced by the
/// `ARTICLE_SELECT` query (category, author, tags, linked title), mirroring
/// `mapArticle` on the web. `tags` and `linkedTitle` are surfaced as flat
/// computed properties.
struct Article: Codable, Identifiable, Hashable {
    let id: UUID
    let slug: String
    let title: String
    let dek: String?
    var body: String
    let heroImageURL: String?
    let categoryId: UUID?
    let authorId: UUID
    let status: ArticleStatus
    let kind: ArticleKind
    let source: ArticleSource?
    let featured: Bool
    let viewCount: Int
    let commentCount: Int
    let readingMinutes: Int
    let reviewScore: Double?
    let reviewVerdict: String?
    let pros: [String]?
    let cons: [String]?
    let whereToWatch: String?
    let youtubeVideoId: String?
    let metaDescription: String?
    let ogImageURL: String?
    let publishedAt: Date?
    let createdAt: Date
    let theme: ArticleTheme?

    // Embedded relations (from the select string).
    let category: Category?
    let author: Profile?
    private let articleTags: [ArticleTagJoin]?
    private let titleRef: Title?

    var tags: [Tag] { (articleTags ?? []).compactMap { $0.tag } }
    var linkedTitle: Title? { titleRef }

    enum CodingKeys: String, CodingKey {
        case id, slug, title, dek, body, status, kind, source, featured, pros, cons, category, author, theme
        case heroImageURL = "hero_image_url"
        case categoryId = "category_id"
        case authorId = "author_id"
        case viewCount = "view_count"
        case commentCount = "comment_count"
        case readingMinutes = "reading_minutes"
        case reviewScore = "review_score"
        case reviewVerdict = "review_verdict"
        case whereToWatch = "where_to_watch"
        case youtubeVideoId = "youtube_video_id"
        case metaDescription = "meta_description"
        case ogImageURL = "og_image_url"
        case publishedAt = "published_at"
        case scheduledAt = "scheduled_at"
        case createdAt = "created_at"
        case articleTags = "article_tags"
        case titleRef = "title_ref"
    }

    let scheduledAt: Date?

    static func == (lhs: Article, rhs: Article) -> Bool { lhs.id == rhs.id }
    func hash(into hasher: inout Hasher) { hasher.combine(id) }
}

/// The `article_tags(tag:tags(*))` join rows.
struct ArticleTagJoin: Codable, Hashable {
    let tag: Tag?
}

struct ArticleRevision: Codable, Identifiable, Hashable {
    let id: UUID
    let articleId: UUID
    let title: String
    let dek: String?
    let body: String
    let createdAt: Date
    enum CodingKeys: String, CodingKey {
        case id, title, dek, body
        case articleId = "article_id"
        case createdAt = "created_at"
    }
}
