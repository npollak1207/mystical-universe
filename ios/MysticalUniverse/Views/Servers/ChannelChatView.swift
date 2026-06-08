import SwiftUI
import PhotosUI
import Combine
import Supabase
import UIKit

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
    @State private var boundTitle: Title?
    @State private var watched = false
    @State private var watchCount = 0
    @State private var roles: [CustomRole] = []
    @State private var gateRoleIds: [UUID] = []
    @State private var showChannelMembers = false

    private var spoilerLocked: Bool { channel.spoilerGated && channel.titleId != nil && !watched && !canModerate }
    private var pinnedMessages: [ChannelMessage] { messages.filter { $0.pinnedAt != nil } }

    var body: some View {
        VStack(spacing: 0) {
            if let boundTitle {
                ChannelTitleBanner(title: boundTitle, watched: watched, watchCount: watchCount) {
                    Task { await toggleWatched() }
                }
            }
            if spoilerLocked {
                spoilerGate
            } else {
                if !pinnedMessages.isEmpty { pinnedBar }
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
            }
        }
        .safeAreaInset(edge: .bottom) { if !spoilerLocked { composer } }
        .appBackground()
        .navigationTitle("#\(channel.name)").navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if canModerate {
                ToolbarItem(placement: .topBarTrailing) {
                    Menu {
                        if channel.isPrivate {
                            Button { showChannelMembers = true } label: { Label("Channel access", systemImage: "lock") }
                        }
                        if !roles.isEmpty {
                            Menu("Restrict by role") {
                                ForEach(roles) { r in
                                    Button { Task { await toggleGate(r) } } label: {
                                        Label(r.name, systemImage: gateRoleIds.contains(r.id) ? "checkmark" : "circle")
                                    }
                                }
                            }
                        }
                    } label: { Image(systemName: "slider.horizontal.3") }
                    .accessibilityLabel("Channel settings")
                }
            }
        }
        .sheet(isPresented: $showChannelMembers) { ChannelMembersSheet(channel: channel) }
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
                .accessibilityLabel("\(m.sender?.displayName ?? "Someone")'s avatar")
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
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel("\(c.emoji) reaction, \(c.count)")
                            .accessibilityHint(c.mine ? "Remove your reaction" : "Add reaction")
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
            if canModerate {
                Button { Task { await pin(m) } } label: {
                    Label(m.pinnedAt == nil ? "Pin" : "Unpin", systemImage: "pin")
                }
            }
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
                        .accessibilityLabel("Cancel reply")
                }.padding(.horizontal, 14).padding(.top, 8)
            }
            HStack(spacing: 8) {
                PhotosPicker(selection: $pickerItem, matching: .images) {
                    Image(systemName: "paperclip").foregroundStyle(Theme.muted).padding(10).background(Theme.panel2, in: Circle())
                }
                .accessibilityLabel("Attach image")
                TextField("Message #\(channel.name)", text: $text, axis: .vertical)
                    .font(Theme.body(15)).foregroundStyle(Theme.snow)
                    .padding(10).background(Theme.panel2, in: RoundedRectangle(cornerRadius: 20))
                Button { Task { await send() } } label: {
                    Image(systemName: "paperplane.fill").foregroundStyle(.white).padding(10).background(Theme.brandGradient, in: Circle())
                }
                .disabled(sending || text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                .accessibilityLabel("Send message")
            }
            .padding(12).background(.ultraThinMaterial)
        }
    }

    // MARK: Data

    private func load() async {
        await loadMessages(); await loadReactions()
        if let uid = auth.userId { try? await ServerService.markChannelRead(channelId: channel.id, userId: uid) }
        if canModerate {
            roles = (try? await ServerService.roles(serverId: channel.serverId)) ?? []
            gateRoleIds = (try? await ServerService.channelGateRoleIds(channelId: channel.id)) ?? []
        }
        if let tid = channel.titleId {
            boundTitle = try? await ServerService.titleById(tid)
            watchCount = (try? await ServerService.watchCount(titleId: tid)) ?? 0
            if let uid = auth.userId { watched = (try? await ServerService.isWatched(titleId: tid, userId: uid)) ?? false }
        }
    }
    private func toggleWatched() async {
        guard let tid = channel.titleId, let uid = auth.userId else { return }
        try? await ServerService.setWatched(titleId: tid, userId: uid, watched: !watched)
        watched.toggle()
        watchCount = (try? await ServerService.watchCount(titleId: tid)) ?? watchCount
    }
    private func pin(_ m: ChannelMessage) async {
        try? await ServerService.setPinned(channelId: channel.id, messageId: m.id, pinned: m.pinnedAt == nil)
        await loadMessages()
    }
    private func toggleGate(_ r: CustomRole) async {
        let on = !gateRoleIds.contains(r.id)
        try? await ServerService.toggleGate(channelId: channel.id, roleId: r.id, on: on)
        gateRoleIds = (try? await ServerService.channelGateRoleIds(channelId: channel.id)) ?? gateRoleIds
    }

    private var pinnedBar: some View {
        DisclosureGroup {
            ForEach(pinnedMessages) { m in
                HStack(spacing: 6) {
                    Text(m.sender?.displayName ?? "Someone").font(Theme.body(11, .semibold)).foregroundStyle(Theme.snow)
                    Text(m.body.isEmpty ? "📷 image" : m.body).font(Theme.body(11)).foregroundStyle(Theme.muted).lineLimit(1)
                    Spacer()
                }
            }
        } label: {
            Text("📌 \(pinnedMessages.count) pinned").font(Theme.body(12, .semibold)).foregroundStyle(Theme.muted)
        }
        .tint(Theme.muted)
        .padding(.horizontal, 14).padding(.vertical, 6)
        .background(Theme.panel.opacity(0.6))
    }

    private var spoilerGate: some View {
        VStack(spacing: 10) {
            Spacer()
            Text("🤫").font(.system(size: 44))
            Text("Spoilers ahead").font(Theme.body(17, .semibold)).foregroundStyle(Theme.snow)
            Text("This channel discusses spoilers for \(boundTitle?.name ?? "this title"). Mark it watched (in the banner above) to unlock the conversation.")
                .font(Theme.body(13)).foregroundStyle(Theme.muted).multilineTextAlignment(.center).padding(.horizontal, 32)
            Spacer()
        }.frame(maxWidth: .infinity, maxHeight: .infinity)
    }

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
    @State private var isPrivate = false
    @State private var spoiler = false
    @State private var picked: PickedTitle?

    var body: some View {
        NavigationStack {
            Form {
                TextField("channel-name", text: $name).autocorrectionDisabled().textInputAutocapitalization(.never)
                    .listRowBackground(Theme.panel)
                Picker("Type", selection: $kind) {
                    Text("Text").tag(ChannelKind.text); Text("Voice").tag(ChannelKind.voice)
                }.listRowBackground(Theme.panel)
                Section("Link a title (optional)") {
                    TitlePicker(picked: $picked).listRowBackground(Theme.panel)
                    if picked != nil {
                        Toggle("Spoiler-gated — hidden until watched", isOn: $spoiler).listRowBackground(Theme.panel)
                    }
                }
                Toggle("Private channel", isOn: $isPrivate).listRowBackground(Theme.panel)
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
        try? await ServerService.createChannel(serverId: serverId, name: name, kind: kind,
                                               isPrivate: isPrivate, titleId: picked?.id, spoilerGated: spoiler)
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
    @State private var roles: [CustomRole] = []
    @State private var roleLinks: [MemberRoleLink] = []
    private var canManage: Bool { myRole == .owner || myRole == .admin }

    private func rolesFor(_ userId: UUID) -> [CustomRole] {
        let ids = Set(roleLinks.filter { $0.userId == userId }.map { $0.roleId })
        return roles.filter { ids.contains($0.id) }
    }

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
                            if let pid = m.profile?.id {
                                let badges = rolesFor(pid)
                                if !badges.isEmpty {
                                    HStack(spacing: 4) {
                                        ForEach(badges) { r in
                                            Text(r.name).font(Theme.body(9))
                                                .padding(.horizontal, 5).padding(.vertical, 1)
                                                .background(Color(hexString: r.color).opacity(0.18), in: Capsule())
                                                .foregroundStyle(Color(hexString: r.color))
                                        }
                                    }
                                }
                            }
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
                                if !roles.isEmpty {
                                    Menu("Roles") {
                                        ForEach(roles) { r in
                                            let has = rolesFor(pid).contains(r)
                                            Button { Task { await toggleRole(r, pid, has) } } label: {
                                                Label(r.name, systemImage: has ? "checkmark" : "circle")
                                            }
                                        }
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
    private func load() async {
        members = (try? await ServerService.members(serverId: server.id)) ?? []
        roles = (try? await ServerService.roles(serverId: server.id)) ?? []
        roleLinks = (try? await ServerService.memberRoleLinks(serverId: server.id)) ?? []
    }
    private func toggleRole(_ r: CustomRole, _ userId: UUID, _ has: Bool) async {
        if has { try? await ServerService.unassignRole(roleId: r.id, userId: userId) }
        else { try? await ServerService.assignRole(serverId: server.id, roleId: r.id, userId: userId) }
        await load()
    }
}

struct InvitesSheet: View {
    @Environment(AuthStore.self) private var auth
    @Environment(\.dismiss) private var dismiss
    let server: Server
    @State private var invites: [ServerInvite] = []
    @State private var primaryCode = ""
    @State private var username = ""
    @State private var note: String?

    private var base: String {
        let s = Config.apiBaseURL.absoluteString
        return s.hasSuffix("/") ? String(s.dropLast()) : s
    }
    private func link(_ code: String) -> String { "\(base)/invite/\(code)" }
    private var custom: [ServerInvite] { invites.filter { !$0.isPrimary } }

    var body: some View {
        NavigationStack {
            List {
                if !primaryCode.isEmpty {
                    Section("Permanent link") {
                        HStack {
                            Text(link(primaryCode)).font(Theme.body(12)).foregroundStyle(Theme.accentBright).lineLimit(1)
                            Spacer()
                            Button("Copy") { UIPasteboard.general.string = link(primaryCode); note = "Copied!" }
                                .font(Theme.body(12))
                        }.listRowBackground(Theme.panel)
                    }
                }
                Section("Invite by username") {
                    HStack {
                        TextField("@username", text: $username).autocorrectionDisabled().textInputAutocapitalization(.never)
                        Button("Send") { Task { await inviteUser() } }.disabled(username.isEmpty)
                    }.listRowBackground(Theme.panel)
                    if let note { Text(note).font(Theme.body(11)).foregroundStyle(Theme.muted).listRowBackground(Theme.panel) }
                }
                Section("Custom invites") {
                    HStack(spacing: 8) {
                        Button("7 days") { Task { await create(expiresDays: 7, maxUses: nil) } }
                        Button("Single use") { Task { await create(expiresDays: nil, maxUses: 1) } }
                        Button("No limit") { Task { await create(expiresDays: nil, maxUses: nil) } }
                    }.font(Theme.body(12)).listRowBackground(Theme.panel)
                    if custom.isEmpty { Text("None yet.").foregroundStyle(Theme.muted).listRowBackground(Theme.panel) }
                    ForEach(custom) { inv in
                        HStack {
                            Text(inv.code).font(Theme.body(13)).foregroundStyle(Theme.accentBright)
                            Text("\(inv.uses)\(inv.maxUses.map { "/\($0)" } ?? "") used").font(Theme.body(11)).foregroundStyle(Theme.muted)
                            Spacer()
                            Button { UIPasteboard.general.string = link(inv.code); note = "Copied!" } label: { Image(systemName: "doc.on.doc").foregroundStyle(Theme.muted) }
                            Button { Task { try? await ServerService.deleteInvite(code: inv.code); await load() } } label: { Image(systemName: "trash").foregroundStyle(Theme.muted) }
                        }.listRowBackground(Theme.panel)
                    }
                }
            }
            .scrollContentBackground(.hidden).appBackground()
            .navigationTitle("Invite people").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
            .task { await load() }
        }
    }
    private func load() async {
        invites = (try? await ServerService.invites(serverId: server.id)) ?? []
        if let uid = auth.userId { primaryCode = (try? await ServerService.ensurePrimaryInvite(serverId: server.id, userId: uid)) ?? "" }
        if !primaryCode.isEmpty, !invites.contains(where: { $0.isPrimary }) {
            invites = (try? await ServerService.invites(serverId: server.id)) ?? invites
        }
    }
    private func create(expiresDays: Int?, maxUses: Int?) async {
        guard let uid = auth.userId else { return }
        try? await ServerService.createInvite(serverId: server.id, createdBy: uid, expiresDays: expiresDays, maxUses: maxUses)
        await load()
    }
    private func inviteUser() async {
        guard let uid = auth.userId else { return }
        let ok = (try? await ServerService.inviteByUsername(serverId: server.id, fromUserId: uid, username: username, serverName: server.name)) ?? false
        note = ok ? "Invite sent — it's in their messages." : "Couldn't find that user."
        username = ""
    }
}
