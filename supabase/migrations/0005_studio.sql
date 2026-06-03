-- =====================================================================
-- 0005 — Studio upgrades: soft delete (trash) + scheduled publishing.
-- Apply after 0004_social.sql.
-- =====================================================================

-- ---------------------------------------------------------------------
-- New article columns
--   deleted_at   — non-null => in the trash (soft-deleted), hidden from
--                  the public site but recoverable from the studio.
--   scheduled_at — when set on a draft, a cron job flips it to published
--                  once the time arrives (see /api/cron/publish-scheduled).
-- ---------------------------------------------------------------------
alter table public.articles
  add column if not exists deleted_at   timestamptz,
  add column if not exists scheduled_at timestamptz;

-- Partial index: the studio trash view and "live" lists filter on these.
create index if not exists articles_deleted_at_idx
  on public.articles (deleted_at)
  where deleted_at is not null;

create index if not exists articles_scheduled_at_idx
  on public.articles (scheduled_at)
  where scheduled_at is not null;

-- ---------------------------------------------------------------------
-- Public-read RLS must exclude soft-deleted rows. Authors/admins still
-- see their own (incl. trashed) rows via the other branches; the studio
-- filters those explicitly. The anon/public client only matches the
-- first branch, so trashed articles never leak to the public site.
-- ---------------------------------------------------------------------
drop policy if exists "published articles are public" on public.articles;
create policy "published articles are public"
  on public.articles for select
  using (
    (status = 'published' and deleted_at is null)
    or author_id = auth.uid()
    or public.current_user_role() = 'admin'
  );

-- Storage delete/update policies for staff already exist (0001), so the
-- media library can remove orphaned uploads with the authenticated client.
