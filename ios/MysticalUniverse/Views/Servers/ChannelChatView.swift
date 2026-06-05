import SwiftUI
import PhotosUI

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
        }
        .onDisappear { rt.stop(); rtReactions.stop() }
        .onChange(of: pickerItem) { _, item in Task { await sendImage(item) } }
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
}
