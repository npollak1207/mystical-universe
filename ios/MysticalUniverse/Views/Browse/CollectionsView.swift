import SwiftUI

/// Index of editorial collections (StoryHubs). Tapping one opens its article list.
struct CollectionsView: View {
    @State private var collections: [Collection] = []
    @State private var state: Loadable<Void> = .idle

    var body: some View {
        ScrollView {
            switch state {
            case .idle, .loading: ProgressView().tint(Theme.accent).padding(.top, 60)
            case .failed(let m): ErrorState(message: m) { Task { await load() } }
            case .loaded where collections.isEmpty:
                Text("No collections yet.").font(Theme.body(14)).foregroundStyle(Theme.muted).padding(.top, 60)
            case .loaded:
                LazyVStack(spacing: 12) {
                    ForEach(collections) { collection in
                        NavigationLink(value: collection) { CollectionCard(collection: collection) }
                            .buttonStyle(.plain)
                    }
                }
                .padding(16)
            }
        }
        .appBackground()
        .navigationTitle("Collections")
        .navigationBarTitleDisplayMode(.inline)
        .task { if case .idle = state { await load() } }
    }

    private func load() async {
        state = .loading
        collections = (try? await ContentService.collections()) ?? []
        state = .loaded(())
    }
}

struct CollectionCard: View {
    let collection: Collection
    var body: some View {
        ZStack(alignment: .bottomLeading) {
            RemoteImage(urlString: collection.coverImageURL)
                .frame(height: 140).frame(maxWidth: .infinity).clipped()
                .overlay(LinearGradient(colors: [.clear, .black.opacity(0.7)], startPoint: .center, endPoint: .bottom))
            VStack(alignment: .leading, spacing: 2) {
                Text(collection.name).font(Theme.display(18)).foregroundStyle(.white)
                if let d = collection.description {
                    Text(d).font(Theme.body(12)).foregroundStyle(.white.opacity(0.8)).lineLimit(1)
                }
            }
            .padding(12)
        }
        .clipShape(RoundedRectangle(cornerRadius: 14))
    }
}
