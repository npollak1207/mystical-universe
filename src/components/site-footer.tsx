import Link from "next/link";
import Image from "next/image";
import { CurrentYear } from "@/components/current-year";
import { NewsletterSignup } from "@/components/newsletter-signup";

export function SiteFooter() {
  return (
    <footer className="mt-24 bg-haze">
      <div className="film-divider" aria-hidden />
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-12 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <Image
              src="/logo.jpg"
              alt=""
              width={36}
              height={36}
              className="h-9 w-9 rounded-lg object-cover ring-1 ring-line"
            />
            <p className="font-display text-lg font-bold text-ink">
              The Mystical <span className="brand-text">Universe</span>
            </p>
          </div>
          <p className="mt-3 max-w-sm text-sm text-ink-400">
            Reviews, theories, and deep dives on movies, TV, and the unexplained —
            the companion site to the YouTube channel.
          </p>
        </div>
        <div className="flex flex-col gap-5 sm:items-end">
          <NewsletterSignup />
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium text-ink-700 sm:justify-end">
            <Link href="/" className="transition hover:text-grape">Home</Link>
            <Link href="/titles" className="transition hover:text-grape">Movies &amp; TV</Link>
            <Link href="/collections" className="transition hover:text-grape">Collections</Link>
            <Link href="/tags" className="transition hover:text-grape">Topics</Link>
            <Link href="/leaderboard" className="transition hover:text-grape">Leaderboard</Link>
            <Link href="/search" className="transition hover:text-grape">Search</Link>
            <a
              href="https://www.youtube.com/@themysticaluniverse9493"
              target="_blank"
              rel="noopener noreferrer"
              className="transition hover:text-grape"
            >
              YouTube
            </a>
          </div>
        </div>
      </div>
      <div className="border-t border-line py-4 text-center text-xs text-ink-400">
        © <CurrentYear /> The Mystical Universe. All rights reserved.
      </div>
    </footer>
  );
}
