"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { addTitleToList } from "@/lib/actions/lists";

/** Dropdown to add a title to one of the current user's lists. */
export function AddToList({
  titleId,
  lists,
  signedIn,
}: {
  titleId: string;
  lists: { id: string; title: string }[];
  signedIn: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const [, startTransition] = useTransition();

  if (!signedIn) {
    return (
      <Link
        href="/login"
        className="rounded-full border border-line px-4 py-1.5 text-sm font-medium text-[#cdcdd4] hover:border-accent/50 hover:text-accent-bright"
      >
        + Add to list
      </Link>
    );
  }

  function add(listId: string) {
    setAdded((s) => new Set(s).add(listId));
    startTransition(() => addTitleToList(listId, titleId));
  }

  return (
    <div className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="rounded-full border border-line px-4 py-1.5 text-sm font-medium text-[#cdcdd4] hover:border-accent/50 hover:text-accent-bright"
      >
        + Add to list
      </button>
      {open && (
        <div className="absolute z-20 mt-2 w-56 rounded-xl border border-line bg-panel2 p-2 shadow-xl">
          {lists.length === 0 ? (
            <p className="px-2 py-1.5 text-xs text-muted">No lists yet.</p>
          ) : (
            <ul className="max-h-60 overflow-auto">
              {lists.map((l) => (
                <li key={l.id}>
                  <button
                    type="button"
                    onClick={() => add(l.id)}
                    disabled={added.has(l.id)}
                    className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-sm text-snow hover:bg-accent/10 disabled:text-muted"
                  >
                    <span className="truncate">{l.title}</span>
                    {added.has(l.id) && <span className="text-accent-bright">✓</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Link
            href="/lists"
            className="mt-1 block rounded-lg px-2 py-1.5 text-sm text-accent-bright hover:bg-accent/10"
          >
            + New list…
          </Link>
        </div>
      )}
    </div>
  );
}
