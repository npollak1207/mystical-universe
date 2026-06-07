"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { uploadImageToMedia } from "@/lib/upload";
import {
  sendChannelMessage,
  deleteChannelMessage,
  editChannelMessage,
  toggleReaction,
  togglePinMessage,
  markChannelRead,
} from "@/lib/actions/servers";
import { Avatar } from "@/components/avatar";
import type { ChannelMessage } from "@/lib/database.types";

type Sender = { id: string; username: string; display_name: string; avatar_url: string | null };
export type ChatMessage = ChannelMessage & { sender: Sender | null };
type RawReaction = { message_id: string; emoji: string; user_id: string };

const EMOJIS = ["👍", "❤️", "😂", "🔥", "🎉", "😮"];

function MessageBody({ text }: { text: string }) {
  const parts = text.split(/(@[a-zA-Z0-9_]{2,30})/g);
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith("@") ? (
          <span key={i} className="rounded bg-accent/15 px-1 font-medium text-accent-bright">{p}</span>
        ) : (
          p
        ),
      )}
    </>
  );
}
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const rkey = (r: RawReaction) => `${r.message_id}|${r.user_id}|${r.emoji}`;

export function ChannelChat({
  channelId,
  channelName,
  initialMessages,
  initialReactions,
  me,
  canSend,
  canModerate,
}: {
  channelId: string;
  channelName: string;
  initialMessages: ChatMessage[];
  initialReactions: RawReaction[];
  me: Sender;
  canSend: boolean;
  canModerate: boolean;
}) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [reactions, setReactions] = useState<RawReaction[]>(initialReactions);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [uploading, setUploading] = useState(false);
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [typing, setTyping] = useState<Record<string, { name: string; at: number }>>({});
  const fileRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const lastTypingSent = useRef(0);

  // Cache of sender profiles so realtime inserts (which carry no joined sender)
  // can still render an avatar + name.
  const [senders, setSenders] = useState<Map<string, Sender>>(() => {
    const m = new Map<string, Sender>();
    m.set(me.id, me);
    for (const msg of initialMessages) if (msg.sender) m.set(msg.sender_id, msg.sender);
    return m;
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Clear this channel's unread badge on open.
  useEffect(() => {
    void markChannelRead(channelId);
  }, [channelId]);

  async function resolveSender(id: string) {
    const { data } = await supabase
      .from("profiles")
      .select("id, username, display_name, avatar_url")
      .eq("id", id)
      .maybeSingle();
    if (data) {
      setSenders((prev) => new Map(prev).set(id, data as Sender));
      setMessages((prev) => prev.map((m) => (m.sender_id === id ? { ...m, sender: data as Sender } : m)));
    }
  }

  useEffect(() => {
    const channel = supabase.channel(`channel:${channelId}`);
    channel
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "channel_messages", filter: `channel_id=eq.${channelId}` }, (payload) => {
        const m = payload.new as ChannelMessage;
        setMessages((prev) =>
          prev.some((x) => x.id === m.id) ? prev : [...prev, { ...m, sender: senders.get(m.sender_id) ?? null }],
        );
        if (!senders.has(m.sender_id)) void resolveSender(m.sender_id);
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "channel_messages", filter: `channel_id=eq.${channelId}` }, (payload) => {
        const m = payload.new as ChannelMessage;
        setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, ...m } : x)));
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "channel_messages", filter: `channel_id=eq.${channelId}` }, (payload) => {
        const old = payload.old as { id: string };
        setMessages((prev) => prev.filter((x) => x.id !== old.id));
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "channel_message_reactions", filter: `channel_id=eq.${channelId}` }, (payload) => {
        const r = payload.new as RawReaction;
        setReactions((prev) => (prev.some((x) => rkey(x) === rkey(r)) ? prev : [...prev, r]));
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "channel_message_reactions", filter: `channel_id=eq.${channelId}` }, (payload) => {
        const r = payload.old as RawReaction;
        setReactions((prev) => prev.filter((x) => rkey(x) !== rkey(r)));
      })
      .on("broadcast", { event: "typing" }, ({ payload }) => {
        const p = payload as { userId: string; name: string };
        if (p.userId === me.id) return;
        setTyping((prev) => ({ ...prev, [p.userId]: { name: p.name, at: Date.now() } }));
      })
      .subscribe();
    channelRef.current = channel;
    return () => {
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelId]);

  // Expire typing indicators after ~4s of silence.
  useEffect(() => {
    const t = setInterval(() => {
      setTyping((prev) => {
        const now = Date.now();
        const next = Object.fromEntries(Object.entries(prev).filter(([, v]) => now - v.at < 4000));
        return Object.keys(next).length === Object.keys(prev).length ? prev : next;
      });
    }, 1500);
    return () => clearInterval(t);
  }, []);

  function onType(value: string) {
    setText(value);
    const now = Date.now();
    if (now - lastTypingSent.current > 1500) {
      lastTypingSent.current = now;
      channelRef.current?.send({ type: "broadcast", event: "typing", payload: { userId: me.id, name: me.display_name } });
    }
  }

  function reactionsFor(messageId: string) {
    const map = new Map<string, { count: number; mine: boolean }>();
    for (const r of reactions) {
      if (r.message_id !== messageId) continue;
      const e = map.get(r.emoji) ?? { count: 0, mine: false };
      e.count++;
      if (r.user_id === me.id) e.mine = true;
      map.set(r.emoji, e);
    }
    return [...map.entries()].map(([emoji, v]) => ({ emoji, ...v }));
  }

  async function react(messageId: string, emoji: string) {
    setPickerFor(null);
    const key = `${messageId}|${me.id}|${emoji}`;
    setReactions((prev) =>
      prev.some((r) => rkey(r) === key)
        ? prev.filter((r) => rkey(r) !== key)
        : [...prev, { message_id: messageId, user_id: me.id, emoji }],
    );
    const fd = new FormData();
    fd.set("messageId", messageId);
    fd.set("channelId", channelId);
    fd.set("emoji", emoji);
    await toggleReaction(fd);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    const clientId = crypto.randomUUID();
    const optimistic: ChatMessage = {
      id: clientId, channel_id: channelId, sender_id: me.id, body, image_url: null,
      reply_to_id: replyTo?.id ?? null, edited_at: null, pinned_at: null, created_at: new Date().toISOString(), sender: me,
    };
    setMessages((prev) => [...prev, optimistic]);
    setText("");
    const fd = new FormData();
    fd.set("channelId", channelId);
    fd.set("body", body);
    fd.set("clientId", clientId);
    if (replyTo) fd.set("replyTo", replyTo.id);
    setReplyTo(null);
    await sendChannelMessage(fd);
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    const { url } = await uploadImageToMedia(file, "channels");
    setUploading(false);
    e.target.value = "";
    if (!url) return;
    const fd = new FormData();
    fd.set("channelId", channelId);
    fd.set("imageUrl", url);
    if (replyTo) fd.set("replyTo", replyTo.id);
    setReplyTo(null);
    await sendChannelMessage(fd);
  }

  async function pin(m: ChatMessage) {
    const now = m.pinned_at ? null : new Date().toISOString();
    setMessages((prev) => prev.map((x) => (x.id === m.id ? { ...x, pinned_at: now } : x)));
    const fd = new FormData();
    fd.set("id", m.id);
    fd.set("channelId", channelId);
    await togglePinMessage(fd);
  }

  async function saveEdit(id: string) {
    const body = editDraft.trim();
    setEditingId(null);
    if (!body) return;
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, body, edited_at: new Date().toISOString() } : m)));
    const fd = new FormData();
    fd.set("id", id);
    fd.set("body", body);
    await editChannelMessage(fd);
  }

  const pinned = messages.filter((m) => m.pinned_at);

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      {pinned.length > 0 && (
        <details className="border-b border-line bg-panel/60 px-4 py-2">
          <summary className="cursor-pointer text-xs font-semibold text-muted hover:text-accent-bright">
            📌 {pinned.length} pinned message{pinned.length === 1 ? "" : "s"}
          </summary>
          <ul className="mt-2 space-y-1.5">
            {pinned.map((m) => (
              <li key={m.id} className="flex items-start gap-2 rounded-lg bg-panel2 px-2.5 py-1.5 text-xs">
                <span className="font-medium text-snow">{(m.sender ?? senders.get(m.sender_id))?.display_name ?? "Someone"}:</span>
                <span className="min-w-0 flex-1 truncate text-[#cdcdd4]">{m.body || "📷 image"}</span>
                {canModerate && (
                  <button onClick={() => pin(m)} className="shrink-0 text-muted hover:text-accent-bright" aria-label="Unpin">✕</button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
      <div className="flex-1 space-y-1 overflow-y-auto px-4 py-4">
        {messages.length === 0 && (
          <p className="mt-8 text-center text-sm text-muted">This is the start of #{channelName}. Say hi 👋</p>
        )}
        {messages.map((m, i) => {
          const prev = messages[i - 1];
          const grouped = prev && prev.sender_id === m.sender_id && !m.reply_to_id;
          const mine = m.sender_id === me.id;
          const sender = m.sender ?? senders.get(m.sender_id) ?? null;
          const replied = m.reply_to_id ? messages.find((x) => x.id === m.reply_to_id) : null;
          const chips = reactionsFor(m.id);
          return (
            <div key={m.id} className={`group relative flex gap-3 ${grouped ? "" : "mt-3"}`}>
              <div className="w-9 shrink-0">
                {!grouped && <Avatar name={sender?.display_name ?? "?"} src={sender?.avatar_url ?? null} size={36} />}
              </div>
              <div className="min-w-0 flex-1">
                {replied && (
                  <div className="mb-0.5 flex items-center gap-1 truncate text-xs text-muted">
                    <span className="text-muted/70">↳</span>
                    <span className="font-medium">{replied.sender?.display_name ?? "someone"}</span>
                    <span className="truncate">{replied.body || "📷 image"}</span>
                  </div>
                )}
                {!grouped && (
                  <div className="flex items-baseline gap-2">
                    <span className="text-sm font-semibold text-snow">{sender?.display_name ?? "Someone"}</span>
                    <span className="text-xs text-muted">{fmtTime(m.created_at)}</span>
                  </div>
                )}

                {editingId === m.id ? (
                  <div className="flex items-center gap-2">
                    <input
                      autoFocus
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") saveEdit(m.id);
                        if (e.key === "Escape") setEditingId(null);
                      }}
                      className="flex-1 rounded-lg border border-line bg-panel2 px-2 py-1 text-sm text-snow focus:border-accent focus:outline-none"
                    />
                    <button onClick={() => saveEdit(m.id)} className="text-xs text-accent-bright">Save</button>
                    <button onClick={() => setEditingId(null)} className="text-xs text-muted">Cancel</button>
                  </div>
                ) : (
                  <>
                    {m.body && (
                      <p className="whitespace-pre-wrap break-words text-sm text-[#dcdce4]">
                        <MessageBody text={m.body} />
                        {m.edited_at && <span className="ml-1 text-[10px] text-muted">(edited)</span>}
                      </p>
                    )}
                    {m.image_url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={m.image_url} alt="" className="mt-1 max-h-72 rounded-lg border border-line" />
                    )}
                  </>
                )}

                {chips.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {chips.map((c) => (
                      <button
                        key={c.emoji}
                        onClick={() => react(m.id, c.emoji)}
                        className={`rounded-full border px-2 py-0.5 text-xs ${c.mine ? "border-accent bg-accent/15 text-accent-bright" : "border-line text-[#cdcdd4] hover:border-accent/50"}`}
                      >
                        {c.emoji} {c.count}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Hover actions */}
              {canSend && (
                <div className="absolute right-0 top-0 hidden items-center gap-2 rounded-lg border border-line bg-panel px-2 py-1 text-xs text-muted group-hover:flex">
                  <button onClick={() => setPickerFor(pickerFor === m.id ? null : m.id)} className="hover:text-accent-bright" aria-label="React">😊</button>
                  <button onClick={() => setReplyTo(m)} className="hover:text-accent-bright" aria-label="Reply">↩</button>
                  {canModerate && (
                    <button onClick={() => pin(m)} className="hover:text-accent-bright" aria-label={m.pinned_at ? "Unpin" : "Pin"}>📌</button>
                  )}
                  {mine && (
                    <button onClick={() => { setEditingId(m.id); setEditDraft(m.body); }} className="hover:text-accent-bright" aria-label="Edit">✎</button>
                  )}
                  {(mine || canModerate) && (
                    <form action={deleteChannelMessage}>
                      <input type="hidden" name="id" value={m.id} />
                      <button type="submit" className="hover:text-accent-bright" aria-label="Delete">✕</button>
                    </form>
                  )}
                </div>
              )}
              {pickerFor === m.id && (
                <div className="absolute right-0 top-7 z-10 flex gap-1 rounded-lg border border-line bg-panel p-1.5">
                  {EMOJIS.map((e) => (
                    <button key={e} onClick={() => react(m.id, e)} className="text-lg hover:scale-110">{e}</button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {Object.keys(typing).length > 0 && (
        <div className="px-4 pb-1 text-xs italic text-muted">
          {Object.values(typing).map((t) => t.name).join(", ")}{" "}
          {Object.keys(typing).length === 1 ? "is" : "are"} typing…
        </div>
      )}

      {canSend ? (
        <div className="border-t border-line px-4 py-3">
          {replyTo && (
            <div className="mb-2 flex items-center justify-between rounded-lg bg-panel2 px-3 py-1.5 text-xs text-muted">
              <span className="truncate">Replying to {replyTo.sender?.display_name ?? "someone"}</span>
              <button onClick={() => setReplyTo(null)} className="text-muted hover:text-accent-bright">✕</button>
            </div>
          )}
          <form onSubmit={submit} className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="shrink-0 rounded-lg border border-line px-3 py-2.5 text-sm text-muted hover:border-accent hover:text-accent-bright disabled:opacity-50"
              aria-label="Attach image"
            >
              {uploading ? "…" : "📎"}
            </button>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} />
            <input
              value={text}
              onChange={(e) => onType(e.target.value)}
              placeholder={`Message #${channelName}`}
              className="flex-1 rounded-xl border border-line bg-panel2 px-4 py-2.5 text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none"
            />
            <button type="submit" disabled={!text.trim()} className="btn-neon px-4 py-2.5 text-sm disabled:opacity-50">Send</button>
          </form>
        </div>
      ) : (
        <div className="border-t border-line px-4 py-3 text-center text-sm text-muted">Join this server to chat.</div>
      )}
    </div>
  );
}
