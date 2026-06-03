"use server";

import { refresh } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/dal";

/** Toggle a bookmark for the current user. Returns the new state. */
export async function toggleBookmark(articleId: string): Promise<{ bookmarked: boolean }> {
  const profile = await requireProfile();
  const supabase = await createSupabaseServerClient();

  const { data: existing } = await supabase
    .from("bookmarks")
    .select("article_id")
    .eq("user_id", profile.id)
    .eq("article_id", articleId)
    .maybeSingle();

  if (existing) {
    await supabase.from("bookmarks").delete().eq("user_id", profile.id).eq("article_id", articleId);
    refresh();
    return { bookmarked: false };
  }

  await supabase.from("bookmarks").insert({ user_id: profile.id, article_id: articleId });
  refresh();
  return { bookmarked: true };
}

/** Toggle a bookmark on a post. Returns the new state. */
export async function togglePostBookmark(postId: string): Promise<{ bookmarked: boolean }> {
  const profile = await requireProfile();
  const supabase = await createSupabaseServerClient();

  const { data: existing } = await supabase
    .from("post_bookmarks")
    .select("post_id")
    .eq("user_id", profile.id)
    .eq("post_id", postId)
    .maybeSingle();

  if (existing) {
    await supabase.from("post_bookmarks").delete().eq("user_id", profile.id).eq("post_id", postId);
    refresh();
    return { bookmarked: false };
  }
  await supabase.from("post_bookmarks").insert({ user_id: profile.id, post_id: postId });
  refresh();
  return { bookmarked: true };
}
