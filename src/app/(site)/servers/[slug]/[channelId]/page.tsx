import { notFound, redirect } from "next/navigation";
import { requireProfile } from "@/lib/dal";
import {
  getMyServers,
  getServerBySlug,
  getMyRole,
  getServerChannels,
  getServerCategories,
  getChannel,
  getChannelMessages,
  getChannelReactions,
  getUnreadChannelIds,
  getChannelMembers,
  getServerMembers,
  getServerInvites,
  getServerRoles,
  getMemberRoleLinks,
  getChannelGateRoleIds,
} from "@/lib/servers";
import { addChannelMember, removeChannelMember, toggleChannelGate } from "@/lib/actions/servers";
import { getTitleById } from "@/lib/queries";
import { getTitleRatingSummary, isWatched, getWatchCount } from "@/lib/social";
import { getTitleExtras } from "@/lib/tmdb";
import { ServerRail } from "@/components/servers/server-rail";
import { ChannelSidebar } from "@/components/servers/channel-sidebar";
import { MemberList } from "@/components/servers/member-list";
import { ChannelChat } from "@/components/servers/channel-chat";
import { VoiceChannelPanel } from "@/components/servers/voice-channel-panel";
import { ChannelTitleBanner } from "@/components/servers/channel-title-banner";

export const unstable_instant = false;

export default async function ChannelPage({
  params,
}: {
  params: Promise<{ slug: string; channelId: string }>;
}) {
  const profile = await requireProfile();
  const { slug, channelId } = await params;

  const server = await getServerBySlug(slug);
  if (!server) notFound();

  const role = await getMyRole(server.id, profile.id);
  // Private servers are members-only; public ones are viewable by anyone.
  if (!role && !server.is_public) redirect("/servers");

  const canManage = role === "owner" || role === "admin";
  const [mine, channels, categories, channel, members, invites, roles, roleLinks] = await Promise.all([
    getMyServers(profile.id),
    getServerChannels(server.id),
    getServerCategories(server.id),
    getChannel(channelId),
    getServerMembers(server.id),
    canManage ? getServerInvites(server.id) : Promise.resolve([]),
    getServerRoles(server.id),
    getMemberRoleLinks(server.id),
  ]);
  if (!channel || channel.server_id !== server.id) notFound();
  const gateRoleIds = canManage ? await getChannelGateRoleIds(channel.id) : [];

  const textChannelIds = channels.filter((c) => c.kind === "text").map((c) => c.id);
  const unreadChannelIds = role ? await getUnreadChannelIds(textChannelIds, profile.id) : [];

  const [messages, reactions] =
    channel.kind === "text"
      ? await Promise.all([getChannelMessages(channel.id), getChannelReactions(channel.id)])
      : [[], []];
  const channelMembers = channel.is_private && canManage ? await getChannelMembers(channel.id) : [];

  // Title Channels: if this channel is bound to a movie/show, load it + the
  // viewer's rating/watched state for the header banner.
  const boundTitle = channel.title_id ? await getTitleById(channel.title_id) : null;
  const [titleRating, titleWatched, titleWatchCount, titleExtras] = boundTitle
    ? await Promise.all([
        getTitleRatingSummary(boundTitle.id, profile.id),
        isWatched(boundTitle.id, profile.id),
        getWatchCount(boundTitle.id),
        boundTitle.tmdb_id ? getTitleExtras(boundTitle.tmdb_id, boundTitle.kind === "tv" ? "tv" : "movie") : Promise.resolve(null),
      ])
    : [null, false, 0, null];
  // Spoiler gate: hide content until the viewer has watched the bound title.
  // Managers always bypass so they can moderate.
  const spoilerLocked = channel.spoiler_gated && !!boundTitle && !titleWatched && !canManage;

  return (
    <div className="flex h-[calc(100vh-64px)] overflow-hidden">
      <ServerRail servers={mine} activeSlug={slug} />
      <ChannelSidebar
        server={{ id: server.id, slug: server.slug, name: server.name }}
        channels={channels}
        categories={categories}
        activeChannelId={channel.id}
        role={role}
        invites={invites}
        unreadChannelIds={unreadChannelIds}
      />

      <main className="flex min-w-0 flex-1 flex-col">
        {boundTitle && (
          <ChannelTitleBanner
            title={boundTitle}
            avg={titleRating?.avg ?? null}
            count={titleRating?.count ?? 0}
            mine={titleRating?.mine ?? null}
            watched={titleWatched}
            signedIn={!!role}
            watchCount={titleWatchCount}
            providers={titleExtras?.providers.flatrate ?? []}
          />
        )}
        <header className="flex items-center gap-2 border-b border-line px-4 py-3">
          <span className="text-muted">{channel.is_private ? "🔒" : channel.kind === "voice" ? "🔊" : "#"}</span>
          <span className="font-semibold text-snow">{channel.name}</span>
          {channel.topic && <span className="ml-2 truncate text-sm text-muted">— {channel.topic}</span>}
          {channel.is_private && canManage && (
            <details className="relative ml-auto">
              <summary className="cursor-pointer list-none text-xs text-muted hover:text-accent-bright">Manage access</summary>
              <div className="absolute right-0 z-20 mt-2 w-64 space-y-2 rounded-xl border border-line bg-panel p-3 shadow-lg">
                <form action={addChannelMember} className="flex gap-2">
                  <input type="hidden" name="channelId" value={channel.id} />
                  <input type="hidden" name="slug" value={server.slug} />
                  <input name="username" placeholder="add by @username" className="w-full rounded-lg border border-line bg-panel2 px-2 py-1 text-xs text-snow focus:border-accent focus:outline-none" />
                  <button className="btn-neon px-3 py-1 text-xs">Add</button>
                </form>
                <ul className="space-y-1">
                  {channelMembers.map((m) => (
                    <li key={m.id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate text-[#cdcdd4]">{m.display_name}</span>
                      <form action={removeChannelMember}>
                        <input type="hidden" name="channelId" value={channel.id} />
                        <input type="hidden" name="slug" value={server.slug} />
                        <input type="hidden" name="userId" value={m.id} />
                        <button className="text-muted hover:text-accent-bright" aria-label="Remove">✕</button>
                      </form>
                    </li>
                  ))}
                </ul>
              </div>
            </details>
          )}
          {canManage && roles.length > 0 && (
            <details className={`relative ${channel.is_private ? "" : "ml-auto"}`}>
              <summary className="cursor-pointer list-none text-xs text-muted hover:text-accent-bright">Restrict by role</summary>
              <div className="absolute right-0 z-20 mt-2 w-64 space-y-1 rounded-xl border border-line bg-panel p-3 shadow-lg">
                <p className="pb-1 text-[11px] text-muted">
                  {gateRoleIds.length === 0 ? "Open to everyone who can see this channel." : "Only members with a checked role (or managers) can view."}
                </p>
                {roles.map((r) => {
                  const on = gateRoleIds.includes(r.id);
                  return (
                    <form key={r.id} action={toggleChannelGate}>
                      <input type="hidden" name="channelId" value={channel.id} />
                      <input type="hidden" name="slug" value={server.slug} />
                      <input type="hidden" name="roleId" value={r.id} />
                      <input type="hidden" name="on" value={on ? "false" : "true"} />
                      <button className="flex w-full items-center gap-1.5 text-left text-xs text-[#cdcdd4] hover:text-accent-bright">
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: r.color ?? "#a855f7" }} />
                        <span className="flex-1 truncate">{r.name}</span>
                        <span className="text-muted">{on ? "✓" : "+"}</span>
                      </button>
                    </form>
                  );
                })}
              </div>
            </details>
          )}
        </header>

        {spoilerLocked ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
            <p className="text-5xl">🤫</p>
            <p className="font-display text-lg font-semibold text-snow">Spoilers ahead</p>
            <p className="max-w-sm text-sm text-muted">
              This channel discusses spoilers for <span className="text-snow">{boundTitle!.name}</span>. Mark it
              <span className="text-snow"> watched</span> (use the ✓ in the banner above) to unlock the conversation.
            </p>
          </div>
        ) : channel.kind === "text" ? (
          <ChannelChat
            channelId={channel.id}
            channelName={channel.name}
            initialMessages={messages}
            initialReactions={reactions}
            me={{
              id: profile.id,
              username: profile.username,
              display_name: profile.display_name,
              avatar_url: profile.avatar_url,
            }}
            canSend={!!role}
            canModerate={canManage}
          />
        ) : role ? (
          <VoiceChannelPanel
            channelId={channel.id}
            channelName={channel.name}
            serverId={server.id}
            me={{ id: profile.id, name: profile.display_name, avatar: profile.avatar_url }}
          />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
            <p className="text-5xl">🔊</p>
            <p className="font-display text-lg font-semibold text-snow">{channel.name}</p>
            <p className="max-w-sm text-sm text-muted">Join this server to use voice.</p>
          </div>
        )}
      </main>

      <MemberList serverId={server.id} slug={server.slug} members={members} role={role} meId={profile.id} roles={roles} roleLinks={roleLinks} />
    </div>
  );
}
