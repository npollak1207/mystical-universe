-- =====================================================================
-- 0008 — Social posts: the Twitter/Facebook-style status layer.
--   posts (text + optional attached title + image), replies (parent_id),
--   reposts/quotes (repost_of), and likes. Apply after 0007_social_ugc.sql.
-- =====================================================================

create table if not exists public.posts (
  id           uuid primary key default gen_random_uuid(),
  author_id    uuid not null references public.profiles (id) on delete cascade,
  body         text not null default '' check (char_length(body) <= 5000),
  title_id     uuid references public.titles (id) on delete set null,
  image_url    text,
  parent_id    uuid references public.posts (id) on delete cascade,   -- reply
  repost_of    uuid references public.posts (id) on delete cascade,   -- repost/quote
  like_count   int not null default 0,
  reply_count  int not null default 0,
  repost_count int not null default 0,
  created_at   timestamptz not null default now(),
  -- A post must say something: body, an attached title, an image, or be a repost.
  check (char_length(body) > 0 or title_id is not null or image_url is not null or repost_of is not null)
);
create index if not exists posts_author_idx  on public.posts (author_id, created_at desc);
create index if not exists posts_parent_idx  on public.posts (parent_id, created_at);
create index if not exists posts_title_idx   on public.posts (title_id, created_at desc);
create index if not exists posts_created_idx on public.posts (created_at desc);

create table if not exists public.post_likes (
  post_id    uuid not null references public.posts (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

-- ---------------------------------------------------------------------
-- Cached counts kept in sync by triggers (mirrors sync_comment_count).
-- ---------------------------------------------------------------------
create or replace function public.sync_post_like_count()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (tg_op = 'INSERT') then
    update public.posts set like_count = like_count + 1 where id = new.post_id;
  elsif (tg_op = 'DELETE') then
    update public.posts set like_count = greatest(0, like_count - 1) where id = old.post_id;
  end if;
  return null;
end $$;
drop trigger if exists post_likes_count_trg on public.post_likes;
create trigger post_likes_count_trg
  after insert or delete on public.post_likes
  for each row execute function public.sync_post_like_count();

create or replace function public.sync_post_thread_counts()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (tg_op = 'INSERT') then
    if new.parent_id is not null then
      update public.posts set reply_count = reply_count + 1 where id = new.parent_id;
    end if;
    if new.repost_of is not null then
      update public.posts set repost_count = repost_count + 1 where id = new.repost_of;
    end if;
  elsif (tg_op = 'DELETE') then
    if old.parent_id is not null then
      update public.posts set reply_count = greatest(0, reply_count - 1) where id = old.parent_id;
    end if;
    if old.repost_of is not null then
      update public.posts set repost_count = greatest(0, repost_count - 1) where id = old.repost_of;
    end if;
  end if;
  return null;
end $$;
drop trigger if exists posts_thread_counts_trg on public.posts;
create trigger posts_thread_counts_trg
  after insert or delete on public.posts
  for each row execute function public.sync_post_thread_counts();

-- ---------------------------------------------------------------------
-- Notifications: let a notification point at a post (reply/like/mention).
-- ---------------------------------------------------------------------
alter table public.notifications
  add column if not exists post_id uuid references public.posts (id) on delete cascade;

-- ---------------------------------------------------------------------
-- RLS — posts + likes are world-readable; authors manage their own.
-- ---------------------------------------------------------------------
alter table public.posts      enable row level security;
alter table public.post_likes enable row level security;

drop policy if exists "posts are public" on public.posts;
create policy "posts are public" on public.posts for select using (true);
drop policy if exists "users create own posts" on public.posts;
create policy "users create own posts" on public.posts for insert with check (auth.uid() = author_id);
drop policy if exists "authors update own posts" on public.posts;
create policy "authors update own posts" on public.posts for update
  using (auth.uid() = author_id) with check (auth.uid() = author_id);
drop policy if exists "authors delete own posts" on public.posts;
create policy "authors delete own posts" on public.posts for delete
  using (auth.uid() = author_id or public.current_user_role() = 'admin');

drop policy if exists "post likes are public" on public.post_likes;
create policy "post likes are public" on public.post_likes for select using (true);
drop policy if exists "users add own post like" on public.post_likes;
create policy "users add own post like" on public.post_likes for insert with check (auth.uid() = user_id);
drop policy if exists "users remove own post like" on public.post_likes;
create policy "users remove own post like" on public.post_likes for delete using (auth.uid() = user_id);
