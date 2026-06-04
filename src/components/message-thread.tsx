"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { format, isToday, isYesterday } from "date-fns";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { sendMessage, markConversationRead } from "@/lib/actions/messages";
import { GifPicker } from "@/components/gif-picker";
import { Gif, ImageIcon } from "@/components/icons";
import type { GifHit } from "@/lib/actions/gifs";

type Msg = { id: string; sender_id: string; body: string; created_at: string };

// A message whose entire body is an image/GIF URL renders as a media bubble.
const MEDIA_RE = /^https?:\/\/\S+\.(gif|png|jpe?g|webp)(\?\S*)?$/i;
const isMedia = (b: string) => MEDIA_RE.test(b.trim());

function dayLabel(d: Date) {
  if (isToday(d)) return "Today";
  if (isYesterday(d)) return "Yesterday";
  return format(d, "MMMM d, yyyy");
}

async function uploadToMedia(file: File): Promise<string | null> {
  const supabase = createSupabaseBrowserClient();
  const safe = file.name.replace(/[^a-zA-Z0-9.\-_]/g, "_");
  const path = `dm/${Date.now()}-${safe}`;
  const { error } = await supabase.storage.from("media").upload(path, file, { upsert: false });
  if (error) return null;
  return supabase.storage.from("media").getPublicUrl(path).data.publicUrl;
}

export function MessageThread({
  conversationId,
  initialMessages,
  meId,
  otherLastReadAt,
}: {
  conversationId: string;
  initialMessages: Msg[];
  meId: string;
  otherLastReadAt: string | null;
}) {
  const [messages, setMessages] = useState<Msg[]>(initialMessages);
  const [draft, setDraft] = useState("");
  const [seenAt, setSeenAt] = useState<string | null>(otherLastReadAt);
  const [showGif, setShowGif] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [, startTransition] = useTransition();
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Live updates: append new messages from the realtime payload (no full
  // refetch), and track the other person's read time for the "Seen" receipt.
  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    const channel = supabase
      .channel(`messages:${conversationId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${conversationId}` },
        (payload) => {
          const m = payload.new as Msg;
          setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
          if (m.sender_id !== meId) void markConversationRead(conversationId);
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "conversation_participants", filter: `conversation_id=eq.${conversationId}` },
        (payload) => {
          const row = payload.new as { user_id: string; last_read_at: string | null };
          if (row.user_id !== meId && row.last_read_at) setSeenAt(row.last_read_at);
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [conversationId, meId]);

  // Mark read when the thread opens.
  useEffect(() => {
    void markConversationRead(conversationId);
  }, [conversationId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  function post(body: string) {
    const text = body.trim();
    if (!text) return;
    const id = crypto.randomUUID();
    const created_at = new Date().toISOString();
    setMessages((prev) => [...prev, { id, sender_id: meId, body: text, created_at }]);
    const fd = new FormData();
    fd.set("conversationId", conversationId);
    fd.set("id", id);
    fd.set("body", text);
    startTransition(() => void sendMessage(fd));
  }

  function send() {
    post(draft);
    setDraft("");
  }

  function onPickGif(g: GifHit) {
    setShowGif(false);
    post(g.url);
  }

  async function onPickImage(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    const url = await uploadToMedia(file);
    setUploading(false);
    if (url) post(url);
  }

  const myLast = [...messages].reverse().find((m) => m.sender_id === meId);
  const seen = Boolean(myLast && seenAt && new Date(seenAt) >= new Date(myLast.created_at));

  let lastDay = "";

  return (
    <div className="flex h-[60vh] flex-col">
      <div className="flex-1 space-y-1 overflow-y-auto p-1">
        {messages.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted">No messages yet — say hello.</p>
        ) : (
          messages.map((m) => {
            const d = new Date(m.created_at);
            const day = dayLabel(d);
            const sep = day !== lastDay;
            lastDay = day;
            const mine = m.sender_id === meId;
            const media = isMedia(m.body);
            return (
              <div key={m.id}>
                {sep && (
                  <div className="py-3 text-center text-[0.7rem] font-medium uppercase tracking-wide text-muted">
                    {day}
                  </div>
                )}
                <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                  <div className={`flex max-w-[75%] flex-col ${mine ? "items-end" : "items-start"}`}>
                    {media ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={m.body}
                        alt=""
                        className="max-h-60 rounded-2xl border border-line object-cover"
                      />
                    ) : (
                      <span
                        className={`whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${
                          mine ? "bg-accent text-white" : "border border-line bg-panel2 text-snow"
                        }`}
                      >
                        {m.body}
                      </span>
                    )}
                    <span className="mt-0.5 px-1 text-[0.65rem] text-muted">{format(d, "h:mm a")}</span>
                  </div>
                </div>
              </div>
            );
          })
        )}
        {seen && <p className="px-1 pt-1 text-right text-[0.65rem] text-muted">Seen</p>}
        <div ref={bottomRef} />
      </div>

      <div className="relative mt-2 flex items-center gap-2 border-t border-line pt-3">
        <button
          type="button"
          onClick={() => setShowGif((s) => !s)}
          aria-label="Add a GIF"
          className="flex h-9 w-9 items-center justify-center rounded-full text-muted transition hover:text-accent-bright"
        >
          <Gif className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          aria-label="Add an image"
          className="flex h-9 w-9 items-center justify-center rounded-full text-muted transition hover:text-accent-bright disabled:opacity-50"
        >
          <ImageIcon className="h-5 w-5" />
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            void onPickImage(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        {showGif && (
          <div className="absolute bottom-12 left-0">
            <GifPicker onPick={onPickGif} onClose={() => setShowGif(false)} />
          </div>
        )}
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          placeholder={uploading ? "Uploading…" : "Message…"}
          className="flex-1 rounded-full border border-line bg-panel2 px-4 py-2 text-sm text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none"
        />
        <button type="button" onClick={send} className="btn-neon px-5 py-2 text-sm">
          Send
        </button>
      </div>
    </div>
  );
}
