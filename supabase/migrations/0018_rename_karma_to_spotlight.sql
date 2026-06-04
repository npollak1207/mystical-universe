-- =====================================================================
-- 0018 — Rename "karma" → "spotlight" (avoid the Reddit-associated term).
--   • profiles.karma           → profiles.spotlight
--   • adjust_karma()           → adjust_spotlight()
--   • karma_on_comment_vote()  → spotlight_on_comment_vote()
--   • karma_on_reaction()      → spotlight_on_reaction()
--   • comment_vote_karma_trg   → comment_vote_spotlight_trg
--   • reaction_karma_trg       → reaction_spotlight_trg
-- Idempotent + safe to re-run. Apply after 0017_tmdb.sql.
-- =====================================================================

-- 1) Rename the column if it still exists under the old name.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'karma'
  ) and not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'spotlight'
  ) then
    alter table public.profiles rename column karma to spotlight;
  end if;
end $$;

-- Guarantee the column exists (fresh databases).
alter table public.profiles add column if not exists spotlight int not null default 0;

-- 2) New functions (point at the renamed column).
create or replace function public.adjust_spotlight(target uuid, delta int)
returns void language sql security definer set search_path = public as $$
  update public.profiles set spotlight = greatest(0, spotlight + delta) where id = target;
$$;

create or replace function public.spotlight_on_comment_vote()
returns trigger language plpgsql security definer set search_path = public as $$
declare author uuid;
begin
  select author_id into author from public.comments
    where id = coalesce(new.comment_id, old.comment_id);
  if tg_op = 'INSERT' then
    perform public.adjust_spotlight(author, 2);
  elsif tg_op = 'DELETE' then
    perform public.adjust_spotlight(author, -2);
  end if;
  return null;
end $$;

create or replace function public.spotlight_on_reaction()
returns trigger language plpgsql security definer set search_path = public as $$
declare author uuid;
begin
  if (tg_op = 'INSERT') then
    select author_id into author from public.articles where id = new.article_id;
    perform public.adjust_spotlight(author, 1);
  elsif (tg_op = 'DELETE') then
    select author_id into author from public.articles where id = old.article_id;
    perform public.adjust_spotlight(author, -1);
  end if;
  return null;
end $$;

-- 3) Re-point triggers to the new functions.
drop trigger if exists comment_vote_karma_trg on public.comment_votes;
drop trigger if exists comment_vote_spotlight_trg on public.comment_votes;
create trigger comment_vote_spotlight_trg
  after insert or delete on public.comment_votes
  for each row execute function public.spotlight_on_comment_vote();

drop trigger if exists reaction_karma_trg on public.reactions;
drop trigger if exists reaction_spotlight_trg on public.reactions;
create trigger reaction_spotlight_trg
  after insert or delete on public.reactions
  for each row execute function public.spotlight_on_reaction();

-- 4) Drop the old functions now that nothing references them.
drop function if exists public.karma_on_comment_vote();
drop function if exists public.karma_on_reaction();
drop function if exists public.adjust_karma(uuid, int);
