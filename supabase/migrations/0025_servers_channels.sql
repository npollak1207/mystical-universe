-- Discord-like communities: servers → channels (text/voice) → messages, with
-- roles and invites. Existing 1:1 DMs (conversations/messages) are untouched.
-- Voice channels are modelled now (kind='voice'); the LiveKit integration that
-- powers them lands in a later phase.

create type public.server_role as enum ('owner', 'admin', 'member');
create type public.channel_kind as enum ('text', 'voice');

-- ----- Servers -------------------------------------------------------------
create table if not exists public.servers (
  id          uuid primary key default gen_random_uuid(),
  slug        text unique not null,
  name        text not null check (char_length(name) between 1 and 100),
  description text,
  icon_url    text,
  owner_id    uuid not null references public.profiles (id) on delete cascade,
  is_public   boolean not null default false,
  created_at  timestamptz not null default now()
);

create table if not exists public.server_members (
  server_id uuid not null references public.servers (id) on delete cascade,
  user_id   uuid not null references public.profiles (id) on delete cascade,
  role      public.server_role not null default 'member',
  joined_at timestamptz not null default now(),
  primary key (server_id, user_id)
);
create index if not exists server_members_user_idx on public.server_members (user_id);

create table if not exists public.channel_categories (
  id        uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.servers (id) on delete cascade,
  name      text not null check (char_length(name) between 1 and 100),
  position  int not null default 0
);

create table if not exists public.channels (
  id          uuid primary key default gen_random_uuid(),
  server_id   uuid not null references public.servers (id) on delete cascade,
  category_id uuid references public.channel_categories (id) on delete set null,
  name        text not null check (char_length(name) between 1 and 100),
  kind        public.channel_kind not null default 'text',
  topic       text,
  position    int not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists channels_server_idx on public.channels (server_id, position);

create table if not exists public.channel_messages (
  id          uuid primary key default gen_random_uuid(),
  channel_id  uuid not null references public.channels (id) on delete cascade,
  sender_id   uuid not null references public.profiles (id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 4000),
  reply_to_id uuid references public.channel_messages (id) on delete set null,
  edited_at   timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists channel_messages_channel_idx on public.channel_messages (channel_id, created_at);

create table if not exists public.server_invites (
  code       text primary key,
  server_id  uuid not null references public.servers (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete cascade,
  expires_at timestamptz,
  max_uses   int,
  uses       int not null default 0,
  created_at timestamptz not null default now()
);

-- ----- Helper functions (security definer to avoid RLS recursion) ----------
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

-- ----- RLS -----------------------------------------------------------------
alter table public.servers enable row level security;
create policy "servers readable" on public.servers for select
  using (is_public or public.is_server_member(id));
create policy "create server" on public.servers for insert
  with check (owner_id = auth.uid());
create policy "manage server" on public.servers for update
  using (public.can_manage_server(id)) with check (public.can_manage_server(id));
create policy "delete server" on public.servers for delete
  using (owner_id = auth.uid());

alter table public.server_members enable row level security;
create policy "members readable" on public.server_members for select
  using (public.is_server_member(server_id)
         or exists (select 1 from public.servers s where s.id = server_id and s.is_public));
-- Self-join is only allowed for public servers; invite joins go through the
-- server action (service role) after validating the code.
create policy "join public server" on public.server_members for insert
  with check (user_id = auth.uid()
              and exists (select 1 from public.servers s where s.id = server_id and s.is_public));
create policy "manage members" on public.server_members for update
  using (public.can_manage_server(server_id)) with check (public.can_manage_server(server_id));
create policy "remove member" on public.server_members for delete
  using (user_id = auth.uid() or public.can_manage_server(server_id));

alter table public.channel_categories enable row level security;
create policy "categories readable" on public.channel_categories for select
  using (public.is_server_member(server_id)
         or exists (select 1 from public.servers s where s.id = server_id and s.is_public));
create policy "manage categories" on public.channel_categories for all
  using (public.can_manage_server(server_id)) with check (public.can_manage_server(server_id));

alter table public.channels enable row level security;
create policy "channels readable" on public.channels for select
  using (public.is_server_member(server_id)
         or exists (select 1 from public.servers s where s.id = server_id and s.is_public));
create policy "manage channels" on public.channels for all
  using (public.can_manage_server(server_id)) with check (public.can_manage_server(server_id));

alter table public.channel_messages enable row level security;
create policy "channel msgs readable" on public.channel_messages for select
  using (exists (
    select 1 from public.channels c
    where c.id = channel_id
      and (public.is_server_member(c.server_id)
           or exists (select 1 from public.servers s where s.id = c.server_id and s.is_public))
  ));
create policy "send channel msg" on public.channel_messages for insert
  with check (sender_id = auth.uid() and exists (
    select 1 from public.channels c where c.id = channel_id and public.is_server_member(c.server_id)
  ));
create policy "edit own msg" on public.channel_messages for update
  using (sender_id = auth.uid()) with check (sender_id = auth.uid());
create policy "delete channel msg" on public.channel_messages for delete
  using (sender_id = auth.uid() or exists (
    select 1 from public.channels c where c.id = channel_id and public.can_manage_server(c.server_id)
  ));

alter table public.server_invites enable row level security;
create policy "invites readable by members" on public.server_invites for select
  using (public.is_server_member(server_id));
create policy "create invite" on public.server_invites for insert
  with check (public.can_manage_server(server_id));
create policy "delete invite" on public.server_invites for delete
  using (public.can_manage_server(server_id));

-- ----- Realtime ------------------------------------------------------------
alter publication supabase_realtime add table public.channel_messages;
alter table public.channel_messages replica identity full;
