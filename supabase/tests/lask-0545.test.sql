-- 0545 (lane sweepF, review13 T-41): my_soft_tonight also counts my LÄSK! taps as a driver (ride_lask), never a drink.
-- LOCAL / CI copy only (rh_lf). One transaction, ROLLBACK at the end. Runs the migration twice (idempotent).
-- usage:
--   psql -d rh_lf -X -v ON_ERROR_STOP=1 -v mig=supabase/migrations/0545_lask_in_my_night.sql -f supabase/tests/lask-0545.test.sql
-- Old code proof: -v mig=/dev/null → the 0538 function has no lask_drv key: the "lask_drv" lines print |f|.
-- Prints "name|ok|detail" lines; any "|f|" = fail. Last line: "lask-0545 done|t|".
\pset format unaligned
\pset tuples_only on
BEGIN;
\i :mig
\i :mig
INSERT INTO auth.users (id, aud, role, is_anonymous) VALUES ('00000000-0000-4000-8000-000000000545', 'authenticated', 'authenticated', true);
INSERT INTO auth.users (id, aud, role, is_anonymous) VALUES ('00000000-0000-4000-8000-000000000546', 'authenticated', 'authenticated', true);
CREATE TEMP TABLE r (k text, ok boolean, d text);
GRANT ALL ON r TO PUBLIC;
CREATE OR REPLACE FUNCTION pg_temp.as_user(p uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p::text, true);
END $$;

-- user A: no soda yet = 0; one LÄSK! as a driver; a 2nd one (60 s rule moved back); one soda from the Läsk button (soft_log)
SELECT pg_temp.as_user('00000000-0000-4000-8000-000000000545') \g /dev/null
INSERT INTO r SELECT 'start: lask_drv = 0', (j ->> 'lask_drv') = '0', j::text FROM (SELECT public.my_soft_tonight() j) x;
SELECT public.ride_lask_post(null, null) \g /dev/null
UPDATE public.ride_lask SET at = at - interval '2 minutes' WHERE user_id = '00000000-0000-4000-8000-000000000545';
SELECT public.ride_lask_post(null, null) \g /dev/null
SELECT public.post_soft('lask') \g /dev/null
INSERT INTO r SELECT 'two LÄSK! taps = lask_drv 2, the soft_log soda stays in lask', j = '{"vatten": 0, "lask": 1, "lask_drv": 2}'::jsonb, j::text
  FROM (SELECT public.my_soft_tonight() j) x;
-- a LÄSK! of an earlier night is not tonight
UPDATE public.ride_lask SET night = night - interval '1 day' WHERE id = (SELECT min(id) FROM public.ride_lask WHERE user_id = '00000000-0000-4000-8000-000000000545');
INSERT INTO r SELECT 'an older night does not count', (j ->> 'lask_drv') = '1', j::text FROM (SELECT public.my_soft_tonight() j) x;
INSERT INTO r SELECT 'LÄSK! is never a drink', NOT EXISTS (SELECT 1 FROM public.drink_log d WHERE d.user_id = '00000000-0000-4000-8000-000000000545')
  AND NOT EXISTS (SELECT 1 FROM public.beers b WHERE b.user_id = '00000000-0000-4000-8000-000000000545'), '';

-- user B sees only own numbers
SELECT pg_temp.as_user('00000000-0000-4000-8000-000000000546') \g /dev/null
INSERT INTO r SELECT 'user B: own rows only', j = '{"vatten": 0, "lask": 0, "lask_drv": 0}'::jsonb, j::text FROM (SELECT public.my_soft_tonight() j) x;

-- grants + definer rules
INSERT INTO r SELECT 'grants: anon no, authenticated yes; definer with a fixed search_path',
  NOT has_function_privilege('anon', 'public.my_soft_tonight()', 'execute') AND has_function_privilege('authenticated', 'public.my_soft_tonight()', 'execute')
  AND (SELECT p.prosecdef AND array_to_string(p.proconfig, ',') ~ 'search_path=public' FROM pg_proc p WHERE p.oid = 'public.my_soft_tonight()'::regprocedure), '';
SELECT k, ok, d FROM r;
SELECT 'lask-0545 done', NOT EXISTS (SELECT 1 FROM r WHERE NOT ok), '';
ROLLBACK;
