"use server";

import { refresh } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/dal";
import { FAVORITES_SLUG } from "@/lib/social";

type Supabase = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/** Find (or lazily create) the caller's reserved "Favorites" list. */
async function ensureFavoritesList(supabase: Supabase, ownerId: string): Promise<string> {
  const { data } = await supabase
    .from("user_lists")
    .select("id")
    .eq("owner_id", ownerId)
    .eq("slug", FAVORITES_SLUG)
    .maybeSingle();
  if (data) return (data as { id: string }).id;
  const { data: created } = await supabase
    .from("user_lists")
    .insert({ owner_id: ownerId, slug: FAVORITES_SLUG, title: "Favorites", is_public: true })
    .select("id")
    .single();
  return (created as { id: string }).id;
}

/** Toggle a title in the current user's favorites. Driven by a plain form. */
export async function toggleFavoriteTitle(formData: FormData) {
  const titleId = formData.get("titleId");
  if (typeof titleId !== "string" || !titleId) return;

  const profile = await requireProfile();
  const supabase = await createSupabaseServerClient();
  const listId = await ensureFavoritesList(supabase, profile.id);

  const { data: existing } = await supabase
    .from("user_list_items")
    .select("title_id")
    .eq("list_id", listId)
    .eq("title_id", titleId)
    .maybeSingle();

  if (existing) {
    await supabase.from("user_list_items").delete().eq("list_id", listId).eq("title_id", titleId);
  } else {
    await supabase
      .from("user_list_items")
      .upsert({ list_id: listId, title_id: titleId }, { onConflict: "list_id,title_id" });
  }
  refresh();
}
