-- Auto-sort v2: manual overrides, per-collection ordering, materialized display
-- order, and a cron dirty-flag.

-- How members are ordered for display. Materialized into article_collections.position.
alter table public.collections
  add column if not exists sort_mode text not null default 'newest';
  -- newest | oldest | top_score | most_viewed | title_az

-- Optional hard cap on members (null = unlimited). Combined with sort_mode to
-- keep e.g. "the 20 newest reviews".
alter table public.collections
  add column if not exists max_items int;

-- Materialized display order written by the sort job (ascending; pins sort
-- first). Reads simply `order by position`.
alter table public.article_collections
  add column if not exists position int not null default 0;

-- Manual overrides layered on top of the rules: force an article in (a "pin")
-- or out (an "exclusion"). The escape hatch for when rules are slightly off.
create table if not exists public.collection_overrides (
  collection_id uuid not null references public.collections (id) on delete cascade,
  article_id    uuid not null references public.articles (id) on delete cascade,
  mode          text not null check (mode in ('include', 'exclude')),
  created_at    timestamptz not null default now(),
  primary key (collection_id, article_id)
);

alter table public.collection_overrides enable row level security;

create policy "collection_overrides are public"
  on public.collection_overrides for select using (true);
create policy "staff manage collection_overrides"
  on public.collection_overrides for all
  using (public.is_staff()) with check (public.is_staff());

-- Single-row marker so the cron can skip a full reconcile when nothing changed.
create table if not exists public.collection_sort_state (
  id          boolean primary key default true check (id),
  last_run_at timestamptz
);
insert into public.collection_sort_state (id) values (true) on conflict do nothing;
