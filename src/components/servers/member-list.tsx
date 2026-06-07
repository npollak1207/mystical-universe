"use client";

import { useEffect, useMemo, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { Avatar } from "@/components/avatar";
import { updateMemberRole, kickMember, assignRole, unassignRole } from "@/lib/actions/servers";
import type { ServerRole, ServerRoleDef } from "@/lib/database.types";
import type { MemberWithProfile } from "@/lib/servers";

/**
 * Member roster with live online dots. Everyone viewing the server joins a
 * Supabase presence channel keyed by their user id; the union of keys is who's
 * online right now.
 */
export function MemberList({
  serverId,
  slug,
  members,
  role,
  meId,
  roles = [],
  roleLinks = [],
}: {
  serverId: string;
  slug: string;
  members: MemberWithProfile[];
  role: ServerRole | null;
  meId: string;
  roles?: ServerRoleDef[];
  roleLinks?: { user_id: string; role_id: string }[];
}) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [online, setOnline] = useState<Set<string>>(new Set([meId]));
  const canManage = role === "owner" || role === "admin";

  // user_id → set of role ids, and a lookup for role metadata.
  const rolesById = useMemo(() => new Map(roles.map((r) => [r.id, r])), [roles]);
  const rolesByUser = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const l of roleLinks) m.set(l.user_id, [...(m.get(l.user_id) ?? []), l.role_id]);
    return m;
  }, [roleLinks]);

  useEffect(() => {
    const channel = supabase.channel(`presence:server:${serverId}`, {
      config: { presence: { key: meId } },
    });
    channel
      .on("presence", { event: "sync" }, () => {
        setOnline(new Set(Object.keys(channel.presenceState())));
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") void channel.track({ at: Date.now() });
      });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [serverId, meId, supabase]);

  const sorted = [...members].sort((a, b) => {
    const ao = a.profile && online.has(a.profile.id) ? 0 : 1;
    const bo = b.profile && online.has(b.profile.id) ? 0 : 1;
    return ao - bo;
  });
  const onlineCount = members.filter((m) => m.profile && online.has(m.profile.id)).length;

  return (
    <aside className="hidden w-56 shrink-0 flex-col border-l border-line bg-panel lg:flex">
      <div className="border-b border-line px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted">
        Members — {onlineCount}/{members.length} online
      </div>
      <ul className="flex-1 space-y-1 overflow-y-auto p-2">
        {sorted.map((m, i) => {
          const isOnline = m.profile ? online.has(m.profile.id) : false;
          return (
            <li key={m.profile?.id ?? `m-${i}`} className="flex items-center gap-2 rounded-md px-2 py-1 hover:bg-panel2/60">
              <div className="relative">
                <Avatar name={m.profile?.display_name ?? "?"} src={m.profile?.avatar_url ?? null} size={28} />
                <span
                  className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-panel ${isOnline ? "bg-emerald-400" : "bg-muted/40"}`}
                />
              </div>
              <div className={`min-w-0 flex-1 ${isOnline ? "" : "opacity-60"}`}>
                <p className="truncate text-sm text-snow">{m.profile?.display_name ?? "Unknown"}</p>
                <p className="text-[11px] text-muted">{m.role}</p>
                {m.profile && (rolesByUser.get(m.profile.id)?.length ?? 0) > 0 && (
                  <div className="mt-0.5 flex flex-wrap gap-1">
                    {(rolesByUser.get(m.profile.id) ?? []).map((rid) => {
                      const r = rolesById.get(rid);
                      if (!r) return null;
                      return (
                        <span
                          key={rid}
                          className="rounded-full px-1.5 text-[10px] font-medium"
                          style={{ color: r.color ?? "#a855f7", backgroundColor: `${r.color ?? "#a855f7"}22` }}
                        >
                          {r.name}
                        </span>
                      );
                    })}
                  </div>
                )}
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
                    {roles.length > 0 && (
                      <div className="border-t border-line pt-1">
                        <p className="px-0.5 pb-1 text-[10px] uppercase tracking-wider text-muted">Roles</p>
                        {roles.map((r) => {
                          const has = (rolesByUser.get(m.profile!.id) ?? []).includes(r.id);
                          return (
                            <form key={r.id} action={has ? unassignRole : assignRole}>
                              <input type="hidden" name="serverId" value={serverId} />
                              <input type="hidden" name="slug" value={slug} />
                              <input type="hidden" name="userId" value={m.profile!.id} />
                              <input type="hidden" name="roleId" value={r.id} />
                              <button className="flex w-full items-center gap-1.5 text-left text-xs text-[#cdcdd4] hover:text-accent-bright">
                                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: r.color ?? "#a855f7" }} />
                                <span className="flex-1 truncate">{r.name}</span>
                                <span className="text-muted">{has ? "✓" : "+"}</span>
                              </button>
                            </form>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </details>
              )}
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
