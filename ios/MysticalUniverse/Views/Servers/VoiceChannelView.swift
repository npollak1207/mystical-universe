import SwiftUI
import LiveKit
import Supabase

/// LiveKit-backed voice channel. Fetches a room token from the web API, then
/// connects and publishes the mic. `Room` is an ObservableObject, so reading
/// `room.allParticipants` in the body keeps the roster live.
struct VoiceChannelView: View {
    @Environment(AuthStore.self) private var auth
    let channel: Channel
    @StateObject private var room = Room()
    @State private var phase: Phase = .idle
    @State private var micOn = true
    @State private var cameraOn = false
    @State private var voicePresence = PresenceChannel()

    enum Phase: Equatable { case idle, connecting, connected, failed(String) }

    var body: some View {
        VStack(spacing: 16) {
            switch phase {
            case .idle:
                idle
            case .connecting:
                ProgressView().tint(Theme.accent)
            case .failed(let message):
                VStack(spacing: 10) {
                    Text(message).font(Theme.body(14)).foregroundStyle(Theme.muted).multilineTextAlignment(.center)
                    Button("Try again") { Task { await join() } }.buttonStyle(.bordered)
                }.padding(.horizontal, 32)
            case .connected:
                connected
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .appBackground()
        .navigationTitle(channel.name).navigationBarTitleDisplayMode(.inline)
        .onDisappear { voicePresence.stop(); Task { await room.disconnect() } }
    }

    private var idle: some View {
        VStack(spacing: 12) {
            Image(systemName: "speaker.wave.2.fill").font(.system(size: 44)).foregroundStyle(Theme.accent)
            Text(channel.name).font(Theme.body(18, .semibold)).foregroundStyle(Theme.snow)
            Text("Real-time voice. Others in the channel will hear you.")
                .multilineTextAlignment(.center).font(Theme.body(13)).foregroundStyle(Theme.muted).padding(.horizontal, 32)
            Button("Join voice") { Task { await join() } }.buttonStyle(.borderedProminent).tint(Theme.accent)
        }
    }

    private var connected: some View {
        VStack(spacing: 0) {
            ScrollView {
                // Camera video tiles (anyone publishing a camera track).
                let cams = videoParticipants
                if !cams.isEmpty {
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 150), spacing: 8)], spacing: 8) {
                        ForEach(cams, id: \.0) { _, track in
                            SwiftUIVideoView(track)
                                .aspectRatio(16.0 / 9.0, contentMode: .fill)
                                .clipShape(RoundedRectangle(cornerRadius: 10))
                        }
                    }
                    .padding(.horizontal, 16).padding(.top, 12)
                }

                LazyVGrid(columns: [GridItem(.adaptive(minimum: 92), spacing: 12)], spacing: 12) {
                    ForEach(Array(room.allParticipants.keys), id: \.self) { id in
                        if let p = room.allParticipants[id] { tile(name: p.name ?? "Member", speaking: p.isSpeaking) }
                    }
                    let me = room.localParticipant
                    tile(name: (me.name ?? "You"), speaking: me.isSpeaking)
                }
                .padding(16)
            }
            HStack(spacing: 12) {
                Button { Task { await toggleMic() } } label: {
                    Label(micOn ? "Mute" : "Unmute", systemImage: micOn ? "mic.fill" : "mic.slash.fill")
                }.buttonStyle(.bordered).tint(micOn ? Theme.accent : Theme.muted)
                Button { Task { await toggleCamera() } } label: {
                    Label(cameraOn ? "Stop video" : "Video", systemImage: cameraOn ? "video.fill" : "video.slash.fill")
                }.buttonStyle(.bordered).tint(cameraOn ? Theme.accent : Theme.muted)
                Button { Task { await leave() } } label: { Label("Leave", systemImage: "phone.down.fill") }
                    .buttonStyle(.borderedProminent).tint(.red)
            }
            .padding(.vertical, 14)
        }
    }

    /// Local + remote participants currently publishing a camera track.
    private var videoParticipants: [(String, VideoTrack)] {
        var out: [(String, VideoTrack)] = []
        if let t = room.localParticipant.firstCameraVideoTrack { out.append(("me", t)) }
        for (id, p) in room.allParticipants {
            if let t = p.firstCameraVideoTrack { out.append((String(describing: id), t)) }
        }
        return out
    }

    private func tile(name: String, speaking: Bool) -> some View {
        VStack(spacing: 6) {
            Circle()
                .fill(speaking ? Theme.accent : Theme.panel2)
                .frame(width: 56, height: 56)
                .overlay(Text(name.prefix(1).uppercased()).font(Theme.body(20, .bold)).foregroundStyle(Theme.snow))
                .overlay(Circle().strokeBorder(Theme.accent, lineWidth: speaking ? 3 : 0))
            Text(name).font(Theme.body(11)).foregroundStyle(Theme.muted).lineLimit(1)
        }
    }

    private func join() async {
        phase = .connecting
        do {
            let t = try await WebAPI.voiceToken(channelId: channel.id)
            try await room.connect(url: t.url, token: t.token)
            try await room.localParticipant.setMicrophone(enabled: true)
            micOn = true
            phase = .connected
            if let uid = auth.userId {
                voicePresence.start(
                    topic: "presence:voice:server:\(channel.serverId.uuidString.lowercased())",
                    key: uid.uuidString.lowercased(),
                    payload: [
                        "channelId": .string(channel.id.uuidString.lowercased()),
                        "name": .string(auth.profile?.displayName ?? "Member"),
                        "avatar": auth.profile?.avatarURL.map { AnyJSON.string($0) } ?? .null,
                    ]
                ) { _ in }
            }
        } catch {
            let msg = (error as? WebAPI.APIError)?.message ?? error.localizedDescription
            phase = .failed(msg)
        }
    }

    private func toggleMic() async {
        micOn.toggle()
        try? await room.localParticipant.setMicrophone(enabled: micOn)
    }

    private func toggleCamera() async {
        do {
            try await room.localParticipant.setCamera(enabled: !cameraOn)
            cameraOn.toggle()
        } catch { /* keep state on failure */ }
    }

    private func leave() async {
        voicePresence.stop()
        await room.disconnect()
        phase = .idle
    }
}
