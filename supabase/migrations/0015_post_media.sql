-- =====================================================================
-- 0015 — Richer posts: multiple images + an unfurled link preview.
-- Posts RLS from 0008 already covers these columns. Apply after
-- 0014_post_article.sql.
-- =====================================================================

alter table public.posts
  add column if not exists image_urls       text[],   -- up to 4; image_url kept for legacy single
  add column if not exists link_url         text,
  add column if not exists link_title       text,
  add column if not exists link_description text,
  add column if not exists link_image       text;
