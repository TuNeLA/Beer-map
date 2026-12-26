-- 0567 (lane lateadd, owner 26 Dec 2026): forgotten drinks: count, no wait, no move, cap, retry, undo, who may call.
-- LOCAL / CI copy only (rh_lf). One transaction, ROLLBACK at the end. Runs the migration twice (idempotent).
--   psql -d rh_lf -X -v ON_ERROR_STOP=1 -v mig=supabase/migrations/0567_late_drinks.sql -f supabase/tests/lateadd-0567.test.sql
-- Prints "name|ok|detail" lines; any "|f|" = fail. Last line: "lateadd-0567 done|t|".
\pset format unaligned
\pset tuples_only on
BEGIN;
\i :mig
\i :mig
INSERT INTO auth.users (id, aud, role, is_anonymous) SELECT ('00000000-0000-4000-8000-00000000567' || n)::uuid, 'authenticated', 'authenticated', true FROM generate_series(1, 5) n;
CREATE TEMP TABLE r (n serial, k text, ok boolean, d text);
CREATE TEMP TABLE v (k text primary key, j jsonb);
CREATE OR REPLACE FUNCTION pg_temp.me(n int) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-8000-00000000567' || n, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000567' || n, true);
END $$;
CREATE OR REPLACE FUNCTION pg_temp.b(n int) RETURNS public.beers LANGUAGE sql AS $$ SELECT x FROM public.beers x WHERE x.user_id = ('00000000-0000-4000-8000-00000000567' || n)::uuid $$;
CREATE OR REPLACE FUNCTION pg_temp.try(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE t text; BEGIN EXECUTE p_sql INTO t; RETURN coalesce(t, 'null'); EXCEPTION WHEN others THEN RETURN 'ERR:' || sqlerrm; END $$;

-- 1. a real beer, then 2 forgotten beers + 1 wine + 1 shot at once
SELECT pg_temp.me(1) \g /dev/null
SELECT public.post_beer_v2(60.15, 15.19, true, false) \g /dev/null
INSERT INTO v SELECT 'pre', to_jsonb(pg_temp.b(1));
INSERT INTO v SELECT 'ev', to_jsonb(count(*)) FROM public.beer_events;
INSERT INTO v SELECT 'wk', to_jsonb(n) FROM public.week_beers WHERE user_id = '00000000-0000-4000-8000-000000005671';
INSERT INTO v SELECT 'a1', public.add_late_drinks('00000000-0000-4000-8000-0000000000a1', 2, '{"vin":1,"shot":1}');
INSERT INTO r (k, ok, d) SELECT 'add: 1 beer + 2 beers + 2 others = 5 drinks (before 1)', (j ->> 'ok')::boolean AND (j ->> 'beer_count')::int = 3 AND (j ->> 'other_count')::int = 2 AND (j ->> 'drinks')::int = 5 AND (j ->> 'before')::int = 1, j::text FROM v WHERE k = 'a1';
INSERT INTO r (k, ok, d) SELECT 'the pin did not move and the wait did not restart', (x.b).lat = (j ->> 'lat')::float8 AND (x.b).lng = (j ->> 'lng')::float8 AND NOT (x.b).stopped AND (x.b).beer_at = (j ->> 'beer_at')::timestamptz, '' FROM v, (SELECT pg_temp.b(1) b) x WHERE k = 'pre';
INSERT INTO r (k, ok, d) SELECT 'no heat point for a forgotten beer', count(*) = (SELECT (j #>> '{}')::int FROM v WHERE k = 'ev'), count(*)::text FROM public.beer_events;
INSERT INTO r (k, ok, d) SELECT 'the week total has them', n = 5, n::text FROM public.week_beers WHERE user_id = '00000000-0000-4000-8000-000000005671';
INSERT INTO r (k, ok, d) SELECT 'Min kväll: 4 rows are late, right kinds, no place', string_agg((e.value ->> 'kind') || ':' || (e.value ->> 'late') || ':' || coalesce(e.value ->> 'area', e.value ->> 'bar', '-'), ',' ORDER BY e.ordinality) ~ '^beer:false:.*,beer:true:-,beer:true:-,shot:true:-,vin:true:-$',
  string_agg((e.value ->> 'kind') || ':' || (e.value ->> 'late') || ':' || coalesce(e.value ->> 'area', e.value ->> 'bar', '-'), ',' ORDER BY e.ordinality) FROM jsonb_array_elements(public.my_night_log(null) -> 'items') WITH ORDINALITY e;
INSERT INTO v SELECT 'ub', public.undo_beer();
INSERT INTO r (k, ok, d) SELECT 'undo_beer does not take a forgotten beer for the last tap', j ->> 'reason' = 'too_late', j::text FROM v WHERE k = 'ub';
INSERT INTO r (k, ok, d) SELECT 'poll_v2 offers no undo then', (public.poll_v2(60.0, 15.0, 60.3, 15.4, null, false)::jsonb -> 'me' ->> 'undo_until') IS NULL, '';

-- 2. the same key again = one add
INSERT INTO v SELECT 'a1b', public.add_late_drinks('00000000-0000-4000-8000-0000000000a1', 2, '{"vin":1,"shot":1}');
INSERT INTO r (k, ok, d) SELECT 'a retry with the same key counts once', (j ->> 'ok')::boolean AND (j ->> 'again')::boolean AND (j ->> 'drinks')::int = 5, j::text FROM v WHERE k = 'a1b';

-- 3. somebody else cannot undo it; the owner can; everything goes back
SELECT pg_temp.me(2) \g /dev/null
INSERT INTO v SELECT 'ux', public.undo_late_drinks((SELECT (j ->> 'id')::bigint FROM v WHERE k = 'a1'));
INSERT INTO r (k, ok, d) SELECT 'another user cannot undo it', NOT (j ->> 'ok')::boolean AND (pg_temp.b(1)).beer_count = 3, j::text FROM v WHERE k = 'ux';
SELECT pg_temp.me(1) \g /dev/null
INSERT INTO v SELECT 'u1', public.undo_late_drinks((SELECT (j ->> 'id')::bigint FROM v WHERE k = 'a1'));
INSERT INTO r (k, ok, d) SELECT 'undo: back to 1 beer, week total and medal night too', (j ->> 'ok')::boolean AND (j ->> 'drinks')::int = 1
  AND (SELECT n FROM public.week_beers WHERE user_id = '00000000-0000-4000-8000-000000005671') = 1
  AND (SELECT beers + others FROM public.medal_nights WHERE user_id = '00000000-0000-4000-8000-000000005671') = 1
  AND jsonb_array_length(public.my_night_log(null) -> 'items') = 1 AND NOT (public.my_night_log(null) -> 'items' -> 0 ->> 'late')::boolean, j::text FROM v WHERE k = 'u1';
INSERT INTO r (k, ok, d) SELECT 'undo twice does nothing', NOT (public.undo_late_drinks((SELECT (j ->> 'id')::bigint FROM v WHERE k = 'a1')) ->> 'ok')::boolean AND (pg_temp.b(1)).beer_count = 1, '';

-- 4. nothing logged tonight: the hidden path; the next real tap is allowed at once
SELECT pg_temp.me(3) \g /dev/null
INSERT INTO r (k, ok, d) SELECT 'no pin and no place = no_place', t = 'ERR:no_place', t FROM (SELECT pg_temp.try($q$select public.add_late_drinks('00000000-0000-4000-8000-0000000000b0', 1)::text$q$) t) x;
INSERT INTO v SELECT 'a3', public.add_late_drinks('00000000-0000-4000-8000-0000000000b1', 3, '{}', 60.15, 15.19);
INSERT INTO r (k, ok, d) SELECT 'first add of the night: 3 beers, pin hidden', (j ->> 'drinks')::int = 3 AND (pg_temp.b(3)).stopped AND (SELECT count(*) FROM public.drink_log WHERE user_id = '00000000-0000-4000-8000-000000005673' AND late AND NOT ghost AND lat IS NULL) = 3, j::text FROM v WHERE k = 'a3';
INSERT INTO v SELECT 'p3', public.post_beer_v2(60.15, 15.19, true, false);
INSERT INTO r (k, ok, d) SELECT 'the next real beer is accepted at once and shows the pin', (j ->> 'accepted')::boolean AND (j ->> 'drinks')::int = 4 AND NOT (pg_temp.b(3)).stopped, j::text FROM v WHERE k = 'p3';
INSERT INTO r (k, ok, d) SELECT 'an add with a newer drink after it cannot be undone', public.undo_late_drinks((SELECT (j ->> 'id')::bigint FROM v WHERE k = 'a3')) ->> 'reason' = 'too_late', '';
INSERT INTO r (k, ok, d) SELECT 'the real beer can still be undone', (public.undo_beer() ->> 'ok')::boolean AND (pg_temp.b(3)).beer_count = 3, '';
SELECT pg_temp.me(4) \g /dev/null
INSERT INTO v SELECT 'a4', public.add_late_drinks('00000000-0000-4000-8000-0000000000c1', 0, '{"cider":2}', 60.15, 15.19);
INSERT INTO r (k, ok, d) SELECT 'only other drinks: 2 cider, 0 beers, hidden', (j ->> 'beer_count')::int = 0 AND (j ->> 'other_count')::int = 2 AND (pg_temp.b(4)).stopped AND (SELECT count(*) FROM public.drink_log WHERE user_id = '00000000-0000-4000-8000-000000005674' AND kind = 'cider' AND late) = 2, j::text FROM v WHERE k = 'a4';
INSERT INTO v SELECT 'u4', public.undo_late_drinks((SELECT (j ->> 'id')::bigint FROM v WHERE k = 'a4'));
INSERT INTO r (k, ok, d) SELECT 'undo of the only drinks: 0 and still hidden', (j ->> 'drinks')::int = 0 AND (pg_temp.b(4)).stopped, j::text FROM v WHERE k = 'u4';

-- 5. the cap: 10 a night; an undone add does not count
SELECT public.add_late_drinks('00000000-0000-4000-8000-0000000000d1', 5, '{}', 60.15, 15.19) \g /dev/null
INSERT INTO v SELECT 'c2', public.add_late_drinks('00000000-0000-4000-8000-0000000000d2', 5, '{"vin":1}', 60.15, 15.19);
INSERT INTO r (k, ok, d) SELECT 'cap: 5 + 6 is refused, 5 left, nothing counted', NOT (j ->> 'ok')::boolean AND j ->> 'reason' = 'limit' AND (j ->> 'left')::int = 5 AND (pg_temp.b(4)).beer_count = 5, j::text FROM v WHERE k = 'c2';
INSERT INTO r (k, ok, d) SELECT 'cap: 5 + 5 is fine', (public.add_late_drinks('00000000-0000-4000-8000-0000000000d3', 5, '{}', null, null) ->> 'drinks')::int = 10, '';

-- 6. bad input and rights
INSERT INTO r (k, ok, d) SELECT 'bad input: ' || q, pg_temp.try('select public.add_late_drinks(''00000000-0000-4000-8000-0000000000e1'', ' || q || ')::text') ~ '^ERR:(bad_input|invalid_kind)$', ''
  FROM unnest(ARRAY['0', '6', '-1', $q$0, '{"vin":6}'$q$, $q$0, '{"vatten":1}'$q$, $q$0, '{"vin":3,"shot":3}'$q$, $q$1, '[1]'$q$, $q$1, '{"vin":"x"}'$q$]) q;
INSERT INTO r (k, ok, d) SELECT 'rights: authenticated only, no table access',
  has_function_privilege('authenticated', 'public.add_late_drinks(uuid,int,jsonb,float8,float8)', 'execute') AND NOT has_function_privilege('anon', 'public.add_late_drinks(uuid,int,jsonb,float8,float8)', 'execute')
  AND has_function_privilege('authenticated', 'public.undo_late_drinks(bigint)', 'execute') AND NOT has_function_privilege('anon', 'public.undo_late_drinks(bigint)', 'execute')
  AND NOT has_table_privilege('authenticated', 'public.beer_late', 'select') AND NOT has_table_privilege('anon', 'public.beer_late', 'select'), '';
SELECT k, ok, d FROM r ORDER BY n;
SELECT 'lateadd-0567 done', bool_and(ok), '' FROM r;
ROLLBACK;
