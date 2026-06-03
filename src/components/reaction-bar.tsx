"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toggleReaction } from "@/lib/actions/reactions";
import { cn } from "@/lib/utils";
import type { ReactionKind } from "@/lib/database.types";

/** Stroke icons (lucide-style); filled in when the reaction is active. */
function Icon({ kind, active }: { kind: ReactionKind; active: boolean }) {
  const common = {
    viewBox: "0 0 24 24",
    fill: active ? "currentColor" : "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className: "h-[18px] w-[18px]",
  };
  switch (kind) {
    case "like":
      return (
        <svg {...common}>
          <path d="M7 10v12" />
          <path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z" />
        </svg>
      );
    case "love":
      return (
        <svg {...common}>
          <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
        </svg>
      );
    case "mind_blown":
      return (
        <svg {...common}>
          <path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z" />
        </svg>
      );
    case "scared":
      return (
        <svg {...common}>
          <path d="M9 10h.01" />
          <path d="M15 10h.01" />
          <path d="M12 2a8 8 0 0 0-8 8v12l3-3 2.5 2.5L12 19l2.5 2.5L17 19l3 3V10a8 8 0 0 0-8-8z" />
        </svg>
      );
    case "fire":
      return (
        <svg {...common}>
          <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z" />
        </svg>
      );
  }
}

const REACTIONS: { kind: ReactionKind; label: string }[] = [
  { kind: "like", label: "Like" },
  { kind: "love", label: "Love" },
  { kind: "mind_blown", label: "Mind blown" },
  { kind: "scared", label: "Scared" },
  { kind: "fire", label: "Fire" },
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
      {REACTIONS.map(({ kind, label }) => {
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
                : "border-line text-[#cdcdd4] hover:border-accent/40 hover:text-accent-bright",
            )}
          >
            <Icon kind={kind} active={active} />
            {n > 0 && <span className="tabular-nums text-xs font-medium">{n}</span>}
          </button>
        );
      })}
    </div>
  );
}
