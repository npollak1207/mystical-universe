// Server-only privileged helpers for communities: creating a server (owner
// membership + default channels) and redeeming invites both need to bypass RLS,
// so they run on the admin client. Shared by the web actions and the mobile API.

import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { slugify } from "@/lib/utils";

export function randomCode(len = 8): string {
  return globalThis.crypto.randomUUID().replace(/-/g, "").slice(0, len);
}

export async function uniqueServerSlug(name: string): Promise<string> {
  const admin = createSupabaseAdminClient();
  const base = slugify(name) || "server";
  for (let i = 0; i < 5; i++) {
    const slug = i === 0 ? base : `${base}-${randomCode(4)}`;
    const { data } = await admin.from("servers").select("id").eq("slug", slug).maybeSingle();
    if (!data) return slug;
  }
  return `${base}-${randomCode(6)}`;
}

export interface NewServer {
  name: string;
  description?: string | null;
  isPublic?: boolean;
}

/** Create a server, add the owner as a member, and seed default channels. */
export async function createServerRecord(
  ownerId: string,
  input: NewServer,
): Promise<{ id: string; slug: string }> {
  const admin = createSupabaseAdminClient();
  const slug = await uniqueServerSlug(input.name);
  const { data: server, error } = await admin
    .from("servers")
    .insert({
      slug,
      name: input.name,
      description: input.description || null,
      owner_id: ownerId,
      is_public: !!input.isPublic,
    })
    .select("id, slug")
    .single();
  if (error || !server) throw new Error(error?.message ?? "Could not create server.");

  await admin.from("server_members").insert({ server_id: server.id, user_id: ownerId, role: "owner" });
  await admin.from("channels").insert([
    { server_id: server.id, name: "general", kind: "text", position: 0 },
    { server_id: server.id, name: "General Voice", kind: "voice", position: 1 },
  ]);
  return { id: server.id as string, slug: server.slug as string };
}

/** Validate an invite code and add the user; returns the server slug or an error. */
export async function acceptInviteRecord(
  userId: string,
  code: string,
): Promise<{ slug: string } | { error: "invalid" | "expired" | "used" }> {
  const admin = createSupabaseAdminClient();
  const { data: invite } = await admin
    .from("server_invites")
    .select("code, server_id, expires_at, max_uses, uses")
    .eq("code", code)
    .maybeSingle();
  if (!invite) return { error: "invalid" };
  if (invite.expires_at && new Date(invite.expires_at).getTime() < Date.now()) return { error: "expired" };
  if (invite.max_uses != null && invite.uses >= invite.max_uses) return { error: "used" };

  await admin.from("server_members").upsert(
    { server_id: invite.server_id, user_id: userId, role: "member" },
    { onConflict: "server_id,user_id" },
  );
  await admin.from("server_invites").update({ uses: invite.uses + 1 }).eq("code", code);

  const { data: server } = await admin.from("servers").select("slug").eq("id", invite.server_id).single();
  return { slug: (server?.slug as string) ?? "" };
}
