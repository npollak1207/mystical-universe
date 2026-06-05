"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { Avatar } from "@/components/avatar";
import type { Channel } from "@/lib/database.types";

type Present = { channelId: string; name: string; avatar: string | null };

/**
 * Voice channel list with live occupancy. Subscribes to the per-server voice
 * presence channel that VoiceChannelPanel tracks into, and shows who's sitting
 * in each voice channel — the signature Discord look.
 */
export function VoicePresenceChannels({
  serverId,
  slug,
  channels,
  activeChannelId,
}: {
  serverId: string;
  slug: string;
  channels: Channel[];
  activeChannelId?: string;
}) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [byChannel, setByChannel] = useState<Record<string, Present[]>>({});

  useEffect(() => {
    const channel = supabase.channel(`presence:voice:server:${serverId}`);
    channel
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState<Present>();
        const map: Record<string, Present[]> = {};
        for (const key of Object.keys(state)) {
          const entry = state[key][0];
          if (entry?.channelId) (map[entry.channelId] ??= []).push(entry);
        }
        setByChannel(map);
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [serverId, supabase]);

  if (channels.length === 0) return null;

  return (
    <div>
      <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Voice channels</p>
      <ul className="mt-1 space-y-0.5">
        {channels.map((c) => {
          const present = byChannel[c.id] ?? [];
          const active = c.id === activeChannelId;
          return (
            <li key={c.id}>
              <Link
                href={`/servers/${slug}/${c.id}`}
                className={`flex items-center gap-2 truncate rounded-md px-2 py-1 text-sm ${active ? "bg-panel2 text-snow" : "text-[#cdcdd4] hover:bg-panel2/60 hover:text-snow"}`}
              >
                <span className="text-muted">🔊</span>
                <span className="truncate">{c.name}</span>
                {present.length > 0 && <span className="ml-auto text-[11px] text-muted">{present.length}</span>}
              </Link>
              {present.length > 0 && (
                <ul className="ml-7 mt-0.5 space-y-0.5">
                  {present.map((p, i) => (
                    <li key={i} className="flex items-center gap-1.5 text-xs text-[#cdcdd4]">
                      <Avatar name={p.name} src={p.avatar} size={18} />
                      <span className="truncate">{p.name}</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
