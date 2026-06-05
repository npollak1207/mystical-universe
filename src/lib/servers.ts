// Read helpers for Discord-like servers/channels. RLS scopes visibility, so
// these run with the user's server client. Membership/role reads are
// per-user, so they are not cached.

import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  Server,
  Channel,
  ChannelMessage,
  ServerRole,
  Profile,
  ServerInvite,
} from "@/lib/database.types";

export type ServerSummary = Pick<
  Server,
  "id" | "slug" | "name" | "icon_url" | "is_public"
> & { role: ServerRole | null };

export type ChannelMessageWithSender = ChannelMessage & {
  sender: Pick<Profile, "id" | "username" | "display_name" | "avatar_url"> | null;
};

export type MemberWithProfile = {
  role: ServerRole;
  joined_at: string;
  profile: Pick<Profile, "id" | "username" | "display_name" | "avatar_url"> | null;
};

/** Servers the current user belongs to (for the left rail). */
export async function getMyServers(userId: string): Promise<ServerSummary[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("server_members")
    .select("role, server:servers(id, slug, name, icon_url, is_public)")
    .eq("user_id", userId)
    .order("joined_at", { ascending: true });
  return ((data ?? []) as unknown as { role: ServerRole; server: Server | null }[])
    .filter((r) => r.server)
    .map((r) => ({
      id: r.server!.id,
      slug: r.server!.slug,
      name: r.server!.name,
      icon_url: r.server!.icon_url,
      is_public: r.server!.is_public,
      role: r.role,
    }));
}

/** Public servers for discovery (RLS already exposes is_public rows). */
export async function getPublicServers(limit = 50): Promise<Server[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("servers")
    .select("*")
    .eq("is_public", true)
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data as Server[]) ?? [];
}

export async function getServerBySlug(slug: string): Promise<Server | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("servers").select("*").eq("slug", slug).maybeSingle();
  return (data as Server) ?? null;
}

/** The current user's role in a server, or null if not a member. */
export async function getMyRole(serverId: string, userId: string): Promise<ServerRole | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("server_members")
    .select("role")
    .eq("server_id", serverId)
    .eq("user_id", userId)
    .maybeSingle();
  return (data as { role: ServerRole } | null)?.role ?? null;
}

export async function getServerCategories(serverId: string): Promise<import("@/lib/database.types").ChannelCategory[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("channel_categories")
    .select("*")
    .eq("server_id", serverId)
    .order("position", { ascending: true })
    .order("name", { ascending: true });
  return (data as import("@/lib/database.types").ChannelCategory[]) ?? [];
}

export async function getServerChannels(serverId: string): Promise<Channel[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("channels")
    .select("*")
    .eq("server_id", serverId)
    .order("position", { ascending: true })
    .order("created_at", { ascending: true });
  return (data as Channel[]) ?? [];
}

export async function getChannel(channelId: string): Promise<Channel | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("channels").select("*").eq("id", channelId).maybeSingle();
  return (data as Channel) ?? null;
}

export async function getChannelMessages(
  channelId: string,
  limit = 80,
): Promise<ChannelMessageWithSender[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("channel_messages")
    .select("*, sender:profiles(id, username, display_name, avatar_url)")
    .eq("channel_id", channelId)
    .order("created_at", { ascending: false })
    .limit(limit);
  return ((data ?? []) as unknown as ChannelMessageWithSender[]).reverse();
}

/** Which of the given channels have messages newer than the user last read. */
export async function getUnreadChannelIds(channelIds: string[], userId: string): Promise<string[]> {
  if (channelIds.length === 0) return [];
  const supabase = await createSupabaseServerClient();
  const [{ data: reads }, { data: msgs }] = await Promise.all([
    supabase.from("channel_reads").select("channel_id, last_read_at").eq("user_id", userId).in("channel_id", channelIds),
    supabase
      .from("channel_messages")
      .select("channel_id, created_at")
      .in("channel_id", channelIds)
      .order("created_at", { ascending: false })
      .limit(500),
  ]);
  const lastRead = new Map((reads ?? []).map((r) => [r.channel_id as string, r.last_read_at as string]));
  const latest = new Map<string, string>();
  for (const m of (msgs ?? []) as { channel_id: string; created_at: string }[]) {
    if (!latest.has(m.channel_id)) latest.set(m.channel_id, m.created_at); // ordered desc → first is newest
  }
  const unread: string[] = [];
  for (const [cid, t] of latest) {
    const lr = lastRead.get(cid);
    if (!lr || new Date(t).getTime() > new Date(lr).getTime()) unread.push(cid);
  }
  return unread;
}

export async function getChannelReactions(channelId: string): Promise<
  { message_id: string; emoji: string; user_id: string }[]
> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("channel_message_reactions")
    .select("message_id, emoji, user_id")
    .eq("channel_id", channelId);
  return (data as { message_id: string; emoji: string; user_id: string }[]) ?? [];
}

export async function getServerMembers(serverId: string): Promise<MemberWithProfile[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("server_members")
    .select("role, joined_at, profile:profiles(id, username, display_name, avatar_url)")
    .eq("server_id", serverId)
    .order("role", { ascending: true });
  return (data ?? []) as unknown as MemberWithProfile[];
}

export async function getChannelMembers(
  channelId: string,
): Promise<{ id: string; username: string; display_name: string; avatar_url: string | null }[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("channel_members")
    .select("profile:profiles(id, username, display_name, avatar_url)")
    .eq("channel_id", channelId);
  return ((data ?? []) as unknown as { profile: { id: string; username: string; display_name: string; avatar_url: string | null } | null }[])
    .map((r) => r.profile)
    .filter((p): p is { id: string; username: string; display_name: string; avatar_url: string | null } => Boolean(p));
}

export async function getServerInvites(serverId: string): Promise<ServerInvite[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("server_invites")
    .select("*")
    .eq("server_id", serverId)
    .order("created_at", { ascending: false });
  return (data as ServerInvite[]) ?? [];
}
