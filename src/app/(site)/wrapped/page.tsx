import Link from "next/link";
import type { Metadata } from "next";
import { requireProfile } from "@/lib/dal";
import { getWrappedStats } from "@/lib/social";
import { ShareButtons } from "@/components/share-buttons";
import { Film, Star } from "@/components/icons";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = { title: "Your Wrapped" };
export const unstable_instant = false;

function Stat({ value, label }: { value: string | number; label: string }) {
  return (
    <div className="rounded-2xl border border-line bg-panel p-6 text-center">
      <p className="font-display text-4xl font-black text-accent-bright">{value}</p>
      <p className="mt-1 text-sm uppercase tracking-wider text-muted">{label}</p>
    </div>
  );
}

export default async function WrappedPage() {
  const profile = await requireProfile();
  const stats = await getWrappedStats(profile.id);

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <p className="kicker text-accent-bright">Your Mystical Universe</p>
      <h1 className="flex items-center gap-2 font-display text-4xl font-black text-snow">
        Wrapped <Film className="h-8 w-8 text-accent-bright" />
      </h1>
      <p className="mt-2 text-muted">Everything you&rsquo;ve watched, rated, and posted.</p>

      <div className="mt-8 grid grid-cols-2 gap-4">
        <Stat value={stats.watched} label="Titles watched" />
        <Stat value={stats.ratings} label="Ratings" />
        <Stat value={stats.avgScore ?? "—"} label="Avg score" />
        <Stat value={stats.posts} label="Posts" />
      </div>

      {stats.topTitle && (
        <div className="mt-4 rounded-2xl border border-line bg-panel p-6">
          <p className="kicker">Your top-rated</p>
          <Link href={`/title/${stats.topTitle.slug}`} className="font-display text-2xl font-bold text-snow hover:text-accent-bright">
            {stats.topTitle.name}
          </Link>
          <span className="ml-2 inline-flex items-center gap-0.5 text-accent-bright">
            <Star className="h-4 w-4" fill /> {stats.topTitle.score}
          </span>
        </div>
      )}

      <div className="mt-8">
        <ShareButtons url={`${SITE_URL}/author/${profile.username}`} title={`My Mystical Universe Wrapped — ${stats.watched} watched, ${stats.ratings} rated`} />
      </div>
    </div>
  );
}
