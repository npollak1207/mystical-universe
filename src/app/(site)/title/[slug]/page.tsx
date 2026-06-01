import { Suspense } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { getTitleBySlug, getArticlesByTitle } from "@/lib/queries";
import { ArticleCard } from "@/components/article-card";
import { YoutubeEmbed } from "@/components/youtube-embed";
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
          <h1 className="font-display text-3xl font-bold text-ink sm:text-4xl">{title.name}</h1>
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
        </div>
      </header>

      {title.trailer_youtube_id && (
        <section>
          <h2 className="mb-5 mt-12 flex items-center gap-2.5 font-display text-2xl font-bold text-ink">
            <span className="inline-block h-5 w-1.5 rounded-full bg-[image:var(--brand-gradient)]" />{" "}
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
