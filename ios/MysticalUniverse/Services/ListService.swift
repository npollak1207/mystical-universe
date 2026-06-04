import Foundation
import Supabase

/// User-curated lists of titles ("My top 10 sci-fi", etc).
enum ListService {

    static func publicLists(limit: Int = 40) async throws -> [UserList] {
        try await Supa.client.from("user_lists")
            .select()
            .eq("is_public", value: true)
            .order("created_at", ascending: false)
            .limit(limit)
            .execute().value
    }

    static func lists(ownerId: UUID) async throws -> [UserList] {
        try await Supa.client.from("user_lists")
            .select()
            .eq("owner_id", value: ownerId.uuidString)
            .order("created_at", ascending: false)
            .execute().value
    }

    /// Titles in a list, ordered by position.
    static func items(listId: UUID) async throws -> [Title] {
        struct Row: Decodable { let position: Int; let title: Title? }
        let rows: [Row] = try await Supa.client.from("user_list_items")
            .select("position, note, title:titles(*)")
            .eq("list_id", value: listId.uuidString)
            .order("position", ascending: true)
            .execute().value
        return rows.sorted { $0.position < $1.position }.compactMap(\.title)
    }

    @discardableResult
    static func createList(ownerId: UUID, title: String, description: String?, isPublic: Bool) async throws -> UserList {
        struct Row: Encodable {
            let owner_id: String; let slug: String; let title: String
            let description: String?; let is_public: Bool
        }
        let slug = Slug.make(title)
        return try await Supa.client.from("user_lists")
            .insert(Row(owner_id: ownerId.uuidString, slug: slug, title: title,
                        description: description, is_public: isPublic))
            .select()
            .single()
            .execute().value
    }

    static func addTitle(listId: UUID, titleId: UUID, position: Int) async throws {
        struct Row: Encodable { let list_id: String; let title_id: String; let position: Int }
        _ = try await Supa.client.from("user_list_items")
            .upsert(Row(list_id: listId.uuidString, title_id: titleId.uuidString, position: position),
                    onConflict: "list_id,title_id")
            .execute()
    }

    static func removeTitle(listId: UUID, titleId: UUID) async throws {
        _ = try await Supa.client.from("user_list_items").delete()
            .eq("list_id", value: listId.uuidString)
            .eq("title_id", value: titleId.uuidString)
            .execute()
    }

    static func deleteList(id: UUID) async throws {
        _ = try await Supa.client.from("user_lists").delete().eq("id", value: id.uuidString).execute()
    }
}

/// Lightweight slugifier shared by lists/articles authoring.
enum Slug {
    static func make(_ s: String) -> String {
        let lower = s.lowercased()
        let allowed = lower.map { ch -> Character in
            (ch.isLetter || ch.isNumber) ? ch : "-"
        }
        var slug = String(allowed)
        while slug.contains("--") { slug = slug.replacingOccurrences(of: "--", with: "-") }
        slug = slug.trimmingCharacters(in: CharacterSet(charactersIn: "-"))
        let suffix = String(UUID().uuidString.prefix(6)).lowercased()
        return (slug.isEmpty ? "item" : slug) + "-" + suffix
    }

    /// Deterministic slug (no random suffix) — for tags, which dedupe by slug.
    static func tag(_ s: String) -> String {
        let allowed = s.lowercased().map { ($0.isLetter || $0.isNumber) ? $0 : "-" }
        var slug = String(allowed)
        while slug.contains("--") { slug = slug.replacingOccurrences(of: "--", with: "-") }
        slug = slug.trimmingCharacters(in: CharacterSet(charactersIn: "-"))
        return slug.isEmpty ? "tag" : slug
    }
}
