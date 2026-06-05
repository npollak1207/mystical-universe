import SwiftUI
import LiveKit

/// Full-screen 1:1/group call backed by a LiveKit room (`call:<conversationId>`).
/// Presented by RootView when CallManager has an active call.
struct CallView: View {
    let call: ActiveCall
    @StateObject private var room = Room()
    @State private var phase: Phase = .connecting
    @State private var micOn = true

    enum Phase: Equatable { case connecting, connected, failed(String) }

    var body: some View {
        VStack(spacing: 18) {
            Spacer()
            Text(call.caller).font(Theme.body(24, .bold)).foregroundStyle(Theme.snow)
            switch phase {
            case .connecting:
                ProgressView().tint(Theme.accent)
                Text(call.outgoing ? "Calling…" : "Connecting…").font(Theme.body(14)).foregroundStyle(Theme.muted)
            case .failed(let m):
                Text(m).font(Theme.body(14)).foregroundStyle(Theme.muted)
            case .connected:
                Text("\(room.allParticipants.count + 1) on the call").font(Theme.body(13)).foregroundStyle(Theme.muted)
            }
            Spacer()
            HStack(spacing: 28) {
                Button { Task { await toggleMic() } } label: {
                    Image(systemName: micOn ? "mic.fill" : "mic.slash.fill")
                        .font(.system(size: 22)).foregroundStyle(.white)
                        .padding(18).background(micOn ? Theme.panel2 : Theme.accent, in: Circle())
                }
                Button { Task { await hangUp() } } label: {
                    Image(systemName: "phone.down.fill")
                        .font(.system(size: 22)).foregroundStyle(.white)
                        .padding(18).background(Color.red, in: Circle())
                }
            }
            .padding(.bottom, 40)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .appBackground()
        .task { await connect() }
    }

    private func connect() async {
        do {
            let t = try await WebAPI.callToken(conversationId: call.conversationId)
            try await room.connect(url: t.url, token: t.token)
            try await room.localParticipant.setMicrophone(enabled: true)
            phase = .connected
        } catch {
            phase = .failed("Couldn’t connect to the call.")
        }
    }

    private func toggleMic() async {
        micOn.toggle()
        try? await room.localParticipant.setMicrophone(enabled: micOn)
    }

    private func hangUp() async {
        await room.disconnect()
        await MainActor.run { CallManager.shared.end() }
    }
}
