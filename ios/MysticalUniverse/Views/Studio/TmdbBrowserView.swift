import SwiftUI

/// Browse/search TMDB (via the web proxy) and import a title into the catalog.
struct TmdbBrowserView: View {
    @Environment(\.dismiss) private var dismiss
    let onImported: () async -> Void
    @State private var query = ""
    @State private var results: [TmdbResult] = []
    @State private var loading = false
    @State private var importing: Set<Int> = []
    @State private var imported: Set<Int> = []
    @State private var error: String?

    var body: some View {
        NavigationStack {
            ScrollView {
                if let error { Text(error).font(Theme.body(13)).foregroundStyle(.red).padding() }
                if loading { ProgressView().tint(Theme.accent).padding() }
                LazyVStack(spacing: 10) {
                    ForEach(results) { r in row(r) }
                }
                .padding(16)
            }
            .appBackground()
            .navigationTitle("Import from TMDB").navigationBarTitleDisplayMode(.inline)
            .searchable(text: $query, prompt: "Search movies & TV")
            .onChange(of: query) { _, q in Task { await search(q) } }
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Done") { dismiss() } } }
            .task { await search("") }
        }
    }

    private func row(_ r: TmdbResult) -> some View {
        HStack(spacing: 10) {
            RemoteImage(urlString: r.posterUrl).frame(width: 46, height: 69).clipShape(RoundedRectangle(cornerRadius: 6))
            VStack(alignment: .leading, spacing: 3) {
                Text(r.name).font(Theme.body(14, .semibold)).foregroundStyle(Theme.snow).lineLimit(2)
                HStack(spacing: 6) {
                    Pill(text: r.mediaType == "tv" ? "TV" : "Movie")
                    if let y = r.year { Text(String(y)).font(Theme.body(12)).foregroundStyle(Theme.muted) }
                }
            }
            Spacer()
            if imported.contains(r.tmdbId) {
                Image(systemName: "checkmark.circle.fill").foregroundStyle(Theme.accent)
            } else if importing.contains(r.tmdbId) {
                ProgressView().tint(Theme.accent)
            } else {
                Button("Import") { Task { await importTitle(r) } }
                    .font(Theme.body(13, .semibold)).foregroundStyle(Theme.accent)
            }
        }
        .padding(10).cardSurface()
    }

    private func search(_ q: String) async {
        loading = true; defer { loading = false }
        do { results = try await WebAPI.tmdbSearch(query: q) ; error = nil }
        catch { self.error = (error as? WebAPI.APIError)?.message ?? "TMDB unavailable." }
    }

    private func importTitle(_ r: TmdbResult) async {
        importing.insert(r.tmdbId); defer { importing.remove(r.tmdbId) }
        do { try await WebAPI.tmdbImport(tmdbId: r.tmdbId, mediaType: r.mediaType); imported.insert(r.tmdbId); await onImported() }
        catch { self.error = (error as? WebAPI.APIError)?.message ?? "Import failed." }
    }
}
