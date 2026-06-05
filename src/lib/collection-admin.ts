// Server-only write helpers for collections, shared by the web server actions
// and the mobile API so both behave identically: every write is followed by a
// targeted membership resync. Callers handle cache revalidation with the
// returned `affectedSlugs`.

import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { syncCollectionMembership } from "@/lib/collection-sort";
import { slugify } from "@/lib/utils";
import type { CollectionRules, CollectionSortMode } from "@/lib/database.types";

export interface CollectionInput {
  id?: string | null;
  name: string;
  description?: string | null;
  coverImageUrl?: string | null;
  sortOrder?: number;
  sortMode?: CollectionSortMode;
  maxItems?: number | null;
  rules: CollectionRules | null;
}

/** Create or update a collection, then resync its membership. */
export async function upsertCollection(
  input: CollectionInput,
): Promise<{ id: string | null; slug: string | undefined; affectedSlugs: string[] }> {
  const supabase = createSupabaseAdminClient();
  const payload = {
    name: input.name,
    description: input.description || null,
    cover_image_url: input.coverImageUrl || null,
    sort_order: input.sortOrder ?? 0,
    sort_mode: input.sortMode ?? "newest",
    max_items: input.maxItems ?? null,
    rules: input.rules,
  };

  let id = input.id ?? null;
  let slug: string | undefined;
  if (id) {
    const { data } = await supabase.from("collections").update(payload).eq("id", id).select("id, slug").single();
    slug = (data as { slug?: string } | null)?.slug;
  } else {
    const { data } = await supabase
      .from("collections")
      .insert({ ...payload, slug: slugify(input.name) || "collection" })
      .select("id, slug")
      .single();
    id = (data as { id?: string } | null)?.id ?? null;
    slug = (data as { slug?: string } | null)?.slug;
  }

  const affectedSlugs = id ? (await syncCollectionMembership(id)).affectedSlugs : [];
  return { id, slug, affectedSlugs };
}

/** Delete a collection (article_collections + overrides cascade away). */
export async function removeCollection(id: string): Promise<void> {
  const supabase = createSupabaseAdminClient();
  await supabase.from("collections").delete().eq("id", id);
}

/** Set ("include"/"exclude") or clear (null) a manual override, then resync. */
export async function applyOverride(
  collectionId: string,
  articleId: string,
  mode: "include" | "exclude" | null,
): Promise<{ affectedSlugs: string[] }> {
  const supabase = createSupabaseAdminClient();
  if (mode === null) {
    await supabase
      .from("collection_overrides")
      .delete()
      .eq("collection_id", collectionId)
      .eq("article_id", articleId);
  } else {
    await supabase
      .from("collection_overrides")
      .upsert(
        { collection_id: collectionId, article_id: articleId, mode },
        { onConflict: "collection_id,article_id" },
      );
  }
  return { affectedSlugs: (await syncCollectionMembership(collectionId)).affectedSlugs };
}

/** Pin an article to a collection by slug (convenience for an "include"). */
export async function pinBySlug(
  collectionId: string,
  slug: string,
): Promise<{ affectedSlugs: string[] }> {
  const supabase = createSupabaseAdminClient();
  const { data } = await supabase
    .from("articles")
    .select("id")
    .eq("slug", slug)
    .is("deleted_at", null)
    .single();
  if (!data?.id) return { affectedSlugs: [] };
  return applyOverride(collectionId, data.id as string, "include");
}
