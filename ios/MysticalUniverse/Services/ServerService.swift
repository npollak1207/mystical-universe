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

    static func createChannel(
        serverId: UUID, name: String, kind: ChannelKind,
        topic: String? = nil, categoryId: UUID? = nil,
        isPrivate: Bool = false, titleId: UUID? = nil, spoilerGated: Bool = false
    ) async throws {
        struct Row: Encodable {
            let server_id: String; let name: String; let kind: String
            let topic: String?; let category_id: String?; let is_private: Bool
            let title_id: String?; let spoiler_gated: Bool
        }
        _ = try await Supa.client.from("channels")
            .insert(Row(server_id: serverId.uuidString, name: Slug.make(name), kind: kind.rawValue,
                        topic: topic, category_id: categoryId?.uuidString, is_private: isPrivate,
                        title_id: titleId?.uuidString, spoiler_gated: spoilerGated && titleId != nil)).execute()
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

    /// The server's permanent invite code, creating one if missing (managers only via RLS).
    static func ensurePrimaryInvite(serverId: UUID, userId: UUID) async throws -> String {
        let existing = try await invites(serverId: serverId)
        if let p = existing.first(where: { $0.isPrimary }) { return p.code }
        struct Row: Encodable { let code: String; let server_id: String; let created_by: String; let is_primary: Bool }
        let code = String(UUID().uuidString.replacingOccurrences(of: "-", with: "").prefix(8))
        _ = try await Supa.client.from("server_invites")
            .insert(Row(code: code, server_id: serverId.uuidString, created_by: userId.uuidString, is_primary: true)).execute()
        return code
    }

    // MARK: Title binding + discovery

    static func titleById(_ id: UUID) async throws -> Title? {
        let rows: [Title] = try await Supa.client.from("titles").select()
            .eq("id", value: id.uuidString).limit(1).execute().value
        return rows.first
    }

    static func searchTitles(_ query: String, limit: Int = 8) async throws -> [Title] {
        let q = query.trimmingCharacters(in: .whitespaces)
        guard q.count >= 2 else { return [] }
        return try await Supa.client.from("titles").select()
            .ilike("name", pattern: "%\(q)%")
            .order("release_date", ascending: false)
            .limit(limit).execute().value
    }

    /// Public servers that have a channel bound to a title ("communities about this title").
    static func serversForTitle(_ titleId: UUID) async throws -> [Server] {
        struct Row: Decodable { let server: Server? }
        let rows: [Row] = try await Supa.client.from("channels")
            .select("server:servers!channels_server_id_fkey!inner(*)")
            .eq("title_id", value: titleId.uuidString).execute().value
        var seen = Set<UUID>(); var out: [Server] = []
        for r in rows { if let s = r.server, s.isPublic, !seen.contains(s.id) { seen.insert(s.id); out.append(s) } }
        return out
    }

    // MARK: Custom roles

    static func roles(serverId: UUID) async throws -> [CustomRole] {
        try await Supa.client.from("server_roles").select()
            .eq("server_id", value: serverId.uuidString)
            .order("position", ascending: false).execute().value
    }

    static func memberRoleLinks(serverId: UUID) async throws -> [MemberRoleLink] {
        try await Supa.client.from("member_roles").select("role_id, user_id")
            .eq("server_id", value: serverId.uuidString).execute().value
    }

    static func createRole(serverId: UUID, name: String, color: String?, unlockTitleId: UUID?) async throws {
        struct Row: Encodable { let server_id: String; let name: String; let color: String?; let unlock_title_id: String? }
        _ = try await Supa.client.from("server_roles")
            .insert(Row(server_id: serverId.uuidString, name: name, color: color, unlock_title_id: unlockTitleId?.uuidString)).execute()
    }

    static func deleteRole(id: UUID) async throws {
        _ = try await Supa.client.from("server_roles").delete().eq("id", value: id.uuidString).execute()
    }

    static func assignRole(serverId: UUID, roleId: UUID, userId: UUID) async throws {
        struct Row: Encodable { let server_id: String; let role_id: String; let user_id: String }
        _ = try await Supa.client.from("member_roles")
            .upsert(Row(server_id: serverId.uuidString, role_id: roleId.uuidString, user_id: userId.uuidString),
                    onConflict: "role_id,user_id").execute()
    }

    static func unassignRole(roleId: UUID, userId: UUID) async throws {
        _ = try await Supa.client.from("member_roles").delete()
            .eq("role_id", value: roleId.uuidString)
            .eq("user_id", value: userId.uuidString).execute()
    }

    // MARK: Channel role gates

    static func channelGateRoleIds(channelId: UUID) async throws -> [UUID] {
        struct Row: Decodable { let role_id: UUID }
        let rows: [Row] = try await Supa.client.from("channel_role_gates").select("role_id")
            .eq("channel_id", value: channelId.uuidString).execute().value
        return rows.map { $0.role_id }
    }

    static func toggleGate(channelId: UUID, roleId: UUID, on: Bool) async throws {
        if on {
            struct Row: Encodable { let channel_id: String; let role_id: String }
            _ = try await Supa.client.from("channel_role_gates")
                .upsert(Row(channel_id: channelId.uuidString, role_id: roleId.uuidString), onConflict: "channel_id,role_id").execute()
        } else {
            _ = try await Supa.client.from("channel_role_gates").delete()
                .eq("channel_id", value: channelId.uuidString)
                .eq("role_id", value: roleId.uuidString).execute()
        }
    }

    // MARK: Private channel members

    static func channelMembers(channelId: UUID) async throws -> [Profile] {
        struct Row: Decodable { let profile: Profile? }
        let rows: [Row] = try await Supa.client.from("channel_members")
            .select("profile:profiles!channel_members_user_id_fkey(id, username, display_name, avatar_url)")
            .eq("channel_id", value: channelId.uuidString).execute().value
        return rows.compactMap { $0.profile }
    }

    static func addChannelMember(channelId: UUID, userId: UUID) async throws {
        struct Row: Encodable { let channel_id: String; let user_id: String }
        _ = try await Supa.client.from("channel_members")
            .upsert(Row(channel_id: channelId.uuidString, user_id: userId.uuidString), onConflict: "channel_id,user_id").execute()
    }

    static func removeChannelMember(channelId: UUID, userId: UUID) async throws {
        _ = try await Supa.client.from("channel_members").delete()
            .eq("channel_id", value: channelId.uuidString)
            .eq("user_id", value: userId.uuidString).execute()
    }

    static func profileByUsername(_ username: String) async throws -> Profile? {
        let u = username.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: "@", with: "")
        guard !u.isEmpty else { return nil }
        let rows: [Profile] = try await Supa.client.from("profiles")
            .select("id, username, display_name, avatar_url")
            .eq("username", value: u).limit(1).execute().value
        return rows.first
    }

    // MARK: Read state (unread badges)

    static func markChannelRead(channelId: UUID, userId: UUID) async throws {
        struct Row: Encodable { let channel_id: String; let user_id: String; let last_read_at: String }
        _ = try await Supa.client.from("channel_reads")
            .upsert(Row(channel_id: channelId.uuidString, user_id: userId.uuidString,
                        last_read_at: ISO8601DateFormatter().string(from: Date())), onConflict: "channel_id,user_id").execute()
    }

    // MARK: Pin (manager-only; channel_messages UPDATE RLS is sender-only, so via WebAPI)

    static func setPinned(channelId: UUID, messageId: UUID, pinned: Bool) async throws {
        try await WebAPI.pinChannelMessage(channelId: channelId, messageId: messageId, pinned: pinned)
    }

    // MARK: Watched state (drives spoiler gates + the title banner toggle)

    static func isWatched(titleId: UUID, userId: UUID) async throws -> Bool {
        struct Row: Decodable { let title_id: UUID }
        let rows: [Row] = try await Supa.client.from("title_watch").select("title_id")
            .eq("user_id", value: userId.uuidString)
            .eq("title_id", value: titleId.uuidString)
            .limit(1).execute().value
        return !rows.isEmpty
    }

    static func setWatched(titleId: UUID, userId: UUID, watched: Bool) async throws {
        if watched {
            struct Row: Encodable { let user_id: String; let title_id: String }
            _ = try await Supa.client.from("title_watch")
                .upsert(Row(user_id: userId.uuidString, title_id: titleId.uuidString), onConflict: "user_id,title_id").execute()
        } else {
            _ = try await Supa.client.from("title_watch").delete()
                .eq("user_id", value: userId.uuidString)
                .eq("title_id", value: titleId.uuidString).execute()
        }
    }

    static func watchCount(titleId: UUID) async throws -> Int {
        let res = try await Supa.client.from("title_watch")
            .select("title_id", head: true, count: .exact)
            .eq("title_id", value: titleId.uuidString).execute()
        return res.count ?? 0
    }

    // MARK: Invite by @username (delivered as a DM, mirroring the web action)

    @discardableResult
    static func inviteByUsername(serverId: UUID, fromUserId: UUID, username: String, serverName: String) async throws -> Bool {
        guard let target = try await profileByUsername(username), target.id != fromUserId else { return false }
        let code = try await ensurePrimaryInvite(serverId: serverId, userId: fromUserId)
        let base = Config.apiBaseURL.absoluteString.hasSuffix("/")
            ? String(Config.apiBaseURL.absoluteString.dropLast()) : Config.apiBaseURL.absoluteString
        let link = "\(base)/invite/\(code)"

        // Find or create the 1:1 conversation, then drop the invite in.
        struct ConvRow: Decodable { let conversation_id: UUID }
        let mine: [ConvRow] = try await Supa.client.from("conversation_participants")
            .select("conversation_id").eq("user_id", value: fromUserId.uuidString).execute().value
        var convId: UUID?
        if !mine.isEmpty {
            let shared: [ConvRow] = try await Supa.client.from("conversation_participants")
                .select("conversation_id")
                .eq("user_id", value: target.id.uuidString)
                .in("conversation_id", values: mine.map { $0.conversation_id.uuidString })
                .limit(1).execute().value
            convId = shared.first?.conversation_id
        }
        if convId == nil {
            let newId = UUID()
            struct C: Encodable { let id: String }
            _ = try await Supa.client.from("conversations").insert(C(id: newId.uuidString)).execute()
            struct P: Encodable { let conversation_id: String; let user_id: String }
            _ = try await Supa.client.from("conversation_participants").insert([
                P(conversation_id: newId.uuidString, user_id: fromUserId.uuidString),
                P(conversation_id: newId.uuidString, user_id: target.id.uuidString),
            ]).execute()
            convId = newId
        }
        guard let cid = convId else { return false }
        struct M: Encodable { let conversation_id: String; let sender_id: String; let body: String }
        _ = try await Supa.client.from("messages")
            .insert(M(conversation_id: cid.uuidString, sender_id: fromUserId.uuidString,
                      body: "Come join **\(serverName)** on Mystical Universe: \(link)")).execute()
        return true
    }
}
