-- Smart collections: rule-based, fully-automatic membership.
--
-- `rules` is a JSON object of the shape:
--   { "match": "all" | "any", "conditions": [ { "field": ..., "value": ... }, ... ] }
-- evaluated against each published article. The cron job
-- (/api/cron/sort-collections) plus the save-time hooks materialize the
-- public.article_collections junction from these rules, so every existing
-- read path keeps working unchanged. A collection with null/empty rules has
-- no members (membership is never assigned by hand any more).

alter table public.collections
  add column if not exists rules jsonb;

comment on column public.collections.rules is
  'Smart-collection match rules: { match:"all"|"any", conditions:[{field,value}] }. Null = no members. Materialized into article_collections by the sort-collections job.';
