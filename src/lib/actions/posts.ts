"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireProfile, getCurrentProfile } from "@/lib/dal";
import { notify } from "@/lib/actions/notifications";
import { getHomeFeed, getReplies, type FeedItem } from "@/lib/social";
import type { PostWithContext } from "@/lib/database.types";

/** Paginated feed page for infinite scroll (cursor = oldest `at` so far). */
export async function loadMoreFeed(
  tab: "following" | "foryou",
  before: string,
): Promise<FeedItem[]> {
  const profile = await getCurrentProfile();
  return getHomeFeed(profile?.id ?? null, tab, 20, before);
}

/** Direct replies to a post — used to expand inline threads. */
export async function loadReplies(postId: string): Promise<PostWithContext[]> {
  const profile = await getCurrentProfile();
  return getReplies(postId, profile?.id ?? null, 50);
}

export type PostFormState = { error?: string; ok?: boolean } | undefined;

const PostSchema = z.object({
  body: z.string().max(5000).optional(),
  titleId: z.string().uuid().optional().or(z.literal("")),
  articleId: z.string().uuid().optional().or(z.literal("")),
  imageUrl: z.string().url().optional().or(z.literal("")),
  videoUrl: z.string().url().optional().or(z.literal("")),
  parentId: z.string().uuid().optional().or(z.literal("")),
  repostOf: z.string().uuid().optional().or(z.literal("")),
  season: z.coerce.number().int().min(0).max(99).optional(),
  episode: z.coerce.number().int().min(0).max(999).optional(),
  replyScope: z.enum(["everyone", "following", "mentioned"]).optional(),
  publishAt: z.string().datetime().optional().or(z.literal("")),
});

function parseMentions(body: string): string[] {
  const out = new Set<string>();
  for (const m of body.matchAll(/@([a-z0-9_]{3,30})/g)) out.add(m[1]);
  return [...out];
}

/**
 * Enforce the parent post's "who can reply" setting. Returns an error message
 * if the reply is not allowed, or null if it is. The original author can always
 * reply to their own post (covers self-threads).
 */
async function checkReplyAllowed(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  parentId: string,
  replier: { id: string; username: string },
): Promise<string | null> {
  const { data: parent } = await supabase
    .from("posts")
    .select("author_id, reply_scope, body")
    .eq("id", parentId)
    .maybeSingle();
  if (!parent) return null; // parent gone — let the FK/insert decide
  const scope = (parent.reply_scope as string) ?? "everyone";
  if (scope === "everyone" || parent.author_id === replier.id) return null;

  if (scope === "mentioned") {
    const mentioned = parseMentions((parent.body as string) ?? "");
    if (mentioned.includes(replier.username)) return null;
    return "Only people mentioned in this post can reply.";
  }
  if (scope === "following") {
    const { data: follow } = await supabase
      .from("follows")
      .select("target_id")
      .eq("follower_id", parent.author_id)
      .eq("target_type", "user")
      .eq("target_id", replier.id)
      .maybeSingle();
    if (follow) return null;
    return "Only people the author follows can reply.";
  }
  return null;
}

/** Create a post, reply (parentId), or repost/quote (repostOf). */
export async function createPost(
  _prev: PostFormState,
  formData: FormData,
): Promise<PostFormState> {
  const profile = await requireProfile();
  const parsed = PostSchema.safeParse({
    body: formData.get("body") ?? "",
    titleId: formData.get("titleId") ?? "",
    articleId: formData.get("articleId") ?? "",
    imageUrl: formData.get("imageUrl") ?? "",
    videoUrl: formData.get("videoUrl") ?? "",
    parentId: formData.get("parentId") ?? "",
    repostOf: formData.get("repostOf") ?? "",
    season: formData.get("season") || undefined,
    episode: formData.get("episode") || undefined,
    replyScope: (formData.get("replyScope") as string) || undefined,
    publishAt: formData.get("publishAt") ?? "",
  });
  if (!parsed.success) return { error: "Could not post." };
  const p = parsed.data;
  const body = (p.body ?? "").trim();

  // Up to 4 images (falls back to the single legacy imageUrl).
  const images = (formData.getAll("imageUrls") as string[])
    .map((u) => u.trim())
    .filter((u) => /^https?:\/\//.test(u))
    .slice(0, 4);
  if (images.length === 0 && p.imageUrl) images.push(p.imageUrl);
  // Per-image alt text, aligned to the image order (blank → null).
  const alts = (formData.getAll("imageAlt") as string[]).map((a) => (a ?? "").trim().slice(0, 1000));
  const imageAlts = images.map((_, i) => alts[i] || null);

  const videoUrl = p.videoUrl || null;

  // Optional unfurled link preview (validated client-side at compose time).
  const linkUrl = (formData.get("linkUrl") as string)?.trim() || null;

  if (!body && !p.titleId && !p.articleId && images.length === 0 && !videoUrl && !p.repostOf && !linkUrl) {
    return { error: "Say something, attach a title or article, or add media." };
  }

  const supabase = await createSupabaseServerClient();

  // Enforce the original post's reply controls (X-style "who can reply").
  if (p.parentId) {
    const denial = await checkReplyAllowed(supabase, p.parentId, profile);
    if (denial) return { error: denial };
  }

  // Scheduling: a future publish_at hides the post (via RLS) until its time
  // arrives. We stamp created_at to the publish time so it slots into the
  // feed at the right moment rather than when it was composed.
  let publishAt: string | null = null;
  if (p.publishAt && !p.parentId) {
    const when = new Date(p.publishAt);
    if (when.getTime() > Date.now() + 30_000) publishAt = when.toISOString();
  }

  const { data, error } = await supabase
    .from("posts")
    .insert({
      author_id: profile.id,
      body,
      title_id: p.titleId || null,
      article_id: p.articleId || null,
      image_url: images[0] ?? null,
      image_urls: images.length ? images : null,
      image_alts: imageAlts.some(Boolean) ? imageAlts : null,
      video_url: videoUrl,
      link_url: linkUrl,
      link_title: linkUrl ? (formData.get("linkTitle") as string)?.slice(0, 300) || null : null,
      link_description: linkUrl ? (formData.get("linkDescription") as string)?.slice(0, 500) || null : null,
      link_image: linkUrl ? (formData.get("linkImage") as string) || null : null,
      parent_id: p.parentId || null,
      repost_of: p.repostOf || null,
      season: p.season ?? null,
      episode: p.episode ?? null,
      reply_scope: !p.parentId ? p.replyScope ?? "everyone" : "everyone",
      publish_at: publishAt,
      ...(publishAt ? { created_at: publishAt } : {}),
    })
    .select("id")
    .single();
  if (error) return { error: error.message };
  const postId = data.id as string;

  // Thread: additional segments are chained as self-replies after the root.
  const segments = (formData.getAll("threadSegment") as string[])
    .map((s) => (s ?? "").trim())
    .filter(Boolean)
    .slice(0, 24);
  let prevId = postId;
  for (const seg of segments) {
    const { data: child } = await supabase
      .from("posts")
      .insert({
        author_id: profile.id,
        body: seg.slice(0, 5000),
        parent_id: prevId,
        publish_at: publishAt,
        ...(publishAt ? { created_at: publishAt } : {}),
      })
      .select("id")
      .single();
    if (child) prevId = child.id as string;
  }

  // Poll options (if any) — a post becomes a poll when it has options.
  const pollOptions = (formData.getAll("pollOption") as string[])
    .map((o) => o.trim())
    .filter(Boolean)
    .slice(0, 4);
  if (pollOptions.length >= 2) {
    await supabase
      .from("poll_options")
      .insert(pollOptions.map((label, i) => ({ post_id: postId, label: label.slice(0, 80), position: i })));
  }

  // Notify the parent author (reply) / original author (repost).
  if (p.parentId) {
    const { data: parent } = await supabase.from("posts").select("author_id").eq("id", p.parentId).single();
    if (parent) await notify({ recipientId: parent.author_id, actorId: profile.id, kind: "reply", postId: p.parentId });
  }
  if (p.repostOf) {
    const { data: orig } = await supabase.from("posts").select("author_id").eq("id", p.repostOf).single();
    if (orig) await notify({ recipientId: orig.author_id, actorId: profile.id, kind: "reaction", postId: p.repostOf });
  }

  // Notify @mentions.
  const mentioned = parseMentions(body);
  if (mentioned.length) {
    const { data: users } = await supabase.from("profiles").select("id, username").in("username", mentioned);
    for (const u of (users ?? []) as { id: string; username: string }[]) {
      await notify({ recipientId: u.id, actorId: profile.id, kind: "mention", postId });
    }
  }

  refresh();
  return { ok: true };
}

/** Toggle the current user's like on a post. */
export async function toggleLike(postId: string): Promise<{ liked: boolean }> {
  const profile = await requireProfile();
  const supabase = await createSupabaseServerClient();

  const { data: existing } = await supabase
    .from("post_likes")
    .select("post_id")
    .eq("post_id", postId)
    .eq("user_id", profile.id)
    .maybeSingle();

  let liked: boolean;
  if (existing) {
    await supabase.from("post_likes").delete().eq("post_id", postId).eq("user_id", profile.id);
    liked = false;
  } else {
    await supabase.from("post_likes").insert({ post_id: postId, user_id: profile.id });
    liked = true;
    const { data: post } = await supabase.from("posts").select("author_id").eq("id", postId).single();
    if (post) await notify({ recipientId: post.author_id, actorId: profile.id, kind: "reaction", postId });
  }
  refresh();
  return { liked };
}

/** Repost (no added text). Toggles: a second call removes the user's repost. */
export async function toggleRepost(postId: string): Promise<{ reposted: boolean }> {
  const profile = await requireProfile();
  const supabase = await createSupabaseServerClient();

  const { data: existing } = await supabase
    .from("posts")
    .select("id")
    .eq("author_id", profile.id)
    .eq("repost_of", postId)
    .is("parent_id", null)
    .eq("body", "")
    .maybeSingle();

  let reposted: boolean;
  if (existing) {
    await supabase.from("posts").delete().eq("id", existing.id);
    reposted = false;
  } else {
    await supabase.from("posts").insert({ author_id: profile.id, repost_of: postId, body: "" });
    reposted = true;
    const { data: post } = await supabase.from("posts").select("author_id").eq("id", postId).single();
    if (post) await notify({ recipientId: post.author_id, actorId: profile.id, kind: "reaction", postId });
  }
  refresh();
  return { reposted };
}

/** Cast or change the current user's vote in a poll. */
export async function votePoll(postId: string, optionId: string): Promise<void> {
  const profile = await requireProfile();
  const supabase = await createSupabaseServerClient();
  // One vote per post — replace any existing choice.
  await supabase.from("poll_votes").delete().eq("post_id", postId).eq("user_id", profile.id);
  await supabase.from("poll_votes").insert({ post_id: postId, option_id: optionId, user_id: profile.id });
  refresh();
}

/** Edit the body of the current user's post. */
export async function editPost(formData: FormData): Promise<void> {
  const profile = await requireProfile();
  const id = formData.get("id") as string;
  const body = ((formData.get("body") as string) ?? "").trim().slice(0, 5000);
  const supabase = await createSupabaseServerClient();
  await supabase.from("posts").update({ body, edited: true }).eq("id", id).eq("author_id", profile.id);
  refresh();
}

/** Pin/unpin one of the current user's posts to their profile. */
export async function setPinnedPost(formData: FormData): Promise<void> {
  const profile = await requireProfile();
  const id = (formData.get("id") as string) || null;
  const supabase = await createSupabaseServerClient();
  await supabase.from("profiles").update({ pinned_post_id: id }).eq("id", profile.id);
  refresh();
}

export async function deletePost(formData: FormData) {
  const profile = await requireProfile();
  const id = formData.get("id") as string;
  const supabase = await createSupabaseServerClient();
  await supabase.from("posts").delete().eq("id", id).eq("author_id", profile.id);
  refresh();
}
