import Foundation

/// A threaded article comment with an embedded author.
struct Comment: Codable, Identifiable, Hashable {
    let id: UUID
    let articleId: UUID
    let authorId: UUID
    let parentId: UUID?
    var body: String
    let edited: Bool?
    let hidden: Bool?
    let createdAt: Date
    var updatedAt: Date?

    let author: Profile?

    enum CodingKeys: String, CodingKey {
        case id, body, edited, hidden, author
        case articleId = "article_id"
        case authorId = "author_id"
        case parentId = "parent_id"
        case createdAt = "created_at"
        case updatedAt = "updated_at"
    }

    static func == (lhs: Comment, rhs: Comment) -> Bool { lhs.id == rhs.id }
    func hash(into hasher: inout Hasher) { hasher.combine(id) }
}
