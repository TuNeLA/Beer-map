-- 0551 (lane fixJ, owner I-157): Min kväll shows which beer each drink was (style from beer_types, library beer per drink).
-- LOCAL / CI copy only (rh_lf). One transaction, ROLLBACK at the end. Runs the migration twice (idempotent).
-- usage:
--   psql -d rh_lf -X -v ON_ERROR_STOP=1 -v mig=supabase/migrations/0551_drink_log_beer.sql -f supabase/tests/drinkbeer-0551.test.sql
-- Old code proof (run 17 Dec): a database without 0551 and -v mig=/dev/null → the 4 style/beer lines print |f| (every row
--   "-/-") and the last line is "drinkbeer-0551 done|f|".
-- Prints "name|ok|detail" lines; any "|f|" = fail. Last line: "drinkbeer-0551 done|t|".
\pset format unaligned
\pset tuples_only on
BEGIN;
\i :mig
\i :mig
INSERT INTO auth.users (id, aud, role, is_anonymous) VALUES ('00000000-0000-4000-8000-000000000551', 'authenticated', 'authenticated', true);
INSERT INTO auth.users (id, aud, role, is_anonymous) VALUES ('00000000-0000-4000-8000-000000000552', 'authenticated', 'authenticated', true);
INSERT INTO public.olnu_server_settings (key, value) VALUES ('drink_cooldown_seconds', '0')
  ON CONFLICT (key) DO UPDATE SET value = excluded.value;
CREATE TEMP TABLE r (k text, ok boolean, d text);
GRANT ALL ON r TO PUBLIC;
CREATE OR REPLACE FUNCTION pg_temp.as_user(p uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p::text, true);
END $$;
-- the beer items of tonight, in order: "type/beer" per drink ("-" = none)
CREATE OR REPLACE FUNCTION pg_temp.row_beers() RETURNS text LANGUAGE sql AS $$
  SELECT string_agg(coalesce(e.value ->> 'type', '-') || '/' || coalesce(e.value ->> 'beer', '-'), ',' ORDER BY e.ordinality)
    FROM jsonb_array_elements(public.my_night_log(null)::jsonb -> 'items') WITH ORDINALITY e WHERE e.value ->> 'kind' = 'beer';
$$;

SELECT pg_temp.as_user('00000000-0000-4000-8000-000000000551') \g /dev/null
-- beer 1: a plain style pick (lager), no library beer
SELECT public.post_beer_v2(60.15, 15.19, true, false) \g /dev/null
SELECT public.set_beer_type('lager') \g /dev/null
-- beer 2: a favourite from the strip: the style (stout) and the library beer (after the tap)
SELECT public.post_beer_v2(60.15, 15.19, true, false) \g /dev/null
SELECT public.set_beer_type('stout') \g /dev/null
SELECT public.set_beer_lib('7310070006618') \g /dev/null
-- beer 3: no pick in the strip: "my beer now" stays on (the next ÖL! is the same beer)
SELECT public.post_beer_v2(60.15, 15.19, true, false) \g /dev/null
INSERT INTO r SELECT 'each beer row has its own style and beer', pg_temp.row_beers() = 'lager/-,stout/7310070006618,-/7310070006618', pg_temp.row_beers();
-- beer 4: a plain style of another sort → the phone clears my beer (set_beer_lib null): this drink has no library beer
SELECT public.post_beer_v2(60.15, 15.19, true, false) \g /dev/null
SELECT public.set_beer_type('ipa') \g /dev/null
SELECT public.set_beer_lib(null) \g /dev/null
INSERT INTO r SELECT 'a clear only changes the newest drink', pg_temp.row_beers() = 'lager/-,stout/7310070006618,-/7310070006618,ipa/-', pg_temp.row_beers();
-- a pick later than 3 minutes after the tap does not change an older drink
UPDATE public.drink_log SET at = at - interval '10 minutes' WHERE user_id = '00000000-0000-4000-8000-000000000551';
SELECT public.set_beer_lib('7310070006618') \g /dev/null
INSERT INTO r SELECT 'a late pick does not rewrite an old drink', pg_temp.row_beers() = 'lager/-,stout/7310070006618,-/7310070006618,ipa/-', pg_temp.row_beers();
-- undo of beer 4, then a new beer 4 with its own style: the n-th beer that is not undone gets the n-th style
SELECT public.undo_beer() \g /dev/null
SELECT public.post_beer_v2(60.15, 15.19, true, false) \g /dev/null
SELECT public.set_beer_type('vete') \g /dev/null
INSERT INTO r SELECT 'after an undo the new beer gets its own style', pg_temp.row_beers() = 'lager/-,stout/7310070006618,-/7310070006618,vete/7310070006618', pg_temp.row_beers();
INSERT INTO r SELECT 'the counts are unchanged (information only)', (public.my_night_log(null)::jsonb -> 'stats' ->> 'drinks') = '4', public.my_night_log(null)::jsonb ->> 'stats';
INSERT INTO r SELECT 'a check-in row has no style and no beer',
  NOT EXISTS (SELECT 1 FROM jsonb_array_elements(public.my_night_log(null)::jsonb -> 'items') e WHERE e.value ->> 'kind' <> 'beer' AND (e.value ->> 'type' IS NOT NULL OR e.value ->> 'beer' IS NOT NULL)), '';

-- user B sees only own rows; a beer from another user never shows
SELECT pg_temp.as_user('00000000-0000-4000-8000-000000000552') \g /dev/null
SELECT public.post_beer_v2(60.15, 15.19, true, false) \g /dev/null
INSERT INTO r SELECT 'user B: own drink only, no style, no beer', pg_temp.row_beers() = '-/-', pg_temp.row_beers();
INSERT INTO r SELECT 'set_beer_lib is not for anon', NOT has_function_privilege('anon', 'public.set_beer_lib(text)', 'execute'), '';
INSERT INTO r SELECT 'my_night_log is not for anon', NOT has_function_privilege('anon', 'public.my_night_log(timestamptz)', 'execute'), '';

SELECT k, ok, d FROM r ORDER BY ctid;
SELECT 'drinkbeer-0551 done', bool_and(ok), '' FROM r;
ROLLBACK;
