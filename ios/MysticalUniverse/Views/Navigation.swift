import SwiftUI

/// Routes that aren't a model value on their own.
struct BookmarksRoute: Hashable {}

/// Navigate to an article when we only have its slug (e.g. a shared-article card).
struct ArticleSlugRoute: Hashable { let slug: String }

struct ArticleLoaderView: View {
    let slug: String
    @State private var article: Article?
    @State private var failed = false
    var body: some View {
        Group {
            if let article { ArticleDetailView(article: article) }
            else if failed { ErrorState(message: "Couldn't load that article.") }
            else { ProgressView().tint(Theme.accent).frame(maxWidth: .infinity).padding(.top, 80).appBackground() }
        }
        .task {
            do { article = try await ContentService.article(slug: slug) } catch { failed = true }
        }
    }
}

/// Resolves a tapped notification to its destination.
struct NotificationTargetView: View {
    let target: NotificationTarget
    @State private var article: Article?
    @State private var post: Post?

    var body: some View {
        Group {
            switch target {
            case .profile(let p): AuthorProfileView(profile: p)
            case .article:
                if let article { ArticleDetailView(article: article) }
                else { loading }
            case .post:
                if let post { PostThreadView(post: post) }
                else { loading }
            case .none: ErrorState(message: "Nothing to show.")
            }
        }
        .task {
            switch target {
            case .article(let id): article = try? await ContentService.article(id: id)
            case .post(let id): post = try? await FeedService.post(id: id)
            default: break
            }
        }
    }
    private var loading: some View {
        ProgressView().tint(Theme.accent).frame(maxWidth: .infinity).padding(.top, 80).appBackground()
    }
}

/// Hub destinations reached from Explore/Profile menus.
enum BrowseRoute: Hashable {
    case lists
    case collections
    case leaderboard
    case watchlist
    case parties
    case messages
    case settings
    case studio
    case wrapped
    case whoToFollow
    case savedPosts

    @ViewBuilder var destination: some View {
        switch self {
        case .lists:        ListsView()
        case .collections:  CollectionsView()
        case .leaderboard:  LeaderboardView()
        case .watchlist:    WatchlistView()
        case .parties:      PartiesView()
        case .messages:     MessagesView()
        case .settings:     SettingsView()
        case .studio:       StudioView()
        case .wrapped:      WrappedView()
        case .whoToFollow:  PeopleListView(mode: .whoToFollow)
        case .savedPosts:   SavedPostsView()
        }
    }
}

/// Watchlist — the titles a user has saved (follows of type `title`).
struct WatchlistView: View {
    @Environment(AuthStore.self) private var auth
    @State private var titles: [Title] = []
    private let columns = [GridItem(.adaptive(minimum: 110), spacing: 12)]

    var body: some View {
        ScrollView {
            if titles.isEmpty {
                Text("Your watchlist is empty.").font(Theme.body(14)).foregroundStyle(Theme.muted).padding(.top, 60)
            }
            LazyVGrid(columns: columns, spacing: 14) {
                ForEach(titles) { title in
                    NavigationLink(value: title) { PosterCard(title: title) }.buttonStyle(.plain)
                }
            }
            .padding(16)
        }
        .appBackground()
        .navigationTitle("Watchlist")
        .navigationBarTitleDisplayMode(.inline)
        .task { if let uid = auth.userId { titles = (try? await TitleService.watchlist(userId: uid)) ?? [] } }
    }
}

/// Centralized navigation destinations so any `NavigationStack` can push the
/// shared detail screens with a single modifier. Apply once per stack root.
extension View {
    func appDestinations() -> some View {
        self
            .navigationDestination(for: Article.self) { ArticleDetailView(article: $0) }
            .navigationDestination(for: Title.self) { TitleDetailView(title: $0) }
            .navigationDestination(for: TmdbResult.self) { TmdbResultDetailView(result: $0) }
            .navigationDestination(for: Post.self) { PostThreadView(post: $0) }
            .navigationDestination(for: Profile.self) { AuthorProfileView(profile: $0) }
            .navigationDestination(for: Category.self) { ArticleListView(source: .category($0)) }
            .navigationDestination(for: Tag.self) { ArticleListView(source: .tag($0)) }
            .navigationDestination(for: Collection.self) { ArticleListView(source: .collection($0)) }
            .navigationDestination(for: UserList.self) { ListDetailView(list: $0) }
            .navigationDestination(for: BookmarksRoute.self) { _ in ArticleListView(source: .bookmarks) }
            .navigationDestination(for: ArticleSlugRoute.self) { ArticleLoaderView(slug: $0.slug) }
            .navigationDestination(for: NotificationTarget.self) { NotificationTargetView(target: $0) }
            .navigationDestination(for: PeopleListView.Mode.self) { PeopleListView(mode: $0) }
            .navigationDestination(for: BrowseRoute.self) { $0.destination }
    }
}
