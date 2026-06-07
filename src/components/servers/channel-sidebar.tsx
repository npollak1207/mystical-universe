import Link from "next/link";
import type { Channel, ChannelCategory, ServerRole, ServerInvite } from "@/lib/database.types";
import { createChannel, createCategory, leaveServer } from "@/lib/actions/servers";
import { VoicePresenceChannels } from "@/components/servers/voice-presence-channels";
import { ChannelTitlePicker } from "@/components/servers/channel-title-picker";
import { ServerInvitePanel } from "@/components/servers/server-invite-panel";

const inp =
  "w-full rounded-lg border border-line bg-panel2 px-2.5 py-1.5 text-sm text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none";

function ChannelGroup({
  label,
  prefix,
  channels,
  slug,
  activeChannelId,
  unread,
}: {
  label: string;
  prefix: string;
  channels: Channel[];
  slug: string;
  activeChannelId?: string;
  unread: Set<string>;
}) {
  if (channels.length === 0) return null;
  return (
    <div>
      <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</p>
      <ul className="mt-1">
        {channels.map((c) => {
          const active = c.id === activeChannelId;
          const isUnread = !active && unread.has(c.id);
          return (
            <li key={c.id}>
              <Link
                href={`/servers/${slug}/${c.id}`}
                className={`flex items-center gap-2 truncate rounded-md px-2 py-1 text-sm ${active ? "bg-panel2 text-snow" : isUnread ? "font-semibold text-snow hover:bg-panel2/60" : "text-[#cdcdd4] hover:bg-panel2/60 hover:text-snow"}`}
              >
                <span className="text-muted">{c.is_private ? "🔒" : prefix}</span>
                <span className="truncate">{c.name}</span>
                {isUnread && <span className="ml-auto h-2 w-2 shrink-0 rounded-full bg-accent" />}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function ChannelSidebar({
  server,
  channels,
  categories,
  activeChannelId,
  role,
  invites,
  unreadChannelIds = [],
}: {
  server: { id: string; slug: string; name: string };
  channels: Channel[];
  categories: ChannelCategory[];
  activeChannelId?: string;
  role: ServerRole | null;
  invites: ServerInvite[];
  unreadChannelIds?: string[];
}) {
  const canManage = role === "owner" || role === "admin";
  const text = channels.filter((c) => c.kind === "text");
  const voice = channels.filter((c) => c.kind === "voice");
  const unread = new Set(unreadChannelIds);

  const knownCat = new Set(categories.map((c) => c.id));
  const uncategorized = text.filter((c) => !c.category_id || !knownCat.has(c.category_id));
  const inCategory = (catId: string) => text.filter((c) => c.category_id === catId);

  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-line bg-panel">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <span className="truncate font-display font-semibold text-snow">{server.name}</span>
        {canManage && (
          <Link href={`/servers/${server.slug}/settings`} aria-label="Server settings" className="text-muted hover:text-accent-bright">
            ⚙︎
          </Link>
        )}
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-2 py-3">
        <ChannelGroup label="Text channels" prefix="#" channels={uncategorized} slug={server.slug} activeChannelId={activeChannelId} unread={unread} />
        {categories.map((cat) => (
          <ChannelGroup key={cat.id} label={cat.name} prefix="#" channels={inCategory(cat.id)} slug={server.slug} activeChannelId={activeChannelId} unread={unread} />
        ))}
        <VoicePresenceChannels serverId={server.id} slug={server.slug} channels={voice} activeChannelId={activeChannelId} />

        {canManage && (
          <div className="space-y-2 px-2">
            <details>
              <summary className="cursor-pointer text-xs text-muted hover:text-accent-bright">+ Create channel</summary>
              <form action={createChannel} className="mt-2 space-y-2">
                <input type="hidden" name="serverId" value={server.id} />
                <input type="hidden" name="slug" value={server.slug} />
                <input name="name" required placeholder="channel-name" className={inp} />
                <select name="kind" defaultValue="text" className={inp}>
                  <option value="text">Text channel</option>
                  <option value="voice">Voice channel</option>
                </select>
                <ChannelTitlePicker />
                {categories.length > 0 && (
                  <select name="categoryId" defaultValue="" className={inp}>
                    <option value="">No category</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                )}
                <label className="flex items-center gap-2 text-xs text-muted">
                  <input type="checkbox" name="isPrivate" className="h-3.5 w-3.5 accent-grape" /> Private channel
                </label>
                <label className="flex items-center gap-2 text-xs text-muted">
                  <input type="checkbox" name="spoilerGated" className="h-3.5 w-3.5 accent-grape" /> Spoiler-gated (linked title only — hidden until watched)
                </label>
                <button className="btn-neon w-full px-3 py-1.5 text-xs">Create</button>
              </form>
            </details>
            <details>
              <summary className="cursor-pointer text-xs text-muted hover:text-accent-bright">+ Create category</summary>
              <form action={createCategory} className="mt-2 flex gap-2">
                <input type="hidden" name="serverId" value={server.id} />
                <input type="hidden" name="slug" value={server.slug} />
                <input name="name" required placeholder="Category name" className={inp} />
                <button className="btn-neon px-3 py-1.5 text-xs">Add</button>
              </form>
            </details>
          </div>
        )}
      </div>

      <div className="space-y-2 border-t border-line p-3">
        {canManage && <ServerInvitePanel server={{ id: server.id, slug: server.slug }} invites={invites} />}
        {role && role !== "owner" && (
          <form action={leaveServer}>
            <input type="hidden" name="serverId" value={server.id} />
            <button className="w-full rounded-lg border border-line px-3 py-1.5 text-xs text-muted hover:border-accent hover:text-accent-bright">
              Leave server
            </button>
          </form>
        )}
      </div>
    </aside>
  );
}
