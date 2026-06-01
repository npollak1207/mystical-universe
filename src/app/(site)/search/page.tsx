import { Suspense } from "react";
import type { Metadata } from "next";
import { searchArticles, getCategories } from "@/lib/queries";
import { ArticleCard } from "@/components/article-card";

export const metadata: Metadata = { title: "Search" };

export default function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; sort?: string }>;
}) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <form action="/search" method="get" className="mb-8 flex flex-col gap-3 sm:flex-row">
        <Suspense fallback={<SearchInput defaultValue="" />}>
          {searchParams.then(({ q }) => (
            <SearchInput defaultValue={q ?? ""} />
          ))}
        </Suspense>
        <Suspense fallback={null}>
          {searchParams.then(({ category }) => (
            <CategoryFilter selected={category ?? ""} />
          ))}
        </Suspense>
        <Suspense fallback={null}>
          {searchParams.then(({ sort }) => (
            <SortFilter selected={sort ?? "relevance"} />
          ))}
        </Suspense>
      </form>

      <Suspense fallback={<p className="text-ink-400">Searching…</p>}>
        {searchParams.then(({ q, category, sort }) => (
          <Results query={q ?? ""} categorySlug={category ?? ""} sort={sort === "new" ? "new" : "relevance"} />
        ))}
      </Suspense>
    </div>
  );
}

function SortFilter({ selected }: { selected: string }) {
  return (
    <select
      name="sort"
      defaultValue={selected}
      aria-label="Sort results"
      className="rounded-2xl border border-line bg-white px-4 py-4 text-ink focus:border-grape focus:outline-none sm:w-44"
    >
      <option value="relevance">Most relevant</option>
      <option value="new">Newest first</option>
    </select>
  );
}

function SearchInput({ defaultValue }: { defaultValue: string }) {
  return (
    <input
      name="q"
      defaultValue={defaultValue}
      placeholder="Search movies, shows, theories…"
      autoFocus
      className="w-full flex-1 rounded-2xl border border-line bg-white px-5 py-4 text-lg text-ink placeholder:text-ink-400/60 focus:border-grape focus:outline-none"
    />
  );
}

async function CategoryFilter({ selected }: { selected: string }) {
  const categories = await getCategories();
  if (categories.length === 0) return null;
  return (
    <select
      name="category"
      defaultValue={selected}
      className="rounded-2xl border border-line bg-white px-4 py-4 text-ink focus:border-grape focus:outline-none sm:w-56"
    >
      <option value="">All categories</option>
      {categories.map((c) => (
        <option key={c.id} value={c.slug}>
          {c.name}
        </option>
      ))}
    </select>
  );
}

async function Results({
  query,
  categorySlug,
  sort,
}: {
  query: string;
  categorySlug: string;
  sort: "relevance" | "new";
}) {
  if (!query.trim()) {
    return <p className="text-ink-400">Search reviews, theories, and explainers.</p>;
  }
  const articles = await searchArticles(query, {
    categorySlug: categorySlug || undefined,
    sort,
  });
  if (articles.length === 0) {
    return <p className="text-ink-400">No results for “{query}”. Try another title or keyword.</p>;
  }
  return (
    <>
      <p className="mb-5 text-sm text-ink-400">
        {articles.length} result{articles.length === 1 ? "" : "s"} for “{query}”
      </p>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {articles.map((a) => (
          <ArticleCard key={a.id} article={a} />
        ))}
      </div>
    </>
  );
}
