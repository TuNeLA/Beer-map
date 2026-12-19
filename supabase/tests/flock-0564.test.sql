-- 0564 (lane bflock, I-164 Wave B): Flocken fair matching + Bluffen (Fibbage / Psych loop). ops plan/games/t2 T09, T08, T17 §4.1.
-- LOCAL / CI copy only (rh_lf). One transaction, ROLLBACK at the end. Runs the migration twice (idempotent).
-- usage (hooks = the coordinator's Wave B hook file, or the lane's local copy of the 4 hook lines):
--   psql -d rh_lf -X -v ON_ERROR_STOP=1 -v mig=supabase/migrations/0564_flock_bluff.sql -v hooks=<hook file> -f supabase/tests/flock-0564.test.sql
-- Old code proof: -v mig=/dev/null -v hooks=/dev/null → the T09 / T08 lines print |f| (the old Flocken and hatten code runs).
-- Prints "name|ok|detail" lines; any "|f|" = fail. Last line: "flock-0564 done|t|".
\pset format unaligned
\pset tuples_only on
BEGIN;
\i :mig
\i :mig
\i :hooks
CREATE TEMP TABLE r (k text, ok boolean, d text);
GRANT ALL ON r TO PUBLIC;
INSERT INTO auth.users (id, aud, role, is_anonymous) SELECT u::uuid, 'authenticated', 'authenticated', true FROM unnest(array[
  '00000000-0000-4000-8000-0000000564a1', '00000000-0000-4000-8000-0000000564b2', '00000000-0000-4000-8000-0000000564c3',
  '00000000-0000-4000-8000-0000000564d4', '00000000-0000-4000-8000-0000000564e5']) u;
INSERT INTO public.groups (id, name, code, created_by) VALUES ('00000000-0000-4000-8000-000000056401', 'Flockgänget', 'FLCK64', '00000000-0000-4000-8000-0000000564a1');
INSERT INTO public.group_members (group_id, user_id, display_name) SELECT '00000000-0000-4000-8000-000000056401', u::uuid, n
  FROM (VALUES ('00000000-0000-4000-8000-0000000564a1', 'Anton'), ('00000000-0000-4000-8000-0000000564b2', 'Lisa'),
               ('00000000-0000-4000-8000-0000000564c3', 'Oskar'), ('00000000-0000-4000-8000-0000000564d4', 'Nisse'),
               ('00000000-0000-4000-8000-0000000564e5', 'Doris')) v(u, n);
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
CREATE OR REPLACE FUNCTION pg_temp.arr(x jsonb) RETURNS jsonb LANGUAGE sql AS $$ SELECT CASE WHEN jsonb_typeof(x) = 'array' THEN x ELSE '[]'::jsonb END $$;
CREATE OR REPLACE FUNCTION pg_temp.len(x jsonb) RETURNS int LANGUAGE sql AS $$ SELECT jsonb_array_length(pg_temp.arr(x)) $$;
CREATE TEMP TABLE rm (id uuid);
GRANT ALL ON rm TO PUBLIC;
-- act as a user in the room: the answer text (or ERR:...)
CREATE OR REPLACE FUNCTION pg_temp.act(p text, a text, v text, d text DEFAULT NULL) RETURNS text LANGUAGE sql AS $$
  SELECT pg_temp.as_(p::uuid, 'public.party_act(''' || (SELECT id FROM rm) || '''::uuid, ' || quote_literal(a) || ', ' ||
    coalesce(quote_literal(v), 'null') || ', ' || coalesce(quote_literal(d) || '::jsonb', 'null') || ')');
$$;
CREATE OR REPLACE FUNCTION pg_temp.view(p uuid) RETURNS jsonb LANGUAGE sql AS $$
  SELECT pg_temp.as_(p, 'public.party_state(''' || (SELECT id FROM rm) || '''::uuid, 0)')::jsonb;
$$;
CREATE OR REPLACE FUNCTION pg_temp.room() RETURNS public.party_rooms LANGUAGE sql AS $$ SELECT * FROM public.party_rooms WHERE id = (SELECT id FROM rm) $$;
CREATE OR REPLACE FUNCTION pg_temp.score(p uuid) RETURNS int LANGUAGE sql AS $$ SELECT score FROM public.party_players WHERE room_id = (SELECT id FROM rm) AND user_id = p $$;
CREATE OR REPLACE FUNCTION pg_temp.grp(a text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT e FROM jsonb_array_elements(pg_temp.arr((pg_temp.room()).pub->'groups')) e WHERE e->>'a' = a LIMIT 1 $$;
CREATE OR REPLACE FUNCTION pg_temp.ci(t text) RETURNS text LANGUAGE sql AS $$   -- index of a Bluffen choice by its text
  SELECT (o - 1)::text FROM jsonb_array_elements(pg_temp.arr((pg_temp.room()).pub->'choices')) WITH ORDINALITY x(e, o) WHERE e->>'t' = t LIMIT 1 $$;
\set A '''00000000-0000-4000-8000-0000000564a1'''
\set L '''00000000-0000-4000-8000-0000000564b2'''
\set O '''00000000-0000-4000-8000-0000000564c3'''
\set N '''00000000-0000-4000-8000-0000000564d4'''
\set D '''00000000-0000-4000-8000-0000000564e5'''

INSERT INTO rm SELECT (pg_temp.as_(:A, 'public.party_create(''00000000-0000-4000-8000-000000056401''::uuid, null, ''flocken'')')::jsonb->>'id')::uuid;
SELECT pg_temp.as_(u, 'public.party_join(''' || (SELECT code FROM public.party_rooms WHERE id = (SELECT id FROM rm)) || ''', null)')
  FROM unnest(array[:L, :O, :N, :D]::uuid[]) u \g /dev/null

-- ===== Flocken =====
SELECT pg_temp.act(:A, 'start', null, '{"game":"flocken","opts":{"ftime":30},"list":["Ett djur?","v|Bästa sås?|Bearnaise|Ketchup|Vitlök|Curry","En siffra?"]}') \g /dev/null
INSERT INTO r SELECT 'guard: Flocken starts in write', (pg_temp.room()).phase = 'write', (pg_temp.room()).phase;
INSERT INTO r SELECT 'timer: pub.t0 = the start of the write step (ms)', abs(((pg_temp.room()).pub->>'t0')::bigint - (extract(epoch from now()) * 1000)::bigint) < 60000, (pg_temp.room()).pub->>'t0';
SELECT pg_temp.act(u, 'answer', v) FROM (VALUES (:A, 'Hund'), (:L, 'hunden'), (:O, 'HUNDAR'), (:N, 'Katt'), (:D, '🍺')) x(u, v) \g /dev/null
INSERT INTO r SELECT 'T09-01: Hund = hunden = HUNDAR (one group of 3, all answered = reveal)', (pg_temp.room()).phase = 'score' AND (pg_temp.grp('Hund')->>'n')::int = 3,
  ((pg_temp.room()).pub->'groups')::text;
INSERT INTO r SELECT 'T09-10: the label = a normal spelling (not HUNDAR), herd + reason "herd"', (pg_temp.room()).pub->'groups'->0->>'a' = 'Hund'
  AND (pg_temp.room()).pub->>'herd' = '0' AND (pg_temp.room()).pub->>'why' = 'herd', ((pg_temp.room()).pub - 'groups')::text;
INSERT INTO r SELECT 'T09-01: the herd of 3 scores +1 each', pg_temp.score(:A) = 1 AND pg_temp.score(:L) = 1 AND pg_temp.score(:O) = 1 AND pg_temp.score(:N) = 0, '';
SELECT pg_temp.act(:A, 'next', null) \g /dev/null
INSERT INTO r SELECT 'Välj ett: the round has 4 choices and the prompt without the codes', (pg_temp.room()).pub->>'prompt' = 'Bästa sås?'
  AND pg_temp.len((pg_temp.room()).pub->'choices') = 4, ((pg_temp.room()).pub->'choices')::text;
SELECT pg_temp.act(u, 'answer', v) FROM (VALUES (:A, '🍺'), (:L, '🍻'), (:O, 'Ketchup'), (:N, 'ketchup'), (:D, 'Curry')) x(u, v) \g /dev/null
INSERT INTO r SELECT 'T09-02: emoji stay apart (🍺 is not 🍻): Ketchup x2 is the herd', (pg_temp.room()).pub->>'herd' = '0'
  AND (pg_temp.room()).pub->'groups'->0->>'a' = 'Ketchup' AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(pg_temp.arr((pg_temp.room()).pub->'groups')) e WHERE e->>'a' IN ('🍺', '🍻') AND (e->>'n')::int > 1),
  ((pg_temp.room()).pub->'groups')::text;
SELECT pg_temp.act(:A, 'next', null) \g /dev/null
SELECT pg_temp.act(u, 'answer', v) FROM (VALUES (:A, '7'), (:L, 'sju'), (:O, '8'), (:N, 'Åtta'), (:D, 'nio')) x(u, v) \g /dev/null
INSERT INTO r SELECT 'T09-01: 7 = sju and 8 = Åtta: 2-2 = no herd, reason "tie", nio alone = Kängan', (pg_temp.room()).pub->>'why' = 'tie'
  AND (pg_temp.room()).pub->'herd' = 'null'::jsonb AND (pg_temp.room()).pub->>'cow_name' = 'Doris' AND (pg_temp.room()).sec->>'cow' = :D,
  ((pg_temp.room()).pub - 'groups')::text || ' ' || ((pg_temp.room()).pub->'groups')::text;
INSERT INTO r SELECT 'merge: a player cannot merge (not_host)', pg_temp.act(:L, 'fmerge', '0,1') LIKE '%not_host%', '';
INSERT INTO r SELECT 'merge: the host merges 7 and 8 → one herd of 4, counted again (+1 to A, L, O, N)',
  pg_temp.act(:A, 'fmerge', '0,1') NOT LIKE 'ERR:%' AND (pg_temp.room()).pub->>'why' = 'herd' AND ((pg_temp.room()).pub->'groups'->0->>'n')::int = 4
  AND pg_temp.score(:A) = 2 AND pg_temp.score(:N) = 2 AND pg_temp.score(:D) = 0 AND (pg_temp.room()).sec->>'cow' = :D,
  ((pg_temp.room()).pub->'groups')::text || ' scores ' || pg_temp.score(:A) || pg_temp.score(:L) || pg_temp.score(:O) || pg_temp.score(:N) || pg_temp.score(:D);
SELECT pg_temp.act(:A, 'fmerge', '0,1') \g /dev/null
INSERT INTO r SELECT 'merge again (herd 5): scores counted once per round, not twice; no lone answer = Kängan goes back (none before)', pg_temp.score(:A) = 2 AND pg_temp.score(:D) = 1
  AND coalesce((pg_temp.room()).sec->>'cow', '') = '', 'A ' || pg_temp.score(:A) || ' D ' || pg_temp.score(:D);
SELECT pg_temp.act(:A, 'next', null) \g /dev/null
INSERT INTO r SELECT 'end: Kängan cannot win; the top score wins (ties shared)', (pg_temp.room()).phase = 'end'
  AND NOT ((pg_temp.room()).pub->'winners')::text LIKE '%Doris%' AND pg_temp.len((pg_temp.room()).pub->'winners') >= 1, ((pg_temp.room()).pub->'winners')::text;

-- ===== Bluffen (game id hatten, pk b) =====
SELECT pg_temp.act(:A, 'lobby', null) \g /dev/null
SELECT pg_temp.act(:A, 'game', 'hatten') \g /dev/null
SELECT pg_temp.act(:A, 'start', null, '{"game":"hatten","list":["b|Ett ___ betyder sextio stycken.|skock|","b|Bläckfiskar har ___ hjärtan.|tre|3","b|Ordet karaoke betyder ungefär ___ orkester.|tom|"]}') \g /dev/null
INSERT INTO r SELECT 'T17 4.1: Bluffen starts: the fact without the codes, pk b, 3 rounds', (pg_temp.room()).phase = 'write' AND (pg_temp.room()).pub->>'pk' = 'b'
  AND (pg_temp.room()).pub->>'prompt' = 'Ett ___ betyder sextio stycken.' AND ((pg_temp.room()).pub->>'rounds')::int = 3, ((pg_temp.room()).pub)::text;
INSERT INTO r SELECT 'secret: no phone reads the truth before the reveal', NOT (pg_temp.view(:L)::text ILIKE '%skock%'), left(pg_temp.view(:L)::text, 300);
INSERT INTO r SELECT 'T17 4.1: a bluff that is the truth is refused (is_truth)', pg_temp.act(:L, 'answer', 'Skock') LIKE '%is_truth%', '';
SELECT pg_temp.act(u, 'answer', v) FROM (VALUES (:A, 'dussin'), (:L, 'tjog'), (:O, 'Dussin'), (:N, 'gross'), (:D, 'kvarter')) x(u, v) \g /dev/null
INSERT INTO r SELECT 'vote: all wrote → vote; same fakes = one choice (5 choices: 4 fakes + the truth); no truth flag in pub',
  (pg_temp.room()).phase = 'vote' AND pg_temp.len((pg_temp.room()).pub->'choices') = 5 AND NOT ((pg_temp.room()).pub::text LIKE '%"truth"%'),
  ((pg_temp.room()).pub->'choices')::text;
INSERT INTO r SELECT 'T08-08 guard: my own choice is marked for me (my_slip)', (pg_temp.view(:A)->'priv'->>'my_slip') = pg_temp.ci('dussin'), (pg_temp.view(:A)->'priv')::text;
INSERT INTO r SELECT 'guard: no vote on my own bluff (own_answer)', pg_temp.act(:L, 'best', pg_temp.ci('tjog')) LIKE '%own_answer%', '';
SELECT pg_temp.act(:A, 'best', pg_temp.ci('tjog')) \g /dev/null
SELECT pg_temp.act(:L, 'best', pg_temp.ci('skock')) \g /dev/null
SELECT pg_temp.act(:O, 'best', pg_temp.ci('dussin')) \g /dev/null   -- Oskar wrote "Dussin" too: his vote on it does not count
SELECT pg_temp.act(:N, 'best', pg_temp.ci('dussin')) \g /dev/null
SELECT pg_temp.act(:D, 'best', pg_temp.ci('skock')) \g /dev/null
INSERT INTO r SELECT 'T08-03: all voted → reveal; no phone sees a slip at step 0; no points yet', (pg_temp.room()).phase = 'reveal'
  AND pg_temp.len(pg_temp.view(:N)->'pub'->'slips') = 0 AND pg_temp.score(:L) = 0, ((pg_temp.room()).pub->'slips')::text;
SELECT pg_temp.act(:A, 'next', null) FROM generate_series(1, 2) \g /dev/null
INSERT INTO r SELECT 'T08-03: staged reveal on every phone: step 2 = 2 slips (the fakes nobody picked first)', pg_temp.len(pg_temp.view(:N)->'pub'->'slips') = 2
  AND (pg_temp.view(:N)->'pub'->'slips'->0->>'n')::int = 0, (pg_temp.view(:N)->'pub'->'slips')::text;
SELECT pg_temp.act(:A, 'next', null) FROM generate_series(1, 3) \g /dev/null
INSERT INTO r SELECT 'T08-03: the truth comes last, with who found it; a fake shows its writers + who fell for it',
  (pg_temp.room()).pub->'slips'->4->>'truth' = 'true' AND (pg_temp.room()).pub->'slips'->4->>'t' = 'skock' AND ((pg_temp.room()).pub->'slips'->4->'found')::text LIKE '%Lisa%Doris%'
  AND EXISTS (SELECT 1 FROM jsonb_array_elements(pg_temp.arr((pg_temp.room()).pub->'slips')) e WHERE e->>'t' = 'dussin' AND (e->'by')::text LIKE '%Anton%Oskar%' AND (e->'fooled')::text LIKE '%Nisse%' AND NOT (e->'fooled')::text LIKE '%Oskar%'),
  ((pg_temp.room()).pub->'slips')::text;
SELECT pg_temp.act(:A, 'next', null) \g /dev/null
INSERT INTO r SELECT 'score: +2 for the truth, +1 per friend fooled (each writer of a shared fake)', (pg_temp.room()).phase = 'score'
  AND pg_temp.score(:L) = 3 AND pg_temp.score(:D) = 2 AND pg_temp.score(:A) = 1 AND pg_temp.score(:O) = 1 AND pg_temp.score(:N) = 0,
  'A' || pg_temp.score(:A) || ' L' || pg_temp.score(:L) || ' O' || pg_temp.score(:O) || ' N' || pg_temp.score(:N) || ' D' || pg_temp.score(:D) || ' ' || ((pg_temp.room()).pub->'pts')::text;
INSERT INTO r SELECT 'T08-06: a tie for the best bluff is shared (tjog and dussin, 1 each)', pg_temp.len((pg_temp.room()).pub->'best') = 2, ((pg_temp.room()).pub->'best')::text;
SELECT pg_temp.act(:A, 'next', null) \g /dev/null
SELECT pg_temp.act(u, 'answer', v) FROM (VALUES (:A, 'två'), (:L, 'fyra'), (:O, 'fem'), (:N, 'sex'), (:D, 'åtta')) x(u, v) \g /dev/null
SELECT pg_temp.act(u, 'best', pg_temp.ci('tre')) FROM unnest(array[:A, :L, :O, :N, :D]::text[]) u \g /dev/null
SELECT pg_temp.act(:A, 'all', null) \g /dev/null
SELECT pg_temp.act(:A, 'next', null) \g /dev/null
INSERT INTO r SELECT 'T08-05: nobody fooled = no best bluff (no crown)', (pg_temp.room()).phase = 'score' AND pg_temp.len(coalesce((pg_temp.room()).pub->'best', '[]')) = 0,
  ((pg_temp.room()).pub->'best')::text;
SELECT pg_temp.act(:A, 'next', null) \g /dev/null
SELECT pg_temp.act(u, 'answer', v) FROM (VALUES (:A, 'stor'), (:L, 'liten'), (:O, 'falsk'), (:N, 'ensam'), (:D, 'Tom')) x(u, v) \g /dev/null
INSERT INTO r SELECT 'H3: "Tom" (the truth, other case) is refused: the round waits for Doris', (pg_temp.room()).phase = 'write', (pg_temp.room()).phase;
SELECT pg_temp.act(:D, 'answer', 'tunn') \g /dev/null
SELECT pg_temp.act(u, 'best', pg_temp.ci('tom')) FROM unnest(array[:A, :L, :O, :N, :D]::text[]) u \g /dev/null
SELECT pg_temp.act(:A, 'all', null) \g /dev/null
SELECT pg_temp.act(:A, 'next', null) \g /dev/null
SELECT pg_temp.act(:A, 'next', null) \g /dev/null
INSERT INTO r SELECT 'end: the top score wins (Lisa)', (pg_temp.room()).phase = 'end' AND ((pg_temp.room()).pub->'winners')::text LIKE '%Lisa%', ((pg_temp.room()).pub->'winners')::text;

-- rights: the new helpers are not RPCs
INSERT INTO r SELECT 'rights: olnu_bf_next / olnu_flock_merge not callable by a user', CASE WHEN to_regprocedure('public.olnu_bf_next(uuid)') IS NULL
  OR to_regprocedure('public.olnu_flock_merge(uuid,text)') IS NULL THEN false ELSE NOT has_function_privilege('authenticated', 'public.olnu_bf_next(uuid)', 'execute')
  AND NOT has_function_privilege('anon', 'public.olnu_flock_merge(uuid,text)', 'execute') END, '';

SELECT k, ok, d FROM r;
SELECT 'flock-0564 done', bool_and(coalesce(ok, false)), count(*) FROM r;
ROLLBACK;
