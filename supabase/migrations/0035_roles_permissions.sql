-- Custom server roles (colored, optional MU auto-unlock by watched title),
-- member assignments, and per-channel role gates. All cross-table visibility
-- checks go through SECURITY DEFINER helpers so the channels/messages SELECT
-- policies never recurse (see 0030).

create table if not exists public.server_roles (
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.servers (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 50),
  color text,
  position int not null default 0,
  unlock_title_id uuid references public.titles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists server_roles_server_idx on public.server_roles (server_id);

create table if not exists public.member_roles (
  server_id uuid not null references public.servers (id) on delete cascade,
  role_id   uuid not null references public.server_roles (id) on delete cascade,
  user_id   uuid not null references public.profiles (id) on delete cascade,
  primary key (role_id, user_id)
);
create index if not exists member_roles_user_idx on public.member_roles (server_id, user_id);

create table if not exists public.channel_role_gates (
  channel_id uuid not null references public.channels (id) on delete cascade,
  role_id    uuid not null references public.server_roles (id) on delete cascade,
  primary key (channel_id, role_id)
);

-- Can the current user view a (possibly) role-gated channel? No gates → yes.
-- Otherwise they need one of the gating roles, OR the MU auto-role: a gating
-- role tied to a title they've watched. SECURITY DEFINER → bypasses the gate
-- tables' RLS, so the channels policy can't recurse.
create or replace function public.can_view_gated_channel(cid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select
    not exists (select 1 from public.channel_role_gates g where g.channel_id = cid)
    or exists (
      select 1 from public.channel_role_gates g
      join public.member_roles mr on mr.role_id = g.role_id and mr.user_id = auth.uid()
      where g.channel_id = cid
    )
    or exists (
      select 1 from public.channel_role_gates g
      join public.server_roles r on r.id = g.role_id
      join public.title_watch tw on tw.title_id = r.unlock_title_id and tw.user_id = auth.uid()
      where g.channel_id = cid and r.unlock_title_id is not null
    );
$$;

-- Extend channel visibility with role gating (managers always bypass).
drop policy if exists "channels readable" on public.channels;
create policy "channels readable" on public.channels for select using (
  (public.is_server_member(server_id) or exists (select 1 from public.servers s where s.id = server_id and s.is_public))
  and (is_private = false or public.can_manage_server(server_id) or public.is_channel_member(id))
  and (public.can_manage_server(server_id) or public.can_view_gated_channel(id))
);

-- Messages follow the same gate.
drop policy if exists "channel msgs readable" on public.channel_messages;
create policy "channel msgs readable" on public.channel_messages for select using (
  exists (
    select 1 from public.channels c
    where c.id = channel_id
      and (public.is_server_member(c.server_id) or exists (select 1 from public.servers s where s.id = c.server_id and s.is_public))
      and (c.is_private = false or public.can_manage_server(c.server_id) or public.is_channel_member(c.id))
      and (public.can_manage_server(c.server_id) or public.can_view_gated_channel(c.id))
  )
);

-- RLS for the new tables.
alter table public.server_roles enable row level security;
create policy "roles readable" on public.server_roles for select using (
  public.is_server_member(server_id) or exists (select 1 from public.servers s where s.id = server_id and s.is_public)
);
create policy "manage roles" on public.server_roles for all
  using (public.can_manage_server(server_id)) with check (public.can_manage_server(server_id));

alter table public.member_roles enable row level security;
create policy "member roles readable" on public.member_roles for select using (
  public.is_server_member(server_id) or exists (select 1 from public.servers s where s.id = server_id and s.is_public)
);
create policy "manage member roles" on public.member_roles for all
  using (public.can_manage_server(server_id)) with check (public.can_manage_server(server_id));

alter table public.channel_role_gates enable row level security;
create policy "gates readable" on public.channel_role_gates for select using (
  public.can_manage_server((select c.server_id from public.channels c where c.id = channel_id))
);
create policy "manage gates" on public.channel_role_gates for all
  using (public.can_manage_server((select c.server_id from public.channels c where c.id = channel_id)))
  with check (public.can_manage_server((select c.server_id from public.channels c where c.id = channel_id)));
