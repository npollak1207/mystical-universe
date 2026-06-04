import SwiftUI

/// A watch-party room: details, RSVP, attendees, and live-ish chat.
struct PartyDetailView: View {
    @Environment(AuthStore.self) private var auth
    let party: WatchParty
    @State private var messages: [WatchPartyMessage] = []
    @State private var attendees: [Profile] = []
    @State private var attending = false
    @State private var text = ""
    @State private var sending = false
    @State private var rt = RealtimeListener()

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    header
                    rsvpRow
                    if !attendees.isEmpty { attendeeStrip }
                    Divider().overlay(Theme.line)
                    SectionHeader(title: "Chat")
                    ForEach(messages) { msg in chatRow(msg).id(msg.id) }
                }
                .padding(16)
            }
            .onChange(of: messages.count) { _, _ in
                if let last = messages.last { withAnimation { proxy.scrollTo(last.id, anchor: .bottom) } }
            }
        }
        .safeAreaInset(edge: .bottom) { composer }
        .appBackground()
        .navigationTitle(party.name)
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
        .onAppear {
            rt.start(table: "watch_party_messages", filter: "party_id=eq.\(party.id.uuidString)") {
                Task { messages = (try? await PartyService.messages(partyId: party.id)) ?? messages }
            }
        }
        .onDisappear { rt.stop() }
    }

    private var header: some View {
        HStack(spacing: 12) {
            RemoteImage(urlString: party.title?.posterURL)
                .frame(width: 70, height: 105).clipShape(RoundedRectangle(cornerRadius: 8))
            VStack(alignment: .leading, spacing: 5) {
                if let t = party.title { Text(t.name).font(Theme.body(14, .semibold)).foregroundStyle(Theme.snow) }
                Label(party.scheduledAt.formatted(date: .complete, time: .shortened), systemImage: "calendar")
                    .font(Theme.body(12)).foregroundStyle(Theme.accentBright)
                if let d = party.description { Text(d).font(Theme.body(13)).foregroundStyle(Theme.muted) }
            }
            Spacer()
        }
    }

    private var rsvpRow: some View {
        Button { Task { await toggleRSVP() } } label: {
            Label(attending ? "Going" : "RSVP", systemImage: attending ? "checkmark.circle.fill" : "plus.circle")
                .font(Theme.body(15, .bold)).frame(maxWidth: .infinity).padding(.vertical, 12)
                .background(attending ? AnyShapeStyle(Theme.accentSoft) : AnyShapeStyle(Theme.brandGradient),
                            in: RoundedRectangle(cornerRadius: 12))
                .foregroundStyle(attending ? Theme.accentBright : .white)
        }
        .buttonStyle(.plain)
    }

    private var attendeeStrip: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("\(attendees.count) going").font(Theme.body(12)).foregroundStyle(Theme.muted)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: -8) {
                    ForEach(attendees.prefix(12)) { p in
                        Avatar(urlString: p.avatarURL, name: p.displayName, size: 34)
                    }
                }
            }
        }
    }

    private func chatRow(_ msg: WatchPartyMessage) -> some View {
        HStack(alignment: .top, spacing: 8) {
            Avatar(urlString: msg.user?.avatarURL, name: msg.user?.displayName ?? "?", size: 28)
            VStack(alignment: .leading, spacing: 2) {
                Text(msg.user?.displayName ?? "User").font(Theme.body(12, .semibold)).foregroundStyle(Theme.snow)
                Text(msg.body).font(Theme.body(14)).foregroundStyle(Theme.snow)
            }
            Spacer()
        }
    }

    private var composer: some View {
        HStack(spacing: 8) {
            TextField("Say something…", text: $text, axis: .vertical)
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
        messages = (try? await PartyService.messages(partyId: party.id)) ?? []
        attendees = (try? await PartyService.attendees(partyId: party.id)) ?? []
        if let uid = auth.userId { attending = (try? await PartyService.isAttending(partyId: party.id, userId: uid)) ?? false }
    }

    private func toggleRSVP() async {
        guard let uid = auth.userId else { return }
        attending.toggle()
        _ = try? await PartyService.toggleRSVP(partyId: party.id, userId: uid)
        attendees = (try? await PartyService.attendees(partyId: party.id)) ?? attendees
    }

    private func send() async {
        guard let uid = auth.userId else { return }
        let body = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !body.isEmpty else { return }
        sending = true; defer { sending = false }
        try? await PartyService.sendMessage(partyId: party.id, userId: uid, body: body)
        text = ""
        await load()
    }
}
