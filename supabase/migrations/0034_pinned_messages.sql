-- Pinned channel messages. Pin/unpin is performed by server managers via the
-- admin client (checked in the server action), so no RLS change is needed.
alter table public.channel_messages
  add column if not exists pinned_at timestamptz;

create index if not exists channel_messages_pinned_idx
  on public.channel_messages (channel_id) where pinned_at is not null;
