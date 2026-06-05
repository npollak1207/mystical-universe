import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireProfile } from "@/lib/dal";
import { getMyServers, getServerBySlug, getMyRole } from "@/lib/servers";
import { updateServer, deleteServer } from "@/lib/actions/servers";
import { ServerRail } from "@/components/servers/server-rail";
import { ServerIconField } from "@/components/servers/server-icon-field";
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
  const mine = await getMyServers(profile.id);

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
