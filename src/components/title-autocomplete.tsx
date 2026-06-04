"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Film } from "@/components/icons";
import { searchTmdbTitles, importTitle } from "@/lib/actions/tmdb";
import type { TmdbResult } from "@/lib/tmdb";

type Title = { id: string; name: string };

/**
 * Searchable typeahead for attaching a movie/show. Matches the already-imported
 * library instantly, and also searches the full TMDB catalog — picking a TMDB
 * result imports it on the fly, then emits the resulting local title id.
 */
export function TitleAutocomplete({
  titles,
  value,
  onChange,
}: {
  titles: Title[];
  value: string;
  onChange: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [hits, setHits] = useState<TmdbResult[]>([]);
  const [importing, setImporting] = useState(false);
  const [pickedName, setPickedName] = useState<string | null>(null);
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const selectedName = titles.find((t) => t.id === value)?.name ?? (value ? pickedName : null);

  const localMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return titles.slice(0, 5);
    return titles.filter((t) => t.name.toLowerCase().includes(q)).slice(0, 5);
  }, [titles, query]);

  // Debounced TMDB search (only for non-trivial queries).
  useEffect(() => {
    const q = query.trim();
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(async () => {
      if (q.length < 2) {
        setHits([]);
        return;
      }
      const res = await searchTmdbTitles(q);
      // Hide TMDB rows whose name already shows in the local matches.
      const localNames = new Set(localMatches.map((t) => t.name.toLowerCase()));
      setHits(res.filter((r) => !localNames.has(r.name.toLowerCase())).slice(0, 8));
    }, q.length < 2 ? 0 : 300);
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  function pickLocal(t: Title) {
    if (blurTimer.current) clearTimeout(blurTimer.current);
    setPickedName(t.name);
    onChange(t.id);
    setQuery("");
    setHits([]);
    setOpen(false);
  }

  async function pickTmdb(r: TmdbResult) {
    if (blurTimer.current) clearTimeout(blurTimer.current);
    setImporting(true);
    setOpen(false);
    const res = await importTitle(r.tmdbId, r.mediaType);
    setImporting(false);
    if ("error" in res) return;
    setPickedName(r.name);
    onChange(res.id);
    setQuery("");
    setHits([]);
  }

  if (value && selectedName) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent/10 px-3 py-1.5 text-sm text-accent-bright">
        <Film className="h-4 w-4" /> {selectedName}
        <button type="button" onClick={() => { onChange(""); setPickedName(null); }} aria-label="Remove title" className="text-accent-bright/70 hover:text-accent-bright">
          ×
        </button>
      </span>
    );
  }

  const showMenu = open && (localMatches.length > 0 || hits.length > 0);

  return (
    <div className="relative">
      <Film className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
      <input
        value={query}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => { blurTimer.current = setTimeout(() => setOpen(false), 150); }}
        placeholder={importing ? "Adding…" : "Attach a title…"}
        disabled={importing}
        className="w-44 rounded-full border border-line bg-panel2 py-1.5 pl-9 pr-3 text-sm text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none disabled:opacity-60"
      />
      {showMenu && (
        <ul className="absolute z-30 mt-1 max-h-72 w-72 overflow-auto rounded-xl border border-line bg-panel2 p-1 shadow-xl">
          {localMatches.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); pickLocal(t); }}
                className="flex w-full items-center gap-2 truncate rounded-lg px-2 py-1.5 text-left text-sm text-snow hover:bg-accent/10 hover:text-accent-bright"
              >
                <Film className="h-3.5 w-3.5 flex-none text-muted" /> <span className="truncate">{t.name}</span>
              </button>
            </li>
          ))}
          {hits.length > 0 && (
            <li className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted">From TMDB</li>
          )}
          {hits.map((r) => (
            <li key={`${r.mediaType}-${r.tmdbId}`}>
              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); pickTmdb(r); }}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-snow hover:bg-accent/10 hover:text-accent-bright"
              >
                {r.posterUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.posterUrl} alt="" className="h-8 w-[22px] flex-none rounded object-cover" />
                ) : (
                  <span className="grid h-8 w-[22px] flex-none place-items-center rounded bg-faint"><Film className="h-3 w-3 text-muted" /></span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{r.name}</span>
                  <span className="text-xs text-muted">{r.mediaType === "tv" ? "TV" : "Film"}{r.year ? ` · ${r.year}` : ""}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
