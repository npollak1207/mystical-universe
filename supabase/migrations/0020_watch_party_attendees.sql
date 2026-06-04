-- =====================================================================
-- 0020 — Watch-party RSVPs + descriptions.
--   • watch_party_attendees: who's going to a party (one row per RSVP).
--   • watch_parties.description: optional blurb for the room.
-- Apply after 0019_spotlight_earning.sql.
-- =====================================================================

alter table public.watch_parties
  add column if not exists description text check (description is null or char_length(description) <= 2000);

create table if not exists public.watch_party_attendees (
  party_id   uuid not null references public.watch_parties (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (party_id, user_id)
);
create index if not exists watch_party_attendees_party_idx on public.watch_party_attendees (party_id);

-- ----- RLS: attendee lists are public; you manage your own RSVP -------------
alter table public.watch_party_attendees enable row level security;

drop policy if exists "party attendees are public" on public.watch_party_attendees;
create policy "party attendees are public"
  on public.watch_party_attendees for select using (true);

drop policy if exists "users rsvp themselves" on public.watch_party_attendees;
create policy "users rsvp themselves"
  on public.watch_party_attendees for insert with check (auth.uid() = user_id);

drop policy if exists "users un-rsvp themselves" on public.watch_party_attendees;
create policy "users un-rsvp themselves"
  on public.watch_party_attendees for delete using (auth.uid() = user_id);
