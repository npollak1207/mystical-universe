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
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <Suspense fallback={<div className="leader h-96 rounded-2xl" />}>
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
      <header className="border-b border-line pb-6">
        <p className="kicker">Category</p>
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-4">
          <h1 className="page-title" style={{ color: category.accent_color }}>
            {category.name}
          </h1>
          <FollowControl targetType="category" targetId={category.id} />
        </div>
        {category.description && <p className="mt-2 max-w-2xl text-muted">{category.description}</p>}
      </header>

      {articles.length === 0 ? (
        <p className="mt-10 text-center text-muted">No articles in this category yet.</p>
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
