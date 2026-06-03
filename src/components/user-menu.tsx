"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { logout } from "@/lib/actions/auth";

type Item = { href: string; label: string };

/** Avatar dropdown holding secondary destinations + sign out. */
export function UserMenu({
  username,
  displayName,
  avatarUrl,
  isStaff,
}: {
  username: string;
  displayName: string;
  avatarUrl: string | null;
  isStaff: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const items: Item[] = [
    { href: `/author/${username}`, label: "Profile" },
    { href: "/write", label: "My articles" },
    { href: "/lists", label: "Lists" },
    { href: "/messages", label: "Messages" },
    { href: "/wrapped", label: "Wrapped" },
    { href: "/leaderboard", label: "Leaderboard" },
    ...(isStaff ? [{ href: "/studio", label: "Studio" }] : []),
    { href: "/account", label: "Account" },
  ];

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Account menu"
        className="flex items-center gap-2 rounded-full text-sm font-medium text-snow transition hover:text-accent-bright"
      >
        <Avatar name={displayName} src={avatarUrl} size={30} />
        <span className="hidden sm:inline">{displayName}</span>
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-48 rounded-xl border border-line bg-panel2 p-1.5 shadow-xl">
          {items.map((it) => (
            <Link
              key={it.href}
              href={it.href}
              onClick={() => setOpen(false)}
              className="block rounded-lg px-3 py-2 text-sm text-[#cdcdd4] transition hover:bg-accent/10 hover:text-accent-bright"
            >
              {it.label}
            </Link>
          ))}
          <div className="my-1 border-t border-line" />
          <form action={logout}>
            <button
              type="submit"
              className="block w-full rounded-lg px-3 py-2 text-left text-sm text-muted transition hover:bg-accent/10 hover:text-accent-bright"
            >
              Sign out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
