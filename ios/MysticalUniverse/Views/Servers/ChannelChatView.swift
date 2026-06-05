import SwiftUI
import PhotosUI
import Combine
import Supabase

private let CHANNEL_EMOJIS = ["👍", "❤️", "😂", "🔥", "🎉", "😮"]

struct ChannelChatView: View {
    @Environment(AuthStore.self) private var auth
    let channel: Channel
    let canModerate: Bool

    @State private var messages: [ChannelMessage] = []
    @State private var reactions: [ChannelReaction] = []
    @State private var text = ""
    @State private var sending = false
    @State private var replyTarget: ChannelMessage?
    @State private var editTarget: ChannelMessage?
    @State private var editText = ""
    @State private var showEdit = false
    @State private var pickerItem: PhotosPickerItem?
    @State private var rt = RealtimeListener()
    @State private var rtReactions = RealtimeListener()
    @State private var typingBroadcast = BroadcastChannel()
    @State private var typers: [String: Date] = [:]
    @State private var lastTypingSent = Date.distantPast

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
            rt.start(table: "channel_messages", filter: "channel_id=eq.\(channel.id.uuidString)") { Task { await loadMessages() } }
            rtReactions.start(table: "channel_message_reactions", filter: "channel_id=eq.\(channel.id.uuidString)") { Task { await loadReactions() } }
            typingBroadcast.start(topic: "channel:\(channel.id.uuidString.lowercased())", event: "typing") { msg in handleTyping(msg) }
        }
        .onDisappear { rt.stop(); rtReactions.stop(); typingBroadcast.stop() }
        .onChange(of: pickerItem) { _, item in Task { await sendImage(item) } }
        .onChange(of: text) { _, _ in maybeSendTyping() }
        .onReceive(Timer.publish(every: 1.5, on: .main, in: .common).autoconnect()) { _ in
            let now = Date()
            typers = typers.filter { now.timeIntervalSince($0.value) < 4 }
        }
        .alert("Edit message", isPresented: $showEdit) {
            TextField("Message", text: $editText)
            Button("Save") { Task { await saveEdit() } }
            Button("Cancel", role: .cancel) {}
        }
    }

    // MARK: Row

    private func chips(for messageId: UUID) -> [(emoji: String, count: Int, mine: Bool)] {
        var map: [String: (Int, Bool)] = [:]
        for r in reactions where r.messageId == messageId {
            let cur = map[r.emoji] ?? (0, false)
            map[r.emoji] = (cur.0 + 1, cur.1 || r.userId == auth.userId)
        }
        return map.map { (emoji: $0.key, count: $0.value.0, mine: $0.value.1) }.sorted { $0.emoji < $1.emoji }
    }

    private func row(_ m: ChannelMessage) -> some View {
        let replied = m.replyToId.flatMap { id in messages.first { $0.id == id } }
        return HStack(alignment: .top, spacing: 10) {
            RemoteImage(urlString: m.sender?.avatarURL).frame(width: 32, height: 32).clipShape(Circle())
            VStack(alignment: .leading, spacing: 2) {
                if let replied {
                    HStack(spacing: 4) {
                        Text("↳").foregroundStyle(Theme.muted)
                        Text(replied.sender?.displayName ?? "someone").font(Theme.body(11, .semibold)).foregroundStyle(Theme.muted)
                        Text(replied.body.isEmpty ? "📷 image" : replied.body).font(Theme.body(11)).foregroundStyle(Theme.muted).lineLimit(1)
                    }
                }
                HStack(spacing: 6) {
                    Text(m.sender?.displayName ?? "Someone").font(Theme.body(13, .semibold)).foregroundStyle(Theme.snow)
                    Text(m.createdAt.formatted(date: .omitted, time: .shortened)).font(Theme.body(11)).foregroundStyle(Theme.muted)
                    if m.editedAt != nil { Text("(edited)").font(Theme.body(10)).foregroundStyle(Theme.muted) }
                }
                if !m.body.isEmpty {
                    Text(m.body).font(Theme.body(15)).foregroundStyle(Theme.snow.opacity(0.9))
                }
                if let img = m.imageURL, !img.isEmpty {
                    RemoteImage(urlString: img).frame(maxWidth: 240, maxHeight: 240).clipShape(RoundedRectangle(cornerRadius: 10))
                }
                let cs = chips(for: m.id)
                if !cs.isEmpty {
                    HStack(spacing: 4) {
                        ForEach(cs, id: \.emoji) { c in
                            Button { Task { await react(m, c.emoji) } } label: {
                                Text("\(c.emoji) \(c.count)").font(Theme.body(11))
                                    .padding(.horizontal, 6).padding(.vertical, 2)
                                    .background(c.mine ? Theme.accentSoft : Theme.panel2, in: Capsule())
                                    .foregroundStyle(c.mine ? Theme.accentBright : Theme.muted)
                            }.buttonStyle(.plain)
                        }
                    }
                }
            }
            Spacer(minLength: 0)
        }
        .contextMenu {
            Menu("React") {
                ForEach(CHANNEL_EMOJIS, id: \.self) { e in Button(e) { Task { await react(m, e) } } }
            }
            Button { replyTarget = m } label: { Label("Reply", systemImage: "arrowshape.turn.up.left") }
            if m.senderId == auth.userId {
                Button { editTarget = m; editText = m.body; showEdit = true } label: { Label("Edit", systemImage: "pencil") }
            }
            if m.senderId == auth.userId || canModerate {
                Button(role: .destructive) { Task { try? await ServerService.deleteMessage(id: m.id); await loadMessages() } } label: {
                    Label("Delete", systemImage: "trash")
                }
            }
        }
    }

    // MARK: Composer

    private var composer: some View {
        VStack(spacing: 0) {
            if !typers.isEmpty {
                let names = typers.keys.sorted().joined(separator: ", ")
                Text("\(names) \(typers.count == 1 ? "is" : "are") typing…")
                    .font(Theme.body(11)).italic().foregroundStyle(Theme.muted)
                    .frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 14).padding(.top, 6)
            }
            if let replyTarget {
                HStack {
                    Text("Replying to \(replyTarget.sender?.displayName ?? "someone")").font(Theme.body(12)).foregroundStyle(Theme.muted)
                    Spacer()
                    Button { self.replyTarget = nil } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Theme.muted) }
                }.padding(.horizontal, 14).padding(.top, 8)
            }
            HStack(spacing: 8) {
                PhotosPicker(selection: $pickerItem, matching: .images) {
                    Image(systemName: "paperclip").foregroundStyle(Theme.muted).padding(10).background(Theme.panel2, in: Circle())
                }
                TextField("Message #\(channel.name)", text: $text, axis: .vertical)
                    .font(Theme.body(15)).foregroundStyle(Theme.snow)
                    .padding(10).background(Theme.panel2, in: RoundedRectangle(cornerRadius: 20))
                Button { Task { await send() } } label: {
                    Image(systemName: "paperplane.fill").foregroundStyle(.white).padding(10).background(Theme.brandGradient, in: Circle())
                }
                .disabled(sending || text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }
            .padding(12).background(.ultraThinMaterial)
        }
    }

    // MARK: Data

    private func load() async { await loadMessages(); await loadReactions() }
    private func loadMessages() async { messages = (try? await ServerService.messages(channelId: channel.id)) ?? [] }
    private func loadReactions() async { reactions = (try? await ServerService.reactions(channelId: channel.id)) ?? [] }

    private func send() async {
        guard let uid = auth.userId else { return }
        let body = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !body.isEmpty else { return }
        sending = true; defer { sending = false }
        let reply = replyTarget?.id
        text = ""; replyTarget = nil
        try? await ServerService.send(channelId: channel.id, senderId: uid, body: body, replyToId: reply)
        await loadMessages()
    }

    private func sendImage(_ item: PhotosPickerItem?) async {
        guard let item, let uid = auth.userId,
              let data = try? await item.loadTransferable(type: Data.self) else { return }
        pickerItem = nil
        guard let url = try? await MediaService.upload(data: data, prefix: "channels") else { return }
        let reply = replyTarget?.id
        replyTarget = nil
        try? await ServerService.send(channelId: channel.id, senderId: uid, body: "", imageURL: url, replyToId: reply)
        await loadMessages()
    }

    private func react(_ m: ChannelMessage, _ emoji: String) async {
        guard let uid = auth.userId else { return }
        try? await ServerService.toggleReaction(messageId: m.id, channelId: channel.id, userId: uid, emoji: emoji)
        await loadReactions()
    }

    private func saveEdit() async {
        guard let m = editTarget else { return }
        let body = editText.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !body.isEmpty else { return }
        try? await ServerService.editMessage(id: m.id, body: body)
        editTarget = nil
        await loadMessages()
    }

    // MARK: Typing (broadcast, interops with the web client)

    private func handleTyping(_ msg: JSONObject) {
        let p: JSONObject
        if case .object(let inner)? = msg["payload"] { p = inner } else { p = msg }
        guard case .string(let name)? = p["name"], case .string(let uid)? = p["userId"] else { return }
        if uid == auth.userId?.uuidString.lowercased() { return }
        typers[name] = Date()
    }

    private func maybeSendTyping() {
        guard let uid = auth.userId else { return }
        let now = Date()
        guard now.timeIntervalSince(lastTypingSent) > 1.5 else { return }
        lastTypingSent = now
        typingBroadcast.send(event: "typing", message: [
            "userId": .string(uid.uuidString.lowercased()),
            "name": .string(auth.profile?.displayName ?? "Someone"),
        ])
    }
}

// MARK: - Channel / member / invite management sheets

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

struct MembersSheet: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(AuthStore.self) private var auth
    let server: Server
    let myRole: ServerRole?
    @State private var members: [ServerMemberRow] = []
    @State private var presence = PresenceChannel()
    @State private var online: Set<String> = []
    private var canManage: Bool { myRole == .owner || myRole == .admin }

    var body: some View {
        NavigationStack {
            List {
                ForEach(members) { m in
                    HStack(spacing: 10) {
                        RemoteImage(urlString: m.profile?.avatarURL).frame(width: 30, height: 30).clipShape(Circle())
                            .overlay(alignment: .bottomTrailing) {
                                if let pid = m.profile?.id, online.contains(pid.uuidString.lowercased()) {
                                    Circle().fill(.green).frame(width: 9, height: 9)
                                        .overlay(Circle().stroke(Theme.panel, lineWidth: 2))
                                }
                            }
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
            .onAppear {
                presence.start(
                    topic: "presence:server:\(server.id.uuidString.lowercased())",
                    key: auth.userId?.uuidString.lowercased() ?? UUID().uuidString.lowercased()
                ) { online = $0 }
            }
            .onDisappear { presence.stop() }
        }
    }
    private func load() async { members = (try? await ServerService.members(serverId: server.id)) ?? [] }
}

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
