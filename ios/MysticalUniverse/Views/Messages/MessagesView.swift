import SwiftUI

/// DM inbox — conversations sorted by recency, with unread dots.
struct MessagesView: View {
    @Environment(AuthStore.self) private var auth
    @State private var convos: [MessagingService.ConversationSummary] = []
    @State private var state: Loadable<Void> = .idle

    var body: some View {
        ScrollView {
            switch state {
            case .idle, .loading: ProgressView().tint(Theme.accent).padding(.top, 60)
            case .failed(let m): ErrorState(message: m) { Task { await load() } }
            case .loaded where convos.isEmpty:
                ContentUnavailableView("No messages", systemImage: "envelope",
                    description: Text("Start a conversation from someone's profile."))
                    .padding(.top, 60)
            case .loaded:
                LazyVStack(spacing: 0) {
                    ForEach(convos) { convo in
                        NavigationLink(value: convo) { row(convo) }.buttonStyle(.plain)
                        Divider().overlay(Theme.line)
                    }
                }
            }
        }
        .appBackground()
        .navigationTitle("Messages")
        .navigationBarTitleDisplayMode(.inline)
        .navigationDestination(for: MessagingService.ConversationSummary.self) { ConversationView(summary: $0) }
        .appDestinations()
        .task { await load() }
        .refreshable { await load() }
    }

    private func row(_ convo: MessagingService.ConversationSummary) -> some View {
        HStack(spacing: 12) {
            Avatar(urlString: convo.others.first?.avatarURL, name: convo.title, size: 46)
            VStack(alignment: .leading, spacing: 3) {
                Text(convo.title).font(Theme.body(15, .semibold)).foregroundStyle(Theme.snow)
                Text(convo.lastMessage?.body ?? "No messages yet")
                    .font(Theme.body(13)).foregroundStyle(Theme.muted).lineLimit(1)
            }
            Spacer()
            if convo.unread { Circle().fill(Theme.accent).frame(width: 9, height: 9) }
        }
        .padding(.horizontal, 16).padding(.vertical, 12)
    }

    private func load() async {
        guard let uid = auth.userId else { state = .loaded(()); return }
        if case .loaded = state {} else { state = .loading }
        convos = (try? await MessagingService.inbox(userId: uid)) ?? []
        state = .loaded(())
    }
}

/// A 1:1 / group thread with a live-ish message list and a composer.
struct ConversationView: View {
    @Environment(AuthStore.self) private var auth
    let summary: MessagingService.ConversationSummary
    @State private var messages: [Message] = []
    @State private var text = ""
    @State private var sending = false
    @State private var rt = RealtimeListener()

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(spacing: 8) {
                    ForEach(messages) { msg in
                        bubble(msg).id(msg.id)
                    }
                }
                .padding(16)
            }
            .onChange(of: messages.count) { _, _ in
                if let last = messages.last { withAnimation { proxy.scrollTo(last.id, anchor: .bottom) } }
            }
        }
        .safeAreaInset(edge: .bottom) { composer }
        .appBackground()
        .navigationTitle(summary.title)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button {
                    Task { @MainActor in
                        CallManager.shared.startOutgoing(conversationId: summary.conversation.id, peerName: summary.title)
                    }
                } label: { Image(systemName: "phone.fill") }
            }
        }
        .task { await load() }
        .onAppear {
            rt.start(table: "messages", filter: "conversation_id=eq.\(summary.conversation.id.uuidString)") {
                Task { await load() }
            }
        }
        .onDisappear { rt.stop() }
    }

    private func bubble(_ msg: Message) -> some View {
        let mine = msg.senderId == auth.userId
        return HStack {
            if mine { Spacer(minLength: 40) }
            Text(msg.body)
                .font(Theme.body(15)).foregroundStyle(mine ? .white : Theme.snow)
                .padding(.horizontal, 12).padding(.vertical, 9)
                .background(mine ? AnyShapeStyle(Theme.brandGradient) : AnyShapeStyle(Theme.panel2),
                            in: RoundedRectangle(cornerRadius: 16))
            if !mine { Spacer(minLength: 40) }
        }
        .frame(maxWidth: .infinity, alignment: mine ? .trailing : .leading)
    }

    private var composer: some View {
        HStack(spacing: 8) {
            TextField("Message…", text: $text, axis: .vertical)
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
        messages = (try? await MessagingService.messages(conversationId: summary.conversation.id)) ?? []
        if let uid = auth.userId { try? await MessagingService.markRead(conversationId: summary.conversation.id, userId: uid) }
    }

    private func send() async {
        guard let uid = auth.userId else { return }
        let body = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !body.isEmpty else { return }
        sending = true
        defer { sending = false }
        try? await MessagingService.send(conversationId: summary.conversation.id, senderId: uid, body: body)
        text = ""
        await load()
    }
}
