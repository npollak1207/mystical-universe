import Link from "next/link";
import { requireProfile } from "@/lib/dal";
import { getMyServers, getPublicServers } from "@/lib/servers";
import { createServer, joinServer, acceptInvite } from "@/lib/actions/servers";
import { ServerRail } from "@/components/servers/server-rail";

export const unstable_instant = false;

const inp =
  "w-full rounded-xl border border-line bg-panel2 px-4 py-2.5 text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none";
const label = "mb-1 block text-sm font-medium text-[#cdcdd4]";

const INVITE_MSG: Record<string, string> = {
  invalid: "That invite code isn’t valid.",
  expired: "That invite has expired.",
  used: "That invite has reached its use limit.",
};

export default async function ServersPage({
  searchParams,
}: {
  searchParams: Promise<{ invite?: string }>;
}) {
  const profile = await requireProfile();
  const { invite } = await searchParams;
  const [mine, publicServers] = await Promise.all([getMyServers(profile.id), getPublicServers(60)]);
  const joined = new Set(mine.map((s) => s.id));
  const discover = publicServers.filter((s) => !joined.has(s.id));

  return (
    <div className="flex h-[calc(100vh-64px)] overflow-hidden">
      <ServerRail servers={mine} />
      <div className="flex-1 overflow-y-auto px-6 py-8">
        <div className="mx-auto max-w-2xl space-y-10">
          <header>
            <h1 className="font-display text-2xl font-bold text-snow">Servers</h1>
            <p className="mt-1 text-sm text-muted">Create a community, join a public one, or redeem an invite.</p>
          </header>

          {invite && INVITE_MSG[invite] && (
            <p className="rounded-xl border border-line bg-panel px-4 py-3 text-sm text-accent-bright">{INVITE_MSG[invite]}</p>
          )}

          {/* Create */}
          <section className="space-y-3 rounded-2xl border border-line bg-panel p-5">
            <p className="font-display font-semibold text-snow">Create a server</p>
            <form action={createServer} className="space-y-3">
              <div>
                <label className={label} htmlFor="name">Name</label>
                <input id="name" name="name" required placeholder="My Community" className={inp} />
              </div>
              <div>
                <label className={label} htmlFor="description">Description</label>
                <textarea id="description" name="description" rows={2} className={inp} />
              </div>
              <label className="flex items-center gap-2 text-sm text-[#cdcdd4]">
                <input type="checkbox" name="isPublic" className="h-4 w-4 accent-grape" />
                Public — anyone can discover and join
              </label>
              <button className="btn-neon px-5 py-2.5 text-sm">Create server</button>
            </form>
          </section>

          {/* Redeem invite */}
          <section className="space-y-3 rounded-2xl border border-line bg-panel p-5">
            <p className="font-display font-semibold text-snow">Have an invite?</p>
            <form action={acceptInvite} className="flex items-end gap-2">
              <input name="code" placeholder="invite code" className={inp} />
              <button className="rounded-full border border-line px-5 py-2.5 text-sm font-medium text-[#cdcdd4] hover:border-accent/50 hover:text-accent-bright">
                Join
              </button>
            </form>
          </section>

          {/* Discovery */}
          <section>
            <p className="mb-3 font-display font-semibold text-snow">Discover public servers</p>
            {discover.length === 0 ? (
              <p className="text-sm text-muted">No public servers to show yet.</p>
            ) : (
              <ul className="space-y-2">
                {discover.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-panel p-4">
                    <div className="min-w-0">
                      <Link href={`/servers/${s.slug}`} className="font-medium text-snow hover:text-accent-bright">{s.name}</Link>
                      {s.description && <p className="truncate text-sm text-muted">{s.description}</p>}
                    </div>
                    <form action={joinServer}>
                      <input type="hidden" name="serverId" value={s.id} />
                      <input type="hidden" name="slug" value={s.slug} />
                      <button className="btn-neon px-4 py-2 text-sm">Join</button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
