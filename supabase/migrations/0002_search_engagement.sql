-- =====================================================================
-- 0002 — Full-text search, newsletter capture, neon category default
-- Apply after 0001_init.sql.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Full-text search over articles (title + dek + body), ranked by Postgres.
-- A generated, always-current tsvector column + GIN index. Queried from
-- the app via `.textSearch('fts', term, { type: 'websearch' })`.
-- ---------------------------------------------------------------------
alter table public.articles
  add column if not exists fts tsvector
  generated always as (
    to_tsvector(
      'english',
      coalesce(title, '') || ' ' || coalesce(dek, '') || ' ' || coalesce(body, '')
    )
  ) stored;

create index if not exists articles_fts_idx on public.articles using gin (fts);

-- ---------------------------------------------------------------------
-- Newsletter subscribers. Anyone may subscribe (insert); the list is NOT
-- publicly readable (no select policy) so emails stay private. Read it
-- with the service-role key from trusted server code only.
-- ---------------------------------------------------------------------
create table if not exists public.newsletter_subscribers (
  id         uuid primary key default gen_random_uuid(),
  email      text unique not null,
  created_at timestamptz not null default now()
);

alter table public.newsletter_subscribers enable row level security;

create policy "anyone can subscribe"
  on public.newsletter_subscribers for insert
  with check (true);

-- ---------------------------------------------------------------------
-- Brand refresh: new categories default to the neon "grape" accent, and
-- existing rows still on the old cosmic-purple default are migrated.
-- ---------------------------------------------------------------------
alter table public.categories alter column accent_color set default '#6d3cf5';
update public.categories set accent_color = '#6d3cf5' where accent_color = '#a78bfa';
