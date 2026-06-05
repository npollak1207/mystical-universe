import SwiftUI

// MARK: - Channel chat (live)

struct ChannelChatView: View {
    @Environment(AuthStore.self) private var auth
    let channel: Channel
    let canModerate: Bool
    @State private var messages: [ChannelMessage] = []
    @State private var text = ""
    @State private var sending = false
    @State private var rt = RealtimeListener()

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 12) {
                    ForEach(messages) { m in row(m).id(m.id) }
                }
                .padding(16)
            }
            .onChange(of: messages.count) { _, _ in
                if let last = messages.last { withAnimation { proxy.scrollTo(last.id, anchor: .bottom) } }
            }
        }
        .safeAreaInset(edge: .bottom) { composer }
        .appBackground()
        .navigationTitle("#\(channel.name)").navigationBarTitleDisplayMode(.inline)
        .task { await load() }
        .onAppear {
            rt.start(table: "channel_messages", filter: "channel_id=eq.\(channel.id.uuidString)") {
                Task { await load() }
            }
        }
        .onDisappear { rt.stop() }
    }

    private func row(_ m: ChannelMessage) -> some View {
        HStack(alignment: .top, spacing: 10) {
            RemoteImage(urlString: m.sender?.avatarURL).frame(width: 32, height: 32).clipShape(Circle())
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 6) {
                    Text(m.sender?.displayName ?? "Someone").font(Theme.body(13, .semibold)).foregroundStyle(Theme.snow)
                    Text(m.createdAt.formatted(date: .omitted, time: .shortened)).font(Theme.body(11)).foregroundStyle(Theme.muted)
                }
                Text(m.body).font(Theme.body(15)).foregroundStyle(Theme.snow.opacity(0.9))
            }
            Spacer(minLength: 0)
        }
        .contextMenu {
            if m.senderId == auth.userId || canModerate {
                Button(role: .destructive) {
                    Task { try? await ServerService.deleteMessage(id: m.id); await load() }
                } label: { Label("Delete", systemImage: "trash") }
            }
        }
    }

    private var composer: some View {
        HStack(spacing: 8) {
            TextField("Message #\(channel.name)", text: $text, axis: .vertical)
                .font(Theme.body(15)).foregroundStyle(Theme.snow)
                .padding(10).background(Theme.panel2, in: RoundedRectangle(cornerRadius: 20))
            Button { Task { await send() } } label: {
                Image(systemName: "paperplane.fill").foregroundStyle(.white)
                    .padding(10).background(Theme.brandGradient, in: Circle())
            }
            .disabled(sending || text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
        }
        .padding(12).background(.ultraThinMaterial)
    }

    private func load() async {
        messages = (try? await ServerService.messages(channelId: channel.id)) ?? []
    }
    private func send() async {
        guard let uid = auth.userId else { return }
        let body = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !body.isEmpty else { return }
        sending = true; defer { sending = false }
        try? await ServerService.send(channelId: channel.id, senderId: uid, body: body)
        text = ""; await load()
    }
}

// MARK: - Create channel

struct CreateChannelSheet: View {
    @Environment(\.dismiss) private var dismiss
    let serverId: UUID
    let onDone: () async -> Void
    @State private var name = ""
    @State private var kind: ChannelKind = .text

    var body: some View {
        NavigationStack {
            Form {
                TextField("channel-name", text: $name).autocorrectionDisabled().textInputAutocapitalization(.never)
                    .listRowBackground(Theme.panel)
                Picker("Type", selection: $kind) {
                    Text("Text").tag(ChannelKind.text); Text("Voice").tag(ChannelKind.voice)
                }.listRowBackground(Theme.panel)
            }
            .scrollContentBackground(.hidden).appBackground()
            .navigationTitle("New channel").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Create") { Task { await create() } }.disabled(name.isEmpty)
                }
            }
        }
    }
    private func create() async {
        try? await ServerService.createChannel(serverId: serverId, name: name, kind: kind)
        await onDone(); dismiss()
    }
}

// MARK: - Members

struct MembersSheet: View {
    @Environment(\.dismiss) private var dismiss
    let server: Server
    let myRole: ServerRole?
    @State private var members: [ServerMemberRow] = []
    private var canManage: Bool { myRole == .owner || myRole == .admin }

    var body: some View {
        NavigationStack {
            List {
                ForEach(members) { m in
                    HStack(spacing: 10) {
                        RemoteImage(urlString: m.profile?.avatarURL).frame(width: 30, height: 30).clipShape(Circle())
                        VStack(alignment: .leading, spacing: 1) {
                            Text(m.profile?.displayName ?? "Unknown").foregroundStyle(Theme.snow)
                            Text(m.role.rawValue).font(Theme.body(11)).foregroundStyle(Theme.muted)
                        }
                        Spacer()
                        if canManage, m.role != .owner, let pid = m.profile?.id {
                            Menu {
                                Button(m.role == .admin ? "Demote to member" : "Make admin") {
                                    Task {
                                        try? await ServerService.setRole(serverId: server.id, userId: pid,
                                                                         role: m.role == .admin ? .member : .admin)
                                        await load()
                                    }
                                }
                                Button("Kick", role: .destructive) {
                                    Task { try? await ServerService.kick(serverId: server.id, userId: pid); await load() }
                                }
                            } label: { Image(systemName: "ellipsis") }
                        }
                    }.listRowBackground(Theme.panel)
                }
            }
            .scrollContentBackground(.hidden).appBackground()
            .navigationTitle("Members").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
            .task { await load() }
        }
    }
    private func load() async { members = (try? await ServerService.members(serverId: server.id)) ?? [] }
}

// MARK: - Invites

struct InvitesSheet: View {
    @Environment(AuthStore.self) private var auth
    @Environment(\.dismiss) private var dismiss
    let server: Server
    @State private var invites: [ServerInvite] = []

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Button("Create invite") { Task { await create() } }.listRowBackground(Theme.panel)
                }
                Section("Active invites") {
                    if invites.isEmpty { Text("None yet.").foregroundStyle(Theme.muted).listRowBackground(Theme.panel) }
                    ForEach(invites) { inv in
                        HStack {
                            Text(inv.code).font(Theme.body(14)).foregroundStyle(Theme.accentBright)
                            Spacer()
                            Button {
                                Task { try? await ServerService.deleteInvite(code: inv.code); await load() }
                            } label: { Image(systemName: "trash").foregroundStyle(Theme.muted) }
                        }.listRowBackground(Theme.panel)
                    }
                }
            }
            .scrollContentBackground(.hidden).appBackground()
            .navigationTitle("Invites").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
            .task { await load() }
        }
    }
    private func load() async { invites = (try? await ServerService.invites(serverId: server.id)) ?? [] }
    private func create() async {
        guard let uid = auth.userId else { return }
        try? await ServerService.createInvite(serverId: server.id, createdBy: uid, expiresDays: nil, maxUses: nil)
        await load()
    }
}
