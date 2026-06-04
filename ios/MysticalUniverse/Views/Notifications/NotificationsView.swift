import SwiftUI

/// The notifications inbox: reply / mention / reaction / vote / follow,
/// newest first, with a "mark all read" action.
struct NotificationsView: View {
    var onRead: () -> Void = {}
    @Environment(AuthStore.self) private var auth
    @State private var items: [AppNotification] = []
    @State private var state: Loadable<Void> = .idle

    var body: some View {
        NavigationStack {
            Group {
                switch state {
                case .idle, .loading:
                    ProgressView().tint(Theme.accent)
                case .failed(let message):
                    ErrorState(message: message) { Task { await load() } }
                case .loaded where items.isEmpty:
                    ContentUnavailableView("No notifications yet",
                        systemImage: "bell.slash",
                        description: Text("Reactions, replies and follows show up here."))
                case .loaded:
                    list
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .appBackground()
            .navigationTitle("Alerts")
            .appDestinations()
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Mark read") { Task { await markAllRead() } }
                        .font(Theme.body(14))
                }
            }
        }
        .task { if case .idle = state { await load() } }
    }

    private var list: some View {
        ScrollView {
            LazyVStack(spacing: 0) {
                ForEach(items) { item in
                    NavigationLink(value: route(for: item)) { NotificationRow(item: item) }
                        .buttonStyle(.plain)
                    Divider().overlay(Theme.line)
                }
            }
        }
        .refreshable { await load() }
    }

    /// Route a notification to the most relevant destination.
    private func route(for item: AppNotification) -> NotificationTarget {
        if let aid = item.articleId { return .article(aid) }
        if let pid = item.postId { return .post(pid) }
        if let actor = item.actor { return .profile(actor) }
        return .none
    }

    private func load() async {
        guard let uid = auth.userId else { state = .loaded(()); return }
        state = .loading
        do {
            items = try await FeedService.notifications(for: uid)
            state = .loaded(())
        } catch {
            state = .failed(error.localizedDescription)
        }
    }

    private func markAllRead() async {
        guard let uid = auth.userId else { return }
        try? await FeedService.markAllNotificationsRead(for: uid)
        onRead()
        await load()
    }
}

/// Notification destinations, resolved by loaders in appDestinations().
enum NotificationTarget: Hashable {
    case article(UUID)
    case post(UUID)
    case profile(Profile)
    case none
}

struct NotificationRow: View {
    let item: AppNotification

    var body: some View {
        HStack(spacing: 12) {
            Avatar(urlString: item.actor?.avatarURL, name: item.actor?.displayName ?? "?", size: 38)
            VStack(alignment: .leading, spacing: 2) {
                Text(text)
                    .font(Theme.body(14))
                    .foregroundStyle(Theme.snow)
                Text(item.createdAt.shortRelative)
                    .font(Theme.body(12)).foregroundStyle(Theme.muted)
            }
            Spacer()
            Image(systemName: icon).foregroundStyle(Theme.accent)
            if item.isUnread {
                Circle().fill(Theme.accent).frame(width: 8, height: 8)
            }
        }
        .padding(14)
        .background(item.isUnread ? Theme.accentSoft : .clear)
    }

    private var actorName: String { item.actor?.displayName ?? "Someone" }

    private var text: String {
        switch item.kind {
        case .reply:        return "\(actorName) replied to you"
        case .mention:      return "\(actorName) mentioned you"
        case .reaction:     return "\(actorName) reacted to your article"
        case .comment_vote: return "\(actorName) upvoted your comment"
        case .follow:       return "\(actorName) followed you"
        case .unknown:      return "\(actorName) interacted with you"
        }
    }

    private var icon: String {
        switch item.kind {
        case .reply, .mention: return "bubble.left.fill"
        case .reaction:        return "heart.fill"
        case .comment_vote:    return "arrow.up.circle.fill"
        case .follow:          return "person.fill.badge.plus"
        case .unknown:         return "bell.fill"
        }
    }
}
