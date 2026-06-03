"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireProfile, requireRole } from "@/lib/dal";
import { notify } from "@/lib/actions/notifications";

export type CommentState = { error?: string } | undefined;

const CommentSchema = z.object({
  articleId: z.string().uuid(),
  body: z.string().min(1, "Say something first.").max(4000),
  parentId: z.string().uuid().optional().or(z.literal("")),
});

/** Extract unique @usernames mentioned in a comment body. */
function parseMentions(body: string): string[] {
  const out = new Set<string>();
  for (const m of body.matchAll(/@([a-z0-9_]{3,30})/g)) out.add(m[1]);
  return [...out];
}

export async function addComment(_prev: CommentState, formData: FormData): Promise<CommentState> {
  const profile = await requireProfile();

  const parsed = CommentSchema.safeParse({
    articleId: formData.get("articleId"),
    body: formData.get("body"),
    parentId: formData.get("parentId") ?? "",
  });
  if (!parsed.success) {
    return { error: z.flattenError(parsed.error).fieldErrors.body?.[0] ?? "Invalid comment." };
  }

  const supabase = await createSupabaseServerClient();
  const parentId = parsed.data.parentId || null;
  const { data: inserted, error } = await supabase
    .from("comments")
    .insert({
      article_id: parsed.data.articleId,
      author_id: profile.id,
      parent_id: parentId,
      body: parsed.data.body,
    })
    .select("id")
    .single();
  if (error) return { error: error.message };

  // --- Notifications (best-effort) --------------------------------------
  const commentId = inserted?.id ?? null;
  const notified = new Set<string>([profile.id]);

  if (parentId) {
    // Reply → notify the parent comment's author.
    const { data: parent } = await supabase
      .from("comments")
      .select("author_id")
      .eq("id", parentId)
      .maybeSingle();
    if (parent?.author_id && !notified.has(parent.author_id)) {
      notified.add(parent.author_id);
      await notify({
        recipientId: parent.author_id,
        actorId: profile.id,
        kind: "reply",
        articleId: parsed.data.articleId,
        commentId,
      });
    }
  } else {
    // Top-level comment → notify the article's author.
    const { data: article } = await supabase
      .from("articles")
      .select("author_id")
      .eq("id", parsed.data.articleId)
      .maybeSingle();
    if (article?.author_id && !notified.has(article.author_id)) {
      notified.add(article.author_id);
      await notify({
        recipientId: article.author_id,
        actorId: profile.id,
        kind: "reply",
        articleId: parsed.data.articleId,
        commentId,
      });
    }
  }

  // @mentions → notify each mentioned user not already pinged.
  const usernames = parseMentions(parsed.data.body);
  if (usernames.length) {
    const { data: mentioned } = await supabase
      .from("profiles")
      .select("id")
      .in("username", usernames);
    for (const m of mentioned ?? []) {
      if (notified.has(m.id)) continue;
      notified.add(m.id);
      await notify({
        recipientId: m.id,
        actorId: profile.id,
        kind: "mention",
        articleId: parsed.data.articleId,
        commentId,
      });
    }
  }

  // Comments render dynamically (uncached); refresh the router to show the new one.
  refresh();
  return {};
}

const EditSchema = z.object({
  id: z.string().uuid(),
  body: z.string().min(1, "Say something first.").max(4000),
});

export async function editComment(_prev: CommentState, formData: FormData): Promise<CommentState> {
  await requireProfile();
  const parsed = EditSchema.safeParse({ id: formData.get("id"), body: formData.get("body") });
  if (!parsed.success) {
    return { error: z.flattenError(parsed.error).fieldErrors.body?.[0] ?? "Invalid comment." };
  }
  const supabase = await createSupabaseServerClient();
  // RLS ensures only the owner (or admin) can update.
  const { error } = await supabase
    .from("comments")
    .update({ body: parsed.data.body, edited: true })
    .eq("id", parsed.data.id);
  if (error) return { error: error.message };
  refresh();
  return {};
}

export async function deleteComment(formData: FormData) {
  await requireProfile();
  const id = formData.get("id") as string;
  const supabase = await createSupabaseServerClient();
  // RLS ensures only the comment owner or an admin can delete.
  await supabase.from("comments").delete().eq("id", id);
  refresh();
}

/** Reader flags a comment for moderation. */
export async function reportComment(formData: FormData): Promise<CommentState> {
  const profile = await requireProfile();
  const commentId = formData.get("commentId") as string;
  const reason = ((formData.get("reason") as string) || "").trim() || "Reported";
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("comment_reports")
    .insert({ comment_id: commentId, reporter_id: profile.id, reason: reason.slice(0, 500) });
  // Duplicate report (already flagged) is fine.
  if (error && error.code !== "23505") return { error: "Could not submit report." };
  return {};
}

/** Staff toggle to hide/unhide a comment. */
export async function setCommentHidden(formData: FormData) {
  await requireRole("author");
  const id = formData.get("id") as string;
  const hidden = formData.get("hidden") === "true";
  const supabase = await createSupabaseServerClient();
  await supabase.from("comments").update({ hidden }).eq("id", id);
  refresh();
}

/** Staff resolve/dismiss a moderation report. */
export async function resolveReport(formData: FormData) {
  await requireRole("author");
  const id = formData.get("id") as string;
  const statusRaw = formData.get("status") as string;
  const status = statusRaw === "resolved" ? "resolved" : "dismissed";
  const supabase = await createSupabaseServerClient();
  await supabase.from("comment_reports").update({ status }).eq("id", id);
  refresh();
}

/** Toggle the current user's upvote on a comment. */
export async function toggleCommentVote(formData: FormData) {
  const profile = await requireProfile();
  const commentId = formData.get("commentId") as string;
  const supabase = await createSupabaseServerClient();

  const { data: existing } = await supabase
    .from("comment_votes")
    .select("comment_id")
    .eq("comment_id", commentId)
    .eq("user_id", profile.id)
    .maybeSingle();

  if (existing) {
    await supabase
      .from("comment_votes")
      .delete()
      .eq("comment_id", commentId)
      .eq("user_id", profile.id);
  } else {
    await supabase.from("comment_votes").insert({ comment_id: commentId, user_id: profile.id });
    // Notify the comment's author of the upvote.
    const { data: c } = await supabase
      .from("comments")
      .select("author_id, article_id")
      .eq("id", commentId)
      .maybeSingle();
    if (c?.author_id) {
      await notify({
        recipientId: c.author_id,
        actorId: profile.id,
        kind: "comment_vote",
        articleId: c.article_id,
        commentId,
      });
    }
  }
  refresh();
}
