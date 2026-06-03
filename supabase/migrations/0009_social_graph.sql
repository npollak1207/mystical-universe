-- =====================================================================
-- 0009 — Social depth: polls, post safety (report/block/mute),
--        post bookmarks, edit/pin, and TV episode tagging.
-- Apply after 0008_posts.sql.
-- =====================================================================

-- ----- Posts: edit flag, pin, episode tagging -------------------------------
alter table public.posts
  add column if not exists edited  boolean not null default false,
  add column if not exists season  int,
  add column if not exists episode int;

alter table public.profiles
  add column if not exists pinned_post_id uuid references public.posts (id) on delete set null;

-- ----- Polls ----------------------------------------------------------------
-- A post is a poll when it has options. One vote per (post, user).
create table if not exists public.poll_options (
  id        uuid primary key default gen_random_uuid(),
  post_id   uuid not null references public.posts (id) on delete cascade,
  label     text not null check (char_length(label) between 1 and 80),
  position  int  not null default 0
);
create index if not exists poll_options_post_idx on public.poll_options (post_id, position);

create table if not exists public.poll_votes (
  post_id    uuid not null references public.posts (id) on delete cascade,
  option_id  uuid not null references public.poll_options (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

-- ----- Post reports (mirror comment_reports) --------------------------------
create table if not exists public.post_reports (
  id          uuid primary key default gen_random_uuid(),
  post_id     uuid not null references public.posts (id) on delete cascade,
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reason      text not null check (char_length(reason) between 1 and 500),
  status      public.report_status not null default 'open',
  created_at  timestamptz not null default now(),
  unique (post_id, reporter_id)
);
create index if not exists post_reports_status_idx on public.post_reports (status, created_at desc);

-- ----- Blocks & mutes -------------------------------------------------------
create table if not exists public.user_blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id)
);
create table if not exists public.user_mutes (
  muter_id   uuid not null references public.profiles (id) on delete cascade,
  muted_id   uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (muter_id, muted_id)
);

-- ----- Post bookmarks -------------------------------------------------------
create table if not exists public.post_bookmarks (
  post_id    uuid not null references public.posts (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

-- ----- RLS ------------------------------------------------------------------
alter table public.poll_options   enable row level security;
alter table public.poll_votes     enable row level security;
alter table public.post_reports   enable row level security;
alter table public.user_blocks    enable row level security;
alter table public.user_mutes     enable row level security;
alter table public.post_bookmarks enable row level security;

drop policy if exists "poll options are public" on public.poll_options;
create policy "poll options are public" on public.poll_options for select using (true);
drop policy if exists "post author manages options" on public.poll_options;
create policy "post author manages options" on public.poll_options for all
  using (exists (select 1 from public.posts p where p.id = poll_options.post_id and p.author_id = auth.uid()))
  with check (exists (select 1 from public.posts p where p.id = poll_options.post_id and p.author_id = auth.uid()));

drop policy if exists "poll votes are public" on public.poll_votes;
create policy "poll votes are public" on public.poll_votes for select using (true);
drop policy if exists "users cast own vote" on public.poll_votes;
create policy "users cast own vote" on public.poll_votes for insert with check (auth.uid() = user_id);
drop policy if exists "users remove own vote" on public.poll_votes;
create policy "users remove own vote" on public.poll_votes for delete using (auth.uid() = user_id);

drop policy if exists "users file post reports" on public.post_reports;
create policy "users file post reports" on public.post_reports for insert with check (auth.uid() = reporter_id);
drop policy if exists "staff read post reports" on public.post_reports;
create policy "staff read post reports" on public.post_reports for select using (public.is_staff());
drop policy if exists "staff resolve post reports" on public.post_reports;
create policy "staff resolve post reports" on public.post_reports for update using (public.is_staff()) with check (public.is_staff());

drop policy if exists "users see own blocks" on public.user_blocks;
create policy "users see own blocks" on public.user_blocks for select using (auth.uid() = blocker_id);
drop policy if exists "users add own block" on public.user_blocks;
create policy "users add own block" on public.user_blocks for insert with check (auth.uid() = blocker_id);
drop policy if exists "users remove own block" on public.user_blocks;
create policy "users remove own block" on public.user_blocks for delete using (auth.uid() = blocker_id);

drop policy if exists "users see own mutes" on public.user_mutes;
create policy "users see own mutes" on public.user_mutes for select using (auth.uid() = muter_id);
drop policy if exists "users add own mute" on public.user_mutes;
create policy "users add own mute" on public.user_mutes for insert with check (auth.uid() = muter_id);
drop policy if exists "users remove own mute" on public.user_mutes;
create policy "users remove own mute" on public.user_mutes for delete using (auth.uid() = muter_id);

drop policy if exists "users see own post bookmarks" on public.post_bookmarks;
create policy "users see own post bookmarks" on public.post_bookmarks for select using (auth.uid() = user_id);
drop policy if exists "users add own post bookmark" on public.post_bookmarks;
create policy "users add own post bookmark" on public.post_bookmarks for insert with check (auth.uid() = user_id);
drop policy if exists "users remove own post bookmark" on public.post_bookmarks;
create policy "users remove own post bookmark" on public.post_bookmarks for delete using (auth.uid() = user_id);
