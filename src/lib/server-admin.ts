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

export type ServerTemplate = "general" | "watch_club" | "review_crew" | "title_fan";

export interface NewServer {
  name: string;
  description?: string | null;
  isPublic?: boolean;
  iconUrl?: string | null;
  template?: ServerTemplate;
  titleId?: string | null;
}

type SeedChannel = { name: string; kind: "text" | "voice"; position: number; title_id?: string | null; spoiler_gated?: boolean };

/** The channel layout each template seeds. Title-bound templates wire the
 * chosen title into the relevant channels (spoilers + watch party). */
function templateChannels(template: ServerTemplate, titleId: string | null): SeedChannel[] {
  switch (template) {
    case "watch_club":
      return [
        { name: "announcements", kind: "text", position: 0 },
        { name: "general", kind: "text", position: 1 },
        { name: "Watch Party", kind: "voice", position: 2, title_id: titleId },
      ];
    case "review_crew":
      return [
        { name: "general", kind: "text", position: 0 },
        { name: "reviews", kind: "text", position: 1 },
        { name: "recommendations", kind: "text", position: 2 },
      ];
    case "title_fan":
      return [
        { name: "general", kind: "text", position: 0 },
        { name: "spoilers", kind: "text", position: 1, title_id: titleId, spoiler_gated: !!titleId },
        { name: "Watch Party", kind: "voice", position: 2, title_id: titleId },
      ];
    case "general":
    default:
      return [
        { name: "general", kind: "text", position: 0 },
        { name: "General Voice", kind: "voice", position: 1 },
      ];
  }
}

/** Create a server, add the owner, seed the template's channels, and mint a
 * permanent (primary) invite link. */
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
      icon_url: input.iconUrl || null,
      owner_id: ownerId,
      is_public: !!input.isPublic,
    })
    .select("id, slug")
    .single();
  if (error || !server) throw new Error(error?.message ?? "Could not create server.");

  // No multi-statement transaction over the REST client, so on a follow-up
  // failure we compensate by deleting the server (cascades to members/channels/
  // invites) rather than leaving a half-built, owner-less server behind.
  const { error: memberErr } = await admin
    .from("server_members")
    .insert({ server_id: server.id, user_id: ownerId, role: "owner" });
  if (memberErr) {
    await admin.from("servers").delete().eq("id", server.id);
    throw new Error(`Could not create server: ${memberErr.message}`);
  }

  const seeds = templateChannels(input.template ?? "general", input.titleId ?? null);
  const { error: channelsErr } = await admin
    .from("channels")
    .insert(seeds.map((c) => ({ server_id: server.id, ...c })));
  if (channelsErr) {
    await admin.from("servers").delete().eq("id", server.id);
    throw new Error(`Could not create server: ${channelsErr.message}`);
  }

  // Permanent invite link so the owner can share immediately.
  await admin.from("server_invites").insert({
    code: randomCode(8),
    server_id: server.id,
    created_by: ownerId,
    is_primary: true,
  });

  return { id: server.id as string, slug: server.slug as string };
}

/** The server's permanent invite code, creating one if it's somehow missing. */
export async function getOrCreatePrimaryInvite(serverId: string, userId: string): Promise<string> {
  const admin = createSupabaseAdminClient();
  const { data: existing } = await admin
    .from("server_invites")
    .select("code")
    .eq("server_id", serverId)
    .eq("is_primary", true)
    .maybeSingle();
  if (existing?.code) return existing.code as string;
  const code = randomCode(8);
  await admin.from("server_invites").insert({ code, server_id: serverId, created_by: userId, is_primary: true });
  return code;
}

export interface InvitePreview {
  code: string;
  server: { name: string; slug: string; description: string | null; icon_url: string | null; is_public: boolean };
  inviter: { display_name: string; username: string } | null;
  memberCount: number;
  titles: { id: string; name: string; slug: string; poster_url: string | null }[];
  valid: boolean;
  reason: "expired" | "used" | null;
}

/** Everything the /invite/<code> landing page needs (admin: invitee isn't a member yet). */
export async function getInviteWithServer(code: string): Promise<InvitePreview | null> {
  const admin = createSupabaseAdminClient();
  const { data: invite } = await admin
    .from("server_invites")
    .select("code, server_id, created_by, expires_at, max_uses, uses")
    .eq("code", code)
    .maybeSingle();
  if (!invite) return null;

  const { data: server } = await admin
    .from("servers")
    .select("name, slug, description, icon_url, is_public")
    .eq("id", invite.server_id)
    .maybeSingle();
  if (!server) return null;

  const [{ count: memberCount }, { data: inviter }, { data: chans }] = await Promise.all([
    admin.from("server_members").select("user_id", { count: "exact", head: true }).eq("server_id", invite.server_id),
    admin.from("profiles").select("display_name, username").eq("id", invite.created_by).maybeSingle(),
    admin.from("channels").select("title_id").eq("server_id", invite.server_id).not("title_id", "is", null),
  ]);

  const titleIds = [...new Set((chans ?? []).map((c) => (c as { title_id: string }).title_id))].slice(0, 6);
  let titles: InvitePreview["titles"] = [];
  if (titleIds.length) {
    const { data: t } = await admin.from("titles").select("id, name, slug, poster_url").in("id", titleIds);
    titles = (t ?? []) as InvitePreview["titles"];
  }

  const expired = invite.expires_at ? new Date(invite.expires_at).getTime() < Date.now() : false;
  const used = invite.max_uses != null ? invite.uses >= invite.max_uses : false;
  return {
    code,
    server: server as InvitePreview["server"],
    inviter: (inviter as InvitePreview["inviter"]) ?? null,
    memberCount: memberCount ?? 0,
    titles,
    valid: !expired && !used,
    reason: expired ? "expired" : used ? "used" : null,
  };
}

/** Validate an invite code and add the user; returns the server slug or an error. */
export async function acceptInviteRecord(
  userId: string,
  code: string,
): Promise<{ slug: string } | { error: "invalid" | "expired" | "used" }> {
  const admin = createSupabaseAdminClient();
  // Redeem atomically in a single DB function: it locks the invite row
  // (`for update`), re-checks expiry/uses under the lock, adds the member, and
  // increments `uses` — so concurrent redemptions can't exceed `max_uses`
  // (the old read-check-then-increment was a TOCTOU race). Already-members
  // succeed idempotently without consuming a use.
  const { data, error } = await admin.rpc("redeem_server_invite", { p_code: code, p_user: userId });
  if (error) return { error: "invalid" };
  const result = (data ?? {}) as { slug?: string; error?: "invalid" | "expired" | "used" };
  if (result.error) return { error: result.error };
  return { slug: result.slug ?? "" };
}
