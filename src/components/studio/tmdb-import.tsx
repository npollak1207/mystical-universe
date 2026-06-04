"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { searchTmdbTitles, importTitle } from "@/lib/actions/tmdb";
import type { TmdbResult } from "@/lib/tmdb";
import { Search, Film } from "@/components/icons";

/** Studio: search TMDB and import a title (poster, synopsis, cast…) in one click. */
export function StudioTmdbImport() {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<TmdbResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState<Record<number, boolean>>({});
  const [pending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const router = useRouter();

  useEffect(() => {
    const q = query.trim();
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      if (q.length < 2) {
        setHits([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      const res = await searchTmdbTitles(q);
      setHits(res);
      setLoading(false);
    }, q.length < 2 ? 0 : 300);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [query]);

  function doImport(r: TmdbResult) {
    startTransition(async () => {
      const res = await importTitle(r.tmdbId, r.mediaType);
      if (!("error" in res)) {
        setDone((d) => ({ ...d, [r.tmdbId]: true }));
        router.refresh();
      }
    });
  }

  return (
    <div className="rounded-2xl border border-line bg-panel p-5">
      <p className="font-display font-semibold text-snow">Import from TMDB</p>
      <p className="mb-3 mt-0.5 text-sm text-muted">Search the catalog and import in one click — metadata fills in automatically.</p>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search movies & shows…"
          className="w-full rounded-xl border border-line bg-panel2 py-2.5 pl-10 pr-4 text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none"
        />
      </div>

      {loading && <p className="mt-3 text-sm text-muted">Searching…</p>}
      {hits.length > 0 && (
        <ul className="mt-3 max-h-80 divide-y divide-line overflow-auto rounded-xl border border-line">
          {hits.map((r) => (
            <li key={`${r.mediaType}-${r.tmdbId}`} className="flex items-center gap-3 px-3 py-2">
              {r.posterUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={r.posterUrl} alt="" className="h-12 w-8 flex-none rounded object-cover" />
              ) : (
                <span className="grid h-12 w-8 flex-none place-items-center rounded bg-faint"><Film className="h-4 w-4 text-muted" /></span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-snow">{r.name}</p>
                <p className="text-xs text-muted">{r.mediaType === "tv" ? "TV series" : "Movie"}{r.year ? ` · ${r.year}` : ""}</p>
              </div>
              <button
                type="button"
                onClick={() => doImport(r)}
                disabled={pending || done[r.tmdbId]}
                className="flex-none rounded-full border border-accent/50 px-3 py-1 text-xs font-semibold text-accent-bright hover:bg-accent/10 disabled:opacity-50"
              >
                {done[r.tmdbId] ? "Added ✓" : "Import"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
