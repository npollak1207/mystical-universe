-- Per-article theming: accent colour, hero style, drop cap, body width, font
-- preset. Stored as a single jsonb blob so we can add options without further
-- migrations. Defaults to {} (no overrides → the site's standard look).
alter table articles
  add column if not exists theme jsonb not null default '{}'::jsonb;
