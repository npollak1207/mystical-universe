import Foundation

/// An in-app notification (reply / mention / reaction / comment_vote / follow),
/// with the acting user embedded.
struct AppNotification: Codable, Identifiable, Hashable {
    let id: UUID
    let recipientId: UUID
    let actorId: UUID
    let kind: NotificationKind
    let articleId: UUID?
    let commentId: UUID?
    let postId: UUID?
    let readAt: Date?
    let createdAt: Date

    let actor: Profile?

    var isUnread: Bool { readAt == nil }

    enum CodingKeys: String, CodingKey {
        case id, kind, actor
        case recipientId = "recipient_id"
        case actorId = "actor_id"
        case articleId = "article_id"
        case commentId = "comment_id"
        case postId = "post_id"
        case readAt = "read_at"
        case createdAt = "created_at"
    }

    static func == (lhs: AppNotification, rhs: AppNotification) -> Bool { lhs.id == rhs.id }
    func hash(into hasher: inout Hasher) { hasher.combine(id) }
}
