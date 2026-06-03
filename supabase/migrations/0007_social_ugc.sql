-- =====================================================================
-- 0007 — User-generated social content: title ratings, watched marks,
--        user lists, and comment reactions. Apply after 0006_studio_pro.sql.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Title ratings — a community ★/10 alongside the editorial review_score.
-- One rating per (user, title); upserted.
-- ---------------------------------------------------------------------
create table if not exists public.title_ratings (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  title_id   uuid not null references public.titles (id) on delete cascade,
  score      numeric(3,1) not null check (score >= 0 and score <= 10),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, title_id)
);
create index if not exists title_ratings_title_idx on public.title_ratings (title_id);

-- ---------------------------------------------------------------------
-- Watched marks — "I've seen this" (watchlist = following a title).
-- ---------------------------------------------------------------------
create table if not exists public.title_watch (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  title_id   uuid not null references public.titles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, title_id)
);
create index if not exists title_watch_title_idx on public.title_watch (title_id);

-- ---------------------------------------------------------------------
-- User lists — "My top 10 sci-fi", etc. Lists of titles, optionally public.
-- ---------------------------------------------------------------------
create table if not exists public.user_lists (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles (id) on delete cascade,
  slug        text not null,
  title       text not null check (char_length(title) between 1 and 160),
  description text,
  is_public   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (owner_id, slug)
);
create index if not exists user_lists_owner_idx on public.user_lists (owner_id, created_at desc);

create table if not exists public.user_list_items (
  list_id    uuid not null references public.user_lists (id) on delete cascade,
  title_id   uuid not null references public.titles (id) on delete cascade,
  position   int  not null default 0,
  note       text,
  created_at timestamptz not null default now(),
  primary key (list_id, title_id)
);

-- Note: "reacting" to a comment is already covered by comment upvotes
-- (comment_votes, added in 0003) — no separate comment_reactions table.

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.title_ratings     enable row level security;
alter table public.title_watch       enable row level security;
alter table public.user_lists        enable row level security;
alter table public.user_list_items   enable row level security;

-- Ratings: counts/averages are public; users manage their own.
drop policy if exists "ratings are public" on public.title_ratings;
create policy "ratings are public" on public.title_ratings for select using (true);
drop policy if exists "users upsert own rating" on public.title_ratings;
create policy "users upsert own rating" on public.title_ratings for insert with check (auth.uid() = user_id);
drop policy if exists "users change own rating" on public.title_ratings;
create policy "users change own rating" on public.title_ratings for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "users remove own rating" on public.title_ratings;
create policy "users remove own rating" on public.title_ratings for delete using (auth.uid() = user_id);

-- Watched marks: public (profile libraries); users manage their own.
drop policy if exists "watched are public" on public.title_watch;
create policy "watched are public" on public.title_watch for select using (true);
drop policy if exists "users add own watched" on public.title_watch;
create policy "users add own watched" on public.title_watch for insert with check (auth.uid() = user_id);
drop policy if exists "users remove own watched" on public.title_watch;
create policy "users remove own watched" on public.title_watch for delete using (auth.uid() = user_id);

-- Lists: public lists are world-readable; owners always see + manage their own.
drop policy if exists "public lists are readable" on public.user_lists;
create policy "public lists are readable" on public.user_lists for select using (is_public or owner_id = auth.uid());
drop policy if exists "users manage own lists" on public.user_lists;
create policy "users manage own lists" on public.user_lists for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists "list items follow list visibility" on public.user_list_items;
create policy "list items follow list visibility" on public.user_list_items for select using (
    exists (
      select 1 from public.user_lists l
      where l.id = user_list_items.list_id and (l.is_public or l.owner_id = auth.uid())
    )
  );
drop policy if exists "users manage own list items" on public.user_list_items;
create policy "users manage own list items" on public.user_list_items for all using (
    exists (select 1 from public.user_lists l where l.id = user_list_items.list_id and l.owner_id = auth.uid())
  ) with check (
    exists (select 1 from public.user_lists l where l.id = user_list_items.list_id and l.owner_id = auth.uid())
  );
