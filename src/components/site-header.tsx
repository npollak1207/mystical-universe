import { Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { getCurrentProfile, isStaff } from "@/lib/dal";
import { getUnreadNotificationCount } from "@/lib/social";
import { NotificationBell } from "@/components/notification-bell";
import { UserMenu } from "@/components/user-menu";
import { MobileNavData } from "@/components/mobile-nav-data";
import { SearchBar } from "@/components/search-bar";
import { Mail, Pen, Users } from "@/components/icons";

// Social-first primary nav: discover, browse, watch, join.
const NAV = [
  { href: "/explore", label: "Explore" },
  { href: "/titles", label: "Titles" },
  { href: "/watch", label: "Watch" },
  { href: "/parties", label: "Parties" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-line bg-night/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center gap-7 px-4 py-3.5 sm:px-6">
        <Link href="/" className="group flex items-center gap-2.5">
          <Image
            src="/logo.jpg"
            alt="The Mystical Universe"
            width={36}
            height={36}
            priority
            className="h-9 w-9 rounded-lg object-cover ring-1 ring-line transition group-hover:ring-accent/60"
          />
          <span className="font-display text-[1.05rem] font-extrabold leading-none tracking-tight text-snow">
            The Mystical <span className="text-accent">Universe</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-6 md:flex">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="border-b-2 border-transparent pb-0.5 font-display text-[0.8rem] font-bold uppercase tracking-[0.04em] text-muted transition hover:border-accent hover:text-snow"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-3">
          <SearchBar className="hidden w-52 md:block lg:w-64" enableShortcut />
          <Suspense fallback={<div className="h-9 w-20" />}>
            <AuthMenu />
          </Suspense>
          <Suspense fallback={<div className="h-8 w-8 md:hidden" />}>
            <MobileNavData />
          </Suspense>
        </div>
      </div>
    </header>
  );
}

async function AuthMenu() {
  const profile = await getCurrentProfile();

  if (!profile) {
    return (
      <div className="flex items-center gap-3">
        <Link
          href="/login"
          className="hidden text-sm font-semibold text-muted transition hover:text-snow sm:block"
        >
          Log in
        </Link>
        <Link href="/signup" className="btn-neon px-4 py-2 text-sm">
          Sign up
        </Link>
      </div>
    );
  }

  const unread = await getUnreadNotificationCount(profile.id);

  return (
    <div className="flex items-center gap-3">
      <Link
        href="/write/new"
        className="inline-flex items-center gap-1.5 rounded-lg border border-accent/40 px-3 py-1.5 text-sm font-semibold text-accent-bright transition hover:bg-accent/10"
      >
        <Pen className="h-4 w-4" />
        <span className="hidden sm:inline">Write</span>
      </Link>
      <Link
        href="/servers"
        aria-label="Servers"
        className="hidden h-9 w-9 items-center justify-center rounded-lg border border-line text-muted transition hover:border-accent hover:text-snow sm:inline-flex"
      >
        <Users />
      </Link>
      <Link
        href="/messages"
        aria-label="Messages"
        className="hidden h-9 w-9 items-center justify-center rounded-lg border border-line text-muted transition hover:border-accent hover:text-snow sm:inline-flex"
      >
        <Mail />
      </Link>
      <NotificationBell initialUnread={unread} userId={profile.id} />
      <UserMenu
        username={profile.username}
        displayName={profile.display_name}
        avatarUrl={profile.avatar_url}
        isStaff={isStaff(profile.role)}
      />
    </div>
  );
}
