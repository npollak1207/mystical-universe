import Foundation
import Supabase

/// Direct messages: inbox, threads, send, ensure-conversation, read marks.
enum MessagingService {

    struct ConversationSummary: Identifiable, Hashable {
        let conversation: Conversation
        let others: [Profile]
        let lastMessage: Message?
        let unread: Bool
        var id: UUID { conversation.id }

        static func == (l: ConversationSummary, r: ConversationSummary) -> Bool { l.id == r.id }
        func hash(into h: inout Hasher) { h.combine(id) }

        var title: String {
            if others.isEmpty { return "Conversation" }
            return others.map(\.displayName).joined(separator: ", ")
        }
    }

    static func inbox(userId: UUID) async throws -> [ConversationSummary] {
        struct Part: Decodable { let conversation_id: UUID; let last_read_at: Date? }
        let mine: [Part] = try await Supa.client.from("conversation_participants")
            .select("conversation_id, last_read_at")
            .eq("user_id", value: userId.uuidString)
            .execute().value
        let convIds = mine.map(\.conversation_id)
        guard !convIds.isEmpty else { return [] }
        let lastReadByConv = Dictionary(mine.map { ($0.conversation_id, $0.last_read_at) }, uniquingKeysWith: { a, _ in a })

        let convs: [Conversation] = try await Supa.client.from("conversations")
            .select()
            .in("id", values: convIds.map(\.uuidString))
            .order("updated_at", ascending: false)
            .execute().value

        struct PartProfile: Decodable { let conversation_id: UUID; let user: Profile? }
        let parts: [PartProfile] = try await Supa.client.from("conversation_participants")
            .select("conversation_id, user:profiles!conversation_participants_user_id_fkey(id, username, display_name, avatar_url)")
            .in("conversation_id", values: convIds.map(\.uuidString))
            .execute().value

        let msgs: [Message] = try await Supa.client.from("messages")
            .select("*, sender:profiles!messages_sender_id_fkey(id, username, display_name, avatar_url)")
            .in("conversation_id", values: convIds.map(\.uuidString))
            .order("created_at", ascending: false)
            .limit(400)
            .execute().value

        var lastByConv: [UUID: Message] = [:]
        for m in msgs where lastByConv[m.conversationId] == nil { lastByConv[m.conversationId] = m }

        return convs.map { conv in
            let others = parts.filter { $0.conversation_id == conv.id }.compactMap(\.user).filter { $0.id != userId }
            let last = lastByConv[conv.id]
            let lastRead = (lastReadByConv[conv.id] ?? nil)
            let unread = last.map { msg in (lastRead == nil || msg.createdAt > lastRead!) && msg.senderId != userId } ?? false
            return ConversationSummary(conversation: conv, others: others, lastMessage: last, unread: unread)
        }
    }

    static func messages(conversationId: UUID) async throws -> [Message] {
        try await Supa.client.from("messages")
            .select("*, sender:profiles!messages_sender_id_fkey(id, username, display_name, avatar_url)")
            .eq("conversation_id", value: conversationId.uuidString)
            .order("created_at", ascending: true)
            .execute().value
    }

    static func send(conversationId: UUID, senderId: UUID, body: String) async throws {
        struct Row: Encodable { let conversation_id: String; let sender_id: String; let body: String }
        _ = try await Supa.client.from("messages")
            .insert(Row(conversation_id: conversationId.uuidString, sender_id: senderId.uuidString, body: body))
            .execute()
    }

    static func markRead(conversationId: UUID, userId: UUID) async throws {
        struct Patch: Encodable { let last_read_at: String }
        _ = try await Supa.client.from("conversation_participants")
            .update(Patch(last_read_at: ISO8601DateFormatter().string(from: Date())))
            .eq("conversation_id", value: conversationId.uuidString)
            .eq("user_id", value: userId.uuidString)
            .execute()
    }

    /// Find (or create) a 1:1 conversation between two users.
    static func ensureDirectConversation(me: UUID, other: UUID) async throws -> Conversation {
        struct Part: Decodable { let conversation_id: UUID }
        let mine: [Part] = try await Supa.client.from("conversation_participants")
            .select("conversation_id").eq("user_id", value: me.uuidString).execute().value
        let myConvIds = Set(mine.map(\.conversation_id))
        if !myConvIds.isEmpty {
            struct PP: Decodable { let conversation_id: UUID; let user_id: UUID }
            let all: [PP] = try await Supa.client.from("conversation_participants")
                .select("conversation_id, user_id")
                .in("conversation_id", values: myConvIds.map(\.uuidString))
                .execute().value
            var members: [UUID: Set<UUID>] = [:]
            for p in all { members[p.conversation_id, default: []].insert(p.user_id) }
            if let existing = members.first(where: { $0.value == Set([me, other]) })?.key {
                return try await Supa.client.from("conversations").select().eq("id", value: existing.uuidString).single().execute().value
            }
        }
        // Create new conversation + participants.
        struct Empty: Encodable {}
        let conv: Conversation = try await Supa.client.from("conversations")
            .insert(Empty()).select().single().execute().value
        struct PartRow: Encodable { let conversation_id: String; let user_id: String }
        _ = try await Supa.client.from("conversation_participants").insert([
            PartRow(conversation_id: conv.id.uuidString, user_id: me.uuidString),
            PartRow(conversation_id: conv.id.uuidString, user_id: other.uuidString),
        ]).execute()
        return conv
    }
}
