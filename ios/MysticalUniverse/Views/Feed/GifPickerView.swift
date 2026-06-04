import SwiftUI

/// GIF search (via the web `/api/m/gifs` proxy) for the composer.
struct GifPickerView: View {
    @Environment(\.dismiss) private var dismiss
    let onPick: (String) -> Void
    @State private var query = ""
    @State private var gifs: [GifHit] = []
    @State private var loading = false
    private let columns = [GridItem(.adaptive(minimum: 100), spacing: 6)]

    var body: some View {
        NavigationStack {
            ScrollView {
                if loading { ProgressView().tint(Theme.accent).padding() }
                LazyVGrid(columns: columns, spacing: 6) {
                    ForEach(gifs) { gif in
                        Button { onPick(gif.url); dismiss() } label: {
                            RemoteImage(urlString: gif.preview).frame(height: 100).clipShape(RoundedRectangle(cornerRadius: 8))
                        }
                    }
                }
                .padding(12)
            }
            .appBackground()
            .navigationTitle("GIFs").navigationBarTitleDisplayMode(.inline)
            .searchable(text: $query, prompt: "Search GIFs")
            .onChange(of: query) { _, q in Task { await search(q) } }
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
            .task { await search("") }
        }
    }

    private func search(_ q: String) async {
        loading = true; defer { loading = false }
        gifs = (try? await WebAPI.gifSearch(q)) ?? []
    }
}
