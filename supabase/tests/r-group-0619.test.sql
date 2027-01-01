-- 0619 (lane r-group, R-27): a wave to a group-mate who is not out. LOCAL / CI copy only. One transaction, ROLLBACK at the end.
-- usage: psql -d <copy> -X -v ON_ERROR_STOP=1 -v mig=supabase/migrations/0619_knuff_member.sql -f supabase/tests/r-group-0619.test.sql
-- Prints "name|ok|detail"; any "|f|" = fail. Last line: "r-group-0619 done|t|".
\pset format unaligned
\pset tuples_only on
BEGIN;
\i :mig
\i :mig
CREATE TEMP TABLE r (n serial, k text, ok boolean, d text);
INSERT INTO auth.users (id, aud, role, is_anonymous) SELECT u::uuid, 'authenticated', 'authenticated', true
  FROM unnest(array['00000000-0000-4000-8000-0000006190a1', '00000000-0000-4000-8000-0000006190a2', '00000000-0000-4000-8000-0000006190a3']) u;
INSERT INTO public.groups (id, name, code, created_by) VALUES ('00000000-0000-4000-8000-000000061901', 'Vinkgänget', 'VNKR67', '00000000-0000-4000-8000-0000006190a1');
INSERT INTO public.group_members (group_id, user_id, display_name) VALUES
  ('00000000-0000-4000-8000-000000061901', '00000000-0000-4000-8000-0000006190a1', 'Wille'),
  ('00000000-0000-4000-8000-000000061901', '00000000-0000-4000-8000-0000006190a2', 'Nisse');
CREATE OR REPLACE FUNCTION pg_temp.k(p text) RETURNS text LANGUAGE sql AS $$
  SELECT public.olnu_chief_k('00000000-0000-4000-8000-000000061901', ('00000000-0000-4000-8000-0000006190' || p)::uuid) $$;
CREATE OR REPLACE FUNCTION pg_temp.go(p_as text, p_k text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', CASE WHEN p_as = '' THEN '{}' ELSE json_build_object('sub', '00000000-0000-4000-8000-0000006190' || p_as, 'role', 'authenticated')::text END, true);
  PERFORM set_config('request.jwt.claim.sub', CASE WHEN p_as = '' THEN '' ELSE '00000000-0000-4000-8000-0000006190' || p_as END, true);
  RETURN public.knuff_member('00000000-0000-4000-8000-000000061901', p_k)::text;
EXCEPTION WHEN OTHERS THEN RETURN sqlerrm;
END $$;
INSERT INTO r (k, ok, d) SELECT 'a wave to a member who is not out', x::jsonb ->> 'ok' = 'true', x FROM pg_temp.go('a1', pg_temp.k('a2')) x;
INSERT INTO r (k, ok, d) SELECT 'the row has no pin', count(*) = 1 AND bool_and(beer_id IS NULL), count(*)::text FROM public.gw_knuffs WHERE from_uid = '00000000-0000-4000-8000-0000006190a1';
INSERT INTO r (k, ok, d) SELECT 'the 2nd wave in 30 min waits', x::jsonb ->> 'why' = 'slow_down' AND (x::jsonb ->> 'wait_s')::int BETWEEN 1 AND 1800, x FROM pg_temp.go('a1', pg_temp.k('a2')) x;
INSERT INTO r (k, ok, d) SELECT 'not to me', x = 'invalid_target', x FROM pg_temp.go('a1', pg_temp.k('a1')) x;
INSERT INTO r (k, ok, d) SELECT 'a stranger to the group gets nothing', x = 'invalid_target', x FROM pg_temp.go('a3', pg_temp.k('a2')) x;
INSERT INTO r (k, ok, d) SELECT 'a bad key', x = 'invalid_target', x FROM pg_temp.go('a1', 'zz') x;
INSERT INTO r (k, ok, d) SELECT 'no key', x = 'invalid_target', x FROM pg_temp.go('a1', null) x;
INSERT INTO r (k, ok, d) SELECT 'not signed in', x = 'not_authenticated', x FROM pg_temp.go('', 'zz') x;
SELECT set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000006190a2","role":"authenticated"}', true),
  set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000006190a2', true) \g /dev/null
INSERT INTO r (k, ok, d) SELECT 'Nisse gets it in his inbox', x LIKE '%Wille%', x FROM (SELECT public.knuff_inbox()::text AS x) q;
INSERT INTO r (k, ok, d) SELECT 'guard: anon may not run it', NOT has_function_privilege('anon', 'public.knuff_member(uuid,text)', 'execute')
  AND has_function_privilege('authenticated', 'public.knuff_member(uuid,text)', 'execute'), '';
SELECT k || '|' || CASE WHEN ok THEN 't' ELSE 'f' END || '|' || coalesce(d, '') FROM r ORDER BY n;
SELECT 'r-group-0619 done|t|';
ROLLBACK;
