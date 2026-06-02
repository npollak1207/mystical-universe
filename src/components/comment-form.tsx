"use client";

import { useActionState, useRef, useEffect } from "react";
import { addComment, type CommentState } from "@/lib/actions/comments";

export function CommentForm({
  articleId,
  parentId,
  compact = false,
  placeholder = "Share your perspective…",
  onPosted,
}: {
  articleId: string;
  parentId?: string;
  compact?: boolean;
  placeholder?: string;
  onPosted?: () => void;
}) {
  const [state, action, pending] = useActionState<CommentState, FormData>(addComment, undefined);
  const formRef = useRef<HTMLFormElement>(null);

  // Clear (and optionally close) the form after a successful post.
  useEffect(() => {
    if (state && !state.error) {
      formRef.current?.reset();
      onPosted?.();
    }
  }, [state, onPosted]);

  return (
    <form ref={formRef} action={action} className={compact ? "mt-3" : "mt-4"}>
      <input type="hidden" name="articleId" value={articleId} />
      {parentId && <input type="hidden" name="parentId" value={parentId} />}
      <textarea
        name="body"
        rows={compact ? 2 : 3}
        required
        maxLength={4000}
        placeholder={placeholder}
        className="w-full rounded-xl border border-line bg-panel2 p-3 text-sm text-snow placeholder:text-muted/60 focus:border-accent focus:outline-none"
      />
      {state?.error && <p className="mt-1 text-sm text-accent-bright">{state.error}</p>}
      <div className="mt-2 flex justify-end">
        <button
          type="submit"
          disabled={pending}
          className="btn-neon px-4 py-2 text-sm font-semibold disabled:opacity-60"
        >
          {pending ? "Posting…" : parentId ? "Reply" : "Post comment"}
        </button>
      </div>
    </form>
  );
}
