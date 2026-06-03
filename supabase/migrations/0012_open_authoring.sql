-- =====================================================================
-- 0012 — Open article authoring to every signed-in user.
--   The "blog" was staff-only; now any user can write articles/reviews/
--   lists from their own account. Staff keep the curation levers
--   (featured, scheduling, SEO, moderation) in app code. RLS only needs
--   to allow users to create + tag their OWN articles.
-- Apply after 0011_realtime.sql.
-- =====================================================================

-- Articles: any authenticated user may create an article they own.
-- (update/delete for owners + admins already exist from 0001.)
drop policy if exists "staff create articles" on public.articles;
drop policy if exists "users create own articles" on public.articles;
create policy "users create own articles"
  on public.articles for insert
  with check (auth.uid() = author_id);

-- Tags: any signed-in user may create tags (shared vocabulary).
-- The existing "staff manage tags" (FOR ALL) policy remains; INSERT
-- policies are permissive (OR'd), so staff + users can both add tags.
drop policy if exists "authed users create tags" on public.tags;
create policy "authed users create tags"
  on public.tags for insert
  with check (auth.uid() is not null);

-- Article ↔ tag links: authors may manage tags on their own articles.
drop policy if exists "authors tag own articles" on public.article_tags;
create policy "authors tag own articles"
  on public.article_tags for all
  using (
    exists (select 1 from public.articles a where a.id = article_tags.article_id and a.author_id = auth.uid())
  )
  with check (
    exists (select 1 from public.articles a where a.id = article_tags.article_id and a.author_id = auth.uid())
  );
