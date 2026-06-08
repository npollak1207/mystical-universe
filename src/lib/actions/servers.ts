"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createSupabaseServerClient, createSupabaseAdminClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/dal";
import { slugify } from "@/lib/utils";
import { randomCode, createServerRecord, acceptInviteRecord, getOrCreatePrimaryInvite, type ServerTemplate } from "@/lib/server-admin";
import { SITE_URL } from "@/lib/site";
import { notify } from "@/lib/actions/notifications";
import { searchTmdb } from "@/lib/tmdb";
import type { ServerRole } from "@/lib/database.types";

// Surface a Supabase write error instead of silently redirecting as if it
// succeeded. Most writes here are guarded only by RLS — when a policy blocks
// the row, PostgREST returns an error (or zero affected rows) rather than
// throwing, so without this the user sees a false success.
function assertOk(res: { error: { message: string } | null }): void {
  if (res.error) throw new Error(res.error.message);
}

// ----- Servers -------------------------------------------------------------

const ServerSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(2000).optional(),
  isPublic: z.boolean().default(false),
});

const TEMPLATES: ServerTemplate[] = ["general", "watch_club", "review_crew", "title_fan"];

export async function createServer(formData: FormData) {
  const profile = await requireProfile();
  const p = ServerSchema.parse({
    name: formData.get("name"),
    description: formData.get("description") ?? "",
    isPublic: formData.get("isPublic") === "on" || formData.get("isPublic") === "true",
  });
  const raw = formData.get("template") as string;
  const template: ServerTemplate = TEMPLATES.includes(raw as ServerTemplate) ? (raw as ServerTemplate) : "general";
  const titleId = (formData.get("titleId") as string) || null;
  const iconUrl = (formData.get("iconUrl") as string) || null;

  const { slug } = await createServerRecord(profile.id, {
    name: p.name,
    description: p.description,
    isPublic: p.isPublic,
    iconUrl,
    // The title-fan template needs a title to wire into its channels.
    template: template === "title_fan" && !titleId ? "general" : template,
    titleId,
  });
  revalidatePath("/servers");
  redirect(`/servers/${slug}`);
}

/** Invite a member by @username — delivers the server's invite link as a DM. */
export async function inviteByUsername(formData: FormData) {
  const profile = await requireProfile();
  const serverId = formData.get("serverId") as string;
  const slug = formData.get("slug") as string;
  const username = ((formData.get("username") as string) || "").trim().replace(/^@/, "");
  if (!serverId || !username) redirect(`/servers/${slug}`);

  const supabase = await createSupabaseServerClient();
  // Caller must be a member of the server.
  const { data: me } = await supabase
    .from("server_members")
    .select("user_id")
    .eq("server_id", serverId)
    .eq("user_id", profile.id)
    .maybeSingle();
  if (!me) redirect(`/servers/${slug}`);

  const { data: target } = await supabase.from("profiles").select("id").eq("username", username).maybeSingle();
  const targetId = (target as { id: string } | null)?.id;
  if (!targetId || targetId === profile.id) redirect(`/servers/${slug}?invite=nouser`);

  const { data: server } = await supabase.from("servers").select("name").eq("id", serverId).maybeSingle();
  const code = await getOrCreatePrimaryInvite(serverId, profile.id);
  const link = `${SITE_URL}/invite/${code}`;

  // Find or create the 1:1 conversation, then drop the invite in as a message.
  const { data: mine } = await supabase
    .from("conversation_participants")
    .select("conversation_id")
    .eq("user_id", profile.id);
  const myConvs = (mine ?? []).map((r) => (r as { conversation_id: string }).conversation_id);
  let convId: string | null = null;
  if (myConvs.length) {
    const { data: shared } = await supabase
      .from("conversation_participants")
      .select("conversation_id")
      .eq("user_id", targetId)
      .in("conversation_id", myConvs)
      .limit(1)
      .maybeSingle();
    convId = (shared as { conversation_id: string } | null)?.conversation_id ?? null;
  }
  if (!convId) {
    const newId = crypto.randomUUID();
    const { error } = await supabase.from("conversations").insert({ id: newId });
    if (!error) {
      await supabase.from("conversation_participants").insert([
        { conversation_id: newId, user_id: profile.id },
        { conversation_id: newId, user_id: targetId },
      ]);
      convId = newId;
    }
  }
  if (convId) {
    await supabase.from("messages").insert({
      conversation_id: convId,
      sender_id: profile.id,
      body: `Come join **${(server as { name: string } | null)?.name ?? "my server"}** on Mystical Universe: ${link}`,
    });
  }
  redirect(`/servers/${slug}?invite=sent`);
}

export async function updateServer(formData: FormData) {
  await requireProfile();
  const id = formData.get("id") as string;
  const slug = formData.get("slug") as string;
  const p = ServerSchema.parse({
    name: formData.get("name"),
    description: formData.get("description") ?? "",
    isPublic: formData.get("isPublic") === "on" || formData.get("isPublic") === "true",
  });
  const supabase = await createSupabaseServerClient();
  assertOk(
    await supabase
      .from("servers")
      .update({
        name: p.name,
        description: p.description || null,
        is_public: p.isPublic,
        icon_url: (formData.get("iconUrl") as string) || null,
      })
      .eq("id", id),
  );
  revalidatePath(`/servers/${slug}`);
  redirect(`/servers/${slug}`);
}

export async function deleteServer(formData: FormData) {
  await requireProfile();
  const id = formData.get("id") as string;
  const supabase = await createSupabaseServerClient();
  assertOk(await supabase.from("servers").delete().eq("id", id));
  revalidatePath("/servers");
  redirect("/servers");
}

// ----- Channels ------------------------------------------------------------

const ChannelSchema = z.object({
  name: z.string().min(1).max(100),
  kind: z.enum(["text", "voice"]).default("text"),
  topic: z.string().max(1000).optional(),
});

export type ChannelTitleHit =
  | { source: "local"; id: string; name: string; poster_url: string | null; year: string | null }
  | { source: "tmdb"; tmdbId: number; mediaType: "movie" | "tv"; name: string; poster_url: string | null; year: string | null };

/**
 * Typeahead for binding a channel to a title. Returns titles already in the
 * library (instant) plus TMDB matches not yet imported (imported on pick), so
 * any movie/show is bindable — not just ones already in the library.
 */
export async function searchChannelTitles(query: string): Promise<ChannelTitleHit[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("titles")
    .select("id, name, poster_url, release_date, tmdb_id")
    .ilike("name", `%${q}%`)
    .order("release_date", { ascending: false, nullsFirst: false })
    .limit(8);
  const local = (data ?? []) as { id: string; name: string; poster_url: string | null; release_date: string | null; tmdb_id: number | null }[];
  const have = new Set(local.map((l) => l.tmdb_id).filter(Boolean) as number[]);
  const localHits: ChannelTitleHit[] = local.map((l) => ({
    source: "local",
    id: l.id,
    name: l.name,
    poster_url: l.poster_url,
    year: l.release_date ? l.release_date.slice(0, 4) : null,
  }));

  let tmdbHits: ChannelTitleHit[] = [];
  try {
    const results = await searchTmdb(q);
    tmdbHits = results
      .filter((r) => !have.has(r.tmdbId))
      .slice(0, 8)
      .map((r) => ({
        source: "tmdb",
        tmdbId: r.tmdbId,
        mediaType: r.mediaType,
        name: r.name,
        poster_url: r.posterUrl,
        year: r.year != null ? String(r.year) : null,
      }));
  } catch {
    // TMDB is best-effort; local results still work if it's unavailable.
  }

  return [...localHits, ...tmdbHits];
}

export async function createChannel(formData: FormData) {
  const profile = await requireProfile();
  const serverId = formData.get("serverId") as string;
  const slug = formData.get("slug") as string;
  const categoryId = (formData.get("categoryId") as string) || null;
  const titleId = (formData.get("titleId") as string) || null;
  const isPrivate = formData.get("isPrivate") === "on" || formData.get("isPrivate") === "true";
  // Spoiler gating only applies to title-bound channels.
  const spoilerGated = !!titleId && (formData.get("spoilerGated") === "on" || formData.get("spoilerGated") === "true");
  const p = ChannelSchema.parse({
    name: formData.get("name"),
    kind: formData.get("kind") || "text",
    topic: formData.get("topic") ?? "",
  });
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("channels")
    .insert({
      server_id: serverId,
      category_id: categoryId,
      name: slugify(p.name) || p.name,
      kind: p.kind,
      topic: p.topic || null,
      is_private: isPrivate,
      title_id: titleId,
      spoiler_gated: spoilerGated,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  // Private channels start with just their creator; managers always see them.
  if (data?.id && isPrivate) {
    assertOk(await supabase.from("channel_members").insert({ channel_id: data.id, user_id: profile.id }));
  }
  revalidatePath(`/servers/${slug}`);
  if (data?.id) redirect(`/servers/${slug}/${data.id}`);
  redirect(`/servers/${slug}`);
}

export async function addChannelMember(formData: FormData) {
  await requireProfile();
  const channelId = formData.get("channelId") as string;
  const slug = formData.get("slug") as string;
  const username = ((formData.get("username") as string) || "").trim().replace(/^@/, "");
  if (!channelId || !username) redirect(`/servers/${slug}/${channelId}`);
  const supabase = await createSupabaseServerClient();
  const { data: prof } = await supabase.from("profiles").select("id").eq("username", username).maybeSingle();
  if (prof?.id) {
    assertOk(
      await supabase
        .from("channel_members")
        .upsert({ channel_id: channelId, user_id: prof.id }, { onConflict: "channel_id,user_id" }),
    );
  }
  revalidatePath(`/servers/${slug}/${channelId}`);
  redirect(`/servers/${slug}/${channelId}`);
}

export async function removeChannelMember(formData: FormData) {
  await requireProfile();
  const channelId = formData.get("channelId") as string;
  const slug = formData.get("slug") as string;
  const userId = formData.get("userId") as string;
  const supabase = await createSupabaseServerClient();
  assertOk(await supabase.from("channel_members").delete().eq("channel_id", channelId).eq("user_id", userId));
  revalidatePath(`/servers/${slug}/${channelId}`);
  redirect(`/servers/${slug}/${channelId}`);
}

export async function createCategory(formData: FormData) {
  await requireProfile();
  const serverId = formData.get("serverId") as string;
  const slug = formData.get("slug") as string;
  const name = ((formData.get("name") as string) || "").trim();
  if (!serverId || !name) redirect(`/servers/${slug}`);
  const supabase = await createSupabaseServerClient();
  assertOk(await supabase.from("channel_categories").insert({ server_id: serverId, name }));
  revalidatePath(`/servers/${slug}`);
  redirect(`/servers/${slug}`);
}

export async function updateChannel(formData: FormData) {
  await requireProfile();
  const id = formData.get("id") as string;
  const slug = formData.get("slug") as string;
  const name = formData.get("name") as string;
  const topic = (formData.get("topic") as string) || null;
  const supabase = await createSupabaseServerClient();
  assertOk(await supabase.from("channels").update({ name: slugify(name) || name, topic }).eq("id", id));
  revalidatePath(`/servers/${slug}`);
  redirect(`/servers/${slug}/${id}`);
}

export async function deleteChannel(formData: FormData) {
  await requireProfile();
  const id = formData.get("id") as string;
  const slug = formData.get("slug") as string;
  const supabase = await createSupabaseServerClient();
  assertOk(await supabase.from("channels").delete().eq("id", id));
  revalidatePath(`/servers/${slug}`);
  redirect(`/servers/${slug}`);
}

// ----- Messages ------------------------------------------------------------

export async function sendChannelMessage(formData: FormData) {
  const profile = await requireProfile();
  const channelId = formData.get("channelId") as string;
  const body = ((formData.get("body") as string) || "").trim();
  const imageUrl = (formData.get("imageUrl") as string) || null;
  const clientId = (formData.get("clientId") as string) || undefined;
  const replyTo = (formData.get("replyTo") as string) || null;
  // A message needs text or an image.
  if (!channelId || (!body && !imageUrl) || body.length > 4000) return;
  const supabase = await createSupabaseServerClient();
  assertOk(
    await supabase.from("channel_messages").insert({
      ...(clientId ? { id: clientId } : {}),
      channel_id: channelId,
      sender_id: profile.id,
      body,
      image_url: imageUrl,
      reply_to_id: replyTo,
    }),
  );

  // @mentions → notifications (push fires via the notifications DB webhook).
  const usernames = [...body.matchAll(/@([a-zA-Z0-9_]{2,30})/g)].map((m) => m[1].toLowerCase());
  if (usernames.length) {
    const { data: channel } = await supabase.from("channels").select("server_id").eq("id", channelId).maybeSingle();
    if (channel) {
      const { data: profs } = await supabase
        .from("profiles")
        .select("id, username")
        .in("username", [...new Set(usernames)]);
      const ids = (profs ?? []).map((p) => p.id as string);
      if (ids.length) {
        const { data: members } = await supabase
          .from("server_members")
          .select("user_id")
          .eq("server_id", channel.server_id)
          .in("user_id", ids);
        const memberIds = new Set((members ?? []).map((m) => m.user_id as string));
        for (const p of (profs ?? []) as { id: string }[]) {
          if (memberIds.has(p.id)) await notify({ recipientId: p.id, actorId: profile.id, kind: "mention" });
        }
      }
    }
  }
}

/** Toggle the caller's emoji reaction on a message. */
export async function toggleReaction(formData: FormData) {
  const profile = await requireProfile();
  const messageId = formData.get("messageId") as string;
  const channelId = formData.get("channelId") as string;
  const emoji = formData.get("emoji") as string;
  if (!messageId || !channelId || !emoji) return;
  const supabase = await createSupabaseServerClient();
  const { data: existing } = await supabase
    .from("channel_message_reactions")
    .select("emoji")
    .eq("message_id", messageId)
    .eq("user_id", profile.id)
    .eq("emoji", emoji)
    .maybeSingle();
  if (existing) {
    await supabase
      .from("channel_message_reactions")
      .delete()
      .eq("message_id", messageId)
      .eq("user_id", profile.id)
      .eq("emoji", emoji);
  } else {
    await supabase
      .from("channel_message_reactions")
      .insert({ message_id: messageId, channel_id: channelId, user_id: profile.id, emoji });
  }
}

export async function editChannelMessage(formData: FormData) {
  await requireProfile();
  const id = formData.get("id") as string;
  const body = ((formData.get("body") as string) || "").trim();
  if (!id || !body) return;
  const supabase = await createSupabaseServerClient();
  assertOk(await supabase.from("channel_messages").update({ body, edited_at: new Date().toISOString() }).eq("id", id));
}

/** Mark a channel read up to now (clears its unread badge). */
export async function markChannelRead(channelId: string) {
  const profile = await requireProfile();
  const supabase = await createSupabaseServerClient();
  await supabase
    .from("channel_reads")
    .upsert(
      { channel_id: channelId, user_id: profile.id, last_read_at: new Date().toISOString() },
      { onConflict: "channel_id,user_id" },
    );
}

/** Pin/unpin a message — managers only (verified here, applied via admin). */
export async function togglePinMessage(formData: FormData) {
  const profile = await requireProfile();
  const id = formData.get("id") as string;
  const channelId = formData.get("channelId") as string;
  if (!id || !channelId) return;
  const supabase = await createSupabaseServerClient();
  const { data: ch } = await supabase.from("channels").select("server_id").eq("id", channelId).maybeSingle();
  if (!ch) return;
  const { data: mem } = await supabase
    .from("server_members")
    .select("role")
    .eq("server_id", ch.server_id)
    .eq("user_id", profile.id)
    .maybeSingle();
  const role = (mem as { role: ServerRole } | null)?.role;
  if (role !== "owner" && role !== "admin") return;
  const admin = createSupabaseAdminClient();
  const { data: msg } = await admin.from("channel_messages").select("pinned_at").eq("id", id).maybeSingle();
  await admin
    .from("channel_messages")
    .update({ pinned_at: (msg as { pinned_at: string | null } | null)?.pinned_at ? null : new Date().toISOString() })
    .eq("id", id);
}

export async function deleteChannelMessage(formData: FormData) {
  await requireProfile();
  const id = formData.get("id") as string;
  const supabase = await createSupabaseServerClient();
  assertOk(await supabase.from("channel_messages").delete().eq("id", id));
}

// ----- Membership ----------------------------------------------------------

export async function joinServer(formData: FormData) {
  const profile = await requireProfile();
  const serverId = formData.get("serverId") as string;
  const slug = formData.get("slug") as string;
  const supabase = await createSupabaseServerClient();
  assertOk(
    await supabase.from("server_members").upsert(
      { server_id: serverId, user_id: profile.id, role: "member" },
      { onConflict: "server_id,user_id" },
    ),
  );
  revalidatePath("/servers");
  redirect(`/servers/${slug}`);
}

export async function leaveServer(formData: FormData) {
  const profile = await requireProfile();
  const serverId = formData.get("serverId") as string;
  const supabase = await createSupabaseServerClient();
  // Owners must transfer/delete rather than leave.
  assertOk(await supabase.from("server_members").delete().eq("server_id", serverId).eq("user_id", profile.id).neq("role", "owner"));
  revalidatePath("/servers");
  redirect("/servers");
}

export async function updateMemberRole(formData: FormData) {
  await requireProfile();
  const serverId = formData.get("serverId") as string;
  const slug = formData.get("slug") as string;
  const userId = formData.get("userId") as string;
  const role = formData.get("role") as ServerRole;
  if (role !== "admin" && role !== "member") redirect(`/servers/${slug}`);
  const supabase = await createSupabaseServerClient();
  // Never reassign the owner row through here.
  assertOk(
    await supabase
      .from("server_members")
      .update({ role })
      .eq("server_id", serverId)
      .eq("user_id", userId)
      .neq("role", "owner"),
  );
  revalidatePath(`/servers/${slug}`);
  redirect(`/servers/${slug}`);
}

export async function kickMember(formData: FormData) {
  await requireProfile();
  const serverId = formData.get("serverId") as string;
  const slug = formData.get("slug") as string;
  const userId = formData.get("userId") as string;
  const supabase = await createSupabaseServerClient();
  assertOk(await supabase.from("server_members").delete().eq("server_id", serverId).eq("user_id", userId).neq("role", "owner"));
  revalidatePath(`/servers/${slug}`);
  redirect(`/servers/${slug}`);
}

// ----- Roles ---------------------------------------------------------------

export async function createRole(formData: FormData) {
  await requireProfile();
  const serverId = formData.get("serverId") as string;
  const slug = formData.get("slug") as string;
  const name = ((formData.get("name") as string) || "").trim().slice(0, 50);
  const color = ((formData.get("color") as string) || "").trim() || null;
  const unlockTitleId = (formData.get("titleId") as string) || null;
  if (!serverId || !name) redirect(`/servers/${slug}/settings`);
  const supabase = await createSupabaseServerClient();
  // RLS ("manage roles") enforces that only owners/admins can insert.
  assertOk(await supabase.from("server_roles").insert({ server_id: serverId, name, color, unlock_title_id: unlockTitleId }));
  revalidatePath(`/servers/${slug}/settings`);
  redirect(`/servers/${slug}/settings`);
}

export async function deleteRole(formData: FormData) {
  await requireProfile();
  const id = formData.get("id") as string;
  const slug = formData.get("slug") as string;
  const supabase = await createSupabaseServerClient();
  assertOk(await supabase.from("server_roles").delete().eq("id", id));
  revalidatePath(`/servers/${slug}/settings`);
  redirect(`/servers/${slug}/settings`);
}

export async function assignRole(formData: FormData) {
  await requireProfile();
  const serverId = formData.get("serverId") as string;
  const slug = formData.get("slug") as string;
  const roleId = formData.get("roleId") as string;
  const userId = formData.get("userId") as string;
  if (!serverId || !roleId || !userId) redirect(`/servers/${slug}`);
  const supabase = await createSupabaseServerClient();
  assertOk(
    await supabase.from("member_roles").upsert(
      { server_id: serverId, role_id: roleId, user_id: userId },
      { onConflict: "role_id,user_id" },
    ),
  );
  revalidatePath(`/servers/${slug}`);
  redirect(`/servers/${slug}`);
}

export async function unassignRole(formData: FormData) {
  await requireProfile();
  const slug = formData.get("slug") as string;
  const roleId = formData.get("roleId") as string;
  const userId = formData.get("userId") as string;
  const supabase = await createSupabaseServerClient();
  assertOk(await supabase.from("member_roles").delete().eq("role_id", roleId).eq("user_id", userId));
  revalidatePath(`/servers/${slug}`);
  redirect(`/servers/${slug}`);
}

/** Toggle whether a role gates access to a channel. */
export async function toggleChannelGate(formData: FormData) {
  await requireProfile();
  const channelId = formData.get("channelId") as string;
  const slug = formData.get("slug") as string;
  const roleId = formData.get("roleId") as string;
  const on = formData.get("on") === "true";
  if (!channelId || !roleId) redirect(`/servers/${slug}`);
  const supabase = await createSupabaseServerClient();
  if (on) {
    assertOk(await supabase.from("channel_role_gates").upsert({ channel_id: channelId, role_id: roleId }, { onConflict: "channel_id,role_id" }));
  } else {
    assertOk(await supabase.from("channel_role_gates").delete().eq("channel_id", channelId).eq("role_id", roleId));
  }
  revalidatePath(`/servers/${slug}/${channelId}`);
  redirect(`/servers/${slug}/${channelId}`);
}

// ----- Invites -------------------------------------------------------------

export async function createInvite(formData: FormData) {
  const profile = await requireProfile();
  const serverId = formData.get("serverId") as string;
  const slug = formData.get("slug") as string;
  const maxUses = Number(formData.get("maxUses")) || null;
  const expiresDays = Number(formData.get("expiresDays")) || null;
  const supabase = await createSupabaseServerClient();
  assertOk(
    await supabase.from("server_invites").insert({
      code: randomCode(8),
      server_id: serverId,
      created_by: profile.id,
      max_uses: maxUses,
      expires_at: expiresDays ? new Date(Date.now() + expiresDays * 86400000).toISOString() : null,
    }),
  );
  revalidatePath(`/servers/${slug}`);
  redirect(`/servers/${slug}`);
}

export async function deleteInvite(formData: FormData) {
  await requireProfile();
  const code = formData.get("code") as string;
  const slug = formData.get("slug") as string;
  const supabase = await createSupabaseServerClient();
  assertOk(await supabase.from("server_invites").delete().eq("code", code));
  revalidatePath(`/servers/${slug}`);
  redirect(`/servers/${slug}`);
}

/** Accept an invite by code: validate via admin (bypass RLS), then add member. */
export async function acceptInvite(formData: FormData) {
  const profile = await requireProfile();
  const code = ((formData.get("code") as string) || "").trim();
  if (!code) redirect("/servers");

  const result = await acceptInviteRecord(profile.id, code);
  if ("error" in result) redirect(`/servers?invite=${result.error}`);
  revalidatePath("/servers");
  redirect(result.slug ? `/servers/${result.slug}` : "/servers");
}
