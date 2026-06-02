import { Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { getCurrentProfile, isStaff } from "@/lib/dal";
import { logout } from "@/lib/actions/auth";
import { Avatar } from "@/components/avatar";
import { MobileNavData } from "@/components/mobile-nav-data";

const NAV = [
  { href: "/watch", label: "Watch" },
  { href: "/search", label: "Reviews" },
  { href: "/titles", label: "Titles" },
  { href: "/collections", label: "Collections" },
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
          <Link
            href="/search"
            aria-label="Search"
            className="hidden h-9 items-center gap-2 rounded-lg border border-line bg-panel px-3 text-sm text-muted transition hover:border-accent hover:text-snow sm:inline-flex"
          >
            <SearchIcon /> <span className="hidden lg:inline">Search</span>
          </Link>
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
          Sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3">
      {isStaff(profile.role) && (
        <Link
          href="/studio"
          className="hidden rounded-lg border border-accent/40 px-3 py-1.5 text-sm font-semibold text-accent-bright transition hover:bg-accent/10 sm:block"
        >
          Studio
        </Link>
      )}
      <Link
        href="/account"
        className="flex items-center gap-2 text-sm font-medium text-snow transition hover:text-accent-bright"
      >
        <Avatar name={profile.display_name} src={profile.avatar_url} size={30} />
        <span className="hidden sm:inline">{profile.display_name}</span>
      </Link>
      <form action={logout}>
        <button
          type="submit"
          className="hidden text-sm text-muted transition hover:text-accent-bright sm:block"
        >
          Sign out
        </button>
      </form>
    </div>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]">
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}
