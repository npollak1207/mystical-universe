-- =====================================================================
-- 0014 — Attach an article to a post. Lets a user share an article to
-- their feed with their own commentary (quote-share). Posts policies from
-- 0008 already cover this column. Apply after 0013_article_reports.sql.
-- =====================================================================

alter table public.posts
  add column if not exists article_id uuid references public.articles (id) on delete set null;

create index if not exists posts_article_idx on public.posts (article_id, created_at desc);
