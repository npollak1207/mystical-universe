import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { format } from "date-fns";
import { getCurrentProfile } from "@/lib/dal";
import { getParty, getPartyMessages } from "@/lib/social";
import { PartyChat } from "@/components/party-chat";

export const unstable_instant = false;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const party = await getParty(id);
  return { title: party?.name ?? "Watch party" };
}

export default async function PartyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [party, messages, profile] = await Promise.all([
    getParty(id),
    getPartyMessages(id),
    getCurrentProfile(),
  ]);
  if (!party) notFound();

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <Link href="/parties" className="text-sm text-muted hover:text-accent-bright">← All parties</Link>
      <div className="mt-3 rounded-2xl border border-line bg-panel p-5">
        <p className="kicker text-accent-bright">Watch party</p>
        <h1 className="mt-1 font-display text-2xl font-bold text-snow">{party.name}</h1>
        <p className="mt-1 text-sm text-muted">
          {format(new Date(party.scheduled_at), "EEEE, MMM d · h:mm a")}
          {party.title && (
            <>
              {" · "}
              <Link href={`/title/${party.title.slug}`} className="text-accent-bright hover:underline">{party.title.name}</Link>
            </>
          )}
          {party.host && <> · hosted by {party.host.display_name}</>}
        </p>
      </div>

      <div className="mt-4 rounded-2xl border border-line bg-panel p-3">
        <PartyChat partyId={id} initialMessages={messages} signedIn={Boolean(profile)} />
      </div>
    </div>
  );
}
