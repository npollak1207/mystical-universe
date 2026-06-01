"use server";

import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/dal";
import { TAGS } from "@/lib/queries";
import { slugify, readingMinutes, excerpt } from "@/lib/utils";
import { fetchChannelVideos } from "@/lib/youtube";

export type ArticleFormState =
  | { error?: string; fieldErrors?: Record<string, string[]> }
  | undefined;

function revalidateArticle(slug: string, categorySlug?: string, username?: string) {
  updateTag(TAGS.articles);
  updateTag(TAGS.article(slug));
  if (categorySlug) updateTag(TAGS.category(categorySlug));
  if (username) updateTag(TAGS.authorArticles(username));
}

const ArticleSchema = z.object({
  title: z.string().min(3, "Title is required.").max(160),
  dek: z.string().max(280).optional(),
  body: z.string().default(""),
  categoryId: z.string().uuid().optional().or(z.literal("")),
  titleId: z.string().uuid().optional().or(z.literal("")),
  heroImageUrl: z.string().url().optional().or(z.literal("")),
  status: z.enum(["draft", "published"]).default("draft"),
  featured: z.coerce.boolean().default(false),
  kind: z.enum(["standard", "review", "list"]).default("standard"),
  reviewScore: z.coerce.number().min(0).max(10).optional(),
  reviewVerdict: z.string().max(600).optional(),
  pros: z.string().optional(),
  cons: z.string().optional(),
  whereToWatch: z.string().max(300).optional(),
});

// Split a newline-separated textarea into a trimmed, non-empty string[] (or null).
function toLines(s: string | undefined): string[] | null {
  if (!s) return null;
  const lines = s.split("\n").map((l) => l.trim()).filter(Boolean);
  return lines.length ? lines : null;
}

export async function saveArticle(
  articleId: string | null,
  _prev: ArticleFormState,
  formData: FormData,
): Promise<ArticleFormState> {
  const profile = await requireRole("author");

  const parsed = ArticleSchema.safeParse({
    title: formData.get("title"),
    dek: formData.get("dek") ?? undefined,
    body: formData.get("body") ?? "",
    categoryId: formData.get("categoryId") ?? "",
    titleId: formData.get("titleId") ?? "",
    heroImageUrl: formData.get("heroImageUrl") ?? "",
    status: formData.get("status") ?? "draft",
    featured: formData.get("featured") === "on" || formData.get("featured") === "true",
    kind: formData.get("kind") ?? "standard",
    reviewScore: formData.get("reviewScore") || undefined,
    reviewVerdict: formData.get("reviewVerdict") ?? undefined,
    pros: formData.get("pros") ?? undefined,
    cons: formData.get("cons") ?? undefined,
    whereToWatch: formData.get("whereToWatch") ?? undefined,
  });
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  const p = parsed.data;
  const isReview = p.kind === "review";
  const collectionIds = (formData.getAll("collectionIds") as string[]).filter(Boolean);
  const supabase = await createSupabaseServerClient();

  const payload = {
    title: p.title,
    dek: p.dek || excerpt(p.body),
    body: p.body,
    category_id: p.categoryId || null,
    title_id: p.titleId || null,
    hero_image_url: p.heroImageUrl || null,
    status: p.status,
    featured: p.featured,
    kind: p.kind,
    review_score: isReview ? (p.reviewScore ?? null) : null,
    review_verdict: isReview ? (p.reviewVerdict || null) : null,
    pros: isReview ? toLines(p.pros) : null,
    cons: isReview ? toLines(p.cons) : null,
    where_to_watch: isReview ? (p.whereToWatch || null) : null,
    reading_minutes: readingMinutes(p.body),
    published_at: p.status === "published" ? new Date().toISOString() : null,
  };

  let slug: string;
  let id: string;

  if (articleId) {
    // Editing — only the owner or an admin can update (RLS enforces too).
    const { data, error } = await supabase
      .from("articles")
      .update(payload)
      .eq("id", articleId)
      .select("id, slug, category:categories(slug)")
      .single();
    if (error) return { error: error.message };
    id = data.id;
    slug = data.slug;
    revalidateArticle(slug, (data as { category?: { slug?: string } }).category?.slug, profile.username);
  } else {
    slug = await uniqueSlug(supabase, slugify(p.title));
    const { data, error } = await supabase
      .from("articles")
      .insert({ ...payload, slug, author_id: profile.id, source: "manual" })
      .select("id, slug, category:categories(slug)")
      .single();
    if (error) return { error: error.message };
    id = data.id;
    slug = data.slug;
    revalidateArticle(slug, (data as { category?: { slug?: string } }).category?.slug, profile.username);
  }

  // Sync collection membership (replace the set).
  await supabase.from("article_collections").delete().eq("article_id", id);
  if (collectionIds.length) {
    await supabase
      .from("article_collections")
      .insert(collectionIds.map((cid) => ({ article_id: id, collection_id: cid })));
  }
  updateTag(TAGS.collections);

  redirect("/studio");
}

export async function deleteArticle(formData: FormData) {
  const profile = await requireRole("author");
  const id = formData.get("id") as string;
  const supabase = await createSupabaseServerClient();

  const { data } = await supabase.from("articles").select("slug").eq("id", id).single();
  const { error } = await supabase.from("articles").delete().eq("id", id);
  if (error) throw new Error(error.message);

  if (data?.slug) revalidateArticle(data.slug, undefined, profile.username);
  redirect("/studio");
}

/**
 * Imports recent videos from the channel RSS feed as DRAFT articles. Existing
 * videos (matched by youtube_video_id) are skipped. Returns a summary message.
 */
export async function importYoutubeVideos(
  _prev: { message?: string; error?: string } | undefined,
  formData: FormData,
): Promise<{ message?: string; error?: string }> {
  const profile = await requireRole("author");
  const channelId = (formData.get("channelId") as string)?.trim();
  if (!channelId || !channelId.startsWith("UC")) {
    return { error: "Enter a valid channel ID (starts with “UC”)." };
  }

  let videos;
  try {
    videos = await fetchChannelVideos(channelId);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Failed to fetch feed." };
  }

  const supabase = await createSupabaseServerClient();
  let created = 0;

  for (const video of videos) {
    const slug = await uniqueSlug(supabase, slugify(video.title));
    const { error } = await supabase.from("articles").insert({
      slug,
      title: video.title,
      dek: excerpt(video.description, 220),
      body: video.description,
      hero_image_url: video.thumbnailUrl,
      author_id: profile.id,
      status: "draft",
      source: "youtube",
      youtube_video_id: video.videoId,
      reading_minutes: readingMinutes(video.description),
    });
    // Unique-index violation = already imported; skip silently.
    if (!error) created += 1;
  }

  updateTag(TAGS.articles);
  return {
    message:
      created > 0
        ? `Imported ${created} new video${created === 1 ? "" : "s"} as drafts. Edit and publish them from your articles list.`
        : "No new videos to import — everything is already here.",
  };
}

// Ensure slug uniqueness by appending -2, -3, … if needed.
async function uniqueSlug(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  base: string,
): Promise<string> {
  const root = base || "untitled";
  let candidate = root;
  let n = 1;
  // Small bounded loop — collisions are rare.
  while (n < 50) {
    const { data } = await supabase.from("articles").select("id").eq("slug", candidate).maybeSingle();
    if (!data) return candidate;
    n += 1;
    candidate = `${root}-${n}`;
  }
  return `${root}-${Date.now()}`;
}
