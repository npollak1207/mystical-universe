-- =====================================================================
-- 0006 — Studio pro: per-article SEO fields + revision history.
-- Apply after 0005_studio.sql.
-- =====================================================================

-- ---------------------------------------------------------------------
-- SEO overrides. When null, the app falls back to dek / hero image.
-- ---------------------------------------------------------------------
alter table public.articles
  add column if not exists meta_description text,
  add column if not exists og_image_url     text;

-- ---------------------------------------------------------------------
-- Revision history — one snapshot per explicit save, newest first.
-- ---------------------------------------------------------------------
create table if not exists public.article_revisions (
  id         uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles (id) on delete cascade,
  editor_id  uuid references public.profiles (id) on delete set null,
  title      text not null,
  dek        text,
  body       text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists article_revisions_article_idx
  on public.article_revisions (article_id, created_at desc);

-- ---------------------------------------------------------------------
-- RLS — revisions can contain unpublished content, so they are
-- staff-only (no public read). Authors see their own articles' history;
-- admins see everything.
-- ---------------------------------------------------------------------
alter table public.article_revisions enable row level security;

drop policy if exists "staff read revisions" on public.article_revisions;
create policy "staff read revisions" on public.article_revisions for select
  using (
    public.is_staff()
    and exists (
      select 1 from public.articles a
      where a.id = article_revisions.article_id
        and (a.author_id = auth.uid() or public.current_user_role() = 'admin')
    )
  );

drop policy if exists "staff write revisions" on public.article_revisions;
create policy "staff write revisions" on public.article_revisions for insert
  with check (public.is_staff() and editor_id = auth.uid());
