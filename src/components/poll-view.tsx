"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { votePoll } from "@/lib/actions/posts";
import type { PollData } from "@/lib/database.types";

export function PollView({ postId, poll, signedIn }: { postId: string; poll: PollData; signedIn: boolean }) {
  const router = useRouter();
  const [myOption, setMyOption] = useState(poll.myOption);
  const [, startTransition] = useTransition();
  const voted = myOption != null;
  const total = poll.total + (voted && !poll.myOption ? 1 : 0);

  function vote(optionId: string) {
    if (!signedIn) {
      router.push("/login?next=" + encodeURIComponent(window.location.pathname));
      return;
    }
    if (myOption === optionId) return;
    setMyOption(optionId);
    startTransition(() => votePoll(postId, optionId));
  }

  return (
    <div className="mt-2 space-y-1.5">
      {poll.options.map((o) => {
        const pct = total > 0 ? Math.round((o.votes / total) * 100) : 0;
        const mine = myOption === o.id;
        return (
          <button
            key={o.id}
            type="button"
            onClick={() => vote(o.id)}
            className="relative block w-full overflow-hidden rounded-lg border border-line px-3 py-2 text-left text-sm transition hover:border-accent/50"
          >
            {voted && (
              <span
                className={`absolute inset-y-0 left-0 ${mine ? "bg-accent/25" : "bg-faint"}`}
                style={{ width: `${pct}%` }}
                aria-hidden
              />
            )}
            <span className="relative flex items-center justify-between">
              <span className={mine ? "font-semibold text-accent-bright" : "text-snow"}>
                {o.label} {mine && "✓"}
              </span>
              {voted && <span className="tabular-nums text-muted">{pct}%</span>}
            </span>
          </button>
        );
      })}
      <p className="text-xs text-muted">
        {total} vote{total === 1 ? "" : "s"}
        {!voted && signedIn ? " · tap to vote" : ""}
      </p>
    </div>
  );
}
