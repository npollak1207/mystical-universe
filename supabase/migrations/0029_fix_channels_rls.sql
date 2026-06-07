-- Repair: channels/messages were invisible under RLS (0028 dropped the old
-- "channels readable" policy; the recreate didn't stick on the live DB, leaving
-- RLS enabled with no SELECT policy → zero rows for everyone, no error). This
-- re-asserts the helper functions and the read policies, idempotently.

-- Helper functions (security definer to avoid RLS recursion) ------------------
create or replace function public.is_server_member(sid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.server_members where server_id = sid and user_id = auth.uid());
$$;

create or replace function public.can_manage_server(sid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.server_members
    where server_id = sid and user_id = auth.uid() and role in ('owner', 'admin')
  );
$$;

-- A channel is visible if you can see the server AND (it's public, or you
-- manage the server, or you're an explicit member of a private channel).
drop policy if exists "channels readable" on public.channels;
create policy "channels readable" on public.channels for select using (
  (public.is_server_member(server_id) or exists (select 1 from public.servers s where s.id = server_id and s.is_public))
  and (
    is_private = false
    or public.can_manage_server(server_id)
    or exists (select 1 from public.channel_members cm where cm.channel_id = id and cm.user_id = auth.uid())
  )
);

-- Messages follow the same access rule as their channel.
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
