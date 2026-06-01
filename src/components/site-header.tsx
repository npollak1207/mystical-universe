import { Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { getCategories } from "@/lib/queries";
import { getCurrentProfile, isStaff } from "@/lib/dal";
import { getUnreadNotificationCount } from "@/lib/social";
import { logout } from "@/lib/actions/auth";
import { ThemeToggle } from "@/components/theme-toggle";
import { Avatar } from "@/components/avatar";
import { MobileNavData } from "@/components/mobile-nav-data";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-line bg-paper/80 backdrop-blur-xl">
      <div className="brand-bar" />
      <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
        <Link href="/" className="group flex items-center gap-2.5">
          <Image
            src="/logo.jpg"
            alt="The Mystical Universe"
            width={40}
            height={40}
            priority
            className="h-10 w-10 rounded-xl object-cover ring-1 ring-line transition group-hover:ring-grape/50"
          />
          <span className="font-display text-lg font-bold leading-none tracking-tight text-ink">
            The Mystical
            <br />
            <span className="brand-text">Universe</span>
          </span>
        </Link>

        <Suspense fallback={<nav className="hidden md:block" />}>
          <CategoryNav />
        </Suspense>

        <div className="ml-auto flex items-center gap-3">
          <ThemeToggle />
          <Link
            href="/search"
            className="hidden rounded-full border border-line px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:border-grape/50 hover:text-grape sm:inline-flex"
          >
            Search
          </Link>
          <Suspense fallback={<div className="h-8 w-20" />}>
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

async function CategoryNav() {
  const categories = await getCategories();
  return (
    <nav className="hidden items-center gap-5 md:flex">
      {categories.slice(0, 4).map((c) => (
        <Link
          key={c.id}
          href={`/category/${c.slug}`}
          className="text-sm font-medium text-ink-700 transition hover:text-grape"
        >
          {c.name}
        </Link>
      ))}
      <Link href="/titles" className="text-sm font-medium text-ink-700 transition hover:text-grape">
        Movies &amp; TV
      </Link>
      <Link href="/collections" className="text-sm font-medium text-ink-700 transition hover:text-grape">
        Collections
      </Link>
    </nav>
  );
}

async function AuthMenu() {
  const profile = await getCurrentProfile();

  if (!profile) {
    return (
      <div className="flex items-center gap-2">
        <Link
          href="/login"
          className="text-sm font-medium text-ink-700 transition hover:text-grape"
        >
          Log in
        </Link>
        <Link href="/signup" className="btn-neon px-4 py-1.5 text-sm">
          Join
        </Link>
      </div>
    );
  }

  const unread = await getUnreadNotificationCount(profile.id);

  return (
    <div className="flex items-center gap-3">
      <Link
        href="/feed"
        className="hidden text-sm font-medium text-ink-700 transition hover:text-grape sm:block"
      >
        Feed
      </Link>
      {isStaff(profile.role) && (
        <Link
          href="/studio"
          className="rounded-full border border-grape/30 px-3 py-1.5 text-sm font-medium text-grape transition hover:bg-grape/5"
        >
          Studio
        </Link>
      )}
      <Link
        href="/notifications"
        aria-label={`Notifications${unread > 0 ? ` (${unread} unread)` : ""}`}
        className="relative flex h-8 w-8 items-center justify-center rounded-full border border-line text-ink-700 transition hover:border-grape/50 hover:text-grape"
      >
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-[18px] w-[18px]"
        >
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex min-w-4 items-center justify-center rounded-full bg-magenta px-1 text-[10px] font-bold leading-4 text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </Link>
      <Link
        href="/account"
        className="flex items-center gap-2 text-sm font-medium text-ink transition hover:text-grape"
      >
        <Avatar name={profile.display_name} src={profile.avatar_url} size={28} />
        <span className="hidden sm:inline">{profile.display_name}</span>
      </Link>
      <form action={logout}>
        <button
          type="submit"
          className="hidden text-sm text-ink-400 transition hover:text-magenta sm:block"
        >
          Sign out
        </button>
      </form>
    </div>
  );
}
