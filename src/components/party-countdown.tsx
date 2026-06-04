"use client";

import { useEffect, useState } from "react";
import { partyStatus, type PartyStatus } from "@/lib/party-status";

function formatRemaining(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}

/**
 * Live status pill + countdown, computed on the client (avoids SSR time
 * mismatch). `variant="badge"` is the compact list version.
 */
export function PartyCountdown({ scheduledAt, variant = "full" }: { scheduledAt: string; variant?: "full" | "badge" }) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setNow(Date.now()));
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(t);
    };
  }, []);

  if (now === null) return null; // first paint: nothing, fills in on mount
  const status: PartyStatus = partyStatus(scheduledAt, now);
  const start = new Date(scheduledAt).getTime();

  if (status === "live") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/15 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-red-400">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-400" /> Live now
      </span>
    );
  }
  if (status === "ended") {
    return <span className="rounded-full bg-faint px-2.5 py-0.5 text-xs font-semibold text-muted">Ended</span>;
  }
  // upcoming
  return (
    <span
      className={
        variant === "badge"
          ? "inline-flex items-center gap-1 rounded-full bg-accent/15 px-2.5 py-0.5 text-xs font-semibold text-accent-bright"
          : "inline-flex items-center gap-1.5 rounded-full bg-accent/15 px-3 py-1 text-sm font-semibold text-accent-bright"
      }
    >
      Starts in {formatRemaining(start - now)}
    </span>
  );
}
