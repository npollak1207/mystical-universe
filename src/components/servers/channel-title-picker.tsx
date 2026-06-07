"use client";

import { useState, useRef, useTransition } from "react";
import Image from "next/image";
import { searchChannelTitles, type ChannelTitleHit } from "@/lib/actions/servers";
import { importTitle } from "@/lib/actions/tmdb";

type Picked = { id: string; name: string; poster_url: string | null };

/**
 * Typeahead for binding a new channel to a movie/TV title (Title Channels).
 * Surfaces both library titles (instant) and TMDB matches (imported on pick),
 * then emits the chosen title id via a hidden <input name="titleId"> so it
 * drops straight into the existing createChannel <form action>.
 */
export function ChannelTitlePicker() {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<ChannelTitleHit[]>([]);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [open, setOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  function onChange(value: string) {
    setQ(value);
    setOpen(true);
    setError(null);
    if (debounce.current) clearTimeout(debounce.current);
    if (value.trim().length < 2) {
      setHits([]);
      return;
    }
    debounce.current = setTimeout(() => {
      startTransition(async () => setHits(await searchChannelTitles(value)));
    }, 250);
  }

  async function choose(hit: ChannelTitleHit) {
    if (hit.source === "local") {
      setPicked({ id: hit.id, name: hit.name, poster_url: hit.poster_url });
      setOpen(false);
      return;
    }
    // TMDB hit → import into the library, then bind by the new id.
    setImporting(true);
    setError(null);
    try {
      const res = await importTitle(hit.tmdbId, hit.mediaType);
      if ("error" in res) throw new Error(res.error);
      setPicked({ id: res.id, name: hit.name, poster_url: hit.poster_url });
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t import that title.");
    } finally {
      setImporting(false);
    }
  }

  if (picked) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-line bg-panel2 px-2 py-1.5">
        <input type="hidden" name="titleId" value={picked.id} />
        <div className="relative h-8 w-6 shrink-0 overflow-hidden rounded bg-faint">
          {picked.poster_url && <Image src={picked.poster_url} alt="" fill sizes="24px" className="object-cover" />}
        </div>
        <span className="min-w-0 flex-1 truncate text-xs text-snow">🎬 {picked.name}</span>
        <button
          type="button"
          onClick={() => { setPicked(null); setQ(""); setHits([]); }}
          className="text-muted hover:text-accent-bright"
          aria-label="Unlink title"
        >
          ✕
        </button>
      </div>
    );
  }

  return (
    <div className="relative">
      <input
        value={q}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setOpen(true)}
        disabled={importing}
        placeholder={importing ? "Importing…" : "Link a movie or show (optional)"}
        className="w-full rounded-lg border border-line bg-panel2 px-2.5 py-1.5 text-sm text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none disabled:opacity-50"
      />
      {error && <p className="mt-1 text-xs text-accent-bright">{error}</p>}
      {open && hits.length > 0 && (
        <ul className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-line bg-panel shadow-lg">
          {hits.map((h) => (
            <li key={h.source === "local" ? `l-${h.id}` : `t-${h.tmdbId}`}>
              <button
                type="button"
                onClick={() => choose(h)}
                className="flex w-full items-center gap-2 px-2 py-1.5 text-left hover:bg-panel2"
              >
                <div className="relative h-9 w-6 shrink-0 overflow-hidden rounded bg-faint">
                  {h.poster_url && <Image src={h.poster_url} alt="" fill sizes="24px" className="object-cover" />}
                </div>
                <span className="min-w-0 flex-1 truncate text-xs text-snow">{h.name}</span>
                {h.year && <span className="text-[11px] text-muted">{h.year}</span>}
                <span className={`rounded px-1 text-[10px] ${h.source === "local" ? "bg-grape/30 text-accent-bright" : "bg-panel2 text-muted"}`}>
                  {h.source === "local" ? "library" : "TMDB"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
