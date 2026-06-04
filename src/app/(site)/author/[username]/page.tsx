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
import {
  getUserLists,
  getWatchedTitles,
  getUserRatings,
  getUserPosts,
  getUserReplies,
  getUserMedia,
  getUserLikedPosts,
} from "@/lib/social";
import { getCurrentProfile } from "@/lib/dal";
import { startConversation } from "@/lib/actions/messages";
import { ArticleCard } from "@/components/article-card";
import { Avatar } from "@/components/avatar";
import { SectionHeader } from "@/components/ui/section-header";
import { FollowControl } from "@/components/follow-control";
import { ScoreBadge } from "@/components/review";
import { PostCard } from "@/components/post-card";
import { badgesFor } from "@/lib/badges";
import type { TitleEntity } from "@/lib/database.types";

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

type PostTab = "posts" | "replies" | "media" | "likes";

export default function ProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  return (
    <div className="mx-auto max-w-6xl px-4 pb-12 sm:px-6">
      <Suspense fallback={<div className="leader mt-10 h-96 rounded-2xl" />}>
        {params.then(({ username }) => (
          <ProfileView username={username} searchParams={searchParams} />
        ))}
      </Suspense>
    </div>
  );
}

async function ProfileView({
  username,
  searchParams,
}: {
  username: string;
  searchParams: Promise<{ tab?: string }>;
}) {
  const profile = await getPublicProfile(username);
  if (!profile) notFound();

  const { tab: tabParam } = await searchParams;
  const tab = (["posts", "replies", "media", "likes"].includes(tabParam ?? "") ? tabParam : "posts") as PostTab;
  const viewer = await getCurrentProfile();
  const postFetcher =
    tab === "replies" ? getUserReplies : tab === "media" ? getUserMedia : tab === "likes" ? getUserLikedPosts : getUserPosts;
  const [stats, articles, comments, lists, watched, ratings, posts] = await Promise.all([
    getProfileStats(profile.id, username),
    getArticlesByAuthor(username, 24),
    getCommentsByAuthor(profile.id, username, 15),
    getUserLists(profile.id),
    getWatchedTitles(profile.id, 12),
    getUserRatings(profile.id, 12),
    postFetcher(profile.id, viewer?.id ?? null, 20),
  ]);
  const badges = badgesFor(profile, stats);
  const tabHref = (t: PostTab) => (t === "posts" ? `/author/${username}` : `/author/${username}?tab=${t}`);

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
        <div className="flex items-center gap-2 pb-1.5 sm:ml-auto">
          {viewer && viewer.id !== profile.id && (
            <form action={startConversation}>
              <input type="hidden" name="userId" value={profile.id} />
              <button type="submit" className="rounded-full border border-line px-4 py-1.5 text-sm font-medium text-[#cdcdd4] hover:border-accent/50 hover:text-accent-bright">
                Message
              </button>
            </form>
          )}
          <FollowControl targetType="user" targetId={profile.id} />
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
        <Stat label="Followers" value={stats.followers.toLocaleString()} />
        <Stat label="Following" value={stats.following.toLocaleString()} />
        {stats.articles > 0 && <Stat label="Articles" value={stats.articles.toLocaleString()} />}
        <Stat label="Comments" value={stats.comments.toLocaleString()} />
        <Stat label="Spotlight" value={profile.spotlight.toLocaleString()} />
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

      <section className="mt-6">
        <div className="flex gap-1 border-b border-line text-sm">
          {(["posts", "replies", "media", "likes"] as PostTab[]).map((t) => (
            <Link
              key={t}
              href={tabHref(t)}
              className={`-mb-px border-b-2 px-4 py-2 font-medium capitalize transition ${
                tab === t ? "border-accent text-snow" : "border-transparent text-muted hover:text-snow"
              }`}
            >
              {t}
            </Link>
          ))}
        </div>
        {posts.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">Nothing here yet.</p>
        ) : (
          <div className="mt-3 overflow-hidden rounded-2xl border border-line bg-panel/40">
            {posts.map((p) => (
              <PostCard key={p.id} post={p} signedIn={Boolean(viewer)} canDelete={p.author_id === viewer?.id} />
            ))}
          </div>
        )}
      </section>

      {lists.length > 0 && (
        <section className="mt-4">
          <SectionHeader title="Lists" />
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {lists.map((l) => (
              <li key={l.id}>
                <Link
                  href={`/list/${l.id}`}
                  className="flex items-center justify-between rounded-xl border border-line bg-panel p-4 transition hover:border-accent/40"
                >
                  <span className="font-display font-semibold text-snow">{l.title}</span>
                  <span className="text-sm text-muted">{l.count}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {ratings.length > 0 && (
        <section className="mt-4">
          <SectionHeader title="Ratings" />
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {ratings.map((t) => (
              <li key={t.id}>
                <Link href={`/title/${t.slug}`} className="group block">
                  <Poster title={t} />
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <ScoreBadge score={t.score} size="sm" />
                    <span className="truncate text-xs text-muted group-hover:text-accent-bright">{t.name}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {watched.length > 0 && (
        <section className="mt-4">
          <SectionHeader title="Watched" />
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {watched.map((t) => (
              <li key={t.id}>
                <Link href={`/title/${t.slug}`} className="group block">
                  <Poster title={t} />
                  <p className="mt-1.5 truncate text-xs text-muted group-hover:text-accent-bright">{t.name}</p>
                </Link>
              </li>
            ))}
          </ul>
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

function Poster({ title }: { title: TitleEntity }) {
  return (
    <div className="relative aspect-[2/3] w-full overflow-hidden rounded-lg border border-line bg-faint">
      {title.poster_url && (
        <Image src={title.poster_url} alt={title.name} fill sizes="120px" className="object-cover" />
      )}
    </div>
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
