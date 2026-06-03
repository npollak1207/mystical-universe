"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toggleBookmark } from "@/lib/actions/bookmarks";
import { cn } from "@/lib/utils";
import { Bookmark } from "@/components/icons";

export function BookmarkButton({
  articleId,
  initialBookmarked,
  signedIn,
}: {
  articleId: string;
  initialBookmarked: boolean;
  signedIn: boolean;
}) {
  const [bookmarked, setBookmarked] = useState(initialBookmarked);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function onClick() {
    if (!signedIn) {
      router.push("/login?next=" + encodeURIComponent(window.location.pathname));
      return;
    }
    // Optimistic flip, reconciled with the server result.
    setBookmarked((b) => !b);
    startTransition(async () => {
      const { bookmarked: next } = await toggleBookmark(articleId);
      setBookmarked(next);
    });
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={pending}
      aria-pressed={bookmarked}
      className={cn(
        "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition",
        bookmarked
          ? "border-gold/50 bg-gold/10 text-gold"
          : "border-line text-muted hover:border-accent/50 hover:text-accent-bright",
      )}
    >
      <Bookmark className="h-4 w-4" fill={bookmarked} />
      {bookmarked ? "Saved" : "Save"}
    </button>
  );
}
