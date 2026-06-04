import Foundation
import Supabase

/// Uploads to the public `media` bucket + a studio media library.
enum MediaService {

    /// Upload image data under a prefix (e.g. "posts", "media"); returns public URL.
    static func upload(data: Data, prefix: String, ext: String = "jpg", contentType: String = "image/jpeg") async throws -> String {
        let path = "\(prefix)/\(UUID().uuidString).\(ext)"
        try await Supa.client.storage.from("media").upload(
            path, data: data,
            options: FileOptions(cacheControl: "3600", contentType: contentType, upsert: false)
        )
        return try Supa.client.storage.from("media").getPublicURL(path: path).absoluteString
    }

    struct MediaItem: Identifiable, Hashable {
        let name: String
        let url: String
        var id: String { name }
    }

    /// List objects under a folder of the media bucket (studio library).
    static func list(prefix: String = "media", limit: Int = 100) async throws -> [MediaItem] {
        let files = try await Supa.client.storage.from("media")
            .list(path: prefix, options: SearchOptions(limit: limit, sortBy: SortBy(column: "created_at", order: "desc")))
        return files.compactMap { file in
            guard !file.name.hasSuffix("/") else { return nil }
            let path = "\(prefix)/\(file.name)"
            let url = (try? Supa.client.storage.from("media").getPublicURL(path: path).absoluteString) ?? ""
            return MediaItem(name: file.name, url: url)
        }
    }

    static func delete(prefix: String, name: String) async throws {
        _ = try await Supa.client.storage.from("media").remove(paths: ["\(prefix)/\(name)"])
    }
}
