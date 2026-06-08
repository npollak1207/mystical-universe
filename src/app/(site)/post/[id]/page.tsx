import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCurrentProfile } from "@/lib/dal";
import { getPostById, getReplies } from "@/lib/social";
import { getTitles } from "@/lib/queries";
import { PostCard } from "@/components/post-card";
import { PostComposerLazy } from "@/components/post-composer-lazy";

export const unstable_instant = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const post = await getPostById(id, null);
  if (!post) return { title: "Post not found" };
  const text = post.body || (post.title ? `on ${post.title.name}` : "a post");
  return { title: `${post.author.display_name}: ${text.slice(0, 60)}` };
}

export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const profile = await getCurrentProfile();
  const post = await getPostById(id, profile?.id ?? null);
  if (!post) notFound();

  const [replies, titles] = await Promise.all([
    getReplies(id, profile?.id ?? null, 100),
    profile ? getTitles() : Promise.resolve([]),
  ]);

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <Link href="/" className="text-sm text-muted hover:text-accent-bright">← Home</Link>

      <div className="mt-3 overflow-hidden rounded-2xl border border-line bg-panel/40">
        <PostCard post={post} signedIn={Boolean(profile)} canDelete={post.author_id === profile?.id} />
      </div>

      {profile && (
        <div className="mt-3">
          <PostComposerLazy
            titles={titles.map((t) => ({ id: t.id, name: t.name }))}
            parentId={post.id}
            placeholder={`Reply to ${post.author.display_name}…`}
          />
        </div>
      )}

      <h2 className="mt-6 px-1 font-display text-sm font-bold uppercase tracking-wide text-muted">
        {post.reply_count > 0 ? `${post.reply_count} replies` : "No replies yet"}
      </h2>
      {replies.length > 0 && (
        <div className="mt-2 overflow-hidden rounded-2xl border border-line bg-panel/40">
          {replies.map((r) => (
            <PostCard key={r.id} post={r} signedIn={Boolean(profile)} canDelete={r.author_id === profile?.id} />
          ))}
        </div>
      )}
    </div>
  );
}
