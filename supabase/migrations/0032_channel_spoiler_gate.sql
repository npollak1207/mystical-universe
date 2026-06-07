-- Spoiler-gated channels: when set on a title-bound channel, its messages stay
-- hidden until the viewer has marked that title watched (title_watch). Gating
-- is enforced in the app (DAL/page) — managers always bypass.
alter table public.channels
  add column if not exists spoiler_gated boolean not null default false;
