"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/dal";

const ScoreSchema = z.coerce.number().min(0).max(10);

/** Upsert the current user's ★/10 rating for a title. */
export async function rateTitle(titleId: string, score: number): Promise<void> {
  const profile = await requireProfile();
  const parsed = ScoreSchema.safeParse(score);
  if (!parsed.success) return;

  const supabase = await createSupabaseServerClient();
  await supabase.from("title_ratings").upsert(
    {
      user_id: profile.id,
      title_id: titleId,
      score: parsed.data,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,title_id" },
  );
  // Rating something implies you've watched it.
  await supabase
    .from("title_watch")
    .upsert({ user_id: profile.id, title_id: titleId }, { onConflict: "user_id,title_id" });
  refresh();
}

/** Clear the current user's rating for a title. */
export async function removeRating(titleId: string): Promise<void> {
  const profile = await requireProfile();
  const supabase = await createSupabaseServerClient();
  await supabase.from("title_ratings").delete().eq("user_id", profile.id).eq("title_id", titleId);
  refresh();
}

/** Toggle the "watched" mark for a title. Returns the new state. */
export async function toggleWatched(titleId: string): Promise<{ watched: boolean }> {
  const profile = await requireProfile();
  const supabase = await createSupabaseServerClient();

  const { data: existing } = await supabase
    .from("title_watch")
    .select("title_id")
    .eq("user_id", profile.id)
    .eq("title_id", titleId)
    .maybeSingle();

  let watched: boolean;
  if (existing) {
    await supabase.from("title_watch").delete().eq("user_id", profile.id).eq("title_id", titleId);
    watched = false;
  } else {
    await supabase.from("title_watch").insert({ user_id: profile.id, title_id: titleId });
    watched = true;
  }
  refresh();
  return { watched };
}
