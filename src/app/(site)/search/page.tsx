import Link from "next/link";
import type { Metadata } from "next";
import { searchArticles, getCategories } from "@/lib/queries";
import { searchProfiles, searchPosts } from "@/lib/social";
import { getCurrentProfile } from "@/lib/dal";
import { ArticleCard } from "@/components/article-card";
import { PostCard } from "@/components/post-card";
import { Avatar } from "@/components/avatar";
import { FollowControl } from "@/components/follow-control";
import { WhoToFollow } from "@/components/who-to-follow";

export const metadata: Metadata = { title: "Search" };
export const unstable_instant = false;

type Tab = "articles" | "people" | "posts";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; sort?: string; type?: string }>;
}) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const type = (["articles", "people", "posts"].includes(sp.type ?? "") ? sp.type : "articles") as Tab;
  const categories = await getCategories();

  const tabHref = (t: Tab) => {
    const u = new URLSearchParams();
    if (q) u.set("q", q);
    if (t !== "articles") u.set("type", t);
    const qs = u.toString();
    return qs ? `/search?${qs}` : "/search";
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <form action="/search" method="get" className="flex flex-col gap-3 sm:flex-row">
        <input type="hidden" name="type" value={type} />
        <input
          name="q"
          defaultValue={q}
          placeholder="Search movies, shows, people, posts…"
          className="w-full flex-1 rounded-2xl border border-line bg-panel2 px-5 py-4 text-lg text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none"
        />
        {type === "articles" && categories.length > 0 && (
          <select name="category" defaultValue={sp.category ?? ""} className="rounded-2xl border border-line bg-panel2 px-4 py-4 text-snow focus:border-accent focus:outline-none sm:w-48">
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>{c.name}</option>
            ))}
          </select>
        )}
      </form>

      <div className="mt-5 flex gap-1 rounded-full border border-line p-1 text-sm">
        {(["articles", "people", "posts"] as Tab[]).map((t) => (
          <Link
            key={t}
            href={tabHref(t)}
            className={`flex-1 rounded-full px-3 py-1.5 text-center font-medium capitalize transition ${
              type === t ? "bg-accent/10 text-accent-bright" : "text-muted hover:text-accent-bright"
            }`}
          >
            {t}
          </Link>
        ))}
      </div>

      <div className="mt-6">
        {type === "articles" && <ArticleResults query={q} categorySlug={sp.category ?? ""} sort={sp.sort === "new" ? "new" : "relevance"} />}
        {type === "people" && <PeopleResults query={q} />}
        {type === "posts" && <PostResults query={q} />}
      </div>
    </div>
  );
}

async function ArticleResults({ query, categorySlug, sort }: { query: string; categorySlug: string; sort: "relevance" | "new" }) {
  if (!query) return <p className="text-muted">Search reviews, theories, and explainers.</p>;
  const articles = await searchArticles(query, { categorySlug: categorySlug || undefined, sort });
  if (articles.length === 0) return <p className="text-muted">No results for “{query}”.</p>;
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {articles.map((a) => (
        <ArticleCard key={a.id} article={a} />
      ))}
    </div>
  );
}

async function PeopleResults({ query }: { query: string }) {
  if (!query) {
    return <WhoToFollow limit={10} />;
  }
  const people = await searchProfiles(query, 30);
  if (people.length === 0) return <p className="text-muted">No people match “{query}”.</p>;
  return (
    <ul className="space-y-3">
      {people.map((p) => (
        <li key={p.id} className="flex items-center gap-3 rounded-xl border border-line bg-panel p-3">
          <Link href={`/author/${p.username}`} className="flex-none">
            <Avatar name={p.display_name} src={p.avatar_url} size={44} />
          </Link>
          <div className="min-w-0 flex-1">
            <Link href={`/author/${p.username}`} className="block truncate font-medium text-snow hover:underline">
              {p.display_name}
            </Link>
            <p className="truncate text-xs text-muted">@{p.username}</p>
            {p.bio && <p className="mt-0.5 line-clamp-1 text-sm text-muted">{p.bio}</p>}
          </div>
          <FollowControl targetType="user" targetId={p.id} size="sm" />
        </li>
      ))}
    </ul>
  );
}

async function PostResults({ query }: { query: string }) {
  if (!query) return <p className="text-muted">Search what people are posting.</p>;
  const profile = await getCurrentProfile();
  const posts = await searchPosts(query, profile?.id ?? null, 30);
  if (posts.length === 0) return <p className="text-muted">No posts match “{query}”.</p>;
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-panel/40">
      {posts.map((p) => (
        <PostCard key={p.id} post={p} signedIn={Boolean(profile)} canDelete={p.author_id === profile?.id} />
      ))}
    </div>
  );
}
