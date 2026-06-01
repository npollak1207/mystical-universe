import { Suspense } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { getTitleBySlug, getArticlesByTitle } from "@/lib/queries";
import { ArticleCard } from "@/components/article-card";
import { YoutubeEmbed } from "@/components/youtube-embed";
import { FollowControl } from "@/components/follow-control";
import { ScoreBadge } from "@/components/review";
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
    <div className="mx-auto max-w-6xl px-4 py-10">
      <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-cloud" />}>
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

  const articles = await getArticlesByTitle(title.id, 30);

  const kicker = KIND_LABEL[title.kind] ?? "Title";
  const year = title.release_date ? new Date(title.release_date).getFullYear() : null;

  // Aggregate review score across all review articles for this title.
  const scores = articles
    .filter((a) => a.kind === "review" && a.review_score != null)
    .map((a) => a.review_score as number);
  const avgScore = scores.length
    ? Math.round((scores.reduce((s, n) => s + n, 0) / scores.length) * 10) / 10
    : null;

  return (
    <>
      <header className="flex flex-col gap-6 border-b border-line pb-8 sm:flex-row">
        <div className="relative aspect-[2/3] w-44 shrink-0 overflow-hidden rounded-2xl bg-cloud">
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
          <p className="kicker text-grape">{kicker}</p>
          <div className="flex flex-wrap items-center gap-4">
            <h1 className="page-title text-ink">{title.name}</h1>
            {avgScore != null && (
              <span className="flex items-center gap-2">
                <ScoreBadge score={avgScore} size="md" />
                <span className="text-xs text-ink-400">
                  avg · {scores.length} review{scores.length === 1 ? "" : "s"}
                </span>
              </span>
            )}
          </div>
          {year !== null && !Number.isNaN(year) && (
            <p className="mt-1 text-ink-400">{year}</p>
          )}
          {title.where_to_watch && (
            <p className="mt-2 text-sm text-ink-700">
              <span className="font-semibold text-ink">Where to watch:</span> {title.where_to_watch}
            </p>
          )}
          {title.synopsis && (
            <p className="mt-4 max-w-2xl text-ink-700">{title.synopsis}</p>
          )}
          <div className="mt-4">
            <Suspense fallback={null}>
              <FollowControl
                targetType="title"
                targetId={title.id}
                size="sm"
                labels={{ follow: "+ Watchlist", following: "On watchlist" }}
              />
            </Suspense>
          </div>
        </div>
      </header>

      {title.trailer_youtube_id && (
        <section>
          <h2 className="section-title mb-5 mt-12 flex items-center gap-2.5 text-ink">
            <span className="reel-accent" aria-hidden />{" "}
            Trailer
          </h2>
          <YoutubeEmbed
            videoId={title.trailer_youtube_id}
            title={`${title.name} trailer`}
          />
        </section>
      )}

      <section>
        <h2 className="mb-5 mt-12 flex items-center gap-2.5 font-display text-2xl font-bold text-ink">
          <span className="inline-block h-5 w-1.5 rounded-full bg-[image:var(--brand-gradient)]" />{" "}
          Coverage
        </h2>
        {articles.length === 0 ? (
          <p className="text-ink-400">No articles about this title yet.</p>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {articles.map((a) => (
              <ArticleCard key={a.id} article={a} />
            ))}
          </div>
        )}
      </section>
    </>
  );
}
