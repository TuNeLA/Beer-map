-- 0545 (lane sweepF, review13 T-41 / UX-17): LÄSK! leaves a trace in Min kväll.
-- COORDINATOR-RUN, staging first. Client: docs/js/nightlog.js (my_soft_tonight), docs/js/lask.js (ride_lask_post, unchanged).
-- What it changes:
--   my_soft_tonight() -> {vatten, lask, lask_drv}   REPLACED (same signature, owner, grants). The only change: one more key,
--       lask_drv = the caller's own LÄSK! taps as a driver tonight (public.ride_lask, 0495, olnu_night_of(now())).
--       It is NOT a drink: ride_lask is never in beers / drink_log, so never in a count, a medal or the ride rule.
--       The caller's own rows only (olnu_uid()); no position is read or returned.
-- Old client: reads vatten + lask only (the new key is ignored). New client + server without 0545: lask_drv is missing,
-- the client shows the phone's own count (LASK.tonightN).
-- Additive. Safe to run twice. CR LF safe. Needs: 0538 (soft_log, my_soft_tonight), 0495 (ride_lask), olnu_uid, olnu_night_of,
--   olnu_strip_cr (0436).
-- Check after the run (expect t, t, t):
--   select position('ride_lask' in pg_get_functiondef('public.my_soft_tonight()'::regprocedure)) > 0,
--     not has_function_privilege('anon', 'public.my_soft_tonight()', 'execute'),
--     has_function_privilege('authenticated', 'public.my_soft_tonight()', 'execute');

create or replace function public.my_soft_tonight()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := public.olnu_uid(); v_night timestamptz := public.olnu_night_of(now()); v_v int; v_l int; v_d int;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select count(*) filter (where s.kind = 'vatten')::int, count(*) filter (where s.kind = 'lask')::int into v_v, v_l
    from public.soft_log s where s.user_id = v_uid and s.night = v_night;
  select count(*)::int into v_d from public.ride_lask l where l.user_id = v_uid and l.night = v_night;
  return jsonb_build_object('vatten', coalesce(v_v, 0), 'lask', coalesce(v_l, 0), 'lask_drv', coalesce(v_d, 0));
end; $$;

revoke all on function public.my_soft_tonight() from public;
revoke all on function public.my_soft_tonight() from anon;
grant execute on function public.my_soft_tonight() to authenticated;

select public.olnu_strip_cr();
