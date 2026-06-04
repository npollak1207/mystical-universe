"use client";

import { useEffect, useRef, useState } from "react";
import { format } from "date-fns";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { sendPartyMessage, loadPartyMessagesSince } from "@/lib/actions/parties";
import { Avatar } from "@/components/avatar";
import type { PartyMessage } from "@/lib/social";

type Viewer = { id: string; username: string; display_name: string; avatar_url: string | null } | null;
type Present = { id: string; display_name: string; avatar_url: string | null };

export function PartyChat({
  partyId,
  initialMessages,
  signedIn,
  viewer,
}: {
  partyId: string;
  initialMessages: PartyMessage[];
  signedIn: boolean;
  viewer: Viewer;
}) {
  const [messages, setMessages] = useState<PartyMessage[]>(initialMessages);
  const [present, setPresent] = useState<Present[]>([]);
  const [draft, setDraft] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const lastTs = useRef<string>(initialMessages.at(-1)?.created_at ?? new Date(0).toISOString());

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    const channel = supabase.channel(`party:${partyId}`, {
      config: { presence: { key: viewer?.id ?? `guest-${Math.random().toString(36).slice(2)}` } },
    });

    channel
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "watch_party_messages", filter: `party_id=eq.${partyId}` },
        () => {
          // Pull only the hydrated messages we don't have yet, then append.
          loadPartyMessagesSince(partyId, lastTs.current).then((fresh) => {
            if (fresh.length === 0) return;
            setMessages((prev) => {
              const seen = new Set(prev.map((m) => m.id));
              const added = fresh.filter((m) => !seen.has(m.id));
              if (added.length === 0) return prev;
              lastTs.current = added.at(-1)!.created_at;
              return [...prev, ...added];
            });
          });
        },
      )
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState<Present>();
        const seen = new Map<string, Present>();
        for (const entries of Object.values(state)) {
          for (const e of entries) if (e.id) seen.set(e.id, e);
        }
        setPresent([...seen.values()]);
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED" && viewer) {
          void channel.track({ id: viewer.id, display_name: viewer.display_name, avatar_url: viewer.avatar_url });
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [partyId, viewer]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  function send() {
    const body = draft.trim();
    if (!body) return;
    setDraft("");
    const fd = new FormData();
    fd.set("partyId", partyId);
    fd.set("body", body);
    void sendPartyMessage(fd); // appears via the realtime INSERT
  }

  return (
    <div className="flex h-[55vh] flex-col">
      {present.length > 0 && (
        <div className="mb-2 flex items-center gap-2 border-b border-line pb-2">
          <div className="flex -space-x-2">
            {present.slice(0, 6).map((p) => (
              <span key={p.id} className="rounded-full ring-2 ring-panel">
                <Avatar name={p.display_name} src={p.avatar_url} size={22} />
              </span>
            ))}
          </div>
          <span className="text-xs text-muted">{present.length} watching now</span>
        </div>
      )}

      <div className="flex-1 space-y-3 overflow-y-auto p-1">
        {messages.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted">No messages yet — start the watch-along chatter.</p>
        ) : (
          messages.map((m) => (
            <div key={m.id} className="flex gap-2">
              <Avatar name={m.user?.display_name ?? "?"} src={m.user?.avatar_url ?? null} size={28} />
              <div className="min-w-0">
                <p className="text-xs text-muted">
                  <span className="font-medium text-snow">{m.user?.display_name ?? "Someone"}</span>{" "}
                  @{m.user?.username} · {format(new Date(m.created_at), "h:mm a")}
                </p>
                <p className="whitespace-pre-wrap break-words text-sm text-[#e9e9ee]">{m.body}</p>
              </div>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {signedIn ? (
        <div className="mt-2 flex gap-2 border-t border-line pt-3">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            placeholder="Chat live…"
            className="flex-1 rounded-full border border-line bg-panel2 px-4 py-2 text-sm text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none"
          />
          <button type="button" onClick={send} className="btn-neon px-5 py-2 text-sm">Send</button>
        </div>
      ) : (
        <p className="border-t border-line pt-3 text-center text-sm text-muted">Sign in to join the chat.</p>
      )}
    </div>
  );
}
