import SwiftUI

/// Browse public lists + the current user's own lists, with a create flow.
struct ListsView: View {
    @Environment(AuthStore.self) private var auth
    @State private var publicLists: [UserList] = []
    @State private var myLists: [UserList] = []
    @State private var tab: Tab = .discover
    @State private var showCreate = false
    @State private var state: Loadable<Void> = .idle

    private enum Tab: String, CaseIterable { case discover = "Discover", mine = "My lists" }

    var body: some View {
        ScrollView {
            Picker("", selection: $tab) {
                ForEach(Tab.allCases, id: \.self) { Text($0.rawValue).tag($0) }
            }
            .pickerStyle(.segmented).padding(16)

            let lists = tab == .discover ? publicLists : myLists
            if case .loading = state { ProgressView().tint(Theme.accent).padding(.top, 40) }
            else if lists.isEmpty {
                Text(tab == .mine ? "You haven't made a list yet." : "No public lists yet.")
                    .font(Theme.body(14)).foregroundStyle(Theme.muted).padding(.top, 40)
            }
            LazyVStack(spacing: 12) {
                ForEach(lists) { list in
                    NavigationLink(value: list) { ListCard(list: list) }.buttonStyle(.plain)
                }
            }
            .padding(.horizontal, 16)
        }
        .appBackground()
        .navigationTitle("Lists")
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button { showCreate = true } label: { Image(systemName: "plus") }
            }
        }
        .sheet(isPresented: $showCreate) {
            CreateListView { await load() }
        }
        .task { if case .idle = state { await load() } }
    }

    private func load() async {
        state = .loading
        publicLists = (try? await ListService.publicLists()) ?? []
        if let uid = auth.userId { myLists = (try? await ListService.lists(ownerId: uid)) ?? [] }
        state = .loaded(())
    }
}

struct ListCard: View {
    let list: UserList
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(list.title).font(Theme.display(17)).foregroundStyle(Theme.snow)
            if let d = list.description, !d.isEmpty {
                Text(d).font(Theme.body(13)).foregroundStyle(Theme.muted).lineLimit(2)
            }
            if !list.isPublic { Pill(text: "Private", color: Theme.muted) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(14).cardSurface()
    }
}

struct CreateListView: View {
    @Environment(AuthStore.self) private var auth
    @Environment(\.dismiss) private var dismiss
    let onDone: () async -> Void

    @State private var title = ""
    @State private var description = ""
    @State private var isPublic = true
    @State private var saving = false

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("List title", text: $title)
                    TextField("Description (optional)", text: $description, axis: .vertical)
                    Toggle("Public", isOn: $isPublic)
                }
            }
            .scrollContentBackground(.hidden)
            .appBackground()
            .navigationTitle("New list")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Create") { Task { await create() } }
                        .disabled(title.trimmingCharacters(in: .whitespaces).isEmpty || saving)
                }
            }
        }
    }

    private func create() async {
        guard let uid = auth.userId else { return }
        saving = true
        defer { saving = false }
        _ = try? await ListService.createList(ownerId: uid, title: title,
                                               description: description.isEmpty ? nil : description, isPublic: isPublic)
        await onDone()
        dismiss()
    }
}
