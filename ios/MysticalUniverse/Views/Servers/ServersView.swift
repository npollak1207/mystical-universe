import SwiftUI

// MARK: - Servers hub

struct ServersView: View {
    @Environment(AuthStore.self) private var auth
    @State private var mine: [MyServer] = []
    @State private var discover: [Server] = []
    @State private var inviteCode = ""
    @State private var showCreate = false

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
                if discover.isEmpty { Text("Nothing public yet.").foregroundStyle(Theme.muted).listRowBackground(Theme.panel) }
                ForEach(discover) { s in
                    HStack {
                        ServerRow(server: s)
                        Spacer()
                        Button("Join") { Task { await join(s) } }.font(Theme.body(13))
                    }.listRowBackground(Theme.panel)
                }
            }
        }
        .scrollContentBackground(.hidden).appBackground()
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
    @State private var busy = false

    var body: some View {
        NavigationStack {
            Form {
                TextField("Name", text: $name).listRowBackground(Theme.panel)
                TextField("Description", text: $description, axis: .vertical).listRowBackground(Theme.panel)
                Toggle("Public — anyone can discover & join", isOn: $isPublic).listRowBackground(Theme.panel)
            }
            .scrollContentBackground(.hidden).appBackground()
            .navigationTitle("New server").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Create") { Task { await create() } }.disabled(name.isEmpty || busy)
                }
            }
        }
    }
    private func create() async {
        busy = true; defer { busy = false }
        _ = try? await WebAPI.createServer(name: name, description: description.isEmpty ? nil : description, isPublic: isPublic)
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

    private var canManage: Bool { role == .owner || role == .admin }

    var body: some View {
        List {
            Section("Text channels") {
                ForEach(channels.filter { $0.kind == .text }) { c in
                    NavigationLink(value: c) { Label(c.name, systemImage: "number") }.listRowBackground(Theme.panel)
                }
            }
            Section("Voice channels") {
                ForEach(channels.filter { $0.kind == .voice }) { c in
                    NavigationLink(value: c) { Label(c.name, systemImage: "speaker.wave.2.fill") }.listRowBackground(Theme.panel)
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
                        Button { showInvites = true } label: { Label("Invites", systemImage: "link") }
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

struct VoiceChannelView: View {
    let channel: Channel
    var body: some View {
        VStack(spacing: 12) {
            Image(systemName: "speaker.wave.2.fill").font(.system(size: 44)).foregroundStyle(Theme.accent)
            Text(channel.name).font(Theme.body(18, .semibold)).foregroundStyle(Theme.snow)
            Text("Voice channels are coming next — real-time audio via LiveKit, with speaking indicators and screen share.")
                .multilineTextAlignment(.center).font(Theme.body(13)).foregroundStyle(Theme.muted).padding(.horizontal, 32)
            Button("Join voice (soon)") {}.disabled(true).buttonStyle(.borderedProminent).tint(Theme.accent)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity).appBackground()
        .navigationTitle(channel.name).navigationBarTitleDisplayMode(.inline)
    }
}
