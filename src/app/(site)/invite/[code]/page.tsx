import { requireProfile } from "@/lib/dal";
import { acceptInvite } from "@/lib/actions/servers";

export const unstable_instant = false;

/** Shareable invite link: /invite/<code> → one-click join. */
export default async function InvitePage({ params }: { params: Promise<{ code: string }> }) {
  await requireProfile();
  const { code } = await params;

  return (
    <div className="mx-auto max-w-md px-6 py-16 text-center">
      <p className="text-4xl">🎟️</p>
      <h1 className="mt-4 font-display text-2xl font-bold text-snow">You’ve been invited</h1>
      <p className="mt-2 text-sm text-muted">Join this server to start chatting.</p>
      <form action={acceptInvite} className="mt-6">
        <input type="hidden" name="code" value={code} />
        <button className="btn-neon px-6 py-3 text-sm">Accept invite</button>
      </form>
    </div>
  );
}
