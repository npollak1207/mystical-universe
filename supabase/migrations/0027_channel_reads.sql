-- Per-channel read state for unread badges.
create table if not exists public.channel_reads (
  channel_id   uuid not null references public.channels (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (channel_id, user_id)
);

alter table public.channel_reads enable row level security;
create policy "own reads readable" on public.channel_reads for select using (user_id = auth.uid());
create policy "upsert own reads" on public.channel_reads for insert with check (user_id = auth.uid());
create policy "update own reads" on public.channel_reads for update using (user_id = auth.uid()) with check (user_id = auth.uid());
