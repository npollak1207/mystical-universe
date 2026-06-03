"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { sendMessage } from "@/lib/actions/messages";

type Msg = { id: string; sender_id: string; body: string; created_at: string };

export function MessageThread({
  conversationId,
  initialMessages,
  meId,
}: {
  conversationId: string;
  initialMessages: Msg[];
  meId: string;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState("");
  const [, startTransition] = useTransition();
  const bottomRef = useRef<HTMLDivElement>(null);

  // Live updates: refresh on any new message in this conversation.
  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    const channel = supabase
      .channel(`messages:${conversationId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${conversationId}` },
        () => router.refresh(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [conversationId, router]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [initialMessages.length]);

  function send() {
    const body = draft.trim();
    if (!body) return;
    setDraft("");
    const fd = new FormData();
    fd.set("conversationId", conversationId);
    fd.set("body", body);
    startTransition(() => void sendMessage(fd));
  }

  return (
    <div className="flex h-[60vh] flex-col">
      <div className="flex-1 space-y-2 overflow-y-auto p-1">
        {initialMessages.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted">No messages yet — say hello.</p>
        ) : (
          initialMessages.map((m) => {
            const mine = m.sender_id === meId;
            return (
              <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                <span
                  className={`max-w-[75%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${
                    mine ? "bg-accent text-white" : "border border-line bg-panel2 text-snow"
                  }`}
                >
                  {m.body}
                </span>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>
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
          placeholder="Message…"
          className="flex-1 rounded-full border border-line bg-panel2 px-4 py-2 text-sm text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none"
        />
        <button type="button" onClick={send} className="btn-neon px-5 py-2 text-sm">Send</button>
      </div>
    </div>
  );
}
