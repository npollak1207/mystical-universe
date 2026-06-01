import Link from "next/link";
import { requireRole } from "@/lib/dal";

// Studio is dynamic and gated — opt out of instant-nav validation.
export const unstable_instant = false;

export default async function StudioLayout({ children }: { children: React.ReactNode }) {
  // Authoritative gate (proxy does an optimistic cookie check first).
  const profile = await requireRole("author");

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-8 lg:flex-row">
      <aside className="lg:w-56 lg:flex-none">
        <div className="rounded-2xl border border-line bg-haze p-4">
          <p className="kicker text-grape">Studio</p>
          <p className="mt-1 truncate font-medium text-ink">{profile.display_name}</p>
          <p className="text-xs text-ink-400">{profile.role}</p>
          <nav className="mt-4 flex flex-col gap-1 text-sm">
            <Link href="/studio" className="rounded-lg px-3 py-2 text-ink-700 hover:bg-grape/5 hover:text-grape">
              My articles
            </Link>
            <Link href="/studio/new" className="rounded-lg px-3 py-2 text-ink-700 hover:bg-grape/5 hover:text-grape">
              New article
            </Link>
            <Link href="/studio/import" className="rounded-lg px-3 py-2 text-ink-700 hover:bg-grape/5 hover:text-grape">
              Import from YouTube
            </Link>
            <Link href="/studio/titles" className="rounded-lg px-3 py-2 text-ink-700 hover:bg-grape/5 hover:text-grape">
              Movies &amp; shows
            </Link>
            <Link href="/studio/collections" className="rounded-lg px-3 py-2 text-ink-700 hover:bg-grape/5 hover:text-grape">
              Collections
            </Link>
            <Link href="/" className="rounded-lg px-3 py-2 text-ink-700 hover:bg-grape/5 hover:text-grape">
              ← Back to site
            </Link>
          </nav>
        </div>
      </aside>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
