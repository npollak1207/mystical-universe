-- Private channels: visible only to managers + explicitly added members.

alter table public.channels
  add column if not exists is_private boolean not null default false;

create table if not exists public.channel_members (
  channel_id uuid not null references public.channels (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (channel_id, user_id)
);

alter table public.channel_members enable row level security;
create policy "channel members readable" on public.channel_members for select
  using (exists (select 1 from public.channels c where c.id = channel_id and public.is_server_member(c.server_id)));
create policy "manage channel members" on public.channel_members for all
  using (exists (select 1 from public.channels c where c.id = channel_id and public.can_manage_server(c.server_id)))
  with check (exists (select 1 from public.channels c where c.id = channel_id and public.can_manage_server(c.server_id)));

-- A private channel is visible only if you manage the server or you're a member.
drop policy if exists "channels readable" on public.channels;
create policy "channels readable" on public.channels for select using (
  (public.is_server_member(server_id) or exists (select 1 from public.servers s where s.id = server_id and s.is_public))
  and (
    is_private = false
    or public.can_manage_server(server_id)
    or exists (select 1 from public.channel_members cm where cm.channel_id = id and cm.user_id = auth.uid())
  )
);

-- Messages in a private channel follow the same access rule.
drop policy if exists "channel msgs readable" on public.channel_messages;
create policy "channel msgs readable" on public.channel_messages for select using (
  exists (
    select 1 from public.channels c
    where c.id = channel_id
      and (public.is_server_member(c.server_id) or exists (select 1 from public.servers s where s.id = c.server_id and s.is_public))
      and (
        c.is_private = false
        or public.can_manage_server(c.server_id)
        or exists (select 1 from public.channel_members cm where cm.channel_id = c.id and cm.user_id = auth.uid())
      )
  )
);

drop policy if exists "send channel msg" on public.channel_messages;
create policy "send channel msg" on public.channel_messages for insert with check (
  sender_id = auth.uid() and exists (
    select 1 from public.channels c
    where c.id = channel_id and public.is_server_member(c.server_id)
      and (
        c.is_private = false
        or public.can_manage_server(c.server_id)
        or exists (select 1 from public.channel_members cm where cm.channel_id = c.id and cm.user_id = auth.uid())
      )
  )
);
