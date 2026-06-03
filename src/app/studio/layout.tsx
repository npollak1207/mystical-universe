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
        <div className="rounded-2xl border border-line bg-panel p-4">
          <p className="kicker text-accent-bright">Studio</p>
          <p className="mt-1 truncate font-medium text-snow">{profile.display_name}</p>
          <p className="text-xs text-muted">{profile.role}</p>
          <nav className="mt-4 flex flex-col gap-1 text-sm">
            <Link href="/studio" className="rounded-lg px-3 py-2 text-[#cdcdd4] hover:bg-accent/5 hover:text-accent-bright">
              My articles
            </Link>
            <Link href="/studio/new" className="rounded-lg px-3 py-2 text-[#cdcdd4] hover:bg-accent/5 hover:text-accent-bright">
              New article
            </Link>
            <Link href="/studio/import" className="rounded-lg px-3 py-2 text-[#cdcdd4] hover:bg-accent/5 hover:text-accent-bright">
              Import from YouTube
            </Link>
            <Link href="/studio/media" className="rounded-lg px-3 py-2 text-[#cdcdd4] hover:bg-accent/5 hover:text-accent-bright">
              Media library
            </Link>
            <Link href="/studio/titles" className="rounded-lg px-3 py-2 text-[#cdcdd4] hover:bg-accent/5 hover:text-accent-bright">
              Movies &amp; shows
            </Link>
            <Link href="/studio/collections" className="rounded-lg px-3 py-2 text-[#cdcdd4] hover:bg-accent/5 hover:text-accent-bright">
              Collections
            </Link>
            <Link href="/studio/analytics" className="rounded-lg px-3 py-2 text-[#cdcdd4] hover:bg-accent/5 hover:text-accent-bright">
              Analytics
            </Link>
            <Link href="/studio/moderation" className="rounded-lg px-3 py-2 text-[#cdcdd4] hover:bg-accent/5 hover:text-accent-bright">
              Moderation
            </Link>
            <Link href="/" className="rounded-lg px-3 py-2 text-[#cdcdd4] hover:bg-accent/5 hover:text-accent-bright">
              ← Back to site
            </Link>
          </nav>
        </div>
      </aside>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
