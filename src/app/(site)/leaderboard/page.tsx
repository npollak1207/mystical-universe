import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { getTopProfiles } from "@/lib/queries";
import { Avatar } from "@/components/avatar";

export const metadata: Metadata = {
  title: "Leaderboard",
  description: "The most active members of The Mystical Universe community.",
};

export default function LeaderboardPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="section-title flex items-center gap-2.5 text-ink">
        <span className="reel-accent" aria-hidden />
        Community leaderboard
      </h1>
      <p className="mt-2 text-ink-400">Top members by karma — earned from comment upvotes and reactions.</p>

      <Suspense fallback={<div className="mt-8 h-96 animate-pulse rounded-2xl bg-cloud" />}>
        <Board />
      </Suspense>
    </div>
  );
}

async function Board() {
  const profiles = await getTopProfiles(25);
  if (profiles.length === 0) {
    return <p className="mt-8 text-ink-400">No members yet.</p>;
  }
  return (
    <ol className="mt-8 space-y-2">
      {profiles.map((p, i) => (
        <li key={p.id}>
          <Link
            href={`/author/${p.username}`}
            className="flex items-center gap-4 rounded-xl border border-line p-3 transition hover:border-grape/40 hover:bg-haze"
          >
            <span className="brand-text w-8 flex-none text-center font-display text-2xl font-bold tabular-nums">
              {i + 1}
            </span>
            <Avatar name={p.display_name} src={p.avatar_url} size={40} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-display font-semibold text-ink">{p.display_name}</span>
              <span className="block truncate text-xs text-ink-400">@{p.username}</span>
            </span>
            <span className="flex-none text-right">
              <span className="block font-display font-bold text-grape tabular-nums">
                {p.karma.toLocaleString()}
              </span>
              <span className="block text-[10px] uppercase tracking-wider text-ink-400">karma</span>
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
