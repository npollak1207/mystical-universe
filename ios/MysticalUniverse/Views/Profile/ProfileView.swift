import SwiftUI

/// The signed-in user's own profile: identity header, stats, their articles
/// and posts, and a sign-out action.
struct ProfileView: View {
    @Environment(AuthStore.self) private var auth
    @Environment(\.dismiss) private var dismiss
    @State private var articles: [Article] = []
    @State private var posts: [Post] = []
    @State private var stats = ProfileStats()
    @State private var tab: Tab = .posts

    private enum Tab: String, CaseIterable { case posts = "Posts", articles = "Articles" }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    header
                    statsBar
                    Picker("", selection: $tab) {
                        ForEach(Tab.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                    }
                    .pickerStyle(.segmented)
                    .padding(.horizontal, 16)

                    switch tab {
                    case .posts:
                        ForEach(posts) { post in
                            NavigationLink(value: post) { PostRow(post: post) }.buttonStyle(.plain)
                            Divider().overlay(Theme.line)
                        }
                    case .articles:
                        VStack(spacing: 12) {
                            ForEach(articles) { article in
                                NavigationLink(value: article) { ArticleCard(article: article) }
                                    .buttonStyle(.plain)
                            }
                        }
                        .padding(.horizontal, 16)
                    }
                }
                .padding(.vertical, 16)
            }
            .appBackground()
            .navigationTitle("Profile")
            .appDestinations()
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button("Done") { dismiss() }.foregroundStyle(Theme.accent)
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Menu {
                        NavigationLink(value: BrowseRoute.studio) { Label("Studio", systemImage: "square.and.pencil") }
                        NavigationLink(value: BrowseRoute.messages) { Label("Messages", systemImage: "envelope") }
                        NavigationLink(value: BrowseRoute.lists) { Label("My lists", systemImage: "list.star") }
                        NavigationLink(value: BrowseRoute.watchlist) { Label("Watchlist", systemImage: "popcorn") }
                        NavigationLink(value: BookmarksRoute()) { Label("Saved articles", systemImage: "bookmark") }
                        NavigationLink(value: BrowseRoute.savedPosts) { Label("Saved posts", systemImage: "bookmark.square") }
                        NavigationLink(value: BrowseRoute.whoToFollow) { Label("Who to follow", systemImage: "person.2") }
                        NavigationLink(value: BrowseRoute.wrapped) { Label("Wrapped", systemImage: "sparkles") }
                        Divider()
                        NavigationLink(value: BrowseRoute.settings) { Label("Settings", systemImage: "gearshape") }
                        Button("Sign out", role: .destructive) { PushManager.unregister(); Task { await auth.signOut() } }
                    } label: {
                        Image(systemName: "line.3.horizontal")
                    }
                }
            }
        }
        .task { await load() }
    }

    @ViewBuilder private var header: some View {
        let profile = auth.profile
        VStack(spacing: 10) {
            Avatar(urlString: profile?.avatarURL, name: profile?.displayName ?? "?", size: 84)
            Text(profile?.displayName ?? "You")
                .font(Theme.display(24)).foregroundStyle(Theme.snow)
            if let username = profile?.username {
                Text("@\(username)").font(Theme.body(14)).foregroundStyle(Theme.muted)
            }
            if let bio = profile?.bio, !bio.isEmpty {
                Text(bio).font(Theme.body(14)).foregroundStyle(Theme.snow)
                    .multilineTextAlignment(.center).padding(.horizontal, 24)
            }
        }
    }

    @ViewBuilder private var statsBar: some View {
        HStack(spacing: 0) {
            stat("Spotlight", auth.profile?.spotlight ?? 0)
            stat("Articles", stats.articleCount)
            if let uid = auth.userId {
                NavigationLink(value: PeopleListView.Mode.followers(uid)) { stat("Followers", stats.followerCount) }.buttonStyle(.plain)
                NavigationLink(value: PeopleListView.Mode.following(uid)) { stat("Following", stats.followingCount) }.buttonStyle(.plain)
            } else {
                stat("Followers", stats.followerCount)
                stat("Following", stats.followingCount)
            }
        }
        .padding(.vertical, 12)
        .cardSurface()
        .padding(.horizontal, 16)
    }

    private func stat(_ label: String, _ value: Int) -> some View {
        VStack(spacing: 3) {
            Text("\(value)").font(Theme.display(20)).foregroundStyle(Theme.snow)
            Text(label).font(Theme.body(11)).foregroundStyle(Theme.muted)
        }
        .frame(maxWidth: .infinity)
    }

    private func load() async {
        guard let uid = auth.userId else { return }
        async let a = ContentService.articlesByAuthor(authorId: uid)
        async let p = FeedService.postsByAuthor(authorId: uid)
        async let s = try? ProfileService.stats(userId: uid)
        articles = (try? await a) ?? []
        posts = (try? await p) ?? []
        stats = await s ?? ProfileStats()
    }
}
