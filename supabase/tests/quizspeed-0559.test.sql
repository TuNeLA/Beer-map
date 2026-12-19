-- 0559 (lane bquiz, I-164 Wave B): 🧠 Gängkollen timer, speed points, live rank, awards, quiz_tick, quiz_more.
-- LOCAL / CI copy only (rh_lf). One transaction, ROLLBACK at the end. Runs the migration twice (idempotent).
-- usage:
--   psql -d rh_lf -X -v ON_ERROR_STOP=1 -v mig=supabase/migrations/0559_quiz_speed.sql -f supabase/tests/quizspeed-0559.test.sql
-- Old code proof: the same database with -v mig=/dev/null → every line not marked "guard" prints |f| and the last line is
--   "quizspeed-0559 done|f|".
-- Time: one transaction has ONE now(). An answer time is set by moving spel_inputs.updated_at (triggers off for that one
-- statement: session_replication_role = replica); a passed deadline by moving pub.dl back.
-- Prints "name|ok|detail" lines; any "|f|" = fail. Last line: "quizspeed-0559 done|t|".
\pset format unaligned
\pset tuples_only on
BEGIN;
\i :mig
\i :mig
CREATE TEMP TABLE r (k text, ok boolean, d text);
GRANT ALL ON r TO PUBLIC;
-- users: A Anton (host), L Lisa, O Oskar, N Nisse (Lisa blocked him; not in the room), S a stranger
INSERT INTO auth.users (id, aud, role, is_anonymous) SELECT u::uuid, 'authenticated', 'authenticated', true FROM unnest(array[
  '00000000-0000-4000-8000-0000005590a1', '00000000-0000-4000-8000-0000005590b2', '00000000-0000-4000-8000-0000005590c3',
  '00000000-0000-4000-8000-0000005590d4', '00000000-0000-4000-8000-000000559007']) u;
INSERT INTO public.groups (id, name, code, created_by) VALUES
  ('00000000-0000-4000-8000-000000055901', 'Quizgänget', 'QZSP59', '00000000-0000-4000-8000-0000005590a1'),
  ('00000000-0000-4000-8000-000000055902', 'Vemgänget', 'QZSP62', '00000000-0000-4000-8000-0000005590a1');
INSERT INTO public.group_members (group_id, user_id, display_name) SELECT g::uuid, u::uuid, n
  FROM (VALUES ('00000000-0000-4000-8000-000000055901', '00000000-0000-4000-8000-0000005590a1', 'Anton'),
               ('00000000-0000-4000-8000-000000055901', '00000000-0000-4000-8000-0000005590b2', 'Lisa'),
               ('00000000-0000-4000-8000-000000055901', '00000000-0000-4000-8000-0000005590c3', 'Oskar'),
               ('00000000-0000-4000-8000-000000055901', '00000000-0000-4000-8000-0000005590d4', 'Nisse'),
               ('00000000-0000-4000-8000-000000055902', '00000000-0000-4000-8000-0000005590a1', 'Anton'),
               ('00000000-0000-4000-8000-000000055902', '00000000-0000-4000-8000-0000005590b2', 'Lisa'),
               ('00000000-0000-4000-8000-000000055902', '00000000-0000-4000-8000-0000005590c3', 'Oskar')) v(g, u, n);
INSERT INTO public.user_blocks (blocker, blocked, active, name) VALUES
  ('00000000-0000-4000-8000-0000005590b2', '00000000-0000-4000-8000-0000005590d4', true, 'Nisse');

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
CREATE TEMP TABLE c (k text primary key, v text);
GRANT ALL ON c TO PUBLIC;
CREATE OR REPLACE FUNCTION pg_temp.j(k text) RETURNS jsonb LANGUAGE sql AS $$ SELECT CASE WHEN v LIKE 'ERR:%' THEN NULL ELSE v::jsonb END FROM c WHERE c.k = $1 $$;
CREATE OR REPLACE FUNCTION pg_temp.e(k text) RETURNS text LANGUAGE sql AS $$ SELECT CASE WHEN v LIKE 'ERR:%' THEN v ELSE '' END FROM c WHERE c.k = $1 $$;
CREATE OR REPLACE FUNCTION pg_temp.names(x jsonb) RETURNS text[] LANGUAGE sql AS $$ SELECT coalesce(array(SELECT e->>'name' FROM jsonb_array_elements(coalesce(x, '[]'::jsonb)) e), '{}') $$;
-- the pts row of a name in a view's pub.res.pts
CREATE OR REPLACE FUNCTION pg_temp.pt(k text, nm text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT e FROM jsonb_array_elements(coalesce(pg_temp.j(k)->'pub'->'res'->'pts', '[]'::jsonb)) e WHERE e->>'name' = nm LIMIT 1 $$;
CREATE OR REPLACE FUNCTION pg_temp.score(room uuid, u uuid) RETURNS int LANGUAGE sql AS $$
  SELECT score FROM public.spel_players WHERE room_id = room AND user_id = u $$;
-- move the answer time of one input to t0 + secs (triggers off for this one statement)
CREATE OR REPLACE FUNCTION pg_temp.at_(room uuid, u uuid, secs numeric) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  SET LOCAL session_replication_role = replica;
  UPDATE public.spel_inputs i SET updated_at = (SELECT (pub->>'t0')::timestamptz FROM public.spel_rooms WHERE id = room) + make_interval(secs => secs)
   WHERE i.room_id = room AND i.user_id = u AND i.round = (SELECT round FROM public.spel_rooms WHERE id = room)
     AND i.game_no = (SELECT game_no FROM public.spel_rooms WHERE id = room);
  SET LOCAL session_replication_role = origin;
END $$;
\set A '''00000000-0000-4000-8000-0000005590a1'''
\set L '''00000000-0000-4000-8000-0000005590b2'''
\set O '''00000000-0000-4000-8000-0000005590c3'''
\set N '''00000000-0000-4000-8000-0000005590d4'''
\set S '''00000000-0000-4000-8000-000000559007'''

-- ================= a quiz room: Anton hosts, Lisa + Oskar play; 3 questions (right: 0, 1, 0) =================
INSERT INTO c SELECT 'qa', pg_temp.as_(:A, 'public.spel_open(''00000000-0000-4000-8000-000000055901''::uuid, ''quiz'')');
CREATE TEMP TABLE qr AS SELECT (pg_temp.j('qa')->>'id')::uuid AS id;
GRANT ALL ON qr TO PUBLIC;
\set R '(SELECT id FROM qr)'
INSERT INTO c SELECT 'ql', pg_temp.as_(:L, 'public.spel_open(''00000000-0000-4000-8000-000000055901''::uuid, null)');
INSERT INTO c SELECT 'qo', pg_temp.as_(:O, 'public.spel_open(''00000000-0000-4000-8000-000000055901''::uuid, null)');
INSERT INTO c SELECT 'st', pg_temp.as_(:A, 'public.spel_act(''' || (SELECT id FROM qr) || '''::uuid, ''start'', null, ''{"game": "quiz", "goal": 3, "qs": [{"q": "Fråga ett?", "o": ["Rätt", "Fel"], "a": 0}, {"q": "Fråga två?", "o": ["Fel", "Rätt", "Fel 2"], "a": 1}, {"q": "Fråga tre?", "o": ["Rätt", "Fel"], "a": 0}]}''::jsonb)');
INSERT INTO r SELECT 'guard: the quiz started (round 1, vote)', pg_temp.j('st')->>'phase' = 'vote' AND (pg_temp.j('st')->>'round')::int = 1, left(pg_temp.e('st'), 200);
INSERT INTO r SELECT 'T05-04 a question has a deadline: pub.qt = 20, pub.dl = t0 + 20 s',
  (pg_temp.j('st')->'pub'->>'qt')::int = 20 AND (pg_temp.j('st')->'pub'->>'dl')::timestamptz = (pg_temp.j('st')->'pub'->>'t0')::timestamptz + interval '20 seconds',
  left(coalesce(pg_temp.j('st')->>'pub', ''), 200);

-- round 1: Lisa right at 2 s, Oskar wrong at 5 s, Anton right at once (the last answer closes the round)
INSERT INTO c SELECT 'v1l', pg_temp.as_(:L, 'public.spel_act(''' || (SELECT id FROM qr) || '''::uuid, ''vote'', ''0'')');
INSERT INTO c SELECT 'v1l2', pg_temp.as_(:L, 'public.spel_act(''' || (SELECT id FROM qr) || '''::uuid, ''vote'', ''1'')');
INSERT INTO r SELECT 'T05-04 the first answer is locked: Lisa''s second tap (1) does not change her answer (0)',
  (SELECT val #>> '{}' FROM public.spel_inputs WHERE room_id = (SELECT id FROM qr) AND user_id = :L AND round = 1) = '0', left(pg_temp.e('v1l2'), 120);
INSERT INTO c SELECT 'v1o', pg_temp.as_(:O, 'public.spel_act(''' || (SELECT id FROM qr) || '''::uuid, ''vote'', ''1'')');
SELECT pg_temp.at_((SELECT id FROM qr), :L, 2), pg_temp.at_((SELECT id FROM qr), :O, 5);
INSERT INTO c SELECT 'v1a', pg_temp.as_(:A, 'public.spel_act(''' || (SELECT id FROM qr) || '''::uuid, ''vote'', ''0'')');
-- Anton answered last, at "now" = t0 (one transaction): 0 ms = 1000 points
INSERT INTO r SELECT 'guard: all answered = the round closed (result)', pg_temp.j('v1a')->>'phase' = 'result', left(coalesce(pg_temp.e('v1a'), pg_temp.j('v1a')->>'phase'), 120);
INSERT INTO r SELECT 'T05-04 speed points: Lisa right at 2 s = 950 (1000 * (1 - 2/20/2))', (pg_temp.pt('v1a', 'Lisa')->>'p')::int = 950 AND (pg_temp.pt('v1a', 'Lisa')->>'ms')::int = 2000,
  coalesce(pg_temp.pt('v1a', 'Lisa')::text, '') || pg_temp.e('v1a');
INSERT INTO r SELECT 'T05-04 speed points: Anton right at once = 1000; Oskar wrong = 0 (answered, not ok)',
  (pg_temp.pt('v1a', 'Anton')->>'p')::int = 1000 AND (pg_temp.pt('v1a', 'Oskar')->>'p')::int = 0 AND (pg_temp.pt('v1a', 'Oskar')->>'ans')::boolean
  AND NOT (pg_temp.pt('v1a', 'Oskar')->>'ok')::boolean, coalesce(pg_temp.j('v1a')->'pub'->'res'->>'pts', '');
INSERT INTO r SELECT 'T05-04 the score is the points (not +1): Anton 1000, Lisa 950, Oskar 0',
  pg_temp.score((SELECT id FROM qr), :A) = 1000 AND pg_temp.score((SELECT id FROM qr), :L) = 950 AND pg_temp.score((SELECT id FROM qr), :O) = 0, '';
INSERT INTO r SELECT 'T05-10 the board in pub has the new scores, best first', (pg_temp.j('v1a')->'pub'->'board'->0->>'name') = 'Anton'
  AND (pg_temp.j('v1a')->'pub'->'board'->0->>'score')::int = 1000 AND (pg_temp.j('v1a')->'pub'->'board'->1->>'score')::int = 950,
  coalesce(pg_temp.j('v1a')->'pub'->>'board', '');
INSERT INTO r SELECT 'T05-10 live rank: Anton rk 1, Lisa rk 2, Oskar rk 3 (pts is sorted by total)',
  (pg_temp.pt('v1a', 'Anton')->>'rk')::int = 1 AND (pg_temp.pt('v1a', 'Lisa')->>'rk')::int = 2 AND (pg_temp.pt('v1a', 'Oskar')->>'rk')::int = 3
  AND pg_temp.j('v1a')->'pub'->'res'->'pts'->0->>'name' = 'Anton', '';
INSERT INTO r SELECT 'guard: the old result keys stay (a, picks, right, wrong) for old phones', pg_temp.j('v1a')->'pub'->'res' ?& array['a', 'picks', 'right', 'wrong'], '';
INSERT INTO r SELECT 'guard: no time or uuid leaks: sec (answer history) is not in the view', position('"qh"' in pg_temp.j('v1a')::text) = 0
  AND position('00000000-0000-4000-8000-0000005590' in (pg_temp.j('v1a')->>'pub')) = 0, '';

-- privacy: Lisa blocks Oskar during the game → Lisa's view has no Oskar in pts / board (0557 scrub over the new keys)
INSERT INTO public.user_blocks (blocker, blocked, active, name) VALUES (:L, :O, true, 'Oskar');
INSERT INTO c SELECT 'vl', pg_temp.as_(:L, 'public.spel_state(''' || (SELECT id FROM qr) || '''::uuid, 0)');
INSERT INTO r SELECT 'privacy: a block during the game hides Oskar in Lisa''s res.pts and board',
  NOT ('Oskar' = ANY (pg_temp.names(pg_temp.j('vl')->'pub'->'res'->'pts'))) AND NOT ('Oskar' = ANY (pg_temp.names(pg_temp.j('vl')->'pub'->'board')))
  AND 'Anton' = ANY (pg_temp.names(pg_temp.j('vl')->'pub'->'res'->'pts')), left(coalesce(pg_temp.j('vl')->'pub'->'res'->>'pts', pg_temp.e('vl')), 300);
UPDATE public.user_blocks SET active = false WHERE blocker = :L AND blocked = :O;

-- round 2: Lisa right at 4 s, Anton wrong at 1 s, Oskar silent → quiz_tick before the deadline does nothing, after it closes
INSERT INTO c SELECT 'n2', pg_temp.as_(:A, 'public.spel_act(''' || (SELECT id FROM qr) || '''::uuid, ''next'')');
INSERT INTO c SELECT 'v2l', pg_temp.as_(:L, 'public.spel_act(''' || (SELECT id FROM qr) || '''::uuid, ''vote'', ''1'')');
INSERT INTO c SELECT 'v2a', pg_temp.as_(:A, 'public.spel_act(''' || (SELECT id FROM qr) || '''::uuid, ''vote'', ''0'')');
SELECT pg_temp.at_((SELECT id FROM qr), :L, 4), pg_temp.at_((SELECT id FROM qr), :A, 1);
INSERT INTO c SELECT 't2a', pg_temp.as_(:O, 'public.quiz_tick(''' || (SELECT id FROM qr) || '''::uuid)');
INSERT INTO r SELECT 'T05-04 quiz_tick before the deadline: the round stays open', pg_temp.j('t2a')->>'phase' = 'vote', left(coalesce(pg_temp.e('t2a'), pg_temp.j('t2a')->>'phase'), 120);
UPDATE public.spel_rooms SET pub = pub || jsonb_build_object('dl', now() - interval '1 second') WHERE id = (SELECT id FROM qr);
INSERT INTO c SELECT 't2b', pg_temp.as_(:O, 'public.quiz_tick(''' || (SELECT id FROM qr) || '''::uuid)');
INSERT INTO r SELECT 'T05-04 quiz_tick after the deadline: the round closes with no human tap (Oskar silent)', pg_temp.j('t2b')->>'phase' = 'result', left(coalesce(pg_temp.e('t2b'), pg_temp.j('t2b')->>'phase'), 120);
INSERT INTO r SELECT 'T05-04 round 2: Lisa right at 4 s = 900; Anton wrong = 0; Oskar no answer (ans false, 0)',
  (pg_temp.pt('t2b', 'Lisa')->>'p')::int = 900 AND (pg_temp.pt('t2b', 'Anton')->>'p')::int = 0
  AND NOT (pg_temp.pt('t2b', 'Oskar')->>'ans')::boolean AND (pg_temp.pt('t2b', 'Oskar')->>'p')::int = 0, coalesce(pg_temp.j('t2b')->'pub'->'res'->>'pts', '');
INSERT INTO r SELECT 'T05-10 rank moves: Lisa 1850 is 1st now (up 1), Anton 1000 2nd (up -1)',
  (pg_temp.pt('t2b', 'Lisa')->>'tot')::int = 1850 AND (pg_temp.pt('t2b', 'Lisa')->>'rk')::int = 1 AND (pg_temp.pt('t2b', 'Lisa')->>'up')::int = 1
  AND (pg_temp.pt('t2b', 'Anton')->>'up')::int = -1 AND pg_temp.score((SELECT id FROM qr), :L) = 1850, '';

-- round 3: a late answer (deadline + 2 s passed) is refused; Lisa + Anton right
INSERT INTO c SELECT 'n3', pg_temp.as_(:A, 'public.spel_act(''' || (SELECT id FROM qr) || '''::uuid, ''next'')');
INSERT INTO c SELECT 'v3l', pg_temp.as_(:L, 'public.spel_act(''' || (SELECT id FROM qr) || '''::uuid, ''vote'', ''0'')');
SELECT pg_temp.at_((SELECT id FROM qr), :L, 6);
UPDATE public.spel_rooms SET pub = pub || jsonb_build_object('dl', now() - interval '5 seconds') WHERE id = (SELECT id FROM qr);
INSERT INTO c SELECT 'v3o', pg_temp.as_(:O, 'public.spel_act(''' || (SELECT id FROM qr) || '''::uuid, ''vote'', ''0'')');
INSERT INTO r SELECT 'T05-04 an answer after the deadline (+2 s grace) is refused: too_late', pg_temp.e('v3o') LIKE '%too_late%', left(pg_temp.e('v3o'), 120);
INSERT INTO c SELECT 't3', pg_temp.as_(:A, 'public.quiz_tick(''' || (SELECT id FROM qr) || '''::uuid)');
INSERT INTO r SELECT 'guard: round 3 closed by quiz_tick', pg_temp.j('t3')->>'phase' = 'result', left(coalesce(pg_temp.e('t3'), pg_temp.j('t3')->>'phase'), 120);
INSERT INTO c SELECT 'end', pg_temp.as_(:A, 'public.spel_act(''' || (SELECT id FROM qr) || '''::uuid, ''next'')');
INSERT INTO r SELECT 'guard: the last next = end (not aborted)', pg_temp.j('end')->>'phase' = 'end' AND NOT coalesce((pg_temp.j('end')->'pub'->>'aborted')::boolean, false),
  left(coalesce(pg_temp.e('end'), pg_temp.j('end')->>'pub'), 200);
INSERT INTO r SELECT 'T05-09 awards: Lisa has the longest run of right answers (3) and the fastest average (4 s)',
  pg_temp.j('end')->'pub'->'awards'->'streak'->>'name' = 'Lisa' AND (pg_temp.j('end')->'pub'->'awards'->'streak'->>'n')::int = 3
  AND pg_temp.j('end')->'pub'->'awards'->'fast'->>'name' = 'Lisa' AND (pg_temp.j('end')->'pub'->'awards'->'fast'->>'ms')::int = 4000,
  coalesce(pg_temp.j('end')->'pub'->>'awards', '');
-- answers: Lisa 3 of 3 right, Oskar 0 of 1, Anton 1 of 2 → 4 of 6 right = 67 %
INSERT INTO r SELECT 'T05-09 awards: the gang''s % right (4 of 6 = 67)', (pg_temp.j('end')->'pub'->'awards'->>'pct')::int = 67 AND (pg_temp.j('end')->'pub'->'awards'->>'n')::int = 6,
  coalesce(pg_temp.j('end')->'pub'->>'awards', '');
INSERT INTO r SELECT 'T05-09 the end board = the totals (Lisa 2700 first)', pg_temp.j('end')->'pub'->'board'->0->>'name' = 'Lisa'
  AND (pg_temp.j('end')->'pub'->'board'->0->>'score')::int = 2700, coalesce(pg_temp.j('end')->'pub'->>'board', '');
-- Kör igen: a new game starts from 0 (the history of game 1 is not counted)
INSERT INTO c SELECT 'lb', pg_temp.as_(:A, 'public.spel_act(''' || (SELECT id FROM qr) || '''::uuid, ''lobby'')');
INSERT INTO c SELECT 'st2', pg_temp.as_(:A, 'public.spel_act(''' || (SELECT id FROM qr) || '''::uuid, ''start'', null, ''{"game": "quiz", "goal": 3, "qs": [{"q": "Fråga ett?", "o": ["Rätt", "Fel"], "a": 0}, {"q": "Fråga två?", "o": ["Fel", "Rätt"], "a": 1}, {"q": "Fråga tre?", "o": ["Rätt", "Fel"], "a": 0}]}''::jsonb)');
INSERT INTO c SELECT 'g2l', pg_temp.as_(:L, 'public.spel_act(''' || (SELECT id FROM qr) || '''::uuid, ''vote'', ''1'')');
INSERT INTO c SELECT 'g2o', pg_temp.as_(:O, 'public.spel_act(''' || (SELECT id FROM qr) || '''::uuid, ''vote'', ''0'')');
INSERT INTO c SELECT 'g2a', pg_temp.as_(:A, 'public.spel_act(''' || (SELECT id FROM qr) || '''::uuid, ''vote'', ''1'')');
INSERT INTO r SELECT 'a new game starts from 0: Oskar 1000, Lisa 0 (not 2700)', pg_temp.score((SELECT id FROM qr), :O) = 1000 AND pg_temp.score((SELECT id FROM qr), :L) = 0,
  left(coalesce(pg_temp.e('g2a'), pg_temp.j('g2a')->'pub'->>'board'), 200);

-- ================= other games are not touched =================
INSERT INTO c SELECT 'va', pg_temp.as_(:A, 'public.spel_open(''00000000-0000-4000-8000-000000055902''::uuid, ''aldrig'')');
CREATE TEMP TABLE vr AS SELECT (pg_temp.j('va')->>'id')::uuid AS id;
GRANT ALL ON vr TO PUBLIC;
INSERT INTO c SELECT 'vl0', pg_temp.as_(:L, 'public.spel_open(''00000000-0000-4000-8000-000000055902''::uuid, null)');
INSERT INTO c SELECT 'vst', pg_temp.as_(:A, 'public.spel_act(''' || (SELECT id FROM vr) || '''::uuid, ''start'', null, ''{"game": "aldrig", "goal": 3, "np": 20}''::jsonb)');
INSERT INTO c SELECT 'vv1', pg_temp.as_(:L, 'public.spel_act(''' || (SELECT id FROM vr) || '''::uuid, ''vote'', ''y'')');
INSERT INTO c SELECT 'vv2', pg_temp.as_(:L, 'public.spel_act(''' || (SELECT id FROM vr) || '''::uuid, ''vote'', ''n'')');
INSERT INTO r SELECT 'guard: Jag har aldrig keeps "change your answer" (no lock), no qt / dl in its pub',
  (SELECT val #>> '{}' FROM public.spel_inputs WHERE room_id = (SELECT id FROM vr) AND user_id = :L) = 'n' AND NOT (pg_temp.j('vst')->'pub' ? 'dl'),
  left(coalesce(pg_temp.e('vv2'), pg_temp.e('vst')), 200);

-- ================= quiz_tick / quiz_more: who may call =================
INSERT INTO c SELECT 'ts', pg_temp.as_(:S, 'public.quiz_tick(''' || (SELECT id FROM qr) || '''::uuid)');
INSERT INTO r SELECT 'quiz_tick: a stranger is refused', pg_temp.e('ts') LIKE '%not_in_room%' OR pg_temp.e('ts') LIKE '%not_member%', left(pg_temp.e('ts'), 120);
INSERT INTO r SELECT 'quiz_tick / quiz_more: no anon execute, authenticated yes',
  CASE WHEN to_regprocedure('public.quiz_tick(uuid)') IS NULL OR to_regprocedure('public.quiz_more(uuid)') IS NULL THEN false
       ELSE NOT has_function_privilege('anon', 'public.quiz_tick(uuid)', 'execute') AND NOT has_function_privilege('anon', 'public.quiz_more(uuid)', 'execute')
        AND has_function_privilege('authenticated', 'public.quiz_tick(uuid)', 'execute') AND has_function_privilege('authenticated', 'public.quiz_more(uuid)', 'execute') END, '';

-- quiz_more facts: check-ins of completed nights (Pitchers 3 nights, Bishops 1), Nisse (Lisa, a player, blocked him) is out,
-- tonight's check-in (Kebabhaket) is out, a ghost row is out
INSERT INTO public.drink_log (user_id, at, night, kind, bar_id, bar_name) VALUES
  (:A, now() - interval '3 days', now() - interval '2 days 19 hours', 'checkin', 'x-pit', 'Pitchers'),
  (:L, now() - interval '3 days', now() - interval '2 days 19 hours', 'checkin', 'x-pit', 'Pitchers'),
  (:A, now() - interval '10 days', now() - interval '9 days 19 hours', 'checkin', 'x-pit', 'Pitchers'),
  (:L, now() - interval '10 days', now() - interval '9 days 19 hours', 'checkin', 'x-bish', 'Bishops Arms'),
  (:N, now() - interval '3 days', now() - interval '2 days 19 hours', 'checkin', 'x-hem', 'Hemliga baren'),
  (:N, now() - interval '4 days', now() - interval '3 days 19 hours', 'checkin', 'x-hem', 'Hemliga baren'),
  (:O, now() - interval '1 hour', now() + interval '5 hours', 'checkin', 'x-keb', 'Kebabhaket'),
  (:O, now() - interval '5 days', now() - interval '4 days 19 hours', 'checkin', 'x-spok', 'Spökbaren');
UPDATE public.drink_log SET ghost = true WHERE user_id = :O AND bar_name = 'Spökbaren';
INSERT INTO public.user_medals (user_id, medal, earned_at, count) VALUES (:A, 'm1', now() - interval '5 days', 1), (:A, 'm2', now() - interval '5 days', 1),
  (:L, 'm1', now() - interval '5 days', 1), (:N, 'm1', now() - interval '5 days', 1), (:N, 'm2', now() - interval '5 days', 1), (:N, 'm3', now() - interval '5 days', 1);
INSERT INTO c SELECT 'qm', pg_temp.as_(:A, 'public.quiz_more(''' || (SELECT id FROM qr) || '''::uuid)');
INSERT INTO r SELECT 'T05-07 quiz_more bars: Pitchers first (3 nights), Bishops Arms; not tonight (Kebabhaket), not a ghost row, not Nisse''s bar',
  pg_temp.j('qm')->'bars'->0->>'name' = 'Pitchers' AND (pg_temp.j('qm')->'bars'->0->>'n')::int = 3 AND 'Bishops Arms' = ANY (pg_temp.names(pg_temp.j('qm')->'bars'))
  AND position('Kebabhaket' in pg_temp.j('qm')::text) = 0 AND position('Spökbaren' in pg_temp.j('qm')::text) = 0 AND position('Hemliga' in pg_temp.j('qm')::text) = 0,
  left(coalesce(pg_temp.j('qm')::text, pg_temp.e('qm')), 300);
INSERT INTO r SELECT 'T05-02 quiz_more: no Nisse anywhere (a PLAYER blocked him; he has the most medals)', position('Nisse' in coalesce(pg_temp.j('qm')::text, 'Nisse')) = 0
  AND pg_temp.j('qm')->'medals'->0->>'name' = 'Anton', left(coalesce(pg_temp.j('qm')->>'medals', ''), 200);
INSERT INTO r SELECT 'T05-07 quiz_more spread: Lisa 2 different bars, Anton 1; the k = the quiz_facts key',
  (SELECT (e->>'n')::int FROM jsonb_array_elements(pg_temp.j('qm')->'spread') e WHERE e->>'name' = 'Lisa') = 2
  AND (SELECT e->>'k' FROM jsonb_array_elements(pg_temp.j('qm')->'spread') e WHERE e->>'name' = 'Anton') = substr(md5('olnu-qf:' || (SELECT id FROM qr)::text || ':' || :A), 1, 10), '';
INSERT INTO r SELECT 'T05-05 quiz_more: no drink count key', pg_temp.j('qm') IS NOT NULL AND pg_temp.j('qm')::text !~ '"(beers|others|total|drinks|beer_count)"', '';
INSERT INTO c SELECT 'qms', pg_temp.as_(:S, 'public.quiz_more(''' || (SELECT id FROM qr) || '''::uuid)');
INSERT INTO r SELECT 'quiz_more: a stranger is refused (not_member)', pg_temp.e('qms') LIKE '%not_member%', left(pg_temp.e('qms'), 120);

SELECT k, ok, d FROM r;
SELECT 'quizspeed-0559 done', bool_and(coalesce(ok, false)), count(*) FROM r;
ROLLBACK;
