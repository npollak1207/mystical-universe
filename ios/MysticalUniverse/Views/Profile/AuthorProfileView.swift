import SwiftUI

/// Public member profile (`/author/[username]`): identity, follow button,
/// spotlight/stats, and their articles + posts.
struct AuthorProfileView: View {
    @Environment(AuthStore.self) private var auth
    let profile: Profile

    @State private var full: Profile?
    @State private var articles: [Article] = []
    @State private var posts: [Post] = []
    @State private var stats = ProfileStats()
    @State private var isFollowing = false
    @State private var followBusy = false
    @State private var dmSummary: MessagingService.ConversationSummary?
    @State private var tab: Tab = .posts

    private enum Tab: String, CaseIterable { case posts = "Posts", articles = "Articles" }

    private var isMe: Bool { auth.userId == profile.id }
    private var shown: Profile { full ?? profile }

    var body: some View {
        ScrollView {
            VStack(spacing: 16) {
                header
                if !isMe { actionRow }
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
                            NavigationLink(value: article) { ArticleCard(article: article) }.buttonStyle(.plain)
                        }
                    }
                    .padding(.horizontal, 16)
                }
            }
            .padding(.vertical, 16)
        }
        .appBackground()
        .navigationTitle("@\(shown.username)")
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
    }

    private var header: some View {
        VStack(spacing: 10) {
            Avatar(urlString: shown.avatarURL, name: shown.displayName, size: 84)
            Text(shown.displayName).font(Theme.display(24)).foregroundStyle(Theme.snow)
            Text("@\(shown.username)").font(Theme.body(14)).foregroundStyle(Theme.muted)
            if let bio = shown.bio, !bio.isEmpty {
                Text(bio).font(Theme.body(14)).foregroundStyle(Theme.snow)
                    .multilineTextAlignment(.center).padding(.horizontal, 24)
            }
        }
    }

    private var actionRow: some View {
        HStack(spacing: 10) {
            Button { Task { await toggleFollow() } } label: {
                Text(isFollowing ? "Following" : "Follow")
                    .font(Theme.body(15, .bold))
                    .frame(maxWidth: .infinity).padding(.vertical, 12)
                    .background(isFollowing ? AnyShapeStyle(Theme.panel2) : AnyShapeStyle(Theme.brandGradient),
                                in: RoundedRectangle(cornerRadius: 12))
                    .foregroundStyle(isFollowing ? Theme.snow : .white)
                    .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Theme.line, lineWidth: isFollowing ? 1 : 0))
            }
            .disabled(followBusy)
            Button { Task { await startDM() } } label: {
                Image(systemName: "envelope.fill")
                    .frame(width: 48).padding(.vertical, 12)
                    .background(Theme.panel2, in: RoundedRectangle(cornerRadius: 12))
                    .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Theme.line, lineWidth: 1))
                    .foregroundStyle(Theme.snow)
            }
        }
        .buttonStyle(.plain)
        .padding(.horizontal, 16)
        .navigationDestination(item: $dmSummary) { ConversationView(summary: $0) }
    }

    private func startDM() async {
        guard let uid = auth.userId, !isMe else { return }
        guard let conv = try? await MessagingService.ensureDirectConversation(me: uid, other: profile.id) else { return }
        dmSummary = MessagingService.ConversationSummary(conversation: conv, others: [shown], lastMessage: nil, unread: false)
    }

    private var statsBar: some View {
        HStack(spacing: 0) {
            stat("Spotlight", shown.spotlight ?? 0)
            stat("Articles", stats.articleCount)
            NavigationLink(value: PeopleListView.Mode.followers(profile.id)) { stat("Followers", stats.followerCount) }.buttonStyle(.plain)
            NavigationLink(value: PeopleListView.Mode.following(profile.id)) { stat("Following", stats.followingCount) }.buttonStyle(.plain)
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
        async let f = try? ProfileService.profile(id: profile.id)
        async let s = try? ProfileService.stats(userId: profile.id)
        async let a = try? ContentService.articlesByAuthor(authorId: profile.id)
        async let p = try? FeedService.postsByAuthor(authorId: profile.id)
        full = await f
        stats = await s ?? ProfileStats()
        articles = await a ?? []
        posts = await p ?? []
        if let uid = auth.userId, !isMe {
            isFollowing = (try? await SocialService.isFollowing(targetType: .user, targetId: profile.id, followerId: uid)) ?? false
        }
    }

    private func toggleFollow() async {
        guard let uid = auth.userId else { return }
        followBusy = true
        defer { followBusy = false }
        if let now = try? await SocialService.toggleFollow(targetType: .user, targetId: profile.id, followerId: uid) {
            isFollowing = now
            stats.followerCount += now ? 1 : -1
        }
    }
}
