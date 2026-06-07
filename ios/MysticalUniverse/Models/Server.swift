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
    var isPrivate: Bool
    var titleId: UUID?
    var spoilerGated: Bool

    enum CodingKeys: String, CodingKey {
        case id, name, kind, topic, position
        case serverId = "server_id"
        case categoryId = "category_id"
        case isPrivate = "is_private"
        case titleId = "title_id"
        case spoilerGated = "spoiler_gated"
    }

    // Tolerate older rows / partial selects where the newer flags are absent.
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(UUID.self, forKey: .id)
        serverId = try c.decode(UUID.self, forKey: .serverId)
        categoryId = try c.decodeIfPresent(UUID.self, forKey: .categoryId)
        name = try c.decode(String.self, forKey: .name)
        kind = try c.decode(ChannelKind.self, forKey: .kind)
        topic = try c.decodeIfPresent(String.self, forKey: .topic)
        position = try c.decodeIfPresent(Int.self, forKey: .position) ?? 0
        isPrivate = try c.decodeIfPresent(Bool.self, forKey: .isPrivate) ?? false
        titleId = try c.decodeIfPresent(UUID.self, forKey: .titleId)
        spoilerGated = try c.decodeIfPresent(Bool.self, forKey: .spoilerGated) ?? false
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
    var pinnedAt: Date?
    let createdAt: Date
    let sender: Profile?

    enum CodingKeys: String, CodingKey {
        case id, body, sender
        case channelId = "channel_id"
        case senderId = "sender_id"
        case imageURL = "image_url"
        case replyToId = "reply_to_id"
        case editedAt = "edited_at"
        case pinnedAt = "pinned_at"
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
    var isPrimary: Bool

    enum CodingKeys: String, CodingKey {
        case code, uses
        case serverId = "server_id"
        case expiresAt = "expires_at"
        case maxUses = "max_uses"
        case isPrimary = "is_primary"
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        code = try c.decode(String.self, forKey: .code)
        serverId = try c.decode(UUID.self, forKey: .serverId)
        expiresAt = try c.decodeIfPresent(Date.self, forKey: .expiresAt)
        maxUses = try c.decodeIfPresent(Int.self, forKey: .maxUses)
        uses = try c.decodeIfPresent(Int.self, forKey: .uses) ?? 0
        isPrimary = try c.decodeIfPresent(Bool.self, forKey: .isPrimary) ?? false
    }
}

/// A custom, colored server role (optionally auto-unlocked by a watched title).
struct CustomRole: Codable, Identifiable, Hashable {
    let id: UUID
    let serverId: UUID
    var name: String
    var color: String?
    var position: Int
    var unlockTitleId: UUID?
    let createdAt: Date

    enum CodingKeys: String, CodingKey {
        case id, name, color, position
        case serverId = "server_id"
        case unlockTitleId = "unlock_title_id"
        case createdAt = "created_at"
    }
}

/// Assignment of a custom role to a member.
struct MemberRoleLink: Codable, Hashable {
    let roleId: UUID
    let userId: UUID

    enum CodingKeys: String, CodingKey {
        case roleId = "role_id"
        case userId = "user_id"
    }
}

/// A role that gates visibility of a channel.
struct ChannelRoleGate: Codable, Hashable {
    let channelId: UUID
    let roleId: UUID

    enum CodingKeys: String, CodingKey {
        case channelId = "channel_id"
        case roleId = "role_id"
    }
}

/// Explicit member of a private channel.
struct ChannelMemberRow: Codable, Hashable {
    let channelId: UUID
    let userId: UUID

    enum CodingKeys: String, CodingKey {
        case channelId = "channel_id"
        case userId = "user_id"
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
