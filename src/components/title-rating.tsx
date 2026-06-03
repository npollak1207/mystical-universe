"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { rateTitle, removeRating, toggleWatched } from "@/lib/actions/ratings";

/**
 * Community rating + personal score + watched toggle for a title.
 * A 0–10 click scale; clicking your current score again clears it.
 */
export function TitleRating({
  titleId,
  avg,
  count,
  mine,
  watched,
  signedIn,
}: {
  titleId: string;
  avg: number | null;
  count: number;
  mine: number | null;
  watched: boolean;
  signedIn: boolean;
}) {
  const router = useRouter();
  const [score, setScore] = useState<number | null>(mine);
  const [isWatched, setIsWatched] = useState(watched);
  const [hover, setHover] = useState<number | null>(null);
  const [, startTransition] = useTransition();

  function requireAuth(): boolean {
    if (signedIn) return true;
    router.push("/login?next=" + encodeURIComponent(window.location.pathname));
    return false;
  }

  function pick(n: number) {
    if (!requireAuth()) return;
    if (score === n) {
      setScore(null);
      startTransition(() => removeRating(titleId));
    } else {
      setScore(n);
      setIsWatched(true);
      startTransition(() => rateTitle(titleId, n));
    }
  }

  function onWatched() {
    if (!requireAuth()) return;
    setIsWatched((w) => !w);
    startTransition(async () => {
      const { watched: next } = await toggleWatched(titleId);
      setIsWatched(next);
    });
  }

  return (
    <div className="rounded-2xl border border-line bg-panel p-4">
      <div className="flex items-baseline justify-between">
        <p className="kicker">Community rating</p>
        {avg != null ? (
          <p className="font-display text-sm font-bold text-snow">
            {avg.toFixed(1)}
            <span className="font-normal text-muted"> /10 · {count} rating{count === 1 ? "" : "s"}</span>
          </p>
        ) : (
          <p className="text-sm text-muted">No ratings yet</p>
        )}
      </div>

      <div className="mt-3">
        <p className="mb-1.5 text-xs text-muted">{score != null ? `Your rating: ${score}/10` : "Tap to rate"}</p>
        <div className="flex flex-wrap gap-1">
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => {
            const active = (hover ?? score ?? 0) >= n;
            return (
              <button
                key={n}
                type="button"
                onClick={() => pick(n)}
                onMouseEnter={() => setHover(n)}
                onMouseLeave={() => setHover(null)}
                aria-label={`Rate ${n} out of 10`}
                className={`h-8 w-8 rounded-md text-sm font-semibold tabular-nums transition ${
                  active
                    ? "bg-accent text-white"
                    : "border border-line text-muted hover:border-accent/50 hover:text-accent-bright"
                }`}
              >
                {n}
              </button>
            );
          })}
        </div>
      </div>

      <button
        type="button"
        onClick={onWatched}
        aria-pressed={isWatched}
        className={`mt-4 w-full rounded-full px-4 py-2 text-sm font-semibold transition ${
          isWatched
            ? "border border-accent/40 bg-accent/10 text-accent-bright"
            : "border border-line text-[#cdcdd4] hover:border-accent/50 hover:text-accent-bright"
        }`}
      >
        {isWatched ? "✓ Watched" : "Mark as watched"}
      </button>
    </div>
  );
}
