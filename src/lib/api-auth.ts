import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/server";
import type { UserRole } from "@/lib/database.types";

export type ApiUser = { id: string; role: UserRole };

/**
 * Authenticate a native-app request via its Supabase access token
 * (`Authorization: Bearer <token>`), instead of the cookie session the web
 * uses. Returns the caller's id + role, or null if the token is missing/invalid.
 *
 * Validation uses `auth.getUser(token)` (verifies the JWT against the project),
 * then loads the role with the service-role client.
 */
export async function bearerUser(request: Request): Promise<ApiUser | null> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) return null;

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return null;

  const { data: profile } = await admin
    .from("profiles")
    .select("role")
    .eq("id", data.user.id)
    .maybeSingle();

  return { id: data.user.id, role: (profile?.role ?? "reader") as UserRole };
}

export function isStaffRole(role: UserRole): boolean {
  return role === "author" || role === "admin";
}

export function unauthorized() {
  return Response.json({ error: "Unauthorized" }, { status: 401 });
}
