import Image from "next/image";
import Link from "next/link";
import { requireProfile } from "@/lib/dal";
import { acceptInvite } from "@/lib/actions/servers";
import { getInviteWithServer } from "@/lib/server-admin";

export const unstable_instant = false;

function initials(name: string): string {
  return name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");
}

/** Shareable invite link: /invite/<code> → shows what you're joining, one-click join. */
export default async function InvitePage({ params }: { params: Promise<{ code: string }> }) {
  await requireProfile();
  const { code } = await params;
  const preview = await getInviteWithServer(code);

  if (!preview) {
    return (
      <div className="mx-auto max-w-md px-6 py-16 text-center">
        <p className="text-4xl">🚫</p>
        <h1 className="mt-4 font-display text-2xl font-bold text-snow">Invite not found</h1>
        <p className="mt-2 text-sm text-muted">This invite link isn’t valid. Ask for a fresh one.</p>
        <Link href="/servers" className="mt-6 inline-block text-sm text-accent-bright hover:underline">Browse servers →</Link>
      </div>
    );
  }

  const { server, inviter, memberCount, titles, valid, reason } = preview;

  return (
    <div className="mx-auto max-w-md px-6 py-16 text-center">
      <div
        className="mx-auto grid h-20 w-20 place-items-center overflow-hidden rounded-3xl border border-line bg-panel2 bg-cover bg-center text-xl font-bold text-snow"
        style={server.icon_url ? { backgroundImage: `url(${server.icon_url})` } : undefined}
      >
        {!server.icon_url && initials(server.name)}
      </div>

      {inviter && (
        <p className="mt-4 text-sm text-muted">
          <span className="text-snow">@{inviter.username}</span> invited you to
        </p>
      )}
      <h1 className="mt-1 font-display text-2xl font-bold text-snow">{server.name}</h1>
      {server.description && <p className="mt-2 text-sm text-muted">{server.description}</p>}
      <p className="mt-2 text-xs text-muted">
        {memberCount} member{memberCount === 1 ? "" : "s"}{server.is_public ? " · Public" : ""}
      </p>

      {titles.length > 0 && (
        <div className="mt-5">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Talking about</p>
          <div className="flex flex-wrap justify-center gap-2">
            {titles.map((t) => (
              <Link
                key={t.id}
                href={`/title/${t.slug}`}
                className="relative aspect-[2/3] w-12 overflow-hidden rounded-lg border border-line bg-faint"
                title={t.name}
              >
                {t.poster_url && <Image src={t.poster_url} alt={t.name} fill sizes="48px" className="object-cover" />}
              </Link>
            ))}
          </div>
        </div>
      )}

      {valid ? (
        <form action={acceptInvite} className="mt-7">
          <input type="hidden" name="code" value={code} />
          <button className="btn-neon px-6 py-3 text-sm">Accept invite</button>
        </form>
      ) : (
        <p className="mt-7 rounded-xl border border-line bg-panel px-4 py-3 text-sm text-accent-bright">
          This invite has {reason === "expired" ? "expired" : "reached its use limit"}. Ask for a new one.
        </p>
      )}
    </div>
  );
}
