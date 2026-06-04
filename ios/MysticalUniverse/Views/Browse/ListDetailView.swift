import SwiftUI

/// A single list: its titles in order, with add/remove when you own it.
struct ListDetailView: View {
    @Environment(AuthStore.self) private var auth
    let list: UserList
    @State private var titles: [Title] = []
    @State private var showAdd = false
    @State private var state: Loadable<Void> = .idle

    private var isOwner: Bool { auth.userId == list.ownerId }
    private let columns = [GridItem(.adaptive(minimum: 110), spacing: 12)]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if let d = list.description, !d.isEmpty {
                    Text(d).font(Theme.body(15)).foregroundStyle(Theme.muted)
                }
                switch state {
                case .idle, .loading: ProgressView().tint(Theme.accent).padding(.top, 40)
                case .failed(let m): ErrorState(message: m) { Task { await load() } }
                case .loaded where titles.isEmpty:
                    Text("No titles yet.").font(Theme.body(14)).foregroundStyle(Theme.muted)
                case .loaded:
                    LazyVGrid(columns: columns, spacing: 14) {
                        ForEach(Array(titles.enumerated()), id: \.element.id) { idx, title in
                            NavigationLink(value: title) {
                                VStack(alignment: .leading, spacing: 4) {
                                    PosterCard(title: title)
                                    if isOwner {
                                        Button(role: .destructive) {
                                            Task { await remove(title) }
                                        } label: { Text("Remove").font(Theme.body(11)) }
                                    }
                                }
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
            }
            .padding(16)
        }
        .appBackground()
        .navigationTitle(list.title)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if isOwner {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { showAdd = true } label: { Image(systemName: "plus") }
                }
            }
        }
        .sheet(isPresented: $showAdd) {
            TitlePickerView { title in
                Task { await add(title) }
            }
        }
        .task { if case .idle = state { await load() } }
    }

    private func load() async {
        state = .loading
        titles = (try? await ListService.items(listId: list.id)) ?? []
        state = .loaded(())
    }

    private func add(_ title: Title) async {
        try? await ListService.addTitle(listId: list.id, titleId: title.id, position: titles.count)
        await load()
    }

    private func remove(_ title: Title) async {
        try? await ListService.removeTitle(listId: list.id, titleId: title.id)
        await load()
    }
}

/// Sheet to pick a title (searches the titles catalog).
struct TitlePickerView: View {
    @Environment(\.dismiss) private var dismiss
    let onPick: (Title) -> Void
    @State private var titles: [Title] = []

    var body: some View {
        NavigationStack {
            List(titles) { title in
                Button { onPick(title); dismiss() } label: {
                    HStack(spacing: 10) {
                        RemoteImage(urlString: title.posterURL)
                            .frame(width: 34, height: 50).clipShape(RoundedRectangle(cornerRadius: 5))
                        Text(title.name).foregroundStyle(Theme.snow)
                    }
                }
                .listRowBackground(Theme.panel)
            }
            .scrollContentBackground(.hidden)
            .appBackground()
            .navigationTitle("Add a title")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
            .task { titles = (try? await ContentService.titles(limit: 100)) ?? [] }
        }
    }
}
