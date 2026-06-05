import Foundation
import Supabase

/// Reads + writes for Discord-like servers/channels. Creation and invite
/// redemption go through WebAPI (server-side, privileged); everything else is
/// direct PostgREST under RLS.
enum ServerService {
    private static let MSG_SELECT =
        "*, sender:profiles!channel_messages_sender_id_fkey(id, username, display_name, avatar_url)"

    // MARK: Reads

    static func myServers(userId: UUID) async throws -> [MyServer] {
        try await Supa.client
            .from("server_members")
            .select("role, server:servers!server_members_server_id_fkey(*)")
            .eq("user_id", value: userId.uuidString)
            .order("joined_at", ascending: true)
            .execute().value
    }

    static func publicServers(limit: Int = 60) async throws -> [Server] {
        try await Supa.client.from("servers").select()
            .eq("is_public", value: true)
            .order("created_at", ascending: false)
            .limit(limit).execute().value
    }

    static func myRole(serverId: UUID, userId: UUID) async throws -> ServerRole? {
        struct Row: Decodable { let role: ServerRole }
        let rows: [Row] = try await Supa.client.from("server_members").select("role")
            .eq("server_id", value: serverId.uuidString)
            .eq("user_id", value: userId.uuidString)
            .limit(1).execute().value
        return rows.first?.role
    }

    static func channels(serverId: UUID) async throws -> [Channel] {
        try await Supa.client.from("channels").select()
            .eq("server_id", value: serverId.uuidString)
            .order("position", ascending: true).execute().value
    }

    static func messages(channelId: UUID, limit: Int = 80) async throws -> [ChannelMessage] {
        let rows: [ChannelMessage] = try await Supa.client.from("channel_messages")
            .select(MSG_SELECT)
            .eq("channel_id", value: channelId.uuidString)
            .order("created_at", ascending: false)
            .limit(limit).execute().value
        return rows.reversed()
    }

    static func members(serverId: UUID) async throws -> [ServerMemberRow] {
        try await Supa.client.from("server_members")
            .select("role, profile:profiles!server_members_user_id_fkey(id, username, display_name, avatar_url)")
            .eq("server_id", value: serverId.uuidString).execute().value
    }

    static func invites(serverId: UUID) async throws -> [ServerInvite] {
        try await Supa.client.from("server_invites").select()
            .eq("server_id", value: serverId.uuidString)
            .order("created_at", ascending: false).execute().value
    }

    // MARK: Writes (RLS permits members / managers)

    static func send(channelId: UUID, senderId: UUID, body: String, imageURL: String? = nil, replyToId: UUID? = nil) async throws {
        struct Row: Encodable {
            let channel_id: String; let sender_id: String; let body: String
            let image_url: String?; let reply_to_id: String?
        }
        _ = try await Supa.client.from("channel_messages")
            .insert(Row(channel_id: channelId.uuidString, sender_id: senderId.uuidString, body: body,
                        image_url: imageURL, reply_to_id: replyToId?.uuidString)).execute()
    }

    static func editMessage(id: UUID, body: String) async throws {
        struct Patch: Encodable { let body: String; let edited_at: String }
        _ = try await Supa.client.from("channel_messages")
            .update(Patch(body: body, edited_at: ISO8601DateFormatter().string(from: Date())))
            .eq("id", value: id.uuidString).execute()
    }

    static func deleteMessage(id: UUID) async throws {
        _ = try await Supa.client.from("channel_messages").delete().eq("id", value: id.uuidString).execute()
    }

    static func reactions(channelId: UUID) async throws -> [ChannelReaction] {
        try await Supa.client.from("channel_message_reactions")
            .select("message_id, emoji, user_id")
            .eq("channel_id", value: channelId.uuidString).execute().value
    }

    static func toggleReaction(messageId: UUID, channelId: UUID, userId: UUID, emoji: String) async throws {
        struct Row: Decodable { let emoji: String }
        let existing: [Row] = try await Supa.client.from("channel_message_reactions")
            .select("emoji")
            .eq("message_id", value: messageId.uuidString)
            .eq("user_id", value: userId.uuidString)
            .eq("emoji", value: emoji)
            .execute().value
        if existing.isEmpty {
            struct Ins: Encodable { let message_id: String; let channel_id: String; let user_id: String; let emoji: String }
            _ = try await Supa.client.from("channel_message_reactions")
                .insert(Ins(message_id: messageId.uuidString, channel_id: channelId.uuidString, user_id: userId.uuidString, emoji: emoji))
                .execute()
        } else {
            _ = try await Supa.client.from("channel_message_reactions").delete()
                .eq("message_id", value: messageId.uuidString)
                .eq("user_id", value: userId.uuidString)
                .eq("emoji", value: emoji).execute()
        }
    }

    static func createChannel(serverId: UUID, name: String, kind: ChannelKind) async throws {
        struct Row: Encodable { let server_id: String; let name: String; let kind: String }
        _ = try await Supa.client.from("channels")
            .insert(Row(server_id: serverId.uuidString, name: Slug.make(name), kind: kind.rawValue)).execute()
    }

    static func deleteChannel(id: UUID) async throws {
        _ = try await Supa.client.from("channels").delete().eq("id", value: id.uuidString).execute()
    }

    static func joinPublic(serverId: UUID, userId: UUID) async throws {
        struct Row: Encodable { let server_id: String; let user_id: String; let role: String }
        _ = try await Supa.client.from("server_members")
            .upsert(Row(server_id: serverId.uuidString, user_id: userId.uuidString, role: "member"),
                    onConflict: "server_id,user_id").execute()
    }

    static func leave(serverId: UUID, userId: UUID) async throws {
        _ = try await Supa.client.from("server_members").delete()
            .eq("server_id", value: serverId.uuidString)
            .eq("user_id", value: userId.uuidString)
            .neq("role", value: "owner").execute()
    }

    static func setRole(serverId: UUID, userId: UUID, role: ServerRole) async throws {
        struct Patch: Encodable { let role: String }
        _ = try await Supa.client.from("server_members").update(Patch(role: role.rawValue))
            .eq("server_id", value: serverId.uuidString)
            .eq("user_id", value: userId.uuidString)
            .neq("role", value: "owner").execute()
    }

    static func kick(serverId: UUID, userId: UUID) async throws {
        try await leave(serverId: serverId, userId: userId)
    }

    static func createInvite(serverId: UUID, createdBy: UUID, expiresDays: Int?, maxUses: Int?) async throws {
        struct Row: Encodable {
            let code: String; let server_id: String; let created_by: String
            let expires_at: String?; let max_uses: Int?
        }
        let code = String(UUID().uuidString.replacingOccurrences(of: "-", with: "").prefix(8))
        let expires = expiresDays.map {
            ISO8601DateFormatter().string(from: Date().addingTimeInterval(Double($0) * 86_400))
        }
        _ = try await Supa.client.from("server_invites")
            .insert(Row(code: code, server_id: serverId.uuidString, created_by: createdBy.uuidString,
                        expires_at: expires, max_uses: maxUses)).execute()
    }

    static func deleteInvite(code: String) async throws {
        _ = try await Supa.client.from("server_invites").delete().eq("code", value: code).execute()
    }
}
