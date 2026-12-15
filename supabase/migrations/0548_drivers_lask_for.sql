-- 0548 (lane sweepH, PLAN G21 / review13 T-41): the LÄSK! count of each "Jag kör ikväll" driver in a group, tonight.
-- COORDINATOR-RUN. SMALL (owner rule C28): ONE new read function, no table, no trigger, no change to an old function.
-- Client: docs/js/skjuts.js (a drawn soda glyph + the number next to the driver's name). Old server = no call result =
-- the client shows only my own count (lask.js), never an error.
-- What it returns: {v:1, drivers:[{k, n}]}. k = the same member key as drivers_for (olnu_chief_k). n = ride_lask rows of
-- this night (olnu_night_of). Only members of the group may call it (not_member). Blocked people are left out (olnu_ub_hidden),
-- the same rule as drivers_for. No position, no time: a count only.
-- The name ends with _for on purpose: docs/js/warm.js treats an unknown RPC right after a tap as a WRITE (the whole screen
-- cache goes dirty, Profil / Ikväll? then load again: inst-pw red). `_for` is in its read-like pattern.
-- Additive and idempotent (create or replace). Safe to run two times.
-- Post-check (expect t, t, f):
--   select to_regprocedure('public.drivers_lask_for(uuid)') is not null,
--          has_function_privilege('authenticated', 'public.drivers_lask_for(uuid)', 'execute'),
--          has_function_privilege('anon', 'public.drivers_lask_for(uuid)', 'execute');
create or replace function public.drivers_lask_for(p_group_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare v_uid uuid := public.olnu_uid(); v_night timestamptz := public.olnu_night_of(now()); v jsonb;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if p_group_id is null or not exists (select 1 from public.group_members m where m.group_id = p_group_id and m.user_id = v_uid) then
    raise exception 'not_member';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('k', public.olnu_chief_k(p_group_id, m.user_id),
           'n', (select count(*) from public.ride_lask l where l.user_id = m.user_id and l.night = v_night))), '[]'::jsonb)
    into v
    from public.group_members m join public.driver_status d on d.user_id = m.user_id and d.night = v_night
   where m.group_id = p_group_id and not public.olnu_ub_hidden(v_uid, m.user_id);
  return jsonb_build_object('v', 1, 'drivers', v);
end; $$;

revoke all on function public.drivers_lask_for(uuid) from public, anon;
grant execute on function public.drivers_lask_for(uuid) to authenticated;

select public.olnu_strip_cr();
