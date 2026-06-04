import SwiftUI

/// Upcoming watch parties, with a create flow.
struct PartiesView: View {
    @Environment(AuthStore.self) private var auth
    @State private var parties: [WatchParty] = []
    @State private var state: Loadable<Void> = .idle
    @State private var showCreate = false

    var body: some View {
        ScrollView {
            switch state {
            case .idle, .loading: ProgressView().tint(Theme.accent).padding(.top, 60)
            case .failed(let m): ErrorState(message: m) { Task { await load() } }
            case .loaded where parties.isEmpty:
                ContentUnavailableView("No parties scheduled", systemImage: "popcorn",
                    description: Text("Host one with the + button.")).padding(.top, 60)
            case .loaded:
                LazyVStack(spacing: 12) {
                    ForEach(parties) { party in
                        NavigationLink(value: party) { PartyCard(party: party) }.buttonStyle(.plain)
                    }
                }
                .padding(16)
            }
        }
        .appBackground()
        .navigationTitle("Watch parties")
        .navigationBarTitleDisplayMode(.inline)
        .navigationDestination(for: WatchParty.self) { PartyDetailView(party: $0) }
        .appDestinations()
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button { showCreate = true } label: { Image(systemName: "plus") }
            }
        }
        .sheet(isPresented: $showCreate) { CreatePartyView { await load() } }
        .task { if case .idle = state { await load() } }
    }

    private func load() async {
        state = .loading
        parties = (try? await PartyService.parties()) ?? []
        state = .loaded(())
    }
}

struct PartyCard: View {
    let party: WatchParty
    var body: some View {
        HStack(spacing: 12) {
            RemoteImage(urlString: party.title?.posterURL)
                .frame(width: 60, height: 90).clipShape(RoundedRectangle(cornerRadius: 8))
            VStack(alignment: .leading, spacing: 5) {
                Text(party.name).font(Theme.display(16)).foregroundStyle(Theme.snow).lineLimit(2)
                if let t = party.title { Text(t.name).font(Theme.body(12)).foregroundStyle(Theme.muted) }
                Label(party.scheduledAt.formatted(date: .abbreviated, time: .shortened),
                      systemImage: "calendar")
                    .font(Theme.body(12)).foregroundStyle(Theme.accentBright)
                if let host = party.host { Text("Hosted by \(host.displayName)").font(Theme.body(11)).foregroundStyle(Theme.muted) }
            }
            Spacer()
        }
        .padding(12).cardSurface()
    }
}

struct CreatePartyView: View {
    @Environment(AuthStore.self) private var auth
    @Environment(\.dismiss) private var dismiss
    let onDone: () async -> Void

    @State private var name = ""
    @State private var description = ""
    @State private var when = Date().addingTimeInterval(3600)
    @State private var picked: Title?
    @State private var showPicker = false
    @State private var saving = false

    var body: some View {
        NavigationStack {
            Form {
                Section("Details") {
                    TextField("Party name", text: $name)
                    TextField("Description (optional)", text: $description, axis: .vertical)
                    DatePicker("When", selection: $when)
                }
                Section("Title") {
                    Button { showPicker = true } label: {
                        HStack {
                            Text(picked?.name ?? "Choose a title (optional)")
                                .foregroundStyle(picked == nil ? Theme.muted : Theme.snow)
                            Spacer()
                            Image(systemName: "chevron.right").foregroundStyle(Theme.muted)
                        }
                    }
                }
            }
            .scrollContentBackground(.hidden).appBackground()
            .navigationTitle("Host a party").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Create") { Task { await create() } }
                        .disabled(name.trimmingCharacters(in: .whitespaces).isEmpty || saving)
                }
            }
            .sheet(isPresented: $showPicker) { TitlePickerView { picked = $0 } }
        }
    }

    private func create() async {
        guard let uid = auth.userId else { return }
        saving = true; defer { saving = false }
        _ = try? await PartyService.createParty(hostId: uid, name: name, titleId: picked?.id,
                                                scheduledAt: when, description: description.isEmpty ? nil : description)
        await onDone()
        dismiss()
    }
}
