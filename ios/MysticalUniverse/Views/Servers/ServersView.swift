import SwiftUI
import PhotosUI

// MARK: - Servers hub

struct ServersView: View {
    @Environment(AuthStore.self) private var auth
    @State private var mine: [MyServer] = []
    @State private var discover: [Server] = []
    @State private var inviteCode = ""
    @State private var showCreate = false
    @State private var search = ""

    private var shownDiscover: [Server] {
        let q = search.trimmingCharacters(in: .whitespaces).lowercased()
        return q.isEmpty ? discover : discover.filter { $0.name.lowercased().contains(q) }
    }

    var body: some View {
        List {
            Section("Your servers") {
                if mine.isEmpty { Text("No servers yet.").foregroundStyle(Theme.muted).listRowBackground(Theme.panel) }
                ForEach(mine.compactMap(\.server)) { s in
                    NavigationLink(value: s) { ServerRow(server: s) }.listRowBackground(Theme.panel)
                }
            }
            Section("Join with a code") {
                HStack {
                    TextField("invite code", text: $inviteCode).autocorrectionDisabled().textInputAutocapitalization(.never)
                    Button("Join") { Task { await accept() } }.disabled(inviteCode.isEmpty)
                }.listRowBackground(Theme.panel)
            }
            Section("Discover public servers") {
                if shownDiscover.isEmpty { Text(search.isEmpty ? "Nothing public yet." : "No servers match.").foregroundStyle(Theme.muted).listRowBackground(Theme.panel) }
                ForEach(shownDiscover) { s in
                    HStack {
                        ServerRow(server: s)
                        Spacer()
                        Button("Join") { Task { await join(s) } }.font(Theme.body(13))
                    }.listRowBackground(Theme.panel)
                }
            }
        }
        .scrollContentBackground(.hidden).appBackground()
        .searchable(text: $search, prompt: "Search servers")
        .navigationTitle("Servers")
        .toolbar { ToolbarItem(placement: .topBarTrailing) { Button { showCreate = true } label: { Image(systemName: "plus") } } }
        .navigationDestination(for: Server.self) { ServerDetailView(server: $0) }
        .sheet(isPresented: $showCreate) { CreateServerSheet { await load() } }
        .task { await load() }
        .refreshable { await load() }
    }

    private func load() async {
        guard let uid = auth.userId else { return }
        mine = (try? await ServerService.myServers(userId: uid)) ?? []
        let joined = Set(mine.compactMap { $0.server?.id })
        discover = ((try? await ServerService.publicServers()) ?? []).filter { !joined.contains($0.id) }
    }
    private func join(_ s: Server) async {
        guard let uid = auth.userId else { return }
        try? await ServerService.joinPublic(serverId: s.id, userId: uid)
        await load()
    }
    private func accept() async {
        let code = inviteCode.trimmingCharacters(in: .whitespaces)
        guard !code.isEmpty else { return }
        _ = try? await WebAPI.acceptServerInvite(code: code)
        inviteCode = ""
        await load()
    }
}

private struct ServerRow: View {
    let server: Server
    var body: some View {
        HStack(spacing: 10) {
            RemoteImage(urlString: server.iconURL)
                .frame(width: 36, height: 36).clipShape(RoundedRectangle(cornerRadius: 9))
            VStack(alignment: .leading, spacing: 1) {
                Text(server.name).foregroundStyle(Theme.snow)
                if server.isPublic { Text("Public").font(Theme.body(11)).foregroundStyle(Theme.muted) }
            }
        }
    }
}

// MARK: - Create server

struct CreateServerSheet: View {
    @Environment(\.dismiss) private var dismiss
    let onDone: () async -> Void
    @State private var name = ""; @State private var description = ""; @State private var isPublic = false
    @State private var template = "general"
    @State private var picked: PickedTitle?
    @State private var iconItem: PhotosPickerItem?
    @State private var iconURL: String?
    @State private var busy = false

    private let templates: [(String, String)] = [
        ("general", "General community"),
        ("watch_club", "Watch club"),
        ("review_crew", "Review crew"),
        ("title_fan", "Title fan server"),
    ]

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    HStack {
                        PhotosPicker(selection: $iconItem, matching: .images) {
                            ZStack {
                                RoundedRectangle(cornerRadius: 14).fill(Theme.panel2).frame(width: 56, height: 56)
                                if let iconURL { RemoteImage(urlString: iconURL).frame(width: 56, height: 56).clipShape(RoundedRectangle(cornerRadius: 14)) }
                                else { Image(systemName: "photo").foregroundStyle(Theme.muted) }
                            }
                        }
                        Text("Server icon").font(Theme.body(13)).foregroundStyle(Theme.muted)
                    }.listRowBackground(Theme.panel)
                }
                TextField("Name", text: $name).listRowBackground(Theme.panel)
                TextField("Description", text: $description, axis: .vertical).listRowBackground(Theme.panel)
                Picker("Template", selection: $template) {
                    ForEach(templates, id: \.0) { Text($0.1).tag($0.0) }
                }.listRowBackground(Theme.panel)
                Section("Featured title (required for Title fan)") {
                    TitlePicker(picked: $picked).listRowBackground(Theme.panel)
                }
                Toggle("Public — anyone can discover & join", isOn: $isPublic).listRowBackground(Theme.panel)
            }
            .scrollContentBackground(.hidden).appBackground()
            .navigationTitle("New server").navigationBarTitleDisplayMode(.inline)
            .onChange(of: iconItem) { _, item in Task { await uploadIcon(item) } }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Create") { Task { await create() } }.disabled(name.isEmpty || busy)
                }
            }
        }
    }
    private func uploadIcon(_ item: PhotosPickerItem?) async {
        guard let item, let data = try? await item.loadTransferable(type: Data.self) else { return }
        iconURL = try? await MediaService.upload(data: data, prefix: "servers")
    }
    private func create() async {
        busy = true; defer { busy = false }
        _ = try? await WebAPI.createServer(
            name: name, description: description.isEmpty ? nil : description, isPublic: isPublic,
            iconUrl: iconURL, template: template, titleId: picked?.id)
        await onDone(); dismiss()
    }
}

// MARK: - Server detail (channels)

struct ServerDetailView: View {
    @Environment(AuthStore.self) private var auth
    let server: Server
    @State private var channels: [Channel] = []
    @State private var role: ServerRole?
    @State private var showCreateChannel = false
    @State private var showMembers = false
    @State private var showInvites = false
    @State private var showRoles = false

    private var canManage: Bool { role == .owner || role == .admin }

    private func channelLabel(_ c: Channel, voice: Bool) -> some View {
        HStack(spacing: 6) {
            Image(systemName: c.isPrivate ? "lock.fill" : (voice ? "speaker.wave.2.fill" : "number"))
            Text(c.name)
            if c.titleId != nil { Text("🎬").font(Theme.body(11)) }
            if c.spoilerGated { Image(systemName: "eye.slash").font(.system(size: 10)).foregroundStyle(Theme.muted) }
        }
    }

    var body: some View {
        List {
            Section("Text channels") {
                ForEach(channels.filter { $0.kind == .text }) { c in
                    NavigationLink(value: c) { channelLabel(c, voice: false) }.listRowBackground(Theme.panel)
                }
            }
            Section("Voice channels") {
                ForEach(channels.filter { $0.kind == .voice }) { c in
                    NavigationLink(value: c) { channelLabel(c, voice: true) }.listRowBackground(Theme.panel)
                }
            }
        }
        .scrollContentBackground(.hidden).appBackground()
        .navigationTitle(server.name).navigationBarTitleDisplayMode(.inline)
        .navigationDestination(for: Channel.self) { channel in
            if channel.kind == .text {
                ChannelChatView(channel: channel, canModerate: canManage)
            } else {
                VoiceChannelView(channel: channel)
            }
        }
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Menu {
                    Button { showMembers = true } label: { Label("Members", systemImage: "person.2") }
                    if canManage {
                        Button { showCreateChannel = true } label: { Label("Create channel", systemImage: "plus") }
                        Button { showInvites = true } label: { Label("Invite people", systemImage: "link") }
                        Button { showRoles = true } label: { Label("Roles", systemImage: "person.badge.shield.checkmark") }
                    }
                    if let role, role != .owner {
                        Button(role: .destructive) { Task { await leave() } } label: { Label("Leave server", systemImage: "rectangle.portrait.and.arrow.right") }
                    }
                } label: { Image(systemName: "ellipsis.circle") }
            }
        }
        .sheet(isPresented: $showCreateChannel) { CreateChannelSheet(serverId: server.id) { await load() } }
        .sheet(isPresented: $showMembers) { MembersSheet(server: server, myRole: role) }
        .sheet(isPresented: $showInvites) { InvitesSheet(server: server) }
        .sheet(isPresented: $showRoles) { RolesSheet(server: server) }
        .task { await load() }
    }

    private func load() async {
        guard let uid = auth.userId else { return }
        async let ch = (try? await ServerService.channels(serverId: server.id)) ?? []
        async let r = try? await ServerService.myRole(serverId: server.id, userId: uid)
        channels = await ch
        role = await r ?? nil
    }
    private func leave() async {
        guard let uid = auth.userId else { return }
        try? await ServerService.leave(serverId: server.id, userId: uid)
    }
}

