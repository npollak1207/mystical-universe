"use client";

import { useEffect, useRef, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { sendChannelMessage, deleteChannelMessage } from "@/lib/actions/servers";
import { Avatar } from "@/components/avatar";
import type { ChannelMessage } from "@/lib/database.types";

type Sender = { id: string; username: string; display_name: string; avatar_url: string | null };
export type ChatMessage = ChannelMessage & { sender: Sender | null };

const fmtTime = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/**
 * Live channel chat. Subscribes to channel_messages for the channel and
 * optimistically appends sent messages (deduped by client-generated id), the
 * same realtime pattern as the DM thread.
 */
export function ChannelChat({
  channelId,
  channelName,
  initialMessages,
  meId,
  canSend,
  canModerate,
}: {
  channelId: string;
  channelName: string;
  initialMessages: ChatMessage[];
  meId: string;
  canSend: boolean;
  canModerate: boolean;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [text, setText] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    const channel = supabase.channel(`channel:${channelId}`);
    channel.on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "channel_messages", filter: `channel_id=eq.${channelId}` },
      (payload) => {
        const m = payload.new as ChannelMessage;
        setMessages((prev) =>
          prev.some((x) => x.id === m.id) ? prev : [...prev, { ...m, sender: null }],
        );
      },
    );
    channel.on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "channel_messages", filter: `channel_id=eq.${channelId}` },
      (payload) => {
        const m = payload.new as ChannelMessage;
        setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, ...m } : x)));
      },
    );
    channel.on(
      "postgres_changes",
      { event: "DELETE", schema: "public", table: "channel_messages", filter: `channel_id=eq.${channelId}` },
      (payload) => {
        const old = payload.old as { id: string };
        setMessages((prev) => prev.filter((x) => x.id !== old.id));
      },
    );
    channel.subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [channelId]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    const clientId = crypto.randomUUID();
    setMessages((prev) => [
      ...prev,
      {
        id: clientId,
        channel_id: channelId,
        sender_id: meId,
        body,
        reply_to_id: null,
        edited_at: null,
        created_at: new Date().toISOString(),
        sender: null,
      },
    ]);
    setText("");
    const fd = new FormData();
    fd.set("channelId", channelId);
    fd.set("body", body);
    fd.set("clientId", clientId);
    await sendChannelMessage(fd);
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-1 overflow-y-auto px-4 py-4">
        {messages.length === 0 && (
          <p className="mt-8 text-center text-sm text-muted">
            This is the start of #{channelName}. Say hi 👋
          </p>
        )}
        {messages.map((m, i) => {
          const prev = messages[i - 1];
          const grouped = prev && prev.sender_id === m.sender_id;
          const mine = m.sender_id === meId;
          return (
            <div key={m.id} className={`group flex gap-3 ${grouped ? "" : "mt-3"}`}>
              <div className="w-9 shrink-0">
                {!grouped && <Avatar name={m.sender?.display_name ?? "?"} src={m.sender?.avatar_url ?? null} size={36} />}
              </div>
              <div className="min-w-0 flex-1">
                {!grouped && (
                  <div className="flex items-baseline gap-2">
                    <span className="text-sm font-semibold text-snow">{m.sender?.display_name ?? "Someone"}</span>
                    <span className="text-xs text-muted">{fmtTime(m.created_at)}</span>
                  </div>
                )}
                <div className="flex items-start gap-2">
                  <p className="whitespace-pre-wrap break-words text-sm text-[#dcdce4]">
                    {m.body}
                    {m.edited_at && <span className="ml-1 text-[10px] text-muted">(edited)</span>}
                  </p>
                  {(mine || canModerate) && (
                    <form
                      action={deleteChannelMessage}
                      className="opacity-0 transition group-hover:opacity-100"
                    >
                      <input type="hidden" name="id" value={m.id} />
                      <button
                        type="submit"
                        className="text-xs text-muted hover:text-accent-bright"
                        aria-label="Delete message"
                      >
                        ✕
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {canSend ? (
        <form onSubmit={submit} className="flex items-center gap-2 border-t border-line px-4 py-3">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={`Message #${channelName}`}
            className="flex-1 rounded-xl border border-line bg-panel2 px-4 py-2.5 text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none"
          />
          <button type="submit" disabled={!text.trim()} className="btn-neon px-4 py-2.5 text-sm disabled:opacity-50">
            Send
          </button>
        </form>
      ) : (
        <div className="border-t border-line px-4 py-3 text-center text-sm text-muted">
          Join this server to chat.
        </div>
      )}
    </div>
  );
}
