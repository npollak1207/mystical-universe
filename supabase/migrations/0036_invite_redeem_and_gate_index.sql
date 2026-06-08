-- Atomic invite redemption + a missing index for role-gated channels.

-- Redeem an invite atomically. The old path read `uses`, checked it against
-- `max_uses` in app code, then incremented separately — a TOCTOU race that let
-- concurrent redemptions exceed `max_uses`. This locks the invite row
-- (`for update`) so the check-and-increment is serialized, re-validates expiry
-- and uses under the lock, adds the member, and bumps `uses`. Returns a jsonb
-- of `{ slug }` on success or `{ error }` ('invalid' | 'expired' | 'used').
-- SECURITY DEFINER + service-role-only: callers already hold the service key.
create or replace function public.redeem_server_invite(p_code text, p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invite public.server_invites;
  v_slug text;
begin
  select * into v_invite from public.server_invites where code = p_code for update;
  if not found then
    return jsonb_build_object('error', 'invalid');
  end if;
  if v_invite.expires_at is not null and v_invite.expires_at < now() then
    return jsonb_build_object('error', 'expired');
  end if;

  select slug into v_slug from public.servers where id = v_invite.server_id;

  -- Already a member → idempotent success; don't consume another use.
  if exists (
    select 1 from public.server_members
    where server_id = v_invite.server_id and user_id = p_user
  ) then
    return jsonb_build_object('slug', v_slug);
  end if;

  if v_invite.max_uses is not null and v_invite.uses >= v_invite.max_uses then
    return jsonb_build_object('error', 'used');
  end if;

  insert into public.server_members (server_id, user_id, role, via_code)
  values (v_invite.server_id, p_user, 'member', p_code)
  on conflict (server_id, user_id) do nothing;

  update public.server_invites set uses = uses + 1 where code = p_code;

  return jsonb_build_object('slug', v_slug);
end;
$$;

-- Only trusted server code (service role) should redeem on a user's behalf.
revoke all on function public.redeem_server_invite(text, uuid) from public, anon, authenticated;

-- channel_role_gates is filtered by channel_id in the gate RLS policies and in
-- can_view_gated_channel(); without this index those are seq scans.
create index if not exists channel_role_gates_channel_idx
  on public.channel_role_gates (channel_id);
