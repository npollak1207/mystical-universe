import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { slugify } from "@/lib/utils";
import { detailsTmdb, kindFromMediaType, type TmdbMediaType } from "@/lib/tmdb";

export type UpsertResult = { id: string; slug: string } | { error: string };

/**
 * Import (or refresh) a TMDB title into `titles`, deduped by tmdb_id. Pure
 * server helper (no cache mutation) so it can run during a render pass — e.g.
 * the /title/tmdb/[type]/[id] redirect route. Writes via the service-role
 * client because it only caches public TMDB metadata.
 */
export async function upsertTmdbTitle(tmdbId: number, mediaType: TmdbMediaType): Promise<UpsertResult> {
  if (mediaType !== "movie" && mediaType !== "tv") return { error: "Unsupported media type." };
  const supabase = createSupabaseAdminClient();

  const { data: existing } = await supabase
    .from("titles")
    .select("id, slug")
    .eq("tmdb_id", tmdbId)
    .maybeSingle();

  const details = await detailsTmdb(tmdbId, mediaType);
  if (!details) {
    if (existing) return { id: existing.id as string, slug: existing.slug as string };
    return { error: "Could not load that title from TMDB." };
  }

  const fields = {
    name: details.name,
    kind: kindFromMediaType(mediaType),
    synopsis: details.overview || null,
    poster_url: details.posterUrl,
    backdrop_url: details.backdropUrl,
    release_date: details.year ? `${details.year}-01-01` : null,
    runtime: details.runtime,
    genres: details.genres.length ? details.genres : null,
    tmdb_rating: details.rating,
    tagline: details.tagline,
    top_cast: details.cast.length ? details.cast : null,
    trailer_youtube_id: details.trailerYoutubeId,
    tmdb_id: tmdbId,
    tmdb_synced_at: new Date().toISOString(),
  };

  if (existing) {
    await supabase.from("titles").update(fields).eq("id", existing.id);
    return { id: existing.id as string, slug: existing.slug as string };
  }

  const slug = `${slugify(details.name) || "title"}-${tmdbId}`;
  const { data, error } = await supabase
    .from("titles")
    .insert({ ...fields, slug })
    .select("id, slug")
    .single();
  if (error || !data) return { error: error?.message ?? "Could not save the title." };
  return { id: data.id as string, slug: data.slug as string };
}
