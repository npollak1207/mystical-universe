-- Invite/creation upgrades: a per-server "primary" (permanent) invite link, and
-- tracking which invite code a member joined through (for invite analytics).
alter table public.server_invites
  add column if not exists is_primary boolean not null default false;

alter table public.server_members
  add column if not exists via_code text;

-- At most one primary invite per server.
create unique index if not exists server_invites_one_primary
  on public.server_invites (server_id) where is_primary;
