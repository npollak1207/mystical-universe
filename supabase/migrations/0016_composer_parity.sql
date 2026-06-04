-- =====================================================================
-- 0016 — Composer parity with X/Twitter:
--   • video posts + per-image alt text
--   • who-can-reply control (reply_scope)
--   • scheduled posts (publish_at) — visibility enforced by RLS, so no
--     background worker/cron is required: a post goes live the moment
--     publish_at <= now(). The author always sees their own scheduled posts.
--   • storage policy so any signed-in user (not just staff) can upload
--     post media under the `posts/` prefix.
-- Apply after 0015_post_media.sql.
-- =====================================================================

alter table public.posts
  add column if not exists video_url   text,
  add column if not exists image_alts  text[],   -- parallel to image_urls (alt[i] ↔ image_urls[i])
  add column if not exists reply_scope text not null default 'everyone'
    check (reply_scope in ('everyone', 'following', 'mentioned')),
  add column if not exists publish_at  timestamptz;   -- null = live now; future = scheduled

create index if not exists posts_publish_at_idx on public.posts (publish_at)
  where publish_at is not null;

-- The original 0008 content check (unnamed → auto-named "posts_check") didn't
-- know about video. Replace it with a named check that also accepts a video.
alter table public.posts drop constraint if exists posts_check;
alter table public.posts drop constraint if exists posts_has_content;
alter table public.posts add constraint posts_has_content check (
  char_length(body) > 0
  or title_id is not null
  or image_url is not null
  or video_url is not null
  or repost_of is not null
  or article_id is not null
);

-- ---------------------------------------------------------------------
-- RLS — scheduled posts are visible only to their author until their
-- publish time arrives. Everything else stays world-readable.
-- ---------------------------------------------------------------------
drop policy if exists "posts are public" on public.posts;
create policy "posts are public" on public.posts for select
  using (
    publish_at is null
    or publish_at <= now()
    or auth.uid() = author_id
  );

-- ---------------------------------------------------------------------
-- Storage — let any authenticated user upload post media (images, gifs,
-- video) under the `posts/` prefix. Mirrors the avatar policy from 0004.
-- Staff retain blanket media access from 0001.
-- ---------------------------------------------------------------------
drop policy if exists "users upload post media" on storage.objects;
create policy "users upload post media"
  on storage.objects for insert
  with check (
    bucket_id = 'media'
    and (storage.foldername(name))[1] = 'posts'
    and auth.uid() is not null
  );
