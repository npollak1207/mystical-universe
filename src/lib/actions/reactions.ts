"use server";

import { refresh } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/dal";
import { notify } from "@/lib/actions/notifications";
import type { ReactionKind } from "@/lib/database.types";

const KINDS: ReactionKind[] = ["like", "love", "mind_blown", "scared", "fire"];

/** Toggle the current user's reaction of `kind` on an article. */
export async function toggleReaction(
  articleId: string,
  kind: ReactionKind,
): Promise<{ reacted: boolean }> {
  const profile = await requireProfile();
  if (!KINDS.includes(kind)) return { reacted: false };
  const supabase = await createSupabaseServerClient();

  const { data: existing } = await supabase
    .from("reactions")
    .select("kind")
    .eq("article_id", articleId)
    .eq("user_id", profile.id)
    .eq("kind", kind)
    .maybeSingle();

  if (existing) {
    await supabase
      .from("reactions")
      .delete()
      .eq("article_id", articleId)
      .eq("user_id", profile.id)
      .eq("kind", kind);
    refresh();
    return { reacted: false };
  }

  await supabase
    .from("reactions")
    .insert({ article_id: articleId, user_id: profile.id, kind });

  // Notify the article's author that someone reacted.
  const { data: article } = await supabase
    .from("articles")
    .select("author_id")
    .eq("id", articleId)
    .maybeSingle();
  if (article?.author_id) {
    await notify({
      recipientId: article.author_id,
      actorId: profile.id,
      kind: "reaction",
      articleId,
    });
  }

  refresh();
  return { reacted: true };
}
