import Foundation

/// A social post (status update). Supports text, an attached title/article,
/// images, video, polls, replies (parentId) and reposts (repostOf). Decodes
/// an embedded `author` and optional attached `title`/`article`.
struct Post: Codable, Identifiable, Hashable {
    let id: UUID
    let authorId: UUID
    var body: String
    let titleId: UUID?
    let articleId: UUID?
    let imageURL: String?
    let imageURLs: [String]?
    let videoURL: String?
    let linkURL: String?
    let linkTitle: String?
    let linkDescription: String?
    let linkImage: String?
    let parentId: UUID?
    let repostOf: UUID?
    let likeCount: Int
    let replyCount: Int
    let repostCount: Int
    let edited: Bool?
    let season: Int?
    let episode: Int?
    let replyScope: String?
    let createdAt: Date

    // Embedded relations.
    let author: Profile?
    private let titleRef: Title?
    let articleRef: ArticleRef?
    let pollOptions: [PollOption]?
    /// The original post for a repost/quote — hydrated separately (not decoded),
    /// because a posts→posts embed empties the feed (matches the web approach).
    var reposted: RepostedPost? = nil
    var attachedTitle: Title? { titleRef }
    var isPoll: Bool { !(pollOptions ?? []).isEmpty }
    var hasLink: Bool { (linkURL ?? "").isEmpty == false }

    enum CodingKeys: String, CodingKey {
        case id, body, edited, season, episode, author
        case replyScope = "reply_scope"
        case authorId = "author_id"
        case titleId = "title_id"
        case articleId = "article_id"
        case imageURL = "image_url"
        case imageURLs = "image_urls"
        case videoURL = "video_url"
        case linkURL = "link_url"
        case linkTitle = "link_title"
        case linkDescription = "link_description"
        case linkImage = "link_image"
        case parentId = "parent_id"
        case repostOf = "repost_of"
        case likeCount = "like_count"
        case replyCount = "reply_count"
        case repostCount = "repost_count"
        case createdAt = "created_at"
        case titleRef = "title_ref"
        case articleRef = "article_ref"
        case pollOptions = "poll_options"
    }

    static func == (lhs: Post, rhs: Post) -> Bool { lhs.id == rhs.id }
    func hash(into hasher: inout Hasher) { hasher.combine(id) }
}

/// The original post shown inside a repost/quote card.
struct RepostedPost: Identifiable, Hashable {
    let id: UUID
    let author: Profile?
    let body: String
    let titleName: String?
    let imageURL: String?
}

/// Lightweight article reference for the "shared article" card on a post.
struct ArticleRef: Codable, Hashable {
    let id: UUID
    let slug: String
    let title: String
    let heroImageURL: String?
    enum CodingKeys: String, CodingKey {
        case id, slug, title
        case heroImageURL = "hero_image_url"
    }
}

struct PollOption: Codable, Identifiable, Hashable {
    let id: UUID
    let postId: UUID?
    let label: String
    let position: Int

    enum CodingKeys: String, CodingKey {
        case id, label, position
        case postId = "post_id"
    }
}
