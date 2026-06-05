import Foundation

// Discord-like communities. Mirrors the web `servers`/`channels`/
// `channel_messages`/`server_members`/`server_invites` tables.

enum ServerRole: String, Codable, Hashable { case owner, admin, member }
enum ChannelKind: String, Codable, Hashable { case text, voice }

struct Server: Codable, Identifiable, Hashable {
    let id: UUID
    let slug: String
    let name: String
    var description: String?
    var iconURL: String?
    let ownerId: UUID
    var isPublic: Bool
    let createdAt: Date

    enum CodingKeys: String, CodingKey {
        case id, slug, name, description
        case iconURL = "icon_url"
        case ownerId = "owner_id"
        case isPublic = "is_public"
        case createdAt = "created_at"
    }
}

struct Channel: Codable, Identifiable, Hashable {
    let id: UUID
    let serverId: UUID
    var categoryId: UUID?
    var name: String
    var kind: ChannelKind
    var topic: String?
    var position: Int

    enum CodingKeys: String, CodingKey {
        case id, name, kind, topic, position
        case serverId = "server_id"
        case categoryId = "category_id"
    }
}

struct ChannelMessage: Codable, Identifiable, Hashable {
    let id: UUID
    let channelId: UUID
    let senderId: UUID
    var body: String
    var imageURL: String?
    var replyToId: UUID?
    var editedAt: Date?
    let createdAt: Date
    let sender: Profile?

    enum CodingKeys: String, CodingKey {
        case id, body, sender
        case channelId = "channel_id"
        case senderId = "sender_id"
        case imageURL = "image_url"
        case replyToId = "reply_to_id"
        case editedAt = "edited_at"
        case createdAt = "created_at"
    }
}

struct ChannelReaction: Codable, Hashable {
    let messageId: UUID
    let emoji: String
    let userId: UUID

    enum CodingKeys: String, CodingKey {
        case emoji
        case messageId = "message_id"
        case userId = "user_id"
    }
}

struct ServerInvite: Codable, Identifiable, Hashable {
    var id: String { code }
    let code: String
    let serverId: UUID
    var expiresAt: Date?
    var maxUses: Int?
    var uses: Int

    enum CodingKeys: String, CodingKey {
        case code, uses
        case serverId = "server_id"
        case expiresAt = "expires_at"
        case maxUses = "max_uses"
    }
}

/// A server membership joined to its profile (for the member list).
struct ServerMemberRow: Codable, Identifiable, Hashable {
    var id: UUID { profile?.id ?? UUID() }
    let role: ServerRole
    let profile: Profile?
}

/// One of the current user's memberships, joined to the server (for the list).
struct MyServer: Codable, Hashable {
    let role: ServerRole
    let server: Server?
}
