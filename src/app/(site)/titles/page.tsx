import { Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { getTitles } from "@/lib/queries";

export const metadata: Metadata = {
  title: "Movies & shows",
  description: "Every movie and show The Mystical Universe has covered.",
};

export default function TitlesPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <header className="border-b border-line pb-6">
        <p className="kicker text-accent-bright">Browse</p>
        <h1 className="page-title mt-1 text-snow">Movies &amp; shows</h1>
      </header>
      <Suspense fallback={<div className="mt-8 h-96 animate-pulse rounded-2xl bg-faint" />}>
        <TitlesGrid />
      </Suspense>
    </div>
  );
}

async function TitlesGrid() {
  const titles = await getTitles();
  if (titles.length === 0) {
    return <p className="mt-10 text-center text-muted">No titles yet.</p>;
  }
  return (
    <div className="mt-8 grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
      {titles.map((t) => {
        const year = t.release_date ? new Date(t.release_date).getFullYear() : null;
        return (
          <Link key={t.id} href={`/title/${t.slug}`} className="group">
            <div className="relative aspect-[2/3] overflow-hidden rounded-2xl border border-line bg-faint">
              {t.poster_url ? (
                <Image
                  src={t.poster_url}
                  alt={t.name}
                  fill
                  sizes="(max-width:768px) 50vw, 20vw"
                  className="object-cover transition duration-500 group-hover:scale-105"
                />
              ) : (
                <div className="absolute inset-0 bg-[image:var(--brand-gradient)] opacity-80" />
              )}
            </div>
            <p className="mt-2 line-clamp-1 font-display text-sm font-semibold text-snow group-hover:text-accent-bright">
              {t.name}
            </p>
            {year !== null && !Number.isNaN(year) && (
              <p className="text-xs text-muted">{year}</p>
            )}
          </Link>
        );
      })}
    </div>
  );
}
