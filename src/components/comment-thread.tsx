"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import {
  deleteComment,
  editComment,
  reportComment,
  setCommentHidden,
  toggleCommentVote,
  type CommentState,
} from "@/lib/actions/comments";
import { CommentForm } from "@/components/comment-form";
import { Avatar } from "@/components/avatar";
import type { CommentWithAuthor } from "@/lib/database.types";

type Sort = "top" | "new";

export function CommentThread({
  comments,
  articleId,
  viewerId,
  viewerIsAdmin,
  viewerIsStaff,
  canReply,
}: {
  comments: CommentWithAuthor[];
  articleId: string;
  viewerId: string | null;
  viewerIsAdmin: boolean;
  viewerIsStaff: boolean;
  canReply: boolean;
}) {
  const [sort, setSort] = useState<Sort>("top");

  const sorted = useMemo(() => {
    const copy = [...comments];
    copy.sort((a, b) =>
      sort === "top"
        ? b.vote_count - a.vote_count || +new Date(b.created_at) - +new Date(a.created_at)
        : +new Date(b.created_at) - +new Date(a.created_at),
    );
    return copy;
  }, [comments, sort]);

  if (comments.length === 0) {
    return <p className="mt-8 text-sm text-muted">Be the first to share your thoughts.</p>;
  }

  return (
    <>
      <div className="mt-6 flex items-center gap-1 text-sm">
        {(["top", "new"] as Sort[]).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSort(s)}
            className={`rounded-full px-3 py-1 font-medium transition ${
              sort === s ? "bg-accent/10 text-accent-bright" : "text-muted hover:text-accent-bright"
            }`}
          >
            {s === "top" ? "Top" : "Newest"}
          </button>
        ))}
      </div>
      <ul className="mt-6 space-y-6">
        {sorted.map((c) => (
          <CommentNode
            key={c.id}
            comment={c}
            articleId={articleId}
            viewerId={viewerId}
            viewerIsAdmin={viewerIsAdmin}
            viewerIsStaff={viewerIsStaff}
            canReply={canReply}
          />
        ))}
      </ul>
    </>
  );
}

/** Render comment text, linking @mentions to profile pages. */
function CommentBody({ body }: { body: string }) {
  const parts = body.split(/(@[a-z0-9_]{3,30})/g);
  return (
    <p className="mt-1 whitespace-pre-wrap text-sm text-[#cdcdd4]">
      {parts.map((part, i) =>
        /^@[a-z0-9_]{3,30}$/.test(part) ? (
          <Link
            key={i}
            href={`/author/${part.slice(1)}`}
            className="font-medium text-accent-bright hover:text-accent-bright"
          >
            {part}
          </Link>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </p>
  );
}

function EditForm({ comment, onDone }: { comment: CommentWithAuthor; onDone: () => void }) {
  const [state, action, pending] = useActionState<CommentState, FormData>(editComment, undefined);
  useEffect(() => {
    if (state && !state.error) onDone();
  }, [state, onDone]);
  return (
    <form action={action} className="mt-2">
      <input type="hidden" name="id" value={comment.id} />
      <textarea
        name="body"
        rows={3}
        required
        maxLength={4000}
        defaultValue={comment.body}
        className="w-full rounded-xl border border-line bg-panel2 p-3 text-sm text-snow focus:border-accent focus:outline-none"
      />
      {state?.error && <p className="mt-1 text-sm text-accent-bright">{state.error}</p>}
      <div className="mt-2 flex justify-end gap-2">
        <button type="button" onClick={onDone} className="text-xs font-medium text-muted hover:text-snow">
          Cancel
        </button>
        <button type="submit" disabled={pending} className="btn-neon px-3 py-1.5 text-xs disabled:opacity-60">
          {pending ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}

function ReportForm({ commentId, onDone }: { commentId: string; onDone: () => void }) {
  const [state, action, pending] = useActionState<CommentState, FormData>(
    async (_p: CommentState, fd: FormData) => reportComment(fd),
    undefined,
  );
  const [sent, setSent] = useState(false);
  useEffect(() => {
    if (state && !state.error) setSent(true);
  }, [state]);
  if (sent) return <p className="mt-2 text-xs text-muted">Thanks — our team will take a look.</p>;
  return (
    <form action={action} className="mt-2">
      <input type="hidden" name="commentId" value={commentId} />
      <input
        name="reason"
        maxLength={500}
        placeholder="What's wrong with this comment?"
        className="w-full rounded-lg border border-line bg-panel2 px-3 py-2 text-xs text-snow focus:border-accent focus:outline-none"
      />
      <div className="mt-1.5 flex justify-end gap-2">
        <button type="button" onClick={onDone} className="text-xs font-medium text-muted hover:text-snow">
          Cancel
        </button>
        <button type="submit" disabled={pending} className="text-xs font-semibold text-accent-bright disabled:opacity-60">
          {pending ? "Sending…" : "Submit report"}
        </button>
      </div>
    </form>
  );
}

function CommentNode({
  comment,
  articleId,
  viewerId,
  viewerIsAdmin,
  viewerIsStaff,
  canReply,
}: {
  comment: CommentWithAuthor;
  articleId: string;
  viewerId: string | null;
  viewerIsAdmin: boolean;
  viewerIsStaff: boolean;
  canReply: boolean;
}) {
  const [replying, setReplying] = useState(false);
  const [editing, setEditing] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [showHidden, setShowHidden] = useState(false);

  const isOwner = viewerId === comment.author_id;
  const canDelete = isOwner || viewerIsAdmin;
  const replies = comment.replies ?? [];

  // A hidden comment shows a placeholder to everyone except staff who peek.
  const concealed = comment.hidden && !showHidden;

  return (
    <li className="flex gap-3">
      <Avatar name={comment.author.display_name} src={comment.author.avatar_url} size={36} className="mt-1" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Link href={`/author/${comment.author.username}`} className="font-medium text-snow hover:text-accent-bright">
            {comment.author.display_name}
          </Link>
          <span className="text-xs text-muted">
            <RelativeTime iso={comment.created_at} />
            {comment.edited && <span className="ml-1">(edited)</span>}
          </span>
          {comment.hidden && (
            <span className="rounded bg-accent/15 px-1.5 py-0.5 text-[10px] uppercase text-accent-bright">Hidden</span>
          )}
        </div>

        {concealed ? (
          <p className="mt-1 text-sm italic text-muted">This comment was hidden by a moderator.</p>
        ) : editing ? (
          <EditForm comment={comment} onDone={() => setEditing(false)} />
        ) : (
          <CommentBody body={comment.body} />
        )}

        {!editing && (
          <div className="mt-1.5 flex flex-wrap items-center gap-4">
            <form action={toggleCommentVote}>
              <input type="hidden" name="commentId" value={comment.id} />
              <button
                type="submit"
                disabled={!viewerId}
                aria-label="Upvote"
                className={`flex items-center gap-1 text-xs font-medium transition ${
                  comment.viewer_voted ? "text-accent-bright" : "text-muted hover:text-accent-bright"
                } disabled:cursor-not-allowed disabled:opacity-60`}
              >
                <span aria-hidden>▲</span>
                {comment.vote_count > 0 && <span className="tabular-nums">{comment.vote_count}</span>}
              </button>
            </form>
            {canReply && (
              <button type="button" onClick={() => setReplying((r) => !r)} className="text-xs font-medium text-muted transition hover:text-accent-bright">
                {replying ? "Cancel" : "Reply"}
              </button>
            )}
            {isOwner && (
              <button type="button" onClick={() => setEditing(true)} className="text-xs font-medium text-muted transition hover:text-accent-bright">
                Edit
              </button>
            )}
            {canDelete && (
              <form action={deleteComment}>
                <input type="hidden" name="id" value={comment.id} />
                <button className="text-xs text-muted hover:text-accent-bright">Delete</button>
              </form>
            )}
            {viewerId && !isOwner && (
              <button type="button" onClick={() => setReporting((r) => !r)} className="text-xs font-medium text-muted transition hover:text-accent-bright">
                Report
              </button>
            )}
            {viewerIsAdmin && (
              <>
                <form action={setCommentHidden}>
                  <input type="hidden" name="id" value={comment.id} />
                  <input type="hidden" name="hidden" value={comment.hidden ? "false" : "true"} />
                  <button className="text-xs font-medium text-gold hover:text-accent-bright">
                    {comment.hidden ? "Unhide" : "Hide"}
                  </button>
                </form>
                {comment.hidden && (
                  <button type="button" onClick={() => setShowHidden((s) => !s)} className="text-xs text-muted hover:text-accent-bright">
                    {showHidden ? "Conceal" : "Peek"}
                  </button>
                )}
              </>
            )}
          </div>
        )}

        {reporting && <ReportForm commentId={comment.id} onDone={() => setReporting(false)} />}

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
                viewerIsStaff={viewerIsStaff}
                canReply={canReply}
              />
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}

/** Relative time rendered client-side (avoids the static-shell Date.now() trap). */
function RelativeTime({ iso }: { iso: string }) {
  const [label, setLabel] = useState("");
  useEffect(() => {
    setLabel(formatDistanceToNow(new Date(iso), { addSuffix: true }));
  }, [iso]);
  return <span suppressHydrationWarning>{label || "recently"}</span>;
}
