import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { requireProfile } from "@/lib/dal";
import { getTitles, getTopProfiles } from "@/lib/queries";
import { FollowControl } from "@/components/follow-control";
import { Avatar } from "@/components/avatar";

export const metadata: Metadata = { title: "Get started" };
export const unstable_instant = false;

export default async function OnboardingPage() {
  const profile = await requireProfile();
  const [titles, people] = await Promise.all([getTitles(), getTopProfiles(12)]);
  const others = people.filter((p) => p.id !== profile.id);

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="font-display text-3xl font-black text-snow">Welcome, {profile.display_name}</h1>
      <p className="mt-2 text-muted">
        Follow a few movies, shows, and people — your feed fills up with their posts, reviews, and activity.
      </p>

      <section className="mt-8">
        <h2 className="font-display font-semibold text-snow">Follow movies &amp; shows</h2>
        {titles.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No titles yet.</p>
        ) : (
          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {titles.slice(0, 12).map((t) => (
              <li key={t.id} className="flex items-center gap-3 rounded-xl border border-line bg-panel p-3">
                <div className="relative h-14 w-10 flex-none overflow-hidden rounded bg-faint">
                  {t.poster_url && <Image src={t.poster_url} alt="" fill sizes="40px" className="object-cover" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-snow">{t.name}</p>
                  <div className="mt-1">
                    <FollowControl targetType="title" targetId={t.id} size="sm" labels={{ follow: "Follow", following: "Following" }} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {others.length > 0 && (
        <section className="mt-8">
          <h2 className="font-display font-semibold text-snow">Follow people</h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {others.map((p) => (
              <li key={p.id} className="flex items-center gap-3 rounded-xl border border-line bg-panel p-3">
                <Avatar name={p.display_name} src={p.avatar_url} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-snow">{p.display_name}</p>
                  <p className="truncate text-xs text-muted">@{p.username}</p>
                </div>
                <FollowControl targetType="user" targetId={p.id} size="sm" />
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-10 flex justify-end border-t border-line pt-6">
        <Link href="/" className="btn-neon px-6 py-2.5 text-sm">Go to your feed →</Link>
      </div>
    </div>
  );
}
