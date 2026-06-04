import SwiftUI

/// The editorial home: a featured rail, "trending this week", and the
/// latest grid — mirroring the web homepage's primary rows.
struct HomeView: View {
    @State private var featured: [Article] = []
    @State private var trending: [Article] = []
    @State private var latest: [Article] = []
    @State private var state: Loadable<Void> = .idle

    var body: some View {
        NavigationStack {
            ScrollView {
                switch state {
                case .idle, .loading:
                    ProgressView().tint(Theme.accent).padding(.top, 80)
                case .failed(let message):
                    ErrorState(message: message) { Task { await load() } }
                case .loaded:
                    content
                }
            }
            .appBackground()
            .navigationTitle("Discover")
            .toolbarColorScheme(.dark, for: .navigationBar)
            .appDestinations()
        }
        .task { if case .idle = state { await load() } }
        .refreshable { await load() }
    }

    private var content: some View {
        VStack(alignment: .leading, spacing: 28) {
            if !featured.isEmpty { featuredRail }
            if !trending.isEmpty {
                VStack(alignment: .leading, spacing: 12) {
                    SectionHeader(title: "Trending this week")
                    ForEach(Array(trending.enumerated()), id: \.element.id) { index, article in
                        NavigationLink(value: article) {
                            TrendingRow(rank: index + 1, article: article)
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.horizontal, 16)
            }
            VStack(alignment: .leading, spacing: 12) {
                SectionHeader(title: "Latest")
                ForEach(latest) { article in
                    NavigationLink(value: article) { ArticleCard(article: article) }
                        .buttonStyle(.plain)
                }
            }
            .padding(.horizontal, 16)
        }
        .padding(.vertical, 16)
    }

    private var featuredRail: some View {
        VStack(alignment: .leading, spacing: 12) {
            SectionHeader(title: "Featured").padding(.horizontal, 16)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 14) {
                    ForEach(featured) { article in
                        NavigationLink(value: article) { FeaturedCard(article: article) }
                            .buttonStyle(.plain)
                    }
                }
                .padding(.horizontal, 16)
            }
        }
    }

    private func load() async {
        state = .loading
        do {
            async let f = ContentService.featuredArticles()
            async let t = ContentService.trendingArticles()
            async let l = ContentService.latestArticles(limit: 16)
            featured = try await f
            trending = try await t
            latest = try await l
            state = .loaded(())
        } catch {
            state = .failed(error.localizedDescription)
        }
    }
}

// MARK: - Cards

struct FeaturedCard: View {
    let article: Article
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            RemoteImage(urlString: article.heroImageURL)
                .frame(width: 280, height: 170)
                .clipped()
            VStack(alignment: .leading, spacing: 6) {
                if let cat = article.category?.name { Pill(text: cat) }
                Text(article.title)
                    .font(Theme.display(18))
                    .foregroundStyle(Theme.snow)
                    .lineLimit(2)
                if let dek = article.dek {
                    Text(dek).font(Theme.body(13)).foregroundStyle(Theme.muted).lineLimit(2)
                }
            }
            .padding(12)
        }
        .frame(width: 280)
        .cardSurface()
    }
}

struct ArticleCard: View {
    let article: Article
    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            RemoteImage(urlString: article.heroImageURL)
                .frame(width: 110, height: 80)
                .clipShape(RoundedRectangle(cornerRadius: 10))
            VStack(alignment: .leading, spacing: 5) {
                if let cat = article.category?.name { Pill(text: cat) }
                Text(article.title)
                    .font(Theme.display(16))
                    .foregroundStyle(Theme.snow)
                    .lineLimit(3)
                HStack(spacing: 8) {
                    if let author = article.author?.displayName {
                        Text(author)
                    }
                    if article.kind == .review, let score = article.reviewScore {
                        Text("· ★ \(score, specifier: "%.1f")").foregroundStyle(Theme.gold)
                    }
                    Spacer()
                    Text("\(article.readingMinutes) min")
                }
                .font(Theme.body(12))
                .foregroundStyle(Theme.muted)
            }
            Spacer(minLength: 0)
        }
        .padding(12)
        .cardSurface()
    }
}

struct TrendingRow: View {
    let rank: Int
    let article: Article
    var body: some View {
        HStack(spacing: 14) {
            Text("\(rank)")
                .font(Theme.display(28))
                .foregroundStyle(Theme.accent)
                .frame(width: 34, alignment: .leading)
            VStack(alignment: .leading, spacing: 3) {
                Text(article.title)
                    .font(Theme.body(15, .semibold))
                    .foregroundStyle(Theme.snow)
                    .lineLimit(2)
                Text("\(article.viewCount) views")
                    .font(Theme.body(12))
                    .foregroundStyle(Theme.muted)
            }
            Spacer()
        }
        .padding(.vertical, 6)
    }
}
