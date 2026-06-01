"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

/**
 * Live discussion: subscribes to inserts/deletes on this article's comments
 * (via Supabase Realtime) and refreshes the router so new comments appear
 * without a manual reload. Renders nothing. No-ops gracefully if Realtime
 * isn't enabled for the table.
 */
export function CommentRealtime({ articleId }: { articleId: string }) {
  const router = useRouter();

  useEffect(() => {
    let active = true;
    const supabase = createSupabaseBrowserClient();
    const channel = supabase
      .channel(`comments:${articleId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "comments", filter: `article_id=eq.${articleId}` },
        () => {
          if (active) router.refresh();
        },
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [articleId, router]);

  return null;
}
