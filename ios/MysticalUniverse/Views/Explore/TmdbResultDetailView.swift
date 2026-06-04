import SwiftUI

/// Detail for a TMDB search result not yet in the local catalog. Shows the
/// movie/show; staff can add it to the catalog (which then unlocks ratings,
/// discussion, etc. via the normal TitleDetailView).
struct TmdbResultDetailView: View {
    @Environment(AuthStore.self) private var auth
    let result: TmdbResult
    @State private var importing = false
    @State private var importedTitle: Title?
    @State private var error: String?

    private var isStaff: Bool { auth.profile?.role == .author || auth.profile?.role == .admin }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                RemoteImage(urlString: result.posterUrl)
                    .frame(height: 260).frame(maxWidth: .infinity).clipped()
                    .zoomable(result.posterUrl)
                VStack(alignment: .leading, spacing: 12) {
                    Text(result.name).font(Theme.display(24)).foregroundStyle(Theme.snow)
                    HStack(spacing: 8) {
                        Pill(text: result.mediaType == "tv" ? "TV" : "Movie")
                        if let y = result.year { Text(String(y)).font(Theme.body(13)).foregroundStyle(Theme.muted) }
                        if let r = result.rating { Text("★ \(r, specifier: "%.1f")").font(Theme.body(13)).foregroundStyle(Theme.gold) }
                        Pill(text: "TMDB", color: Theme.muted)
                    }
                    if !result.overview.isEmpty {
                        Text(result.overview).font(Theme.body(16)).foregroundStyle(Theme.snow).lineSpacing(4)
                    }
                    if let importedTitle {
                        NavigationLink(value: importedTitle) {
                            Label("Open in catalog", systemImage: "arrow.right.circle.fill")
                                .font(Theme.body(15, .bold)).frame(maxWidth: .infinity).padding(.vertical, 12)
                                .background(Theme.brandGradient, in: RoundedRectangle(cornerRadius: 12)).foregroundStyle(.white)
                        }.buttonStyle(.plain)
                    } else if isStaff {
                        Button { Task { await add() } } label: {
                            Label(importing ? "Adding…" : "Add to catalog", systemImage: "plus.circle")
                                .font(Theme.body(15, .bold)).frame(maxWidth: .infinity).padding(.vertical, 12)
                                .background(Theme.panel2, in: RoundedRectangle(cornerRadius: 12)).foregroundStyle(Theme.snow)
                                .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Theme.line, lineWidth: 1))
                        }.buttonStyle(.plain).disabled(importing)
                    }
                    if let error { Text(error).font(Theme.body(13)).foregroundStyle(.red) }
                }
                .padding(.horizontal, 16)
            }
        }
        .appBackground()
        .navigationTitle("").navigationBarTitleDisplayMode(.inline)
    }

    private func add() async {
        importing = true; defer { importing = false }
        do {
            let imported = try await WebAPI.tmdbImport(tmdbId: result.tmdbId, mediaType: result.mediaType)
            importedTitle = try? await ContentService.title(slug: imported.slug)
            if importedTitle == nil { error = "Imported, but couldn't open it." }
        } catch { self.error = (error as? WebAPI.APIError)?.message ?? "Import failed." }
    }
}
