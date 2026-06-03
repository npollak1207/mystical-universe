"use server";

import { refresh } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/dal";
import type { NotificationKind } from "@/lib/database.types";

/**
 * Create a notification. Safe to call from any authenticated server action:
 * silently no-ops on self-notification and swallows insert errors so a
 * failed notification never breaks the primary mutation. The caller must be
 * the actor (RLS enforces auth.uid() = actor_id).
 */
export async function notify(opts: {
  recipientId: string;
  actorId: string;
  kind: NotificationKind;
  articleId?: string | null;
  commentId?: string | null;
  postId?: string | null;
}): Promise<void> {
  if (!opts.recipientId || opts.recipientId === opts.actorId) return;
  try {
    const supabase = await createSupabaseServerClient();
    await supabase.from("notifications").insert({
      recipient_id: opts.recipientId,
      actor_id: opts.actorId,
      kind: opts.kind,
      article_id: opts.articleId ?? null,
      comment_id: opts.commentId ?? null,
      post_id: opts.postId ?? null,
    });
  } catch {
    /* notifications are best-effort */
  }
}

export async function markAllNotificationsRead(): Promise<void> {
  const profile = await requireProfile();
  const supabase = await createSupabaseServerClient();
  await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("recipient_id", profile.id)
    .is("read_at", null);
  refresh();
}
