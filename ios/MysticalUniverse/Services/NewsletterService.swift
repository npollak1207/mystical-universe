import Foundation
import Supabase

/// Newsletter subscription (insert-only; the list isn't publicly readable).
enum NewsletterService {
    static func subscribe(email: String) async throws {
        struct Row: Encodable { let email: String }
        _ = try await Supa.client.from("newsletter_subscribers").insert(Row(email: email)).execute()
    }
}
