import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCategoryBySlug, getArticlesByCategory } from "@/lib/queries";
import { ArticleCard } from "@/components/article-card";
import { Pager } from "@/components/pager";
import { FollowControl } from "@/components/follow-control";

const PAGE_SIZE = 12;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const category = await getCategoryBySlug(slug);
  return { title: category?.name ?? "Category" };
}

export default function CategoryPage({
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
          <CategoryView slug={slug} page={Math.max(1, Number(page) || 1)} />
        ))}
      </Suspense>
    </div>
  );
}

async function CategoryView({ slug, page }: { slug: string; page: number }) {
  const category = await getCategoryBySlug(slug);
  if (!category) notFound();

  const rows = await getArticlesByCategory(slug, PAGE_SIZE + 1, (page - 1) * PAGE_SIZE);
  const hasNext = rows.length > PAGE_SIZE;
  const articles = rows.slice(0, PAGE_SIZE);

  return (
    <>
      <header className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1
            className="page-title"
            style={{ color: category.accent_color }}
          >
            {category.name}
          </h1>
          {category.description && <p className="mt-2 max-w-2xl text-ink-400">{category.description}</p>}
        </div>
        <Suspense fallback={null}>
          <FollowControl targetType="category" targetId={category.id} labels={{ follow: "Follow", following: "Following" }} />
        </Suspense>
      </header>

      {articles.length === 0 ? (
        <p className="mt-10 text-center text-ink-400">No articles in this category yet.</p>
      ) : (
        <>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {articles.map((a) => (
              <ArticleCard key={a.id} article={a} />
            ))}
          </div>
          <Pager basePath={`/category/${slug}`} page={page} hasNext={hasNext} />
        </>
      )}
    </>
  );
}
