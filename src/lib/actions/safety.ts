"use server";

import { refresh } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireProfile, requireRole } from "@/lib/dal";

/** Reader flags a post for moderation. */
export async function reportPost(formData: FormData): Promise<void> {
  const profile = await requireProfile();
  const postId = formData.get("postId") as string;
  const reason = ((formData.get("reason") as string) || "").trim() || "Reported";
  const supabase = await createSupabaseServerClient();
  await supabase
    .from("post_reports")
    .insert({ post_id: postId, reporter_id: profile.id, reason: reason.slice(0, 500) });
  refresh();
}

/** Block a user — hides their content from the blocker's feed. */
export async function blockUser(formData: FormData): Promise<void> {
  const profile = await requireProfile();
  const targetId = formData.get("userId") as string;
  if (targetId === profile.id) return;
  const supabase = await createSupabaseServerClient();
  await supabase.from("user_blocks").upsert(
    { blocker_id: profile.id, blocked_id: targetId },
    { onConflict: "blocker_id,blocked_id" },
  );
  refresh();
}

export async function unblockUser(formData: FormData): Promise<void> {
  const profile = await requireProfile();
  const targetId = formData.get("userId") as string;
  const supabase = await createSupabaseServerClient();
  await supabase.from("user_blocks").delete().eq("blocker_id", profile.id).eq("blocked_id", targetId);
  refresh();
}

/** Mute a user — hides them from the feed without blocking interaction. */
export async function muteUser(formData: FormData): Promise<void> {
  const profile = await requireProfile();
  const targetId = formData.get("userId") as string;
  if (targetId === profile.id) return;
  const supabase = await createSupabaseServerClient();
  await supabase.from("user_mutes").upsert(
    { muter_id: profile.id, muted_id: targetId },
    { onConflict: "muter_id,muted_id" },
  );
  refresh();
}

/** Staff resolve/dismiss a post report. */
export async function resolvePostReport(formData: FormData): Promise<void> {
  await requireRole("author");
  const id = formData.get("id") as string;
  const status = (formData.get("status") as string) === "resolved" ? "resolved" : "dismissed";
  const supabase = await createSupabaseServerClient();
  await supabase.from("post_reports").update({ status }).eq("id", id);
  refresh();
}

/** Reader flags an article for moderation. */
export async function reportArticle(formData: FormData): Promise<void> {
  const profile = await requireProfile();
  const articleId = formData.get("articleId") as string;
  const reason = ((formData.get("reason") as string) || "").trim() || "Reported";
  const supabase = await createSupabaseServerClient();
  await supabase
    .from("article_reports")
    .insert({ article_id: articleId, reporter_id: profile.id, reason: reason.slice(0, 500) });
  refresh();
}

/** Staff resolve/dismiss an article report. */
export async function resolveArticleReport(formData: FormData): Promise<void> {
  await requireRole("author");
  const id = formData.get("id") as string;
  const status = (formData.get("status") as string) === "resolved" ? "resolved" : "dismissed";
  const supabase = await createSupabaseServerClient();
  await supabase.from("article_reports").update({ status }).eq("id", id);
  refresh();
}
