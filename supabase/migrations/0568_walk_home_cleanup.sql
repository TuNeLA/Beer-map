-- 0568 FÖLJ MIG HEM · the rounded home goes away when the walk ends (lane storefinalrev, 23 Dec 2026).
-- Before: walks.home_lat / home_lng (rounded to 3 decimals, about 100 m) stayed on the row after the walk ended, until the
--   30-day job (0210). The live position (lat / lng) was already cleared at the end (0141).
-- Now:
--   1. Trigger walks_end_clear: every UPDATE that leaves ended_at set also clears home_lat / home_lng (and lat / lng / acc).
--      One place for all ends: walk_end 'home' / 'stop', 'replaced' in walk_start, 'timeout' in olnu_walk_sweep, and a moved user_id.
--      No walk RPC is replaced: walk_start / walk_ping / walk_end / walk_poll stay as they are (0141 + the 0510 patch in walk_poll).
--   2. Trigger gw_walk_timers_clear (the optional "Hör av mig" timer, 0313): last_lat / last_lng go away when the walker said
--      OK or cancelled. An alert with NO answer keeps the last place: the friends need it.
--   3. olnu_walk_sweep (called by every walk RPC) also clears the last place of timers older than 24 h. The app shows an
--      alert for 3 h at most.
--   4. Old rows: the same clean-up once.
-- Who read the home after the end? Nobody: walk_poll sends it for 15 min more, but the app draws it only while the walk is
--   live (hemfolj.js draw); medals (0347, 0508, 0521) read end_reason only; 0517 reads lat / lng, which 0141 already clears.
-- start_dist (metres at the start) stays: it is a number, not a place.
-- UPDATE only, additive, idempotent. Needs 0141 and 0313. Test: supabase/tests/walkhome-0568.test.sql.
-- Check after the run (expect t, t, t, t):
--   select not exists (select 1 from public.walks where ended_at is not null and (home_lat is not null or home_lng is not null)),
--     not exists (select 1 from public.gw_walk_timers where last_lat is not null and (ok_at is not null or cancelled_at is not null)),
--     (select count(*) from pg_trigger where tgname in ('walks_end_clear', 'gw_walk_timers_clear') and tgenabled = 'O') = 2,
--     not has_function_privilege('authenticated', 'public.olnu_walk_sweep()', 'execute');

create or replace function public.olnu_walk_end_clear_tg()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.ended_at is not null then
    new.lat := null; new.lng := null; new.acc := null; new.home_lat := null; new.home_lng := null;
  end if;
  return new;
end; $$;
create or replace trigger walks_end_clear before update on public.walks
  for each row execute function public.olnu_walk_end_clear_tg();

create or replace function public.olnu_gw_walk_clear_tg()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.ok_at is not null or new.cancelled_at is not null then
    new.last_lat := null; new.last_lng := null;
  end if;
  return new;
end; $$;
create or replace trigger gw_walk_timers_clear before update on public.gw_walk_timers
  for each row execute function public.olnu_gw_walk_clear_tg();

-- both run from triggers only
revoke all on function public.olnu_walk_end_clear_tg(), public.olnu_gw_walk_clear_tg() from public, anon, authenticated;

create index if not exists gw_walk_timers_pos on public.gw_walk_timers (created_at) where last_lat is not null;

-- 0141 definition + the second statement. Same signature, so the grants stay (no role of the app may call it).
create or replace function public.olnu_walk_sweep()
returns void language sql security definer set search_path = public as $$
  update public.walks set ended_at = ends_at, end_reason = 'timeout', lat = null, lng = null, acc = null
   where ended_at is null and ends_at < now();
  update public.gw_walk_timers set last_lat = null, last_lng = null
   where last_lat is not null and created_at < now() - interval '24 hours';
$$;

-- old rows
select public.olnu_walk_sweep();
update public.walks set home_lat = null, home_lng = null
 where ended_at is not null and (home_lat is not null or home_lng is not null);
update public.gw_walk_timers set last_lat = null, last_lng = null
 where last_lat is not null and (ok_at is not null or cancelled_at is not null);

select public.olnu_strip_cr();
