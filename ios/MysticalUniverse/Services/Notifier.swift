import Foundation
import Supabase

/// Best-effort notification creation, mirroring `notify()` in the web
/// `src/lib/actions/notifications.ts`. RLS requires `actor_id == auth.uid()`,
/// so `actorId` is always the current user. Self-notifications are skipped.
enum Notifier {
    static func notify(
        recipientId: UUID,
        actorId: UUID,
        kind: NotificationKind,
        articleId: UUID? = nil,
        commentId: UUID? = nil,
        postId: UUID? = nil
    ) async {
        guard recipientId != actorId else { return }
        struct Row: Encodable {
            let recipient_id: String
            let actor_id: String
            let kind: String
            let article_id: String?
            let comment_id: String?
            let post_id: String?
        }
        let row = Row(
            recipient_id: recipientId.uuidString,
            actor_id: actorId.uuidString,
            kind: kind.rawValue,
            article_id: articleId?.uuidString,
            comment_id: commentId?.uuidString,
            post_id: postId?.uuidString
        )
        _ = try? await Supa.client.from("notifications").insert(row).execute()
    }

    /// Unique @usernames referenced in a body (mirrors the web regex).
    static func mentions(in body: String) -> [String] {
        var out = Set<String>()
        let pattern = "@([a-z0-9_]{3,30})"
        guard let re = try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive]) else { return [] }
        let range = NSRange(body.startIndex..., in: body)
        for m in re.matches(in: body, range: range) {
            if let r = Range(m.range(at: 1), in: body) {
                out.insert(String(body[r]).lowercased())
            }
        }
        return Array(out)
    }
}
