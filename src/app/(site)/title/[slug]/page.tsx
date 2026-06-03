import { Suspense } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getTitleBySlug, getArticlesByTitle, getSimilarTitles } from "@/lib/queries";
import { getCurrentProfile } from "@/lib/dal";
import { getTitleRatingSummary, isWatched, getUserLists, getTitlePosts, getTitleRatingHistogram } from "@/lib/social";
import { PostComposer } from "@/components/post-composer";
import { PostCard } from "@/components/post-card";
import { ArticleCard } from "@/components/article-card";
import { YoutubeEmbed } from "@/components/youtube-embed";
import { ScoreBadge } from "@/components/review";
import { SectionHeader } from "@/components/ui/section-header";
import { FollowControl } from "@/components/follow-control";
import { TitleRating } from "@/components/title-rating";
import { AddToList } from "@/components/add-to-list";
import { ShareButtons } from "@/components/share-buttons";
import { SITE_URL } from "@/lib/site";
import type { TitleKind } from "@/lib/database.types";

const KIND_LABEL: Record<TitleKind, string> = {
  movie: "Movie",
  tv: "TV Series",
  other: "Title",
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const title = await getTitleBySlug(slug);
  return { title: title?.name ?? "Title" };
}

export default function TitlePage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <Suspense fallback={<div className="leader h-96 rounded-2xl" />}>
        {params.then(({ slug }) => (
          <TitleView slug={slug} />
        ))}
      </Suspense>
    </div>
  );
}

async function TitleView({ slug }: { slug: string }) {
  const title = await getTitleBySlug(slug);
  if (!title) notFound();

  const profile = await getCurrentProfile();
  const [articles, ratingSummary, watched, lists, posts, histogram, similar] = await Promise.all([
    getArticlesByTitle(title.id, 30),
    getTitleRatingSummary(title.id, profile?.id ?? null),
    isWatched(title.id, profile?.id ?? null),
    profile ? getUserLists(profile.id) : Promise.resolve([]),
    getTitlePosts(title.id, profile?.id ?? null, 30),
    getTitleRatingHistogram(title.id),
    getSimilarTitles(title.kind, title.id, 6),
  ]);
  const maxBucket = Math.max(1, ...histogram);

  const kicker = KIND_LABEL[title.kind] ?? "Title";
  const year = title.release_date ? new Date(title.release_date).getFullYear() : null;

  const scores = articles
    .filter((a) => a.kind === "review" && a.review_score != null)
    .map((a) => a.review_score as number);
  const avgScore = scores.length
    ? Math.round((scores.reduce((s, n) => s + n, 0) / scores.length) * 10) / 10
    : null;

  return (
    <>
      <header className="flex flex-col gap-6 border-b border-line pb-8 sm:flex-row">
        <div className="relative aspect-[2/3] w-44 shrink-0 overflow-hidden rounded-2xl border border-line bg-faint">
          {title.poster_url && (
            <Image
              src={title.poster_url}
              alt={title.name}
              fill
              sizes="176px"
              className="object-cover"
              priority
            />
          )}
        </div>

        <div className="flex flex-1 flex-col justify-center">
          <p className="kicker">{kicker}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-4">
            <h1 className="page-title text-snow">{title.name}</h1>
            {avgScore != null && (
              <span className="flex items-center gap-2">
                <ScoreBadge score={avgScore} size="md" />
                <span className="text-xs text-muted">
                  avg · {scores.length} review{scores.length === 1 ? "" : "s"}
                </span>
              </span>
            )}
          </div>
          {year !== null && !Number.isNaN(year) && <p className="mt-1 text-muted">{year}</p>}
          {title.where_to_watch && (
            <p className="mt-2 text-sm text-[#cdcdd4]">
              <span className="font-semibold text-snow">Where to watch:</span> {title.where_to_watch}
            </p>
          )}
          {title.synopsis && <p className="mt-4 max-w-2xl text-[#cdcdd4]">{title.synopsis}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <FollowControl
              targetType="title"
              targetId={title.id}
              labels={{ follow: "+ Watchlist", following: "On your watchlist" }}
            />
            <AddToList
              titleId={title.id}
              lists={lists.map((l) => ({ id: l.id, title: l.title }))}
              signedIn={Boolean(profile)}
            />
          </div>
        </div>
      </header>

      <section className="max-w-md space-y-3">
        <TitleRating
          titleId={title.id}
          avg={ratingSummary.avg}
          count={ratingSummary.count}
          mine={ratingSummary.mine}
          watched={watched}
          signedIn={Boolean(profile)}
        />
        {ratingSummary.count > 0 && (
          <div className="rounded-2xl border border-line bg-panel p-4">
            <p className="kicker mb-2">Rating distribution</p>
            <div className="flex items-end gap-1" style={{ height: 64 }}>
              {histogram.map((n, i) => (
                <div key={i} className="flex flex-1 flex-col items-center gap-1">
                  <div
                    className="w-full rounded-t bg-accent/60"
                    style={{ height: `${Math.round((n / maxBucket) * 52)}px` }}
                    title={`${i + 1}: ${n}`}
                  />
                  <span className="text-[10px] text-muted">{i + 1}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        <ShareButtons url={`${SITE_URL}/title/${title.slug}`} title={title.name} />
      </section>

      {title.trailer_youtube_id && (
        <section>
          <SectionHeader title="Trailer" />
          <YoutubeEmbed videoId={title.trailer_youtube_id} title={`${title.name} trailer`} />
        </section>
      )}

      <section>
        <SectionHeader title="Coverage" />
        {articles.length === 0 ? (
          <p className="text-muted">No articles about this title yet.</p>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {articles.map((a) => (
              <ArticleCard key={a.id} article={a} />
            ))}
          </div>
        )}
      </section>

      <section>
        <SectionHeader title="Discussion" />
        {profile && (
          <div className="mb-4">
            <PostComposer
              titles={[]}
              attachTitle={{ id: title.id, name: title.name }}
              episodeMode={title.kind === "tv"}
              placeholder={title.kind === "tv" ? `Discuss an episode of ${title.name}… (add S/E)` : `Say something about ${title.name}…`}
            />
          </div>
        )}
        {posts.length === 0 ? (
          <p className="text-muted">No posts yet. {profile ? "Start the conversation." : "Sign in to post."}</p>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-line bg-panel/40">
            {posts.map((p) => (
              <PostCard key={p.id} post={p} signedIn={Boolean(profile)} canDelete={p.author_id === profile?.id} />
            ))}
          </div>
        )}
      </section>

      {similar.length > 0 && (
        <section>
          <SectionHeader title="More like this" />
          <div className="grid grid-cols-3 gap-4 sm:grid-cols-6">
            {similar.map((t) => (
              <Link key={t.id} href={`/title/${t.slug}`} className="group block">
                <div className="relative aspect-[2/3] w-full overflow-hidden rounded-lg border border-line bg-faint">
                  {t.poster_url && <Image src={t.poster_url} alt={t.name} fill sizes="120px" className="object-cover" />}
                </div>
                <p className="mt-1.5 truncate text-xs text-muted group-hover:text-accent-bright">{t.name}</p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
