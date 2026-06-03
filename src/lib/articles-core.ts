import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { slugify, readingMinutes, excerpt } from "@/lib/utils";
import { fetchChannelVideos } from "@/lib/youtube";

/**
 * Plain server-side helpers shared by the article Server Actions and the
 * cron Route Handlers. This file is intentionally NOT a `"use server"`
 * module so it can export non-action helpers (which take a Supabase client).
 */

/** Ensure slug uniqueness by appending -2, -3, … if needed (optionally ignoring one row). */
export async function uniqueSlug(
  supabase: SupabaseClient,
  base: string,
  excludeId?: string | null,
): Promise<string> {
  const root = base || "untitled";
  let candidate = root;
  let n = 1;
  // Small bounded loop — collisions are rare.
  while (n < 50) {
    let q = supabase.from("articles").select("id").eq("slug", candidate);
    if (excludeId) q = q.neq("id", excludeId);
    const { data } = await q.maybeSingle();
    if (!data) return candidate;
    n += 1;
    candidate = `${root}-${n}`;
  }
  return `${root}-${candidate.length}`;
}

/**
 * Imports recent videos from a channel's RSS feed as DRAFT articles owned by
 * `authorId`. Videos already present (matched by youtube_video_id's unique
 * index) are skipped. Returns the number of new drafts created.
 */
export async function importChannelVideos(
  supabase: SupabaseClient,
  authorId: string,
  channelId: string,
): Promise<number> {
  const videos = await fetchChannelVideos(channelId);
  let created = 0;

  for (const video of videos) {
    const slug = await uniqueSlug(supabase, slugify(video.title));
    const { error } = await supabase.from("articles").insert({
      slug,
      title: video.title,
      dek: excerpt(video.description, 220),
      body: video.description,
      hero_image_url: video.thumbnailUrl,
      author_id: authorId,
      status: "draft",
      source: "youtube",
      youtube_video_id: video.videoId,
      reading_minutes: readingMinutes(video.description),
    });
    // Unique-index violation = already imported; skip silently.
    if (!error) created += 1;
  }

  return created;
}
