/**
 * Watch-party lifecycle, derived purely from the scheduled start time.
 * A party is "live" from its start until LIVE_WINDOW_MS later, then "ended".
 * Shared by server queries and client countdown UI (no server-only imports).
 */
export const LIVE_WINDOW_MS = 3 * 60 * 60 * 1000; // 3 hours

export type PartyStatus = "upcoming" | "live" | "ended";

export function partyStatus(scheduledAt: string, now: number = Date.now()): PartyStatus {
  const start = new Date(scheduledAt).getTime();
  if (now < start) return "upcoming";
  if (now < start + LIVE_WINDOW_MS) return "live";
  return "ended";
}
