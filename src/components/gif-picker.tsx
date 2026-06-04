"use client";

import { useEffect, useRef, useState } from "react";
import { searchGifs, type GifHit } from "@/lib/actions/gifs";

export function GifPicker({ onPick, onClose }: { onPick: (gif: GifHit) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<GifHit[]>([]);
  const [loading, setLoading] = useState(true);
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Initial featured/trending load, then debounced search as the user types.
  useEffect(() => {
    let live = true;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      if (live) setLoading(true);
      const res = await searchGifs(q);
      if (live) {
        setHits(res);
        setLoading(false);
      }
    }, q ? 300 : 0);
    return () => {
      live = false;
    };
  }, [q]);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div ref={ref} className="absolute z-40 mt-2 w-80 rounded-2xl border border-line bg-panel2 p-3 shadow-2xl">
      <input
        autoFocus
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search GIFs"
        className="mb-2 w-full rounded-xl border border-line bg-panel px-3 py-2 text-sm text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none"
      />
      {loading ? (
        <p className="py-6 text-center text-sm text-muted">Loading…</p>
      ) : hits.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">No GIFs found.</p>
      ) : (
        <div className="grid max-h-72 grid-cols-2 gap-1 overflow-y-auto">
          {hits.map((g) => (
            <button key={g.id} type="button" onClick={() => onPick(g)} className="overflow-hidden rounded-lg">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={g.preview} alt={g.alt} loading="lazy" className="h-28 w-full object-cover transition hover:opacity-80" />
            </button>
          ))}
        </div>
      )}
      <p className="mt-2 text-center text-[10px] text-muted">Powered by KLIPY</p>
    </div>
  );
}
