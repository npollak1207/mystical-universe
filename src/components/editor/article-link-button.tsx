"use client";

import { useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";

/**
 * Toolbar control for linking to another article on the site. Searches the
 * shared /api/search/suggest endpoint and inserts a real relative link
 * (/article/slug) at the cursor — the markdown renderer treats relative links
 * as same-tab internal navigation.
 */

type Suggestion = { id: string; kind: string; href: string; primary: string; sub?: string | null };

export function ArticleLinkButton({ editor }: { editor: Editor }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  useEffect(() => {
    // Results are gated on q length in render, so we don't clear synchronously
    // here — just skip fetching until there's a usable query.
    if (!open || q.trim().length < 2) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      if (cancelled) return;
      setLoading(true);
      try {
        const res = await fetch(`/api/search/suggest?q=${encodeURIComponent(q.trim())}`);
        const data = (await res.json()) as { items?: Suggestion[] };
        if (!cancelled) setResults((data.items ?? []).filter((i) => i.kind === "article"));
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q, open]);

  const insert = (s: Suggestion) => {
    const attrs = { href: s.href, target: "_self", rel: "noopener noreferrer" };
    const sel = editor.state.selection;
    if (!sel.empty) {
      // Turn the current selection into a link to the chosen article.
      editor.chain().focus().extendMarkRange("link").setLink(attrs).run();
    } else {
      // No selection — drop the article title in as a link.
      editor.chain().focus().insertContent({ type: "text", text: s.primary, marks: [{ type: "link", attrs }] }).run();
    }
    setOpen(false);
    setQ("");
  };

  return (
    <div ref={boxRef} className="relative inline-block">
      <button
        type="button"
        className="rounded-md px-2 py-1 text-sm font-medium text-[#cdcdd4] transition hover:bg-accent/10 hover:text-accent-bright"
        onClick={() => setOpen((o) => !o)}
        title="Link to another article"
      >
        ↪ Article
      </button>
      {open && (
        <div className="absolute z-50 mt-1 w-72 rounded-xl border border-line bg-panel p-2 shadow-xl">
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search articles…"
            className="w-full rounded-lg border border-line bg-panel2 px-3 py-1.5 text-sm text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none"
          />
          <div className="mt-1 max-h-60 overflow-y-auto">
            {loading && <p className="px-2 py-2 text-xs text-muted">Searching…</p>}
            {!loading && q.trim().length >= 2 && results.length === 0 && (
              <p className="px-2 py-2 text-xs text-muted">No articles found.</p>
            )}
            {results.map((s) => (
              <button
                key={s.id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  insert(s);
                }}
                className="block w-full rounded-md px-2 py-1.5 text-left text-sm text-[#cdcdd4] transition hover:bg-accent/10 hover:text-accent-bright"
              >
                {s.primary}
                {s.sub && <span className="ml-1 text-xs text-muted">{s.sub}</span>}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
