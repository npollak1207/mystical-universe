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
