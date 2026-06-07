import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireProfile } from "@/lib/dal";
import { getMyServers, getServerBySlug, getMyRole, getServerRoles } from "@/lib/servers";
import { updateServer, deleteServer, createRole, deleteRole } from "@/lib/actions/servers";
import { ServerRail } from "@/components/servers/server-rail";
import { ServerIconField } from "@/components/servers/server-icon-field";
import { ChannelTitlePicker } from "@/components/servers/channel-title-picker";
import { DeleteButton } from "@/components/delete-button";

export const unstable_instant = false;

const inp =
  "w-full rounded-xl border border-line bg-panel2 px-4 py-2.5 text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none";
const label = "mb-1 block text-sm font-medium text-[#cdcdd4]";

export default async function ServerSettingsPage({ params }: { params: Promise<{ slug: string }> }) {
  const profile = await requireProfile();
  const { slug } = await params;
  const server = await getServerBySlug(slug);
  if (!server) notFound();

  const role = await getMyRole(server.id, profile.id);
  if (role !== "owner" && role !== "admin") redirect(`/servers/${slug}`);
  const [mine, roles] = await Promise.all([getMyServers(profile.id), getServerRoles(server.id)]);

  return (
    <div className="flex h-[calc(100vh-64px)] overflow-hidden">
      <ServerRail servers={mine} activeSlug={slug} />
      <div className="flex-1 overflow-y-auto px-6 py-8">
        <div className="mx-auto max-w-xl space-y-8">
          <div className="flex items-center justify-between">
            <h1 className="font-display text-2xl font-bold text-snow">Server settings</h1>
            <Link href={`/servers/${slug}`} className="text-sm text-muted hover:text-accent-bright">← Back</Link>
          </div>

          <form action={updateServer} className="space-y-4 rounded-2xl border border-line bg-panel p-5">
            <input type="hidden" name="id" value={server.id} />
            <input type="hidden" name="slug" value={server.slug} />
            <ServerIconField defaultUrl={server.icon_url ?? ""} />
            <div>
              <label className={label} htmlFor="name">Name</label>
              <input id="name" name="name" required defaultValue={server.name} className={inp} />
            </div>
            <div>
              <label className={label} htmlFor="description">Description</label>
              <textarea id="description" name="description" rows={3} defaultValue={server.description ?? ""} className={inp} />
            </div>
            <label className="flex items-center gap-2 text-sm text-[#cdcdd4]">
              <input type="checkbox" name="isPublic" defaultChecked={server.is_public} className="h-4 w-4 accent-grape" />
              Public — anyone can discover and join
            </label>
            <button className="btn-neon px-5 py-2.5 text-sm">Save changes</button>
          </form>

          {/* Roles */}
          <div className="space-y-4 rounded-2xl border border-line bg-panel p-5">
            <div>
              <p className="font-display font-semibold text-snow">Roles</p>
              <p className="mt-1 text-sm text-muted">
                Colored badges you assign to members (in the member list). Link a title to make a role an
                <span className="text-snow"> auto-unlock</span>: anyone who’s watched it satisfies the role for gated channels.
              </p>
            </div>

            {roles.length > 0 && (
              <ul className="space-y-2">
                {roles.map((r) => (
                  <li key={r.id} className="flex items-center gap-2 rounded-xl border border-line bg-panel2 px-3 py-2">
                    <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: r.color ?? "#a855f7" }} />
                    <span className="min-w-0 flex-1 truncate text-sm text-snow">{r.name}</span>
                    {r.unlock_title_id && <span className="shrink-0 text-[11px] text-muted">🎬 auto-unlock</span>}
                    <form action={deleteRole}>
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="slug" value={server.slug} />
                      <button className="shrink-0 text-muted hover:text-accent-bright" aria-label="Delete role">✕</button>
                    </form>
                  </li>
                ))}
              </ul>
            )}

            <form action={createRole} className="space-y-3 border-t border-line pt-4">
              <input type="hidden" name="serverId" value={server.id} />
              <input type="hidden" name="slug" value={server.slug} />
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <label className={label} htmlFor="rolename">New role</label>
                  <input id="rolename" name="name" required placeholder="Critic, Spoiler-cleared…" className={inp} />
                </div>
                <input type="color" name="color" defaultValue="#a855f7" className="h-11 w-12 shrink-0 cursor-pointer rounded-lg border border-line bg-panel2" aria-label="Role color" />
              </div>
              <div>
                <span className={label}>Auto-unlock title (optional)</span>
                <ChannelTitlePicker />
              </div>
              <button className="btn-neon px-5 py-2.5 text-sm">Add role</button>
            </form>
          </div>

          {role === "owner" && (
            <div className="rounded-2xl border border-rose-500/30 bg-panel p-5">
              <p className="font-display font-semibold text-snow">Danger zone</p>
              <p className="mt-1 text-sm text-muted">Deleting a server removes its channels, messages, and members. This can’t be undone.</p>
              <div className="mt-3">
                <DeleteButton action={deleteServer} id={server.id} message={`Delete "${server.name}" and everything in it?`} />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
