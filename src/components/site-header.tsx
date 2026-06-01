import { Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { getCategories } from "@/lib/queries";
import { getCurrentProfile, isStaff } from "@/lib/dal";
import { logout } from "@/lib/actions/auth";
import { ThemeToggle } from "@/components/theme-toggle";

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
            className="rounded-full border border-line px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:border-grape/50 hover:text-grape"
          >
            Search
          </Link>
          <Suspense fallback={<div className="h-8 w-20" />}>
            <AuthMenu />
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
      {categories.slice(0, 5).map((c) => (
        <Link
          key={c.id}
          href={`/category/${c.slug}`}
          className="text-sm font-medium text-ink-700 transition hover:text-grape"
        >
          {c.name}
        </Link>
      ))}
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

  return (
    <div className="flex items-center gap-3">
      {isStaff(profile.role) && (
        <Link
          href="/studio"
          className="rounded-full border border-grape/30 px-3 py-1.5 text-sm font-medium text-grape transition hover:bg-grape/5"
        >
          Studio
        </Link>
      )}
      <Link
        href="/account"
        className="text-sm font-medium text-ink transition hover:text-grape"
      >
        {profile.display_name}
      </Link>
      <form action={logout}>
        <button
          type="submit"
          className="text-sm text-ink-400 transition hover:text-magenta"
        >
          Sign out
        </button>
      </form>
    </div>
  );
}
