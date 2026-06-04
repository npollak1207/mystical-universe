"use client";

import { useState } from "react";
import { updateParty, cancelParty } from "@/lib/actions/parties";
import { TitleAutocomplete } from "@/components/title-autocomplete";

const input =
  "w-full rounded-xl border border-line bg-panel2 px-4 py-2.5 text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none";

/** Convert an ISO timestamp to the local value a datetime-local input expects. */
function toLocalInput(iso: string): string {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function PartyHostControls({
  party,
  titles,
}: {
  party: { id: string; name: string; description: string | null; scheduled_at: string; title_id: string | null };
  titles: { id: string; name: string }[];
}) {
  const [editing, setEditing] = useState(false);
  const [titleId, setTitleId] = useState(party.title_id ?? "");

  if (!editing) {
    return (
      <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="rounded-full border border-line px-4 py-1.5 text-sm font-medium text-[#cdcdd4] hover:border-accent/50 hover:text-accent-bright"
        >
          Edit party
        </button>
        <form action={cancelParty} onSubmit={(e) => { if (!window.confirm("Cancel this watch party? This deletes the room and its chat.")) e.preventDefault(); }}>
          <input type="hidden" name="id" value={party.id} />
          <button type="submit" className="rounded-full border border-line px-4 py-1.5 text-sm font-medium text-gold hover:bg-gold/10">
            Cancel party
          </button>
        </form>
      </div>
    );
  }

  return (
    <form action={updateParty} className="mt-4 grid gap-3 border-t border-line pt-4">
      <input type="hidden" name="id" value={party.id} />
      <input type="hidden" name="titleId" value={titleId} />
      <input name="name" required defaultValue={party.name} className={input} />
      <textarea name="description" rows={2} defaultValue={party.description ?? ""} placeholder="Description (optional)" className={`${input} resize-none`} />
      <div className="flex flex-wrap items-center gap-3">
        <TitleAutocomplete titles={titles} value={titleId} onChange={setTitleId} />
        <input name="scheduledAt" type="datetime-local" required defaultValue={toLocalInput(party.scheduled_at)} className={`${input} max-w-xs [color-scheme:dark]`} />
      </div>
      <div className="flex gap-2">
        <button type="submit" className="btn-neon px-5 py-2 text-sm">Save changes</button>
        <button type="button" onClick={() => setEditing(false)} className="rounded-full border border-line px-4 py-2 text-sm text-muted hover:text-snow">
          Cancel
        </button>
      </div>
    </form>
  );
}
