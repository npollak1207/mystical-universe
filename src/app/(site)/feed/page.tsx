import Link from "next/link";
import type { Metadata } from "next";
import { requireProfile } from "@/lib/dal";
import { getFollowingFeed } from "@/lib/social";
import { ArticleCard } from "@/components/article-card";

export const metadata: Metadata = { title: "Your feed" };
export const unstable_instant = false;

export default async function FeedPage() {
  const profile = await requireProfile();
  const articles = await getFollowingFeed(profile.id, 36);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="mb-6 flex items-end justify-between border-b border-line pb-3">
        <h1 className="section-title flex items-center gap-2.5 text-snow">
          <span className="reel-accent" aria-hidden />
          Your feed
        </h1>
        <Link href="/" className="text-sm font-medium text-accent-bright hover:text-accent">
          Browse everything →
        </Link>
      </div>

      {articles.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-panel p-10 text-center">
          <p className="text-lg text-snow">Your feed is empty.</p>
          <p className="mt-1 text-sm text-muted">
            Follow authors, categories, and the movies &amp; shows you care about — their latest
            stories will collect here.
          </p>
          <Link href="/titles" className="btn-neon mt-4 inline-block px-5 py-2.5 text-sm">
            Find things to follow
          </Link>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {articles.map((a) => (
            <ArticleCard key={a.id} article={a} />
          ))}
        </div>
      )}
    </div>
  );
}
