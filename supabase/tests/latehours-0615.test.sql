-- 0615 (I-167 R-55): late drinks count in the night but not in its hours, first, last or drinks per hour.
-- LOCAL / CI copy only (rh_lf). One transaction, ROLLBACK at the end. On 0567 alone checks 2-4 fail.
--   psql -d rh_lf -X -v ON_ERROR_STOP=1 -v mig=supabase/migrations/0615_late_hours.sql -f supabase/tests/latehours-0615.test.sql
\pset format unaligned
\pset tuples_only on
BEGIN;
\i :mig
\i :mig
INSERT INTO auth.users (id, aud, role, is_anonymous) SELECT ('00000000-0000-4000-8000-00000000615' || n)::uuid, 'authenticated', 'authenticated', true FROM generate_series(1, 5) n;
CREATE TEMP TABLE r (n serial, k text, ok boolean, d text);
CREATE TEMP TABLE v (k text primary key, j jsonb);
CREATE OR REPLACE FUNCTION pg_temp.me(n int) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-00000000615' || n, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000615' || n, true);
END $$;
CREATE OR REPLACE FUNCTION pg_temp.b(n int) RETURNS public.beers LANGUAGE sql AS $$ SELECT x FROM public.beers x WHERE x.user_id = ('00000000-0000-4000-8000-00000000615' || n)::uuid $$;
CREATE OR REPLACE FUNCTION pg_temp.try(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE t text; BEGIN EXECUTE p_sql INTO t; RETURN coalesce(t, 'null'); EXCEPTION WHEN others THEN RETURN 'ERR:' || sqlerrm; END $$;

SELECT pg_temp.me(1) \g /dev/null
SELECT public.post_beer_v2(60.15, 15.19, true, false) \g /dev/null
UPDATE public.drink_log SET at = now() - interval '3 minutes' WHERE user_id = '00000000-0000-4000-8000-000000006151';
SELECT public.add_late_drinks('00000000-0000-4000-8000-0000000000f1', 5, '{"vin":1}') \g /dev/null
INSERT INTO v SELECT 'n', public.my_night_log(null);
INSERT INTO r (k, ok, d) SELECT 'the night has 7 drinks, 6 of them late', (j #>> '{stats,drinks}')::int = 7 AND (j #>> '{stats,logged}')::int = 7 AND (j #>> '{stats,late}')::int = 6, (j -> 'stats')::text FROM v WHERE k = 'n';
INSERT INTO r (k, ok, d) SELECT 'the hours hold only the 1 real drink', (SELECT sum((e ->> 'n')::int) FROM jsonb_array_elements(j #> '{stats,hours}') e) = 1, (j #> '{stats,hours}')::text FROM v WHERE k = 'n';
INSERT INTO r (k, ok, d) SELECT 'last = the real drink', (j #>> '{stats,last_at}')::timestamptz = now() - interval '3 minutes', j #>> '{stats,last_at}' FROM v WHERE k = 'n';
INSERT INTO r (k, ok, d) SELECT 'no pace from late drinks', j #>> '{stats,per_hour}' IS NULL, j #>> '{stats,per_hour}' FROM v WHERE k = 'n';
SELECT pg_temp.me(2) \g /dev/null
SELECT public.add_late_drinks('00000000-0000-4000-8000-0000000000f2', 2, '{}', 60.15, 15.19) \g /dev/null
INSERT INTO r (k, ok, d) SELECT 'only late drinks: 2 drinks, no first, no last, no hours', (x #>> '{stats,drinks}')::int = 2 AND x #>> '{stats,first_at}' IS NULL AND x #>> '{stats,last_at}' IS NULL AND jsonb_array_length(x #> '{stats,hours}') = 0, (x -> 'stats')::text FROM (SELECT public.my_night_log(null) AS x) y;
SELECT k, ok, d FROM r ORDER BY n;
SELECT 'latehours-0615 done', bool_and(ok), '' FROM r;
ROLLBACK;
