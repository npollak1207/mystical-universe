import { Suspense } from "react";
import type { Metadata } from "next";
import { getArticlesByTag } from "@/lib/queries";
import { ArticleCard } from "@/components/article-card";
import { Pager } from "@/components/pager";

const PAGE_SIZE = 12;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return { title: `#${slug}` };
}

export default function TagPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-cloud" />}>
        {Promise.all([params, searchParams]).then(([{ slug }, { page }]) => (
          <TagView slug={slug} page={Math.max(1, Number(page) || 1)} />
        ))}
      </Suspense>
    </div>
  );
}

async function TagView({ slug, page }: { slug: string; page: number }) {
  const rows = await getArticlesByTag(slug, PAGE_SIZE + 1, (page - 1) * PAGE_SIZE);
  const hasNext = rows.length > PAGE_SIZE;
  const articles = rows.slice(0, PAGE_SIZE);

  return (
    <>
      <header className="border-b border-line pb-6">
        <p className="kicker text-grape">Tag</p>
        <h1 className="mt-1 font-display text-3xl font-bold text-ink sm:text-4xl">#{slug}</h1>
      </header>

      {articles.length === 0 ? (
        <p className="mt-10 text-center text-ink-400">Nothing tagged “{slug}” yet.</p>
      ) : (
        <>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {articles.map((a) => (
              <ArticleCard key={a.id} article={a} />
            ))}
          </div>
          <Pager basePath={`/tag/${slug}`} page={page} hasNext={hasNext} />
        </>
      )}
    </>
  );
}
