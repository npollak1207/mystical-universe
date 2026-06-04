import SwiftUI

/// The current user's bookmarked posts.
struct SavedPostsView: View {
    @Environment(AuthStore.self) private var auth
    @State private var posts: [Post] = []
    @State private var state: Loadable<Void> = .idle

    var body: some View {
        ScrollView {
            switch state {
            case .idle, .loading: ProgressView().tint(Theme.accent).padding(.top, 60)
            case .failed(let m): ErrorState(message: m) { Task { await load() } }
            case .loaded where posts.isEmpty:
                Text("No saved posts yet.").font(Theme.body(14)).foregroundStyle(Theme.muted).padding(.top, 60)
            case .loaded:
                LazyVStack(spacing: 0) {
                    ForEach(posts) { post in
                        NavigationLink(value: post) { PostRow(post: post) }.buttonStyle(.plain)
                        Divider().overlay(Theme.line)
                    }
                }
            }
        }
        .appBackground()
        .navigationTitle("Saved posts")
        .navigationBarTitleDisplayMode(.inline)
        .task { if case .idle = state { await load() } }
    }

    private func load() async {
        guard let uid = auth.userId else { state = .loaded(()); return }
        state = .loading
        posts = (try? await PostExtrasService.bookmarkedPosts(userId: uid)) ?? []
        state = .loaded(())
    }
}
