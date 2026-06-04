"use client";

import { useState } from "react";

/** Copies the current page URL (or uses the native share sheet on mobile). */
export function ShareButton({ label = "Share" }: { label?: string }) {
  const [copied, setCopied] = useState(false);

  const onClick = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* user dismissed the share sheet — nothing to do */
    }
  };

  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-full border border-line px-4 py-1.5 text-sm font-medium text-[#cdcdd4] transition hover:border-accent/50 hover:text-accent-bright"
    >
      {copied ? "Copied!" : label}
    </button>
  );
}
