"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/dal";

export type CommentState = { error?: string } | undefined;

const CommentSchema = z.object({
  articleId: z.string().uuid(),
  body: z.string().min(1, "Say something first.").max(4000),
  parentId: z.string().uuid().optional().or(z.literal("")),
});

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
  const { error } = await supabase.from("comments").insert({
    article_id: parsed.data.articleId,
    author_id: profile.id,
    parent_id: parsed.data.parentId || null,
    body: parsed.data.body,
  });
  if (error) return { error: error.message };

  // Comments render dynamically (uncached); refresh the router to show the new one.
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
  }
  refresh();
}
