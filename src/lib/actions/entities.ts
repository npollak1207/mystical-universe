"use server";

import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/dal";
import { TAGS } from "@/lib/queries";
import { slugify } from "@/lib/utils";
import { parseRulesField } from "@/lib/collection-rules";
import {
  upsertCollection,
  removeCollection,
  applyOverride,
  pinBySlug,
} from "@/lib/collection-admin";

// ----- Titles --------------------------------------------------------------

const TitleSchema = z.object({
  name: z.string().min(1).max(160),
  kind: z.enum(["movie", "tv", "other"]).default("movie"),
  synopsis: z.string().max(2000).optional(),
  posterUrl: z.string().url().optional().or(z.literal("")),
  releaseDate: z.string().optional().or(z.literal("")),
  trailerYoutubeId: z.string().max(40).optional().or(z.literal("")),
  whereToWatch: z.string().max(300).optional().or(z.literal("")),
});

export async function saveTitle(formData: FormData) {
  await requireRole("author");
  const id = (formData.get("id") as string) || null;

  const p = TitleSchema.parse({
    name: formData.get("name"),
    kind: formData.get("kind") ?? "movie",
    synopsis: formData.get("synopsis") ?? "",
    posterUrl: formData.get("posterUrl") ?? "",
    releaseDate: formData.get("releaseDate") ?? "",
    trailerYoutubeId: formData.get("trailerYoutubeId") ?? "",
    whereToWatch: formData.get("whereToWatch") ?? "",
  });

  const supabase = await createSupabaseServerClient();
  const payload = {
    name: p.name,
    kind: p.kind,
    synopsis: p.synopsis || null,
    poster_url: p.posterUrl || null,
    release_date: p.releaseDate || null,
    trailer_youtube_id: p.trailerYoutubeId || null,
    where_to_watch: p.whereToWatch || null,
  };

  if (id) {
    await supabase.from("titles").update(payload).eq("id", id);
  } else {
    await supabase.from("titles").insert({ ...payload, slug: slugify(p.name) || "title" });
  }
  updateTag(TAGS.titles);
  redirect("/studio/titles");
}

export async function deleteTitle(formData: FormData) {
  await requireRole("author");
  const id = formData.get("id") as string;
  const supabase = await createSupabaseServerClient();
  await supabase.from("titles").delete().eq("id", id);
  updateTag(TAGS.titles);
  redirect("/studio/titles");
}

// ----- Collections ---------------------------------------------------------

const SORT_MODES = ["newest", "oldest", "top_score", "most_viewed", "title_az"] as const;

const CollectionSchema = z.object({
  name: z.string().min(1).max(160),
  description: z.string().max(1000).optional(),
  coverImageUrl: z.string().url().optional().or(z.literal("")),
  sortOrder: z.coerce.number().int().default(0),
  sortMode: z.enum(SORT_MODES).default("newest"),
  maxItems: z.coerce.number().int().min(1).max(500).optional().or(z.literal("")),
});

export async function saveCollection(formData: FormData) {
  await requireRole("author");
  const id = (formData.get("id") as string) || null;

  const p = CollectionSchema.parse({
    name: formData.get("name"),
    description: formData.get("description") ?? "",
    coverImageUrl: formData.get("coverImageUrl") ?? "",
    sortOrder: formData.get("sortOrder") || 0,
    sortMode: formData.get("sortMode") || "newest",
    maxItems: formData.get("maxItems") ?? "",
  });
  const rules = parseRulesField(formData.get("rules"));

  const { slug, affectedSlugs } = await upsertCollection({
    id,
    name: p.name,
    description: p.description ?? "",
    coverImageUrl: p.coverImageUrl ?? "",
    sortOrder: p.sortOrder,
    sortMode: p.sortMode,
    maxItems: typeof p.maxItems === "number" ? p.maxItems : null,
    rules,
  });
  updateTag(TAGS.collections);
  updateTag(TAGS.articles);
  if (slug) updateTag(TAGS.collection(slug));
  for (const s of affectedSlugs) updateTag(TAGS.collection(s));
  redirect("/studio/collections");
}

export async function deleteCollection(formData: FormData) {
  await requireRole("author");
  const id = formData.get("id") as string;
  await removeCollection(id);
  updateTag(TAGS.collections);
  redirect("/studio/collections");
}

function revalidateOverride(affectedSlugs: string[]) {
  updateTag(TAGS.collections);
  updateTag(TAGS.articles);
  for (const s of affectedSlugs) updateTag(TAGS.collection(s));
}

/** Force an article in ("include"/pin) or out ("exclude") of a collection. */
export async function setCollectionOverride(formData: FormData) {
  await requireRole("author");
  const collectionId = formData.get("collectionId") as string;
  const articleId = formData.get("articleId") as string;
  const mode = formData.get("mode") as "include" | "exclude";
  if (!collectionId || !articleId || (mode !== "include" && mode !== "exclude")) {
    redirect("/studio/collections");
  }
  const { affectedSlugs } = await applyOverride(collectionId, articleId, mode);
  revalidateOverride(affectedSlugs);
  redirect(`/studio/collections?id=${collectionId}`);
}

/** Remove an override, returning the article to pure rule-based membership. */
export async function clearCollectionOverride(formData: FormData) {
  await requireRole("author");
  const collectionId = formData.get("collectionId") as string;
  const articleId = formData.get("articleId") as string;
  const { affectedSlugs } = await applyOverride(collectionId, articleId, null);
  revalidateOverride(affectedSlugs);
  redirect(`/studio/collections?id=${collectionId}`);
}

/** Pin an article to a collection by its slug (a convenience for "include"). */
export async function pinArticleBySlug(formData: FormData) {
  await requireRole("author");
  const collectionId = formData.get("collectionId") as string;
  const slug = ((formData.get("slug") as string) || "").trim();
  if (!collectionId || !slug) redirect(`/studio/collections?id=${collectionId}`);
  const { affectedSlugs } = await pinBySlug(collectionId, slug);
  revalidateOverride(affectedSlugs);
  redirect(`/studio/collections?id=${collectionId}`);
}
