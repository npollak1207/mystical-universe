"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toggleReaction } from "@/lib/actions/reactions";
import { cn } from "@/lib/utils";
import type { ReactionKind } from "@/lib/database.types";

const REACTIONS: { kind: ReactionKind; emoji: string; label: string }[] = [
  { kind: "like", emoji: "👍", label: "Like" },
  { kind: "love", emoji: "❤️", label: "Love" },
  { kind: "mind_blown", emoji: "🤯", label: "Mind blown" },
  { kind: "scared", emoji: "😱", label: "Scared" },
  { kind: "fire", emoji: "🔥", label: "Fire" },
];

export function ReactionBar({
  articleId,
  initialCounts,
  initialMine,
  signedIn,
}: {
  articleId: string;
  initialCounts: Record<ReactionKind, number>;
  initialMine: ReactionKind[];
  signedIn: boolean;
}) {
  const [counts, setCounts] = useState(initialCounts);
  const [mine, setMine] = useState<Set<ReactionKind>>(new Set(initialMine));
  const [, startTransition] = useTransition();
  const router = useRouter();

  function react(kind: ReactionKind) {
    if (!signedIn) {
      router.push("/login?next=" + encodeURIComponent(window.location.pathname));
      return;
    }
    const had = mine.has(kind);
    // Optimistic update.
    setMine((prev) => {
      const next = new Set(prev);
      if (had) next.delete(kind);
      else next.add(kind);
      return next;
    });
    setCounts((prev) => ({ ...prev, [kind]: Math.max(0, (prev[kind] ?? 0) + (had ? -1 : 1)) }));
    startTransition(async () => {
      await toggleReaction(articleId, kind);
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="kicker text-muted">React</span>
      {REACTIONS.map(({ kind, emoji, label }) => {
        const active = mine.has(kind);
        const n = counts[kind] ?? 0;
        return (
          <button
            key={kind}
            type="button"
            onClick={() => react(kind)}
            aria-pressed={active}
            aria-label={label}
            title={label}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition",
              active
                ? "border-accent/50 bg-accent/10 text-accent-bright"
                : "border-line text-[#cdcdd4] hover:border-accent/40",
            )}
          >
            <span aria-hidden>{emoji}</span>
            {n > 0 && <span className="tabular-nums text-xs font-medium">{n}</span>}
          </button>
        );
      })}
    </div>
  );
}
