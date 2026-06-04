"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { formatDistanceToNowStrict } from "date-fns";
import { Avatar } from "@/components/avatar";
import { Search } from "@/components/icons";
import type { ConversationSummary } from "@/lib/social";

const isMedia = (b: string | null) => Boolean(b && /^https?:\/\/\S+\.(gif|png|jpe?g|webp)(\?\S*)?$/i.test(b.trim()));

export function MessagesInbox({ conversations }: { conversations: ConversationSummary[] }) {
  const [q, setQ] = useState("");

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return conversations;
    return conversations.filter((c) => {
      const n = c.other?.display_name?.toLowerCase() ?? "";
      const u = c.other?.username?.toLowerCase() ?? "";
      return n.includes(term) || u.includes(term);
    });
  }, [q, conversations]);

  return (
    <>
      <div className="mt-6 flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search messages"
            aria-label="Search messages"
            className="w-full rounded-lg border border-line bg-panel2/60 py-2 pl-9 pr-3 text-sm text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none"
          />
        </div>
        <Link href="/messages/new" className="btn-neon whitespace-nowrap px-4 py-2 text-sm">
          New message
        </Link>
      </div>

      {filtered.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-line bg-panel p-10 text-center text-muted">
          {conversations.length === 0
            ? "No conversations yet. Tap “New message” or open someone’s profile."
            : "No conversations match your search."}
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-line overflow-hidden rounded-2xl border border-line">
          {filtered.map((c) => (
            <li key={c.id}>
              <Link href={`/messages/${c.id}`} className="flex items-center gap-3 p-4 transition hover:bg-panel">
                <Avatar name={c.other?.display_name ?? "?"} src={c.other?.avatar_url ?? null} size={44} />
                <div className="min-w-0 flex-1">
                  <p className={`truncate ${c.unread ? "font-bold text-snow" : "font-medium text-snow"}`}>
                    {c.other?.display_name ?? "Unknown"}
                  </p>
                  {c.lastMessage && (
                    <p className={`truncate text-sm ${c.unread ? "text-snow" : "text-muted"}`}>
                      {isMedia(c.lastMessage) ? "📷 Attachment" : c.lastMessage}
                    </p>
                  )}
                </div>
                <div className="flex flex-none flex-col items-end gap-1">
                  <span className="text-xs text-muted">
                    {formatDistanceToNowStrict(new Date(c.updatedAt), { addSuffix: false })}
                  </span>
                  {c.unread && <span className="h-2.5 w-2.5 rounded-full bg-accent" aria-label="Unread" />}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
