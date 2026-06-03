import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { format } from "date-fns";
import { getCurrentProfile } from "@/lib/dal";
import { getUpcomingParties } from "@/lib/social";
import { getTitles } from "@/lib/queries";
import { createParty } from "@/lib/actions/parties";
import { Avatar } from "@/components/avatar";
import { Film } from "@/components/icons";

export const metadata: Metadata = {
  title: "Watch parties",
  description: "Live discussion rooms for premieres and rewatches.",
};
export const unstable_instant = false;

const input = "rounded-xl border border-line bg-panel2 px-4 py-2.5 text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none";

export default async function PartiesPage() {
  const profile = await getCurrentProfile();
  const [parties, titles] = await Promise.all([getUpcomingParties(50), profile ? getTitles() : Promise.resolve([])]);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-snow">Watch parties</h1>
      <p className="mt-2 text-sm text-muted">Schedule a live room for a premiere or rewatch — everyone chats in real time.</p>

      {profile && (
        <form action={createParty} className="mt-6 grid gap-3 rounded-2xl border border-line bg-panel p-5 sm:grid-cols-2">
          <input name="name" required placeholder="Party name (e.g. Dune 2 rewatch)" className={`${input} sm:col-span-2`} />
          <select name="titleId" defaultValue="" className={input}>
            <option value="">No title</option>
            {titles.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
          <input name="scheduledAt" type="datetime-local" required className={input} />
          <button type="submit" className="btn-neon px-5 py-2.5 text-sm sm:col-span-2">Schedule party</button>
        </form>
      )}

      {parties.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-dashed border-line bg-panel p-10 text-center text-muted">
          No parties scheduled yet.
        </p>
      ) : (
        <ul className="mt-8 space-y-3">
          {parties.map((p) => (
            <li key={p.id}>
              <Link href={`/party/${p.id}`} className="flex items-center gap-4 rounded-2xl border border-line bg-panel p-4 transition hover:border-accent/40">
                {p.title?.poster_url ? (
                  <div className="relative h-16 w-11 flex-none overflow-hidden rounded bg-faint">
                    <Image src={p.title.poster_url} alt="" fill sizes="44px" className="object-cover" />
                  </div>
                ) : (
                  <div className="grid h-16 w-11 flex-none place-items-center rounded bg-faint text-muted">
                    <Film className="h-5 w-5" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-display font-semibold text-snow">{p.name}</p>
                  <p className="text-sm text-muted">
                    {format(new Date(p.scheduled_at), "EEE MMM d · h:mm a")}
                    {p.title ? ` · ${p.title.name}` : ""}
                  </p>
                </div>
                {p.host && <Avatar name={p.host.display_name} src={p.host.avatar_url} size={32} />}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
