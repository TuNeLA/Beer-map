-- 0563 (lane bradar, I-164 Wave B): Radarn team dial, fair points, round history.
-- LOCAL / CI copy only. One transaction, ROLLBACK at the end. Runs the migration twice (idempotent).
-- The test also adds the ONE coordinator hook line to olnu_party_next INSIDE this transaction (only when 0563 is loaded), the same
-- text as in the lane DONE "Needs coordinator", so it tests what goes live after the hooks file.
-- usage:
--   psql -d brd_lf -X -v ON_ERROR_STOP=1 -v mig=supabase/migrations/0563_radarn_team.sql -f supabase/tests/radarn-0563.test.sql
-- Old code proof: the same database with -v mig=/dev/null (no 0563, no hook) → the T10-01 / T10-04 / T10-12 lines print |f|
--   and the last line is "radarn-0563 done|f|". Lines marked "guard" also pass on the old code.
-- Prints "name|ok|detail" lines; any "|f|" = fail. Last line: "radarn-0563 done|t|<n>".
\pset format unaligned
\pset tuples_only on
BEGIN;
\i :mig
\i :mig
-- the coordinator hook (see the header of 0563): only when 0563 is loaded
DO $$
DECLARE d text; a text := 'if not p_force and not v_all then return false; end if;';
BEGIN
  IF to_regprocedure('public.olnu_vagen_next(uuid)') IS NULL THEN RETURN; END IF;
  d := pg_get_functiondef('public.olnu_party_next(uuid,boolean)'::regprocedure);
  IF position('olnu_vagen_next' in d) > 0 THEN RETURN; END IF;
  IF position(a in d) = 0 THEN RAISE EXCEPTION 'hook anchor not found'; END IF;
  EXECUTE replace(d, a, a || chr(10) || '  if r.game = ''vagen'' then return public.olnu_vagen_next(p_room); end if;   -- bradar 0563');
END $$;
CREATE TEMP TABLE r (k text, ok boolean, d text);
GRANT ALL ON r TO PUBLIC;
INSERT INTO auth.users (id, aud, role, is_anonymous) SELECT u::uuid, 'authenticated', 'authenticated', true FROM unnest(array[
  '00000000-0000-4000-8000-0000000563a1', '00000000-0000-4000-8000-0000000563b2', '00000000-0000-4000-8000-0000000563c3',
  '00000000-0000-4000-8000-0000000563d4', '00000000-0000-4000-8000-0000000563e5']) u;
INSERT INTO public.groups (id, name, code, created_by) VALUES
  ('00000000-0000-4000-8000-000000056301', 'Radargänget', 'RDRA63', '00000000-0000-4000-8000-0000000563a1');
INSERT INTO public.group_members (group_id, user_id, display_name) SELECT '00000000-0000-4000-8000-000000056301', u::uuid, n
  FROM (VALUES ('00000000-0000-4000-8000-0000000563a1', 'Anton'), ('00000000-0000-4000-8000-0000000563b2', 'Lisa'),
               ('00000000-0000-4000-8000-0000000563c3', 'Oskar'), ('00000000-0000-4000-8000-0000000563d4', 'Nisse')) v(u, n);
-- E (…e5) is NOT a member of the group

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
CREATE TEMP TABLE rm (id uuid, code text);
GRANT ALL ON rm TO PUBLIC;
CREATE OR REPLACE FUNCTION pg_temp.j(k text) RETURNS jsonb LANGUAGE sql AS $$ SELECT CASE WHEN v LIKE 'ERR:%' THEN NULL ELSE v::jsonb END FROM c WHERE c.k = $1 $$;
CREATE OR REPLACE FUNCTION pg_temp.e(k text) RETURNS text LANGUAGE sql AS $$ SELECT CASE WHEN v LIKE 'ERR:%' THEN v ELSE '' END FROM c WHERE c.k = $1 $$;
CREATE OR REPLACE FUNCTION pg_temp.rid() RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM rm $$;
CREATE OR REPLACE FUNCTION pg_temp.room() RETURNS public.party_rooms LANGUAGE sql AS $$ SELECT * FROM public.party_rooms WHERE id = (SELECT id FROM rm) $$;
-- the seer now, and the n-th guesser (order of the game)
CREATE OR REPLACE FUNCTION pg_temp.seer() RETURNS uuid LANGUAGE sql AS $$
  SELECT p.user_id FROM public.party_players p WHERE p.room_id = (SELECT id FROM rm) AND p.k = (pg_temp.room()).pub->>'psy_k' $$;
CREATE OR REPLACE FUNCTION pg_temp.g(n int) RETURNS uuid LANGUAGE sql AS $$
  SELECT p.user_id FROM public.party_players p WHERE p.room_id = (SELECT id FROM rm) AND p.in_game AND p.status = 'in'
     AND p.k IS DISTINCT FROM (pg_temp.room()).pub->>'psy_k' ORDER BY p.ord OFFSET n - 1 LIMIT 1 $$;
CREATE OR REPLACE FUNCTION pg_temp.act(u uuid, a text, v text) RETURNS text LANGUAGE sql AS $$
  SELECT pg_temp.as_(u, 'public.party_act(''' || (SELECT id FROM rm) || '''::uuid, ''' || a || ''', ' || coalesce('''' || v || '''', 'null') || ', null)') $$;
CREATE OR REPLACE FUNCTION pg_temp.dial(u uuid, v text) RETURNS text LANGUAGE sql AS $$
  SELECT pg_temp.as_(u, 'public.olnu_vagen_dial(''' || (SELECT id FROM rm) || '''::uuid, ''' || v || ''')') $$;
CREATE OR REPLACE FUNCTION pg_temp.score(u uuid) RETURNS int LANGUAGE sql AS $$
  SELECT p.score FROM public.party_players p WHERE p.room_id = (SELECT id FROM rm) AND p.user_id = u $$;
CREATE OR REPLACE FUNCTION pg_temp.settarget(t int) RETURNS void LANGUAGE sql AS $$
  UPDATE public.party_rooms SET sec = sec || jsonb_build_object('target', t) WHERE id = (SELECT id FROM rm) $$;
\set A '''00000000-0000-4000-8000-0000000563a1'''
\set L '''00000000-0000-4000-8000-0000000563b2'''
\set O '''00000000-0000-4000-8000-0000000563c3'''
\set N '''00000000-0000-4000-8000-0000000563d4'''
\set E '''00000000-0000-4000-8000-0000000563e5'''

INSERT INTO c SELECT 'create', pg_temp.as_(:A, 'public.party_create(''00000000-0000-4000-8000-000000056301''::uuid, null, ''vagen'')');
INSERT INTO rm SELECT (pg_temp.j('create')->>'id')::uuid, pg_temp.j('create')->>'code';
INSERT INTO c SELECT 'jl', pg_temp.as_(:L, 'public.party_join(''' || (SELECT code FROM rm) || ''', null)');
INSERT INTO c SELECT 'jo', pg_temp.as_(:O, 'public.party_join(''' || (SELECT code FROM rm) || ''', null)');
INSERT INTO c SELECT 'jn', pg_temp.as_(:N, 'public.party_join(''' || (SELECT code FROM rm) || ''', null)');
-- ===== game 1: Lag (team dial), 3 rounds (3 is the server minimum) =====
INSERT INTO c SELECT 'start', pg_temp.as_(:A, 'public.party_act(''' || (SELECT id FROM rm) || '''::uuid, ''start'', null, ''{"game":"vagen","opts":{"mode":"lag","rounds":3},"list":["Kall soppa|Varm soppa","Lugn kväll|Vild kväll","Tyst film|Högljudd film"]}''::jsonb)');
INSERT INTO r SELECT 'guard: start → clue, round 1, 3 rounds', (pg_temp.room()).phase = 'clue' AND ((pg_temp.room()).pub->>'rounds')::int = 3, left(coalesce(pg_temp.e('start'), ''), 120);
INSERT INTO c SELECT 'done1', pg_temp.act(pg_temp.seer(), 'done', null);
INSERT INTO r SELECT 'T10-01 clue → guess in Lag: pub.mode lag, no dial yet, rk dial:1:0', (pg_temp.room()).phase = 'guess' AND (pg_temp.room()).pub->>'mode' = 'lag'
  AND jsonb_typeof((pg_temp.room()).pub->'dial') IS DISTINCT FROM 'object' AND (pg_temp.room()).pub->>'rk' = 'dial:1:0', ((pg_temp.room()).pub - 'order')::text;
INSERT INTO c SELECT 'sdial', pg_temp.dial(pg_temp.seer(), '30');
INSERT INTO r SELECT 'T10-01 the seer cannot move the dial (not_now)', pg_temp.e('sdial') LIKE '%not_now%', pg_temp.e('sdial');
INSERT INTO c SELECT 'edial', pg_temp.dial(:E, '30');
INSERT INTO r SELECT 'T10-01 a non-member cannot move the dial (not_in_room)', pg_temp.e('edial') LIKE '%not_in_room%', pg_temp.e('edial');
INSERT INTO c SELECT 'bdial', pg_temp.dial(pg_temp.g(1), '101');
INSERT INTO r SELECT 'T10-01 a dial value over 100 is refused', pg_temp.e('bdial') LIKE '%invalid_answer%', pg_temp.e('bdial');
INSERT INTO c SELECT 'd1', pg_temp.dial(pg_temp.g(1), '60');
INSERT INTO r SELECT 'T10-01 a guesser moves the ONE dial: pub.dial {val 60, n 1}, rk dial:1:1, the mover in hands',
  (pg_temp.room()).pub->'dial'->>'val' = '60' AND (pg_temp.room()).pub->'dial'->>'n' = '1' AND (pg_temp.room()).pub->>'rk' = 'dial:1:1'
  AND jsonb_array_length((pg_temp.room()).pub->'hands') = 1 AND pg_temp.j('d1')->>'val' = '60' AND NOT (pg_temp.j('d1') ? 'name'), coalesce(pg_temp.e('d1'), '') || ((pg_temp.room()).pub->'dial')::text;
-- two lock on 60, then the third moves the dial: the locks are for the OLD value and no longer count
INSERT INTO c SELECT 'l1', pg_temp.act(pg_temp.g(1), 'slide', '60');
INSERT INTO c SELECT 'l2', pg_temp.act(pg_temp.g(2), 'slide', '60');
INSERT INTO c SELECT 'd2', pg_temp.dial(pg_temp.g(3), '41');
INSERT INTO c SELECT 'vw', pg_temp.act(pg_temp.g(3), 'slide', '41');
INSERT INTO r SELECT 'T10-01 a dial move undoes the locks (still guess; only the mover locked: 1 done)', (pg_temp.room()).phase = 'guess'
  AND (SELECT count(*) FROM jsonb_array_elements(pg_temp.j('vw')->'players') p WHERE (p->>'done')::boolean) = 1
  AND jsonb_array_length((pg_temp.room()).pub->'hands') = 2, coalesce(pg_temp.e('vw'), '') || ((pg_temp.room()).pub->'dial')::text;
SELECT pg_temp.settarget(40);
INSERT INTO c SELECT 'l1b', pg_temp.act(pg_temp.g(1), 'slide', '41');
INSERT INTO c SELECT 'l2b', pg_temp.act(pg_temp.g(2), 'slide', '41');
INSERT INTO r SELECT 'T10-01 all locked → score: ONE team score (dial 41, target 40 = 4) for every player, the seer too',
  (pg_temp.room()).phase = 'score' AND ((pg_temp.room()).pub->>'team_pts')::int = 4 AND ((pg_temp.room()).pub->>'team')::int = 4
  AND ((pg_temp.room()).pub->>'team_max')::int = 4 AND (SELECT bool_and(p.score = 4) FROM public.party_players p WHERE p.room_id = pg_temp.rid() AND p.in_game),
  (SELECT string_agg(p.name || '=' || p.score, ',') FROM public.party_players p WHERE p.room_id = pg_temp.rid()) || ' ' || coalesce((pg_temp.room()).pub->>'team_pts', '-');
INSERT INTO r SELECT 'T10-12 round history: hist[0] = {r 1, target 40, val 41, pts 4, the seer, the scale}',
  (pg_temp.room()).pub->'hist'->0->>'target' = '40' AND (pg_temp.room()).pub->'hist'->0->>'val' = '41' AND (pg_temp.room()).pub->'hist'->0->>'pts' = '4'
  AND (pg_temp.room()).pub->'hist'->0->>'psy_k' = (pg_temp.room()).pub->>'psy_k' AND jsonb_array_length((pg_temp.room()).pub->'hist'->0->'scale') = 2,
  coalesce(((pg_temp.room()).pub->'hist')::text, 'no hist');
INSERT INTO c SELECT 'ldial', pg_temp.dial(pg_temp.g(1), '20');
INSERT INTO r SELECT 'guard: no dial move after the reveal (not_now)', pg_temp.e('ldial') LIKE '%not_now%', pg_temp.e('ldial');
-- block (0557): a viewer who blocked the last dial mover sees no name on the dial and the mover is not in hands
CREATE TEMP TABLE bk AS SELECT pg_temp.g(1) AS viewer, pg_temp.g(3) AS mover, (SELECT p.k FROM public.party_players p WHERE p.room_id = pg_temp.rid() AND p.user_id = pg_temp.g(3)) AS mk;
GRANT ALL ON bk TO PUBLIC;
INSERT INTO public.user_blocks (blocker, blocked, active, name) SELECT viewer, mover, true, 'x' FROM bk;
INSERT INTO c SELECT 'bv', pg_temp.as_((SELECT viewer FROM bk), 'public.party_state(''' || pg_temp.rid() || '''::uuid, 0)');
INSERT INTO r SELECT 'privacy: a blocked dial mover has no name on the dial and is not in hands (0557 scrub)',
  pg_temp.j('bv')->'pub'->'dial'->>'k' = (SELECT mk FROM bk) AND pg_temp.j('bv')->'pub'->'dial'->>'name' IS NULL
  AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(pg_temp.j('bv')->'pub'->'hands') h WHERE h->>'k' = (SELECT mk FROM bk))
  AND jsonb_array_length(pg_temp.j('bv')->'pub'->'hands') = 1, coalesce(pg_temp.e('bv'), '') || coalesce((pg_temp.j('bv')->'pub'->'dial')::text, '-');
UPDATE public.user_blocks SET active = false WHERE blocker = (SELECT viewer FROM bk);
INSERT INTO c SELECT 'next1', pg_temp.act(:A, 'next', null);
INSERT INTO r SELECT 'guard: next → round 2 clue, a new seer, dial reset', (pg_temp.room()).phase = 'clue' AND (pg_temp.room()).round = 2
  AND jsonb_typeof((pg_temp.room()).pub->'dial') IS DISTINCT FROM 'object', ((pg_temp.room()).pub - 'order' - 'hist')::text;
INSERT INTO c SELECT 'done2', pg_temp.act(pg_temp.seer(), 'done', null);
SELECT pg_temp.settarget(50);
-- T10-04: nobody moves the dial, everybody locks on the start value → 0 points (old code: always-50 got points)
INSERT INTO c SELECT 'f1', pg_temp.act(pg_temp.g(1), 'slide', '50');
INSERT INTO c SELECT 'f2', pg_temp.act(pg_temp.g(2), 'slide', '50');
INSERT INTO c SELECT 'f3', pg_temp.act(pg_temp.g(3), 'slide', '50');
INSERT INTO r SELECT 'T10-04 no free points: a dial nobody moved scores 0 (target 50, everybody locked 50)', (pg_temp.room()).phase = 'score'
  AND ((pg_temp.room()).pub->>'team_pts')::int = 0 AND (SELECT bool_and(p.score = 4) FROM public.party_players p WHERE p.room_id = pg_temp.rid() AND p.in_game),
  (SELECT string_agg(p.name || '=' || p.score, ',') FROM public.party_players p WHERE p.room_id = pg_temp.rid()) || ' ' || coalesce((pg_temp.room()).pub->>'team_pts', '-');
-- round 3: the team misses by 30 → 0
INSERT INTO c SELECT 'next2', pg_temp.act(:A, 'next', null);
INSERT INTO c SELECT 'done4', pg_temp.act(pg_temp.seer(), 'done', null);
SELECT pg_temp.settarget(20);
INSERT INTO c SELECT 'd3', pg_temp.dial(pg_temp.g(2), '50');
INSERT INTO c SELECT 'm1', pg_temp.act(pg_temp.g(1), 'slide', '50');
INSERT INTO c SELECT 'm2', pg_temp.act(pg_temp.g(2), 'slide', '50');
INSERT INTO c SELECT 'm3', pg_temp.act(pg_temp.g(3), 'slide', '50');
INSERT INTO r SELECT 'T10-01 round 3 scored as a team (a miss by 30 = 0)', (pg_temp.room()).phase = 'score' AND (pg_temp.room()).round = 3 AND ((pg_temp.room()).pub->>'team_pts')::int IS NOT DISTINCT FROM 0,
  (pg_temp.room()).phase || ' ' || (pg_temp.room()).round;
INSERT INTO c SELECT 'end1', pg_temp.act(:A, 'next', null);
INSERT INTO r SELECT 'T10-12 end: team 4 of 12, 3 rounds in hist, everybody with the top score wins', (pg_temp.room()).phase = 'end'
  AND ((pg_temp.room()).pub->>'team')::int = 4 AND ((pg_temp.room()).pub->>'team_max')::int = 12 AND jsonb_array_length((pg_temp.room()).pub->'hist') = 3
  AND jsonb_array_length((pg_temp.room()).pub->'winners') = 4, coalesce((pg_temp.room()).pub->>'team', '-') || ' ' || coalesce(((pg_temp.room()).pub->'winners')::text, '-');

-- ===== game 2: Var och en (solo), the new bands =====
INSERT INTO c SELECT 'start2', pg_temp.as_(:A, 'public.party_act(''' || (SELECT id FROM rm) || '''::uuid, ''start'', null, ''{"game":"vagen","opts":{"mode":"solo","rounds":3},"list":["Kall soppa|Varm soppa","Lugn kväll|Vild kväll","Tyst film|Högljudd film"]}''::jsonb)');
INSERT INTO c SELECT 'done3', pg_temp.act(pg_temp.seer(), 'done', null);
INSERT INTO r SELECT 'guard: Var och en: pub.mode solo, rk slide:1', (pg_temp.room()).phase = 'guess' AND (pg_temp.room()).pub->>'rk' = 'slide:1'
  AND coalesce((pg_temp.room()).pub->>'mode', 'solo') = 'solo', ((pg_temp.room()).pub - 'order')::text;
INSERT INTO c SELECT 'sd', pg_temp.dial(pg_temp.g(1), '30');
INSERT INTO r SELECT 'T10-01 no team dial in Var och en (not_now)', pg_temp.e('sd') LIKE '%not_now%' OR pg_temp.e('sd') LIKE '%does not exist%', pg_temp.e('sd');
SELECT pg_temp.settarget(50);
CREATE TEMP TABLE gs AS SELECT pg_temp.g(1) AS g1, pg_temp.g(2) AS g2, pg_temp.g(3) AS g3, pg_temp.seer() AS s;
GRANT ALL ON gs TO PUBLIC;
INSERT INTO c SELECT 's1', pg_temp.act((SELECT g1 FROM gs), 'slide', '52');   -- d 2  → 4
INSERT INTO c SELECT 's2', pg_temp.act((SELECT g2 FROM gs), 'slide', '62');   -- d 12 → 2
INSERT INTO c SELECT 's3', pg_temp.act((SELECT g3 FROM gs), 'slide', '70');   -- d 20 → 0 (old: 1)
INSERT INTO r SELECT 'T10-04 Var och en bands: d 2 = 4, d 12 = 2, d 20 = 0 (old +-25 band gave 1); the seer gets the average 2',
  (pg_temp.room()).phase = 'score' AND pg_temp.score((SELECT g1 FROM gs)) = 4 AND pg_temp.score((SELECT g2 FROM gs)) = 2
  AND pg_temp.score((SELECT g3 FROM gs)) = 0 AND pg_temp.score((SELECT s FROM gs)) = 2,
  (SELECT string_agg(p.name || '=' || p.score, ',') FROM public.party_players p WHERE p.room_id = pg_temp.rid());

-- grants
INSERT INTO r SELECT 'grants: olnu_vagen_dial is for authenticated, not anon; olnu_vagen_next is internal',
  CASE WHEN to_regprocedure('public.olnu_vagen_next(uuid)') IS NULL THEN false ELSE
  has_function_privilege('authenticated', 'public.olnu_vagen_dial(uuid,text)', 'execute') AND NOT has_function_privilege('anon', 'public.olnu_vagen_dial(uuid,text)', 'execute')
  AND NOT has_function_privilege('authenticated', 'public.olnu_vagen_next(uuid)', 'execute') END, '';

SELECT k, ok, d FROM r;
SELECT 'radarn-0563 done', bool_and(coalesce(ok, false)), count(*) FROM r;
ROLLBACK;
