import { Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { format } from "date-fns";
import { getArticleBySlug, getRelatedArticles, getAdjacentArticles } from "@/lib/queries";
import { Markdown, TableOfContents } from "@/components/markdown";
import { parseTheme, themeStyle, themeWidthClass, themeFontClass } from "@/lib/article-theme";
import { ArticleCard } from "@/components/article-card";
import { ShareButtons } from "@/components/share-buttons";
import { YoutubeEmbed } from "@/components/youtube-embed";
import { ViewTracker } from "@/components/view-tracker";
import { BookmarkControl } from "@/components/bookmark-control";
import { CommentSection } from "@/components/comment-section";
import { CommentRealtime } from "@/components/comment-realtime";
import { ReactionControl } from "@/components/reaction-control";
import { ReportArticleButton } from "@/components/report-article";
import { PostComposerLazy } from "@/components/post-composer-lazy";
import { getCurrentProfile } from "@/lib/dal";
import { JsonLd } from "@/components/json-ld";
import { ReadingProgress } from "@/components/reading-progress";
import { VerdictBox } from "@/components/review";
import { Avatar } from "@/components/avatar";
import { SectionHeader } from "@/components/ui/section-header";
import { SITE_URL, SITE_NAME } from "@/lib/site";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = await getArticleBySlug(slug);
  if (!article) return { title: "Not found" };
  // Description prefers the explicit SEO meta, falling back to the standfirst.
  const description = article.meta_description ?? article.dek ?? undefined;
  // Social image: an explicit override wins; otherwise the colocated
  // `opengraph-image.tsx` branded card is used (so we leave images unset).
  const ogImages = article.og_image_url ? [article.og_image_url] : undefined;
  return {
    title: article.title,
    description,
    alternates: { canonical: `/article/${article.slug}` },
    openGraph: {
      title: article.title,
      description,
      type: "article",
      publishedTime: article.published_at ?? undefined,
      authors: [article.author.display_name],
      ...(ogImages ? { images: ogImages } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: article.title,
      description,
      ...(ogImages ? { images: ogImages } : {}),
    },
  };
}

export default function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    // Cached article shell — renders instantly from cache on navigation. The
    // <article> wrapper (with its theme-driven width/accent/font) lives inside
    // ArticleBody since it needs the fetched article's theme.
    <Suspense fallback={<div className="mx-auto max-w-3xl px-4 py-10 sm:px-6"><ReaderSkeleton /></div>}>
      {params.then(({ slug }) => (
        <ArticleBody slug={slug} />
      ))}
    </Suspense>
  );
}

function ReaderSkeleton() {
  return (
    <div className="space-y-4">
      <div className="leader h-5 w-40 rounded" />
      <div className="leader h-12 w-full rounded" />
      <div className="leader h-12 w-3/4 rounded" />
      <div className="leader mt-4 aspect-[16/9] w-full rounded-2xl" />
    </div>
  );
}

async function ArticleBody({ slug }: { slug: string }) {
  const article = await getArticleBySlug(slug);
  if (!article) notFound();

  const url = `${SITE_URL}/article/${article.slug}`;
  const image = article.hero_image_url ?? `${url}/opengraph-image`;
  const theme = parseTheme(article.theme);
  const heroClass =
    theme.hero === "full"
      ? "relative my-7 -mx-4 aspect-[21/9] overflow-hidden border-y border-line sm:-mx-6"
      : "relative my-7 aspect-[16/9] overflow-hidden rounded-2xl border border-line";

  return (
    <article
      className={`mx-auto px-4 py-10 sm:px-6 ${themeWidthClass(theme)} ${themeFontClass(theme)}`}
      style={themeStyle(theme)}
    >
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
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <p className="kicker">
            {article.kind === "review" ? "Review" : article.kind === "list" ? "Ranked" : "Feature"}
            {article.category && (
              <>
                {" · "}
                <Link href={`/category/${article.category.slug}`} className="hover:text-accent">
                  {article.category.name}
                </Link>
              </>
            )}
          </p>
          {article.linkedTitle && (
            <Link
              href={`/title/${article.linkedTitle.slug}`}
              className="rounded-md bg-accent-soft px-2 py-0.5 text-xs font-bold text-accent-bright transition hover:text-accent"
            >
              {article.linkedTitle.name}
            </Link>
          )}
        </div>

        <h1 className="mt-3 font-display text-[2rem] font-black leading-[1.04] tracking-[-0.025em] text-snow sm:text-[2.7rem]">
          {article.title}
        </h1>
        {article.dek && <p className="mt-4 text-xl leading-relaxed text-[#cdcdd4]">{article.dek}</p>}

        <div className="mt-6 flex items-center justify-between border-b border-line pb-5">
          <Link href={`/author/${article.author.username}`} className="flex items-center gap-3">
            <Avatar name={article.author.display_name} src={article.author.avatar_url} size={42} />
            <span>
              <span className="block font-display text-sm font-bold text-snow">
                {article.author.display_name}
              </span>
              <span className="block text-xs text-muted">
                {article.published_at && `${format(new Date(article.published_at), "MMMM d, yyyy")} · `}
                {article.reading_minutes} min read
              </span>
            </span>
          </Link>
          <BookmarkControl articleId={article.id} />
        </div>
      </header>

      {article.hero_image_url && !article.youtube_video_id && (
        <div className={heroClass}>
          <Image
            src={article.hero_image_url}
            alt={article.title}
            fill
            sizes="(max-width: 768px) 100vw, 768px"
            className="object-cover"
            priority
          />
          {theme.hero === "gradient" && <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />}
        </div>
      )}

      {article.youtube_video_id && (
        <YoutubeEmbed videoId={article.youtube_video_id} title={article.title} />
      )}

      <VerdictBox article={article} />
      <TableOfContents content={article.body} />

      <Markdown
        content={article.body}
        numbered={article.kind === "list"}
        dropcap={theme.dropcap ?? article.kind === "standard"}
      />

      {article.tags.length > 0 && (
        <div className="mt-8 flex flex-wrap gap-2">
          {article.tags.map((t) => (
            <Link
              key={t.id}
              href={`/tag/${t.slug}`}
              className="rounded-full border border-line bg-panel px-3.5 py-1.5 text-xs font-semibold text-muted transition hover:border-accent hover:text-accent-bright"
            >
              #{t.name}
            </Link>
          ))}
        </div>
      )}

      <div className="mt-8 flex flex-col gap-4 border-y border-line py-4 sm:flex-row sm:items-center sm:justify-between">
        {/* Reactions are per-viewer (dynamic) — stream behind a boundary. */}
        <Suspense fallback={<div className="h-9" />}>
          <ReactionControl articleId={article.id} />
        </Suspense>
        <ShareButtons url={url} title={article.title} />
      </div>

      <div className="mt-2 text-right">
        <Suspense fallback={null}>
          <ReportGate articleId={article.id} authorId={article.author.id} />
        </Suspense>
      </div>

      <Suspense fallback={null}>
        <ShareArticleGate articleId={article.id} articleTitle={article.title} />
      </Suspense>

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
      <CommentRealtime articleId={article.id} />
      <Suspense fallback={<p className="mt-12 text-sm text-muted">Loading discussion…</p>}>
        <CommentSection articleId={article.id} />
      </Suspense>
    </article>
  );
}

/** Shows a Report control to signed-in readers who aren't the author. */
async function ReportGate({ articleId, authorId }: { articleId: string; authorId: string }) {
  const profile = await getCurrentProfile();
  if (!profile || profile.id === authorId) return null;
  return <ReportArticleButton articleId={articleId} />;
}

/** "Share to your feed" composer — posts to the feed with this article attached. */
async function ShareArticleGate({ articleId, articleTitle }: { articleId: string; articleTitle: string }) {
  const profile = await getCurrentProfile();
  if (!profile) return null;
  return (
    <div className="mt-8">
      <h2 className="mb-2 font-display text-sm font-bold uppercase tracking-wide text-muted">
        Share to your feed
      </h2>
      <PostComposerLazy
        titles={[]}
        attachArticle={{ id: articleId, title: articleTitle }}
        placeholder="Add your take…"
      />
    </div>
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
          <span className="kicker">← Previous</span>
          <span className="font-display font-bold text-snow transition group-hover:text-accent-bright">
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
          <span className="kicker">Next →</span>
          <span className="font-display font-bold text-snow transition group-hover:text-accent-bright">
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
      <SectionHeader title="Keep reading" className="mt-0" />
      <div className="grid gap-5 sm:grid-cols-3">
        {related.map((a) => (
          <ArticleCard key={a.id} article={a} />
        ))}
      </div>
    </section>
  );
}
