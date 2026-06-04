"use client";

import { useState } from "react";
import { createParty } from "@/lib/actions/parties";
import { TitleAutocomplete } from "@/components/title-autocomplete";

const input =
  "rounded-xl border border-line bg-panel2 px-4 py-2.5 text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none";

/** Schedule-a-party form using the TMDB title picker (search + import on pick). */
export function PartyCreateForm({ titles }: { titles: { id: string; name: string }[] }) {
  const [titleId, setTitleId] = useState("");

  return (
    <form action={createParty} className="mt-6 grid gap-3 rounded-2xl border border-line bg-panel p-5">
      <input name="name" required placeholder="Party name (e.g. Dune 2 rewatch)" className={input} />
      <textarea name="description" rows={2} placeholder="What's the plan? (optional)" className={`${input} resize-none`} />
      <div className="flex flex-wrap items-center gap-3">
        <TitleAutocomplete titles={titles} value={titleId} onChange={setTitleId} />
        <input name="scheduledAt" type="datetime-local" required className={`${input} [color-scheme:dark]`} />
      </div>
      <input type="hidden" name="titleId" value={titleId} />
      <button type="submit" className="btn-neon px-5 py-2.5 text-sm">Schedule party</button>
    </form>
  );
}
