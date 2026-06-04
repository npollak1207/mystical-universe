import "server-only";
import type { CastMember, TitleKind } from "@/lib/database.types";

/**
 * Thin TMDB v3 client authenticated with a v4 read access token
 * (TMDB_READ_TOKEN). Server-only. Docs: https://developer.themoviedb.org
 */

const BASE = "https://api.themoviedb.org/3";
const IMG = "https://image.tmdb.org/t/p";

export type TmdbMediaType = "movie" | "tv";

/** Discovery tabs for the /titles hub. */
export type BrowseTab = "trending" | "movies" | "tv" | "top";

/** A search/discovery result, normalized across movie + tv. */
export type TmdbResult = {
  tmdbId: number;
  mediaType: TmdbMediaType;
  name: string;
  year: number | null;
  posterUrl: string | null;
  rating: number | null;
  overview: string;
};

/** Full details used to enrich an imported title. */
export type TmdbDetails = TmdbResult & {
  backdropUrl: string | null;
  runtime: number | null;
  genres: string[];
  tagline: string | null;
  cast: CastMember[];
  trailerYoutubeId: string | null;
};

export function tmdbEnabled(): boolean {
  return Boolean(process.env.TMDB_READ_TOKEN);
}

export function tmdbImage(path: string | null, size: string): string | null {
  return path ? `${IMG}/${size}${path}` : null;
}

async function tmdbFetch<T>(path: string, params: Record<string, string> = {}): Promise<T | null> {
  const token = process.env.TMDB_READ_TOKEN;
  if (!token) return null;
  const qs = new URLSearchParams({ include_adult: "false", language: "en-US", ...params });
  try {
    const res = await fetch(`${BASE}${path}?${qs}`, {
      headers: { accept: "application/json", Authorization: `Bearer ${token}` },
      // TMDB data is stable enough to cache briefly; discovery feels fresh, calls stay low.
      next: { revalidate: 3600 },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

type RawItem = {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  vote_average?: number;
  overview?: string;
};

function yearOf(s?: string): number | null {
  if (!s) return null;
  const y = Number(s.slice(0, 4));
  return Number.isFinite(y) && y > 0 ? y : null;
}

function mapResult(r: RawItem, forced?: TmdbMediaType): TmdbResult | null {
  const mediaType = (forced ?? r.media_type) as TmdbMediaType | undefined;
  if (mediaType !== "movie" && mediaType !== "tv") return null;
  return {
    tmdbId: r.id,
    mediaType,
    name: (r.title ?? r.name ?? "Untitled").trim(),
    year: yearOf(r.release_date ?? r.first_air_date),
    posterUrl: tmdbImage(r.poster_path ?? null, "w342"),
    rating: typeof r.vote_average === "number" && r.vote_average > 0 ? Math.round(r.vote_average * 10) / 10 : null,
    overview: r.overview ?? "",
  };
}

/** Multi-search across movies and TV (people filtered out). */
export async function searchTmdb(query: string): Promise<TmdbResult[]> {
  const q = query.trim();
  if (!q) return [];
  const data = await tmdbFetch<{ results: RawItem[] }>("/search/multi", { query: q });
  return (data?.results ?? [])
    .map((r) => mapResult(r))
    .filter((r): r is TmdbResult => Boolean(r))
    .slice(0, 20);
}

export async function trendingTmdb(): Promise<TmdbResult[]> {
  const data = await tmdbFetch<{ results: RawItem[] }>("/trending/all/week");
  return (data?.results ?? []).map((r) => mapResult(r)).filter((r): r is TmdbResult => Boolean(r));
}

export async function popularTmdb(kind: TmdbMediaType): Promise<TmdbResult[]> {
  const data = await tmdbFetch<{ results: RawItem[] }>(`/${kind}/popular`);
  return (data?.results ?? []).map((r) => mapResult(r, kind)).filter((r): r is TmdbResult => Boolean(r));
}

export async function topRatedTmdb(kind: TmdbMediaType): Promise<TmdbResult[]> {
  const data = await tmdbFetch<{ results: RawItem[] }>(`/${kind}/top_rated`);
  return (data?.results ?? []).map((r) => mapResult(r, kind)).filter((r): r is TmdbResult => Boolean(r));
}

/** "More like this" — TMDB's own recommendations for a title. */
export async function recommendationsTmdb(tmdbId: number, mediaType: TmdbMediaType): Promise<TmdbResult[]> {
  const data = await tmdbFetch<{ results: RawItem[] }>(`/${mediaType}/${tmdbId}/recommendations`);
  return (data?.results ?? [])
    .map((r) => mapResult(r, (r.media_type as TmdbMediaType) || mediaType))
    .filter((r): r is TmdbResult => Boolean(r))
    .slice(0, 12);
}

type RawDetails = RawItem & {
  backdrop_path?: string | null;
  runtime?: number;
  episode_run_time?: number[];
  genres?: { name: string }[];
  tagline?: string;
  credits?: { cast?: { name: string; character?: string; profile_path?: string | null }[] };
  videos?: { results?: { site: string; type: string; key: string }[] };
};

/** Full details for one title, with credits + videos appended. */
export async function detailsTmdb(tmdbId: number, mediaType: TmdbMediaType): Promise<TmdbDetails | null> {
  const data = await tmdbFetch<RawDetails>(`/${mediaType}/${tmdbId}`, {
    append_to_response: "credits,videos",
  });
  if (!data) return null;
  const base = mapResult(data, mediaType);
  if (!base) return null;

  const trailer = (data.videos?.results ?? []).find((v) => v.site === "YouTube" && v.type === "Trailer")
    ?? (data.videos?.results ?? []).find((v) => v.site === "YouTube" && v.type === "Teaser");

  const cast: CastMember[] = (data.credits?.cast ?? []).slice(0, 12).map((c) => ({
    name: c.name,
    character: c.character || null,
    profile_url: tmdbImage(c.profile_path ?? null, "w185"),
  }));

  return {
    ...base,
    posterUrl: tmdbImage(data.poster_path ?? null, "w500"),
    backdropUrl: tmdbImage(data.backdrop_path ?? null, "w1280"),
    runtime: data.runtime ?? data.episode_run_time?.[0] ?? null,
    genres: (data.genres ?? []).map((g) => g.name),
    tagline: data.tagline || null,
    cast,
    trailerYoutubeId: trailer?.key ?? null,
  };
}

/** Map a TMDB media_type to our local title_kind enum. */
export function kindFromMediaType(mt: TmdbMediaType): TitleKind {
  return mt === "tv" ? "tv" : "movie";
}

export type WatchProvider = { name: string; logoUrl: string | null };
export type TitleExtras = {
  director: string | null;
  providers: { flatrate: WatchProvider[]; rent: WatchProvider[]; buy: WatchProvider[]; link: string | null };
};

type RawProvider = { provider_name: string; logo_path?: string | null };
type RawExtras = {
  created_by?: { name: string }[];
  credits?: { crew?: { job?: string; name: string }[] };
  "watch/providers"?: {
    results?: Record<string, { link?: string; flatrate?: RawProvider[]; rent?: RawProvider[]; buy?: RawProvider[] }>;
  };
};

/**
 * Live extras for a title page: director (or TV creators) + US streaming
 * availability (JustWatch data via TMDB). Cached an hour like other reads.
 */
export async function getTitleExtras(tmdbId: number, mediaType: TmdbMediaType): Promise<TitleExtras | null> {
  const data = await tmdbFetch<RawExtras>(`/${mediaType}/${tmdbId}`, {
    append_to_response: "watch/providers,credits",
  });
  if (!data) return null;

  const director =
    mediaType === "tv"
      ? (data.created_by ?? []).map((c) => c.name).join(", ") || null
      : (data.credits?.crew ?? []).find((c) => c.job === "Director")?.name ?? null;

  const us = data["watch/providers"]?.results?.US ?? {};
  const map = (arr?: RawProvider[]): WatchProvider[] =>
    (arr ?? []).map((p) => ({ name: p.provider_name, logoUrl: tmdbImage(p.logo_path ?? null, "w45") }));

  return {
    director,
    providers: {
      flatrate: map(us.flatrate),
      rent: map(us.rent),
      buy: map(us.buy),
      link: us.link ?? null,
    },
  };
}
