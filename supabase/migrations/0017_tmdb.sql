-- =====================================================================
-- 0017 — TMDB enrichment for titles.
-- Titles imported from TMDB are deduped by tmdb_id and carry richer
-- metadata (backdrop, runtime, genres, rating, tagline, top cast).
-- The existing manual columns (name, kind, synopsis, poster_url,
-- release_date, trailer_youtube_id, where_to_watch) are unchanged.
-- Apply after 0016_composer_parity.sql.
-- =====================================================================

alter table public.titles
  add column if not exists tmdb_id        bigint,
  add column if not exists backdrop_url   text,
  add column if not exists runtime        int,            -- minutes (movie) / episode runtime (tv)
  add column if not exists genres         text[],
  add column if not exists tmdb_rating    numeric(3, 1),  -- 0.0–10.0
  add column if not exists tagline        text,
  add column if not exists top_cast       jsonb,          -- [{ name, character, profile_url }]
  add column if not exists tmdb_synced_at timestamptz;

-- One local title per TMDB id (dedupes imports). Partial: manual titles keep null.
create unique index if not exists titles_tmdb_id_key
  on public.titles (tmdb_id)
  where tmdb_id is not null;
