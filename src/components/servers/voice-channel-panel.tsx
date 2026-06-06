"use client";

import { useCallback, useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import {
  LiveKitRoom,
  RoomAudioRenderer,
  useParticipants,
  useLocalParticipant,
  useTracks,
  VideoTrack,
} from "@livekit/components-react";
import { Track } from "livekit-client";
import "@livekit/components-styles";

type Conn = { token: string; url: string };

/** Join/leave a LiveKit voice room scoped to one channel. */
export function VoiceChannelPanel({
  channelId,
  channelName,
  serverId,
  me,
}: {
  channelId: string;
  channelName: string;
  serverId: string;
  me: { id: string; name: string; avatar: string | null };
}) {
  const [conn, setConn] = useState<Conn | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  // While connected, broadcast voice presence for the server sidebar.
  useEffect(() => {
    if (!conn) return;
    const supabase = createSupabaseBrowserClient();
    const ch = supabase.channel(`presence:voice:server:${serverId}`, {
      config: { presence: { key: me.id } },
    });
    ch.subscribe((status) => {
      if (status === "SUBSCRIBED") void ch.track({ channelId, name: me.name, avatar: me.avatar });
    });
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [conn, serverId, channelId, me]);

  const join = useCallback(async () => {
    setJoining(true);
    setError(null);
    try {
      const res = await fetch(`/api/livekit/token?channel=${channelId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Couldn’t join voice.");
      setConn(data as Conn);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t join voice.");
    } finally {
      setJoining(false);
    }
  }, [channelId]);

  // Discord-style: connect the moment the channel opens, and re-connect when
  // switching between voice channels (channelId changes without a remount).
  useEffect(() => {
    setConn(null);
    void join();
  }, [join]);

  if (!conn) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
        <p className="text-5xl">🔊</p>
        <p className="font-display text-lg font-semibold text-snow">{channelName}</p>
        <p className="max-w-sm text-sm text-muted">
          {error ? "Couldn’t connect to voice." : "Connecting to voice…"}
        </p>
        {error ? (
          <>
            <button onClick={join} disabled={joining} className="btn-neon px-5 py-2.5 text-sm disabled:opacity-50">
              {joining ? "Connecting…" : "Try again"}
            </button>
            <p className="text-sm text-accent-bright">{error}</p>
          </>
        ) : (
          <p className="text-sm text-muted">{joining ? "Connecting…" : "Starting…"}</p>
        )}
      </div>
    );
  }

  return (
    <LiveKitRoom
      token={conn.token}
      serverUrl={conn.url}
      connect
      audio
      video={false}
      onDisconnected={() => setConn(null)}
      className="flex flex-1 flex-col"
    >
      <RoomAudioRenderer />
      <VoiceStage onLeave={() => setConn(null)} />
    </LiveKitRoom>
  );
}

function VoiceStage({ onLeave }: { onLeave: () => void }) {
  const participants = useParticipants();
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled, isScreenShareEnabled } =
    useLocalParticipant();
  const videoTracks = useTracks([Track.Source.Camera, Track.Source.ScreenShare], {
    onlySubscribed: false,
  }).filter((t) => t.publication?.track);

  const ctrl = "rounded-full px-5 py-2.5 text-sm font-medium";

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex-1 overflow-y-auto p-6">
        {videoTracks.length > 0 && (
          <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {videoTracks.map((t) => (
              <div key={t.publication!.trackSid} className="overflow-hidden rounded-xl border border-line bg-black">
                <VideoTrack trackRef={t} className="aspect-video w-full object-cover" />
              </div>
            ))}
          </div>
        )}

        <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-muted">
          In voice — {participants.length}
        </p>
        <div className="flex flex-wrap gap-4">
          {participants.map((p) => (
            <div
              key={p.sid}
              className={`flex w-28 flex-col items-center gap-2 rounded-2xl border p-4 transition ${
                p.isSpeaking ? "border-accent bg-accent/10" : "border-line bg-panel2"
              }`}
            >
              <div
                className={`grid h-14 w-14 place-items-center rounded-full text-lg font-bold text-snow ${
                  p.isSpeaking ? "bg-accent text-ink" : "bg-panel"
                }`}
              >
                {(p.name || p.identity).slice(0, 1).toUpperCase()}
              </div>
              <span className="truncate text-xs text-[#cdcdd4]">{p.name || "Member"}</span>
              {!p.isMicrophoneEnabled && <span className="text-[10px] text-muted">muted</span>}
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 border-t border-line py-4">
        <button
          onClick={() => localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled)}
          className={`${ctrl} ${isMicrophoneEnabled ? "bg-panel2 text-snow hover:bg-panel" : "bg-accent text-ink"}`}
        >
          {isMicrophoneEnabled ? "Mute" : "Unmute"}
        </button>
        <button
          onClick={() => localParticipant.setCameraEnabled(!isCameraEnabled)}
          className={`${ctrl} ${isCameraEnabled ? "bg-accent text-ink" : "bg-panel2 text-snow hover:bg-panel"}`}
        >
          {isCameraEnabled ? "Stop video" : "Start video"}
        </button>
        <button
          onClick={() => localParticipant.setScreenShareEnabled(!isScreenShareEnabled)}
          className={`${ctrl} ${isScreenShareEnabled ? "bg-accent text-ink" : "bg-panel2 text-snow hover:bg-panel"}`}
        >
          {isScreenShareEnabled ? "Stop share" : "Share screen"}
        </button>
        <button onClick={onLeave} className={`${ctrl} bg-rose-500/90 text-white hover:bg-rose-500`}>
          Leave
        </button>
      </div>
    </div>
  );
}
