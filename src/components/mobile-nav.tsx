"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { logout } from "@/lib/actions/auth";

type NavCategory = { slug: string; name: string };

const BROWSE = [
  { href: "/titles", label: "Movies & TV" },
  { href: "/collections", label: "Collections" },
  { href: "/tags", label: "Topics" },
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/search", label: "Search" },
];

/**
 * Mobile navigation sheet. The desktop header hides category/browse links
 * below `md`; this hamburger opens a full-screen menu so phone users can
 * actually navigate the site.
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

  // Lock background scroll while the sheet is open.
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
    "rounded-lg px-3 py-2.5 text-base font-medium text-ink-700 transition hover:bg-grape/5 hover:text-grape";

  return (
    <div className="md:hidden">
      <button
        type="button"
        aria-label="Open menu"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="flex h-8 w-8 items-center justify-center rounded-full border border-line text-ink-700 transition hover:border-grape/50 hover:text-grape"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-[18px] w-[18px]">
          <path d="M3 6h18M3 12h18M3 18h18" />
        </svg>
      </button>

      {open && (
        <div className="fixed inset-0 z-[80] flex flex-col bg-paper/98 backdrop-blur-xl">
          <div className="brand-bar" />
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <span className="font-display text-lg font-bold text-ink">
              The Mystical <span className="brand-text">Universe</span>
            </span>
            <button
              type="button"
              aria-label="Close menu"
              onClick={close}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-line text-ink-700 transition hover:border-magenta/50 hover:text-magenta"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-[18px] w-[18px]">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>

          <nav className="flex flex-1 flex-col gap-1 overflow-y-auto p-4">
            <Link href="/" onClick={close} className={linkCls}>Home</Link>
            {categories.length > 0 && (
              <p className="kicker mt-3 px-3 text-ink-400">Sections</p>
            )}
            {categories.map((c) => (
              <Link key={c.slug} href={`/category/${c.slug}`} onClick={close} className={linkCls}>
                {c.name}
              </Link>
            ))}
            <p className="kicker mt-3 px-3 text-ink-400">Browse</p>
            {BROWSE.map((b) => (
              <Link key={b.href} href={b.href} onClick={close} className={linkCls}>
                {b.label}
              </Link>
            ))}

            <div className="my-3 border-t border-line" />
            {authed ? (
              <>
                <Link href="/feed" onClick={close} className={linkCls}>Your feed</Link>
                <Link href="/notifications" onClick={close} className={linkCls}>Notifications</Link>
                <Link href="/account" onClick={close} className={linkCls}>Account</Link>
                {isStaff && <Link href="/studio" onClick={close} className={linkCls}>Studio</Link>}
                <form action={logout} className="mt-1 px-3">
                  <button type="submit" className="text-sm font-medium text-ink-400 hover:text-magenta">
                    Sign out
                  </button>
                </form>
              </>
            ) : (
              <div className="mt-1 flex gap-2 px-3">
                <Link href="/login" onClick={close} className="rounded-full border border-line px-4 py-2 text-sm font-medium text-ink-700">
                  Log in
                </Link>
                <Link href="/signup" onClick={close} className="btn-neon px-4 py-2 text-sm">
                  Join
                </Link>
              </div>
            )}
          </nav>
        </div>
      )}
    </div>
  );
}
