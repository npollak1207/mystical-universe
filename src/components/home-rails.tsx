import Image from "next/image";
import Link from "next/link";
import { format } from "date-fns";
import { getProfileStats, getTrendingArticles } from "@/lib/queries";
import { getTrendingTitles, getWatchedTitles, getUpcomingParties } from "@/lib/social";
import { Avatar } from "@/components/avatar";
import { Film, FileText, Clock, Star, Bookmark } from "@/components/icons";
import type { Profile } from "@/lib/database.types";

/** Shared card chrome for rail modules. */
function RailCard({ title, href, actionLabel, children }: {
  title: string;
  href?: string;
  actionLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-line bg-panel p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="font-display font-semibold text-snow">{title}</h2>
        {href && (
          <Link href={href} className="text-xs font-medium text-accent-bright hover:underline">
            {actionLabel ?? "See all"}
          </Link>
        )}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Poster({ url, name, className = "h-12 w-8" }: { url: string | null; name: string; className?: string }) {
  if (url) {
    // `fill` + a sized relative box keeps the existing className-driven sizing
    // while reserving space (no layout shift). Posters are small, fixed-width
    // thumbnails, so a 200px `sizes` hint avoids over-fetching.
    return (
      <span className={`relative block flex-none overflow-hidden rounded ${className}`}>
        <Image src={url} alt={name} fill sizes="200px" className="object-cover" />
      </span>
    );
  }
  return (
    <span className={`grid flex-none place-items-center rounded bg-faint text-muted ${className}`}>
      <Film className="h-3.5 w-3.5" />
    </span>
  );
}

// ---------------- LEFT RAIL ----------------

/** Compact identity card: avatar, name, spotlight, follower/following counts. */
export async function ProfileMiniCard({ profile }: { profile: Profile }) {
  const stats = await getProfileStats(profile.id, profile.username);
  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-panel">
      {profile.banner_url ? (
        <div className="relative h-16 w-full">
          <Image src={profile.banner_url} alt="" fill sizes="(max-width: 768px) 100vw, 320px" className="object-cover" />
        </div>
      ) : (
        <div className="h-16 w-full bg-gradient-to-r from-accent/30 to-accent-bright/20" />
      )}
      <div className="px-4 pb-4">
        <Link href={`/author/${profile.username}`} className="-mt-7 block w-fit rounded-full ring-4 ring-panel">
          <Avatar name={profile.display_name} src={profile.avatar_url} size={52} />
        </Link>
        <Link href={`/author/${profile.username}`} className="mt-2 block font-display font-bold text-snow hover:underline">
          {profile.display_name}
        </Link>
        <p className="text-sm text-muted">@{profile.username}</p>
        <div className="mt-3 flex gap-4 text-sm">
          <Link href={`/author/${profile.username}`} className="hover:underline">
            <span className="font-bold text-snow">{stats.following}</span> <span className="text-muted">Following</span>
          </Link>
          <Link href={`/author/${profile.username}`} className="hover:underline">
            <span className="font-bold text-snow">{stats.followers}</span> <span className="text-muted">Followers</span>
          </Link>
        </div>
        <div className="mt-1 flex items-center gap-1 text-sm text-muted">
          <Star className="h-3.5 w-3.5 text-gold" /> <span className="font-bold text-snow">{profile.spotlight}</span> spotlight
        </div>
      </div>
    </section>
  );
}

const QUICK_LINKS = [
  { href: "/lists", label: "Your lists", Icon: FileText },
  { href: "/account", label: "Saved", Icon: Bookmark },
  { href: "/parties", label: "Watch parties", Icon: Clock },
  { href: "/leaderboard", label: "Leaderboard", Icon: Star },
];

export function QuickLinks() {
  return (
    <nav className="rounded-2xl border border-line bg-panel p-2">
      {QUICK_LINKS.map(({ href, label, Icon }) => (
        <Link
          key={href}
          href={href}
          className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-[#cdcdd4] transition hover:bg-accent/10 hover:text-accent-bright"
        >
          <Icon className="h-[18px] w-[18px]" /> {label}
        </Link>
      ))}
    </nav>
  );
}

export async function TrendingTitlesRail() {
  const titles = await getTrendingTitles(6);
  if (titles.length === 0) return null;
  return (
    <RailCard title="Trending titles" href="/titles" actionLabel="Browse">
      <ul className="space-y-3">
        {titles.map((t) => (
          <li key={t.id}>
            <Link href={`/title/${t.slug}`} className="group flex items-center gap-3">
              <Poster url={t.poster_url} name={t.name} />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-1 text-sm font-medium text-snow transition group-hover:text-accent-bright">{t.name}</span>
                <span className="text-xs text-muted">{t.count} {t.count === 1 ? "post" : "posts"}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </RailCard>
  );
}

export async function WatchlistRail({ userId }: { userId: string }) {
  const titles = await getWatchedTitles(userId, 6);
  if (titles.length === 0) return null;
  return (
    <RailCard title="Your watchlist" href="/account" actionLabel="See all">
      <div className="flex flex-wrap gap-2">
        {titles.map((t) => (
          <Link key={t.id} href={`/title/${t.slug}`} title={t.name} className="transition hover:opacity-80">
            <Poster url={t.poster_url} name={t.name} className="h-20 w-[3.4rem]" />
          </Link>
        ))}
      </div>
    </RailCard>
  );
}

// ---------------- RIGHT RAIL ----------------

export async function TrendingArticlesRail() {
  const trending = await getTrendingArticles(5);
  if (trending.length === 0) return null;
  return (
    <RailCard title="Trending" href="/search" actionLabel="More">
      <ol className="space-y-3">
        {trending.map((a, i) => (
          <li key={a.id}>
            <Link href={`/article/${a.slug}`} className="group flex items-start gap-3">
              <span className="font-display text-xl font-black leading-none tabular-nums text-accent">{i + 1}</span>
              <span className="min-w-0">
                <span className="line-clamp-2 text-sm font-bold text-snow transition group-hover:text-accent-bright">{a.title}</span>
                <span className="mt-0.5 block text-xs text-muted">
                  {a.category?.name ?? "Feature"}
                  {a.view_count > 0 && <> · {a.view_count.toLocaleString()} views</>}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </RailCard>
  );
}

export async function UpcomingPartiesRail() {
  const parties = await getUpcomingParties(4);
  if (parties.length === 0) return null;
  return (
    <RailCard title="Upcoming watch parties" href="/parties" actionLabel="All">
      <ul className="space-y-3">
        {parties.map((p) => (
          <li key={p.id}>
            <Link href={`/party/${p.id}`} className="group flex items-center gap-3">
              <Poster url={p.title?.poster_url ?? null} name={p.title?.name ?? p.name} />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-1 text-sm font-medium text-snow transition group-hover:text-accent-bright">{p.name}</span>
                <span className="flex items-center gap-1 text-xs text-muted">
                  <Clock className="h-3 w-3" /> {format(new Date(p.scheduled_at), "EEE, h:mm a")}
                  {p.host && <> · @{p.host.username}</>}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </RailCard>
  );
}
