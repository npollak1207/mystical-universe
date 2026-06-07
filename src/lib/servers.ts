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
  ServerRoleDef,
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

/** Public servers for discovery (RLS already exposes is_public rows). Optional
 * name search powers the discovery search box. */
export async function getPublicServers(limit = 50, query?: string): Promise<Server[]> {
  const supabase = await createSupabaseServerClient();
  let q = supabase.from("servers").select("*").eq("is_public", true);
  if (query && query.trim().length >= 2) q = q.ilike("name", `%${query.trim()}%`);
  const { data } = await q.order("created_at", { ascending: false }).limit(limit);
  return (data as Server[]) ?? [];
}

/** Public servers that have a channel bound to a title — "communities about this
 * title", surfaced on the title page. RLS hides private servers automatically. */
export async function getServersForTitle(titleId: string): Promise<Pick<Server, "id" | "slug" | "name" | "icon_url" | "description">[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("channels")
    .select("server:servers!inner(id, slug, name, icon_url, description, is_public)")
    .eq("title_id", titleId);
  const rows = (data ?? []) as unknown as { server: (Server & { is_public: boolean }) | null }[];
  const seen = new Set<string>();
  const out: Pick<Server, "id" | "slug" | "name" | "icon_url" | "description">[] = [];
  for (const r of rows) {
    const s = r.server;
    if (!s || !s.is_public || seen.has(s.id)) continue;
    seen.add(s.id);
    out.push({ id: s.id, slug: s.slug, name: s.name, icon_url: s.icon_url, description: s.description });
  }
  return out;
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

/** Custom roles defined on a server, top of the list first. */
export async function getServerRoles(serverId: string): Promise<ServerRoleDef[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("server_roles")
    .select("*")
    .eq("server_id", serverId)
    .order("position", { ascending: false })
    .order("created_at", { ascending: true });
  return (data as ServerRoleDef[]) ?? [];
}

/** Role assignments for a server: user_id → role_id. */
export async function getMemberRoleLinks(serverId: string): Promise<{ user_id: string; role_id: string }[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("member_roles").select("user_id, role_id").eq("server_id", serverId);
  return (data as { user_id: string; role_id: string }[]) ?? [];
}

/** Role ids that gate a given channel (empty = open to all who can see it). */
export async function getChannelGateRoleIds(channelId: string): Promise<string[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("channel_role_gates").select("role_id").eq("channel_id", channelId);
  return ((data ?? []) as { role_id: string }[]).map((r) => r.role_id);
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
