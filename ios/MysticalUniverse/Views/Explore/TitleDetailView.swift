import SwiftUI

/// A movie/show detail page: backdrop, poster, metadata, synopsis, community
/// rating, watched/watchlist controls, and related coverage.
struct TitleDetailView: View {
    @Environment(AuthStore.self) private var auth
    let title: Title

    @State private var rating = TitleService.RatingSummary()
    @State private var watched = false
    @State private var onWatchlist = false
    @State private var related: [Article] = []
    @State private var discussion: [Post] = []
    @State private var communities: [Server] = []
    @State private var showCompose = false
    @State private var busy = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                hero
                VStack(alignment: .leading, spacing: 16) {
                    ratingPanel
                    actionButtons
                    if let genres = title.genres, !genres.isEmpty {
                        Text(genres.joined(separator: " · "))
                            .font(Theme.body(13)).foregroundStyle(Theme.muted)
                    }
                    if let tagline = title.tagline {
                        Text(tagline).font(Theme.body(15)).italic().foregroundStyle(Theme.accentBright)
                    }
                    if let synopsis = title.synopsis {
                        Text(synopsis).font(Theme.body(16)).foregroundStyle(Theme.snow).lineSpacing(4)
                    }
                    if let where_ = title.whereToWatch {
                        Label(where_, systemImage: "play.tv").font(Theme.body(14)).foregroundStyle(Theme.muted)
                    }
                    if !related.isEmpty {
                        Divider().overlay(Theme.line)
                        SectionHeader(title: "Related coverage")
                        ForEach(related) { article in
                            NavigationLink(value: article) { ArticleCard(article: article) }.buttonStyle(.plain)
                        }
                    }

                    if !communities.isEmpty {
                        Divider().overlay(Theme.line)
                        SectionHeader(title: "Communities")
                        ForEach(communities) { s in
                            NavigationLink { ServerDetailView(server: s) } label: {
                                HStack(spacing: 10) {
                                    RemoteImage(urlString: s.iconURL).frame(width: 36, height: 36).clipShape(RoundedRectangle(cornerRadius: 9))
                                    VStack(alignment: .leading, spacing: 1) {
                                        Text(s.name).foregroundStyle(Theme.snow)
                                        if let d = s.description, !d.isEmpty {
                                            Text(d).font(Theme.body(12)).foregroundStyle(Theme.muted).lineLimit(1)
                                        }
                                    }
                                    Spacer()
                                    Image(systemName: "chevron.right").font(.system(size: 12)).foregroundStyle(Theme.muted)
                                }
                            }.buttonStyle(.plain)
                        }
                    }

                    Divider().overlay(Theme.line)
                    HStack {
                        SectionHeader(title: "Discussion")
                        Button { showCompose = true } label: { Image(systemName: "square.and.pencil").foregroundStyle(Theme.accent) }
                    }
                    if discussion.isEmpty {
                        Text("No posts yet — start the conversation.").font(Theme.body(13)).foregroundStyle(Theme.muted)
                    }
                    ForEach(discussion) { post in
                        NavigationLink(value: post) { PostRow(post: post) }.buttonStyle(.plain)
                        Divider().overlay(Theme.line)
                    }
                }
                .padding(.horizontal, 16)
            }
        }
        .appBackground()
        .navigationTitle("")
        .navigationBarTitleDisplayMode(.inline)
        .sheet(isPresented: $showCompose) {
            ComposerView(presetTitle: title) { discussion = (try? await FeedService.postsForTitle(titleId: title.id)) ?? discussion }
        }
        .task { await load() }
    }

    private var hero: some View {
        ZStack(alignment: .bottomLeading) {
            RemoteImage(urlString: title.backdropURL ?? title.posterURL)
                .frame(height: 200).frame(maxWidth: .infinity).clipped()
                .overlay(LinearGradient(colors: [.clear, Theme.night], startPoint: .top, endPoint: .bottom))
            HStack(alignment: .bottom, spacing: 12) {
                RemoteImage(urlString: title.posterURL)
                    .frame(width: 90, height: 135).clipShape(RoundedRectangle(cornerRadius: 8))
                VStack(alignment: .leading, spacing: 4) {
                    Text(title.name).font(Theme.display(22)).foregroundStyle(Theme.snow)
                    HStack(spacing: 8) {
                        Pill(text: title.kind.label)
                        if let year = title.releaseYear {
                            Text(year).font(Theme.body(13)).foregroundStyle(Theme.muted)
                        }
                        if let r = title.tmdbRating {
                            Text("★ \(r, specifier: "%.1f")").font(Theme.body(13)).foregroundStyle(Theme.gold)
                        }
                    }
                }
            }
            .padding(16)
        }
    }

    private var ratingPanel: some View {
        VStack(spacing: 8) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Community").font(Theme.body(11)).foregroundStyle(Theme.muted)
                    Text(rating.average.map { String(format: "%.1f", $0) } ?? "–")
                        .font(Theme.display(28)).foregroundStyle(Theme.gold)
                    Text("\(rating.count) ratings").font(Theme.body(11)).foregroundStyle(Theme.muted)
                }
                Spacer()
                VStack(alignment: .trailing, spacing: 4) {
                    Text("Your rating").font(Theme.body(11)).foregroundStyle(Theme.muted)
                    StarRating(value: rating.mine ?? 0) { score in Task { await setRating(score) } }
                }
            }
        }
        .padding(14).cardSurface()
    }

    private var actionButtons: some View {
        HStack(spacing: 10) {
            Button { Task { await toggleWatched() } } label: {
                Label(watched ? "Watched" : "Mark watched", systemImage: watched ? "checkmark.circle.fill" : "circle")
                    .font(Theme.body(13, .semibold)).frame(maxWidth: .infinity).padding(.vertical, 10)
                    .background(watched ? AnyShapeStyle(Theme.accentSoft) : AnyShapeStyle(Theme.panel2), in: RoundedRectangle(cornerRadius: 10))
                    .foregroundStyle(watched ? Theme.accentBright : Theme.snow)
            }
            Button { Task { await toggleWatchlist() } } label: {
                Label(onWatchlist ? "On watchlist" : "Watchlist", systemImage: onWatchlist ? "bookmark.fill" : "bookmark")
                    .font(Theme.body(13, .semibold)).frame(maxWidth: .infinity).padding(.vertical, 10)
                    .background(onWatchlist ? AnyShapeStyle(Theme.accentSoft) : AnyShapeStyle(Theme.panel2), in: RoundedRectangle(cornerRadius: 10))
                    .foregroundStyle(onWatchlist ? Theme.accentBright : Theme.snow)
            }
        }
        .buttonStyle(.plain)
        .disabled(busy)
    }

    private func load() async {
        async let r = try? TitleService.ratings(titleId: title.id, userId: auth.userId)
        async let rel = try? ContentService.articlesForTitle(titleId: title.id)
        async let disc = try? FeedService.postsForTitle(titleId: title.id)
        async let comm = try? ServerService.serversForTitle(title.id)
        rating = await r ?? TitleService.RatingSummary()
        related = await rel ?? []
        discussion = await disc ?? []
        communities = await comm ?? []
        if let uid = auth.userId {
            watched = (try? await TitleService.isWatched(titleId: title.id, userId: uid)) ?? false
            onWatchlist = (try? await SocialService.isFollowing(targetType: .title, targetId: title.id, followerId: uid)) ?? false
        }
    }

    private func setRating(_ score: Double) async {
        guard let uid = auth.userId else { return }
        rating.mine = score
        try? await TitleService.setRating(titleId: title.id, userId: uid, score: score)
        rating = (try? await TitleService.ratings(titleId: title.id, userId: uid)) ?? rating
    }

    private func toggleWatched() async {
        guard let uid = auth.userId else { return }
        watched.toggle()
        _ = try? await TitleService.toggleWatched(titleId: title.id, userId: uid)
    }

    private func toggleWatchlist() async {
        guard let uid = auth.userId else { return }
        onWatchlist.toggle()
        _ = try? await SocialService.toggleFollow(targetType: .title, targetId: title.id, followerId: uid)
    }
}

/// A 0–10 star rating control (half-steps shown as whole stars over 5, scaled).
struct StarRating: View {
    let value: Double      // 0...10
    let onSet: (Double) -> Void

    var body: some View {
        HStack(spacing: 3) {
            ForEach(1...5, id: \.self) { i in
                let threshold = Double(i) * 2.0
                Image(systemName: value >= threshold ? "star.fill" : (value >= threshold - 1 ? "star.leadinghalf.filled" : "star"))
                    .foregroundStyle(Theme.gold)
                    .onTapGesture { onSet(threshold) }
            }
        }
        .font(.system(size: 18))
    }
}
