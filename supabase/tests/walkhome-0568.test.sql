-- 0568 (lane storefinalrev): Följ mig hem: the rounded home and the timer's last place go away at the end.
-- LOCAL / CI copy only (rh_lf). One transaction, ROLLBACK at the end. Runs the migration twice (idempotent).
-- usage:
--   psql -d rh_lf -X -v ON_ERROR_STOP=1 -v mig=supabase/migrations/0568_walk_home_cleanup.sql -f supabase/tests/walkhome-0568.test.sql
-- Old code proof: make rh_pre with "sql-rehearsal.mjs --twice --pre 0568" and run this on rh_pre with -v mig=/dev/null →
--   every line not marked "guard" prints |f| and the last line is "walkhome-0568 done|f|".
-- Time: one transaction has ONE now(). Time passes by moving started_at / ends_at / created_at back.
-- Prints "name|ok|detail" lines; any "|f|" = fail. Last line: "walkhome-0568 done|t|".
\pset format unaligned
\pset tuples_only on
BEGIN;
CREATE TEMP TABLE r (n serial, k text, ok boolean, d text);
-- W walks, F follows, S is a stranger
INSERT INTO auth.users (id, aud, role, is_anonymous) SELECT u::uuid, 'authenticated', 'authenticated', true FROM unnest(array[
  '00000000-0000-4000-8000-0000005680a1', '00000000-0000-4000-8000-0000005680b2', '00000000-0000-4000-8000-0000005680c3']) u;
INSERT INTO public.groups (id, name, code, created_by) VALUES
  ('00000000-0000-4000-8000-000000056801', 'Hemgänget', 'HMGR68', '00000000-0000-4000-8000-0000005680a1');
INSERT INTO public.group_members (group_id, user_id, display_name) VALUES
  ('00000000-0000-4000-8000-000000056801', '00000000-0000-4000-8000-0000005680a1', 'Wille'),
  ('00000000-0000-4000-8000-000000056801', '00000000-0000-4000-8000-0000005680b2', 'Fia');

CREATE OR REPLACE FUNCTION pg_temp.as_(p text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-0000005680' || p, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000005680' || p, true);
END $$;
-- a new walk of W, followed by the group; the older walks move back (8 walks / 12 h, one per 10 s)
CREATE OR REPLACE FUNCTION pg_temp.walk() RETURNS bigint LANGUAGE plpgsql AS $$
BEGIN
  UPDATE public.walks SET started_at = started_at - interval '13 hours' WHERE user_id = '00000000-0000-4000-8000-0000005680a1';
  PERFORM pg_temp.as_('a1');
  RETURN (public.walk_start(68.35149, 18.80151, '{}'::text[], array['00000000-0000-4000-8000-000000056801']::uuid[],
    '00000000-0000-4000-8000-000000056801', 68.36, 18.82, 12, 'Wille')::jsonb ->> 'id')::bigint;
END $$;
CREATE OR REPLACE FUNCTION pg_temp.gone(p bigint) RETURNS boolean LANGUAGE sql AS $$
  SELECT ended_at IS NOT NULL AND home_lat IS NULL AND home_lng IS NULL AND lat IS NULL AND lng IS NULL FROM public.walks WHERE id = p $$;
CREATE OR REPLACE FUNCTION pg_temp.row_(p bigint) RETURNS text LANGUAGE sql AS $$
  SELECT concat_ws(' ', end_reason, 'home', home_lat, home_lng, 'pos', lat, lng) FROM public.walks WHERE id = p $$;
-- what F gets for one walk
CREATE OR REPLACE FUNCTION pg_temp.seen(p bigint) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE v jsonb;
BEGIN
  PERFORM pg_temp.as_('b2');
  SELECT x INTO v FROM jsonb_array_elements(public.walk_poll()::jsonb -> 'watching') x WHERE (x ->> 'id')::bigint = p;
  RETURN v;
END $$;

-- old rows, made before the migration runs: one ended with its home, one that ran out and was never closed, one timer that got its OK
DO $$
DECLARE a bigint; b bigint;
BEGIN
  a := pg_temp.walk();
  PERFORM public.walk_timer_set(a, 20);
  UPDATE public.gw_walk_timers SET last_lat = 68.3601, last_lng = 18.8201, ok_at = now() WHERE walk_id = a;
  PERFORM public.walk_end(a, 'stop');
  b := pg_temp.walk();
  UPDATE public.walks SET ends_at = now() - interval '1 minute' WHERE id = b;
  PERFORM set_config('pn.old_a', a::text, true), set_config('pn.old_b', b::text, true);
END $$;
\i :mig
\i :mig
INSERT INTO r (k, ok, d) SELECT 'old row: an ended walk loses its home', pg_temp.gone(current_setting('pn.old_a')::bigint), pg_temp.row_(current_setting('pn.old_a')::bigint);
INSERT INTO r (k, ok, d) SELECT 'old row: a walk that ran out is closed and loses its home', pg_temp.gone(current_setting('pn.old_b')::bigint), pg_temp.row_(current_setting('pn.old_b')::bigint);
INSERT INTO r (k, ok, d) SELECT 'old row: a timer with an OK loses its last place', last_lat IS NULL AND last_lng IS NULL, concat(last_lat, ' ', last_lng)
  FROM public.gw_walk_timers WHERE walk_id = current_setting('pn.old_a')::bigint;

-- 1. a live walk: the friend sees the rounded home and the position; then "home"
DO $$
DECLARE w bigint := pg_temp.walk(); v jsonb;
BEGIN
  v := pg_temp.seen(w);
  INSERT INTO r (k, ok, d) VALUES ('guard: live walk: the friend gets the home with 3 decimals and the position',
    (v ->> 'home_lat')::numeric = 68.351 AND (v ->> 'home_lng')::numeric = 18.802 AND (v ->> 'lat')::numeric = 68.36, v::text);
  PERFORM pg_temp.as_('a1');
  UPDATE public.walks SET pos_at = now() - interval '5 seconds' WHERE id = w;
  PERFORM public.walk_ping(w, 68.355, 18.81, 9);
  v := pg_temp.seen(w);
  INSERT INTO r (k, ok, d) VALUES ('guard: a ping keeps the home of a live walk', (v ->> 'home_lat')::numeric = 68.351 AND (v ->> 'lat')::numeric = 68.355, v::text);
  PERFORM pg_temp.as_('a1');
  v := public.walk_end(w, 'home', '✅ {n} ä hemma! 🏠')::jsonb;
  INSERT INTO r (k, ok, d) VALUES ('guard: walk_end answers home + the group + the message',
    v ->> 'end_reason' = 'home' AND v ->> 'live' = 'false' AND v ->> 'msg_id' IS NOT NULL AND v ->> 'group_id' = '00000000-0000-4000-8000-000000056801', v::text);
  INSERT INTO r (k, ok, d) VALUES ('end "home": the home and the position are gone', pg_temp.gone(w), pg_temp.row_(w));
  v := pg_temp.seen(w);
  INSERT INTO r (k, ok, d) VALUES ('guard: the friend still gets the "home" news for 15 min (name + reason)', v ->> 'end_reason' = 'home' AND v ->> 'live' = 'false' AND v ->> 'name' = 'Wille', v::text);
  INSERT INTO r (k, ok, d) VALUES ('after the end the friend gets no home', v ->> 'home_lat' IS NULL AND v ->> 'home_lng' IS NULL AND v ->> 'lat' IS NULL, v::text);
END $$;

-- 2. stop · replaced by a new walk · 2 hours passed (the sweep in any walk RPC of any user)
DO $$
DECLARE w bigint; x bigint;
BEGIN
  w := pg_temp.walk(); PERFORM public.walk_end(w, 'stop');
  INSERT INTO r (k, ok, d) VALUES ('end "stop": gone', pg_temp.gone(w), pg_temp.row_(w));
  w := pg_temp.walk(); x := pg_temp.walk();
  INSERT INTO r (k, ok, d) VALUES ('end "replaced": gone', pg_temp.gone(w), pg_temp.row_(w));
  INSERT INTO r (k, ok, d) SELECT 'guard: the new walk is live and has its home', ended_at IS NULL AND home_lat = 68.351, pg_temp.row_(x) FROM public.walks WHERE id = x;
  UPDATE public.walks SET ends_at = now() - interval '1 second' WHERE id = x;
  PERFORM pg_temp.as_('c3'); PERFORM public.walk_poll();
  INSERT INTO r (k, ok, d) SELECT 'end "timeout": gone', pg_temp.gone(x) AND end_reason = 'timeout', pg_temp.row_(x) FROM public.walks WHERE id = x;
END $$;

-- 3. the timer: the last place is there for an alert with no answer, and goes away with OK or after 24 h
DO $$
DECLARE w bigint := pg_temp.walk(); v jsonb;
BEGIN
  PERFORM public.walk_timer_set(w, 20);
  UPDATE public.gw_walk_timers SET due_at = now() - interval '2 minutes', reminded_at = now() - interval '1 minute' WHERE walk_id = w;
  PERFORM pg_temp.as_('b2');
  SELECT x INTO v FROM jsonb_array_elements(public.walk_timer_tick()::jsonb -> 'alerts') x WHERE (x ->> 'walk_id')::bigint = w;
  INSERT INTO r (k, ok, d) VALUES ('guard: alert: the friend gets the last place', (v ->> 'last_lat')::numeric = 68.36 AND v ->> 'alert_at' IS NOT NULL, v::text);
  UPDATE public.walks SET ends_at = now() - interval '1 second' WHERE id = w;
  PERFORM public.walk_poll();
  SELECT x INTO v FROM jsonb_array_elements(public.walk_timer_tick()::jsonb -> 'alerts') x WHERE (x ->> 'walk_id')::bigint = w;
  INSERT INTO r (k, ok, d) VALUES ('guard: the walk ran out, no answer: the last place is still there', (v ->> 'last_lat')::numeric = 68.36, v::text);
  UPDATE public.gw_walk_timers SET created_at = now() - interval '25 hours' WHERE walk_id = w;
  PERFORM public.walk_poll();
  INSERT INTO r (k, ok, d) SELECT 'no answer: the last place is gone after 24 h', last_lat IS NULL AND last_lng IS NULL, concat(last_lat, ' ', last_lng) FROM public.gw_walk_timers WHERE walk_id = w;
  w := pg_temp.walk(); PERFORM public.walk_timer_set(w, 20);
  PERFORM pg_temp.as_('b2'); PERFORM public.walk_timer_tick();
  INSERT INTO r (k, ok, d) SELECT 'guard: a running timer has a last place', last_lat = 68.36, concat(last_lat, ' ', last_lng) FROM public.gw_walk_timers WHERE walk_id = w;
  PERFORM pg_temp.as_('a1'); PERFORM public.walk_timer_ok(w);
  INSERT INTO r (k, ok, d) SELECT 'OK: the last place is gone', last_lat IS NULL AND last_lng IS NULL AND ok_at IS NOT NULL, concat(last_lat, ' ', last_lng) FROM public.gw_walk_timers WHERE walk_id = w;
END $$;

INSERT INTO r (k, ok, d) SELECT 'guard: the app roles cannot call the internal functions',
  NOT bool_or(has_function_privilege(x.rol, p.oid, 'execute')), string_agg(p.proname || '/' || x.rol, ' ') FILTER (WHERE has_function_privilege(x.rol, p.oid, 'execute'))
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace AND n.nspname = 'public', (VALUES ('anon'), ('authenticated')) x(rol)
 WHERE p.proname IN ('olnu_walk_sweep', 'olnu_walk_end_clear_tg', 'olnu_gw_walk_clear_tg');
SELECT k, ok, left(d, 240) FROM r ORDER BY n;
SELECT 'walkhome-0568 done', bool_and(ok) AND count(*) = 19, count(*) FROM r;
ROLLBACK;
