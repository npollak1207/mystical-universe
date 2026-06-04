import SwiftUI

/// Authoring hub: your articles (drafts + published) with quick actions, plus
/// links to analytics and (for staff) the moderation queue.
struct StudioView: View {
    @Environment(AuthStore.self) private var auth
    @State private var articles: [Article] = []
    @State private var state: Loadable<Void> = .idle
    @State private var writing = false
    @State private var editing: Article?
    @State private var ytBusy = false
    @State private var ytResult: String?

    private var isStaff: Bool { auth.profile?.role == .author || auth.profile?.role == .admin }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                AnalyticsBar()
                if isStaff {
                    LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 12) {
                        NavigationLink { ModerationView() } label: { hubTile("Moderation", "flag.fill") }.buttonStyle(.plain)
                        NavigationLink { TitlesManageView() } label: { hubTile("Titles", "film.fill") }.buttonStyle(.plain)
                        NavigationLink { CollectionsManageView() } label: { hubTile("Collections", "rectangle.stack.fill") }.buttonStyle(.plain)
                        NavigationLink { MediaLibraryView() } label: { hubTile("Media", "photo.fill") }.buttonStyle(.plain)
                        Button { Task { await importYouTube() } } label: { hubTile(ytBusy ? "Importing…" : "YouTube import", "play.rectangle.fill") }
                            .buttonStyle(.plain).disabled(ytBusy)
                    }
                }

                SectionHeader(title: "Your articles")
                switch state {
                case .idle, .loading: ProgressView().tint(Theme.accent)
                case .failed(let m): ErrorState(message: m) { Task { await load() } }
                case .loaded where articles.isEmpty:
                    Text("No articles yet — tap + to write one.").font(Theme.body(14)).foregroundStyle(Theme.muted)
                case .loaded:
                    ForEach(articles) { article in studioRow(article) }
                }
            }
            .padding(16)
        }
        .appBackground()
        .navigationTitle("Studio")
        .navigationBarTitleDisplayMode(.inline)
        .appDestinations()
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button { writing = true } label: { Image(systemName: "square.and.pencil") }
            }
        }
        .sheet(isPresented: $writing) { WriteView(existing: nil) { await load() } }
        .sheet(item: $editing) { article in WriteView(existing: article) { await load() } }
        .alert("YouTube import", isPresented: .constant(ytResult != nil)) {
            Button("OK") { ytResult = nil }
        } message: { Text(ytResult ?? "") }
        .task { if case .idle = state { await load() } }
    }

    private func importYouTube() async {
        ytBusy = true; defer { ytBusy = false }
        do { let n = try await WebAPI.youtubeImport(); ytResult = "Imported \(n) new draft\(n == 1 ? "" : "s")."; await load() }
        catch { ytResult = (error as? WebAPI.APIError)?.message ?? "Import failed." }
    }

    private func hubTile(_ label: String, _ icon: String) -> some View {
        VStack(spacing: 6) {
            Image(systemName: icon).font(.system(size: 22)).foregroundStyle(Theme.accent)
            Text(label).font(Theme.body(13, .semibold)).foregroundStyle(Theme.snow)
        }
        .frame(maxWidth: .infinity).padding(.vertical, 18).cardSurface()
    }

    private func studioRow(_ article: Article) -> some View {
        HStack(spacing: 12) {
            NavigationLink(value: article) {
                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 6) {
                        Pill(text: article.status == .published ? "Live" : "Draft",
                             color: article.status == .published ? Theme.accent : Theme.muted)
                        if article.kind == .review { Pill(text: "Review", color: Theme.gold) }
                    }
                    Text(article.title).font(Theme.body(15, .semibold)).foregroundStyle(Theme.snow).lineLimit(2)
                    Text("\(article.viewCount) views · \(article.commentCount) comments")
                        .font(Theme.body(12)).foregroundStyle(Theme.muted)
                }
            }
            .buttonStyle(.plain)
            Spacer()
            Menu {
                Button("Edit") { editing = article }
                Button(article.status == .published ? "Unpublish" : "Publish") {
                    Task { try? await AuthoringService.setPublished(articleId: article.id, published: article.status != .published); await load() }
                }
                Button("Delete", role: .destructive) {
                    Task { try? await AuthoringService.softDelete(articleId: article.id); await load() }
                }
            } label: { Image(systemName: "ellipsis").foregroundStyle(Theme.muted).padding(8) }
        }
        .padding(12).cardSurface()
    }

    private func load() async {
        guard let uid = auth.userId else { state = .loaded(()); return }
        state = .loading
        articles = (try? await AuthoringService.myArticles(userId: uid)) ?? []
        state = .loaded(())
    }
}

/// Small inline analytics summary row.
struct AnalyticsBar: View {
    @Environment(AuthStore.self) private var auth
    @State private var summary = AnalyticsService.Summary()

    var body: some View {
        HStack(spacing: 0) {
            stat("Articles", summary.articleCount)
            stat("Published", summary.publishedCount)
            stat("Views", summary.totalViews)
            stat("Comments", summary.totalComments)
        }
        .padding(.vertical, 12).cardSurface()
        .task { if let uid = auth.userId { summary = (try? await AnalyticsService.summary(userId: uid)) ?? summary } }
    }

    private func stat(_ label: String, _ value: Int) -> some View {
        VStack(spacing: 3) {
            Text("\(value)").font(Theme.display(18)).foregroundStyle(Theme.snow)
            Text(label).font(Theme.body(10)).foregroundStyle(Theme.muted)
        }
        .frame(maxWidth: .infinity)
    }
}
