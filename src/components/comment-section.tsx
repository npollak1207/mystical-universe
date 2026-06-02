import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/dal";
import { CommentForm } from "@/components/comment-form";
import { CommentThread } from "@/components/comment-thread";
import type { CommentWithAuthor } from "@/lib/database.types";

/**
 * Dynamic (uncached) comments. Rendered inside a <Suspense> boundary on the
 * article page so the cached article shell shows instantly while this streams.
 * Loads votes, then builds a parent/child tree for threaded display.
 */
export async function CommentSection({ articleId }: { articleId: string }) {
  const supabase = await createSupabaseServerClient();
  const [profile, { data }] = await Promise.all([
    getCurrentProfile(),
    supabase
      .from("comments")
      .select("*, author:profiles!comments_author_id_fkey(id, username, display_name, avatar_url)")
      .eq("article_id", articleId)
      .order("created_at", { ascending: true }),
  ]);

  const rows = (data ?? []) as CommentWithAuthor[];

  // Vote tallies for these comments.
  const ids = rows.map((c) => c.id);
  let voteRows: { comment_id: string; user_id: string }[] = [];
  if (ids.length) {
    const { data: votes } = await supabase
      .from("comment_votes")
      .select("comment_id, user_id")
      .in("comment_id", ids);
    voteRows = (votes ?? []) as { comment_id: string; user_id: string }[];
  }
  const counts = new Map<string, number>();
  const mine = new Set<string>();
  for (const v of voteRows) {
    counts.set(v.comment_id, (counts.get(v.comment_id) ?? 0) + 1);
    if (profile && v.user_id === profile.id) mine.add(v.comment_id);
  }

  // Build the tree.
  const byId = new Map<string, CommentWithAuthor>();
  for (const c of rows) {
    c.vote_count = counts.get(c.id) ?? 0;
    c.viewer_voted = mine.has(c.id);
    c.replies = [];
    byId.set(c.id, c);
  }
  const roots: CommentWithAuthor[] = [];
  for (const c of rows) {
    const parent = c.parent_id ? byId.get(c.parent_id) : null;
    if (parent) parent.replies!.push(c);
    else roots.push(c);
  }

  return (
    <section className="mt-12 border-t border-line pt-8">
      <h2 className="font-display text-xl font-bold text-snow">
        Discussion <span className="text-muted">({rows.length})</span>
      </h2>

      {profile ? (
        <CommentForm articleId={articleId} />
      ) : (
        <p className="mt-4 rounded-xl border border-line bg-panel p-4 text-sm text-muted">
          <Link href="/login" className="text-accent-bright underline">
            Log in
          </Link>{" "}
          to join the discussion.
        </p>
      )}

      <CommentThread
        comments={roots}
        articleId={articleId}
        viewerId={profile?.id ?? null}
        viewerIsAdmin={profile?.role === "admin"}
        viewerIsStaff={profile?.role === "admin" || profile?.role === "author"}
        canReply={Boolean(profile)}
      />
    </section>
  );
}
