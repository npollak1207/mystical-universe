"use client";

import { useEffect, useRef, useState, type ComponentType } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { Search, Film, FileText, Quote, List, Bookmark } from "@/components/icons";
import type { SearchSuggestions, SuggestItem, SuggestKind } from "@/lib/social";
import { cn } from "@/lib/utils";

const KIND_ICON: Partial<Record<SuggestKind, ComponentType<{ className?: string }>>> = {
  title: Film,
  article: FileText,
  post: Quote,
  list: List,
  collection: Bookmark,
};

/**
 * Inline search field with typeahead. Debounced lookups hit `/api/search/suggest`
 * (which searches titles, the live TMDB catalog, people, articles, posts, lists,
 * tags, and collections) and render a grouped, keyboard-navigable dropdown;
 * Enter with nothing highlighted — or the form submit — falls back to `/search`.
 *
 * Used in the desktop header (`enableShortcut` adds a ⌘K focus shortcut + hint)
 * and the mobile menu (`onNavigate` closes the sheet after navigating).
 */
export function SearchBar({
  className,
  enableShortcut = false,
  onNavigate,
}: {
  className?: string;
  enableShortcut?: boolean;
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [data, setData] = useState<SearchSuggestions | null>(null);
  const [loading, setLoading] = useState(false);
  const [openList, setOpenList] = useState(false);
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(-1);

  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const query = value.trim();
  const items: SuggestItem[] = data?.items ?? [];

  // Debounced suggestion fetch. All state updates live in the timeout callback
  // (not the effect body) so a keystroke doesn't trigger a cascading render.
  useEffect(() => {
    if (!query) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search/suggest?q=${encodeURIComponent(query)}`, { signal: ctrl.signal });
        if (!res.ok) throw new Error("bad status");
        setData((await res.json()) as SearchSuggestions);
        setActive(-1);
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setData(null);
          setActive(-1);
        }
      } finally {
        setLoading(false);
      }
    }, 200);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query]);

  // Close the dropdown on an outside click.
  useEffect(() => {
    if (!openList) return;
    function onDoc(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpenList(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [openList]);

  // ⌘K / Ctrl+K (and "/") focus the bar — desktop header only.
  useEffect(() => {
    if (!enableShortcut) return;
    function onKey(e: KeyboardEvent) {
      const k = e.key?.toLowerCase();
      if (!k) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      const typing = tag === "INPUT" || tag === "TEXTAREA" || (e.target as HTMLElement)?.isContentEditable;
      if ((k === "k" && (e.metaKey || e.ctrlKey)) || (k === "/" && !typing)) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enableShortcut]);

  const go = (href: string) => {
    setOpenList(false);
    setValue("");
    inputRef.current?.blur();
    onNavigate?.();
    router.push(href);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (active >= 0 && items[active]) return go(items[active].href);
    if (!query) return;
    go(`/search?q=${encodeURIComponent(query)}`);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      setOpenList(false);
      inputRef.current?.blur();
      return;
    }
    if (!openList || items.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, items.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, -1));
    }
  };

  const show = openList && Boolean(query);

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <form action="/search" method="get" role="search" onSubmit={submit} className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted" />
        <input
          ref={inputRef}
          type="text"
          name="q"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setOpenList(true);
          }}
          onFocus={() => {
            setFocused(true);
            setOpenList(true);
          }}
          onBlur={() => setFocused(false)}
          onKeyDown={onKeyDown}
          placeholder="Search anything…"
          aria-label="Search"
          autoComplete="off"
          role="combobox"
          aria-expanded={show}
          aria-controls="search-suggest-list"
          aria-autocomplete="list"
          aria-activedescendant={show && active >= 0 ? `search-suggest-opt-${active}` : undefined}
          className="w-full rounded-lg border border-line bg-panel2/60 py-2 pl-9 pr-9 text-sm text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none"
        />

        {value ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setValue("");
              inputRef.current?.focus();
            }}
            className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted transition hover:text-snow"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-4 w-4">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        ) : (
          enableShortcut &&
          !focused && (
            <kbd className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 rounded border border-line px-1.5 py-0.5 font-sans text-[0.65rem] font-medium text-muted lg:block">
              ⌘K
            </kbd>
          )
        )}
      </form>

      {show && (
        <div
          id="search-suggest-list"
          role="listbox"
          aria-label="Search suggestions"
          className="absolute left-0 right-0 top-full z-[90] mt-2 max-h-80 overflow-y-auto rounded-xl border border-line bg-panel2 p-1 shadow-xl"
        >
          {items.length === 0 ? (
            <p className="px-3 py-2 text-sm text-muted">
              {loading || !data ? "Searching…" : `No matches for “${query}”.`}
            </p>
          ) : (
            items.map((it, i) => {
              const Icon = KIND_ICON[it.kind];
              const header = i === 0 || items[i - 1].group !== it.group ? it.group : null;
              return (
                <div key={it.id}>
                  {header && <p className="kicker px-2 pb-0.5 pt-1.5">{header}</p>}
                  <Link
                    href={it.href}
                    id={`search-suggest-opt-${i}`}
                    role="option"
                    aria-selected={active === i}
                    onClick={() => go(it.href)}
                    onMouseEnter={() => setActive(i)}
                    className={cn(
                      "flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm transition",
                      active === i ? "bg-accent/10 text-accent-bright" : "text-[#cdcdd4]",
                    )}
                  >
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center text-muted">
                      {it.avatar ? (
                        <Avatar name={it.avatar.name} src={it.avatar.src} size={20} />
                      ) : Icon ? (
                        <Icon className="h-4 w-4" />
                      ) : (
                        <span className="text-sm font-semibold">#</span>
                      )}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{it.primary}</span>
                    {it.sub && <span className="shrink-0 text-xs text-muted">{it.sub}</span>}
                  </Link>
                </div>
              );
            })
          )}

          <div className="my-1 border-t border-line" />
          <button
            type="button"
            onClick={() => go(`/search?q=${encodeURIComponent(query)}`)}
            onMouseEnter={() => setActive(-1)}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm font-medium text-accent-bright transition hover:bg-accent/10"
          >
            <Search className="h-4 w-4 shrink-0" />
            See all results for “{query}”
          </button>
        </div>
      )}
    </div>
  );
}
