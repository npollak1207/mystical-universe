"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/dal";
import { slugify } from "@/lib/utils";
import { randomCode, createServerRecord, acceptInviteRecord } from "@/lib/server-admin";
import { notify } from "@/lib/actions/notifications";
import type { ServerRole } from "@/lib/database.types";

// ----- Servers -------------------------------------------------------------

const ServerSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(2000).optional(),
  isPublic: z.boolean().default(false),
});

export async function createServer(formData: FormData) {
  const profile = await requireProfile();
  const p = ServerSchema.parse({
    name: formData.get("name"),
    description: formData.get("description") ?? "",
    isPublic: formData.get("isPublic") === "on" || formData.get("isPublic") === "true",
  });

  const { slug } = await createServerRecord(profile.id, {
    name: p.name,
    description: p.description,
    isPublic: p.isPublic,
  });
  revalidatePath("/servers");
  redirect(`/servers/${slug}`);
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
  await supabase
    .from("servers")
    .update({
      name: p.name,
      description: p.description || null,
      is_public: p.isPublic,
      icon_url: (formData.get("iconUrl") as string) || null,
    })
    .eq("id", id);
  revalidatePath(`/servers/${slug}`);
  redirect(`/servers/${slug}`);
}

export async function deleteServer(formData: FormData) {
  await requireProfile();
  const id = formData.get("id") as string;
  const supabase = await createSupabaseServerClient();
  await supabase.from("servers").delete().eq("id", id);
  revalidatePath("/servers");
  redirect("/servers");
}

// ----- Channels ------------------------------------------------------------

const ChannelSchema = z.object({
  name: z.string().min(1).max(100),
  kind: z.enum(["text", "voice"]).default("text"),
  topic: z.string().max(1000).optional(),
});

export async function createChannel(formData: FormData) {
  const profile = await requireProfile();
  const serverId = formData.get("serverId") as string;
  const slug = formData.get("slug") as string;
  const categoryId = (formData.get("categoryId") as string) || null;
  const isPrivate = formData.get("isPrivate") === "on" || formData.get("isPrivate") === "true";
  const p = ChannelSchema.parse({
    name: formData.get("name"),
    kind: formData.get("kind") || "text",
    topic: formData.get("topic") ?? "",
  });
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("channels")
    .insert({
      server_id: serverId,
      category_id: categoryId,
      name: slugify(p.name) || p.name,
      kind: p.kind,
      topic: p.topic || null,
      is_private: isPrivate,
    })
    .select("id")
    .single();
  // Private channels start with just their creator; managers always see them.
  if (data?.id && isPrivate) {
    await supabase.from("channel_members").insert({ channel_id: data.id, user_id: profile.id });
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
    await supabase
      .from("channel_members")
      .upsert({ channel_id: channelId, user_id: prof.id }, { onConflict: "channel_id,user_id" });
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
  await supabase.from("channel_members").delete().eq("channel_id", channelId).eq("user_id", userId);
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
  await supabase.from("channel_categories").insert({ server_id: serverId, name });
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
  await supabase.from("channels").update({ name: slugify(name) || name, topic }).eq("id", id);
  revalidatePath(`/servers/${slug}`);
  redirect(`/servers/${slug}/${id}`);
}

export async function deleteChannel(formData: FormData) {
  await requireProfile();
  const id = formData.get("id") as string;
  const slug = formData.get("slug") as string;
  const supabase = await createSupabaseServerClient();
  await supabase.from("channels").delete().eq("id", id);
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
  await supabase.from("channel_messages").insert({
    ...(clientId ? { id: clientId } : {}),
    channel_id: channelId,
    sender_id: profile.id,
    body,
    image_url: imageUrl,
    reply_to_id: replyTo,
  });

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
  await supabase.from("channel_messages").update({ body, edited_at: new Date().toISOString() }).eq("id", id);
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

export async function deleteChannelMessage(formData: FormData) {
  await requireProfile();
  const id = formData.get("id") as string;
  const supabase = await createSupabaseServerClient();
  await supabase.from("channel_messages").delete().eq("id", id);
}

// ----- Membership ----------------------------------------------------------

export async function joinServer(formData: FormData) {
  const profile = await requireProfile();
  const serverId = formData.get("serverId") as string;
  const slug = formData.get("slug") as string;
  const supabase = await createSupabaseServerClient();
  await supabase.from("server_members").upsert(
    { server_id: serverId, user_id: profile.id, role: "member" },
    { onConflict: "server_id,user_id" },
  );
  revalidatePath("/servers");
  redirect(`/servers/${slug}`);
}

export async function leaveServer(formData: FormData) {
  const profile = await requireProfile();
  const serverId = formData.get("serverId") as string;
  const supabase = await createSupabaseServerClient();
  // Owners must transfer/delete rather than leave.
  await supabase.from("server_members").delete().eq("server_id", serverId).eq("user_id", profile.id).neq("role", "owner");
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
  await supabase
    .from("server_members")
    .update({ role })
    .eq("server_id", serverId)
    .eq("user_id", userId)
    .neq("role", "owner");
  revalidatePath(`/servers/${slug}`);
  redirect(`/servers/${slug}`);
}

export async function kickMember(formData: FormData) {
  await requireProfile();
  const serverId = formData.get("serverId") as string;
  const slug = formData.get("slug") as string;
  const userId = formData.get("userId") as string;
  const supabase = await createSupabaseServerClient();
  await supabase.from("server_members").delete().eq("server_id", serverId).eq("user_id", userId).neq("role", "owner");
  revalidatePath(`/servers/${slug}`);
  redirect(`/servers/${slug}`);
}

// ----- Invites -------------------------------------------------------------

export async function createInvite(formData: FormData) {
  const profile = await requireProfile();
  const serverId = formData.get("serverId") as string;
  const slug = formData.get("slug") as string;
  const maxUses = Number(formData.get("maxUses")) || null;
  const expiresDays = Number(formData.get("expiresDays")) || null;
  const supabase = await createSupabaseServerClient();
  await supabase.from("server_invites").insert({
    code: randomCode(8),
    server_id: serverId,
    created_by: profile.id,
    max_uses: maxUses,
    expires_at: expiresDays ? new Date(Date.now() + expiresDays * 86400000).toISOString() : null,
  });
  revalidatePath(`/servers/${slug}`);
  redirect(`/servers/${slug}`);
}

export async function deleteInvite(formData: FormData) {
  await requireProfile();
  const code = formData.get("code") as string;
  const slug = formData.get("slug") as string;
  const supabase = await createSupabaseServerClient();
  await supabase.from("server_invites").delete().eq("code", code);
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
