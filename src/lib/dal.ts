import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Profile, UserRole } from "@/lib/database.types";

/**
 * Data Access Layer — the single place authorization is enforced. Every gated
 * read/mutation funnels through here so checks live next to the data, not in
 * layouts. Memoized per-request with React.cache to avoid duplicate queries.
 */

/** Returns the current user's profile, or null if signed out. Never redirects. */
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  return (data as Profile) ?? null;
});

/** Require a signed-in user; redirect to /login otherwise. */
export const requireProfile = cache(async (): Promise<Profile> => {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  return profile;
});

const RANK: Record<UserRole, number> = { reader: 0, author: 1, admin: 2 };

/** Require at least the given role; redirect signed-out → /login, under-privileged → /. */
export const requireRole = cache(async (min: UserRole): Promise<Profile> => {
  const profile = await requireProfile();
  if (RANK[profile.role] < RANK[min]) redirect("/");
  return profile;
});

export function isStaff(role: UserRole | undefined | null): boolean {
  return role === "author" || role === "admin";
}
