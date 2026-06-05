-- Channel chat depth: emoji reactions + image attachments. Replies and edits
-- reuse existing columns (channel_messages.reply_to_id / edited_at).

alter table public.channel_messages
  add column if not exists image_url text;

create table if not exists public.channel_message_reactions (
  message_id uuid not null references public.channel_messages (id) on delete cascade,
  channel_id uuid not null references public.channels (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  emoji      text not null,
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);
create index if not exists channel_message_reactions_channel_idx
  on public.channel_message_reactions (channel_id);

alter table public.channel_message_reactions enable row level security;

create policy "reactions readable" on public.channel_message_reactions for select
  using (exists (
    select 1 from public.channels c
    where c.id = channel_id
      and (public.is_server_member(c.server_id)
           or exists (select 1 from public.servers s where s.id = c.server_id and s.is_public))
  ));
create policy "add own reaction" on public.channel_message_reactions for insert
  with check (user_id = auth.uid() and exists (
    select 1 from public.channels c where c.id = channel_id and public.is_server_member(c.server_id)
  ));
create policy "remove own reaction" on public.channel_message_reactions for delete
  using (user_id = auth.uid());

alter publication supabase_realtime add table public.channel_message_reactions;
alter table public.channel_message_reactions replica identity full;
