import Foundation

// MARK: - Direct messages

struct Conversation: Codable, Identifiable, Hashable {
    let id: UUID
    let createdAt: Date
    var updatedAt: Date

    enum CodingKeys: String, CodingKey {
        case id
        case createdAt = "created_at"
        case updatedAt = "updated_at"
    }
}

struct Message: Codable, Identifiable, Hashable {
    let id: UUID
    let conversationId: UUID
    let senderId: UUID
    var body: String
    let createdAt: Date

    let sender: Profile?

    enum CodingKeys: String, CodingKey {
        case id, body, sender
        case conversationId = "conversation_id"
        case senderId = "sender_id"
        case createdAt = "created_at"
    }

    static func == (lhs: Message, rhs: Message) -> Bool { lhs.id == rhs.id }
    func hash(into hasher: inout Hasher) { hasher.combine(id) }
}

// MARK: - Watch parties

struct WatchParty: Codable, Identifiable, Hashable {
    let id: UUID
    let titleId: UUID?
    let hostId: UUID
    var name: String
    var description: String?
    let scheduledAt: Date
    let createdAt: Date

    let host: Profile?
    private let titleRef: Title?
    var title: Title? { titleRef }

    enum CodingKeys: String, CodingKey {
        case id, name, description, host
        case titleId = "title_id"
        case hostId = "host_id"
        case scheduledAt = "scheduled_at"
        case createdAt = "created_at"
        case titleRef = "title_ref"
    }

    static func == (lhs: WatchParty, rhs: WatchParty) -> Bool { lhs.id == rhs.id }
    func hash(into hasher: inout Hasher) { hasher.combine(id) }
}

struct WatchPartyMessage: Codable, Identifiable, Hashable {
    let id: UUID
    let partyId: UUID
    let userId: UUID
    var body: String
    let createdAt: Date

    let user: Profile?

    enum CodingKeys: String, CodingKey {
        case id, body, user
        case partyId = "party_id"
        case userId = "user_id"
        case createdAt = "created_at"
    }

    static func == (lhs: WatchPartyMessage, rhs: WatchPartyMessage) -> Bool { lhs.id == rhs.id }
    func hash(into hasher: inout Hasher) { hasher.combine(id) }
}

// MARK: - User lists

struct UserList: Codable, Identifiable, Hashable {
    let id: UUID
    let ownerId: UUID
    let slug: String
    var title: String
    var description: String?
    var isPublic: Bool
    let createdAt: Date

    enum CodingKeys: String, CodingKey {
        case id, slug, title, description
        case ownerId = "owner_id"
        case isPublic = "is_public"
        case createdAt = "created_at"
    }
}
