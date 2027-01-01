-- 0616 FÖLJ MIG HEM without a saved home (lane r-map, I-167 R-32, 26 Dec 2026).
-- Before: walk_start raised 'invalid_home' when the walker had no saved home, so the walk could not start at all.
-- Now: p_home_lat and p_home_lng may BOTH be null. Then the walk has no home point: home_lat, home_lng and start_dist stay null,
--   the friends see the moving pin but no line to a home, and the walker ends it with the Hemma button (or after 2 hours, as before).
-- Source: 0141 (newest definition: node scripts/sql/newest-def.mjs walk_start). Two lines changed: the home check and start_dist.
-- Same signature, so the grants stay (repeated below). Additive. Safe to run twice. Needs 0141.
-- walk_poll already sends home_lat / home_lng as null for an ended walk, and the app draws the home only when it is there.
-- Test: supabase/tests/r-map-0616.test.sql.
-- Check after the run: select position('0616' in pg_get_functiondef(oid)) > 0 from pg_proc where proname = 'walk_start';   -- t

create or replace function public.walk_start(
  p_home_lat double precision, p_home_lng double precision,
  p_keys text[] default '{}', p_group_ids uuid[] default '{}', p_group_id uuid default null,
  p_lat double precision default null, p_lng double precision default null, p_acc double precision default null,
  p_name text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public.olnu_uid();
  v_to uuid[]; v_gid uuid := p_group_id; v_id bigint; w public.walks; v_ok boolean;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  perform public.olnu_friend_setname(v_uid, p_name);
  -- 0616: both null = no saved home (the walker taps Hemma). Only one of them, NaN or out of range = still an error.
  if (p_home_lat is null) <> (p_home_lng is null)
     or (p_home_lat is not null and (p_home_lat <> p_home_lat or p_home_lng <> p_home_lng or abs(p_home_lat) > 85 or abs(p_home_lng) > 180)) then
    raise exception 'invalid_home';
  end if;
  v_ok := p_lat is not null and p_lng is not null and p_lat = p_lat and p_lng = p_lng and abs(p_lat) <= 85 and abs(p_lng) <= 180;
  perform pg_advisory_xact_lock(hashtextextended('olnu-walk:' || v_uid::text, 0));
  if exists (select 1 from public.walks x where x.user_id = v_uid and x.started_at > now() - interval '10 seconds')
     or (select count(*) from public.walks x where x.user_id = v_uid and x.started_at > now() - interval '12 hours') >= 8 then
    raise exception 'slow_down';
  end if;
  v_to := public.olnu_inv_resolve(v_uid, p_keys, p_group_ids);
  if coalesce(array_length(v_to, 1), 0) = 0 then raise exception 'no_viewers'; end if;
  if array_length(v_to, 1) > 30 then raise exception 'too_many'; end if;
  if v_gid is null and coalesce(array_length(p_group_ids, 1), 0) = 1 then v_gid := p_group_ids[1]; end if;
  if v_gid is not null and (public.olnu_is_temp_group(v_gid)
       or not exists (select 1 from public.group_members m where m.group_id = v_gid and m.user_id = v_uid)) then
    v_gid := null;
  end if;
  perform public.olnu_walk_sweep();
  update public.walks set ended_at = now(), end_reason = 'replaced', lat = null, lng = null, acc = null
   where user_id = v_uid and ended_at is null;
  insert into public.walks (user_id, group_id, viewers, home_lat, home_lng, ends_at, lat, lng, acc, pos_at, start_dist)
  values (v_uid, v_gid, v_to, round(p_home_lat::numeric, 3)::float8, round(p_home_lng::numeric, 3)::float8,
          now() + interval '2 hours',
          case when v_ok then round(p_lat::numeric, 5)::float8 end, case when v_ok then round(p_lng::numeric, 5)::float8 end,
          case when v_ok and p_acc is not null and p_acc = p_acc then least(9999, greatest(0, round(p_acc)))::int end,
          case when v_ok then now() end,
          case when v_ok and p_home_lat is not null then least(2000000, round(public.olnu_bp_m(p_lat, p_lng, p_home_lat, p_home_lng)))::int end)
  returning * into w;
  return public.olnu_walk_mine(w);
end; $$;

revoke all on function public.walk_start(double precision, double precision, text[], uuid[], uuid, double precision, double precision, double precision, text) from public, anon;
grant execute on function public.walk_start(double precision, double precision, text[], uuid[], uuid, double precision, double precision, double precision, text) to authenticated;

select public.olnu_strip_cr();
