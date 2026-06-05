import { Avatar } from "@/components/avatar";
import { updateMemberRole, kickMember } from "@/lib/actions/servers";
import type { ServerRole } from "@/lib/database.types";
import type { MemberWithProfile } from "@/lib/servers";

export function MemberList({
  serverId,
  slug,
  members,
  role,
}: {
  serverId: string;
  slug: string;
  members: MemberWithProfile[];
  role: ServerRole | null;
}) {
  const canManage = role === "owner" || role === "admin";
  return (
    <aside className="hidden w-56 shrink-0 flex-col border-l border-line bg-panel lg:flex">
      <div className="border-b border-line px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted">
        Members — {members.length}
      </div>
      <ul className="flex-1 space-y-1 overflow-y-auto p-2">
        {members.map((m, i) => (
          <li key={m.profile?.id ?? `m-${i}`} className="flex items-center gap-2 rounded-md px-2 py-1 hover:bg-panel2/60">
            <Avatar name={m.profile?.display_name ?? "?"} src={m.profile?.avatar_url ?? null} size={28} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm text-snow">{m.profile?.display_name ?? "Unknown"}</p>
              <p className="text-[11px] text-muted">{m.role}</p>
            </div>
            {canManage && m.role !== "owner" && m.profile && (
              <details className="relative">
                <summary className="cursor-pointer list-none text-muted hover:text-accent-bright">⋯</summary>
                <div className="absolute right-0 z-10 mt-1 w-40 space-y-1 rounded-lg border border-line bg-panel2 p-2 shadow-lg">
                  <form action={updateMemberRole}>
                    <input type="hidden" name="serverId" value={serverId} />
                    <input type="hidden" name="slug" value={slug} />
                    <input type="hidden" name="userId" value={m.profile.id} />
                    <input type="hidden" name="role" value={m.role === "admin" ? "member" : "admin"} />
                    <button className="w-full text-left text-xs text-[#cdcdd4] hover:text-accent-bright">
                      {m.role === "admin" ? "Demote to member" : "Make admin"}
                    </button>
                  </form>
                  <form action={kickMember}>
                    <input type="hidden" name="serverId" value={serverId} />
                    <input type="hidden" name="slug" value={slug} />
                    <input type="hidden" name="userId" value={m.profile.id} />
                    <button className="w-full text-left text-xs text-rose-400 hover:text-rose-300">Kick</button>
                  </form>
                </div>
              </details>
            )}
          </li>
        ))}
      </ul>
    </aside>
  );
}
