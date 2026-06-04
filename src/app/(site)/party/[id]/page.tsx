import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { format } from "date-fns";
import { getCurrentProfile } from "@/lib/dal";
import { getParty, getPartyDetail, getPartyMessages } from "@/lib/social";
import { getTitles } from "@/lib/queries";
import { PartyChat } from "@/components/party-chat";
import { PartyCountdown } from "@/components/party-countdown";
import { PartyRsvpButton } from "@/components/party-rsvp-button";
import { PartyHostControls } from "@/components/party-host-controls";
import { Avatar } from "@/components/avatar";

export const unstable_instant = false;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const party = await getParty(id);
  return { title: party?.name ?? "Watch party" };
}

export default async function PartyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const profile = await getCurrentProfile();
  const [party, messages] = await Promise.all([getPartyDetail(id, profile?.id ?? null), getPartyMessages(id)]);
  if (!party) notFound();

  const isHost = profile?.id === party.host_id;
  const titles = isHost ? await getTitles() : [];

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <Link href="/parties" className="text-sm text-muted hover:text-accent-bright">← All parties</Link>

      <div className="mt-3 rounded-2xl border border-line bg-panel p-5">
        <div className="flex flex-wrap items-center gap-3">
          <p className="kicker text-accent-bright">Watch party</p>
          <PartyCountdown scheduledAt={party.scheduled_at} />
        </div>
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

        {party.description && <p className="mt-3 whitespace-pre-wrap text-[#cdcdd4]">{party.description}</p>}

        {/* Attendees + RSVP */}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <PartyRsvpButton
            partyId={party.id}
            initialGoing={party.viewer_rsvp}
            initialCount={party.attendee_count}
            signedIn={Boolean(profile)}
          />
          {party.attendees.length > 0 && (
            <div className="flex items-center gap-2">
              <div className="flex -space-x-2">
                {party.attendees.slice(0, 8).map((a) => (
                  <Link key={a.id} href={`/author/${a.username}`} className="rounded-full ring-2 ring-panel" title={a.display_name}>
                    <Avatar name={a.display_name} src={a.avatar_url} size={28} />
                  </Link>
                ))}
              </div>
              {party.attendee_count > 8 && <span className="text-xs text-muted">+{party.attendee_count - 8}</span>}
            </div>
          )}
        </div>

        {isHost && (
          <PartyHostControls
            party={{
              id: party.id,
              name: party.name,
              description: party.description,
              scheduled_at: party.scheduled_at,
              title_id: party.title_id,
            }}
            titles={titles.map((t) => ({ id: t.id, name: t.name }))}
          />
        )}
      </div>

      <div className="mt-4 rounded-2xl border border-line bg-panel p-3">
        <PartyChat
          partyId={id}
          initialMessages={messages}
          signedIn={Boolean(profile)}
          viewer={
            profile
              ? { id: profile.id, username: profile.username, display_name: profile.display_name, avatar_url: profile.avatar_url }
              : null
          }
        />
      </div>
    </div>
  );
}
