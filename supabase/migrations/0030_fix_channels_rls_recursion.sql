-- 0028's "channels readable" policy references channel_members, whose own
-- policy references channels → infinite RLS recursion → channels return zero
-- rows ("infinite recursion detected in policy for relation channels"). This
-- breaks the cycle with a SECURITY DEFINER helper that reads channel_members
-- without re-triggering its RLS (same pattern as is_server_member).

create or replace function public.is_channel_member(cid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.channel_members
    where channel_id = cid and user_id = auth.uid()
  );
$$;

drop policy if exists "channels readable" on public.channels;
create policy "channels readable" on public.channels for select using (
  (public.is_server_member(server_id) or exists (select 1 from public.servers s where s.id = server_id and s.is_public))
  and (
    is_private = false
    or public.can_manage_server(server_id)
    or public.is_channel_member(id)
  )
);

drop policy if exists "channel msgs readable" on public.channel_messages;
create policy "channel msgs readable" on public.channel_messages for select using (
  exists (
    select 1 from public.channels c
    where c.id = channel_id
      and (public.is_server_member(c.server_id) or exists (select 1 from public.servers s where s.id = c.server_id and s.is_public))
      and (
        c.is_private = false
        or public.can_manage_server(c.server_id)
        or public.is_channel_member(c.id)
      )
  )
);
