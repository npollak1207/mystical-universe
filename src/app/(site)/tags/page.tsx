import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { getAllTags } from "@/lib/queries";

export const metadata: Metadata = {
  title: "Topics",
  description: "Browse every topic and tag on The Mystical Universe.",
};

export default function TagsPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <header className="border-b border-line pb-6">
        <p className="kicker text-accent-bright">Browse</p>
        <h1 className="page-title mt-1 text-snow">Topics</h1>
      </header>
      <Suspense fallback={<div className="mt-8 h-40 animate-pulse rounded-2xl bg-faint" />}>
        <TagCloud />
      </Suspense>
    </div>
  );
}

async function TagCloud() {
  const tags = await getAllTags();
  if (tags.length === 0) {
    return <p className="mt-10 text-center text-muted">No topics yet.</p>;
  }
  return (
    <div className="mt-8 flex flex-wrap gap-2.5">
      {tags.map((t) => (
        <Link
          key={t.id}
          href={`/tag/${t.slug}`}
          className="rounded-full border border-line px-4 py-2 text-sm font-medium text-[#cdcdd4] transition hover:border-accent/50 hover:text-accent-bright"
        >
          #{t.name}
        </Link>
      ))}
    </div>
  );
}
