import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { format } from "date-fns";
import { getCurrentProfile } from "@/lib/dal";
import { getUpcomingParties, getPastParties, type PartyCard } from "@/lib/social";
import { getTitles } from "@/lib/queries";
import { partyStatus } from "@/lib/party-status";
import { PartyCreateForm } from "@/components/party-create-form";
import { PartyCountdown } from "@/components/party-countdown";
import { Avatar } from "@/components/avatar";
import { Film } from "@/components/icons";

export const metadata: Metadata = {
  title: "Watch parties",
  description: "Live discussion rooms for premieres and rewatches.",
};
export const unstable_instant = false;

export default async function PartiesPage() {
  const profile = await getCurrentProfile();
  const [upcoming, past, titles] = await Promise.all([
    getUpcomingParties(50),
    getPastParties(20),
    profile ? getTitles() : Promise.resolve([]),
  ]);

  const live = upcoming.filter((p) => partyStatus(p.scheduled_at) === "live");
  const soon = upcoming.filter((p) => partyStatus(p.scheduled_at) === "upcoming");

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-snow">Watch parties</h1>
      <p className="mt-2 text-sm text-muted">Schedule a live room for a premiere or rewatch — everyone chats in real time.</p>

      {profile && <PartyCreateForm titles={titles.map((t) => ({ id: t.id, name: t.name }))} />}

      <PartySection title="Live now" parties={live} />
      <PartySection title="Upcoming" parties={soon} />
      <PartySection title="Past parties" parties={past} muted />

      {live.length === 0 && soon.length === 0 && past.length === 0 && (
        <p className="mt-8 rounded-2xl border border-dashed border-line bg-panel p-10 text-center text-muted">
          No parties yet. {profile ? "Schedule the first one above." : "Sign in to schedule one."}
        </p>
      )}
    </div>
  );
}

function PartySection({ title, parties, muted }: { title: string; parties: PartyCard[]; muted?: boolean }) {
  if (parties.length === 0) return null;
  return (
    <section className="mt-8">
      <h2 className="mb-3 font-display font-semibold text-snow">{title}</h2>
      <ul className={`space-y-3 ${muted ? "opacity-80" : ""}`}>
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
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-display font-semibold text-snow">{p.name}</p>
                  <PartyCountdown scheduledAt={p.scheduled_at} variant="badge" />
                </div>
                <p className="mt-0.5 text-sm text-muted">
                  {format(new Date(p.scheduled_at), "EEE MMM d · h:mm a")}
                  {p.title ? ` · ${p.title.name}` : ""}
                  {p.attendee_count > 0 ? ` · ${p.attendee_count} going` : ""}
                </p>
              </div>
              {p.host && <Avatar name={p.host.display_name} src={p.host.avatar_url} size={32} />}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
