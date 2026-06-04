import Foundation
import Supabase

/// Watch parties: scheduled live discussion rooms tied to a title.
enum PartyService {
    static let PARTY_SELECT = """
    *,
    host:profiles!watch_parties_host_id_fkey(id, username, display_name, avatar_url),
    title_ref:titles(*)
    """

    static func parties(limit: Int = 50) async throws -> [WatchParty] {
        try await Supa.client.from("watch_parties")
            .select(PARTY_SELECT)
            .order("scheduled_at", ascending: true)
            .limit(limit)
            .execute().value
    }

    static func messages(partyId: UUID) async throws -> [WatchPartyMessage] {
        try await Supa.client.from("watch_party_messages")
            .select("*, user:profiles!watch_party_messages_user_id_fkey(id, username, display_name, avatar_url)")
            .eq("party_id", value: partyId.uuidString)
            .order("created_at", ascending: true)
            .execute().value
    }

    static func sendMessage(partyId: UUID, userId: UUID, body: String) async throws {
        struct Row: Encodable { let party_id: String; let user_id: String; let body: String }
        _ = try await Supa.client.from("watch_party_messages")
            .insert(Row(party_id: partyId.uuidString, user_id: userId.uuidString, body: body))
            .execute()
    }

    static func attendees(partyId: UUID) async throws -> [Profile] {
        struct Row: Decodable { let user: Profile? }
        let rows: [Row] = try await Supa.client.from("watch_party_attendees")
            .select("user:profiles!watch_party_attendees_user_id_fkey(id, username, display_name, avatar_url)")
            .eq("party_id", value: partyId.uuidString)
            .execute().value
        return rows.compactMap(\.user)
    }

    static func isAttending(partyId: UUID, userId: UUID) async throws -> Bool {
        struct Row: Decodable { let party_id: UUID }
        let rows: [Row] = try await Supa.client.from("watch_party_attendees")
            .select("party_id")
            .eq("party_id", value: partyId.uuidString)
            .eq("user_id", value: userId.uuidString)
            .execute().value
        return !rows.isEmpty
    }

    @discardableResult
    static func toggleRSVP(partyId: UUID, userId: UUID) async throws -> Bool {
        if try await isAttending(partyId: partyId, userId: userId) {
            _ = try await Supa.client.from("watch_party_attendees").delete()
                .eq("party_id", value: partyId.uuidString)
                .eq("user_id", value: userId.uuidString)
                .execute()
            return false
        }
        struct Row: Encodable { let party_id: String; let user_id: String }
        _ = try await Supa.client.from("watch_party_attendees")
            .insert(Row(party_id: partyId.uuidString, user_id: userId.uuidString))
            .execute()
        return true
    }

    @discardableResult
    static func createParty(hostId: UUID, name: String, titleId: UUID?, scheduledAt: Date, description: String?) async throws -> WatchParty {
        struct Row: Encodable {
            let host_id: String; let name: String; let title_id: String?
            let scheduled_at: String; let description: String?
        }
        let iso = ISO8601DateFormatter().string(from: scheduledAt)
        return try await Supa.client.from("watch_parties")
            .insert(Row(host_id: hostId.uuidString, name: name, title_id: titleId?.uuidString,
                        scheduled_at: iso, description: description))
            .select(PARTY_SELECT)
            .single()
            .execute().value
    }
}
