import { Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { format } from "date-fns";
import { getArticleBySlug, getRelatedArticles, getAdjacentArticles } from "@/lib/queries";
import { Markdown, TableOfContents } from "@/components/markdown";
import { ArticleCard } from "@/components/article-card";
import { ShareButtons } from "@/components/share-buttons";
import { YoutubeEmbed } from "@/components/youtube-embed";
import { ViewTracker } from "@/components/view-tracker";
import { BookmarkControl } from "@/components/bookmark-control";
import { CommentSection } from "@/components/comment-section";
import { JsonLd } from "@/components/json-ld";
import { ReadingProgress } from "@/components/reading-progress";
import { VerdictBox, ScoreBadge } from "@/components/review";
import { SITE_URL, SITE_NAME } from "@/lib/site";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = await getArticleBySlug(slug);
  if (!article) return { title: "Not found" };
  // Note: the social image comes from the colocated `opengraph-image.tsx`
  // (a branded card) — we deliberately don't set openGraph.images here so it
  // isn't overridden.
  return {
    title: article.title,
    description: article.dek ?? undefined,
    alternates: { canonical: `/article/${article.slug}` },
    openGraph: {
      title: article.title,
      description: article.dek ?? undefined,
      type: "article",
      publishedTime: article.published_at ?? undefined,
      authors: [article.author.display_name],
    },
    twitter: {
      card: "summary_large_image",
      title: article.title,
      description: article.dek ?? undefined,
    },
  };
}

export default function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <article className="mx-auto max-w-3xl px-4 py-10">
      {/* Cached article shell — renders instantly from cache on navigation. */}
      <Suspense fallback={<ArticleSkeleton />}>
        {params.then(({ slug }) => (
          <ArticleBody slug={slug} />
        ))}
      </Suspense>
    </article>
  );
}

async function ArticleBody({ slug }: { slug: string }) {
  const article = await getArticleBySlug(slug);
  if (!article) notFound();

  const url = `${SITE_URL}/article/${article.slug}`;
  const image = article.hero_image_url ?? `${url}/opengraph-image`;

  return (
    <>
      <ReadingProgress />
      <ViewTracker slug={slug} />

      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "NewsArticle",
          headline: article.title,
          description: article.dek ?? undefined,
          image: [image],
          datePublished: article.published_at ?? undefined,
          dateModified: article.updated_at ?? article.published_at ?? undefined,
          author: {
            "@type": "Person",
            name: article.author.display_name,
            url: `${SITE_URL}/author/${article.author.username}`,
          },
          publisher: {
            "@type": "Organization",
            name: SITE_NAME,
            logo: { "@type": "ImageObject", url: `${SITE_URL}/icon-512.png` },
          },
          mainEntityOfPage: url,
        }}
      />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
            ...(article.category
              ? [
                  {
                    "@type": "ListItem",
                    position: 2,
                    name: article.category.name,
                    item: `${SITE_URL}/category/${article.category.slug}`,
                  },
                ]
              : []),
            {
              "@type": "ListItem",
              position: article.category ? 3 : 2,
              name: article.title,
              item: url,
            },
          ],
        }}
      />

      <header>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {article.category && (
            <Link
              href={`/category/${article.category.slug}`}
              className="rounded-full px-2.5 py-0.5 font-medium"
              style={{
                color: article.category.accent_color,
                backgroundColor: `${article.category.accent_color}1a`,
              }}
            >
              {article.category.name}
            </Link>
          )}
          {article.linkedTitle && (
            <Link
              href={`/title/${article.linkedTitle.slug}`}
              className="rounded-full bg-grape/10 px-2.5 py-0.5 font-medium text-grape transition hover:bg-grape/20"
            >
              {article.linkedTitle.name}
            </Link>
          )}
          {article.kind === "review" && <span className="kicker text-magenta">Review</span>}
          <span className="text-ink-400">{article.reading_minutes} min read</span>
          {article.kind === "review" && article.review_score != null && (
            <ScoreBadge score={article.review_score} size="sm" />
          )}
        </div>

        <h1 className="mt-3 font-display text-3xl font-bold leading-tight text-ink sm:text-4xl">
          {article.title}
        </h1>
        {article.dek && <p className="mt-3 text-lg text-ink-400">{article.dek}</p>}

        <div className="mt-5 flex items-center justify-between border-y border-line py-3">
          <Link href={`/author/${article.author.username}`} className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-grape/10 text-grape">
              {article.author.display_name.charAt(0).toUpperCase()}
            </span>
            <span>
              <span className="block text-sm font-medium text-ink">
                {article.author.display_name}
              </span>
              {article.published_at && (
                <span className="block text-xs text-ink-400">
                  {format(new Date(article.published_at), "MMMM d, yyyy")}
                </span>
              )}
            </span>
          </Link>
          <BookmarkControl articleId={article.id} />
        </div>
      </header>

      {article.hero_image_url && !article.youtube_video_id && (
        <div className="relative my-6 aspect-[16/9] overflow-hidden rounded-2xl border border-line">
          <Image
            src={article.hero_image_url}
            alt=""
            fill
            sizes="(max-width: 768px) 100vw, 768px"
            className="object-cover"
            priority
          />
        </div>
      )}

      {article.youtube_video_id && (
        <YoutubeEmbed videoId={article.youtube_video_id} title={article.title} />
      )}

      <VerdictBox article={article} />
      <TableOfContents content={article.body} />

      <Markdown content={article.body} numbered={article.kind === "list"} />

      {article.tags.length > 0 && (
        <div className="mt-8 flex flex-wrap gap-2">
          {article.tags.map((t) => (
            <Link
              key={t.id}
              href={`/tag/${t.slug}`}
              className="rounded-full border border-line px-3 py-1 text-xs text-ink-400 hover:border-grape/50 hover:text-grape"
            >
              #{t.name}
            </Link>
          ))}
        </div>
      )}

      <div className="mt-8 border-y border-line py-4">
        <ShareButtons url={url} title={article.title} />
      </div>

      {article.published_at && (
        <Suspense fallback={null}>
          <AdjacentNav publishedAt={article.published_at} />
        </Suspense>
      )}

      {/* Related stories (same category) stream in behind their own boundary. */}
      <Suspense fallback={null}>
        <RelatedArticles slug={article.slug} categoryId={article.category_id} />
      </Suspense>

      {/* Dynamic, per-request comments stream in behind their own boundary. */}
      <Suspense fallback={<p className="mt-12 text-sm text-ink-400">Loading discussion…</p>}>
        <CommentSection articleId={article.id} />
      </Suspense>
    </>
  );
}

async function AdjacentNav({ publishedAt }: { publishedAt: string }) {
  const { prev, next } = await getAdjacentArticles(publishedAt);
  if (!prev && !next) return null;
  return (
    <nav className="mt-8 grid gap-3 sm:grid-cols-2">
      {prev ? (
        <Link
          href={`/article/${prev.slug}`}
          className="card group flex flex-col gap-1 p-4 sm:items-start"
        >
          <span className="kicker text-ink-400">← Previous</span>
          <span className="font-display font-semibold text-ink transition group-hover:text-grape">
            {prev.title}
          </span>
        </Link>
      ) : (
        <span />
      )}
      {next && (
        <Link
          href={`/article/${next.slug}`}
          className="card group flex flex-col gap-1 p-4 sm:items-end sm:text-right"
        >
          <span className="kicker text-ink-400">Next →</span>
          <span className="font-display font-semibold text-ink transition group-hover:text-grape">
            {next.title}
          </span>
        </Link>
      )}
    </nav>
  );
}

async function RelatedArticles({
  slug,
  categoryId,
}: {
  slug: string;
  categoryId: string | null;
}) {
  const related = await getRelatedArticles(slug, categoryId, 3);
  if (related.length === 0) return null;
  return (
    <section className="mt-14">
      <h2 className="mb-5 flex items-center gap-2.5 font-display text-2xl font-bold text-ink">
        <span className="inline-block h-5 w-1.5 rounded-full bg-[image:var(--brand-gradient)]" />
        Keep reading
      </h2>
      <div className="grid gap-5 sm:grid-cols-3">
        {related.map((a) => (
          <ArticleCard key={a.id} article={a} />
        ))}
      </div>
    </section>
  );
}

function ArticleSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="h-6 w-24 rounded-full bg-cloud" />
      <div className="mt-4 h-10 w-3/4 rounded bg-cloud" />
      <div className="mt-3 h-5 w-1/2 rounded bg-cloud" />
      <div className="mt-6 aspect-[16/9] rounded-2xl bg-cloud" />
      <div className="mt-6 space-y-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-4 w-full rounded bg-cloud" />
        ))}
      </div>
    </div>
  );
}
