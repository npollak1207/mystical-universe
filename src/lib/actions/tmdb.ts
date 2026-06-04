"use server";

import { refresh } from "next/cache";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { upsertTmdbTitle, type UpsertResult } from "@/lib/tmdb-import";
import {
  searchTmdb,
  trendingTmdb,
  popularTmdb,
  topRatedTmdb,
  type TmdbMediaType,
  type TmdbResult,
  type BrowseTab,
} from "@/lib/tmdb";

/** Composer/studio search — proxied so the read token never reaches the client. */
export async function searchTmdbTitles(query: string): Promise<TmdbResult[]> {
  return searchTmdb(query);
}

/** Discovery feeds for the /titles hub tabs. */
export async function browseTmdb(tab: BrowseTab): Promise<TmdbResult[]> {
  switch (tab) {
    case "movies":
      return popularTmdb("movie");
    case "tv":
      return popularTmdb("tv");
    case "top":
      return topRatedTmdb("movie");
    case "trending":
    default:
      return trendingTmdb();
  }
}

/** Import a TMDB title and refresh caches (used from the composer + studio). */
export async function importTitle(tmdbId: number, mediaType: TmdbMediaType): Promise<UpsertResult> {
  const res = await upsertTmdbTitle(tmdbId, mediaType);
  if (!("error" in res)) refresh();
  return res;
}

/** Re-pull fresh metadata for an already-imported title. */
export async function refreshTitle(titleId: string): Promise<{ ok: boolean }> {
  const supabase = createSupabaseAdminClient();
  const { data: title } = await supabase
    .from("titles")
    .select("tmdb_id, kind")
    .eq("id", titleId)
    .maybeSingle();
  if (!title?.tmdb_id) return { ok: false };
  const mediaType: TmdbMediaType = title.kind === "tv" ? "tv" : "movie";
  const res = await upsertTmdbTitle(title.tmdb_id as number, mediaType);
  if (!("error" in res)) refresh();
  return { ok: !("error" in res) };
}
