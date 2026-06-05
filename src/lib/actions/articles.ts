"use server";

import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole, requireProfile, isStaff } from "@/lib/dal";
import { TAGS } from "@/lib/queries";
import { slugify, readingMinutes, excerpt } from "@/lib/utils";
import { uniqueSlug, importChannelVideos } from "@/lib/articles-core";
import { parseTheme } from "@/lib/article-theme";
import { syncArticleMembership } from "@/lib/collection-sort";

function themeFromForm(raw: string | undefined): Record<string, unknown> {
  if (!raw) return {};
  try {
    return parseTheme(JSON.parse(raw)) as Record<string, unknown>;
  } catch {
    return {};
  }
}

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
  slug: z.string().max(80).optional(),
  dek: z.string().max(280).optional(),
  body: z.string().default(""),
  categoryId: z.string().uuid().optional().or(z.literal("")),
  titleId: z.string().uuid().optional().or(z.literal("")),
  heroImageUrl: z.string().url().optional().or(z.literal("")),
  metaDescription: z.string().max(320).optional(),
  ogImageUrl: z.string().url().optional().or(z.literal("")),
  status: z.enum(["draft", "published"]).default("draft"),
  scheduledAt: z.string().optional().or(z.literal("")),
  featured: z.coerce.boolean().default(false),
  kind: z.enum(["standard", "review", "list"]).default("standard"),
  reviewScore: z.coerce.number().min(0).max(10).optional(),
  reviewVerdict: z.string().max(600).optional(),
  pros: z.string().optional(),
  cons: z.string().optional(),
  whereToWatch: z.string().max(300).optional(),
  tags: z.string().optional(),
  authorId: z.string().uuid().optional().or(z.literal("")),
  baseUpdatedAt: z.string().optional().or(z.literal("")),
  theme: z.string().optional(),
});

/** Upsert tags by name and replace an article's tag set. */
async function syncTags(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  articleId: string,
  raw: string | undefined,
) {
  const names = [...new Set((raw ?? "").split(",").map((t) => t.trim()).filter(Boolean))].slice(0, 20);
  await supabase.from("article_tags").delete().eq("article_id", articleId);
  if (names.length === 0) return;

  const tagIds: string[] = [];
  for (const name of names) {
    const slug = slugify(name);
    if (!slug) continue;
    // Insert if new; either way fetch the id by slug.
    await supabase.from("tags").insert({ slug, name }).select("id").maybeSingle();
    const { data } = await supabase.from("tags").select("id").eq("slug", slug).maybeSingle();
    if (data?.id) tagIds.push(data.id as string);
  }
  if (tagIds.length) {
    await supabase
      .from("article_tags")
      .insert(tagIds.map((tag_id) => ({ article_id: articleId, tag_id })));
  }
}

/** Snapshot the current content into the revision history. */
async function snapshotRevision(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  articleId: string,
  editorId: string,
  snap: { title: string; dek: string | null; body: string },
) {
  await supabase.from("article_revisions").insert({
    article_id: articleId,
    editor_id: editorId,
    title: snap.title,
    dek: snap.dek,
    body: snap.body,
  });
}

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
  const profile = await requireProfile(); // any signed-in user can author
  const staff = isStaff(profile.role);

  const parsed = ArticleSchema.safeParse({
    title: formData.get("title"),
    slug: formData.get("slug") ?? undefined,
    dek: formData.get("dek") ?? undefined,
    body: formData.get("body") ?? "",
    categoryId: formData.get("categoryId") ?? "",
    titleId: formData.get("titleId") ?? "",
    heroImageUrl: formData.get("heroImageUrl") ?? "",
    metaDescription: formData.get("metaDescription") ?? undefined,
    ogImageUrl: formData.get("ogImageUrl") ?? "",
    status: formData.get("status") ?? "draft",
    scheduledAt: formData.get("scheduledAt") ?? "",
    featured: formData.get("featured") === "on" || formData.get("featured") === "true",
    kind: formData.get("kind") ?? "standard",
    reviewScore: formData.get("reviewScore") || undefined,
    reviewVerdict: formData.get("reviewVerdict") ?? undefined,
    pros: formData.get("pros") ?? undefined,
    cons: formData.get("cons") ?? undefined,
    whereToWatch: formData.get("whereToWatch") ?? undefined,
    tags: formData.get("tags") ?? undefined,
    authorId: formData.get("authorId") ?? "",
    baseUpdatedAt: formData.get("baseUpdatedAt") ?? "",
    theme: formData.get("theme") ?? undefined,
  });
  if (!parsed.success) {
    return { fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  const p = parsed.data;
  const isReview = p.kind === "review";
  const isPublished = p.status === "published";
  const supabase = await createSupabaseServerClient();

  // Autosave may have already created a draft for a "new" article — its id
  // arrives via the hidden currentId field, so we update it instead of
  // creating a duplicate.
  const effectiveId = articleId ?? ((formData.get("currentId") as string) || null);

  // For edits, read the current row so we can preserve published_at, detect
  // a concurrent edit, and ignore an unchanged slug.
  type ExistingRow = { slug: string; published_at: string | null; updated_at: string };
  let existing: ExistingRow | null = null;
  if (effectiveId) {
    const { data } = await supabase
      .from("articles")
      .select("slug, published_at, updated_at")
      .eq("id", effectiveId)
      .single();
    existing = (data as unknown as ExistingRow) ?? null;

    // Concurrency guard — someone else saved since this editor loaded.
    if (existing && p.baseUpdatedAt && existing.updated_at !== p.baseUpdatedAt) {
      return {
        error:
          "This article was changed elsewhere since you opened it. Reload to get the latest version before saving (your text is still here).",
      };
    }
  }

  // A draft with a future scheduled_at is published later by the cron job.
  const scheduledIso =
    !isPublished && p.scheduledAt ? new Date(p.scheduledAt).toISOString() : null;

  const payload = {
    title: p.title,
    dek: p.dek || excerpt(p.body),
    body: p.body,
    category_id: p.categoryId || null,
    title_id: p.titleId || null,
    hero_image_url: p.heroImageUrl || null,
    meta_description: p.metaDescription || null,
    og_image_url: p.ogImageUrl || null,
    status: p.status,
    featured: staff ? p.featured : false, // only staff can feature on the homepage
    kind: p.kind,
    review_score: isReview ? (p.reviewScore ?? null) : null,
    review_verdict: isReview ? (p.reviewVerdict || null) : null,
    pros: isReview ? toLines(p.pros) : null,
    cons: isReview ? toLines(p.cons) : null,
    where_to_watch: isReview ? (p.whereToWatch || null) : null,
    reading_minutes: readingMinutes(p.body),
    scheduled_at: scheduledIso,
    // Keep the original publish time on re-edits; stamp it the first time.
    published_at: isPublished ? existing?.published_at ?? new Date().toISOString() : null,
  };

  // Only admins may reassign authorship.
  const authorOverride = profile.role === "admin" && p.authorId ? p.authorId : null;

  let slug: string;
  let id: string;

  if (effectiveId) {
    // Recompute the slug only when the author typed a new one.
    const desired = p.slug ? slugify(p.slug) : existing?.slug ?? slugify(p.title);
    const nextSlug =
      desired === existing?.slug ? desired : await uniqueSlug(supabase, desired, effectiveId);

    const { data, error } = await supabase
      .from("articles")
      .update({ ...payload, slug: nextSlug, ...(authorOverride ? { author_id: authorOverride } : {}) })
      .eq("id", effectiveId)
      .select("id, slug, category:categories(slug)")
      .single();
    if (error) return { error: error.message };
    id = data.id;
    slug = data.slug;
    revalidateArticle(slug, (data as { category?: { slug?: string } }).category?.slug, profile.username);
  } else {
    slug = await uniqueSlug(supabase, slugify(p.slug || p.title));
    const { data, error } = await supabase
      .from("articles")
      .insert({ ...payload, slug, author_id: authorOverride ?? profile.id, source: "manual" })
      .select("id, slug, category:categories(slug)")
      .single();
    if (error) return { error: error.message };
    id = data.id;
    slug = data.slug;
    revalidateArticle(slug, (data as { category?: { slug?: string } }).category?.slug, profile.username);
  }

  // Theme is written separately + best-effort: until migration 0021 adds the
  // `theme` column this update no-ops (returns an error we ignore) rather than
  // breaking the core save. Once the column exists, it persists.
  await supabase.from("articles").update({ theme: themeFromForm(p.theme) }).eq("id", id);

  // Collections are smart/automatic: recompute which ones this article now
  // belongs to from their rules (no manual assignment).
  const { affectedSlugs } = await syncArticleMembership(id);
  updateTag(TAGS.collections);
  for (const s of affectedSlugs) updateTag(TAGS.collection(s));

  // Replace tag set + snapshot this save into the revision history
  // (revision insert is staff-only via RLS; harmless no-op for readers).
  await syncTags(supabase, id, p.tags);
  await snapshotRevision(supabase, id, profile.id, { title: p.title, dek: payload.dek, body: p.body });
  updateTag(TAGS.tags);

  // Studio passes returnTo="/studio"; the universal /write flow leaves it
  // blank, so users land on the published article or keep editing the draft.
  const returnTo = (formData.get("returnTo") as string) || "";
  if (returnTo) redirect(returnTo);
  redirect(p.status === "published" ? `/article/${slug}` : staff ? "/studio" : `/write/${id}`);
}

/**
 * Background autosave for the editor. Persists content fields without
 * redirecting. If there's no article yet (new draft), it CREATES one and
 * returns its id so the editor can switch to update mode — no lost work.
 */
export async function autosaveArticle(
  articleId: string | null,
  _prev: { savedAt?: string; error?: string; updatedAt?: string; conflict?: boolean; id?: string } | undefined,
  formData: FormData,
): Promise<{ savedAt?: string; error?: string; updatedAt?: string; conflict?: boolean; id?: string }> {
  const profile = await requireProfile();

  const body = (formData.get("body") as string) ?? "";
  const title = (formData.get("title") as string) || "Untitled draft";
  const kindRaw = (formData.get("kind") as string) ?? "standard";
  const kind = (["standard", "review", "list"].includes(kindRaw) ? kindRaw : "standard") as
    | "standard"
    | "review"
    | "list";
  const isReview = kind === "review";
  const baseUpdatedAt = (formData.get("baseUpdatedAt") as string) || "";
  const supabase = await createSupabaseServerClient();

  const content = {
    title,
    dek: (formData.get("dek") as string) || null,
    body,
    hero_image_url: (formData.get("heroImageUrl") as string) || null,
    kind,
    review_verdict: isReview ? (formData.get("reviewVerdict") as string) || null : null,
    where_to_watch: isReview ? (formData.get("whereToWatch") as string) || null : null,
    reading_minutes: readingMinutes(body),
  };

  // New draft → create it and hand back the id.
  if (!articleId) {
    const slug = await uniqueSlug(supabase, slugify(title));
    const { data, error } = await supabase
      .from("articles")
      .insert({ ...content, slug, author_id: profile.id, status: "draft", source: "manual" })
      .select("id, updated_at")
      .single();
    if (error) return { error: error.message };
    return { id: data.id as string, savedAt: new Date().toISOString(), updatedAt: (data as { updated_at: string }).updated_at };
  }

  // Existing → don't silently clobber a concurrent edit.
  if (baseUpdatedAt) {
    const { data: cur } = await supabase.from("articles").select("updated_at").eq("id", articleId).single();
    const curUpdated = (cur as { updated_at?: string } | null)?.updated_at;
    if (curUpdated && curUpdated !== baseUpdatedAt) {
      return { conflict: true, error: "Changed elsewhere — autosave paused. Reload to continue." };
    }
  }

  const { data, error } = await supabase
    .from("articles")
    .update(content)
    .eq("id", articleId)
    .select("updated_at")
    .single();

  if (error) return { error: error.message };
  const updatedAt = (data as { updated_at?: string } | null)?.updated_at;
  return { savedAt: new Date().toISOString(), updatedAt };
}

/** Restore an article's content from a past revision (creates a new save). */
export async function restoreRevision(formData: FormData) {
  const profile = await requireRole("author");
  const articleId = formData.get("articleId") as string;
  const revisionId = formData.get("revisionId") as string;
  const supabase = await createSupabaseServerClient();

  const { data: rev } = await supabase
    .from("article_revisions")
    .select("title, dek, body")
    .eq("id", revisionId)
    .eq("article_id", articleId)
    .single();
  if (!rev) redirect(`/studio/articles/${articleId}`);

  const r = rev as { title: string; dek: string | null; body: string };
  const { data } = await supabase
    .from("articles")
    .update({ title: r.title, dek: r.dek, body: r.body, reading_minutes: readingMinutes(r.body) })
    .eq("id", articleId)
    .select("slug")
    .single();

  // Snapshot the restore itself so the timeline stays linear.
  await snapshotRevision(supabase, articleId, profile.id, { title: r.title, dek: r.dek, body: r.body });
  if (data?.slug) revalidateArticle(data.slug, undefined, profile.username);
  redirect(`/studio/articles/${articleId}`);
}

/** A user deletes (soft) their own article from the /write flow. */
export async function deleteOwnArticle(formData: FormData) {
  const profile = await requireProfile();
  const id = formData.get("id") as string;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("articles")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .eq("author_id", profile.id)
    .select("slug")
    .single();
  if (data?.slug) revalidateArticle(data.slug, undefined, profile.username);
  await syncArticleMembership(id);
  updateTag(TAGS.collections);
  redirect(`/author/${profile.username}`);
}

/** Soft delete — moves the article to the studio trash (recoverable). */
export async function deleteArticle(formData: FormData) {
  const profile = await requireRole("author");
  const id = formData.get("id") as string;
  const supabase = await createSupabaseServerClient();

  const { data } = await supabase
    .from("articles")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id)
    .select("slug")
    .single();

  if (data?.slug) revalidateArticle(data.slug, undefined, profile.username);
  await syncArticleMembership(id);
  updateTag(TAGS.collections);
  redirect("/studio");
}

/** Restore a soft-deleted article from the trash. */
export async function restoreArticle(formData: FormData) {
  const profile = await requireRole("author");
  const id = formData.get("id") as string;
  const supabase = await createSupabaseServerClient();

  const { data } = await supabase
    .from("articles")
    .update({ deleted_at: null })
    .eq("id", id)
    .select("slug")
    .single();

  if (data?.slug) revalidateArticle(data.slug, undefined, profile.username);
  await syncArticleMembership(id);
  updateTag(TAGS.collections);
  redirect("/studio?status=trash");
}

/** Permanently delete an article (from the trash). Cannot be undone. */
export async function purgeArticle(formData: FormData) {
  const profile = await requireRole("author");
  const id = formData.get("id") as string;
  const supabase = await createSupabaseServerClient();

  const { data } = await supabase.from("articles").select("slug").eq("id", id).single();
  const { error } = await supabase.from("articles").delete().eq("id", id);
  if (error) throw new Error(error.message);

  if (data?.slug) revalidateArticle(data.slug, undefined, profile.username);
  redirect("/studio?status=trash");
}

const BULK_OPS = ["publish", "draft", "trash", "restore", "purge"] as const;
type BulkOp = (typeof BULK_OPS)[number];

/** Apply an action to many selected articles at once from the dashboard. */
export async function bulkArticleAction(formData: FormData) {
  const profile = await requireRole("author");
  const op = formData.get("op") as BulkOp;
  const ids = (formData.getAll("ids") as string[]).filter(Boolean);
  const returnTo = (formData.get("returnTo") as string) || "/studio";
  if (!BULK_OPS.includes(op) || ids.length === 0) redirect(returnTo);

  const supabase = await createSupabaseServerClient();
  const now = new Date().toISOString();

  if (op === "purge") {
    await supabase.from("articles").delete().in("id", ids);
  } else if (op === "trash") {
    await supabase.from("articles").update({ deleted_at: now }).in("id", ids);
  } else if (op === "restore") {
    await supabase.from("articles").update({ deleted_at: null }).in("id", ids);
  } else if (op === "publish") {
    await supabase
      .from("articles")
      .update({ status: "published", published_at: now, scheduled_at: null })
      .in("id", ids);
  } else if (op === "draft") {
    await supabase
      .from("articles")
      .update({ status: "draft", published_at: null })
      .in("id", ids);
  }

  // Membership/visibility changed for these articles — resort collections.
  const { affectedSlugs } = await syncArticleMembership(ids[0]);
  updateTag(TAGS.articles);
  updateTag(TAGS.collections);
  for (const s of affectedSlugs) updateTag(TAGS.collection(s));
  updateTag(TAGS.authorArticles(profile.username));
  redirect(returnTo);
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

  const supabase = await createSupabaseServerClient();
  let created: number;
  try {
    created = await importChannelVideos(supabase, profile.id, channelId);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Failed to fetch feed." };
  }

  updateTag(TAGS.articles);
  return {
    message:
      created > 0
        ? `Imported ${created} new video${created === 1 ? "" : "s"} as drafts. Edit and publish them from your articles list.`
        : "No new videos to import — everything is already here.",
  };
}
