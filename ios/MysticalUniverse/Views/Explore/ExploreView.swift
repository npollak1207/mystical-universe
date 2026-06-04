import SwiftUI

/// Browse hub: search articles plus a grid of titles (movies/shows) and the
/// category list. Mirrors the web `/explore`, `/titles`, `/search` surfaces.
struct ExploreView: View {
    @State private var titles: [Title] = []
    @State private var categories: [Category] = []
    @State private var state: Loadable<Void> = .idle

    @State private var query = ""
    @State private var results = SearchService.Results()
    @State private var searching = false

    private let columns = [GridItem(.adaptive(minimum: 110), spacing: 12)]

    var body: some View {
        NavigationStack {
            ScrollView {
                if !query.isEmpty {
                    searchResults
                } else {
                    browse
                }
            }
            .appBackground()
            .navigationTitle("Explore")
            .appDestinations()
        }
        .searchable(text: $query, prompt: "Search articles, reviews…")
        .onChange(of: query) { _, newValue in
            Task { await runSearch(newValue) }
        }
        .task { if case .idle = state { await load() } }
    }

    @ViewBuilder private var browse: some View {
        switch state {
        case .idle, .loading:
            ProgressView().tint(Theme.accent).padding(.top, 80)
        case .failed(let message):
            ErrorState(message: message) { Task { await load() } }
        case .loaded:
            VStack(alignment: .leading, spacing: 24) {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 10) {
                        browseChip("Collections", "rectangle.stack.fill", .collections)
                        browseChip("Lists", "list.star", .lists)
                        browseChip("Leaderboard", "trophy.fill", .leaderboard)
                        browseChip("Watch parties", "popcorn.fill", .parties)
                    }
                }
                if !categories.isEmpty {
                    VStack(alignment: .leading, spacing: 10) {
                        SectionHeader(title: "Categories")
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) {
                                ForEach(categories) { cat in
                                    NavigationLink(value: cat) { Pill(text: cat.name) }
                                        .buttonStyle(.plain)
                                }
                            }
                        }
                    }
                }
                VStack(alignment: .leading, spacing: 12) {
                    SectionHeader(title: "Titles")
                    LazyVGrid(columns: columns, spacing: 14) {
                        ForEach(titles) { title in
                            NavigationLink(value: title) { PosterCard(title: title) }
                                .buttonStyle(.plain)
                        }
                    }
                }
            }
            .padding(16)
        }
    }

    @ViewBuilder private var searchResults: some View {
        VStack(alignment: .leading, spacing: 14) {
            if searching { ProgressView().tint(Theme.accent) }
            else if results.isEmpty {
                Text("No results for “\(query)”.").font(Theme.body(14)).foregroundStyle(Theme.muted)
            }
            if !results.people.isEmpty {
                SectionHeader(title: "People")
                ForEach(results.people) { person in
                    NavigationLink(value: person) {
                        HStack(spacing: 10) {
                            Avatar(urlString: person.avatarURL, name: person.displayName, size: 36)
                            VStack(alignment: .leading, spacing: 1) {
                                Text(person.displayName).font(Theme.body(14, .semibold)).foregroundStyle(Theme.snow)
                                Text("@\(person.username)").font(Theme.body(12)).foregroundStyle(Theme.muted)
                            }
                            Spacer()
                        }
                    }.buttonStyle(.plain)
                }
            }
            if !results.titles.isEmpty || !results.tmdb.isEmpty {
                SectionHeader(title: "Titles")
                ForEach(results.titles) { title in
                    NavigationLink(value: title) {
                        HStack(spacing: 10) {
                            RemoteImage(urlString: title.posterURL).frame(width: 36, height: 54).clipShape(RoundedRectangle(cornerRadius: 6))
                            Text(title.name).font(Theme.body(14)).foregroundStyle(Theme.snow)
                            Spacer()
                        }
                    }.buttonStyle(.plain)
                }
                ForEach(results.tmdb) { r in
                    NavigationLink(value: r) {
                        HStack(spacing: 10) {
                            RemoteImage(urlString: r.posterUrl).frame(width: 36, height: 54).clipShape(RoundedRectangle(cornerRadius: 6))
                            VStack(alignment: .leading, spacing: 2) {
                                Text(r.name).font(Theme.body(14)).foregroundStyle(Theme.snow)
                                Text(r.year.map(String.init) ?? "TMDB").font(Theme.body(11)).foregroundStyle(Theme.muted)
                            }
                            Spacer()
                        }
                    }.buttonStyle(.plain)
                }
            }
            if !results.articles.isEmpty {
                SectionHeader(title: "Articles")
                ForEach(results.articles) { article in
                    NavigationLink(value: article) { ArticleCard(article: article) }.buttonStyle(.plain)
                }
            }
        }
        .padding(16)
    }

    private func load() async {
        state = .loading
        do {
            async let t = ContentService.titles()
            async let c = ContentService.categories()
            titles = try await t
            categories = try await c
            state = .loaded(())
        } catch {
            state = .failed(error.localizedDescription)
        }
    }

    private func runSearch(_ text: String) async {
        let trimmed = text.trimmingCharacters(in: .whitespaces)
        guard trimmed.count >= 2 else { results = SearchService.Results(); searching = false; return }
        searching = true
        // Debounce, then drop the result if the query moved on (out-of-order guard).
        try? await Task.sleep(nanoseconds: 250_000_000)
        guard query.trimmingCharacters(in: .whitespaces) == trimmed else { return }
        let fetched = (try? await SearchService.search(trimmed)) ?? SearchService.Results()
        guard query.trimmingCharacters(in: .whitespaces) == trimmed else { return }
        results = fetched
        searching = false
    }

    private func browseChip(_ label: String, _ icon: String, _ route: BrowseRoute) -> some View {
        NavigationLink(value: route) {
            HStack(spacing: 6) {
                Image(systemName: icon)
                Text(label).font(Theme.body(13, .semibold))
            }
            .foregroundStyle(Theme.snow)
            .padding(.horizontal, 14).padding(.vertical, 10)
            .background(Theme.panel, in: Capsule())
            .overlay(Capsule().strokeBorder(Theme.line, lineWidth: 1))
        }
        .buttonStyle(.plain)
    }
}

struct PosterCard: View {
    let title: Title
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            RemoteImage(urlString: title.posterURL)
                .aspectRatio(2.0 / 3.0, contentMode: .fill)
                .clipShape(RoundedRectangle(cornerRadius: 10))
            Text(title.name)
                .font(Theme.body(13, .semibold))
                .foregroundStyle(Theme.snow)
                .lineLimit(2)
            if let year = title.releaseYear {
                Text(year).font(Theme.body(11)).foregroundStyle(Theme.muted)
            }
        }
    }
}
