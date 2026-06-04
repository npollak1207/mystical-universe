import { Suspense, type ReactNode } from "react";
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
  type AuthoredComment,
} from "@/lib/queries";
import {
  getUserLists,
  getWatchedTitles,
  getUserRatings,
  getUserPosts,
  getUserReplies,
  getUserMedia,
  getUserLikedPosts,
  getFavoriteTitles,
  getTitleTaste,
  isFollowing,
  type ListWithCount,
} from "@/lib/social";
import { getCurrentProfile } from "@/lib/dal";
import { startConversation } from "@/lib/actions/messages";
import { toggleFavoriteTitle } from "@/lib/actions/favorites";
import { ArticleCard } from "@/components/article-card";
import { Avatar } from "@/components/avatar";
import { SectionHeader } from "@/components/ui/section-header";
import { FollowControl } from "@/components/follow-control";
import { ShareButton } from "@/components/share-button";
import { ScoreBadge } from "@/components/review";
import { PostCard } from "@/components/post-card";
import { Star } from "@/components/icons";
import { badgesFor } from "@/lib/badges";
import type { TitleEntity, PostWithContext, ArticleWithRelations } from "@/lib/database.types";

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
type View = "overview" | "films" | "posts" | "articles" | "lists";
const VIEWS: View[] = ["overview", "films", "posts", "articles", "lists"];
const POST_TABS: PostTab[] = ["posts", "replies", "media", "likes"];

export default function ProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ tab?: string; view?: string }>;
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
  searchParams: Promise<{ tab?: string; view?: string }>;
}) {
  const profile = await getPublicProfile(username);
  if (!profile) notFound();

  const sp = await searchParams;
  const view = (VIEWS.includes(sp.view as View) ? sp.view : "overview") as View;
  const tab = (POST_TABS.includes(sp.tab as PostTab) ? sp.tab : "posts") as PostTab;
  const viewer = await getCurrentProfile();
  const isOwner = viewer?.id === profile.id;
  const viewerId = viewer?.id ?? null;

  const [stats, taste, favorites, lists, followsYou] = await Promise.all([
    getProfileStats(profile.id, username),
    getTitleTaste(profile.id),
    getFavoriteTitles(profile.id),
    getUserLists(profile.id),
    viewer && !isOwner ? isFollowing(profile.id, "user", viewer.id) : Promise.resolve(false),
  ]);
  const favoriteIds = new Set(favorites.map((f) => f.id));
  const badges = badgesFor(profile, stats);

  const base = `/author/${username}`;
  const viewHref = (v: View) => (v === "overview" ? base : `${base}?view=${v}`);
  const tabHref = (t: PostTab) => `${base}?view=posts${t === "posts" ? "" : `&tab=${t}`}`;

  // View-specific data — only fetched for the active tab.
  let content: ReactNode;
  if (view === "films") {
    const [ratings, watched] = await Promise.all([
      getUserRatings(profile.id, 24),
      getWatchedTitles(profile.id, 24),
    ]);
    content = (
      <div className="space-y-6">
        {favorites.length > 0 && <FavoritesRow favorites={favorites} />}
        {isOwner && (
          <p className="text-xs text-muted">Tap the ☆ on any title below to pin it to your favorites.</p>
        )}
        {ratings.length > 0 && (
          <section>
            <SectionHeader title="Ratings" />
            <TitleGrid items={ratings} owner={isOwner} favoriteIds={favoriteIds} />
          </section>
        )}
        {watched.length > 0 && (
          <section>
            <SectionHeader title="Watched" />
            <TitleGrid items={watched} owner={isOwner} favoriteIds={favoriteIds} />
          </section>
        )}
        {ratings.length === 0 && watched.length === 0 && <Empty>No films yet.</Empty>}
      </div>
    );
  } else if (view === "posts") {
    const fetcher =
      tab === "replies" ? getUserReplies : tab === "media" ? getUserMedia : tab === "likes" ? getUserLikedPosts : getUserPosts;
    const [posts, comments] = await Promise.all([
      fetcher(profile.id, viewerId, 20),
      getCommentsByAuthor(profile.id, username, 15),
    ]);
    content = (
      <div className="space-y-6">
        <div>
          <nav className="flex gap-1 border-b border-line text-sm">
            {POST_TABS.map((t) => (
              <Link key={t} href={tabHref(t)} className={subTabCls(tab === t)}>
                {t}
              </Link>
            ))}
          </nav>
          <div className="mt-3">
            <PostStream posts={posts} viewerId={viewerId} />
          </div>
        </div>
        <section>
          <SectionHeader title="Recent comments" />
          <CommentsList comments={comments} />
        </section>
      </div>
    );
  } else if (view === "articles") {
    const articles = await getArticlesByAuthor(username, 24);
    content = <ArticleGrid articles={articles} />;
  } else if (view === "lists") {
    content = <ListsGrid lists={lists} />;
  } else {
    const [recentRatings, recentWatched, recentPosts, recentArticles] = await Promise.all([
      getUserRatings(profile.id, 6),
      getWatchedTitles(profile.id, 6),
      getUserPosts(profile.id, viewerId, 5),
      getArticlesByAuthor(username, 3),
    ]);
    content = (
      <div className="space-y-6">
        {favorites.length > 0 && <FavoritesRow favorites={favorites} />}
        {recentArticles.length > 0 && (
          <section>
            <SectionHeader title="Articles" href={viewHref("articles")} />
            <ArticleGrid articles={recentArticles} />
          </section>
        )}
        {recentRatings.length > 0 && (
          <section>
            <SectionHeader title="Recent ratings" href={viewHref("films")} />
            <TitleGrid items={recentRatings} />
          </section>
        )}
        {recentWatched.length > 0 && (
          <section>
            <SectionHeader title="Watched" href={viewHref("films")} />
            <TitleGrid items={recentWatched} />
          </section>
        )}
        <section>
          <SectionHeader title="Latest posts" href={viewHref("posts")} />
          <PostStream posts={recentPosts} viewerId={viewerId} />
        </section>
      </div>
    );
  }

  return (
    <>
      {/* Banner */}
      <div className="relative -mx-4 h-40 overflow-hidden bg-[image:var(--brand-gradient)] sm:-mx-6 sm:h-56">
        {profile.banner_url && (
          <Image src={profile.banner_url} alt="" fill sizes="100vw" className="object-cover" priority />
        )}
      </div>

      <header className="relative z-10 -mt-12 flex flex-col gap-4 sm:-mt-14 sm:flex-row sm:items-end">
        <span className="w-fit self-start rounded-full ring-4 ring-night sm:self-auto">
          <Avatar name={profile.display_name} src={profile.avatar_url} size={96} />
        </span>
        <div className="pb-1">
          <div className="flex items-center gap-2">
            <h1 className="page-title text-snow">{profile.display_name}</h1>
            {followsYou && (
              <span className="rounded-full border border-line px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wide text-muted">
                Follows you
              </span>
            )}
          </div>
          <p className="text-sm text-muted">@{profile.username}</p>
        </div>
        <div className="flex items-center gap-2 pb-1.5 sm:ml-auto">
          {viewer && !isOwner && (
            <form action={startConversation}>
              <input type="hidden" name="userId" value={profile.id} />
              <button type="submit" className="rounded-full border border-line px-4 py-1.5 text-sm font-medium text-[#cdcdd4] hover:border-accent/50 hover:text-accent-bright">
                Message
              </button>
            </form>
          )}
          <ShareButton />
          {!isOwner && <FollowControl targetType="user" targetId={profile.id} />}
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

      <p className="mt-3 text-sm text-muted">
        Joined {format(new Date(profile.created_at), "MMMM yyyy")}
        {taste.avgScore != null && (
          <>
            {" · "}Avg <span className="font-semibold text-snow">★ {taste.avgScore}</span>
          </>
        )}
      </p>

      <div className="mt-4 flex flex-wrap gap-x-7 gap-y-2 border-y border-line py-4 text-sm">
        <StatLink href={`${base}/followers`} label="Followers" value={stats.followers} />
        <StatLink href={`${base}/following`} label="Following" value={stats.following} />
        {taste.watched > 0 && <Stat label="Watched" value={taste.watched} />}
        {taste.rated > 0 && <Stat label="Rated" value={taste.rated} />}
        {lists.length > 0 && <StatLink href={viewHref("lists")} label="Lists" value={lists.length} />}
        {stats.articles > 0 && <StatLink href={viewHref("articles")} label="Articles" value={stats.articles} />}
        <Stat label="Spotlight" value={profile.spotlight} />
      </div>

      {taste.topGenres.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">Loves</span>
          {taste.topGenres.map((g) => (
            <span key={g} className="rounded-full border border-line px-2.5 py-0.5 text-xs text-[#cdcdd4]">
              {g}
            </span>
          ))}
        </div>
      )}

      {/* Top-level tabs */}
      <nav className="mt-6 flex gap-1 overflow-x-auto border-b border-line text-sm">
        {VIEWS.map((v) => {
          if (v === "articles" && stats.articles === 0) return null;
          if (v === "lists" && lists.length === 0) return null;
          return (
            <Link key={v} href={viewHref(v)} className={tabCls(view === v)}>
              {v}
            </Link>
          );
        })}
      </nav>

      <div className="mt-5">{content}</div>
    </>
  );
}

// ----- View pieces ---------------------------------------------------------

function tabCls(activeTab: boolean) {
  return `-mb-px border-b-2 px-4 py-2 font-medium capitalize transition ${
    activeTab ? "border-accent text-snow" : "border-transparent text-muted hover:text-snow"
  }`;
}
const subTabCls = tabCls;

function Empty({ children }: { children: ReactNode }) {
  return <p className="py-8 text-center text-sm text-muted">{children}</p>;
}

function FavoritesRow({ favorites }: { favorites: TitleEntity[] }) {
  return (
    <section>
      <SectionHeader title="Favorites" />
      <ul className="grid grid-cols-4 gap-3 sm:grid-cols-6 lg:grid-cols-8">
        {favorites.map((t) => (
          <li key={t.id}>
            <Link href={`/title/${t.slug}`} className="group block">
              <Poster title={t} />
              <p className="mt-1 truncate text-xs text-muted group-hover:text-accent-bright">{t.name}</p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function TitleGrid({
  items,
  owner,
  favoriteIds,
}: {
  items: (TitleEntity & { score?: number })[];
  owner?: boolean;
  favoriteIds?: Set<string>;
}) {
  return (
    <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
      {items.map((t) => (
        <li key={t.id} className="relative">
          <Link href={`/title/${t.slug}`} className="group block">
            <Poster title={t} />
            <div className="mt-1.5 flex items-center gap-1.5">
              {t.score != null && <ScoreBadge score={t.score} size="sm" />}
              <span className="truncate text-xs text-muted group-hover:text-accent-bright">{t.name}</span>
            </div>
          </Link>
          {owner && <FavStar titleId={t.id} on={Boolean(favoriteIds?.has(t.id))} />}
        </li>
      ))}
    </ul>
  );
}

/** Owner-only favorite toggle, overlaid on a poster. Plain form — no client JS. */
function FavStar({ titleId, on }: { titleId: string; on: boolean }) {
  return (
    <form action={toggleFavoriteTitle} className="absolute right-1.5 top-1.5 z-10">
      <input type="hidden" name="titleId" value={titleId} />
      <button
        type="submit"
        aria-label={on ? "Remove from favorites" : "Add to favorites"}
        className={`flex h-7 w-7 items-center justify-center rounded-full border backdrop-blur transition ${
          on ? "border-accent bg-night/70 text-accent-bright" : "border-line bg-night/60 text-muted hover:text-snow"
        }`}
      >
        <Star fill={on} className="h-3.5 w-3.5" />
      </button>
    </form>
  );
}

function PostStream({ posts, viewerId }: { posts: PostWithContext[]; viewerId: string | null }) {
  if (posts.length === 0) return <Empty>Nothing here yet.</Empty>;
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-panel/40">
      {posts.map((p) => (
        <PostCard key={p.id} post={p} signedIn={Boolean(viewerId)} canDelete={p.author_id === viewerId} />
      ))}
    </div>
  );
}

function ArticleGrid({ articles }: { articles: ArticleWithRelations[] }) {
  if (articles.length === 0) return <Empty>No articles yet.</Empty>;
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {articles.map((a) => (
        <ArticleCard key={a.id} article={a} />
      ))}
    </div>
  );
}

function ListsGrid({ lists }: { lists: ListWithCount[] }) {
  if (lists.length === 0) return <Empty>No lists yet.</Empty>;
  return (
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
  );
}

function CommentsList({ comments }: { comments: AuthoredComment[] }) {
  if (comments.length === 0) return <Empty>No comments yet.</Empty>;
  return (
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

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <span className="font-display font-bold text-snow">{value.toLocaleString()}</span>
      <span className="text-muted">{label}</span>
    </div>
  );
}

function StatLink({ href, label, value }: { href: string; label: string; value: number }) {
  return (
    <Link href={href} className="group flex items-baseline gap-1.5">
      <span className="font-display font-bold text-snow">{value.toLocaleString()}</span>
      <span className="text-muted group-hover:text-accent-bright">{label}</span>
    </Link>
  );
}
