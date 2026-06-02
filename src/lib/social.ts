import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ReactionKind } from "@/lib/database.types";

/**
 * Per-user (cookie-aware, uncached) social reads. These depend on the signed-in
 * viewer, so they must NOT use `use cache` or the cookie-less public client.
 */

export type ReactionSummary = {
  counts: Record<ReactionKind, number>;
  mine: ReactionKind[];
  total: number;
};

const EMPTY_COUNTS: Record<ReactionKind, number> = {
  like: 0,
  love: 0,
  mind_blown: 0,
  scared: 0,
  fire: 0,
};

export async function getReactionSummary(
  articleId: string,
  viewerId: string | null,
): Promise<ReactionSummary> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("reactions")
    .select("kind, user_id")
    .eq("article_id", articleId);

  const counts = { ...EMPTY_COUNTS };
  const mine: ReactionKind[] = [];
  let total = 0;
  for (const r of (data ?? []) as { kind: ReactionKind; user_id: string }[]) {
    counts[r.kind] = (counts[r.kind] ?? 0) + 1;
    total += 1;
    if (viewerId && r.user_id === viewerId) mine.push(r.kind);
  }
  return { counts, mine, total };
}
