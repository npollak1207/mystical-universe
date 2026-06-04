import Foundation

/// A member profile. Used both for full rows (settings, profile page) and
/// for the lightweight author embed on articles/posts, so most fields are
/// optional — a minimal `{ id, username, display_name, avatar_url }` embed
/// decodes just as well as a full row.
struct Profile: Codable, Identifiable, Hashable {
    let id: UUID
    let username: String
    let displayName: String
    let avatarURL: String?
    var bannerURL: String?
    var bio: String?
    var role: UserRole?
    var spotlight: Int?
    var links: [ProfileLink]?
    var createdAt: Date?

    enum CodingKeys: String, CodingKey {
        case id, username, bio, role, spotlight, links
        case displayName = "display_name"
        case avatarURL = "avatar_url"
        case bannerURL = "banner_url"
        case createdAt = "created_at"
    }

    static func == (lhs: Profile, rhs: Profile) -> Bool { lhs.id == rhs.id }
    func hash(into hasher: inout Hasher) { hasher.combine(id) }
}

struct ProfileLink: Codable, Hashable {
    let label: String
    let url: String
}

/// Aggregate stats shown on a profile (computed app-side from counts).
struct ProfileStats: Hashable {
    var articleCount: Int = 0
    var followerCount: Int = 0
    var followingCount: Int = 0
}
