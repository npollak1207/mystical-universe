-- Title Channels: a channel can be bound to a movie/TV title. The channel
-- header then shows the title's poster, year, community rating, and watched/
-- rate controls — Discord-style channels, but about a title. Nullable, so
-- ordinary channels are unaffected.
alter table public.channels
  add column if not exists title_id uuid references public.titles (id) on delete set null;

create index if not exists channels_title_idx on public.channels (title_id) where title_id is not null;
