-- =====================================================================
-- 0011 — Enable Supabase Realtime for the live social features.
-- Adds tables to the `supabase_realtime` publication so postgres_changes
-- events fire to subscribed clients. Apply after 0010_messaging_parties.sql.
--
-- Live consumers (all just refresh on a change event):
--   posts                → NewPostsPill ("↑ N new posts")
--   notifications        → NotificationBell (live unread badge)
--   messages             → MessageThread (live DMs)
--   watch_party_messages → PartyChat (live watch-party chat)
--   comments             → CommentRealtime (already added in 0004)
--
-- Idempotent: skips any table already in the publication, so this is safe
-- to re-run. RLS still governs which rows each client may receive.
-- =====================================================================

do $$
declare
  t text;
  tables text[] := array['posts', 'notifications', 'messages', 'watch_party_messages'];
begin
  -- The publication is created by Supabase; create it defensively just in case.
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;

  foreach t in array tables loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Include full row data on UPDATE/DELETE events (not just the primary key),
-- so future payload-reading consumers get complete rows. INSERT already
-- carries the full row regardless.
alter table public.posts                replica identity full;
alter table public.notifications        replica identity full;
alter table public.messages             replica identity full;
alter table public.watch_party_messages replica identity full;
