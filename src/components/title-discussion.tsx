"use client";

import { useState, useTransition } from "react";
import { PostCard } from "@/components/post-card";
import { PostComposerLazy } from "@/components/post-composer-lazy";
import { loadReplies } from "@/lib/actions/posts";
import type { PostWithContext, TitleKind } from "@/lib/database.types";

/** A post plus an expandable, inline reply thread + inline reply composer. */
function PostThread({
  post,
  signedIn,
  viewerId,
}: {
  post: PostWithContext;
  signedIn: boolean;
  viewerId: string | null;
}) {
  const [replying, setReplying] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [replies, setReplies] = useState<PostWithContext[] | null>(null);
  const [count, setCount] = useState(post.reply_count);
  const [pending, startTransition] = useTransition();

  function reload(open: boolean) {
    startTransition(async () => {
      const data = await loadReplies(post.id);
      setReplies(data);
      setCount(data.length);
      if (open) setExpanded(true);
    });
  }

  function toggleReplies() {
    if (!expanded && replies === null) reload(true);
    else setExpanded((e) => !e);
  }

  return (
    <div className="border-b border-line last:border-b-0">
      <PostCard
        post={post}
        signedIn={signedIn}
        canDelete={viewerId === post.author_id}
        onReplyClick={() => (signedIn ? setReplying((r) => !r) : (window.location.href = "/login"))}
        replyActive={replying}
      />

      {replying && signedIn && (
        <div className="px-4 pb-3 pl-14">
          <PostComposerLazy
            titles={[]}
            parentId={post.id}
            placeholder="Post your reply…"
            autoFocus
            onPosted={() => {
              setReplying(false);
              reload(true);
            }}
          />
        </div>
      )}

      {count > 0 && (
        <div className="px-4 pb-2 pl-14">
          <button type="button" onClick={toggleReplies} className="text-xs font-medium text-accent-bright hover:underline">
            {pending ? "Loading…" : expanded ? "Hide replies" : `View ${count} repl${count === 1 ? "y" : "ies"}`}
          </button>
        </div>
      )}

      {expanded && replies && replies.length > 0 && (
        <div className="ml-14 border-l border-line">
          {replies.map((r) => (
            <PostCard key={r.id} post={r} signedIn={signedIn} canDelete={viewerId === r.author_id} />
          ))}
        </div>
      )}
    </div>
  );
}

export function TitleDiscussion({
  posts,
  titleKind,
  signedIn,
  viewerId,
}: {
  posts: PostWithContext[];
  titleKind: TitleKind;
  signedIn: boolean;
  viewerId: string | null;
}) {
  const [season, setSeason] = useState<number | "all">("all");

  // Seasons present across the discussion (TV only).
  const seasons =
    titleKind === "tv"
      ? [...new Set(posts.map((p) => p.season).filter((s): s is number => s != null))].sort((a, b) => a - b)
      : [];

  const visible = season === "all" ? posts : posts.filter((p) => p.season === season);

  return (
    <div>
      {seasons.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
          <SeasonChip active={season === "all"} onClick={() => setSeason("all")}>All</SeasonChip>
          {seasons.map((s) => (
            <SeasonChip key={s} active={season === s} onClick={() => setSeason(s)}>
              Season {s}
            </SeasonChip>
          ))}
        </div>
      )}

      {visible.length === 0 ? (
        <p className="text-muted">
          {posts.length === 0
            ? signedIn ? "No posts yet. Start the conversation." : "No posts yet. Sign in to post."
            : "No posts for this season yet."}
        </p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-panel/40">
          {visible.map((p) => (
            <PostThread key={p.id} post={p} signedIn={signedIn} viewerId={viewerId} />
          ))}
        </div>
      )}
    </div>
  );
}

function SeasonChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-3 py-1 text-sm font-medium transition ${
        active ? "bg-accent/15 text-accent-bright" : "border border-line text-muted hover:text-accent-bright"
      }`}
    >
      {children}
    </button>
  );
}
