import Foundation
import Supabase

/// Profile editing + avatar/banner uploads to the public `media` bucket.
enum SettingsService {

    static func updateProfile(userId: UUID, displayName: String, bio: String?, links: [ProfileLink]) async throws {
        struct Patch: Encodable {
            let display_name: String
            let bio: String?
            let links: [ProfileLink]
        }
        _ = try await Supa.client.from("profiles")
            .update(Patch(display_name: displayName, bio: bio, links: links))
            .eq("id", value: userId.uuidString)
            .execute()
    }

    /// Upload image data and set it as the avatar or banner. Returns the URL.
    @discardableResult
    static func uploadImage(userId: UUID, data: Data, kind: ImageKind) async throws -> String {
        let path = "avatars/\(userId.uuidString)-\(kind.rawValue)-\(UUID().uuidString.prefix(8)).jpg"
        try await Supa.client.storage.from("media").upload(
            path, data: data,
            options: FileOptions(cacheControl: "3600", contentType: "image/jpeg", upsert: true)
        )
        let publicURL = try Supa.client.storage.from("media").getPublicURL(path: path).absoluteString

        struct AvatarPatch: Encodable { let avatar_url: String }
        struct BannerPatch: Encodable { let banner_url: String }
        switch kind {
        case .avatar:
            _ = try await Supa.client.from("profiles").update(AvatarPatch(avatar_url: publicURL)).eq("id", value: userId.uuidString).execute()
        case .banner:
            _ = try await Supa.client.from("profiles").update(BannerPatch(banner_url: publicURL)).eq("id", value: userId.uuidString).execute()
        }
        return publicURL
    }

    enum ImageKind: String { case avatar, banner }
}
