"use client";

import { useState } from "react";
import { deleteMedia } from "@/lib/actions/media";

export type MediaItem = {
  path: string;
  name: string;
  url: string;
  size: number | null;
};

function formatSize(bytes: number | null): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function MediaLibrary({ items }: { items: MediaItem[] }) {
  const [copied, setCopied] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"recent" | "name" | "size">("recent");

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(url);
      setTimeout(() => setCopied((c) => (c === url ? null : c)), 1500);
    } catch {
      // Clipboard blocked — no-op.
    }
  }

  if (items.length === 0) {
    return (
      <p className="rounded-2xl border border-line p-8 text-center text-muted">
        No uploads yet. Images you upload from the editor show up here.
      </p>
    );
  }

  const term = q.trim().toLowerCase();
  const filtered = items
    .filter((it) => !term || it.name.toLowerCase().includes(term))
    .sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      if (sort === "size") return (b.size ?? 0) - (a.size ?? 0);
      return 0; // "recent" — keep the incoming order (server returns newest first)
    });

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search uploads by name…"
          className="min-w-0 flex-1 rounded-xl border border-line bg-panel2 px-4 py-2 text-sm text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none"
        />
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as typeof sort)}
          className="rounded-xl border border-line bg-panel2 px-3 py-2 text-sm text-snow focus:border-accent focus:outline-none"
        >
          <option value="recent">Newest</option>
          <option value="name">Name (A–Z)</option>
          <option value="size">Largest</option>
        </select>
        <span className="text-xs text-muted">
          {filtered.length} of {items.length}
        </span>
      </div>

      {filtered.length === 0 ? (
        <p className="rounded-2xl border border-line p-8 text-center text-muted">
          No uploads match “{q}”.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {filtered.map((item) => (
        <div key={item.path} className="overflow-hidden rounded-2xl border border-line bg-panel">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={item.url} alt={item.name} className="aspect-video w-full bg-panel2 object-cover" />
          <div className="space-y-2 p-3">
            <p className="truncate text-xs text-muted" title={item.name}>
              {item.name}
            </p>
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted">{formatSize(item.size)}</span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => copy(item.url)}
                  className="font-medium text-accent-bright hover:text-accent-bright"
                >
                  {copied === item.url ? "Copied!" : "Copy URL"}
                </button>
                <form
                  action={deleteMedia}
                  onSubmit={(e) => {
                    if (!window.confirm(`Delete “${item.name}”? Articles still referencing it will break.`))
                      e.preventDefault();
                  }}
                >
                  <input type="hidden" name="path" value={item.path} />
                  <button type="submit" className="text-muted hover:text-accent-bright">
                    Delete
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>
          ))}
        </div>
      )}
    </div>
  );
}
