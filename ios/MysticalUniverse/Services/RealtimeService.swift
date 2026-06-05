import Foundation
import Supabase

/// Subscribes to INSERTs on a table (optionally filtered) and fires a callback
/// on the main actor. Used for live DMs, party chat, feed, and notifications.
@MainActor
final class RealtimeListener {
    private var channel: RealtimeChannelV2?
    private var subscription: RealtimeSubscription?

    func start(table: String, filter: String? = nil, onInsert: @escaping @MainActor () -> Void) {
        stop()
        let channel = Supa.client.channel("rt-\(table)-\(UUID().uuidString.prefix(8))")
        subscription = channel.onPostgresChange(
            InsertAction.self, schema: "public", table: table, filter: filter
        ) { _ in
            Task { @MainActor in onInsert() }
        }
        self.channel = channel
        Task { try? await channel.subscribeWithError() }
    }

    func stop() {
        subscription?.cancel()
        if let channel { Task { await channel.unsubscribe() } }
        subscription = nil
        channel = nil
    }

    deinit { subscription?.cancel() }
}

/// Supabase Realtime **presence**: track yourself on a topic and observe the
/// set of online keys. Shares topics with the web app (lowercased UUID keys),
/// so online dots + voice occupancy work cross-platform.
@MainActor
final class PresenceChannel {
    private var channel: RealtimeChannelV2?
    private var task: Task<Void, Never>?
    private var online = Set<String>()

    func start(topic: String, key: String, payload: JSONObject = [:], onChange: @escaping @MainActor (Set<String>) -> Void) {
        stop()
        let ch = Supa.client.channel(topic) { config in config.presence.key = key }
        channel = ch
        task = Task { [weak self] in
            let changes = ch.presenceChange()
            try? await ch.subscribeWithError()
            try? await ch.track(payload)
            for await change in changes {
                guard let self else { break }
                for k in change.joins.keys { self.online.insert(k) }
                for k in change.leaves.keys { self.online.remove(k) }
                onChange(self.online)
            }
        }
    }

    func stop() {
        task?.cancel(); task = nil
        if let channel { Task { await channel.unsubscribe() } }
        channel = nil
        online.removeAll()
    }

    deinit { task?.cancel() }
}

/// Supabase Realtime **broadcast**: send + receive ephemeral events (e.g. typing).
@MainActor
final class BroadcastChannel {
    private var channel: RealtimeChannelV2?
    private var task: Task<Void, Never>?

    func start(topic: String, event: String, onMessage: @escaping @MainActor (JSONObject) -> Void) {
        stop()
        let ch = Supa.client.channel(topic)
        channel = ch
        task = Task {
            let stream = ch.broadcastStream(event: event)
            try? await ch.subscribeWithError()
            for await msg in stream { onMessage(msg) }
        }
    }

    func send(event: String, message: JSONObject) {
        guard let channel else { return }
        Task { try? await channel.broadcast(event: event, message: message) }
    }

    func stop() {
        task?.cancel(); task = nil
        if let channel { Task { await channel.unsubscribe() } }
        channel = nil
    }

    deinit { task?.cancel() }
}
