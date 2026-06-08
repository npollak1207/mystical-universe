"use client";

import { useEffect, useState, type ComponentType } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { SearchBar } from "@/components/search-bar";
import { logout } from "@/lib/actions/auth";
import { useFocusTrap } from "@/lib/use-focus-trap";
import {
  Home,
  Globe,
  Film,
  Video,
  Users,
  Bookmark,
  User,
  FileText,
  List,
  Mail,
  Star,
  Poll,
  Pen,
  Settings,
  ChevronDown,
  LogOut,
} from "@/components/icons";

type Row = { href: string; label: string; Icon: ComponentType<{ className?: string }> };

const BROWSE: Row[] = [
  { href: "/", label: "Home", Icon: Home },
  { href: "/explore", label: "Explore", Icon: Globe },
  { href: "/titles", label: "Titles", Icon: Film },
  { href: "/watch", label: "Watch", Icon: Video },
  { href: "/parties", label: "Parties", Icon: Users },
  { href: "/collections", label: "Collections", Icon: Bookmark },
];

const rowCls =
  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-base font-medium text-[#cdcdd4] transition hover:bg-accent/10 hover:text-accent-bright";

/**
 * Mobile navigation sheet. The desktop header hides the browse links below
 * `md`; this hamburger opens a full-screen menu so phone users can navigate.
 *
 * Browse is a single-column icon list. The authed account links (which mirror
 * the desktop `UserMenu` dropdown) collapse behind a profile button that
 * expands them on tap.
 */
export function MobileNav({
  authed,
  isStaff,
  username,
  displayName,
  avatarUrl,
}: {
  authed: boolean;
  isStaff: boolean;
  username: string | null;
  displayName: string;
  avatarUrl: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [acctOpen, setAcctOpen] = useState(false);
  // Trap focus inside the open sheet; focus is restored to the hamburger on close.
  const trapRef = useFocusTrap<HTMLDivElement>(open && mounted);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const close = () => setOpen(false);

  // Mirrors the desktop UserMenu dropdown (see user-menu.tsx).
  const account: Row[] = [
    ...(username ? [{ href: `/author/${username}`, label: "Profile", Icon: User }] : []),
    { href: "/write", label: "My articles", Icon: FileText },
    { href: "/lists", label: "Lists", Icon: List },
    { href: "/messages", label: "Messages", Icon: Mail },
    { href: "/wrapped", label: "Wrapped", Icon: Star },
    { href: "/leaderboard", label: "Leaderboard", Icon: Poll },
    ...(isStaff ? [{ href: "/studio", label: "Studio", Icon: Pen }] : []),
    { href: "/account", label: "Account", Icon: Settings },
  ];

  const renderRows = (items: Row[]) => (
    <div className="flex flex-col gap-1">
      {items.map(({ href, label, Icon }) => (
        <Link key={href} href={href} onClick={close} className={rowCls}>
          <Icon className="h-[18px] w-[18px] shrink-0" />
          <span className="truncate">{label}</span>
        </Link>
      ))}
    </div>
  );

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

      {open && mounted && createPortal(
        <div
          ref={trapRef}
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          className="fixed inset-0 z-[80] flex flex-col bg-night/98 backdrop-blur-xl"
        >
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

          <nav className="flex flex-1 flex-col gap-5 overflow-y-auto p-4">
            <SearchBar className="w-full" onNavigate={close} />

            <section>
              <p className="kicker mb-2 px-1">Browse</p>
              {renderRows(BROWSE)}
            </section>

            {authed ? (
              <section>
                <button
                  type="button"
                  aria-expanded={acctOpen}
                  onClick={() => setAcctOpen((o) => !o)}
                  className="flex w-full items-center gap-3 rounded-xl border border-line bg-panel2/40 px-3 py-3 text-left transition hover:border-accent/50 hover:bg-accent/10"
                >
                  <Avatar name={displayName} src={avatarUrl} size={36} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-snow">{displayName}</span>
                    <span className="block text-xs text-muted">View account</span>
                  </span>
                  <ChevronDown
                    className={`h-[18px] w-[18px] shrink-0 text-muted transition-transform duration-300 ${acctOpen ? "rotate-180" : ""}`}
                  />
                </button>

                {/* grid-rows trick animates from collapsed (0fr) to auto height (1fr) */}
                <div
                  className={`grid transition-all duration-300 ${acctOpen ? "mt-1 grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
                >
                  <div className="overflow-hidden">
                    {renderRows(account)}
                    <form action={logout} className="mt-1">
                      <button type="submit" className={`${rowCls} w-full text-muted`}>
                        <LogOut className="h-[18px] w-[18px] shrink-0" />
                        <span>Sign out</span>
                      </button>
                    </form>
                  </div>
                </div>
              </section>
            ) : (
              <div className="flex gap-2 px-1">
                <Link href="/login" onClick={close} className="flex-1 rounded-lg border border-line px-4 py-2.5 text-center text-sm font-semibold text-[#cdcdd4]">
                  Log in
                </Link>
                <Link href="/signup" onClick={close} className="btn-neon flex-1 px-4 py-2.5 text-center text-sm">
                  Sign up
                </Link>
              </div>
            )}
          </nav>
        </div>,
        document.body,
      )}
    </div>
  );
}
