"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { sendPartyMessage } from "@/lib/actions/parties";
import { Avatar } from "@/components/avatar";
import type { PartyMessage } from "@/lib/social";

export function PartyChat({
  partyId,
  initialMessages,
  signedIn,
}: {
  partyId: string;
  initialMessages: PartyMessage[];
  signedIn: boolean;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState("");
  const [, startTransition] = useTransition();
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    const channel = supabase
      .channel(`party:${partyId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "watch_party_messages", filter: `party_id=eq.${partyId}` },
        () => router.refresh(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [partyId, router]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [initialMessages.length]);

  function send() {
    const body = draft.trim();
    if (!body) return;
    setDraft("");
    const fd = new FormData();
    fd.set("partyId", partyId);
    fd.set("body", body);
    startTransition(() => void sendPartyMessage(fd));
  }

  return (
    <div className="flex h-[55vh] flex-col">
      <div className="flex-1 space-y-3 overflow-y-auto p-1">
        {initialMessages.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted">No messages yet — start the watch-along chatter.</p>
        ) : (
          initialMessages.map((m) => (
            <div key={m.id} className="flex gap-2">
              <Avatar name={m.user?.display_name ?? "?"} src={m.user?.avatar_url ?? null} size={28} />
              <div className="min-w-0">
                <p className="text-xs text-muted">
                  <span className="font-medium text-snow">{m.user?.display_name ?? "Someone"}</span> @{m.user?.username}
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
