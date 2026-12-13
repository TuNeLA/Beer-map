-- 0541 (lane nights2, logs2 item 4): max 1 "ute" push per user per night (push_kind_take), the digest max once per
-- 7 days (push_digest_take), the in-app list shows 7 days (my_ntf_feed). LOCAL / CI copy only (rh_lf). One transaction,
-- ROLLBACK at the end. Runs the migration twice (idempotent).
-- usage:
--   psql -d rh_lf -X -v ON_ERROR_STOP=1 -v mig=supabase/migrations/0541_push_nights.sql -f supabase/tests/pushnights-0541.test.sql
-- Old code proof: -v mig=/dev/null → the script stops at push_kind_take (function does not exist), and the 3-day-old
-- feed row line prints |f| with the 0390 my_ntf_feed (48 h).
-- Prints "name|ok|detail" lines; any "|f|" = fail. Last line: "pushnights-0541 done|t|".
\pset format unaligned
\pset tuples_only on
BEGIN;
CREATE TEMP TABLE r (k text, ok boolean, d text);
GRANT ALL ON r TO PUBLIC;
CREATE OR REPLACE FUNCTION pg_temp.as_user(p uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p::text, true);
END $$;
CREATE OR REPLACE FUNCTION pg_temp.err(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN EXECUTE p_sql; RETURN 'no error'; EXCEPTION WHEN others THEN RETURN sqlerrm; END $$;
-- the 0390 list first (old code: 48 h), then the migration twice
INSERT INTO auth.users (id, aud, role, is_anonymous) VALUES ('00000000-0000-4000-8000-000000000541', 'authenticated', 'authenticated', true);
INSERT INTO public.ntf_feed (user_id, kind, title, body, url, why, created_at) VALUES
  ('00000000-0000-4000-8000-000000000541', 'ute', 'Oskar är ute', 'kl 21:04', '/', 'cap', now() - interval '3 days'),
  ('00000000-0000-4000-8000-000000000541', 'digest', 'Lisa checkade in', 'kl 22:10', '/', 'week', now() - interval '1 hour'),
  ('00000000-0000-4000-8000-000000000541', 'ute', 'Gammal', '', '/', 'cap', now() - interval '9 days');
\i :mig
\i :mig

-- 1. ute: the 1st push tonight is ok, the 2nd is not; a duplicate uid in one call counts once; a new night starts again
CREATE TEMP TABLE k1 AS SELECT * FROM public.push_kind_take(ARRAY['00000000-0000-4000-8000-00000000a001', '00000000-0000-4000-8000-00000000a001', '00000000-0000-4000-8000-00000000a002']::uuid[], 'ute', 1);
INSERT INTO r SELECT '1st ute push tonight = ok (2 users, a duplicate counts once)', count(*) = 2 AND bool_and(ok), string_agg(uid::text || '=' || ok, ',') FROM k1;
CREATE TEMP TABLE k2 AS SELECT * FROM public.push_kind_take(ARRAY['00000000-0000-4000-8000-00000000a001']::uuid[], 'ute', 1);
INSERT INTO r SELECT '2nd ute push the same night = not ok', count(*) = 1 AND NOT bool_or(ok), string_agg(uid::text || '=' || ok, ',') FROM k2;
INSERT INTO r SELECT 'the other kinds have their own count', (SELECT ok FROM public.push_kind_take(ARRAY['00000000-0000-4000-8000-00000000a001']::uuid[], 'kaos', 1)), '';
UPDATE public.push_kind_night SET night = night - interval '1 day' WHERE user_id = '00000000-0000-4000-8000-00000000a001';
INSERT INTO r SELECT 'next night: the 1st ute push is ok again', (SELECT ok FROM public.push_kind_take(ARRAY['00000000-0000-4000-8000-00000000a001']::uuid[], 'ute', 1)), '';
INSERT INTO r SELECT 'p_max 2 lets two through', (SELECT bool_and(ok) FROM public.push_kind_take(ARRAY['00000000-0000-4000-8000-00000000a003']::uuid[], 'ute', 2))
  AND (SELECT bool_and(ok) FROM public.push_kind_take(ARRAY['00000000-0000-4000-8000-00000000a003']::uuid[], 'ute', 2))
  AND NOT (SELECT bool_or(ok) FROM public.push_kind_take(ARRAY['00000000-0000-4000-8000-00000000a003']::uuid[], 'ute', 2)), '';
INSERT INTO r SELECT 'a bad kind = invalid_kind', pg_temp.err('select * from public.push_kind_take(array[]::uuid[], ''Ute!'', 1)') ~ 'invalid_kind', '';
INSERT INTO r SELECT 'empty / null list = no rows, no error', (SELECT count(*) FROM public.push_kind_take(ARRAY[]::uuid[], 'ute', 1)) = 0
  AND (SELECT count(*) FROM public.push_kind_take(NULL, 'ute', 1)) = 0, '';

-- 2. digest: once per 7 days
INSERT INTO r SELECT '1st digest = ok', (SELECT ok FROM public.push_digest_take(ARRAY['00000000-0000-4000-8000-00000000b001']::uuid[], 7)), '';
UPDATE public.push_digest_week SET last_at = last_at - interval '2 days' WHERE user_id = '00000000-0000-4000-8000-00000000b001';
INSERT INTO r SELECT 'a 2nd digest 2 days later = not ok', NOT (SELECT ok FROM public.push_digest_take(ARRAY['00000000-0000-4000-8000-00000000b001']::uuid[], 7)), '';
INSERT INTO r SELECT 'held = 1 (the lines went to the list)', held = 1, held::text FROM public.push_digest_week WHERE user_id = '00000000-0000-4000-8000-00000000b001';
UPDATE public.push_digest_week SET last_at = last_at - interval '6 days' WHERE user_id = '00000000-0000-4000-8000-00000000b001';
INSERT INTO r SELECT 'after 8 days = ok again', (SELECT ok FROM public.push_digest_take(ARRAY['00000000-0000-4000-8000-00000000b001']::uuid[], 7)), '';

-- 3. the in-app list: 7 days (the 3-day-old capped notice shows; 9 days does not), seen marks them
SELECT pg_temp.as_user('00000000-0000-4000-8000-000000000541') \g /dev/null
INSERT INTO r SELECT 'my_ntf_feed shows the 3-day-old capped notice + the new one, not the 9-day-old',
  jsonb_array_length(j -> 'items') = 2 AND (j -> 'items' -> 1 ->> 'title') = 'Oskar är ute' AND (j -> 'items' -> 0 ->> 'why') = 'week', j::text
  FROM (SELECT public.my_ntf_feed() j) x;
INSERT INTO r SELECT 'ntf_feed_seen marks the 2 rows of 7 days', (j ->> 'n')::int = 2, j::text FROM (SELECT public.ntf_feed_seen() j) x;
INSERT INTO r SELECT 'my_ntf_feed: seen = true after', (SELECT bool_and((e ->> 'seen')::boolean) FROM jsonb_array_elements(public.my_ntf_feed() -> 'items') e), '';
RESET ROLE;

-- 4. grants
INSERT INTO r SELECT 'grants: service only for the take functions; the list for authenticated; no table access',
  NOT has_function_privilege('authenticated', 'public.push_kind_take(uuid[], text, integer)', 'execute')
  AND NOT has_function_privilege('anon', 'public.push_kind_take(uuid[], text, integer)', 'execute')
  AND NOT has_function_privilege('authenticated', 'public.push_digest_take(uuid[], integer)', 'execute')
  AND has_function_privilege('service_role', 'public.push_digest_take(uuid[], integer)', 'execute')
  AND has_function_privilege('authenticated', 'public.my_ntf_feed()', 'execute') AND NOT has_function_privilege('anon', 'public.my_ntf_feed()', 'execute')
  AND has_function_privilege('authenticated', 'public.ntf_feed_seen()', 'execute')
  AND NOT has_table_privilege('authenticated', 'public.push_kind_night', 'select') AND NOT has_table_privilege('anon', 'public.push_digest_week', 'insert'), '';

SELECT k, ok, d FROM r;
SELECT 'pushnights-0541 done', bool_and(ok) AND count(*) = 15, count(*)::text FROM r;
ROLLBACK;
