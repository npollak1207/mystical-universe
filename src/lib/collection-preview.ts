// Server-only: count + sample the PUBLISHED articles a rule set matches. Shared
// by the web and mobile preview endpoints. Rules only (overrides/cap are applied
// at materialization time).

import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { articleMatchesRules, type EvaluableArticle } from "@/lib/collection-rules";
import type { CollectionRules } from "@/lib/database.types";

const FIELDS =
  "id, slug, kind, source, category_id, title_id, author_id, featured, hero_image_url, review_score, view_count, published_at, title, dek, body";

interface Row extends EvaluableArticle {
  id: string;
  slug: string;
}

export interface RulePreview {
  count: number;
  sample: { title: string; slug: string }[];
}

export async function previewRules(rules: CollectionRules | null): Promise<RulePreview> {
  if (!rules) return { count: 0, sample: [] };

  const supabase = createSupabaseAdminClient();
  const [{ data: arts }, { data: tagRows }] = await Promise.all([
    supabase.from("articles").select(FIELDS).eq("status", "published").is("deleted_at", null),
    supabase.from("article_tags").select("article_id, tag_id"),
  ]);

  const tagMap = new Map<string, Set<string>>();
  for (const r of (tagRows ?? []) as { article_id: string; tag_id: string }[]) {
    const set = tagMap.get(r.article_id) ?? new Set<string>();
    set.add(r.tag_id);
    tagMap.set(r.article_id, set);
  }
  const now = Date.now();

  const matches = ((arts ?? []) as Row[]).filter((a) =>
    articleMatchesRules(a, tagMap.get(a.id) ?? new Set(), rules, now),
  );
  matches.sort(
    (a, b) =>
      (b.published_at ? new Date(b.published_at).getTime() : 0) -
      (a.published_at ? new Date(a.published_at).getTime() : 0),
  );

  return {
    count: matches.length,
    sample: matches.slice(0, 8).map((a) => ({ title: a.title, slug: a.slug })),
  };
}
