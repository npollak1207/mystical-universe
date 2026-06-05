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

export async function getServerInvites(serverId: string): Promise<ServerInvite[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("server_invites")
    .select("*")
    .eq("server_id", serverId)
    .order("created_at", { ascending: false });
  return (data as ServerInvite[]) ?? [];
}
