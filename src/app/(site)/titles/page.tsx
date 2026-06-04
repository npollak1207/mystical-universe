import { Suspense } from "react";
import type { Metadata } from "next";
import { browseTmdb } from "@/lib/actions/tmdb";
import { tmdbEnabled } from "@/lib/tmdb";
import { TmdbBrowser } from "@/components/tmdb-browser";
import { TitlesGrid } from "@/components/titles-grid";

export const metadata: Metadata = {
  title: "Movies & shows",
  description: "Browse and discover movies and TV — search the full TMDB catalog.",
};

export default function TitlesPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <header className="border-b border-line pb-6">
        <p className="kicker text-accent-bright">Browse</p>
        <h1 className="page-title mt-1 text-snow">Movies &amp; shows</h1>
      </header>
      <Suspense fallback={<div className="mt-8 h-96 animate-pulse rounded-2xl bg-faint" />}>
        <Discover />
      </Suspense>
    </div>
  );
}

async function Discover() {
  // TMDB-powered discovery when configured; otherwise fall back to the
  // locally-imported catalog so the page still works without a token.
  if (!tmdbEnabled()) return <TitlesGrid />;
  const initial = await browseTmdb("trending");
  return <TmdbBrowser initialResults={initial} initialTab="trending" />;
}
