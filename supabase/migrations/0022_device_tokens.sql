-- =====================================================================
-- 0022 — APNs device tokens for iOS push notifications.
-- Each row maps a signed-in user to an Apple push token. The notify-hook
-- endpoint (driven by a Database Webhook on notifications INSERT) reads these
-- with the service role to deliver pushes. Apply after 0021_article_theme.sql.
-- =====================================================================

create table if not exists public.device_tokens (
  token      text primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  platform   text not null default 'ios',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists device_tokens_user_idx on public.device_tokens (user_id);

alter table public.device_tokens enable row level security;

-- Users manage only their own tokens. (The sender uses the service role,
-- which bypasses RLS.)
drop policy if exists "users read own device tokens" on public.device_tokens;
create policy "users read own device tokens"
  on public.device_tokens for select using (auth.uid() = user_id);

drop policy if exists "users add own device token" on public.device_tokens;
create policy "users add own device token"
  on public.device_tokens for insert with check (auth.uid() = user_id);

drop policy if exists "users update own device token" on public.device_tokens;
create policy "users update own device token"
  on public.device_tokens for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "users remove own device token" on public.device_tokens;
create policy "users remove own device token"
  on public.device_tokens for delete using (auth.uid() = user_id);
