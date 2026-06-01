import Link from "next/link";
import type { Metadata } from "next";
import { requireProfile } from "@/lib/dal";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { logout } from "@/lib/actions/auth";
import { ArticleCard } from "@/components/article-card";
import type { ArticleWithRelations, Tag } from "@/lib/database.types";

export const metadata: Metadata = { title: "Your account" };
// Per-user, cookie-aware — exempt from instant-nav validation.
export const unstable_instant = false;

export default async function AccountPage() {
  const profile = await requireProfile();
  const supabase = await createSupabaseServerClient();

  const { data } = await supabase
    .from("bookmarks")
    .select(
      `article:articles(
        *,
        category:categories(*),
        author:profiles(id, username, display_name, avatar_url),
        article_tags(tag:tags(*))
      )`,
    )
    .eq("user_id", profile.id)
    .order("created_at", { ascending: false });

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

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <header className="flex items-center justify-between border-b border-line pb-6">
        <div className="flex items-center gap-4">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-grape/10 text-xl text-grape">
            {profile.display_name.charAt(0).toUpperCase()}
          </span>
          <div>
            <h1 className="font-display text-2xl font-bold text-ink">{profile.display_name}</h1>
            <p className="text-sm text-ink-400">@{profile.username} · {profile.role}</p>
          </div>
        </div>
        <form action={logout}>
          <button className="rounded-full border border-line px-4 py-2 text-sm text-ink-400 hover:border-magenta hover:text-magenta">
            Sign out
          </button>
        </form>
      </header>

      <h2 className="mb-5 mt-8 font-display text-xl font-bold text-ink">Saved articles</h2>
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

      <p className="mt-10 text-sm text-ink-400">
        <Link href="/" className="text-grape hover:text-grape">← Back home</Link>
      </p>
    </div>
  );
}
