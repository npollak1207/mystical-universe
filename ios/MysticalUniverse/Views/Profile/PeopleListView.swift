import SwiftUI

/// A list of profiles — followers, following, or who-to-follow.
struct PeopleListView: View {
    enum Mode: Hashable {
        case followers(UUID)
        case following(UUID)
        case whoToFollow
        var title: String {
            switch self {
            case .followers: return "Followers"
            case .following: return "Following"
            case .whoToFollow: return "Who to follow"
            }
        }
    }

    @Environment(AuthStore.self) private var auth
    let mode: Mode
    @State private var people: [Profile] = []
    @State private var state: Loadable<Void> = .idle

    var body: some View {
        ScrollView {
            switch state {
            case .idle, .loading: ProgressView().tint(Theme.accent).padding(.top, 60)
            case .failed(let m): ErrorState(message: m) { Task { await load() } }
            case .loaded where people.isEmpty:
                Text("Nobody here yet.").font(Theme.body(14)).foregroundStyle(Theme.muted).padding(.top, 60)
            case .loaded:
                LazyVStack(spacing: 0) {
                    ForEach(people) { person in
                        NavigationLink(value: person) {
                            HStack(spacing: 12) {
                                Avatar(urlString: person.avatarURL, name: person.displayName, size: 44)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(person.displayName).font(Theme.body(15, .semibold)).foregroundStyle(Theme.snow)
                                    Text("@\(person.username)").font(Theme.body(12)).foregroundStyle(Theme.muted)
                                }
                                Spacer()
                            }
                            .padding(.horizontal, 16).padding(.vertical, 10)
                        }
                        .buttonStyle(.plain)
                        Divider().overlay(Theme.line)
                    }
                }
            }
        }
        .appBackground()
        .navigationTitle(mode.title)
        .navigationBarTitleDisplayMode(.inline)
        .task { if case .idle = state { await load() } }
    }

    private func load() async {
        state = .loading
        do {
            switch mode {
            case .followers(let id): people = try await SocialService.followers(userId: id)
            case .following(let id): people = try await SocialService.following(userId: id)
            case .whoToFollow:
                people = auth.userId != nil ? try await SocialService.whoToFollow(userId: auth.userId!) : []
            }
            state = .loaded(())
        } catch { state = .failed(error.localizedDescription) }
    }
}
