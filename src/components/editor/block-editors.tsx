"use client";

import { useEffect, useRef, useState } from "react";
import { searchTmdbTitles } from "@/lib/actions/tmdb";
import { uploadImageToMedia } from "@/lib/upload";
import type { TmdbResult } from "@/lib/tmdb";

/**
 * Rich source editors for specific rawBlock kinds, used inside the editor's
 * RawBlockView so the markdown source stays the single source of truth (fields
 * parse from / emit to it).
 */

const inp =
  "w-full rounded-lg border border-line bg-panel2 px-2.5 py-1.5 text-sm text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none";

// ── Title card (TMDB-backed) ────────────────────────────────────────────────

type TitleKV = { name: string; poster: string; rating: string; meta: string; href: string };

function parseTitleCard(source: string): TitleKV {
  const kv: Record<string, string> = {};
  for (const l of source.split("\n")) {
    const m = /^([a-zA-Z][\w-]*)\s*:\s*(.*)$/.exec(l.trim());
    if (m) kv[m[1].toLowerCase()] = m[2].trim();
  }
  return { name: kv.name ?? "", poster: kv.poster ?? "", rating: kv.rating ?? "", meta: kv.meta ?? "", href: kv.href ?? "" };
}

function buildTitleCard(kv: TitleKV): string {
  return [":::titlecard", `name: ${kv.name}`, `poster: ${kv.poster}`, `rating: ${kv.rating}`, `meta: ${kv.meta}`, `href: ${kv.href}`, ":::"].join("\n");
}

export function TitleCardEditor({ source, onChange }: { source: string; onChange: (s: string) => void }) {
  const kv = parseTitleCard(source);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<TmdbResult[]>([]);
  const [loading, setLoading] = useState(false);

  const set = (patch: Partial<TitleKV>) => onChange(buildTitleCard({ ...kv, ...patch }));

  useEffect(() => {
    // Results are gated on query length in render, so no synchronous clear here.
    if (q.trim().length < 2) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      if (cancelled) return;
      setLoading(true);
      try {
        const r = await searchTmdbTitles(q.trim());
        if (!cancelled) setResults(r.slice(0, 6));
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q]);

  const pick = (r: TmdbResult) => {
    onChange(
      buildTitleCard({
        name: r.name,
        poster: r.posterUrl ?? "",
        rating: r.rating != null ? String(r.rating) : "",
        meta: [r.year, r.mediaType === "tv" ? "TV" : "Film"].filter(Boolean).join(" · "),
        href: `/title/tmdb/${r.mediaType}/${r.tmdbId}`,
      }),
    );
    setQ("");
    setResults([]);
  };

  return (
    <div className="space-y-2">
      <div>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search TMDB for a movie or show…" className={inp} />
        {q.trim().length >= 2 && (loading || results.length > 0) && (
          <div className="mt-1 max-h-56 space-y-1 overflow-y-auto rounded-lg border border-line bg-panel p-1">
            {loading && <p className="px-2 py-1 text-xs text-muted">Searching…</p>}
            {results.map((r) => (
              <button
                key={`${r.mediaType}-${r.tmdbId}`}
                type="button"
                onMouseDown={(e) => { e.preventDefault(); pick(r); }}
                className="flex w-full items-center gap-2 rounded-md p-1 text-left hover:bg-accent/10"
              >
                {r.posterUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.posterUrl} alt="" className="h-12 w-8 flex-none rounded object-cover" />
                ) : (
                  <span className="h-12 w-8 flex-none rounded bg-panel2" />
                )}
                <span className="min-w-0">
                  <span className="block truncate text-sm text-snow">{r.name}</span>
                  <span className="block text-xs text-muted">
                    {[r.year, r.mediaType === "tv" ? "TV" : "Film", r.rating != null ? `★ ${r.rating}` : null].filter(Boolean).join(" · ")}
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <input value={kv.name} onChange={(e) => set({ name: e.target.value })} placeholder="Name" className={inp} />
        <input value={kv.rating} onChange={(e) => set({ rating: e.target.value })} placeholder="Rating" className={inp} />
        <input value={kv.meta} onChange={(e) => set({ meta: e.target.value })} placeholder="Meta (2024 · Film)" className={inp} />
        <input value={kv.href} onChange={(e) => set({ href: e.target.value })} placeholder="Link (/title/…)" className={inp} />
      </div>
    </div>
  );
}

// ── Image (upload + caption + alt) ──────────────────────────────────────────

type ImageParts = { alt: string; url: string; caption: string };

function parseImage(source: string): ImageParts {
  const m = /!\[([^\]]*)\]\(([^)]*)\)/.exec(source);
  const isFigure = /:::figure/.test(source);
  const caption = isFigure
    ? source
        .split("\n")
        .filter((l) => l.trim() && !/^:::/.test(l.trim()) && !/!\[/.test(l))
        .join(" ")
        .trim()
    : "";
  return { alt: m?.[1] ?? "", url: m?.[2] ?? "", caption };
}

function buildImage(p: ImageParts): string {
  const md = `![${p.alt}](${p.url})`;
  return p.caption.trim() ? `:::figure\n${md}\n${p.caption.trim()}\n:::` : md;
}

export function ImageEditor({ source, onChange }: { source: string; onChange: (s: string) => void }) {
  const parts = parseImage(source);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const set = (patch: Partial<ImageParts>) => onChange(buildImage({ ...parts, ...patch }));

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setUploading(true);
    setErr(null);
    const { url, error } = await uploadImageToMedia(f);
    setUploading(false);
    if (error) setErr(error);
    else if (url) set({ url });
    e.target.value = "";
  };

  return (
    <div className="space-y-2">
      {parts.url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={parts.url} alt={parts.alt} className="max-h-48 w-full rounded-lg border border-line object-contain" />
      ) : (
        <div className="grid h-28 place-items-center rounded-lg border border-dashed border-line text-sm text-muted">No image yet</div>
      )}
      <div className="flex gap-2">
        <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className="shrink-0 rounded-lg border border-line px-3 py-1.5 text-sm font-medium text-[#cdcdd4] hover:border-accent/50 hover:text-accent-bright disabled:opacity-60">
          {uploading ? "Uploading…" : "Upload"}
        </button>
        <input value={parts.url} onChange={(e) => set({ url: e.target.value })} placeholder="or paste an image URL" className={inp} />
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} />
      </div>
      <input value={parts.alt} onChange={(e) => set({ alt: e.target.value })} placeholder="Alt text (accessibility & SEO)" className={inp} />
      <input value={parts.caption} onChange={(e) => set({ caption: e.target.value })} placeholder="Caption (optional)" className={inp} />
      {err && <p className="text-xs text-gold">{err}</p>}
    </div>
  );
}
