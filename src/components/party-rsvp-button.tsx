"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { togglePartyRsvp } from "@/lib/actions/parties";

/** Join / leave a watch party, with an optimistic count. */
export function PartyRsvpButton({
  partyId,
  initialGoing,
  initialCount,
  signedIn,
}: {
  partyId: string;
  initialGoing: boolean;
  initialCount: number;
  signedIn: boolean;
}) {
  const router = useRouter();
  const [going, setGoing] = useState(initialGoing);
  const [count, setCount] = useState(initialCount);
  const [pending, startTransition] = useTransition();

  function toggle() {
    if (!signedIn) {
      router.push("/login?next=" + encodeURIComponent(`/party/${partyId}`));
      return;
    }
    const next = !going;
    setGoing(next);
    setCount((c) => c + (next ? 1 : -1));
    startTransition(() => void togglePartyRsvp(partyId));
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={pending}
      aria-pressed={going}
      className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition disabled:opacity-60 ${
        going
          ? "border border-accent/50 bg-accent/10 text-accent-bright"
          : "btn-neon"
      }`}
    >
      {going ? "✓ Going" : "Join party"}
      <span className="tabular-nums opacity-80">· {count}</span>
    </button>
  );
}
