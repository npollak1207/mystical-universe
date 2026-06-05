// Server-only sync engine: materializes the article_collections junction from
// each collection's smart rules + manual overrides, and writes a `position` so
// reads just `order by position`. Used by the cron (full reconcile, dirty-flag
// guarded) and the save actions (targeted recompute). Callers handle cache
// revalidation using the returned `affectedSlugs`.

import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import {
  articleMatchesRules,
  rulesUseRelativeTime,
  type EvaluableArticle,
} from "@/lib/collection-rules";
import type { CollectionRules, CollectionSortMode } from "@/lib/database.types";

type Supa = ReturnType<typeof createSupabaseAdminClient>;

export interface SortChange {
  inserted: number;
  deleted: number;
  reordered: number;
  affectedSlugs: string[];
  skipped?: boolean;
}

const ARTICLE_FIELDS =
  "id, kind, source, category_id, title_id, author_id, featured, hero_image_url, review_score, view_count, published_at, title, dek, body";

const EMPTY = new Set<string>();

interface ArticleRow extends EvaluableArticle {
  id: string;
}
interface CollectionRow {
  id: string;
  slug: string;
  rules: CollectionRules | null;
  sort_mode: CollectionSortMode;
  max_items: number | null;
}
interface Overrides {
  include: string[];
  exclude: Set<string>;
}
interface Ctx {
  articles: ArticleRow[];
  articleById: Map<string, ArticleRow>;
  tagMap: Map<string, Set<string>>;
  overrides: Map<string, Overrides>;
  now: number;
}

const COLLECTION_COLS = "id, slug, rules, sort_mode, max_items";

/** Load everything the evaluator needs: published articles, tags, overrides. */
async function loadContext(supabase: Supa): Promise<Ctx> {
  const [{ data: arts }, { data: tagRows }, { data: ovrRows }] = await Promise.all([
    supabase.from("articles").select(ARTICLE_FIELDS).eq("status", "published").is("deleted_at", null),
    supabase.from("article_tags").select("article_id, tag_id"),
    supabase.from("collection_overrides").select("collection_id, article_id, mode"),
  ]);

  const articles = (arts ?? []) as ArticleRow[];
  const articleById = new Map(articles.map((a) => [a.id, a]));

  const tagMap = new Map<string, Set<string>>();
  for (const r of (tagRows ?? []) as { article_id: string; tag_id: string }[]) {
    const set = tagMap.get(r.article_id) ?? new Set<string>();
    set.add(r.tag_id);
    tagMap.set(r.article_id, set);
  }

  const overrides = new Map<string, Overrides>();
  for (const r of (ovrRows ?? []) as {
    collection_id: string;
    article_id: string;
    mode: "include" | "exclude";
  }[]) {
    const e = overrides.get(r.collection_id) ?? { include: [], exclude: new Set<string>() };
    if (r.mode === "include") e.include.push(r.article_id);
    else e.exclude.add(r.article_id);
    overrides.set(r.collection_id, e);
  }

  return { articles, articleById, tagMap, overrides, now: Date.now() };
}

function comparator(mode: CollectionSortMode): (a: ArticleRow, b: ArticleRow) => number {
  const t = (a: ArticleRow) => (a.published_at ? new Date(a.published_at).getTime() : 0);
  switch (mode) {
    case "oldest":
      return (a, b) => t(a) - t(b);
    case "top_score":
      return (a, b) => (b.review_score ?? -1) - (a.review_score ?? -1) || t(b) - t(a);
    case "most_viewed":
      return (a, b) => b.view_count - a.view_count || t(b) - t(a);
    case "title_az":
      return (a, b) => a.title.localeCompare(b.title);
    case "newest":
    default:
      return (a, b) => t(b) - t(a);
  }
}

/** Ordered member ids for one collection: (rules ∪ pins) − exclusions, pins first, capped. */
function computeMembers(col: CollectionRow, ctx: Ctx): string[] {
  const ov = ctx.overrides.get(col.id) ?? { include: [], exclude: new Set<string>() };
  const cmp = comparator(col.sort_mode);
  const includeSet = new Set(ov.include);

  const matched: ArticleRow[] = [];
  if (col.rules) {
    for (const a of ctx.articles) {
      if (articleMatchesRules(a, ctx.tagMap.get(a.id) ?? EMPTY, col.rules, ctx.now)) matched.push(a);
    }
  }

  // Force-included (pinned) & still-published articles sort first.
  const pins = ov.include
    .map((id) => ctx.articleById.get(id))
    .filter((a): a is ArticleRow => !!a && !ov.exclude.has(a.id))
    .sort(cmp);
  const rest = matched
    .filter((a) => !includeSet.has(a.id) && !ov.exclude.has(a.id))
    .sort(cmp);

  let ordered = [...pins, ...rest].map((a) => a.id);
  if (col.max_items != null && col.max_items >= 0) ordered = ordered.slice(0, col.max_items);
  return ordered;
}

/** Diff desired (key→position) against existing rows and apply upserts/deletes. */
async function reconcile(
  supabase: Supa,
  ctx: Ctx,
  collections: CollectionRow[],
  scope: { collectionId?: string },
): Promise<SortChange> {
  let q = supabase.from("article_collections").select("article_id, collection_id, position");
  if (scope.collectionId) q = q.eq("collection_id", scope.collectionId);
  const { data: existingRows } = await q;

  const existing = new Map<string, number>();
  for (const r of (existingRows ?? []) as {
    article_id: string;
    collection_id: string;
    position: number;
  }[]) {
    existing.set(`${r.article_id}|${r.collection_id}`, r.position);
  }

  const desired = new Map<string, number>();
  const slugById = new Map<string, string>();
  for (const col of collections) {
    slugById.set(col.id, col.slug);
    computeMembers(col, ctx).forEach((articleId, idx) => {
      desired.set(`${articleId}|${col.id}`, idx);
    });
  }

  const toUpsert: { article_id: string; collection_id: string; position: number }[] = [];
  const toDeleteByCollection = new Map<string, string[]>();
  const affected = new Set<string>();
  let inserted = 0;
  let reordered = 0;
  let deleted = 0;

  for (const [k, pos] of desired) {
    const prev = existing.get(k);
    if (prev === undefined) inserted++;
    else if (prev !== pos) reordered++;
    if (prev === undefined || prev !== pos) {
      const [article_id, collection_id] = k.split("|");
      toUpsert.push({ article_id, collection_id, position: pos });
      affected.add(collection_id);
    }
  }
  for (const k of existing.keys()) {
    if (!desired.has(k)) {
      const [article_id, collection_id] = k.split("|");
      const list = toDeleteByCollection.get(collection_id) ?? [];
      list.push(article_id);
      toDeleteByCollection.set(collection_id, list);
      affected.add(collection_id);
      deleted++;
    }
  }

  for (const [collection_id, ids] of toDeleteByCollection) {
    for (let i = 0; i < ids.length; i += 200) {
      await supabase
        .from("article_collections")
        .delete()
        .eq("collection_id", collection_id)
        .in("article_id", ids.slice(i, i + 200));
    }
  }
  for (let i = 0; i < toUpsert.length; i += 500) {
    await supabase
      .from("article_collections")
      .upsert(toUpsert.slice(i, i + 500), { onConflict: "article_id,collection_id" });
  }

  return {
    inserted,
    deleted,
    reordered,
    affectedSlugs: Array.from(affected)
      .map((id) => slugById.get(id))
      .filter((s): s is string => Boolean(s)),
  };
}

/** Cron may skip a full reconcile when nothing relevant changed since last run. */
async function canSkip(supabase: Supa): Promise<boolean> {
  const { data: state } = await supabase
    .from("collection_sort_state")
    .select("last_run_at")
    .eq("id", true)
    .single();
  const lastRun = (state as { last_run_at: string | null } | null)?.last_run_at;
  if (!lastRun) return false;

  // Relative-time rules (e.g. "last 30 days") change membership as time passes,
  // so we can never skip when one is in play.
  const { data: cols } = await supabase.from("collections").select("rules");
  for (const c of (cols ?? []) as { rules: CollectionRules | null }[]) {
    if (rulesUseRelativeTime(c.rules)) return false;
  }

  // Otherwise skip only if no article has changed (the articles_touch_updated_at
  // trigger bumps updated_at on every insert/edit/soft-delete).
  const { data: latest } = await supabase
    .from("articles")
    .select("updated_at")
    .order("updated_at", { ascending: false })
    .limit(1);
  const latestUpdated = (latest?.[0] as { updated_at: string } | undefined)?.updated_at;
  if (!latestUpdated) return true;
  return new Date(latestUpdated).getTime() <= new Date(lastRun).getTime();
}

/** Full reconcile of every collection. (Cron job — dirty-flag guarded.) */
export async function syncAllCollections(opts: { force?: boolean } = {}): Promise<SortChange> {
  const supabase = createSupabaseAdminClient();
  if (!opts.force && (await canSkip(supabase))) {
    return { inserted: 0, deleted: 0, reordered: 0, affectedSlugs: [], skipped: true };
  }
  const ctx = await loadContext(supabase);
  const { data: cols } = await supabase.from("collections").select(COLLECTION_COLS);
  const res = await reconcile(supabase, ctx, (cols ?? []) as CollectionRow[], {});
  await supabase
    .from("collection_sort_state")
    .update({ last_run_at: new Date().toISOString() })
    .eq("id", true);
  return res;
}

/** Recompute one collection (after it is created/edited or its overrides change). */
export async function syncCollectionMembership(collectionId: string): Promise<SortChange> {
  const supabase = createSupabaseAdminClient();
  const ctx = await loadContext(supabase);
  const { data: col } = await supabase.from("collections").select(COLLECTION_COLS).eq("id", collectionId).single();
  if (!col) return { inserted: 0, deleted: 0, reordered: 0, affectedSlugs: [] };
  return reconcile(supabase, ctx, [col as CollectionRow], { collectionId });
}

/**
 * Recompute after an article changes. Ordering ripples across a collection's
 * other members, so this is a full reconcile (cheap — only diffs are written).
 */
export async function syncArticleMembership(_articleId: string): Promise<SortChange> {
  return syncAllCollections({ force: true });
}
