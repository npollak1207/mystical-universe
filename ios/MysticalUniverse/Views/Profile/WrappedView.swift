import SwiftUI

/// A lightweight "wrapped" — the member's headline stats this year.
struct WrappedView: View {
    @Environment(AuthStore.self) private var auth
    @State private var analytics = AnalyticsService.Summary()
    @State private var stats = ProfileStats()

    var body: some View {
        ScrollView {
            VStack(spacing: 22) {
                Wordmark(size: 24).padding(.top, 12)
                Text("Your year in The Mystical Universe")
                    .font(Theme.body(15)).foregroundStyle(Theme.muted)

                bigStat("\(auth.profile?.spotlight ?? 0)", "Spotlight earned")
                HStack(spacing: 12) {
                    smallStat("\(analytics.articleCount)", "Articles")
                    smallStat("\(analytics.totalViews)", "Views")
                }
                HStack(spacing: 12) {
                    smallStat("\(stats.followerCount)", "Followers")
                    smallStat("\(analytics.totalComments)", "Comments")
                }
            }
            .padding(20)
        }
        .appBackground()
        .navigationTitle("Wrapped")
        .navigationBarTitleDisplayMode(.inline)
        .task {
            if let uid = auth.userId {
                analytics = (try? await AnalyticsService.summary(userId: uid)) ?? analytics
                stats = (try? await ProfileService.stats(userId: uid)) ?? stats
            }
        }
    }

    private func bigStat(_ value: String, _ label: String) -> some View {
        VStack(spacing: 6) {
            Text(value).font(Theme.display(52)).foregroundStyle(Theme.accentBright)
            Text(label).font(Theme.body(14)).foregroundStyle(Theme.muted)
        }
        .frame(maxWidth: .infinity).padding(.vertical, 30)
        .background(Theme.brandGradient.opacity(0.18), in: RoundedRectangle(cornerRadius: 18))
    }

    private func smallStat(_ value: String, _ label: String) -> some View {
        VStack(spacing: 4) {
            Text(value).font(Theme.display(30)).foregroundStyle(Theme.snow)
            Text(label).font(Theme.body(12)).foregroundStyle(Theme.muted)
        }
        .frame(maxWidth: .infinity).padding(.vertical, 22).cardSurface()
    }
}
