-- 0569 (lane storefinalrev): the 30-day job also clears the exact places of old rides (pickup_reqs).
-- LOCAL / CI copy only (rh_lf). One transaction, ROLLBACK at the end. Runs the migration twice (idempotent).
-- usage:
--   psql -d rh_lf -X -v ON_ERROR_STOP=1 -v mig=supabase/migrations/0569_ride_retention.sql -f supabase/tests/ride-retention-0569.test.sql
-- Old code proof: run it on rh_pre (sql-rehearsal.mjs --twice --pre 0569) with -v mig=/dev/null → the lines "old ride ..." print |f|.
-- Prints "name|ok|detail" lines; any "|f|" = fail. Last line: "ride-retention-0569 done|t|".
\pset format unaligned
\pset tuples_only on
BEGIN;
CREATE TEMP TABLE r (n serial, k text, ok boolean, d text);
INSERT INTO auth.users (id, aud, role, is_anonymous) SELECT u::uuid, 'authenticated', 'authenticated', true FROM unnest(array[
  '00000000-0000-4000-8000-0000005690a1', '00000000-0000-4000-8000-0000005690b2']) u;
CREATE OR REPLACE FUNCTION pg_temp.ride(p_age interval, p_ends interval) RETURNS bigint LANGUAGE sql AS $$
  INSERT INTO public.pickup_reqs (user_id, kind, to_users, lat, lng, acc, pos_at, created_at, ends_at, ended_at, end_reason, v2, taken_by,
      pk_lat, pk_lng, pk_place, pk_area, dest_lat, dest_lng, dest_name, dest_area, dest_kind, drv_lat, drv_lng, drv_lat0, drv_lng0, note)
  VALUES ('00000000-0000-4000-8000-0000005690a1', 'hamta', array['00000000-0000-4000-8000-0000005690b2']::uuid[], 68.35149, 18.80151, 9,
      now() - p_age, now() - p_age, now() - p_ends, now() - p_ends, 'done', true, '00000000-0000-4000-8000-0000005690b2',
      68.35149, 18.80151, 'Testgatan 1', 'Abisko', 68.36001, 18.82002, 'Hem, Provvägen 2', 'Björkliden', 'home', 68.3, 18.7, 68.2, 18.6, 'Röd dörr')
  RETURNING id $$;
CREATE OR REPLACE FUNCTION pg_temp.clear_(p bigint) RETURNS boolean LANGUAGE sql AS $$
  SELECT num_nonnulls(lat, lng, acc, pk_lat, pk_lng, pk_place, dest_lat, dest_lng, dest_name, drv_lat, drv_lng, drv_lat0, drv_lng0, note) = 0
    FROM public.pickup_reqs WHERE id = p $$;
CREATE OR REPLACE FUNCTION pg_temp.full_(p bigint) RETURNS boolean LANGUAGE sql AS $$
  SELECT num_nonnulls(lat, lng, acc, pk_lat, pk_lng, pk_place, dest_lat, dest_lng, dest_name, drv_lat, drv_lng, drv_lat0, drv_lng0, note) = 14
    FROM public.pickup_reqs WHERE id = p $$;
\i :mig
\i :mig
DO $$
DECLARE o bigint := pg_temp.ride('31 days', '30 days 20 hours'); y bigint := pg_temp.ride('29 days', '28 days'); l bigint := pg_temp.ride('31 days', '-1 hour'); v jsonb;
BEGIN
  UPDATE public.app_store_flags SET value = 'off' WHERE key = 'retention';
  v := public.olnu_retention_run(false);
  INSERT INTO r (k, ok, d) VALUES ('flag off: nothing changes (guard)', pg_temp.full_(o) AND v ? 'skipped', v::text);
  INSERT INTO public.app_store_flags (key, value) VALUES ('retention', 'on') ON CONFLICT (key) DO UPDATE SET value = 'on';
  v := public.olnu_retention_run(false);
  INSERT INTO r (k, ok, d) VALUES
    ('old ride: every exact place, place name and the note is gone', pg_temp.clear_(o), (SELECT to_jsonb(x)::text FROM public.pickup_reqs x WHERE x.id = o)),
    ('old ride: the job counts it', (v #>> '{rows,pickup_reqs}')::int = 1, v ->> 'rows'),
    ('the row, the driver, the status and the area names stay (guard)', (SELECT taken_by IS NOT NULL AND end_reason = 'done' AND pk_area = 'Abisko' AND dest_area = 'Björkliden' AND dest_kind = 'home' FROM public.pickup_reqs WHERE id = o), ''),
    ('a ride of 29 days keeps its places (guard)', pg_temp.full_(y), ''),
    ('a ride that is still open keeps its places (guard)', pg_temp.full_(l), ''),
    ('second run changes nothing', (public.olnu_retention_run(true) #>> '{rows,pickup_reqs}')::int = 0, ''),
    ('no role of the app may call the job (guard)', NOT has_function_privilege('authenticated', 'public.olnu_retention_run(boolean)', 'execute') AND NOT has_function_privilege('anon', 'public.olnu_retention_run(boolean)', 'execute'), '');
END $$;
SELECT k || '|' || CASE WHEN ok THEN 't' ELSE 'f' END || '|' || left(coalesce(d, ''), 300) FROM r ORDER BY n;
SELECT 'ride-retention-0569 done|' || CASE WHEN bool_and(coalesce(ok, false)) THEN 't' ELSE 'f' END || '|' FROM r;
ROLLBACK;
