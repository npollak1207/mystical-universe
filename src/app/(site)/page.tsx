import { Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  getFeaturedArticles,
  getLatestArticles,
  getCategories,
  getTrendingArticles,
  getCollections,
} from "@/lib/queries";
import { ArticleCard, FeatureCard } from "@/components/article-card";
import { LatestVideos } from "@/components/latest-videos";
import { CountdownLeader } from "@/components/countdown-leader";
import { TiltCard } from "@/components/tilt-card";
import type { ArticleWithRelations } from "@/lib/database.types";

export default function HomePage() {
  return (
    <div>
      <section className="spotlight cinema-hero border-b border-line">
        <div className="relative z-10 mx-auto max-w-6xl px-4 py-16 sm:py-20">
          <span className="marquee-badge">
            <span className="bulbs" aria-hidden>
              <i /><i /><i />
            </span>
            Now Showing
          </span>
          <h1 className="hero-title mt-5 max-w-4xl text-ink">
            Every theory, every frame, every{" "}
            <span className="brand-text ink-underline">mystery on screen.</span>
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-ink-700">
            Reviews, explainers, and deep dives on the movies and shows everyone&apos;s
            talking about — and the strange stories behind them. The companion site to
            The Mystical Universe on YouTube.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link href="/search" className="btn-neon px-5 py-2.5 text-sm">
              Explore the archive
            </Link>
            <a
              href="https://www.youtube.com/@themysticaluniverse9493"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full border border-line px-5 py-2.5 text-sm font-medium text-ink-700 transition hover:border-grape/50 hover:text-grape"
            >
              Watch on YouTube
            </a>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-12">
        <SectionHeading title="Featured" href={null} />
        <Suspense fallback={<FeatureSkeleton />}>
          <FeaturedRail />
        </Suspense>

        <Suspense fallback={null}>
          <TrendingRail />
        </Suspense>

        <Suspense fallback={null}>
          <LatestVideos />
        </Suspense>

        <Suspense fallback={null}>
          <CollectionsRail />
        </Suspense>

        <SectionHeading title="Latest" href={null} />
        <Suspense fallback={<GridSkeleton />}>
          <LatestGrid />
        </Suspense>

        <Suspense fallback={null}>
          <CategoryRails />
        </Suspense>
      </div>
    </div>
  );
}

async function FeaturedRail() {
  const featured = await getFeaturedArticles(5);
  if (featured.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-line bg-haze p-10 text-center text-ink-400">
        No featured stories yet. Mark an article as “featured” in the Studio to spotlight it here.
      </div>
    );
  }
  const [hero, ...rest] = featured;
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="lg:col-span-2">
        <TiltCard>
          <FeatureCard article={hero} />
        </TiltCard>
      </div>
      <div className="grid gap-4">
        {rest.slice(0, 2).map((a) => (
          <ArticleCard key={a.id} article={a} />
        ))}
      </div>
    </div>
  );
}

async function LatestGrid() {
  const latest = await getLatestArticles(9);
  if (latest.length === 0) {
    return <EmptyState />;
  }
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {latest.map((a) => (
        <ArticleCard key={a.id} article={a} />
      ))}
    </div>
  );
}

async function TrendingRail() {
  const trending = await getTrendingArticles(5);
  if (trending.length === 0) return null;
  return (
    <>
      <SectionHeading title="Trending" href={null} />
      <ol className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
        {trending.map((a, i) => (
          <li key={a.id}>
            <Link
              href={`/article/${a.slug}`}
              className="group flex items-start gap-4 rounded-xl border border-transparent p-3 transition hover:border-line hover:bg-haze"
            >
              <span className="brand-text font-display text-3xl font-bold leading-none tabular-nums">
                {i + 1}
              </span>
              <span className="min-w-0">
                <span className="line-clamp-2 font-display font-semibold text-ink transition group-hover:text-grape">
                  {a.title}
                </span>
                <span className="mt-1 flex items-center gap-2 text-xs text-ink-400">
                  {a.category && <span style={{ color: a.category.accent_color }}>{a.category.name}</span>}
                  {a.view_count > 0 && (
                    <>
                      <span aria-hidden>·</span>
                      <span>{a.view_count.toLocaleString()} views</span>
                    </>
                  )}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </>
  );
}

async function CollectionsRail() {
  const collections = await getCollections();
  if (collections.length === 0) return null;
  return (
    <>
      <SectionHeading title="Collections" href="/collections" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {collections.slice(0, 6).map((c) => (
          <Link
            key={c.id}
            href={`/collection/${c.slug}`}
            className="group relative flex aspect-[16/9] items-end overflow-hidden rounded-2xl border border-line"
          >
            {c.cover_image_url ? (
              <Image
                src={c.cover_image_url}
                alt=""
                fill
                sizes="(max-width: 768px) 100vw, 33vw"
                className="object-cover transition duration-500 group-hover:scale-105"
              />
            ) : (
              <div className="absolute inset-0 bg-[image:var(--brand-gradient)] opacity-90" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/40 to-transparent" />
            <div className="relative p-4">
              <p className="kicker text-white/80">Collection</p>
              <p className="font-display text-xl font-bold text-white">{c.name}</p>
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}

async function CategoryRails() {
  const categories = await getCategories();
  return (
    <>
      {categories.map((c) => (
        <Suspense key={c.id} fallback={null}>
          <CategoryRail slug={c.slug} name={c.name} />
        </Suspense>
      ))}
    </>
  );
}

async function CategoryRail({ slug, name }: { slug: string; name: string }) {
  const { getArticlesByCategory } = await import("@/lib/queries");
  const articles = await getArticlesByCategory(slug, 3);
  if (articles.length === 0) return null;
  return (
    <>
      <SectionHeading title={name} href={`/category/${slug}`} />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {articles.map((a: ArticleWithRelations) => (
          <ArticleCard key={a.id} article={a} />
        ))}
      </div>
    </>
  );
}

function SectionHeading({ title, href }: { title: string; href: string | null }) {
  return (
    <div className="mb-5 mt-14 flex items-end justify-between border-b border-line pb-2 first:mt-0">
      <h2 className="section-title flex items-center gap-2.5 text-ink">
        <span className="reel-accent" aria-hidden />
        {title}
      </h2>
      {href && (
        <Link href={href} className="text-sm font-medium text-grape transition hover:text-magenta">
          View all →
        </Link>
      )}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-haze p-10 text-center text-ink-400">
      <p className="text-lg text-ink">Nothing published yet.</p>
      <p className="mt-1 text-sm">
        Publish a story from the{" "}
        <Link href="/studio" className="font-medium text-grape underline">Studio</Link>{" "}
        or import your YouTube videos to get started.
      </p>
    </div>
  );
}

function FeatureSkeleton() {
  return <CountdownLeader className="h-[420px] w-full" />;
}

function GridSkeleton() {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="h-72 animate-pulse rounded-2xl bg-cloud" />
      ))}
    </div>
  );
}
