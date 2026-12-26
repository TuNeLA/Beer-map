-- 0600 (lane r-games, R-44): quiz_pool / quiz_asked_add / quiz_own_add / quiz_own_gone. LOCAL / CI copy only (rh_lf).
-- One transaction, ROLLBACK at the end. Runs the migration twice (idempotent).
-- usage: psql -d rh_lf -X -v ON_ERROR_STOP=1 -v mig=supabase/migrations/0600_quiz_pool.sql -f supabase/tests/r-games-0600.test.sql
-- Old code proof: -v mig=/dev/null → "|f|" lines and "r-games-0600 done|f|".
\pset format unaligned
\pset tuples_only on
BEGIN;
\i :mig
\i :mig
CREATE TEMP TABLE r (k text, ok boolean, d text);
GRANT ALL ON r TO PUBLIC;
-- A Anton (host), L Lisa, O Oskar (players) · N Nisse (Lisa blocked him), I Ida (members, not in the room) · S a stranger
\set A '\'00000000-0000-4000-8000-0000006000a1\''
\set L '\'00000000-0000-4000-8000-0000006000b2\''
\set O '\'00000000-0000-4000-8000-0000006000c3\''
\set N '\'00000000-0000-4000-8000-0000006000d4\''
\set I '\'00000000-0000-4000-8000-0000006000e5\''
\set S '\'00000000-0000-4000-8000-000000600007\''
\set G '\'00000000-0000-4000-8000-000000060001\''
INSERT INTO auth.users (id, aud, role, is_anonymous) SELECT u::uuid, 'authenticated', 'authenticated', true FROM unnest(array[:A, :L, :O, :N, :I, :S]) u;
INSERT INTO public.groups (id, name, code, created_by) VALUES (:G, 'Quizgänget', 'QZSP64', :A);
INSERT INTO public.group_members (group_id, user_id, display_name) SELECT :G, u::uuid, n
  FROM (VALUES (:A, 'Anton'), (:L, 'Lisa'), (:O, 'Oskar'), (:N, 'Nisse'), (:I, 'Ida')) v(u, n);
INSERT INTO public.user_blocks (blocker, blocked, active, name) VALUES (:L, :N, true, 'Nisse');
INSERT INTO public.gang_quotes (group_id, user_id, who, body, night, reveal_at, hidden) VALUES
  (:G, :A, 'lisa', 'Jag är inte vilse, bilen är vilse', now() - interval '3 days', now() - interval '2 days', false),
  (:G, :A, 'Lisa', 'Hemligt till i morgon', now(), now() + interval '9 hours', false),
  (:G, :A, 'Oskar', 'Den här är gömd', now() - interval '3 days', now() - interval '2 days', true),
  (:G, :A, 'Bartendern', 'Nu stänger vi', now() - interval '3 days', now() - interval '2 days', false),
  (:G, :A, 'Nisse', 'Blockad', now() - interval '3 days', now() - interval '2 days', false),
  (:G, :N, 'Oskar', 'Sparad av en blockad', now() - interval '3 days', now() - interval '2 days', false);

CREATE OR REPLACE FUNCTION pg_temp.as_(p uuid, q text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v jsonb;
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p::text, true);
  BEGIN
    EXECUTE 'select to_jsonb(' || q || ')' INTO v;
  EXCEPTION WHEN others THEN RETURN 'ERR:' || sqlerrm;
  END;
  RETURN v::text;
END $$;
CREATE OR REPLACE FUNCTION pg_temp.j(t text) RETURNS jsonb LANGUAGE sql AS $$ SELECT CASE WHEN t LIKE 'ERR:%' THEN NULL ELSE t::jsonb END $$;
-- a quiz room with Anton, Lisa and Oskar seated
SELECT pg_temp.j(pg_temp.as_(:A, format('public.spel_open(%L::uuid, %L)', :G, 'quiz')))->>'id' AS room \gset
SELECT pg_temp.as_(:L, format('public.spel_open(%L::uuid, null)', :G)) AS x \gset
SELECT pg_temp.as_(:O, format('public.spel_open(%L::uuid, null)', :G)) AS x \gset
INSERT INTO r SELECT 'guard: 3 players sit in a quiz room', (SELECT count(*) FROM public.spel_players WHERE room_id = :'room'::uuid AND status = 'in' AND seat = 'play') = 3, :'room';

SELECT pg_temp.as_(:A, format('public.quiz_pool(%L::uuid)', :'room')) AS p \gset
INSERT INTO r SELECT 'quotes: revealed + one member only; not hidden, not free text, not a blocked person or saver',
  (SELECT array_agg(x->>'body') FROM jsonb_array_elements(pg_temp.j(:'p')->'quotes') x) = array['Jag är inte vilse, bilen är vilse'], left(:'p', 300);
INSERT INTO r SELECT 'quotes: name + the quiz_facts key of the quoted member', (pg_temp.j(:'p')->'quotes'->0->>'name') = 'Lisa'
  AND (pg_temp.j(:'p')->'quotes'->0->>'k') = (SELECT x->>'k' FROM jsonb_array_elements(pg_temp.j(pg_temp.as_(:A, format('public.quiz_facts(%L::uuid)', :'room')))->'members') x WHERE x->>'name' = 'Lisa'), :'p';

SELECT pg_temp.as_(:A, format('public.quiz_asked_add(%L::uuid, %L::text[])', :'room', '{top:meriter,f:abc,f:abc}')) AS a \gset
INSERT INTO r SELECT 'asked: two keys are stored once each', (pg_temp.j(:'a')->>'n') = '2', :'a';
SELECT pg_temp.as_(:L, format('public.quiz_asked_add(%L::uuid, %L::text[])', :'room', '{f:abc,q:7}')) AS a \gset
INSERT INTO r SELECT 'asked: the pool of ANOTHER phone knows them, newest first',
  (SELECT array_agg(x #>> '{}') FROM jsonb_array_elements(pg_temp.j(pg_temp.as_(:O, format('public.quiz_pool(%L::uuid)', :'room')))->'asked') x) @> array['top:meriter', 'f:abc', 'q:7']
  AND (pg_temp.j(pg_temp.as_(:O, format('public.quiz_pool(%L::uuid)', :'room')))->'asked'->>2) = 'top:meriter', '';
INSERT INTO r SELECT 'asked: a bad key is refused', pg_temp.as_(:A, format('public.quiz_asked_add(%L::uuid, %L::text[])', :'room', '{"Hej Lisa"}')) = 'ERR:invalid_content', '';

SELECT pg_temp.as_(:L, format('public.quiz_own_add(%L::uuid, %L, %L::jsonb)', :'room', 'Vad heter Oskars katt?', '["Bosse","Misse","7"]')) AS w \gset
INSERT INTO r SELECT 'own: a question is stored', (pg_temp.j(:'w')->>'ok')::boolean, :'w';
INSERT INTO r SELECT 'own: every player gets it, mine only for the writer, no writer name',
  (SELECT x->>'q' = 'Vad heter Oskars katt?' AND x->'o'->>0 = 'Bosse' AND NOT (x->>'mine')::boolean AND NOT (x ? 'name') AND NOT (x ? 'user_id')
     FROM jsonb_array_elements(pg_temp.j(pg_temp.as_(:A, format('public.quiz_pool(%L::uuid)', :'room')))->'own') x)
  AND (SELECT (x->>'mine')::boolean FROM jsonb_array_elements(pg_temp.j(pg_temp.as_(:L, format('public.quiz_pool(%L::uuid)', :'room')))->'own') x), '';
INSERT INTO r SELECT 'own: the same question twice is refused', pg_temp.as_(:A, format('public.quiz_own_add(%L::uuid, %L, %L::jsonb)', :'room', 'vad heter oskars KATT?', '["a","b"]')) = 'ERR:same_card', '';
INSERT INTO r SELECT 'own check: ' || t.n, pg_temp.as_(:A, format('public.quiz_own_add(%L::uuid, %L, %L::jsonb)', :'room', t.q, t.o)) = 'ERR:bad_text:' || t.w,
    pg_temp.as_(:A, format('public.quiz_own_add(%L::uuid, %L, %L::jsonb)', :'room', t.q, t.o))
  FROM (VALUES ('drink push', 'Vem ska dricka nu?', '["Oskar","Lisa"]', 'drink'), ('a link', 'Vad står det på www.exempel.se?', '["a","b"]', 'link'),
    ('one answer', 'Vad heter Lisas hund?', '["Rex"]', 'answers'), ('two equal answers', 'Vad heter Lisas hund?', '["Rex","rex "]', 'same'),
    ('a number', 'Vad har Lisa för nummer då?', '["070-123 45 67","b"]', 'number'), ('too short', 'Va?', '["a","b"]', 'length')) t(n, q, o, w);
-- a member who is not in the room, a stranger
INSERT INTO r SELECT 'gate: a member outside the room, a stranger: no pool', pg_temp.as_(:I, format('public.quiz_pool(%L::uuid)', :'room')) = 'ERR:not_in_room'
  AND pg_temp.as_(:S, format('public.quiz_pool(%L::uuid)', :'room')) = 'ERR:not_member', pg_temp.as_(:S, format('public.quiz_pool(%L::uuid)', :'room'));
-- report = gone for all
SELECT (pg_temp.j(:'w')->>'id') AS wid \gset
SELECT pg_temp.as_(:A, format('public.quiz_own_gone(%L::uuid, %s)', :'room', :'wid')) AS x \gset
INSERT INTO r SELECT 'own: a reported question is gone for everybody', jsonb_array_length(pg_temp.j(pg_temp.as_(:L, format('public.quiz_pool(%L::uuid)', :'room')))->'own') = 0
  AND (SELECT status = 'gone' AND gone_by = :A::uuid FROM public.quiz_own WHERE id = :'wid'::bigint), '';
-- a writer who gets a block with a player: the question is out of the pool
SELECT pg_temp.as_(:O, format('public.quiz_own_add(%L::uuid, %L, %L::jsonb)', :'room', 'Vilken är Oskars favoritfärg?', '["Grön","Blå"]')) AS x \gset
INSERT INTO public.user_blocks (blocker, blocked, active, name) VALUES (:L, :O, true, 'Oskar');
INSERT INTO r SELECT 'own: a blocked writer is out of the pool of the room', jsonb_array_length(pg_temp.j(pg_temp.as_(:A, format('public.quiz_pool(%L::uuid)', :'room')))->'own') = 0, '';
INSERT INTO r SELECT 'grants: authenticated only; the gate and the check are private; RLS on',
  has_function_privilege('authenticated', 'public.quiz_pool(uuid)', 'execute') AND NOT has_function_privilege('anon', 'public.quiz_pool(uuid)', 'execute')
  AND NOT has_function_privilege('anon', 'public.quiz_own_add(uuid,text,jsonb)', 'execute') AND NOT has_function_privilege('authenticated', 'public.olnu_quiz_room(uuid,uuid)', 'execute')
  AND NOT has_table_privilege('authenticated', 'public.quiz_own', 'select') AND (SELECT bool_and(relrowsecurity) FROM pg_class WHERE oid IN ('public.quiz_own'::regclass, 'public.quiz_asked'::regclass)), '';
SELECT k || '|' || CASE WHEN ok THEN 't' ELSE 'f' END || '|' || coalesce(d, '') FROM r;
SELECT 'r-games-0600 done|' || CASE WHEN bool_and(coalesce(ok, false)) THEN 't' ELSE 'f' END || '|' FROM r;
ROLLBACK;
