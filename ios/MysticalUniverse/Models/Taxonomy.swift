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

    enum CodingKeys: String, CodingKey {
        case id, slug, name, description
        case coverImageURL = "cover_image_url"
        case sortOrder = "sort_order"
    }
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
