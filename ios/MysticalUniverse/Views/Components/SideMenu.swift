import SwiftUI

/// X-style slide-out navigation drawer, opened from the Home avatar. Replaces
/// the old hamburger menu — profile header + all account destinations.
struct SideMenu: View {
    @Environment(AuthStore.self) private var auth
    @Binding var isOpen: Bool
    @Binding var path: NavigationPath
    @State private var stats = ProfileStats()

    private let width: CGFloat = 300

    var body: some View {
        ZStack(alignment: .leading) {
            if isOpen {
                Color.black.opacity(0.55).ignoresSafeArea()
                    .onTapGesture { close() }
                    .transition(.opacity)
                panel
                    .frame(width: width)
                    .frame(maxHeight: .infinity, alignment: .top)
                    .background(Theme.night.ignoresSafeArea())
                    .transition(.move(edge: .leading))
            }
        }
        .animation(.easeInOut(duration: 0.25), value: isOpen)
        .task(id: isOpen) { if isOpen, let uid = auth.userId { stats = (try? await ProfileService.stats(userId: uid)) ?? stats } }
    }

    private var panel: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                header
                Divider().overlay(Theme.line).padding(.vertical, 8)
                row("Profile", "person") { if let p = auth.profile { path.append(p) } }
                row("Studio", "square.and.pencil") { path.append(BrowseRoute.studio) }
                row("Watchlist", "popcorn") { path.append(BrowseRoute.watchlist) }
                row("Lists", "list.star") { path.append(BrowseRoute.lists) }
                row("Saved articles", "bookmark") { path.append(BookmarksRoute()) }
                row("Saved posts", "bookmark.square") { path.append(BrowseRoute.savedPosts) }
                row("Who to follow", "person.2") { path.append(BrowseRoute.whoToFollow) }
                row("Leaderboard", "trophy") { path.append(BrowseRoute.leaderboard) }
                row("Wrapped", "sparkles") { path.append(BrowseRoute.wrapped) }
                Divider().overlay(Theme.line).padding(.vertical, 8)
                row("Settings and privacy", "gearshape") { path.append(BrowseRoute.settings) }
                Button {
                    PushManager.unregister(); close(); Task { await auth.signOut() }
                } label: {
                    HStack(spacing: 16) {
                        Image(systemName: "rectangle.portrait.and.arrow.right").frame(width: 26)
                        Text("Sign out").font(Theme.body(17))
                        Spacer()
                    }
                    .foregroundStyle(.red).padding(.horizontal, 20).padding(.vertical, 13)
                }
            }
            .padding(.top, 60)
            .padding(.bottom, 30)
        }
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 8) {
            Avatar(urlString: auth.profile?.avatarURL, name: auth.profile?.displayName ?? "?", size: 54)
            Text(auth.profile?.displayName ?? "You").font(Theme.display(20)).foregroundStyle(Theme.snow)
            if let u = auth.profile?.username { Text("@\(u)").font(Theme.body(14)).foregroundStyle(Theme.muted) }
            HStack(spacing: 16) {
                stat(stats.followingCount, "Following")
                stat(stats.followerCount, "Followers")
            }
            .padding(.top, 2)
        }
        .padding(.horizontal, 20)
    }

    private func stat(_ value: Int, _ label: String) -> some View {
        HStack(spacing: 4) {
            Text("\(value)").font(Theme.body(14, .bold)).foregroundStyle(Theme.snow)
            Text(label).font(Theme.body(14)).foregroundStyle(Theme.muted)
        }
    }

    private func row(_ title: String, _ icon: String, _ action: @escaping () -> Void) -> some View {
        Button {
            close()
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.22) { action() }
        } label: {
            HStack(spacing: 16) {
                Image(systemName: icon).font(.system(size: 22)).frame(width: 26)
                Text(title).font(Theme.display(20))
                Spacer()
            }
            .foregroundStyle(Theme.snow)
            .padding(.horizontal, 20).padding(.vertical, 13)
        }
        .buttonStyle(.plain)
    }

    private func close() { withAnimation(.easeInOut(duration: 0.25)) { isOpen = false } }
}
