-- =====================================================================
-- 0019 — Reddit-like spotlight earning.
--   • Posts now earn spotlight from likes (+1 to the post author).
--   • Self-votes/likes/reactions no longer count (no self-farming).
--   • Normalized to +1 per received upvote (comments were +2).
--   • Recomputes every profile's spotlight from scratch under the new
--     rules so existing scores (and never-counted post likes) are correct.
-- Idempotent + safe to re-run. Apply after 0018_rename_karma_to_spotlight.sql.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Comment upvotes: +1 (was +2), skip self-votes.
-- ---------------------------------------------------------------------
create or replace function public.spotlight_on_comment_vote()
returns trigger language plpgsql security definer set search_path = public as $$
declare author uuid; voter uuid;
begin
  voter := coalesce(new.user_id, old.user_id);
  select author_id into author from public.comments
    where id = coalesce(new.comment_id, old.comment_id);
  if author is null or author = voter then return null; end if;  -- gone / self-vote
  if tg_op = 'INSERT' then
    perform public.adjust_spotlight(author, 1);
  elsif tg_op = 'DELETE' then
    perform public.adjust_spotlight(author, -1);
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------------
-- Article reactions: +1, skip self-reactions.
-- ---------------------------------------------------------------------
create or replace function public.spotlight_on_reaction()
returns trigger language plpgsql security definer set search_path = public as $$
declare author uuid; reactor uuid;
begin
  reactor := coalesce(new.user_id, old.user_id);
  select author_id into author from public.articles
    where id = coalesce(new.article_id, old.article_id);
  if author is null or author = reactor then return null; end if;
  if tg_op = 'INSERT' then
    perform public.adjust_spotlight(author, 1);
  elsif tg_op = 'DELETE' then
    perform public.adjust_spotlight(author, -1);
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------------
-- NEW: post likes earn spotlight for the post author, skip self-likes.
-- ---------------------------------------------------------------------
create or replace function public.spotlight_on_post_like()
returns trigger language plpgsql security definer set search_path = public as $$
declare author uuid; liker uuid;
begin
  liker := coalesce(new.user_id, old.user_id);
  select author_id into author from public.posts
    where id = coalesce(new.post_id, old.post_id);
  if author is null or author = liker then return null; end if;
  if tg_op = 'INSERT' then
    perform public.adjust_spotlight(author, 1);
  elsif tg_op = 'DELETE' then
    perform public.adjust_spotlight(author, -1);
  end if;
  return null;
end $$;

drop trigger if exists post_like_spotlight_trg on public.post_likes;
create trigger post_like_spotlight_trg
  after insert or delete on public.post_likes
  for each row execute function public.spotlight_on_post_like();

-- ---------------------------------------------------------------------
-- Recompute everyone's spotlight under the new rules (1 point per
-- received, non-self comment upvote + post like + article reaction).
-- ---------------------------------------------------------------------
update public.profiles p set spotlight =
  coalesce((
    select count(*) from public.comment_votes cv
    join public.comments c on c.id = cv.comment_id
    where c.author_id = p.id and cv.user_id <> c.author_id
  ), 0)
  + coalesce((
    select count(*) from public.post_likes pl
    join public.posts po on po.id = pl.post_id
    where po.author_id = p.id and pl.user_id <> po.author_id
  ), 0)
  + coalesce((
    select count(*) from public.reactions r
    join public.articles a on a.id = r.article_id
    where a.author_id = p.id and r.user_id <> a.author_id
  ), 0);
