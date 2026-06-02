import { Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { format } from "date-fns";
import {
  getPublicProfile,
  getProfileStats,
  getArticlesByAuthor,
  getCommentsByAuthor,
} from "@/lib/queries";
import { ArticleCard } from "@/components/article-card";
import { Avatar } from "@/components/avatar";
import { SectionHeader } from "@/components/ui/section-header";
import { badgesFor } from "@/lib/badges";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>;
}): Promise<Metadata> {
  const { username } = await params;
  const author = await getPublicProfile(username);
  return {
    title: author?.display_name ?? "Profile",
    description: author?.bio ?? undefined,
  };
}

export default function ProfilePage({ params }: { params: Promise<{ username: string }> }) {
  return (
    <div className="mx-auto max-w-6xl px-4 pb-12 sm:px-6">
      <Suspense fallback={<div className="leader mt-10 h-96 rounded-2xl" />}>
        {params.then(({ username }) => (
          <ProfileView username={username} />
        ))}
      </Suspense>
    </div>
  );
}

async function ProfileView({ username }: { username: string }) {
  const profile = await getPublicProfile(username);
  if (!profile) notFound();

  const [stats, articles, comments] = await Promise.all([
    getProfileStats(profile.id, username),
    getArticlesByAuthor(username, 24),
    getCommentsByAuthor(profile.id, username, 15),
  ]);
  const badges = badgesFor(profile, stats);

  return (
    <>
      {/* Banner */}
      <div className="relative -mx-4 h-40 overflow-hidden bg-[image:var(--brand-gradient)] sm:-mx-6 sm:h-56">
        {profile.banner_url && (
          <Image src={profile.banner_url} alt="" fill sizes="100vw" className="object-cover" priority />
        )}
      </div>

      <header className="-mt-12 flex flex-col gap-4 sm:-mt-14 sm:flex-row sm:items-end">
        <span className="rounded-full ring-4 ring-night">
          <Avatar name={profile.display_name} src={profile.avatar_url} size={96} />
        </span>
        <div className="pb-1">
          <h1 className="page-title text-snow">{profile.display_name}</h1>
          <p className="text-sm text-muted">@{profile.username}</p>
        </div>
      </header>

      {badges.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {badges.map((b) => (
            <span
              key={b.label}
              title={b.title}
              className="rounded-full px-2.5 py-0.5 text-xs font-semibold text-white"
              style={{ background: b.color }}
            >
              {b.label}
            </span>
          ))}
        </div>
      )}

      {profile.bio && <p className="mt-4 max-w-2xl text-[#cdcdd4]">{profile.bio}</p>}

      {profile.links.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-3 text-sm">
          {profile.links.map((l, i) => (
            <a
              key={i}
              href={l.url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="text-accent-bright underline-offset-2 hover:text-accent hover:underline"
            >
              {l.label || l.url}
            </a>
          ))}
        </div>
      )}

      <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-2 border-y border-line py-4 text-sm">
        {stats.articles > 0 && <Stat label="Articles" value={stats.articles.toLocaleString()} />}
        <Stat label="Comments" value={stats.comments.toLocaleString()} />
      </dl>

      {articles.length > 0 && (
        <section className="mt-4">
          <SectionHeader title="Articles" />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {articles.map((a) => (
              <ArticleCard key={a.id} article={a} />
            ))}
          </div>
        </section>
      )}

      <section className="mt-4">
        <SectionHeader title="Recent comments" />
        {comments.length === 0 ? (
          <p className="text-muted">No comments yet.</p>
        ) : (
          <ul className="space-y-3">
            {comments.map((c) => (
              <li key={c.id} className="rounded-xl border border-line bg-panel p-4">
                <p className="line-clamp-3 text-sm text-[#cdcdd4]">{c.body}</p>
                {c.article && (
                  <Link
                    href={`/article/${c.article.slug}`}
                    className="mt-2 inline-block text-xs font-semibold text-accent-bright hover:text-accent"
                  >
                    on “{c.article.title}” · {format(new Date(c.created_at), "MMM d, yyyy")}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <dt className="order-2 text-muted">{label}</dt>
      <dd className="order-1 font-display font-bold text-snow">{value}</dd>
    </div>
  );
}
