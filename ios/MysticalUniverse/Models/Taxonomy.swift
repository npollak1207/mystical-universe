import Foundation

struct Category: Codable, Identifiable, Hashable {
    let id: UUID
    let slug: String
    let name: String
    var description: String?
    var accentColor: String?
    var sortOrder: Int?

    enum CodingKeys: String, CodingKey {
        case id, slug, name, description
        case accentColor = "accent_color"
        case sortOrder = "sort_order"
    }
}

struct Tag: Codable, Identifiable, Hashable {
    let id: UUID
    let slug: String
    let name: String
}

struct Collection: Codable, Identifiable, Hashable {
    let id: UUID
    let slug: String
    let name: String
    var description: String?
    var coverImageURL: String?
    var sortOrder: Int?
    var sortMode: String?
    var maxItems: Int?
    var rules: CollectionRules?

    enum CodingKeys: String, CodingKey {
        case id, slug, name, description, rules
        case coverImageURL = "cover_image_url"
        case sortOrder = "sort_order"
        case sortMode = "sort_mode"
        case maxItems = "max_items"
    }
}

// MARK: - Smart-collection rules (mirrors web lib/collection-rules.ts)

/// A polymorphic rule value: a list of ids, free text, a number, or a flag.
/// Encodes/decodes to the same JSON the web app stores in `collections.rules`.
enum RuleValue: Codable, Hashable {
    case ids([String])
    case text(String)
    case number(Double)
    case flag(Bool)

    init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if let v = try? c.decode([String].self) { self = .ids(v); return }
        if let v = try? c.decode(Bool.self) { self = .flag(v); return }
        if let v = try? c.decode(Double.self) { self = .number(v); return }
        if let v = try? c.decode(String.self) { self = .text(v); return }
        self = .text("")
    }

    func encode(to encoder: Encoder) throws {
        var c = encoder.singleValueContainer()
        switch self {
        case .ids(let v): try c.encode(v)
        case .text(let v): try c.encode(v)
        case .number(let v): try c.encode(v)
        case .flag(let v): try c.encode(v)
        }
    }

    var ids: [String] { if case .ids(let v) = self { return v } else { return [] } }
    var text: String { if case .text(let v) = self { return v } else { return "" } }
    var number: Double { if case .number(let v) = self { return v } else { return 0 } }
    var flag: Bool { if case .flag(let v) = self { return v } else { return false } }
}

struct RuleCondition: Identifiable, Codable, Hashable {
    var id: UUID = UUID()
    var field: String
    var value: RuleValue
    var negate: Bool?
    var op: String?

    enum CodingKeys: String, CodingKey { case field, value, negate, op }
}

struct CollectionRules: Codable, Hashable {
    var match: String  // "all" | "any"
    var conditions: [RuleCondition]
}

/// Lightweight {id, name} option used by the rule builder + AI request bodies.
struct NamedID: Identifiable, Codable, Hashable {
    let id: String
    let name: String
}

/// A movie / show / other entity that articles, posts, lists and parties
/// can be tagged to. Carries optional TMDB enrichment.
struct Title: Codable, Identifiable, Hashable {
    let id: UUID
    let slug: String
    let name: String
    var kind: TitleKind
    var synopsis: String?
    var posterURL: String?
    var backdropURL: String?
    var releaseDate: String?   // date-only column ("yyyy-MM-dd"); kept as String
    var trailerYouTubeId: String?
    var whereToWatch: String?
    var runtime: Int?
    var genres: [String]?
    var tmdbRating: Double?
    var tagline: String?

    enum CodingKeys: String, CodingKey {
        case id, slug, name, kind, synopsis, runtime, genres, tagline
        case posterURL = "poster_url"
        case backdropURL = "backdrop_url"
        case releaseDate = "release_date"
        case trailerYouTubeId = "trailer_youtube_id"
        case whereToWatch = "where_to_watch"
        case tmdbRating = "tmdb_rating"
    }

    var releaseYear: String? {
        guard let releaseDate, releaseDate.count >= 4 else { return nil }
        return String(releaseDate.prefix(4))
    }
}
