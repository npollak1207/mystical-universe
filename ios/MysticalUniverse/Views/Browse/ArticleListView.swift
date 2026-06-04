import SwiftUI

/// A generic, titled list of articles used for category, tag, collection and
/// bookmark destinations.
struct ArticleListView: View {
    enum Source: Hashable {
        case category(Category)
        case tag(Tag)
        case collection(Collection)
        case bookmarks

        var title: String {
            switch self {
            case .category(let c): return c.name
            case .tag(let t): return "#\(t.name)"
            case .collection(let c): return c.name
            case .bookmarks: return "Saved"
            }
        }
    }

    @Environment(AuthStore.self) private var auth
    let source: Source
    @State private var articles: [Article] = []
    @State private var state: Loadable<Void> = .idle
    @State private var following = false

    private var followTarget: (FollowTarget, UUID)? {
        switch source {
        case .category(let c): return (.category, c.id)
        case .tag(let t): return (.tag, t.id)
        default: return nil
        }
    }

    var body: some View {
        ScrollView {
            switch state {
            case .idle, .loading:
                ProgressView().tint(Theme.accent).padding(.top, 60)
            case .failed(let message):
                ErrorState(message: message) { Task { await load() } }
            case .loaded where articles.isEmpty:
                Text("Nothing here yet.")
                    .font(Theme.body(14)).foregroundStyle(Theme.muted).padding(.top, 60)
            case .loaded:
                LazyVStack(spacing: 12) {
                    ForEach(articles) { article in
                        NavigationLink(value: article) { ArticleCard(article: article) }
                            .buttonStyle(.plain)
                    }
                }
                .padding(16)
            }
        }
        .appBackground()
        .navigationTitle(source.title)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if let (type, id) = followTarget {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { Task { await toggleFollow(type, id) } } label: {
                        Text(following ? "Following" : "Follow").font(Theme.body(13, .semibold))
                            .foregroundStyle(following ? Theme.muted : Theme.accent)
                    }
                }
            }
        }
        .task { if case .idle = state { await load() } }
    }

    private func toggleFollow(_ type: FollowTarget, _ id: UUID) async {
        guard let uid = auth.userId else { return }
        following.toggle()
        _ = try? await SocialService.toggleFollow(targetType: type, targetId: id, followerId: uid)
    }

    private func load() async {
        state = .loading
        do {
            switch source {
            case .category(let c): articles = try await ContentService.articlesByCategory(categoryId: c.id)
            case .tag(let t):      articles = try await ContentService.articlesByTag(tagId: t.id)
            case .collection(let c): articles = try await ContentService.collectionArticles(collectionId: c.id)
            case .bookmarks:
                if let uid = auth.userId { articles = try await InteractionService.bookmarkedArticles(userId: uid) }
            }
            if let (type, id) = followTarget, let uid = auth.userId {
                following = (try? await SocialService.isFollowing(targetType: type, targetId: id, followerId: uid)) ?? false
            }
            state = .loaded(())
        } catch {
            state = .failed(error.localizedDescription)
        }
    }
}
