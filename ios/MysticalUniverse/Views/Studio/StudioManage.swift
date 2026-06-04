import SwiftUI
import PhotosUI

// MARK: - Titles management

struct TitlesManageView: View {
    @State private var titles: [Title] = []
    @State private var editing: Title?
    @State private var creating = false
    @State private var importingTmdb = false

    var body: some View {
        List {
            ForEach(titles) { title in
                Button { editing = title } label: {
                    HStack(spacing: 10) {
                        RemoteImage(urlString: title.posterURL).frame(width: 32, height: 48).clipShape(RoundedRectangle(cornerRadius: 5))
                        VStack(alignment: .leading) {
                            Text(title.name).foregroundStyle(Theme.snow)
                            Text(title.kind.label).font(Theme.body(11)).foregroundStyle(Theme.muted)
                        }
                    }
                }
                .listRowBackground(Theme.panel)
                .swipeActions { Button("Delete", role: .destructive) { Task { try? await EntityService.deleteTitle(id: title.id); await load() } } }
            }
        }
        .scrollContentBackground(.hidden).appBackground()
        .navigationTitle("Titles").navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Menu {
                    Button { creating = true } label: { Label("New manual title", systemImage: "plus") }
                    Button { importingTmdb = true } label: { Label("Import from TMDB", systemImage: "arrow.down.circle") }
                } label: { Image(systemName: "plus") }
            }
        }
        .sheet(isPresented: $creating) { TitleFormView(existing: nil) { await load() } }
        .sheet(isPresented: $importingTmdb) { TmdbBrowserView { await load() } }
        .sheet(item: $editing) { t in TitleFormView(existing: t) { await load() } }
        .task { await load() }
    }
    private func load() async { titles = (try? await ContentService.titles(limit: 100)) ?? [] }
}

struct TitleFormView: View {
    @Environment(\.dismiss) private var dismiss
    let existing: Title?
    let onDone: () async -> Void
    @State private var name = ""; @State private var kind: TitleKind = .movie
    @State private var synopsis = ""; @State private var posterURL = ""; @State private var whereToWatch = ""

    var body: some View {
        NavigationStack {
            Form {
                TextField("Name", text: $name).listRowBackground(Theme.panel)
                Picker("Kind", selection: $kind) { Text("Movie").tag(TitleKind.movie); Text("TV").tag(TitleKind.tv); Text("Other").tag(TitleKind.other) }.listRowBackground(Theme.panel)
                TextField("Poster URL", text: $posterURL).listRowBackground(Theme.panel)
                TextField("Synopsis", text: $synopsis, axis: .vertical).listRowBackground(Theme.panel)
                TextField("Where to watch", text: $whereToWatch).listRowBackground(Theme.panel)
            }
            .scrollContentBackground(.hidden).appBackground()
            .navigationTitle(existing == nil ? "New title" : "Edit title").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button("Save") { Task { await save() } }.disabled(name.isEmpty) }
            }
            .onAppear {
                if let t = existing { name = t.name; kind = t.kind; synopsis = t.synopsis ?? ""; posterURL = t.posterURL ?? ""; whereToWatch = t.whereToWatch ?? "" }
            }
        }
    }
    private func save() async {
        let p = posterURL.isEmpty ? nil : posterURL, s = synopsis.isEmpty ? nil : synopsis, w = whereToWatch.isEmpty ? nil : whereToWatch
        if let t = existing { try? await EntityService.updateTitle(id: t.id, name: name, kind: kind, synopsis: s, posterURL: p, whereToWatch: w) }
        else { try? await EntityService.createTitle(name: name, kind: kind, synopsis: s, posterURL: p, releaseDate: nil, whereToWatch: w) }
        await onDone(); dismiss()
    }
}

// MARK: - Collections management

struct CollectionsManageView: View {
    @State private var collections: [Collection] = []
    @State private var editing: Collection?
    @State private var creating = false

    var body: some View {
        List {
            ForEach(collections) { c in
                Button { editing = c } label: { Text(c.name).foregroundStyle(Theme.snow) }
                    .listRowBackground(Theme.panel)
                    .swipeActions { Button("Delete", role: .destructive) { Task { try? await EntityService.deleteCollection(id: c.id); await load() } } }
            }
        }
        .scrollContentBackground(.hidden).appBackground()
        .navigationTitle("Collections").navigationBarTitleDisplayMode(.inline)
        .toolbar { ToolbarItem(placement: .topBarTrailing) { Button { creating = true } label: { Image(systemName: "plus") } } }
        .sheet(isPresented: $creating) { CollectionFormView(existing: nil) { await load() } }
        .sheet(item: $editing) { c in CollectionFormView(existing: c) { await load() } }
        .task { await load() }
    }
    private func load() async { collections = (try? await ContentService.collections()) ?? [] }
}

struct CollectionFormView: View {
    @Environment(\.dismiss) private var dismiss
    let existing: Collection?
    let onDone: () async -> Void
    @State private var name = ""; @State private var description = ""; @State private var cover = ""

    var body: some View {
        NavigationStack {
            Form {
                TextField("Name", text: $name).listRowBackground(Theme.panel)
                TextField("Description", text: $description, axis: .vertical).listRowBackground(Theme.panel)
                TextField("Cover image URL", text: $cover).listRowBackground(Theme.panel)
            }
            .scrollContentBackground(.hidden).appBackground()
            .navigationTitle(existing == nil ? "New collection" : "Edit collection").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button("Save") { Task { await save() } }.disabled(name.isEmpty) }
            }
            .onAppear { if let c = existing { name = c.name; description = c.description ?? ""; cover = c.coverImageURL ?? "" } }
        }
    }
    private func save() async {
        let d = description.isEmpty ? nil : description, cv = cover.isEmpty ? nil : cover
        if let c = existing { try? await EntityService.updateCollection(id: c.id, name: name, description: d, coverImageURL: cv) }
        else { try? await EntityService.createCollection(name: name, description: d, coverImageURL: cv) }
        await onDone(); dismiss()
    }
}

// MARK: - Media library

struct MediaLibraryView: View {
    @State private var items: [MediaService.MediaItem] = []
    @State private var pick: PhotosPickerItem?
    @State private var uploading = false
    private let columns = [GridItem(.adaptive(minimum: 100), spacing: 8)]

    var body: some View {
        ScrollView {
            if uploading { ProgressView().tint(Theme.accent).padding() }
            LazyVGrid(columns: columns, spacing: 8) {
                ForEach(items) { item in
                    RemoteImage(urlString: item.url).frame(height: 100).clipShape(RoundedRectangle(cornerRadius: 8))
                        .contextMenu {
                            Button("Delete", role: .destructive) { Task { try? await MediaService.delete(prefix: "media", name: item.name); await load() } }
                        }
                }
            }.padding(12)
        }
        .appBackground()
        .navigationTitle("Media").navigationBarTitleDisplayMode(.inline)
        .toolbar { ToolbarItem(placement: .topBarTrailing) { PhotosPicker(selection: $pick, matching: .images) { Image(systemName: "plus") } } }
        .onChange(of: pick) { _, item in Task { await upload(item) } }
        .task { await load() }
    }
    private func load() async { items = (try? await MediaService.list(prefix: "media")) ?? [] }
    private func upload(_ item: PhotosPickerItem?) async {
        guard let item, let data = try? await item.loadTransferable(type: Data.self) else { return }
        uploading = true; defer { uploading = false }
        _ = try? await MediaService.upload(data: data, prefix: "media")
        await load()
    }
}
