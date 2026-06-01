"use server";

import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/dal";
import { TAGS } from "@/lib/queries";
import { slugify } from "@/lib/utils";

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

const CollectionSchema = z.object({
  name: z.string().min(1).max(160),
  description: z.string().max(1000).optional(),
  coverImageUrl: z.string().url().optional().or(z.literal("")),
  sortOrder: z.coerce.number().int().default(0),
});

export async function saveCollection(formData: FormData) {
  await requireRole("author");
  const id = (formData.get("id") as string) || null;

  const p = CollectionSchema.parse({
    name: formData.get("name"),
    description: formData.get("description") ?? "",
    coverImageUrl: formData.get("coverImageUrl") ?? "",
    sortOrder: formData.get("sortOrder") || 0,
  });

  const supabase = await createSupabaseServerClient();
  const payload = {
    name: p.name,
    description: p.description || null,
    cover_image_url: p.coverImageUrl || null,
    sort_order: p.sortOrder,
  };

  if (id) {
    await supabase.from("collections").update(payload).eq("id", id);
  } else {
    await supabase.from("collections").insert({ ...payload, slug: slugify(p.name) || "collection" });
  }
  updateTag(TAGS.collections);
  redirect("/studio/collections");
}

export async function deleteCollection(formData: FormData) {
  await requireRole("author");
  const id = formData.get("id") as string;
  const supabase = await createSupabaseServerClient();
  await supabase.from("collections").delete().eq("id", id);
  updateTag(TAGS.collections);
  redirect("/studio/collections");
}
