import Foundation

/// String-backed enums that mirror the Postgres enum types. Each is
/// lenient: an unknown value coming from the DB decodes to `.unknown`
/// instead of throwing, so a new server-side variant never crashes the app.

enum UserRole: String, Codable, Hashable {
    case reader, author, admin, unknown
    init(from decoder: Decoder) throws {
        self = UserRole(rawValue: (try? decoder.singleValueContainer().decode(String.self)) ?? "") ?? .unknown
    }
}

enum ArticleStatus: String, Codable, Hashable {
    case draft, published, unknown
    init(from decoder: Decoder) throws {
        self = ArticleStatus(rawValue: (try? decoder.singleValueContainer().decode(String.self)) ?? "") ?? .unknown
    }
}

enum ArticleSource: String, Codable, Hashable {
    case manual, youtube, unknown
    init(from decoder: Decoder) throws {
        self = ArticleSource(rawValue: (try? decoder.singleValueContainer().decode(String.self)) ?? "") ?? .unknown
    }
}

enum ArticleKind: String, Codable, Hashable {
    case standard, review, list, unknown
    init(from decoder: Decoder) throws {
        self = ArticleKind(rawValue: (try? decoder.singleValueContainer().decode(String.self)) ?? "") ?? .unknown
    }
}

enum TitleKind: String, Codable, Hashable {
    case movie, tv, other, unknown
    init(from decoder: Decoder) throws {
        self = TitleKind(rawValue: (try? decoder.singleValueContainer().decode(String.self)) ?? "") ?? .unknown
    }

    var label: String {
        switch self {
        case .movie: return "Movie"
        case .tv: return "TV"
        case .other: return "Other"
        case .unknown: return ""
        }
    }
}

enum ReactionKind: String, Codable, Hashable, CaseIterable {
    case like, love, mind_blown, scared, fire

    var emoji: String {
        switch self {
        case .like: return "👍"
        case .love: return "❤️"
        case .mind_blown: return "🤯"
        case .scared: return "😱"
        case .fire: return "🔥"
        }
    }

    /// Human-readable name for VoiceOver labels.
    var label: String {
        switch self {
        case .like: return "Like"
        case .love: return "Love"
        case .mind_blown: return "Mind blown"
        case .scared: return "Scared"
        case .fire: return "Fire"
        }
    }
}

enum NotificationKind: String, Codable, Hashable {
    case reply, mention, reaction, comment_vote, follow, unknown
    init(from decoder: Decoder) throws {
        self = NotificationKind(rawValue: (try? decoder.singleValueContainer().decode(String.self)) ?? "") ?? .unknown
    }
}

enum FollowTarget: String, Codable, Hashable {
    case user, category, title, tag
}
