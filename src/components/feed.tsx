"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { formatDistanceToNowStrict } from "date-fns";
import { PostCard } from "@/components/post-card";
import { Avatar } from "@/components/avatar";
import { ScoreBadge } from "@/components/review";
import { Star } from "@/components/icons";
import { loadMoreFeed } from "@/lib/actions/posts";
import type { FeedItem, ActivityItem } from "@/lib/social";

export function FeedStream({
  initialItems,
  tab,
  signedIn,
  viewerId,
}: {
  initialItems: FeedItem[];
  tab: "following" | "foryou";
  signedIn: boolean;
  viewerId: string | null;
}) {
  // `initialItems` is the live first page from the server — it updates on
  // every refresh (e.g. after you post), so we must NOT freeze it in state.
  // Only the paginated ("load more") items live in state.
  const [extra, setExtra] = useState<FeedItem[]>([]);
  const [exhausted, setExhausted] = useState(false);
  const [pending, startTransition] = useTransition();

  const items = dedupe([...initialItems, ...extra]);
  const canLoadMore = !exhausted && initialItems.length >= 40;

  function loadMore() {
    // Pagination is posts-only and chronological, so page back from the OLDEST
    // post on screen (the ranked "For You" head isn't in time order, so we
    // can't just take the last item — that would skip older posts).
    const posts = items.filter((i) => i.type === "post");
    const cursor = posts.length
      ? posts.reduce((min, p) => (p.at < min ? p.at : min), posts[0].at)
      : items[items.length - 1]?.at;
    if (!cursor) return;
    startTransition(async () => {
      const more = await loadMoreFeed(tab, cursor);
      const fresh = more.filter((m) => !items.some((i) => sameItem(i, m)));
      if (fresh.length === 0) setExhausted(true);
      else setExtra((prev) => [...prev, ...fresh]);
    });
  }

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-line bg-panel p-10 text-center">
        <p className="text-lg text-snow">It&rsquo;s quiet here.</p>
        <p className="mt-1 text-sm text-muted">
          Follow people and titles, or post something to get the conversation going.
        </p>
        <Link href="/titles" className="btn-neon mt-4 inline-block px-5 py-2.5 text-sm">
          Find things to follow
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className="overflow-hidden rounded-2xl border border-line bg-panel/40">
        {items.map((item) => (
          <FeedItemView key={feedKey(item)} item={item} signedIn={signedIn} viewerId={viewerId} />
        ))}
      </div>
      {canLoadMore && (
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={loadMore}
            disabled={pending}
            className="rounded-full border border-line px-6 py-2 text-sm font-medium text-[#cdcdd4] transition hover:border-accent/50 hover:text-accent-bright disabled:opacity-60"
          >
            {pending ? "Loading…" : "Load more"}
          </button>
        </div>
      )}
    </>
  );
}

function feedKey(item: FeedItem): string {
  if (item.type === "post") return `post-${item.post.id}`;
  if (item.type === "article") return `art-${item.article.id}`;
  return `act-${item.activity.id}`;
}

function sameItem(a: FeedItem, b: FeedItem): boolean {
  return feedKey(a) === feedKey(b);
}

function dedupe(items: FeedItem[]): FeedItem[] {
  const seen = new Set<string>();
  return items.filter((i) => {
    const k = feedKey(i);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function FeedItemView({
  item,
  signedIn,
  viewerId,
}: {
  item: FeedItem;
  signedIn: boolean;
  viewerId: string | null;
}) {
  if (item.type === "post") {
    return <PostCard post={item.post} signedIn={signedIn} canDelete={item.post.author_id === viewerId} />;
  }
  if (item.type === "activity") {
    return <ActivityRow a={item.activity} />;
  }
  const a = item.article;
  return (
    <article className="border-b border-line p-4">
      <p className="kicker text-accent-bright">
        {a.kind === "review" ? "Review" : a.kind === "list" ? "Ranked" : "Feature"}
        {a.author ? ` · ${a.author.display_name}` : ""}
      </p>
      <Link href={`/article/${a.slug}`} className="group mt-1 flex gap-4">
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-lg font-bold leading-snug text-snow group-hover:text-accent-bright">
            {a.title}
          </h3>
          {a.dek && <p className="mt-1 line-clamp-2 text-sm text-muted">{a.dek}</p>}
          <p className="mt-2 flex items-center gap-2 text-xs text-muted">
            {a.kind === "review" && a.review_score != null && <ScoreBadge score={a.review_score} size="sm" />}
            <span>{a.reading_minutes} min read</span>
            {a.linkedTitle && <span>· {a.linkedTitle.name}</span>}
          </p>
        </div>
        {a.hero_image_url && (
          <Image
            src={a.hero_image_url}
            alt={a.title}
            width={112}
            height={80}
            sizes="112px"
            className="h-20 w-28 flex-none rounded-lg border border-line object-cover"
          />
        )}
      </Link>
    </article>
  );
}

function ActivityRow({ a }: { a: ActivityItem }) {
  const when = formatDistanceToNowStrict(new Date(a.created_at), { addSuffix: false });
  return (
    <div className="flex items-center gap-3 border-b border-line px-4 py-3 text-sm">
      <Link href={`/author/${a.actor.username}`} className="flex-none">
        <Avatar name={a.actor.display_name} src={a.actor.avatar_url} size={28} />
      </Link>
      <p className="min-w-0 flex-1 text-muted">
        <Link href={`/author/${a.actor.username}`} className="font-medium text-snow hover:underline">
          {a.actor.display_name}
        </Link>{" "}
        {a.kind === "rated" && a.title && (
          <>
            rated{" "}
            <Link href={`/title/${a.title.slug}`} className="text-accent-bright hover:underline">{a.title.name}</Link>
            {typeof a.score === "number" && (
              <span className="inline-flex items-center gap-0.5 text-snow">
                <Star className="h-3.5 w-3.5" fill /> {a.score}
              </span>
            )}
          </>
        )}
        {a.kind === "watched" && a.title && (
          <>
            watched{" "}
            <Link href={`/title/${a.title.slug}`} className="text-accent-bright hover:underline">{a.title.name}</Link>
          </>
        )}
        {a.kind === "listed" && (
          <>
            created a list{" "}
            <Link href={`/list/${a.listId}`} className="text-accent-bright hover:underline">{a.listTitle}</Link>
          </>
        )}
        <span className="text-muted"> · {when}</span>
      </p>
    </div>
  );
}
