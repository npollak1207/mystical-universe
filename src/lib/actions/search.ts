"use server";

import { createSupabaseServerClient } from "@/lib/supabase/server";

export type UserHit = { username: string; display_name: string; avatar_url: string | null };

/** Lightweight user search for @mention autocomplete. */
export async function searchUsers(query: string): Promise<UserHit[]> {
  const term = query.trim();
  if (!term) return [];
  const supabase = await createSupabaseServerClient();
  const safe = term.replace(/[%,]/g, " ");
  const { data } = await supabase
    .from("profiles")
    .select("username, display_name, avatar_url")
    .or(`username.ilike.${safe}%,display_name.ilike.%${safe}%`)
    .limit(6);
  return (data ?? []) as UserHit[];
}
