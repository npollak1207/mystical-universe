"use client";

import { useEffect, useRef, useState } from "react";
import { searchTmdbTitles } from "@/lib/actions/tmdb";
import { uploadImageToMedia } from "@/lib/upload";
import type { TmdbResult } from "@/lib/tmdb";
import type { Editor } from "@tiptap/react";
import { FONT_OPTIONS, FONT_GROUPS, fontVar } from "@/lib/article-fonts";

/**
 * Rich source editors for specific rawBlock kinds, used inside the editor's
 * RawBlockView so the markdown source stays the single source of truth (fields
 * parse from / emit to it).
 */

const inp =
  "w-full rounded-lg border border-line bg-panel2 px-2.5 py-1.5 text-sm text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none";
const sel = "rounded-lg border border-line bg-panel2 px-2 py-1.5 text-sm text-snow focus:border-accent focus:outline-none";

// ── Directive option helpers (operate on the opening ::: line) ──────────────

function splitArgs(arg: string): { text: string; opts: Record<string, string> } {
  const opts: Record<string, string> = {};
  const words: string[] = [];
  const re = /([a-zA-Z][\w-]*)=("[^"]*"|\S+)|("[^"]*"|\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(arg))) {
    if (m[1]) opts[m[1].toLowerCase()] = (m[2] ?? "").replace(/^"|"$/g, "");
    else if (m[3]) words.push(m[3].replace(/^"|"$/g, ""));
  }
  return { text: words.join(" "), opts };
}

type Opening = { type: string; text: string; opts: Record<string, string>; body: string };

function parseOpening(source: string): Opening {
  const nl = source.indexOf("\n");
  const first = (nl === -1 ? source : source.slice(0, nl)).trim();
  const body = nl === -1 ? "" : source.slice(nl + 1);
  const m = /^:::\s*([a-zA-Z][\w-]*)\s*(.*)$/.exec(first);
  if (!m) return { type: "", text: "", opts: {}, body: source };
  const { text, opts } = splitArgs(m[2]);
  return { type: m[1].toLowerCase(), text, opts, body };
}

function buildOpening(o: Opening): string {
  const optStr = Object.entries(o.opts)
    .filter(([, v]) => v !== "" && v != null)
    .map(([k, v]) => `${k}=${/\s/.test(v) ? `"${v}"` : v}`)
    .join(" ");
  const head = [`:::${o.type}`, o.text, optStr].filter(Boolean).join(" ");
  return o.body ? `${head}\n${o.body}` : head;
}

const ALIGN_OPTS = [
  { v: "", label: "Default" },
  { v: "left", label: "Left" },
  { v: "center", label: "Center" },
  { v: "right", label: "Right" },
];

/** Options popover contents for directive blocks (callout, rating, etc.). */
export function BlockOptions({ kind, source, onChange }: { kind: string; source: string; onChange: (s: string) => void }) {
  const o = parseOpening(source);
  const setOpt = (k: string, v: string) => onChange(buildOpening({ ...o, opts: { ...o.opts, [k]: v } }));
  const setType = (t: string) => onChange(buildOpening({ ...o, type: t }));

  const alignField = (
    <label className="flex items-center gap-2 text-xs text-muted">
      Align
      <select value={o.opts.align ?? ""} onChange={(e) => setOpt("align", e.target.value)} className={sel}>
        {ALIGN_OPTS.map((a) => <option key={a.v} value={a.v}>{a.label}</option>)}
      </select>
    </label>
  );

  if (kind === "callout") {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs text-muted">
          Style
          <select value={o.type} onChange={(e) => setType(e.target.value)} className={sel}>
            {["note", "tip", "info", "warning", "danger"].map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-xs text-muted">
          Icon
          <input value={o.opts.icon ?? ""} onChange={(e) => setOpt("icon", e.target.value)} placeholder="emoji" className={`${inp} w-20`} />
        </label>
        {alignField}
      </div>
    );
  }
  if (kind === "rating") {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs text-muted">
          Out of
          <input value={o.opts.max ?? ""} onChange={(e) => setOpt("max", e.target.value)} placeholder="10" className={`${inp} w-16`} />
        </label>
        <label className="flex items-center gap-2 text-xs text-muted">
          Style
          <select value={o.opts.style ?? ""} onChange={(e) => setOpt("style", e.target.value)} className={sel}>
            <option value="">Number</option>
            <option value="stars">Stars</option>
          </select>
        </label>
        {alignField}
      </div>
    );
  }
  return <div className="flex flex-wrap items-center gap-3">{alignField}</div>;
}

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

type ImageParts = { alt: string; url: string; caption: string; opts: Record<string, string> };

function parseImage(source: string): ImageParts {
  const m = /!\[([^\]]*)\]\(([^)]*)\)/.exec(source);
  const opts: Record<string, string> = {};
  let caption = "";
  if (/:::figure/.test(source)) {
    const first = source.split("\n")[0].trim();
    const mm = /^:::figure\s*(.*)$/.exec(first);
    if (mm) Object.assign(opts, splitArgs(mm[1]).opts);
    caption = source
      .split("\n")
      .filter((l) => l.trim() && !/^:::/.test(l.trim()) && !/!\[/.test(l))
      .join(" ")
      .trim();
  }
  return { alt: m?.[1] ?? "", url: m?.[2] ?? "", caption, opts };
}

function buildImage(p: ImageParts): string {
  const md = `![${p.alt}](${p.url})`;
  const optStr = Object.entries(p.opts)
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}=${v}`)
    .join(" ");
  if (!p.caption.trim() && !optStr) return md;
  const head = optStr ? `:::figure ${optStr}` : ":::figure";
  return `${head}\n${md}${p.caption.trim() ? `\n${p.caption.trim()}` : ""}\n:::`;
}

export function ImageEditor({ source, onChange }: { source: string; onChange: (s: string) => void }) {
  const parts = parseImage(source);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const set = (patch: Partial<ImageParts>) => onChange(buildImage({ ...parts, ...patch }));
  const setOpt = (k: string, v: string) => set({ opts: { ...parts.opts, [k]: v } });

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
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs text-muted">
          Size
          <select value={parts.opts.size ?? ""} onChange={(e) => setOpt("size", e.target.value)} className={sel}>
            <option value="">Default</option>
            <option value="s">Small</option>
            <option value="m">Medium</option>
            <option value="l">Large</option>
            <option value="full">Full</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-xs text-muted">
          Align
          <select value={parts.opts.align ?? ""} onChange={(e) => setOpt("align", e.target.value)} className={sel}>
            {ALIGN_OPTS.map((a) => <option key={a.v} value={a.v}>{a.label}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-xs text-muted">
          <input type="checkbox" checked={Boolean(parts.opts.rounded)} onChange={(e) => setOpt("rounded", e.target.checked ? "1" : "")} className="h-3.5 w-3.5 accent-grape" /> Rounded
        </label>
        <label className="flex items-center gap-1.5 text-xs text-muted">
          <input type="checkbox" checked={Boolean(parts.opts.border)} onChange={(e) => setOpt("border", e.target.checked ? "1" : "")} className="h-3.5 w-3.5 accent-grape" /> Border
        </label>
      </div>
      {err && <p className="text-xs text-gold">{err}</p>}
    </div>
  );
}

// ── Color / highlight dropdown for the bubble menu ──────────────────────────

const TEXT_COLORS = ["#a78bfa", "#f87171", "#34d399", "#fbbf24", "#60a5fa", "#fb7185", "#ffffff"];
const HL_COLORS = ["#fde68a", "#bbf7d0", "#fbcfe8", "#bfdbfe", "#ddd6fe"];

export function ColorMenu({ editor }: { editor: Editor }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const swatch = "h-5 w-5 rounded-full border border-line";
  return (
    <div ref={ref} className="relative inline-block">
      <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen((o) => !o)} className="rounded-md px-2 py-1 text-sm font-medium text-snow hover:bg-accent/20" title="Color & highlight">A▾</button>
      {open && (
        <div className="absolute z-50 mt-1 w-56 rounded-xl border border-line bg-panel p-3 shadow-xl">
          <p className="kicker mb-1.5">Text color</p>
          <div className="flex flex-wrap items-center gap-1.5">
            {TEXT_COLORS.map((c) => (
              <button key={c} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => editor.chain().focus().setColor(c).run()} className={swatch} style={{ background: c }} title={c} />
            ))}
            <input type="color" onChange={(e) => editor.chain().focus().setColor(e.target.value).run()} className="h-5 w-5 cursor-pointer rounded-full border border-line bg-transparent p-0" title="Custom color" />
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => editor.chain().focus().unsetColor().run()} className="text-xs text-muted hover:text-accent-bright">clear</button>
          </div>
          <p className="kicker mb-1.5 mt-3">Highlight</p>
          <div className="flex flex-wrap items-center gap-1.5">
            {HL_COLORS.map((c) => (
              <button key={c} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => editor.chain().focus().setHighlight({ color: c }).run()} className={swatch} style={{ background: c }} title={c} />
            ))}
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => editor.chain().focus().unsetHighlight().run()} className="text-xs text-muted hover:text-accent-bright">clear</button>
          </div>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => editor.chain().focus().unsetAllMarks().run()} className="mt-3 w-full rounded-md border border-line py-1 text-xs text-muted hover:text-accent-bright">Clear all formatting</button>
        </div>
      )}
    </div>
  );
}

// ── Inline font picker for the bubble menu ──────────────────────────────────

export function FontMenu({ editor }: { editor: Editor }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  return (
    <div ref={ref} className="relative inline-block">
      <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen((o) => !o)} className="rounded-md px-2 py-1 text-sm font-medium text-snow hover:bg-accent/20" title="Font">Font▾</button>
      {open && (
        <div className="absolute z-50 mt-1 max-h-72 w-52 overflow-y-auto rounded-xl border border-line bg-panel p-2 shadow-xl">
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => editor.chain().focus().unsetFontFamily().run()} className="mb-1 w-full rounded-md px-2 py-1 text-left text-xs text-muted hover:bg-accent/10 hover:text-accent-bright">Default font</button>
          {FONT_GROUPS.map((g) => (
            <div key={g} className="mb-1">
              <p className="kicker px-2 py-0.5">{g}</p>
              {FONT_OPTIONS.filter((f) => f.group === g).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => editor.chain().focus().setFontFamily(fontVar(f.key)).run()}
                  className="block w-full rounded-md px-2 py-1 text-left text-sm text-[#cdcdd4] hover:bg-accent/10 hover:text-accent-bright"
                  style={{ fontFamily: fontVar(f.key) }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
