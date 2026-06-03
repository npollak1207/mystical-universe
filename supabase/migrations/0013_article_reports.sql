-- =====================================================================
-- 0013 — Article reports. Now that any user can publish articles, readers
-- can flag them and staff resolve from the moderation queue (mirrors
-- post_reports / comment_reports). Apply after 0012_open_authoring.sql.
-- =====================================================================

create table if not exists public.article_reports (
  id          uuid primary key default gen_random_uuid(),
  article_id  uuid not null references public.articles (id) on delete cascade,
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reason      text not null check (char_length(reason) between 1 and 500),
  status      public.report_status not null default 'open',
  created_at  timestamptz not null default now(),
  unique (article_id, reporter_id)
);
create index if not exists article_reports_status_idx on public.article_reports (status, created_at desc);

alter table public.article_reports enable row level security;

drop policy if exists "users file article reports" on public.article_reports;
create policy "users file article reports"
  on public.article_reports for insert with check (auth.uid() = reporter_id);

drop policy if exists "staff read article reports" on public.article_reports;
create policy "staff read article reports"
  on public.article_reports for select using (public.is_staff());

drop policy if exists "staff resolve article reports" on public.article_reports;
create policy "staff resolve article reports"
  on public.article_reports for update using (public.is_staff()) with check (public.is_staff());
