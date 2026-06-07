import SwiftUI

// Shared building blocks for the Discord-like servers feature: title binding,
// the title-channel banner, custom-role management, and private-channel members.

/// A title chosen in a picker (library row or freshly imported from TMDB).
struct PickedTitle: Identifiable, Hashable {
    let id: UUID
    let name: String
    let posterURL: String?
}

/// Hex → Color (roles store a hex string like "#a855f7").
extension Color {
    init(hexString: String?) {
        let s = (hexString ?? "").trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        var v: UInt64 = 0
        guard s.count == 6, Scanner(string: s).scanHexInt64(&v) else { self = Theme.accentBright; return }
        self = Color(red: Double((v >> 16) & 0xff) / 255, green: Double((v >> 8) & 0xff) / 255, blue: Double(v & 0xff) / 255)
    }
}

let ROLE_COLORS = ["#a855f7", "#3b82f6", "#22c55e", "#f59e0b", "#ef4444", "#ec4899", "#14b8a6", "#eab308"]

// MARK: - Title picker (library + TMDB import on pick)

struct TitlePicker: View {
    @Binding var picked: PickedTitle?
    @State private var query = ""
    @State private var local: [Title] = []
    @State private var tmdb: [TmdbResult] = []
    @State private var importing = false
    @State private var searchTask: Task<Void, Never>?

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            if let picked {
                HStack(spacing: 8) {
                    RemoteImage(urlString: picked.posterURL).frame(width: 24, height: 34).clipShape(RoundedRectangle(cornerRadius: 4))
                    Text("🎬 \(picked.name)").font(Theme.body(13)).foregroundStyle(Theme.snow).lineLimit(1)
                    Spacer()
                    Button { self.picked = nil; query = "" } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Theme.muted) }
                }
            } else {
                TextField(importing ? "Importing…" : "Link a movie or show", text: $query)
                    .autocorrectionDisabled().disabled(importing)
                    .onChange(of: query) { _, q in
                        searchTask?.cancel()
                        searchTask = Task {
                            try? await Task.sleep(nanoseconds: 250_000_000)
                            if Task.isCancelled { return }
                            await search(q)
                        }
                    }
                if !local.isEmpty || !tmdb.isEmpty {
                    VStack(spacing: 0) {
                        ForEach(local) { t in resultRow(name: t.name, year: t.releaseYear, poster: t.posterURL, badge: "library") { picked = PickedTitle(id: t.id, name: t.name, posterURL: t.posterURL) } }
                        ForEach(tmdb) { r in resultRow(name: r.name, year: r.year.map(String.init), poster: r.posterUrl, badge: "TMDB") { Task { await importPick(r) } } }
                    }
                    .background(Theme.panel2, in: RoundedRectangle(cornerRadius: 8))
                }
            }
        }
    }

    private func resultRow(name: String, year: String?, poster: String?, badge: String, _ tap: @escaping () -> Void) -> some View {
        Button(action: tap) {
            HStack(spacing: 8) {
                RemoteImage(urlString: poster).frame(width: 22, height: 32).clipShape(RoundedRectangle(cornerRadius: 4))
                Text(name).font(Theme.body(13)).foregroundStyle(Theme.snow).lineLimit(1)
                Spacer()
                if let year { Text(year).font(Theme.body(11)).foregroundStyle(Theme.muted) }
                Text(badge).font(Theme.body(9)).foregroundStyle(Theme.muted)
                    .padding(.horizontal, 4).padding(.vertical, 1).background(Theme.panel, in: Capsule())
            }.padding(.horizontal, 8).padding(.vertical, 6)
        }.buttonStyle(.plain)
    }

    private func search(_ q: String) async {
        let trimmed = q.trimmingCharacters(in: .whitespaces)
        guard trimmed.count >= 2 else { local = []; tmdb = []; return }
        local = (try? await ServerService.searchTitles(trimmed)) ?? []
        let results = (try? await WebAPI.tmdbSearch(query: trimmed)) ?? []
        let localNames = Set(local.map { $0.name.lowercased() })
        tmdb = Array(results.filter { !localNames.contains($0.name.lowercased()) }.prefix(8))
    }

    private func importPick(_ r: TmdbResult) async {
        importing = true; defer { importing = false }
        guard let imported = try? await WebAPI.tmdbImport(tmdbId: r.tmdbId, mediaType: r.mediaType),
              let id = UUID(uuidString: imported.id) else { return }
        picked = PickedTitle(id: id, name: r.name, posterURL: r.posterUrl)
        local = []; tmdb = []
    }
}

// MARK: - Title channel banner

struct ChannelTitleBanner: View {
    let title: Title
    let watched: Bool
    let watchCount: Int
    let onToggleWatched: () -> Void

    var body: some View {
        ZStack(alignment: .leading) {
            if let b = title.backdropURL { RemoteImage(urlString: b).opacity(0.25) }
            LinearGradient(colors: [Theme.panel, Theme.panel.opacity(0.6)], startPoint: .leading, endPoint: .trailing)
            HStack(spacing: 12) {
                RemoteImage(urlString: title.posterURL).frame(width: 40, height: 60).clipShape(RoundedRectangle(cornerRadius: 6))
                VStack(alignment: .leading, spacing: 2) {
                    HStack(spacing: 6) {
                        Text(title.name).font(Theme.body(15, .semibold)).foregroundStyle(Theme.snow).lineLimit(1)
                        if let y = title.releaseYear { Text(y).font(Theme.body(12)).foregroundStyle(Theme.muted) }
                        if let r = title.tmdbRating { Text("★ \(String(format: "%.1f", r))").font(Theme.body(11)).foregroundStyle(.yellow) }
                    }
                    HStack(spacing: 10) {
                        if watchCount > 0 { Text("👁 \(watchCount)").font(Theme.body(11)).foregroundStyle(Theme.muted) }
                        if let yt = title.trailerYouTubeId, let url = URL(string: "https://youtube.com/watch?v=\(yt)") {
                            Link("▶ Trailer", destination: url).font(Theme.body(11)).foregroundStyle(Theme.accentBright)
                        }
                    }
                }
                Spacer()
                Button(action: onToggleWatched) {
                    Image(systemName: watched ? "checkmark.circle.fill" : "circle")
                        .foregroundStyle(watched ? Theme.accentBright : Theme.muted)
                    Text(watched ? "Watched" : "Mark watched").font(Theme.body(11))
                        .foregroundStyle(watched ? Theme.accentBright : Theme.muted)
                }.buttonStyle(.plain)
            }.padding(.horizontal, 14).padding(.vertical, 8)
        }
        .frame(height: 76).clipped()
        .overlay(alignment: .bottom) { Rectangle().fill(Theme.line).frame(height: 1) }
    }
}

// MARK: - Roles management

struct RolesSheet: View {
    @Environment(\.dismiss) private var dismiss
    let server: Server
    @State private var roles: [CustomRole] = []
    @State private var name = ""
    @State private var color = ROLE_COLORS[0]
    @State private var unlock: PickedTitle?

    var body: some View {
        NavigationStack {
            List {
                Section("Roles") {
                    if roles.isEmpty { Text("No roles yet.").foregroundStyle(Theme.muted).listRowBackground(Theme.panel) }
                    ForEach(roles) { r in
                        HStack(spacing: 8) {
                            Circle().fill(Color(hexString: r.color)).frame(width: 12, height: 12)
                            Text(r.name).foregroundStyle(Theme.snow)
                            if r.unlockTitleId != nil { Text("🎬 auto").font(Theme.body(10)).foregroundStyle(Theme.muted) }
                            Spacer()
                            Button { Task { try? await ServerService.deleteRole(id: r.id); await load() } } label: {
                                Image(systemName: "trash").foregroundStyle(Theme.muted)
                            }
                        }.listRowBackground(Theme.panel)
                    }
                }
                Section("New role") {
                    TextField("Name (Critic, Spoiler-cleared…)", text: $name).listRowBackground(Theme.panel)
                    HStack(spacing: 8) {
                        ForEach(ROLE_COLORS, id: \.self) { hex in
                            Circle().fill(Color(hexString: hex)).frame(width: 22, height: 22)
                                .overlay(Circle().stroke(Theme.snow, lineWidth: color == hex ? 2 : 0))
                                .onTapGesture { color = hex }
                        }
                    }.listRowBackground(Theme.panel)
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Auto-unlock title (optional)").font(Theme.body(11)).foregroundStyle(Theme.muted)
                        TitlePicker(picked: $unlock)
                    }.listRowBackground(Theme.panel)
                    Button("Add role") { Task { await create() } }.disabled(name.isEmpty).listRowBackground(Theme.panel)
                }
            }
            .scrollContentBackground(.hidden).appBackground()
            .navigationTitle("Roles").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
            .task { await load() }
        }
    }
    private func load() async { roles = (try? await ServerService.roles(serverId: server.id)) ?? [] }
    private func create() async {
        try? await ServerService.createRole(serverId: server.id, name: name, color: color, unlockTitleId: unlock?.id)
        name = ""; unlock = nil; await load()
    }
}

// MARK: - Private channel members

struct ChannelMembersSheet: View {
    @Environment(\.dismiss) private var dismiss
    let channel: Channel
    @State private var members: [Profile] = []
    @State private var username = ""

    var body: some View {
        NavigationStack {
            List {
                Section("Add member") {
                    HStack {
                        TextField("@username", text: $username).autocorrectionDisabled().textInputAutocapitalization(.never)
                        Button("Add") { Task { await add() } }.disabled(username.isEmpty)
                    }.listRowBackground(Theme.panel)
                }
                Section("Members") {
                    if members.isEmpty { Text("Just managers so far.").foregroundStyle(Theme.muted).listRowBackground(Theme.panel) }
                    ForEach(members) { p in
                        HStack {
                            RemoteImage(urlString: p.avatarURL).frame(width: 26, height: 26).clipShape(Circle())
                            Text(p.displayName).foregroundStyle(Theme.snow)
                            Spacer()
                            Button { Task { try? await ServerService.removeChannelMember(channelId: channel.id, userId: p.id); await load() } } label: {
                                Image(systemName: "xmark.circle").foregroundStyle(Theme.muted)
                            }
                        }.listRowBackground(Theme.panel)
                    }
                }
            }
            .scrollContentBackground(.hidden).appBackground()
            .navigationTitle("Channel access").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
            .task { await load() }
        }
    }
    private func load() async { members = (try? await ServerService.channelMembers(channelId: channel.id)) ?? [] }
    private func add() async {
        guard let p = try? await ServerService.profileByUsername(username) else { return }
        try? await ServerService.addChannelMember(channelId: channel.id, userId: p.id)
        username = ""; await load()
    }
}
