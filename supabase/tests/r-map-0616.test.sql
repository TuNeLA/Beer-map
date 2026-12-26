-- 0616 (lane r-map, R-32): Följ mig hem starts without a saved home. LOCAL / CI copy only. One transaction, ROLLBACK at the end.
-- usage: psql -d rh_lf -X -v ON_ERROR_STOP=1 -v mig=supabase/migrations/0616_walk_without_home.sql -f supabase/tests/r-map-0616.test.sql
-- Old code proof: a database without 0616 and -v mig=/dev/null: the lines without "guard" print |f|.
-- Prints "name|ok|detail"; any "|f|" = fail. Last line: "r-map-0616 done|t|".
\pset format unaligned
\pset tuples_only on
BEGIN;
\i :mig
\i :mig
CREATE TEMP TABLE r (n serial, k text, ok boolean, d text);
INSERT INTO auth.users (id, aud, role, is_anonymous) SELECT u::uuid, 'authenticated', 'authenticated', true FROM unnest(array['00000000-0000-4000-8000-0000006160a1', '00000000-0000-4000-8000-0000006160b2']) u;
INSERT INTO public.groups (id, name, code, created_by) VALUES ('00000000-0000-4000-8000-000000061601', 'Hemgänget', 'HMGR67', '00000000-0000-4000-8000-0000006160a1');
INSERT INTO public.group_members (group_id, user_id, display_name) VALUES ('00000000-0000-4000-8000-000000061601', '00000000-0000-4000-8000-0000006160a1', 'Wille'), ('00000000-0000-4000-8000-000000061601', '00000000-0000-4000-8000-0000006160b2', 'Fia');
CREATE OR REPLACE FUNCTION pg_temp.as_(p text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-0000006160' || p, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000006160' || p, true);
END $$;
-- start a walk of Wille; returns the id, or the error text
CREATE OR REPLACE FUNCTION pg_temp.go(a float8, b float8) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  UPDATE public.walks SET started_at = started_at - interval '13 hours' WHERE user_id = '00000000-0000-4000-8000-0000006160a1';
  PERFORM pg_temp.as_('a1');
  RETURN public.walk_start(a, b, '{}'::text[], array['00000000-0000-4000-8000-000000061601']::uuid[], '00000000-0000-4000-8000-000000061601', 68.36, 18.82, 12, 'Wille')::jsonb ->> 'id';
EXCEPTION WHEN OTHERS THEN RETURN sqlerrm;
END $$;
CREATE TEMP TABLE w AS SELECT pg_temp.go(null, null) AS id;
INSERT INTO r (k, ok, d) SELECT 'a walk starts without a home', id ~ '^[0-9]+$', id FROM w;
INSERT INTO r (k, ok, d) SELECT 'no home point and no start distance on the row', count(*) = 1 AND bool_and(home_lat IS NULL AND home_lng IS NULL AND start_dist IS NULL AND lat IS NOT NULL), count(*)::text
  FROM public.walks WHERE id::text = (SELECT id FROM w);
SELECT pg_temp.as_('b2');
INSERT INTO r (k, ok, d) SELECT 'Fia sees the live walk, with a position and no home',
  coalesce((SELECT bool_and(x ->> 'live' = 'true' AND x ->> 'lat' IS NOT NULL AND x ->> 'home_lat' IS NULL) FROM jsonb_array_elements(p -> 'watching') x), false), p ->> 'watching' FROM (SELECT public.walk_poll()::jsonb p) q;
SELECT pg_temp.as_('a1');
INSERT INTO r (k, ok, d) SELECT 'the walker ends it with Hemma', e ->> 'end_reason' = 'home', e::text
  FROM (SELECT CASE WHEN id ~ '^[0-9]+$' THEN public.walk_end(id::bigint, 'home')::jsonb END e FROM w) q;
INSERT INTO r (k, ok, d) SELECT 'guard: half a home is an error', x = 'invalid_home', x FROM (SELECT pg_temp.go(60.1, null) x) q;
INSERT INTO r (k, ok, d) SELECT 'guard: a home out of range is an error', x = 'invalid_home', x FROM (SELECT pg_temp.go(99, 15) x) q;
CREATE TEMP TABLE w2 AS SELECT pg_temp.go(68.35149, 18.80151) AS id;
INSERT INTO r (k, ok, d) SELECT 'guard: with a home it is rounded and has a distance', count(*) = 1 AND bool_and(home_lat = 68.351 AND home_lng = 18.802 AND start_dist > 0), count(*)::text
  FROM w2 q JOIN public.walks x ON x.id::text = q.id;
INSERT INTO r (k, ok, d) SELECT 'guard: anon may not run it', NOT has_function_privilege('anon', 'public.walk_start(double precision, double precision, text[], uuid[], uuid, double precision, double precision, double precision, text)', 'execute'), '';
SELECT k || '|' || CASE WHEN ok THEN 't' ELSE 'f' END || '|' || coalesce(left(d, 160), '') FROM r ORDER BY n;
SELECT 'r-map-0616 done|' || CASE WHEN bool_and(coalesce(ok, false)) THEN 't' ELSE 'f' END || '|' FROM r;
ROLLBACK;
