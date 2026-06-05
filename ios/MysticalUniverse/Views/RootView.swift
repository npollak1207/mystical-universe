import SwiftUI

/// Top-level auth gate: splash while restoring a session, the auth screen
/// when signed out, the tab shell when signed in.
struct RootView: View {
    @Environment(AuthStore.self) private var auth

    var body: some View {
        switch auth.phase {
        case .loading:
            SplashView()
        case .signedOut:
            AuthView()
        case .signedIn:
            MainTabView()
        }
    }
}

struct SplashView: View {
    var body: some View {
        ZStack {
            Theme.night.ignoresSafeArea()
            VStack(spacing: 22) {
                Wordmark(size: 30)
                ProgressView()
                    .tint(Theme.accent)
            }
        }
    }
}

/// The five primary destinations, mirroring the web site nav.
struct MainTabView: View {
    @Environment(AuthStore.self) private var auth
    @ObservedObject private var calls = CallManager.shared
    @State private var unread = 0
    @State private var rt = RealtimeListener()

    var body: some View {
        TabView {
            FeedView()
                .tabItem { Label("Home", systemImage: "house.fill") }
            ExploreView()
                .tabItem { Label("Explore", systemImage: "magnifyingglass") }
            HomeView()
                .tabItem { Label("Discover", systemImage: "square.grid.2x2.fill") }
            NotificationsView(onRead: { unread = 0 })
                .tabItem { Label("Alerts", systemImage: "bell.fill") }
                .badge(unread)
            NavigationStack { MessagesView() }
                .tabItem { Label("Messages", systemImage: "envelope.fill") }
            NavigationStack { ServersView() }
                .tabItem { Label("Servers", systemImage: "person.3.fill") }
        }
        .tint(Theme.accent)
        .fullScreenCover(item: $calls.activeCall) { call in CallView(call: call) }
        .task {
            await refreshUnread()
            PushManager.requestAndRegister()
            CallManager.shared.start()
        }
        .onAppear {
            guard let uid = auth.userId else { return }
            rt.start(table: "notifications", filter: "recipient_id=eq.\(uid.uuidString)") { unread += 1 }
        }
        .onDisappear { rt.stop() }
    }

    private func refreshUnread() async {
        guard let uid = auth.userId else { return }
        unread = (try? await FeedService.unreadNotificationCount(for: uid)) ?? 0
    }
}
