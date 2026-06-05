import Foundation
import Supabase

/// Staff CRUD for titles and collections (manual entries). TMDB import stays
/// server-side; this covers hand-created entities.
enum EntityService {

    // MARK: Titles

    @discardableResult
    static func createTitle(name: String, kind: TitleKind, synopsis: String?, posterURL: String?,
                            releaseDate: String?, whereToWatch: String?) async throws -> Title {
        struct Row: Encodable {
            let slug: String; let name: String; let kind: String; let synopsis: String?
            let poster_url: String?; let release_date: String?; let where_to_watch: String?
        }
        return try await Supa.client.from("titles")
            .insert(Row(slug: Slug.make(name), name: name, kind: kind.rawValue, synopsis: synopsis,
                        poster_url: posterURL, release_date: releaseDate, where_to_watch: whereToWatch))
            .select().single().execute().value
    }

    static func updateTitle(id: UUID, name: String, kind: TitleKind, synopsis: String?, posterURL: String?, whereToWatch: String?) async throws {
        struct Patch: Encodable { let name: String; let kind: String; let synopsis: String?; let poster_url: String?; let where_to_watch: String? }
        _ = try await Supa.client.from("titles")
            .update(Patch(name: name, kind: kind.rawValue, synopsis: synopsis, poster_url: posterURL, where_to_watch: whereToWatch))
            .eq("id", value: id.uuidString).execute()
    }

    static func deleteTitle(id: UUID) async throws {
        _ = try await Supa.client.from("titles").delete().eq("id", value: id.uuidString).execute()
    }

    // MARK: Collections
    //
    // Writes go through the web app's /api/m/collections endpoints (not direct
    // PostgREST) so the smart-membership sync runs server-side, matching the web
    // studio. Reads stay on the SDK (ContentService).

    static func deleteCollection(id: UUID) async throws {
        try await WebAPI.deleteCollection(id: id)
    }

    static func addArticleToCollection(articleId: UUID, collectionId: UUID) async throws {
        struct Row: Encodable { let article_id: String; let collection_id: String }
        _ = try await Supa.client.from("article_collections")
            .upsert(Row(article_id: articleId.uuidString, collection_id: collectionId.uuidString), onConflict: "article_id,collection_id")
            .execute()
    }
}
