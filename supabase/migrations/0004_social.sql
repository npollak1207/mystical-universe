-- =====================================================================
-- 0004 — Social layer: profile identity, follows, article reactions,
--        comment editing/moderation, notifications, karma, and a
--        time-windowed view-stats rollup for "trending this week".
-- Apply after 0003_content_types.sql. Written to be re-runnable.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Profiles: richer identity + cached karma score.
-- `links` holds an array of { label, url } objects for social links.
-- ---------------------------------------------------------------------
alter table public.profiles
  add column if not exists banner_url text,
  add column if not exists links      jsonb not null default '[]'::jsonb,
  add column if not exists karma       int   not null default 0;

-- ---------------------------------------------------------------------
-- Article reactions — lightweight emoji reactions (distinct from saves).
-- One row per (article, user, kind); a user may pick multiple kinds.
-- ---------------------------------------------------------------------
do $$ begin
  create type public.reaction_kind as enum ('like', 'love', 'mind_blown', 'scared', 'fire');
exception when duplicate_object then null; end $$;

create table if not exists public.reactions (
  article_id uuid not null references public.articles (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  kind       public.reaction_kind not null,
  created_at timestamptz not null default now(),
  primary key (article_id, user_id, kind)
);
create index if not exists reactions_article_idx on public.reactions (article_id);

-- ---------------------------------------------------------------------
-- Follows — polymorphic: a user follows another user, a category, a
-- title (movie/show watchlist), or a tag. target_id is not FK-constrained
-- because it points at different tables depending on target_type.
-- ---------------------------------------------------------------------
do $$ begin
  create type public.follow_target as enum ('user', 'category', 'title', 'tag');
exception when duplicate_object then null; end $$;

create table if not exists public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  target_type public.follow_target not null,
  target_id   uuid not null,
  created_at  timestamptz not null default now(),
  primary key (follower_id, target_type, target_id)
);
create index if not exists follows_target_idx on public.follows (target_type, target_id);

-- ---------------------------------------------------------------------
-- Comments: editing + soft-moderation.
-- ---------------------------------------------------------------------
alter table public.comments
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists edited     boolean not null default false,
  add column if not exists hidden     boolean not null default false;

-- ---------------------------------------------------------------------
-- Comment reports — readers flag comments; staff resolve them.
-- ---------------------------------------------------------------------
do $$ begin
  create type public.report_status as enum ('open', 'resolved', 'dismissed');
exception when duplicate_object then null; end $$;

create table if not exists public.comment_reports (
  id          uuid primary key default gen_random_uuid(),
  comment_id  uuid not null references public.comments (id) on delete cascade,
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reason      text not null check (char_length(reason) between 1 and 500),
  status      public.report_status not null default 'open',
  created_at  timestamptz not null default now(),
  unique (comment_id, reporter_id)
);
create index if not exists comment_reports_status_idx on public.comment_reports (status, created_at desc);

-- ---------------------------------------------------------------------
-- Notifications — reply / mention / reaction / comment-vote / follow.
-- ---------------------------------------------------------------------
do $$ begin
  create type public.notification_kind as enum ('reply', 'mention', 'reaction', 'comment_vote', 'follow');
exception when duplicate_object then null; end $$;

create table if not exists public.notifications (
  id           uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  actor_id     uuid not null references public.profiles (id) on delete cascade,
  kind         public.notification_kind not null,
  article_id   uuid references public.articles (id) on delete cascade,
  comment_id   uuid references public.comments (id) on delete cascade,
  read_at      timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists notifications_recipient_idx
  on public.notifications (recipient_id, created_at desc);

-- ---------------------------------------------------------------------
-- View stats rollup — a per-day counter so we can rank "trending this
-- week" instead of all-time. The existing increment RPC now also bumps
-- today's bucket.
-- ---------------------------------------------------------------------
create table if not exists public.article_view_stats (
  article_id uuid not null references public.articles (id) on delete cascade,
  day        date not null default current_date,
  views      int  not null default 0,
  primary key (article_id, day)
);
create index if not exists article_view_stats_day_idx on public.article_view_stats (day);

create or replace function public.increment_article_views(article_slug text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  aid uuid;
begin
  update public.articles
     set view_count = view_count + 1
   where slug = article_slug and status = 'published'
   returning id into aid;

  if aid is not null then
    insert into public.article_view_stats (article_id, day, views)
    values (aid, current_date, 1)
    on conflict (article_id, day)
      do update set views = public.article_view_stats.views + 1;
  end if;
end;
$$;

-- Top articles by views over the last `window_days` days.
create or replace function public.trending_articles(window_days int default 7, max_rows int default 5)
returns setof public.articles
language sql
stable
security definer
set search_path = public
as $$
  select a.*
  from public.articles a
  join (
    select article_id, sum(views) as v
    from public.article_view_stats
    where day >= current_date - (window_days - 1)
    group by article_id
  ) s on s.article_id = a.id
  where a.status = 'published'
  order by s.v desc, a.published_at desc
  limit max_rows;
$$;

-- ---------------------------------------------------------------------
-- Karma — cached reputation on profiles, kept in sync by triggers.
--   +2 when one of your comments is upvoted, +1 when one of your
--   articles is reacted to. Mirror-decrements on removal.
-- ---------------------------------------------------------------------
create or replace function public.adjust_karma(target uuid, delta int)
returns void language sql security definer set search_path = public as $$
  update public.profiles set karma = greatest(0, karma + delta) where id = target;
$$;

create or replace function public.karma_on_comment_vote()
returns trigger language plpgsql security definer set search_path = public as $$
declare author uuid;
begin
  if (tg_op = 'INSERT') then
    select author_id into author from public.comments where id = new.comment_id;
    perform public.adjust_karma(author, 2);
  elsif (tg_op = 'DELETE') then
    select author_id into author from public.comments where id = old.comment_id;
    perform public.adjust_karma(author, -2);
  end if;
  return null;
end $$;

drop trigger if exists comment_vote_karma_trg on public.comment_votes;
create trigger comment_vote_karma_trg
  after insert or delete on public.comment_votes
  for each row execute function public.karma_on_comment_vote();

create or replace function public.karma_on_reaction()
returns trigger language plpgsql security definer set search_path = public as $$
declare author uuid;
begin
  if (tg_op = 'INSERT') then
    select author_id into author from public.articles where id = new.article_id;
    perform public.adjust_karma(author, 1);
  elsif (tg_op = 'DELETE') then
    select author_id into author from public.articles where id = old.article_id;
    perform public.adjust_karma(author, -1);
  end if;
  return null;
end $$;

drop trigger if exists reaction_karma_trg on public.reactions;
create trigger reaction_karma_trg
  after insert or delete on public.reactions
  for each row execute function public.karma_on_reaction();

-- Keep comments.updated_at fresh on edit (reuse touch helper from 0001).
drop trigger if exists comments_touch_updated_at on public.comments;
create trigger comments_touch_updated_at
  before update on public.comments
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.reactions          enable row level security;
alter table public.follows            enable row level security;
alter table public.comment_reports    enable row level security;
alter table public.notifications      enable row level security;
alter table public.article_view_stats enable row level security;

-- reactions: counts are public; users manage their own.
drop policy if exists "reactions are public" on public.reactions;
create policy "reactions are public" on public.reactions for select using (true);
drop policy if exists "users add own reaction" on public.reactions;
create policy "users add own reaction" on public.reactions for insert with check (auth.uid() = user_id);
drop policy if exists "users remove own reaction" on public.reactions;
create policy "users remove own reaction" on public.reactions for delete using (auth.uid() = user_id);

-- follows: public (so we can show follower counts); users manage their own.
drop policy if exists "follows are public" on public.follows;
create policy "follows are public" on public.follows for select using (true);
drop policy if exists "users add own follow" on public.follows;
create policy "users add own follow" on public.follows for insert with check (auth.uid() = follower_id);
drop policy if exists "users remove own follow" on public.follows;
create policy "users remove own follow" on public.follows for delete using (auth.uid() = follower_id);

-- comment edits: owners may update their own comment body; admins anything.
drop policy if exists "owners update comments" on public.comments;
create policy "owners update comments"
  on public.comments for update
  using (author_id = auth.uid() or public.current_user_role() = 'admin')
  with check (author_id = auth.uid() or public.current_user_role() = 'admin');

-- comment_reports: reporters create their own; staff read & resolve.
drop policy if exists "users file reports" on public.comment_reports;
create policy "users file reports" on public.comment_reports for insert with check (auth.uid() = reporter_id);
drop policy if exists "staff read reports" on public.comment_reports;
create policy "staff read reports" on public.comment_reports for select using (public.is_staff());
drop policy if exists "staff resolve reports" on public.comment_reports;
create policy "staff resolve reports" on public.comment_reports for update using (public.is_staff()) with check (public.is_staff());

-- notifications: strictly private to the recipient.
drop policy if exists "users read own notifications" on public.notifications;
create policy "users read own notifications" on public.notifications for select using (auth.uid() = recipient_id);
drop policy if exists "users update own notifications" on public.notifications;
create policy "users update own notifications" on public.notifications for update using (auth.uid() = recipient_id) with check (auth.uid() = recipient_id);
-- Inserts are performed by trusted server code (service role / definer paths);
-- allow authenticated actors to create notifications for others.
drop policy if exists "actors create notifications" on public.notifications;
create policy "actors create notifications" on public.notifications for insert with check (auth.uid() = actor_id);

-- view stats: world-readable (drives the public trending rail); writes go
-- only through the SECURITY DEFINER RPC, so no insert/update policy needed.
drop policy if exists "view stats are public" on public.article_view_stats;
create policy "view stats are public" on public.article_view_stats for select using (true);

-- ---------------------------------------------------------------------
-- Storage: let any signed-in user upload their own avatar/banner under
-- the `avatars/` prefix (staff retain full media access from 0001).
-- ---------------------------------------------------------------------
drop policy if exists "users upload own avatar" on storage.objects;
create policy "users upload own avatar"
  on storage.objects for insert
  with check (
    bucket_id = 'media'
    and (storage.foldername(name))[1] = 'avatars'
    and auth.uid() is not null
  );
drop policy if exists "users update own avatar" on storage.objects;
create policy "users update own avatar"
  on storage.objects for update
  using (
    bucket_id = 'media'
    and (storage.foldername(name))[1] = 'avatars'
    and auth.uid() is not null
  );

-- ---------------------------------------------------------------------
-- Realtime: stream comment changes so discussions update live. Guarded so
-- re-running the migration (or an already-published table) doesn't error.
-- ---------------------------------------------------------------------
do $$ begin
  alter publication supabase_realtime add table public.comments;
exception when duplicate_object then null; when undefined_object then null; end $$;
