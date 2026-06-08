import { Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  getFeaturedArticles,
  getLatestArticles,
  getCategories,
  getTrendingArticles,
  getCollections,
  getTitles,
} from "@/lib/queries";
import { getCurrentProfile } from "@/lib/dal";
import { getHomeFeed } from "@/lib/social";
import { ArticleCard, FeatureCard } from "@/components/article-card";
import { LatestVideos } from "@/components/latest-videos";
import { ChannelHero } from "@/components/channel-hero";
import { Container } from "@/components/ui/container";
import { SectionHeader } from "@/components/ui/section-header";
import { PostComposerLazy } from "@/components/post-composer-lazy";
import { FeedStream } from "@/components/feed";
import { NewPostsPill } from "@/components/new-posts-pill";
import { WhoToFollow } from "@/components/who-to-follow";
import {
  ProfileMiniCard,
  QuickLinks,
  TrendingTitlesRail,
  WatchlistRail,
  TrendingArticlesRail,
  UpcomingPartiesRail,
} from "@/components/home-rails";
import { Pen } from "@/components/icons";
import type { ArticleWithRelations } from "@/lib/database.types";

// The home page is the feed for signed-in users, the editorial hub otherwise.
export const unstable_instant = false;

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const profile = await getCurrentProfile();
  if (!profile) return <EditorialHome />;

  const { tab } = await searchParams;
  const active = tab === "foryou" ? "foryou" : "following";
  const [items, titles] = await Promise.all([
    getHomeFeed(profile.id, active, 40),
    getTitles(),
  ]);

  return (
    <div className="mx-auto flex max-w-7xl justify-center gap-6 px-4 py-6 lg:gap-8">
      {/* Left rail — identity + shortcuts (≥ xl) */}
      <aside className="hidden w-60 flex-none xl:block">
        <div className="sticky top-20 space-y-4">
          <ProfileMiniCard profile={profile} />
          <QuickLinks />
          <Suspense fallback={null}>
            <TrendingTitlesRail />
          </Suspense>
          <Suspense fallback={null}>
            <WatchlistRail userId={profile.id} />
          </Suspense>
        </div>
      </aside>

      {/* Center — the feed */}
      <div className="w-full min-w-0 max-w-2xl flex-1">
        <NewPostsPill />
        <PostComposerLazy titles={titles.map((t) => ({ id: t.id, name: t.name }))} />
        <div className="mt-2 text-right">
          <Link href="/write/new" className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-bright hover:underline">
            <Pen className="h-4 w-4" /> Write a full review or list
          </Link>
        </div>
        <div className="my-4 flex gap-1 rounded-full border border-line p-1 text-sm">
          <FeedTab label="Following" tab="following" active={active} />
          <FeedTab label="For You" tab="foryou" active={active} />
        </div>
        <FeedStream initialItems={items} tab={active} signedIn viewerId={profile.id} />
      </div>

      {/* Right rail — discovery (≥ lg) */}
      <aside className="hidden w-80 flex-none lg:block">
        <div className="sticky top-20 space-y-4">
          <Suspense fallback={null}>
            <WhoToFollow />
          </Suspense>
          <Suspense fallback={null}>
            <TrendingArticlesRail />
          </Suspense>
          <Suspense fallback={null}>
            <UpcomingPartiesRail />
          </Suspense>
        </div>
      </aside>
    </div>
  );
}

function FeedTab({ label, tab, active }: { label: string; tab: string; active: string }) {
  const on = active === tab;
  return (
    <Link
      href={tab === "following" ? "/" : "/?tab=foryou"}
      className={`flex-1 rounded-full px-3 py-1.5 text-center font-medium transition ${
        on ? "bg-accent/10 text-accent-bright" : "text-muted hover:text-accent-bright"
      }`}
    >
      {label}
    </Link>
  );
}

export function EditorialHome() {
  return (
    <div>
      <Suspense fallback={<HeroSkeleton />}>
        <ChannelHero />
      </Suspense>

      <Container className="pb-16 pt-4">
        <Suspense fallback={null}>
          <LatestVideos />
        </Suspense>

        <SectionHeader title="Featured Reads" href="/search" actionLabel="All articles →" />
        <Suspense fallback={<FeatureSkeleton />}>
          <FeaturedRail />
        </Suspense>

        <div className="grid gap-x-12 gap-y-0 lg:grid-cols-2">
          <Suspense fallback={null}>
            <TrendingRail />
          </Suspense>
          <Suspense fallback={null}>
            <CollectionsRail />
          </Suspense>
        </div>

        <SectionHeader title="Latest" />
        <Suspense fallback={<GridSkeleton />}>
          <LatestGrid />
        </Suspense>

        <Suspense fallback={null}>
          <CategoryRails />
        </Suspense>
      </Container>
    </div>
  );
}

function HeroSkeleton() {
  return (
    <section className="spotlight border-b border-line">
      <Container className="py-10 sm:py-12">
        <div className="leader aspect-video w-full sm:aspect-[2/1] lg:aspect-[21/9]" />
        <div className="mt-5 flex gap-3">
          <div className="leader h-12 w-40" />
          <div className="leader h-12 w-40" />
        </div>
      </Container>
    </section>
  );
}

async function FeaturedRail() {
  const featured = await getFeaturedArticles(5);
  if (featured.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-line bg-panel p-10 text-center text-muted">
        No featured stories yet. Mark an article as “featured” in the Studio to spotlight it here.
      </div>
    );
  }
  const [hero, ...rest] = featured;
  return (
    <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
      <FeatureCard article={hero} />
      <div className="grid content-start gap-4">
        {rest.slice(0, 3).map((a) => (
          <MiniArticle key={a.id} article={a} />
        ))}
      </div>
    </div>
  );
}

function MiniArticle({ article }: { article: ArticleWithRelations }) {
  return (
    <Link
      href={`/article/${article.slug}`}
      className="card group flex items-center gap-4 p-3"
    >
      <div className="relative h-[62px] w-[84px] flex-none overflow-hidden rounded-lg bg-faint">
        {article.hero_image_url ? (
          <Image src={article.hero_image_url} alt="" fill sizes="84px" className="object-cover" />
        ) : (
          <div className="fallback-art" aria-hidden><span className="!text-base">{article.title.charAt(0)}</span></div>
        )}
      </div>
      <div className="min-w-0">
        <h5 className="line-clamp-2 font-display text-[0.92rem] font-bold leading-tight text-snow transition group-hover:text-accent-bright">
          {article.title}
        </h5>
        <p className="mt-1 text-xs text-muted">
          {article.category?.name ?? "Feature"} · {article.reading_minutes} min
        </p>
      </div>
    </Link>
  );
}

async function LatestGrid() {
  const latest = await getLatestArticles(9);
  if (latest.length === 0) return <EmptyState />;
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
    <div>
      <SectionHeader title="Trending" />
      <ol className="space-y-0">
        {trending.map((a, i) => (
          <li key={a.id}>
            <Link
              href={`/article/${a.slug}`}
              className="group flex items-start gap-4 border-b border-line py-3.5"
            >
              <span className="font-display text-2xl font-black leading-none tabular-nums text-accent">
                {i + 1}
              </span>
              <span className="min-w-0">
                <span className="line-clamp-2 font-display font-bold text-snow transition group-hover:text-accent-bright">
                  {a.title}
                </span>
                <span className="mt-1 flex items-center gap-2 text-xs text-muted">
                  {a.category && <span>{a.category.name}</span>}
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
    </div>
  );
}

async function CollectionsRail() {
  const collections = await getCollections();
  if (collections.length === 0) return null;
  return (
    <div>
      <SectionHeader title="Collections" href="/collections" actionLabel="Browse →" />
      <div className="grid gap-4 sm:grid-cols-2">
        {collections.slice(0, 4).map((c) => (
          <Link
            key={c.id}
            href={`/collection/${c.slug}`}
            className="group relative flex aspect-[16/10] items-end overflow-hidden rounded-xl border border-line p-4"
          >
            {c.cover_image_url ? (
              <Image
                src={c.cover_image_url}
                alt=""
                fill
                sizes="(max-width: 768px) 100vw, 25vw"
                className="object-cover transition duration-500 group-hover:scale-105"
              />
            ) : (
              <div className="fallback-art" aria-hidden><span>{c.name.charAt(0)}</span></div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-night via-night/30 to-transparent" />
            <div className="relative">
              <p className="font-display text-[0.7rem] font-bold uppercase tracking-[0.08em] text-white/70">Collection</p>
              <p className="font-display text-lg font-extrabold text-white">{c.name}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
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
      <SectionHeader title={name} href={`/category/${slug}`} />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {articles.map((a: ArticleWithRelations) => (
          <ArticleCard key={a.id} article={a} />
        ))}
      </div>
    </>
  );
}

function EmptyState() {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-panel p-10 text-center text-muted">
      <p className="text-lg text-snow">Nothing published yet.</p>
      <p className="mt-1 text-sm">
        Publish a story from the{" "}
        <Link href="/studio" className="font-medium text-accent-bright underline">Studio</Link>{" "}
        or import your YouTube videos to get started.
      </p>
    </div>
  );
}

function FeatureSkeleton() {
  return (
    <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
      <div className="leader min-h-[330px] rounded-2xl" />
      <div className="grid content-start gap-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="leader h-[86px] rounded-xl" />
        ))}
      </div>
    </div>
  );
}

function GridSkeleton() {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="leader h-72 rounded-2xl" />
      ))}
    </div>
  );
}
