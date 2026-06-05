import Link from "next/link";
import type { ServerSummary } from "@/lib/servers";

function initials(name: string): string {
  return name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("");
}

/** Discord-style left icon rail: DMs, your servers, add-server. */
export function ServerRail({ servers, activeSlug }: { servers: ServerSummary[]; activeSlug?: string }) {
  const icon =
    "grid h-12 w-12 place-items-center overflow-hidden rounded-2xl text-sm font-bold transition hover:rounded-xl";
  return (
    <nav className="flex w-[72px] shrink-0 flex-col items-center gap-2 overflow-y-auto border-r border-line bg-panel py-3">
      <Link href="/messages" title="Direct messages" className={`${icon} bg-panel2 text-snow hover:bg-accent/20`}>
        ✉︎
      </Link>
      <div className="my-1 h-px w-8 bg-line" />
      {servers.map((s) => {
        const active = s.slug === activeSlug;
        return (
          <Link
            key={s.id}
            href={`/servers/${s.slug}`}
            title={s.name}
            className={`${icon} ${active ? "rounded-xl bg-accent text-ink" : "bg-panel2 text-snow hover:bg-accent/20"} bg-cover bg-center`}
            style={s.icon_url ? { backgroundImage: `url(${s.icon_url})` } : undefined}
          >
            {!s.icon_url && initials(s.name)}
          </Link>
        );
      })}
      <Link href="/servers" title="Add or discover servers" className={`${icon} bg-panel2 text-2xl text-accent-bright hover:bg-accent/20`}>
        +
      </Link>
    </nav>
  );
}
