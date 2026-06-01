-- =====================================================================
-- The Mystical Universe — initial schema
-- Run this in the Supabase SQL editor (or `supabase db push`) once you
-- have created your project. It is idempotent enough to read top-to-bottom.
-- =====================================================================

-- ----- Enums --------------------------------------------------------------
create type public.user_role as enum ('reader', 'author', 'admin');
create type public.article_status as enum ('draft', 'published');
create type public.article_source as enum ('manual', 'youtube');

-- ----- profiles -----------------------------------------------------------
-- One row per auth.users row, created automatically by a trigger below.
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  username     text unique not null,
  display_name text not null,
  avatar_url   text,
  bio          text,
  role         public.user_role not null default 'reader',
  created_at   timestamptz not null default now()
);

-- ----- categories ---------------------------------------------------------
create table public.categories (
  id           uuid primary key default gen_random_uuid(),
  slug         text unique not null,
  name         text not null,
  description  text,
  accent_color text not null default '#a78bfa',
  sort_order   int not null default 0,
  created_at   timestamptz not null default now()
);

-- ----- tags ---------------------------------------------------------------
create table public.tags (
  id   uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null
);

-- ----- articles -----------------------------------------------------------
create table public.articles (
  id               uuid primary key default gen_random_uuid(),
  slug             text unique not null,
  title            text not null,
  dek              text,                       -- subtitle / standfirst
  body             text not null default '',   -- markdown
  hero_image_url   text,
  category_id      uuid references public.categories (id) on delete set null,
  author_id        uuid not null references public.profiles (id) on delete cascade,
  status           public.article_status not null default 'draft',
  source           public.article_source not null default 'manual',
  youtube_video_id text,                        -- set for imported videos
  featured         boolean not null default false,
  view_count       bigint not null default 0,
  reading_minutes  int not null default 3,
  published_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index articles_status_published_idx
  on public.articles (status, published_at desc);
create index articles_category_idx on public.articles (category_id);
create index articles_author_idx on public.articles (author_id);
-- Prevent importing the same video twice.
create unique index articles_youtube_video_id_key
  on public.articles (youtube_video_id) where youtube_video_id is not null;

-- ----- article_tags (join) ------------------------------------------------
create table public.article_tags (
  article_id uuid not null references public.articles (id) on delete cascade,
  tag_id     uuid not null references public.tags (id) on delete cascade,
  primary key (article_id, tag_id)
);

-- ----- comments (threaded) ------------------------------------------------
create table public.comments (
  id         uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles (id) on delete cascade,
  author_id  uuid not null references public.profiles (id) on delete cascade,
  parent_id  uuid references public.comments (id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index comments_article_idx on public.comments (article_id, created_at);

-- ----- bookmarks ----------------------------------------------------------
create table public.bookmarks (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  article_id uuid not null references public.articles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, article_id)
);

-- =====================================================================
-- Helpers
-- =====================================================================

-- Role lookup used inside policies. SECURITY DEFINER so it can read the
-- profiles table without tripping RLS recursion.
create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select role in ('author', 'admin') from public.profiles where id = auth.uid()),
    false
  );
$$;

-- Auto-create a profile when a new auth user signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base_username text;
  final_username text;
  suffix int := 0;
begin
  base_username := lower(regexp_replace(
    coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)),
    '[^a-z0-9_]', '', 'g'
  ));
  if base_username = '' then
    base_username := 'seeker';
  end if;

  final_username := base_username;
  while exists (select 1 from public.profiles where username = final_username) loop
    suffix := suffix + 1;
    final_username := base_username || suffix::text;
  end loop;

  insert into public.profiles (id, username, display_name, avatar_url)
  values (
    new.id,
    final_username,
    coalesce(new.raw_user_meta_data->>'display_name', final_username),
    new.raw_user_meta_data->>'avatar_url'
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep articles.updated_at fresh.
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger articles_touch_updated_at
  before update on public.articles
  for each row execute function public.touch_updated_at();

-- Atomic view-count increment (called from the article page).
create or replace function public.increment_article_views(article_slug text)
returns void
language sql
security definer
set search_path = public
as $$
  update public.articles
     set view_count = view_count + 1
   where slug = article_slug and status = 'published';
$$;

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.profiles     enable row level security;
alter table public.categories   enable row level security;
alter table public.tags         enable row level security;
alter table public.articles     enable row level security;
alter table public.article_tags enable row level security;
alter table public.comments     enable row level security;
alter table public.bookmarks    enable row level security;

-- profiles: world-readable, self-editable.
create policy "profiles are public"
  on public.profiles for select using (true);
create policy "users update own profile"
  on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

-- categories / tags: world-readable, staff-managed.
create policy "categories are public"
  on public.categories for select using (true);
create policy "staff manage categories"
  on public.categories for all using (public.is_staff()) with check (public.is_staff());

create policy "tags are public"
  on public.tags for select using (true);
create policy "staff manage tags"
  on public.tags for all using (public.is_staff()) with check (public.is_staff());

-- articles: published are public; authors see/manage their own; admins manage all.
create policy "published articles are public"
  on public.articles for select
  using (status = 'published' or author_id = auth.uid() or public.current_user_role() = 'admin');
create policy "staff create articles"
  on public.articles for insert
  with check (public.is_staff() and author_id = auth.uid());
create policy "authors update own articles"
  on public.articles for update
  using (author_id = auth.uid() or public.current_user_role() = 'admin')
  with check (author_id = auth.uid() or public.current_user_role() = 'admin');
create policy "authors delete own articles"
  on public.articles for delete
  using (author_id = auth.uid() or public.current_user_role() = 'admin');

-- article_tags: readable with the article; writable by staff.
create policy "article_tags are public"
  on public.article_tags for select using (true);
create policy "staff manage article_tags"
  on public.article_tags for all using (public.is_staff()) with check (public.is_staff());

-- comments: anyone can read; authenticated users post their own; owners + admins delete.
create policy "comments are public"
  on public.comments for select using (true);
create policy "authenticated users comment"
  on public.comments for insert
  with check (auth.uid() = author_id);
create policy "owners delete comments"
  on public.comments for delete
  using (author_id = auth.uid() or public.current_user_role() = 'admin');

-- bookmarks: strictly per-user.
create policy "users read own bookmarks"
  on public.bookmarks for select using (auth.uid() = user_id);
create policy "users add own bookmarks"
  on public.bookmarks for insert with check (auth.uid() = user_id);
create policy "users remove own bookmarks"
  on public.bookmarks for delete using (auth.uid() = user_id);

-- =====================================================================
-- Storage: media bucket for hero images + avatars
-- =====================================================================
insert into storage.buckets (id, name, public)
values ('media', 'media', true)
on conflict (id) do nothing;

create policy "media is publicly readable"
  on storage.objects for select
  using (bucket_id = 'media');
create policy "staff upload media"
  on storage.objects for insert
  with check (bucket_id = 'media' and public.is_staff());
create policy "staff update media"
  on storage.objects for update
  using (bucket_id = 'media' and public.is_staff());
create policy "staff delete media"
  on storage.objects for delete
  using (bucket_id = 'media' and public.is_staff());
