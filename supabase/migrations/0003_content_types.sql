-- =====================================================================
-- 0003 — Content types (reviews, listicles), Title/Collection entities,
--        comment threading + upvotes + cached counts.
-- Apply after 0002_search_engagement.sql.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Article kinds + review fields
-- ---------------------------------------------------------------------
do $$ begin
  create type public.article_kind as enum ('standard', 'review', 'list');
exception when duplicate_object then null; end $$;

alter table public.articles
  add column if not exists kind            public.article_kind not null default 'standard',
  add column if not exists review_score    numeric(3,1),   -- 0.0–10.0
  add column if not exists review_verdict  text,
  add column if not exists pros            text[],
  add column if not exists cons            text[],
  add column if not exists where_to_watch  text,
  add column if not exists comment_count   int not null default 0,
  add column if not exists title_id        uuid;

-- parent_id may already exist (0001); add defensively for threaded comments.
alter table public.comments
  add column if not exists parent_id uuid references public.comments (id) on delete cascade;

-- ---------------------------------------------------------------------
-- Titles — movie/show entities that articles can be tagged to
-- ---------------------------------------------------------------------
do $$ begin
  create type public.title_kind as enum ('movie', 'tv', 'other');
exception when duplicate_object then null; end $$;

create table if not exists public.titles (
  id                 uuid primary key default gen_random_uuid(),
  slug               text unique not null,
  name               text not null,
  kind               public.title_kind not null default 'movie',
  synopsis           text,
  poster_url         text,
  release_date       date,
  trailer_youtube_id text,
  where_to_watch     text,
  created_at         timestamptz not null default now()
);

do $$ begin
  alter table public.articles
    add constraint articles_title_id_fkey
    foreign key (title_id) references public.titles (id) on delete set null;
exception when duplicate_object then null; end $$;

create index if not exists articles_title_id_idx on public.articles (title_id);

-- ---------------------------------------------------------------------
-- Collections (StoryHubs) — editorial groupings of articles
-- ---------------------------------------------------------------------
create table if not exists public.collections (
  id              uuid primary key default gen_random_uuid(),
  slug            text unique not null,
  name            text not null,
  description     text,
  cover_image_url text,
  sort_order      int not null default 0,
  created_at      timestamptz not null default now()
);

create table if not exists public.article_collections (
  article_id    uuid not null references public.articles (id) on delete cascade,
  collection_id uuid not null references public.collections (id) on delete cascade,
  primary key (article_id, collection_id)
);

-- ---------------------------------------------------------------------
-- Comment upvotes
-- ---------------------------------------------------------------------
create table if not exists public.comment_votes (
  comment_id uuid not null references public.comments (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);

-- ---------------------------------------------------------------------
-- Cached comment_count on articles (kept in sync by trigger)
-- ---------------------------------------------------------------------
create or replace function public.sync_comment_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (tg_op = 'INSERT') then
    update public.articles set comment_count = comment_count + 1 where id = new.article_id;
  elsif (tg_op = 'DELETE') then
    update public.articles set comment_count = greatest(0, comment_count - 1) where id = old.article_id;
  end if;
  return null;
end $$;

drop trigger if exists comments_count_trg on public.comments;
create trigger comments_count_trg
  after insert or delete on public.comments
  for each row execute function public.sync_comment_count();

-- Backfill existing counts.
update public.articles a
set comment_count = (select count(*) from public.comments c where c.article_id = a.id);

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.titles              enable row level security;
alter table public.collections         enable row level security;
alter table public.article_collections enable row level security;
alter table public.comment_votes       enable row level security;

create policy "titles are public"
  on public.titles for select using (true);
create policy "staff manage titles"
  on public.titles for all using (public.is_staff()) with check (public.is_staff());

create policy "collections are public"
  on public.collections for select using (true);
create policy "staff manage collections"
  on public.collections for all using (public.is_staff()) with check (public.is_staff());

create policy "article_collections are public"
  on public.article_collections for select using (true);
create policy "staff manage article_collections"
  on public.article_collections for all using (public.is_staff()) with check (public.is_staff());

create policy "comment votes are public"
  on public.comment_votes for select using (true);
create policy "users add own vote"
  on public.comment_votes for insert with check (auth.uid() = user_id);
create policy "users remove own vote"
  on public.comment_votes for delete using (auth.uid() = user_id);
