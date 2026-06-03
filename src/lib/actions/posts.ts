"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireProfile, getCurrentProfile } from "@/lib/dal";
import { notify } from "@/lib/actions/notifications";
import { getHomeFeed, type FeedItem } from "@/lib/social";

/** Paginated feed page for infinite scroll (cursor = oldest `at` so far). */
export async function loadMoreFeed(
  tab: "following" | "foryou",
  before: string,
): Promise<FeedItem[]> {
  const profile = await getCurrentProfile();
  return getHomeFeed(profile?.id ?? null, tab, 20, before);
}

export type PostFormState = { error?: string; ok?: boolean } | undefined;

const PostSchema = z.object({
  body: z.string().max(5000).optional(),
  titleId: z.string().uuid().optional().or(z.literal("")),
  articleId: z.string().uuid().optional().or(z.literal("")),
  imageUrl: z.string().url().optional().or(z.literal("")),
  parentId: z.string().uuid().optional().or(z.literal("")),
  repostOf: z.string().uuid().optional().or(z.literal("")),
  season: z.coerce.number().int().min(0).max(99).optional(),
  episode: z.coerce.number().int().min(0).max(999).optional(),
});

function parseMentions(body: string): string[] {
  const out = new Set<string>();
  for (const m of body.matchAll(/@([a-z0-9_]{3,30})/g)) out.add(m[1]);
  return [...out];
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
    parentId: formData.get("parentId") ?? "",
    repostOf: formData.get("repostOf") ?? "",
    season: formData.get("season") || undefined,
    episode: formData.get("episode") || undefined,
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

  // Optional unfurled link preview (validated client-side at compose time).
  const linkUrl = (formData.get("linkUrl") as string)?.trim() || null;

  if (!body && !p.titleId && !p.articleId && images.length === 0 && !p.repostOf && !linkUrl) {
    return { error: "Say something, attach a title or article, or add an image." };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("posts")
    .insert({
      author_id: profile.id,
      body,
      title_id: p.titleId || null,
      article_id: p.articleId || null,
      image_url: images[0] ?? null,
      image_urls: images.length ? images : null,
      link_url: linkUrl,
      link_title: linkUrl ? (formData.get("linkTitle") as string)?.slice(0, 300) || null : null,
      link_description: linkUrl ? (formData.get("linkDescription") as string)?.slice(0, 500) || null : null,
      link_image: linkUrl ? (formData.get("linkImage") as string) || null : null,
      parent_id: p.parentId || null,
      repost_of: p.repostOf || null,
      season: p.season ?? null,
      episode: p.episode ?? null,
    })
    .select("id")
    .single();
  if (error) return { error: error.message };
  const postId = data.id as string;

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
