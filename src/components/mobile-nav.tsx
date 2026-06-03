"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { logout } from "@/lib/actions/auth";

type NavCategory = { slug: string; name: string };

const BROWSE = [
  { href: "/explore", label: "Explore" },
  { href: "/titles", label: "Titles" },
  { href: "/watch", label: "Watch" },
  { href: "/parties", label: "Parties" },
  { href: "/collections", label: "Collections" },
  { href: "/search", label: "Search" },
];

const SOCIAL = [
  { href: "/write", label: "Write" },
  { href: "/messages", label: "Messages" },
  { href: "/lists", label: "Lists" },
  { href: "/wrapped", label: "Wrapped" },
  { href: "/leaderboard", label: "Leaderboard" },
];

/**
 * Mobile navigation sheet. The desktop header hides the browse links below
 * `md`; this hamburger opens a full-screen menu so phone users can navigate.
 */
export function MobileNav({
  categories,
  authed,
  isStaff,
}: {
  categories: NavCategory[];
  authed: boolean;
  isStaff: boolean;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const close = () => setOpen(false);
  const linkCls =
    "rounded-lg px-3 py-2.5 text-base font-medium text-[#cdcdd4] transition hover:bg-accent/10 hover:text-accent-bright";

  return (
    <div className="md:hidden">
      <button
        type="button"
        aria-label="Open menu"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="flex h-9 w-9 items-center justify-center rounded-lg border border-line text-muted transition hover:border-accent hover:text-snow"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-[18px] w-[18px]">
          <path d="M3 6h18M3 12h18M3 18h18" />
        </svg>
      </button>

      {open && (
        <div className="fixed inset-0 z-[80] flex flex-col bg-night/98 backdrop-blur-xl">
          <div className="flex items-center justify-between border-b border-line px-4 py-3.5">
            <span className="font-display text-lg font-extrabold text-snow">
              The Mystical <span className="text-accent">Universe</span>
            </span>
            <button
              type="button"
              aria-label="Close menu"
              onClick={close}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-line text-muted transition hover:border-accent hover:text-snow"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-[18px] w-[18px]">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>

          <nav className="flex flex-1 flex-col gap-1 overflow-y-auto p-4">
            <Link href="/" onClick={close} className={linkCls}>Home</Link>
            {BROWSE.map((b) => (
              <Link key={b.href} href={b.href} onClick={close} className={linkCls}>
                {b.label}
              </Link>
            ))}
            {categories.length > 0 && (
              <p className="kicker mt-4 px-3">Sections</p>
            )}
            {categories.map((c) => (
              <Link key={c.slug} href={`/category/${c.slug}`} onClick={close} className={linkCls}>
                {c.name}
              </Link>
            ))}

            <div className="my-3 border-t border-line" />
            {authed ? (
              <>
                {SOCIAL.map((s) => (
                  <Link key={s.href} href={s.href} onClick={close} className={linkCls}>
                    {s.label}
                  </Link>
                ))}
                <Link href="/account" onClick={close} className={linkCls}>Account</Link>
                {isStaff && <Link href="/studio" onClick={close} className={linkCls}>Studio</Link>}
                <form action={logout} className="mt-1 px-3">
                  <button type="submit" className="text-sm font-medium text-muted hover:text-accent-bright">
                    Sign out
                  </button>
                </form>
              </>
            ) : (
              <div className="mt-1 flex gap-2 px-3">
                <Link href="/login" onClick={close} className="rounded-lg border border-line px-4 py-2 text-sm font-semibold text-[#cdcdd4]">
                  Log in
                </Link>
                <Link href="/signup" onClick={close} className="btn-neon px-4 py-2 text-sm">
                  Sign in
                </Link>
              </div>
            )}
          </nav>
        </div>
      )}
    </div>
  );
}
