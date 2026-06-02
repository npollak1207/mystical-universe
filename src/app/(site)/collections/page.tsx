import { Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { getCollections } from "@/lib/queries";

export const metadata: Metadata = {
  title: "Collections",
  description: "Editorial collections — curated deep-dive series from The Mystical Universe.",
};

export default function CollectionsPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <header className="border-b border-line pb-6">
        <p className="kicker text-accent-bright">Browse</p>
        <h1 className="page-title mt-1 text-snow">Collections</h1>
      </header>
      <Suspense fallback={<div className="mt-8 h-96 animate-pulse rounded-2xl bg-faint" />}>
        <CollectionsGrid />
      </Suspense>
    </div>
  );
}

async function CollectionsGrid() {
  const collections = await getCollections();
  if (collections.length === 0) {
    return <p className="mt-10 text-center text-muted">No collections yet.</p>;
  }
  return (
    <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {collections.map((c) => (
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
          <div className="absolute inset-0 bg-gradient-to-t from-night via-night/40 to-transparent" />
          <div className="relative p-4">
            <p className="kicker text-white/80">Collection</p>
            <p className="font-display text-xl font-bold text-white">{c.name}</p>
            {c.description && <p className="mt-1 line-clamp-2 text-sm text-white/80">{c.description}</p>}
          </div>
        </Link>
      ))}
    </div>
  );
}
