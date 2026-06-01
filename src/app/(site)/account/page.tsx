import Link from "next/link";
import type { Metadata } from "next";
import { requireProfile } from "@/lib/dal";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getProfileStats } from "@/lib/queries";
import { ArticleCard } from "@/components/article-card";
import { Avatar } from "@/components/avatar";
import { badgesFor } from "@/lib/badges";
import type { ArticleWithRelations, Tag } from "@/lib/database.types";

export const metadata: Metadata = { title: "Your account" };
// Per-user, cookie-aware — exempt from instant-nav validation.
export const unstable_instant = false;

export default async function AccountPage() {
  const profile = await requireProfile();
  const supabase = await createSupabaseServerClient();

  const [{ data }, stats] = await Promise.all([
    supabase
      .from("bookmarks")
      .select(
        `article:articles(
          *,
          category:categories(*),
          author:profiles!articles_author_id_fkey(id, username, display_name, avatar_url),
          article_tags(tag:tags(*))
        )`,
      )
      .eq("user_id", profile.id)
      .order("created_at", { ascending: false }),
    getProfileStats(profile.id, profile.username),
  ]);

  const saved: ArticleWithRelations[] = (data ?? [])
    .map((row) => (row as unknown as { article: Record<string, unknown> | null }).article)
    .filter(Boolean)
    .map((a) => {
      const { article_tags, ...rest } = a as Record<string, unknown> & {
        article_tags?: { tag: Tag }[] | null;
      };
      return {
        ...(rest as Omit<ArticleWithRelations, "tags">),
        tags: (article_tags ?? []).map((t) => t.tag).filter(Boolean),
      };
    });

  const badges = badgesFor(profile, stats);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <header className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <Avatar name={profile.display_name} src={profile.avatar_url} size={56} />
          <div>
            <h1 className="font-display text-2xl font-bold text-ink">{profile.display_name}</h1>
            <p className="text-sm text-ink-400">
              @{profile.username} · {profile.role} · {profile.karma.toLocaleString()} karma
            </p>
            {badges.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {badges.map((b) => (
                  <span key={b.label} className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-white" style={{ background: b.color }}>
                    {b.label}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/settings" className="rounded-full border border-line px-4 py-2 text-sm font-medium text-ink-700 hover:border-grape/50 hover:text-grape">
            Edit profile
          </Link>
          <Link href={`/author/${profile.username}`} className="rounded-full border border-line px-4 py-2 text-sm font-medium text-ink-700 hover:border-grape/50 hover:text-grape">
            Public profile
          </Link>
        </div>
      </header>

      {/* Quick links */}
      <nav className="mt-6 grid gap-3 sm:grid-cols-3">
        <AccountLink href="/feed" title="Your feed" desc="Latest from everything you follow" />
        <AccountLink href="/notifications" title="Notifications" desc="Replies, mentions & reactions" />
        <AccountLink href="/leaderboard" title="Leaderboard" desc="Top members by karma" />
      </nav>

      <h2 className="mb-5 mt-10 font-display text-xl font-bold text-ink">Saved articles</h2>
      {saved.length === 0 ? (
        <p className="text-ink-400">
          You haven’t saved anything yet. Tap “Save” on any article to keep it here.
        </p>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {saved.map((a) => (
            <ArticleCard key={a.id} article={a} />
          ))}
        </div>
      )}
    </div>
  );
}

function AccountLink({ href, title, desc }: { href: string; title: string; desc: string }) {
  return (
    <Link href={href} className="card group p-4">
      <p className="font-display font-semibold text-ink transition group-hover:text-grape">{title}</p>
      <p className="mt-0.5 text-xs text-ink-400">{desc}</p>
    </Link>
  );
}
