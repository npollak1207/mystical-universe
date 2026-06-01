import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ARTICLE_SELECT, mapArticle, type RawArticle } from "@/lib/queries";
import type {
  ArticleWithRelations,
  FollowTarget,
  NotificationWithContext,
  ReactionKind,
} from "@/lib/database.types";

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

export async function isFollowing(
  followerId: string,
  targetType: FollowTarget,
  targetId: string,
): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("follows")
    .select("target_id")
    .eq("follower_id", followerId)
    .eq("target_type", targetType)
    .eq("target_id", targetId)
    .maybeSingle();
  return Boolean(data);
}

/** Articles from everything the user follows: authors, categories, titles, tags. */
export async function getFollowingFeed(
  followerId: string,
  limit = 30,
): Promise<ArticleWithRelations[]> {
  const supabase = await createSupabaseServerClient();

  const { data: follows } = await supabase
    .from("follows")
    .select("target_type, target_id")
    .eq("follower_id", followerId);

  const rows = (follows ?? []) as { target_type: FollowTarget; target_id: string }[];
  const users = rows.filter((r) => r.target_type === "user").map((r) => r.target_id);
  const categories = rows.filter((r) => r.target_type === "category").map((r) => r.target_id);
  const titles = rows.filter((r) => r.target_type === "title").map((r) => r.target_id);
  const tags = rows.filter((r) => r.target_type === "tag").map((r) => r.target_id);

  if (!users.length && !categories.length && !titles.length && !tags.length) return [];

  // Tag follows → resolve to article ids via the join table.
  let tagArticleIds: string[] = [];
  if (tags.length) {
    const { data: tagRows } = await supabase
      .from("article_tags")
      .select("article_id")
      .in("tag_id", tags);
    tagArticleIds = [...new Set((tagRows ?? []).map((r) => (r as { article_id: string }).article_id))];
  }

  // Build an OR filter across the followed dimensions.
  const ors: string[] = [];
  if (users.length) ors.push(`author_id.in.(${users.join(",")})`);
  if (categories.length) ors.push(`category_id.in.(${categories.join(",")})`);
  if (titles.length) ors.push(`title_id.in.(${titles.join(",")})`);
  if (tagArticleIds.length) ors.push(`id.in.(${tagArticleIds.join(",")})`);
  if (!ors.length) return [];

  const { data } = await supabase
    .from("articles")
    .select(ARTICLE_SELECT)
    .eq("status", "published")
    .or(ors.join(","))
    .order("published_at", { ascending: false })
    .limit(limit);

  return (data ?? []).map((r) => mapArticle(r as RawArticle));
}

export async function getNotifications(
  recipientId: string,
  limit = 40,
): Promise<NotificationWithContext[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("notifications")
    .select(
      `*,
       actor:profiles!notifications_actor_id_fkey(id, username, display_name, avatar_url),
       article:articles(slug, title)`,
    )
    .eq("recipient_id", recipientId)
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data ?? []) as unknown as NotificationWithContext[];
}

export async function getUnreadNotificationCount(recipientId: string): Promise<number> {
  const supabase = await createSupabaseServerClient();
  const { count } = await supabase
    .from("notifications")
    .select("*", { count: "exact", head: true })
    .eq("recipient_id", recipientId)
    .is("read_at", null);
  return count ?? 0;
}
