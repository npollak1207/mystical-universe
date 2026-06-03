-- =====================================================================
-- 0010 — Direct messages + watch parties. Apply after 0009_social_graph.sql.
-- =====================================================================

-- ----- Direct messages (1:1 + small group) ----------------------------------
create table if not exists public.conversations (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.conversation_participants (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  last_read_at    timestamptz,
  primary key (conversation_id, user_id)
);

create table if not exists public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id       uuid not null references public.profiles (id) on delete cascade,
  body            text not null check (char_length(body) between 1 and 4000),
  created_at      timestamptz not null default now()
);
create index if not exists messages_conversation_idx on public.messages (conversation_id, created_at);

-- Helper: is the current user a participant of a conversation?
create or replace function public.is_conversation_member(conv uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.conversation_participants cp
    where cp.conversation_id = conv and cp.user_id = auth.uid()
  );
$$;

-- Bump conversation.updated_at on new message (for inbox ordering).
create or replace function public.touch_conversation()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.conversations set updated_at = now() where id = new.conversation_id;
  return null;
end $$;
drop trigger if exists messages_touch_conversation on public.messages;
create trigger messages_touch_conversation
  after insert on public.messages
  for each row execute function public.touch_conversation();

-- ----- Watch parties — scheduled live discussion rooms tied to a title ------
create table if not exists public.watch_parties (
  id           uuid primary key default gen_random_uuid(),
  title_id     uuid references public.titles (id) on delete set null,
  host_id      uuid not null references public.profiles (id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 160),
  scheduled_at timestamptz not null,
  created_at   timestamptz not null default now()
);
create index if not exists watch_parties_when_idx on public.watch_parties (scheduled_at);

create table if not exists public.watch_party_messages (
  id         uuid primary key default gen_random_uuid(),
  party_id   uuid not null references public.watch_parties (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists watch_party_messages_party_idx on public.watch_party_messages (party_id, created_at);

-- ----- RLS ------------------------------------------------------------------
alter table public.conversations             enable row level security;
alter table public.conversation_participants enable row level security;
alter table public.messages                  enable row level security;
alter table public.watch_parties             enable row level security;
alter table public.watch_party_messages      enable row level security;

-- Conversations: members only.
drop policy if exists "members read conversation" on public.conversations;
create policy "members read conversation" on public.conversations for select
  using (public.is_conversation_member(id));
drop policy if exists "users create conversation" on public.conversations;
create policy "users create conversation" on public.conversations for insert with check (true);

drop policy if exists "members read participants" on public.conversation_participants;
create policy "members read participants" on public.conversation_participants for select
  using (public.is_conversation_member(conversation_id) or user_id = auth.uid());
drop policy if exists "users join conversations" on public.conversation_participants;
create policy "users join conversations" on public.conversation_participants for insert
  with check (true);
drop policy if exists "users update own participant" on public.conversation_participants;
create policy "users update own participant" on public.conversation_participants for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "members read messages" on public.messages;
create policy "members read messages" on public.messages for select
  using (public.is_conversation_member(conversation_id));
drop policy if exists "members send messages" on public.messages;
create policy "members send messages" on public.messages for insert
  with check (sender_id = auth.uid() and public.is_conversation_member(conversation_id));

-- Watch parties: public rooms; hosts manage; signed-in users chat.
drop policy if exists "parties are public" on public.watch_parties;
create policy "parties are public" on public.watch_parties for select using (true);
drop policy if exists "users host parties" on public.watch_parties;
create policy "users host parties" on public.watch_parties for insert with check (host_id = auth.uid());
drop policy if exists "hosts manage parties" on public.watch_parties;
create policy "hosts manage parties" on public.watch_parties for all
  using (host_id = auth.uid() or public.current_user_role() = 'admin')
  with check (host_id = auth.uid() or public.current_user_role() = 'admin');

drop policy if exists "party chat is public" on public.watch_party_messages;
create policy "party chat is public" on public.watch_party_messages for select using (true);
drop policy if exists "users chat in parties" on public.watch_party_messages;
create policy "users chat in parties" on public.watch_party_messages for insert
  with check (user_id = auth.uid());
