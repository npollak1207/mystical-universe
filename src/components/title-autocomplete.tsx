"use client";

import { useMemo, useRef, useState } from "react";
import { Film } from "@/components/icons";

type Title = { id: string; name: string };

/**
 * Searchable typeahead for attaching a movie/show. Filters the provided list
 * client-side and emits the chosen id. Renders a chip once selected.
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
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selected = titles.find((t) => t.id === value) ?? null;

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return titles.slice(0, 8);
    return titles.filter((t) => t.name.toLowerCase().includes(q)).slice(0, 8);
  }, [titles, query]);

  if (selected) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent/10 px-3 py-1.5 text-sm text-accent-bright">
        <Film className="h-4 w-4" /> {selected.name}
        <button type="button" onClick={() => onChange("")} aria-label="Remove title" className="text-accent-bright/70 hover:text-accent-bright">
          ×
        </button>
      </span>
    );
  }

  return (
    <div className="relative">
      <input
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          blurTimer.current = setTimeout(() => setOpen(false), 150);
        }}
        placeholder="🎬 Attach a title…"
        className="w-44 rounded-full border border-line bg-panel2 px-3 py-1.5 text-sm text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none"
      />
      {open && matches.length > 0 && (
        <ul className="absolute z-30 mt-1 max-h-56 w-60 overflow-auto rounded-xl border border-line bg-panel2 p-1 shadow-xl">
          {matches.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  if (blurTimer.current) clearTimeout(blurTimer.current);
                  onChange(t.id);
                  setQuery("");
                  setOpen(false);
                }}
                className="block w-full truncate rounded-lg px-2 py-1.5 text-left text-sm text-snow hover:bg-accent/10 hover:text-accent-bright"
              >
                {t.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
