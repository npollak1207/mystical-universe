"use client";

import { useEffect, useState } from "react";
import { Avatar } from "@/components/avatar";
import { Search } from "@/components/icons";
import { startConversation } from "@/lib/actions/messages";
import type { ProfileCard } from "@/lib/social";

/** Search for a person and start (or resume) a conversation with them. */
export function NewMessage() {
  const [q, setQ] = useState("");
  const [people, setPeople] = useState<ProfileCard[]>([]);
  const [loading, setLoading] = useState(false);

  const query = q.trim();

  useEffect(() => {
    if (!query) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/messages/people?q=${encodeURIComponent(query)}`, { signal: ctrl.signal });
        const data = (await res.json()) as { people: ProfileCard[] };
        setPeople(data.people);
      } catch {
        /* aborted */
      } finally {
        setLoading(false);
      }
    }, 200);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query]);

  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted" />
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search for someone…"
          aria-label="Search people"
          className="w-full rounded-lg border border-line bg-panel2/60 py-2.5 pl-9 pr-3 text-sm text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none"
        />
      </div>

      <div className="mt-4">
        {!query ? (
          <p className="py-8 text-center text-sm text-muted">Search by name or @username to start a chat.</p>
        ) : people.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">{loading ? "Searching…" : `No one matches “${query}”.`}</p>
        ) : (
          <ul className="space-y-2">
            {people.map((p) => (
              <li key={p.id}>
                <form action={startConversation}>
                  <input type="hidden" name="userId" value={p.id} />
                  <button
                    type="submit"
                    className="flex w-full items-center gap-3 rounded-xl border border-line bg-panel p-3 text-left transition hover:border-accent/40"
                  >
                    <Avatar name={p.display_name} src={p.avatar_url} size={40} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-snow">{p.display_name}</p>
                      <p className="truncate text-xs text-muted">@{p.username}</p>
                    </div>
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
