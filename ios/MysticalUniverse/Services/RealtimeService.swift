import Foundation
import Supabase

/// Shared reconnection policy for realtime channels. The supabase-swift client
/// retries the *socket* itself, but if a channel ends up `.unsubscribed`
/// unexpectedly (e.g. after a dropped socket that couldn't rejoin) our
/// subscriptions would silently die. Each wrapper below watches its channel's
/// status and re-establishes with exponential backoff.
private enum RealtimeReconnect {
    /// Backoff schedule (seconds) per consecutive attempt, capped at 30s.
    static func delay(attempt: Int) -> Double {
        let base = min(1.0 * pow(2.0, Double(attempt)), 30.0)
        return base + Double.random(in: 0...0.5)
    }
}

/// Subscribes to INSERTs on a table (optionally filtered) and fires a callback
/// on the main actor. Used for live DMs, party chat, feed, and notifications.
/// Re-establishes automatically if the channel drops.
@MainActor
final class RealtimeListener {
    private var channel: RealtimeChannelV2?
    private var subscription: RealtimeSubscription?
    private var statusTask: Task<Void, Never>?
    private var subscribeTask: Task<Void, Never>?

    private var table: String?
    private var filter: String?
    private var onInsert: (@MainActor () -> Void)?
    private var attempt = 0
    private var isStopped = true

    func start(table: String, filter: String? = nil, onInsert: @escaping @MainActor () -> Void) {
        stop()
        isStopped = false
        self.table = table
        self.filter = filter
        self.onInsert = onInsert
        attempt = 0
        connect()
    }

    private func connect() {
        guard !isStopped, let table, let onInsert else { return }
        teardownChannel()
        let channel = Supa.client.channel("rt-\(table)-\(UUID().uuidString.prefix(8))")
        subscription = channel.onPostgresChange(
            InsertAction.self, schema: "public", table: table, filter: filter
        ) { _ in
            Task { @MainActor in onInsert() }
        }
        self.channel = channel
        observeStatus(channel)
        subscribeTask = Task { try? await channel.subscribeWithError() }
    }

    /// Watch the channel status; on an unexpected drop, reconnect with backoff.
    private func observeStatus(_ channel: RealtimeChannelV2) {
        statusTask = Task { [weak self] in
            for await status in channel.statusChange {
                guard let self, !self.isStopped else { break }
                switch status {
                case .subscribed: self.attempt = 0
                case .unsubscribed: await self.scheduleReconnect()
                default: break
                }
            }
        }
    }

    private func scheduleReconnect() async {
        guard !isStopped else { return }
        attempt += 1
        try? await Task.sleep(nanoseconds: UInt64(RealtimeReconnect.delay(attempt: attempt) * 1_000_000_000))
        guard !isStopped else { return }
        connect()
    }

    private func teardownChannel() {
        statusTask?.cancel(); statusTask = nil
        subscribeTask?.cancel(); subscribeTask = nil
        subscription?.cancel(); subscription = nil
        if let channel { Task { await channel.unsubscribe() } }
        channel = nil
    }

    func stop() {
        isStopped = true
        table = nil; filter = nil; onInsert = nil
        attempt = 0
        teardownChannel()
    }

    deinit {
        statusTask?.cancel()
        subscribeTask?.cancel()
        subscription?.cancel()
    }
}

/// Supabase Realtime **presence**: track yourself on a topic and observe the
/// set of online keys. Shares topics with the web app (lowercased UUID keys),
/// so online dots + voice occupancy work cross-platform.
@MainActor
final class PresenceChannel {
    private var channel: RealtimeChannelV2?
    private var task: Task<Void, Never>?
    private var statusTask: Task<Void, Never>?
    private var online = Set<String>()

    private var topic: String?
    private var key: String?
    private var payload: JSONObject = [:]
    private var onChange: (@MainActor (Set<String>) -> Void)?
    private var attempt = 0
    private var isStopped = true

    func start(topic: String, key: String, payload: JSONObject = [:], onChange: @escaping @MainActor (Set<String>) -> Void) {
        stop()
        isStopped = false
        self.topic = topic
        self.key = key
        self.payload = payload
        self.onChange = onChange
        attempt = 0
        connect()
    }

    private func connect() {
        guard !isStopped, let topic, let key, let onChange else { return }
        teardownChannel()
        online.removeAll()
        let ch = Supa.client.channel(topic) { config in config.presence.key = key }
        channel = ch
        let payload = self.payload
        task = Task { [weak self] in
            let changes = ch.presenceChange()
            try? await ch.subscribeWithError()
            try? await ch.track(payload)
            for await change in changes {
                guard let self, !self.isStopped else { break }
                for k in change.joins.keys { self.online.insert(k) }
                for k in change.leaves.keys { self.online.remove(k) }
                onChange(self.online)
            }
        }
        observeStatus(ch)
    }

    private func observeStatus(_ channel: RealtimeChannelV2) {
        statusTask = Task { [weak self] in
            for await status in channel.statusChange {
                guard let self, !self.isStopped else { break }
                switch status {
                case .subscribed: self.attempt = 0
                case .unsubscribed: await self.scheduleReconnect()
                default: break
                }
            }
        }
    }

    private func scheduleReconnect() async {
        guard !isStopped else { return }
        attempt += 1
        try? await Task.sleep(nanoseconds: UInt64(RealtimeReconnect.delay(attempt: attempt) * 1_000_000_000))
        guard !isStopped else { return }
        connect()
    }

    private func teardownChannel() {
        statusTask?.cancel(); statusTask = nil
        task?.cancel(); task = nil
        if let channel { Task { await channel.unsubscribe() } }
        channel = nil
    }

    func stop() {
        isStopped = true
        topic = nil; key = nil; payload = [:]; onChange = nil
        attempt = 0
        teardownChannel()
        online.removeAll()
    }

    deinit {
        task?.cancel()
        statusTask?.cancel()
    }
}

/// Supabase Realtime **broadcast**: send + receive ephemeral events (e.g. typing).
@MainActor
final class BroadcastChannel {
    private var channel: RealtimeChannelV2?
    private var task: Task<Void, Never>?
    private var statusTask: Task<Void, Never>?

    private var topic: String?
    private var event: String?
    private var onMessage: (@MainActor (JSONObject) -> Void)?
    private var attempt = 0
    private var isStopped = true

    func start(topic: String, event: String, onMessage: @escaping @MainActor (JSONObject) -> Void) {
        stop()
        isStopped = false
        self.topic = topic
        self.event = event
        self.onMessage = onMessage
        attempt = 0
        connect()
    }

    private func connect() {
        guard !isStopped, let topic, let event, let onMessage else { return }
        teardownChannel()
        let ch = Supa.client.channel(topic)
        channel = ch
        task = Task { [weak self] in
            let stream = ch.broadcastStream(event: event)
            try? await ch.subscribeWithError()
            for await msg in stream {
                guard let self, !self.isStopped else { break }
                onMessage(msg)
            }
        }
        observeStatus(ch)
    }

    private func observeStatus(_ channel: RealtimeChannelV2) {
        statusTask = Task { [weak self] in
            for await status in channel.statusChange {
                guard let self, !self.isStopped else { break }
                switch status {
                case .subscribed: self.attempt = 0
                case .unsubscribed: await self.scheduleReconnect()
                default: break
                }
            }
        }
    }

    private func scheduleReconnect() async {
        guard !isStopped else { return }
        attempt += 1
        try? await Task.sleep(nanoseconds: UInt64(RealtimeReconnect.delay(attempt: attempt) * 1_000_000_000))
        guard !isStopped else { return }
        connect()
    }

    func send(event: String, message: JSONObject) {
        guard let channel else { return }
        Task { try? await channel.broadcast(event: event, message: message) }
    }

    private func teardownChannel() {
        statusTask?.cancel(); statusTask = nil
        task?.cancel(); task = nil
        if let channel { Task { await channel.unsubscribe() } }
        channel = nil
    }

    func stop() {
        isStopped = true
        topic = nil; event = nil; onMessage = nil
        attempt = 0
        teardownChannel()
    }

    deinit {
        task?.cancel()
        statusTask?.cancel()
    }
}
