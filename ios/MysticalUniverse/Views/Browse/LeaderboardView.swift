import SwiftUI

/// Community leaderboard ranked by spotlight.
struct LeaderboardView: View {
    @State private var profiles: [Profile] = []
    @State private var state: Loadable<Void> = .idle

    var body: some View {
        ScrollView {
            switch state {
            case .idle, .loading: ProgressView().tint(Theme.accent).padding(.top, 60)
            case .failed(let m): ErrorState(message: m) { Task { await load() } }
            case .loaded:
                LazyVStack(spacing: 0) {
                    ForEach(Array(profiles.enumerated()), id: \.element.id) { idx, profile in
                        NavigationLink(value: profile) {
                            HStack(spacing: 14) {
                                Text("\(idx + 1)")
                                    .font(Theme.display(20))
                                    .foregroundStyle(idx < 3 ? Theme.gold : Theme.muted)
                                    .frame(width: 34, alignment: .leading)
                                Avatar(urlString: profile.avatarURL, name: profile.displayName, size: 40)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(profile.displayName).font(Theme.body(15, .semibold)).foregroundStyle(Theme.snow)
                                    Text("@\(profile.username)").font(Theme.body(12)).foregroundStyle(Theme.muted)
                                }
                                Spacer()
                                Text("\(profile.spotlight ?? 0)")
                                    .font(Theme.display(18)).foregroundStyle(Theme.accent)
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
        .navigationTitle("Leaderboard")
        .navigationBarTitleDisplayMode(.inline)
        .task { if case .idle = state { await load() } }
    }

    private func load() async {
        state = .loading
        profiles = (try? await LeaderboardService.topProfiles()) ?? []
        state = .loaded(())
    }
}
