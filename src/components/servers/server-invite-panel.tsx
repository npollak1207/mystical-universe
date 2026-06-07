"use client";

import { useState } from "react";
import type { ServerInvite } from "@/lib/database.types";
import { createInvite, deleteInvite, inviteByUsername } from "@/lib/actions/servers";

const inp =
  "w-full rounded-lg border border-line bg-panel2 px-2 py-1 text-xs text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none";

function CopyLink({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    const url = `${typeof window !== "undefined" ? window.location.origin : ""}/invite/${code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked — the code is still visible to copy by hand */
    }
  }
  return (
    <button type="button" onClick={copy} className="shrink-0 rounded-md border border-line px-2 py-1 text-[11px] text-[#cdcdd4] hover:border-accent/50 hover:text-accent-bright">
      {copied ? "Copied ✓" : "Copy link"}
    </button>
  );
}

/** Manage a server's invites: a permanent share link, custom presets, invite
 * existing members by @username (delivered as a DM), and revoke codes. */
export function ServerInvitePanel({ server, invites }: { server: { id: string; slug: string }; invites: ServerInvite[] }) {
  const primary = invites.find((i) => i.is_primary);
  const custom = invites.filter((i) => !i.is_primary);

  return (
    <details>
      <summary className="cursor-pointer text-xs text-muted hover:text-accent-bright">Invite people</summary>
      <div className="mt-2 space-y-3">
        {primary && (
          <div>
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">Permanent link</p>
            <div className="flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-md bg-panel2 px-2 py-1 text-[11px] text-accent-bright">/invite/{primary.code}</code>
              <CopyLink code={primary.code} />
            </div>
          </div>
        )}

        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">Invite by username</p>
          <form action={inviteByUsername} className="flex gap-2">
            <input type="hidden" name="serverId" value={server.id} />
            <input type="hidden" name="slug" value={server.slug} />
            <input name="username" placeholder="@username" className={inp} />
            <button className="btn-neon shrink-0 px-3 py-1 text-xs">Send</button>
          </form>
          <p className="mt-1 text-[10px] text-muted">Drops the invite into their messages.</p>
        </div>

        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">Custom invite</p>
          <div className="flex flex-wrap gap-1.5">
            {([
              { label: "7 days", expiresDays: "7", maxUses: "" },
              { label: "Single use", expiresDays: "", maxUses: "1" },
              { label: "No limit", expiresDays: "", maxUses: "" },
            ] as const).map((preset) => (
              <form key={preset.label} action={createInvite}>
                <input type="hidden" name="serverId" value={server.id} />
                <input type="hidden" name="slug" value={server.slug} />
                <input type="hidden" name="expiresDays" value={preset.expiresDays} />
                <input type="hidden" name="maxUses" value={preset.maxUses} />
                <button className="rounded-full border border-line px-2.5 py-1 text-[11px] text-[#cdcdd4] hover:border-accent/50 hover:text-accent-bright">
                  + {preset.label}
                </button>
              </form>
            ))}
          </div>
          {custom.length > 0 && (
            <ul className="mt-2 space-y-1">
              {custom.map((i) => (
                <li key={i.code} className="flex items-center gap-2 text-[11px]">
                  <code className="min-w-0 flex-1 truncate text-accent-bright">/invite/{i.code}</code>
                  <span className="shrink-0 text-muted">
                    {i.uses}{i.max_uses != null ? `/${i.max_uses}` : ""} used
                  </span>
                  <CopyLink code={i.code} />
                  <form action={deleteInvite}>
                    <input type="hidden" name="code" value={i.code} />
                    <input type="hidden" name="slug" value={server.slug} />
                    <button className="text-muted hover:text-accent-bright" aria-label="Delete invite">✕</button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </details>
  );
}
