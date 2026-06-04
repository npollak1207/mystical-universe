"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { browseTmdb, searchTmdbTitles } from "@/lib/actions/tmdb";
import type { TmdbResult, BrowseTab } from "@/lib/tmdb";
import { Search, Star, Film } from "@/components/icons";

const TABS: { key: BrowseTab; label: string }[] = [
  { key: "trending", label: "Trending" },
  { key: "movies", label: "Popular movies" },
  { key: "tv", label: "Popular TV" },
  { key: "top", label: "Top rated" },
];

/** TMDB poster card → links to the import-on-click bridge. */
function ResultCard({ r }: { r: TmdbResult }) {
  return (
    <Link href={`/title/tmdb/${r.mediaType}/${r.tmdbId}`} className="group">
      <div className="relative aspect-[2/3] overflow-hidden rounded-2xl border border-line bg-faint">
        {r.posterUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={r.posterUrl} alt={r.name} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
        ) : (
          <div className="grid h-full w-full place-items-center bg-[image:var(--brand-gradient)] opacity-80">
            <Film className="h-8 w-8 text-white/70" />
          </div>
        )}
        {r.rating != null && (
          <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-night/80 px-1.5 py-0.5 text-[11px] font-semibold text-gold">
            <Star className="h-3 w-3" fill /> {r.rating.toFixed(1)}
          </span>
        )}
        <span className="absolute left-2 top-2 rounded-full bg-night/70 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-snow">
          {r.mediaType === "tv" ? "TV" : "Film"}
        </span>
      </div>
      <p className="mt-2 line-clamp-1 font-display text-sm font-semibold text-snow group-hover:text-accent-bright">{r.name}</p>
      {r.year != null && <p className="text-xs text-muted">{r.year}</p>}
    </Link>
  );
}

export function TmdbBrowser({ initialResults, initialTab }: { initialResults: TmdbResult[]; initialTab: BrowseTab }) {
  const [tab, setTab] = useState<BrowseTab>(initialTab);
  const [results, setResults] = useState<TmdbResult[]>(initialResults);
  const [query, setQuery] = useState("");
  const [pending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const didMount = useRef(false);

  const searching = query.trim().length > 0;

  function pickTab(next: BrowseTab) {
    setQuery("");
    setTab(next); // the effect (deps: query, tab) fetches the new tab
  }

  // Single fetch driver: searches when there's a query, otherwise loads the
  // active tab. Skips the initial run since the server passed initialResults.
  useEffect(() => {
    const q = query.trim();
    if (timer.current) clearTimeout(timer.current);
    if (!didMount.current) {
      didMount.current = true;
      return;
    }
    if (q) {
      timer.current = setTimeout(() => {
        startTransition(async () => setResults(await searchTmdbTitles(q)));
      }, 300);
    } else {
      startTransition(async () => setResults(await browseTmdb(tab)));
    }
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [query, tab]);

  return (
    <div>
      <div className="relative mt-6">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search any movie or show…"
          className="w-full rounded-full border border-line bg-panel2 py-3 pl-11 pr-4 text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none"
        />
      </div>

      {!searching && (
        <div className="mt-5 flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => pickTab(t.key)}
              className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
                t.key === tab ? "bg-accent/15 text-accent-bright" : "border border-line text-muted hover:text-accent-bright"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}
      {searching && <p className="mt-5 text-sm text-muted">Results for “{query.trim()}”</p>}

      <div className={`mt-6 grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5 ${pending ? "opacity-60" : ""}`}>
        {results.map((r) => (
          <ResultCard key={`${r.mediaType}-${r.tmdbId}`} r={r} />
        ))}
      </div>
      {results.length === 0 && !pending && (
        <p className="mt-10 text-center text-muted">{searching ? "No matches found." : "Nothing to show."}</p>
      )}
    </div>
  );
}
