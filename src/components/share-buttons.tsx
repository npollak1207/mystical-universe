"use client";

import { useState } from "react";

export function ShareButtons({ url, title }: { url: string; title: string }) {
  const [copied, setCopied] = useState(false);
  const enc = encodeURIComponent;

  const links = [
    { label: "Share on X", short: "X", href: `https://twitter.com/intent/tweet?text=${enc(title)}&url=${enc(url)}` },
    { label: "Share on Facebook", short: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${enc(url)}` },
    { label: "Share on Reddit", short: "Reddit", href: `https://www.reddit.com/submit?url=${enc(url)}&title=${enc(title)}` },
  ];

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard unavailable — ignore */
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="mr-1 text-xs font-semibold uppercase tracking-wider text-muted">Share</span>
      {links.map((l) => (
        <a
          key={l.short}
          href={l.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={l.label}
          className="rounded-full border border-line px-3 py-1.5 text-sm font-medium text-[#cdcdd4] transition hover:border-accent/50 hover:text-accent-bright"
        >
          {l.short}
        </a>
      ))}
      <button
        type="button"
        onClick={copy}
        className="rounded-full border border-line px-3 py-1.5 text-sm font-medium text-[#cdcdd4] transition hover:border-accent/50 hover:text-accent-bright"
      >
        {copied ? "Copied!" : "Copy link"}
      </button>
    </div>
  );
}
