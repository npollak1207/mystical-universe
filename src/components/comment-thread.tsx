"use client";

import { useState } from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { deleteComment, toggleCommentVote } from "@/lib/actions/comments";
import { CommentForm } from "@/components/comment-form";
import type { CommentWithAuthor } from "@/lib/database.types";

export function CommentThread({
  comments,
  articleId,
  viewerId,
  viewerIsAdmin,
  canReply,
}: {
  comments: CommentWithAuthor[];
  articleId: string;
  viewerId: string | null;
  viewerIsAdmin: boolean;
  canReply: boolean;
}) {
  if (comments.length === 0) {
    return <p className="mt-8 text-sm text-ink-400">Be the first to share your thoughts.</p>;
  }
  return (
    <ul className="mt-8 space-y-6">
      {comments.map((c) => (
        <CommentNode
          key={c.id}
          comment={c}
          articleId={articleId}
          viewerId={viewerId}
          viewerIsAdmin={viewerIsAdmin}
          canReply={canReply}
        />
      ))}
    </ul>
  );
}

function CommentNode({
  comment,
  articleId,
  viewerId,
  viewerIsAdmin,
  canReply,
}: {
  comment: CommentWithAuthor;
  articleId: string;
  viewerId: string | null;
  viewerIsAdmin: boolean;
  canReply: boolean;
}) {
  const [replying, setReplying] = useState(false);
  const canDelete = viewerId === comment.author_id || viewerIsAdmin;
  const replies = comment.replies ?? [];

  return (
    <li className="flex gap-3">
      <div className="mt-1 flex h-9 w-9 flex-none items-center justify-center rounded-full bg-grape/10 text-sm text-grape">
        {comment.author.display_name.charAt(0).toUpperCase()}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-sm">
          <Link href={`/author/${comment.author.username}`} className="font-medium text-ink hover:text-grape">
            {comment.author.display_name}
          </Link>
          <span className="text-xs text-ink-400">
            {formatDistanceToNow(new Date(comment.created_at), { addSuffix: true })}
          </span>
          {canDelete && (
            <form action={deleteComment} className="ml-auto">
              <input type="hidden" name="id" value={comment.id} />
              <button className="text-xs text-ink-400 hover:text-magenta">Delete</button>
            </form>
          )}
        </div>
        <p className="mt-1 whitespace-pre-wrap text-sm text-ink-700">{comment.body}</p>

        <div className="mt-1.5 flex items-center gap-4">
          <form action={toggleCommentVote}>
            <input type="hidden" name="commentId" value={comment.id} />
            <button
              type="submit"
              disabled={!viewerId}
              aria-label="Upvote"
              className={`flex items-center gap-1 text-xs font-medium transition ${
                comment.viewer_voted ? "text-grape" : "text-ink-400 hover:text-grape"
              } disabled:cursor-not-allowed disabled:opacity-60`}
            >
              <span aria-hidden>▲</span>
              {comment.vote_count > 0 && <span className="tabular-nums">{comment.vote_count}</span>}
            </button>
          </form>
          {canReply && (
            <button
              type="button"
              onClick={() => setReplying((r) => !r)}
              className="text-xs font-medium text-ink-400 transition hover:text-grape"
            >
              {replying ? "Cancel" : "Reply"}
            </button>
          )}
        </div>

        {replying && (
          <CommentForm
            articleId={articleId}
            parentId={comment.id}
            compact
            placeholder={`Reply to ${comment.author.display_name}…`}
            onPosted={() => setReplying(false)}
          />
        )}

        {replies.length > 0 && (
          <ul className="mt-5 space-y-5 border-l border-line pl-4">
            {replies.map((r) => (
              <CommentNode
                key={r.id}
                comment={r}
                articleId={articleId}
                viewerId={viewerId}
                viewerIsAdmin={viewerIsAdmin}
                canReply={canReply}
              />
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}
