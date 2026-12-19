-- 0561 (lane bgissa, owner I-164 Wave B): 🎯 Gissa gänget. Everyone answers, everyone guesses the gang; points ONLY for good
-- guesses; no point or penalty for the smaller side, for "Jag har" or for the most named player; host-driven reveal step;
-- block rules of 0557 in the new guess and in the new result lists.
-- LOCAL / CI copy only (rh_lf after the release files). One transaction, ROLLBACK at the end. Runs the migration twice.
-- The coordinator hook (one line in olnu_spel_close, see the 0561 header) is spliced in HERE, in this transaction only,
-- from the function's own current text (pg_get_functiondef), the same way the coordinator will add it.
-- usage:
--   psql -d rh_lf -X -v ON_ERROR_STOP=1 -v mig=supabase/migrations/0561_gissa_ganget.sql -f supabase/tests/gissa-0561.test.sql
-- Old code proof: the same database with -v mig=/dev/null → every line not marked "guard" prints |f| and the last line is
--   "gissa-0561 done|f|".
-- Prints "name|ok|detail" lines; any "|f|" = fail. Last line: "gissa-0561 done|t|".
\pset format unaligned
\pset tuples_only on
BEGIN;
\i :mig
\i :mig
-- the coordinator hook (test copy): first line of the 'vote' branch of olnu_spel_close
DO $h$
DECLARE d text := pg_get_functiondef('public.olnu_spel_close(uuid)'::regprocedure);
BEGIN
  IF position('bgissa 0561' in d) = 0 THEN
    d := replace(d, $x$elsif r.phase = 'vote' then$x$, $x$elsif r.phase = 'vote' then
    if r.game in ('vem', 'aldrig', 'hellre') and to_regprocedure('public.olnu_gissa_close(uuid)') is not null then
      if public.olnu_gissa_close(p_room) then return; end if; end if;   -- bgissa 0561$x$);
    EXECUTE d;
  END IF;
END $h$;
CREATE TEMP TABLE r (k text, ok boolean, d text);
GRANT ALL ON r TO PUBLIC;
-- users: A Anton (host), L Lisa, O Oskar, N Nisse, S a stranger (not in the group)
INSERT INTO auth.users (id, aud, role, is_anonymous) SELECT u::uuid, 'authenticated', 'authenticated', true FROM unnest(array[
  '00000000-0000-4000-8000-0000005610a1', '00000000-0000-4000-8000-0000005610b2', '00000000-0000-4000-8000-0000005610c3',
  '00000000-0000-4000-8000-0000005610d4', '00000000-0000-4000-8000-0000005610e5']) u;
INSERT INTO public.groups (id, name, code, created_by) VALUES ('00000000-0000-4000-8000-000000056101', 'Gissgänget', 'GSSA62', '00000000-0000-4000-8000-0000005610a1');
INSERT INTO public.group_members (group_id, user_id, display_name) SELECT '00000000-0000-4000-8000-000000056101'::uuid, u::uuid, n
  FROM (VALUES ('00000000-0000-4000-8000-0000005610a1', 'Anton'), ('00000000-0000-4000-8000-0000005610b2', 'Lisa'),
               ('00000000-0000-4000-8000-0000005610c3', 'Oskar'), ('00000000-0000-4000-8000-0000005610d4', 'Nisse')) v(u, n);

CREATE TEMP TABLE sr (id uuid);
GRANT ALL ON sr TO PUBLIC;
CREATE TEMP TABLE c (k text primary key, v text);
GRANT ALL ON c TO PUBLIC;
CREATE OR REPLACE FUNCTION pg_temp.claim(p uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p::text, true);
END $$;
-- calls as a user; an error comes back as 'ERR:<message>'
CREATE OR REPLACE FUNCTION pg_temp.open_(p uuid, g text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN PERFORM pg_temp.claim(p);
  BEGIN RETURN to_jsonb(public.spel_open('00000000-0000-4000-8000-000000056101'::uuid, g))::text; EXCEPTION WHEN others THEN RETURN 'ERR:' || sqlerrm; END;
END $$;
CREATE OR REPLACE FUNCTION pg_temp.act(p uuid, a text, v text, d jsonb) RETURNS text LANGUAGE plpgsql AS $$
BEGIN PERFORM pg_temp.claim(p);
  BEGIN RETURN to_jsonb(public.spel_act((SELECT id FROM sr), a, v, d))::text; EXCEPTION WHEN others THEN RETURN 'ERR:' || sqlerrm; END;
END $$;
CREATE OR REPLACE FUNCTION pg_temp.gg(p uuid, v text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN PERFORM pg_temp.claim(p);
  BEGIN RETURN to_jsonb(public.gissa_guess((SELECT id FROM sr), v))::text; EXCEPTION WHEN others THEN RETURN 'ERR:' || sqlerrm; END;
END $$;
CREATE OR REPLACE FUNCTION pg_temp.step(p uuid, s int) RETURNS text LANGUAGE plpgsql AS $$
BEGIN PERFORM pg_temp.claim(p);
  BEGIN RETURN to_jsonb(public.gissa_step((SELECT id FROM sr), s))::text; EXCEPTION WHEN others THEN RETURN 'ERR:' || sqlerrm; END;
END $$;
CREATE OR REPLACE FUNCTION pg_temp.st(p uuid) RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN PERFORM pg_temp.claim(p);
  BEGIN RETURN public.spel_state((SELECT id FROM sr), 0); EXCEPTION WHEN others THEN RETURN jsonb_build_object('err', sqlerrm); END;
END $$;
CREATE OR REPLACE FUNCTION pg_temp.j(k text) RETURNS jsonb LANGUAGE sql AS $$ SELECT CASE WHEN v LIKE 'ERR:%' THEN NULL ELSE v::jsonb END FROM c WHERE c.k = $1 $$;
CREATE OR REPLACE FUNCTION pg_temp.e(k text) RETURNS text LANGUAGE sql AS $$ SELECT CASE WHEN v LIKE 'ERR:%' THEN v ELSE '' END FROM c WHERE c.k = $1 $$;
CREATE OR REPLACE FUNCTION pg_temp.ks(x jsonb) RETURNS text[] LANGUAGE sql AS $$ SELECT coalesce(array(SELECT e->>'k' FROM jsonb_array_elements(coalesce(x, '[]'::jsonb)) e ORDER BY 1), '{}') $$;
CREATE OR REPLACE FUNCTION pg_temp.score(u uuid) RETURNS int LANGUAGE sql AS $$ SELECT score FROM public.spel_players WHERE room_id = (SELECT id FROM sr) AND user_id = u $$;
\set A '''00000000-0000-4000-8000-0000005610a1'''
\set L '''00000000-0000-4000-8000-0000005610b2'''
\set O '''00000000-0000-4000-8000-0000005610c3'''
\set N '''00000000-0000-4000-8000-0000005610d4'''
\set S '''00000000-0000-4000-8000-0000005610e5'''

-- ================= seats =================
INSERT INTO c SELECT 'oa', pg_temp.open_(:A, 'hellre');
INSERT INTO sr SELECT (pg_temp.j('oa')->>'id')::uuid;
INSERT INTO c SELECT 'ol', pg_temp.open_(:L, null);
INSERT INTO c SELECT 'oo', pg_temp.open_(:O, null);
INSERT INTO c SELECT 'on', pg_temp.open_(:N, null);
CREATE TEMP TABLE kk AS SELECT public.olnu_spel_k((SELECT id FROM sr), :A::uuid) AS ka, public.olnu_spel_k((SELECT id FROM sr), :L::uuid) AS kl,
  public.olnu_spel_k((SELECT id FROM sr), :O::uuid) AS ko, public.olnu_spel_k((SELECT id FROM sr), :N::uuid) AS kn;
GRANT ALL ON kk TO PUBLIC;
INSERT INTO r SELECT 'guard: 4 seated players in the hellre lobby', (SELECT count(*) FROM public.spel_players WHERE room_id = (SELECT id FROM sr) AND seat = 'play') = 4,
  left(pg_temp.e('oa') || pg_temp.e('ol') || pg_temp.e('oo') || pg_temp.e('on'), 160);

-- ================= hellre: guess the majority =================
INSERT INTO c SELECT 'h0', pg_temp.act(:A, 'start', null, '{"game":"hellre","goal":3,"np":50,"deck":{"dry":true,"hot":false}}'::jsonb);
INSERT INTO c SELECT 'hlobbyg', pg_temp.gg(:S, 'a');
INSERT INTO r SELECT 'a stranger (not in the group) cannot guess', pg_temp.e('hlobbyg') LIKE '%not_in_room%', pg_temp.e('hlobbyg');
INSERT INTO c SELECT 'hbad', pg_temp.gg(:A, 'c');
INSERT INTO r SELECT 'hellre: a guess is a or b only', pg_temp.e('hbad') LIKE '%invalid_guess%', pg_temp.e('hbad');
-- guesses first (the client sends the guess before the answer), then the answers: A a, L a, O b, N pass -> 2 a vs 1 b, truth a
INSERT INTO c SELECT 'hgA', pg_temp.gg(:A, 'a');
INSERT INTO c SELECT 'hgL', pg_temp.gg(:L, 'b');
INSERT INTO c SELECT 'hgO', pg_temp.gg(:O, 'a');
INSERT INTO c SELECT 'hgN', pg_temp.gg(:N, 'a');
INSERT INTO c SELECT 'hgOread', pg_temp.gg(:O, null);
INSERT INTO r SELECT 'gissa_guess(room, null) reads my guess', pg_temp.j('hgOread')->>'g' = 'a' AND pg_temp.j('hgA')->>'ok' = 'true', left(coalesce(pg_temp.j('hgOread')::text, pg_temp.e('hgOread')), 160);
INSERT INTO c SELECT 'hvA', pg_temp.act(:A, 'vote', 'a', null);
INSERT INTO c SELECT 'hvL', pg_temp.act(:L, 'vote', 'a', null);
INSERT INTO c SELECT 'hvO', pg_temp.act(:O, 'vote', 'b', null);
INSERT INTO c SELECT 'hvN', pg_temp.act(:N, 'vote', 'p', null);
CREATE TEMP TABLE h1 AS SELECT phase, pub FROM public.spel_rooms WHERE id = (SELECT id FROM sr);
GRANT ALL ON h1 TO PUBLIC;
INSERT INTO r SELECT 'guard: the last answer closes the round (result)', (SELECT phase FROM h1) = 'result', (SELECT phase FROM h1);
INSERT INTO r SELECT 'hellre: pub.res.gs = truth a, right = Anton, Oskar, Nisse (Lisa wrong)',
  (SELECT pub->'res'->'gs'->>'truth' FROM h1) = 'a'
  AND pg_temp.ks((SELECT pub->'res'->'gs'->'right' FROM h1)) = (SELECT array(SELECT unnest(array[ka, ko, kn]) ORDER BY 1) FROM kk)
  AND pg_temp.ks((SELECT pub->'res'->'gs'->'wrong' FROM h1)) = (SELECT array[kl] FROM kk),
  left((SELECT (pub->'res'->'gs')::text FROM h1), 300);
INSERT INTO r SELECT 'hellre: points only for good guesses: Anton 1, Lisa 0, Oskar 2 ("ensam men klok": smaller side + right guess), Nisse 1 (passed, guessed right)',
  pg_temp.score(:A) = 1 AND pg_temp.score(:L) = 0 AND pg_temp.score(:O) = 2 AND pg_temp.score(:N) = 1,
  format('A %s L %s O %s N %s', pg_temp.score(:A), pg_temp.score(:L), pg_temp.score(:O), pg_temp.score(:N));
INSERT INTO r SELECT 'hellre: the smaller side gets no penalty point and there is no "drink" key (T04-01)', NOT ((SELECT pub->'res' FROM h1) ? 'drink'),
  left((SELECT (pub->'res')::text FROM h1), 200);
INSERT INTO r SELECT 'hellre: the old keys stay (a, b lists) and the board + game stats + reveal step 0 are in pub',
  jsonb_array_length((SELECT pub->'res'->'a' FROM h1)) = 2 AND jsonb_array_length((SELECT pub->'res'->'b' FROM h1)) = 1
  AND jsonb_array_length((SELECT pub->'board' FROM h1)) = 4 AND jsonb_array_length((SELECT pub->'gstat' FROM h1)) = 4 AND (SELECT pub->>'rv' FROM h1) = '0',
  left((SELECT (pub - 'res')::text FROM h1), 300);
INSERT INTO r SELECT 'hellre: the guess list shows each guess (a/b) and ok', jsonb_array_length((SELECT pub->'res'->'gs'->'g' FROM h1)) = 4
  AND (SELECT bool_and((e->>'ok')::boolean = (e->>'g' = 'a')) FROM jsonb_array_elements((SELECT pub->'res'->'gs'->'g' FROM h1)) e), '';
INSERT INTO r SELECT 'game stats: Oskar 1 right, 1 against the gang; Anton 1 with the gang',
  (SELECT bool_and(CASE WHEN e->>'k' = (SELECT ko FROM kk) THEN (e->>'r')::int = 1 AND (e->>'odd')::int = 1
                        WHEN e->>'k' = (SELECT ka FROM kk) THEN (e->>'maj')::int = 1 AND (e->>'odd')::int = 0 ELSE true END)
     FROM jsonb_array_elements((SELECT pub->'gstat' FROM h1)) e), left((SELECT (pub->'gstat')::text FROM h1), 300);
INSERT INTO c SELECT 'hlate', pg_temp.gg(:A, 'b');
INSERT INTO r SELECT 'a guess after the round closed = not_now', pg_temp.e('hlate') LIKE '%not_now%', pg_temp.e('hlate');
-- the host-driven reveal step
INSERT INTO c SELECT 'hsL', pg_temp.step(:L, 1);
INSERT INTO r SELECT 'reveal step: only the host (Lisa = not_host)', pg_temp.e('hsL') LIKE '%not_host%', pg_temp.e('hsL');
INSERT INTO c SELECT 'hsA', pg_temp.step(:A, 1);
INSERT INTO c SELECT 'hsA0', pg_temp.step(:A, 0);
INSERT INTO r SELECT 'reveal step: the host sets pub.rv = 1 for every phone; a step never goes back',
  (pg_temp.j('hsA')->'pub'->>'rv') = '1' AND (pg_temp.st(:O)->'pub'->>'rv') = '1' AND (pg_temp.j('hsA0')->'pub'->>'rv') = '1',
  left(pg_temp.e('hsA') || coalesce(pg_temp.j('hsA')->'pub'->>'rv', '-'), 160);
-- round 2: a tie (A a, L b) = nobody guessed right
INSERT INTO c SELECT 'hn', pg_temp.act(:A, 'next', null, null);
INSERT INTO c SELECT 'h2gA', pg_temp.gg(:A, 'a');
INSERT INTO c SELECT 'h2vA', pg_temp.act(:A, 'vote', 'a', null);
INSERT INTO c SELECT 'h2vL', pg_temp.act(:L, 'vote', 'b', null);
INSERT INTO c SELECT 'h2vO', pg_temp.act(:O, 'vote', 'p', null);
INSERT INTO c SELECT 'h2vN', pg_temp.act(:N, 'vote', 'p', null);
INSERT INTO r SELECT 'hellre tie: truth null, nobody right, scores unchanged (Anton still 1)',
  (SELECT pub->'res'->'gs'->'truth' FROM public.spel_rooms WHERE id = (SELECT id FROM sr)) = 'null'::jsonb
  AND jsonb_array_length((SELECT pub->'res'->'gs'->'right' FROM public.spel_rooms WHERE id = (SELECT id FROM sr))) = 0 AND pg_temp.score(:A) = 1,
  left((SELECT (pub->'res')::text FROM public.spel_rooms WHERE id = (SELECT id FROM sr)), 200);

-- ================= aldrig: guess how many have =================
INSERT INTO c SELECT 'aend', pg_temp.act(:A, 'end', null, null);
INSERT INTO c SELECT 'alob', pg_temp.act(:A, 'lobby', null, null);
INSERT INTO c SELECT 'a0', pg_temp.act(:A, 'start', null, '{"game":"aldrig","goal":3,"np":50,"deck":{"dry":true,"hot":false}}'::jsonb);
INSERT INTO c SELECT 'agN', pg_temp.gg(:N, '5');
INSERT INTO r SELECT 'aldrig: a guess is 0 .. the number of players (5 of 4 = invalid)', pg_temp.e('agN') LIKE '%invalid_guess%', pg_temp.e('agN');
INSERT INTO c SELECT 'agA', pg_temp.gg(:A, '1');
INSERT INTO c SELECT 'agL', pg_temp.gg(:L, '1');
INSERT INTO c SELECT 'agO', pg_temp.gg(:O, '02');
INSERT INTO c SELECT 'agN2', pg_temp.gg(:N, '0');
INSERT INTO c SELECT 'avA', pg_temp.act(:A, 'vote', 'y', null);
INSERT INTO c SELECT 'avL', pg_temp.act(:L, 'vote', 'n', null);
INSERT INTO c SELECT 'avO', pg_temp.act(:O, 'vote', 'y', null);
INSERT INTO c SELECT 'avN', pg_temp.act(:N, 'vote', 'n', null);
CREATE TEMP TABLE a1 AS SELECT phase, pub FROM public.spel_rooms WHERE id = (SELECT id FROM sr);
GRANT ALL ON a1 TO PUBLIC;
INSERT INTO r SELECT 'aldrig: truth = 2 have done it; right = Oskar only ("02" = 2)',
  (SELECT pub->'res'->'gs'->>'truth' FROM a1) = '2' AND pg_temp.ks((SELECT pub->'res'->'gs'->'right' FROM a1)) = (SELECT array[ko] FROM kk),
  left((SELECT (pub->'res'->'gs')::text FROM a1), 300);
INSERT INTO r SELECT 'aldrig: "Jag har" costs nothing and earns nothing (T03-02): Anton 0 (said "Jag har", wrong guess), Oskar 1 (right guess), Lisa 0, Nisse 0',
  pg_temp.score(:A) = 0 AND pg_temp.score(:O) = 1 AND pg_temp.score(:L) = 0 AND pg_temp.score(:N) = 0,
  format('A %s L %s O %s N %s', pg_temp.score(:A), pg_temp.score(:L), pg_temp.score(:O), pg_temp.score(:N));
INSERT INTO r SELECT 'aldrig: the storyteller is one of the "Jag har" players (story_k / story_name, an offer)',
  (SELECT pub->'res'->'gs'->>'story_k' FROM a1) IN (SELECT ka FROM kk UNION ALL SELECT ko FROM kk), left((SELECT (pub->'res'->'gs')::text FROM a1), 200);
INSERT INTO r SELECT 'game stats start again for a new game (game_no): 4 rows, Anton 1 guess', (SELECT bool_and((e->>'g')::int = 1) FROM jsonb_array_elements((SELECT pub->'gstat' FROM a1)) e),
  left((SELECT (pub->'gstat')::text FROM a1), 200);

-- ================= vem: guess whom the gang picks; block during the game =================
INSERT INTO c SELECT 'vend', pg_temp.act(:A, 'end', null, null);
INSERT INTO c SELECT 'vlob', pg_temp.act(:A, 'lobby', null, null);
INSERT INTO c SELECT 'v0', pg_temp.act(:A, 'start', null, '{"game":"vem","goal":3,"np":50,"deck":{"dry":true,"hot":false}}'::jsonb);
-- Lisa blocks Nisse during the game (0403): the two stay seated, each read hides the other
INSERT INTO public.user_blocks (blocker, blocked, active, name) VALUES ('00000000-0000-4000-8000-0000005610b2', '00000000-0000-4000-8000-0000005610d4', true, 'Nisse');
INSERT INTO c SELECT 'vgN', pg_temp.gg(:N, (SELECT kl FROM kk));
INSERT INTO r SELECT 'vem: a guess on a player hidden by a block = invalid_guess (0557 rule)', pg_temp.e('vgN') LIKE '%invalid_guess%', pg_temp.e('vgN');
INSERT INTO c SELECT 'vgA', pg_temp.gg(:A, (SELECT kl FROM kk));
INSERT INTO c SELECT 'vgL', pg_temp.gg(:L, (SELECT ko FROM kk));
INSERT INTO c SELECT 'vgO', pg_temp.gg(:O, (SELECT ko FROM kk));
INSERT INTO c SELECT 'vgN2', pg_temp.gg(:N, (SELECT ka FROM kk));
INSERT INTO r SELECT 'vem: guesses on seated players (me too) are taken', pg_temp.e('vgA') || pg_temp.e('vgO') || pg_temp.e('vgN2') = '',
  pg_temp.e('vgA') || pg_temp.e('vgO') || pg_temp.e('vgN2');
INSERT INTO c SELECT 'vvA', pg_temp.act(:A, 'vote', (SELECT kl FROM kk), null);
INSERT INTO c SELECT 'vvL', pg_temp.act(:L, 'vote', (SELECT ko FROM kk), null);
INSERT INTO c SELECT 'vvO', pg_temp.act(:O, 'vote', (SELECT kl FROM kk), null);
INSERT INTO c SELECT 'vvN', pg_temp.act(:N, 'vote', (SELECT ka FROM kk), null);
CREATE TEMP TABLE v1 AS SELECT phase, pub FROM public.spel_rooms WHERE id = (SELECT id FROM sr);
GRANT ALL ON v1 TO PUBLIC;
INSERT INTO r SELECT 'vem: the gang picked Lisa (2 votes); Anton guessed her = right; nobody else',
  (SELECT phase FROM v1) = 'result' AND (SELECT pub->'res'->'top' FROM v1) = (SELECT jsonb_build_array(kl) FROM kk)
  AND pg_temp.ks((SELECT pub->'res'->'gs'->'right' FROM v1)) = (SELECT array[ka] FROM kk),
  left((SELECT (pub->'res')::text FROM v1), 300);
INSERT INTO r SELECT 'vem: the most named player gets NO point (old code: +1 = "mest skyldiga", T02-02): Lisa 0, Anton 1',
  pg_temp.score(:L) = 0 AND pg_temp.score(:A) = 1, format('A %s L %s O %s N %s', pg_temp.score(:A), pg_temp.score(:L), pg_temp.score(:O), pg_temp.score(:N));
INSERT INTO r SELECT 'vem: the votes stay secret (counts only) and no single guess is listed (no "who guessed whom")',
  jsonb_array_length((SELECT pub->'res'->'gs'->'g' FROM v1)) = 0 AND NOT ((SELECT pub->'res' FROM v1) ? 'votes'), left((SELECT (pub->'res'->'gs')::text FROM v1), 200);
CREATE TEMP TABLE vl AS SELECT pg_temp.st(:L) AS v;
GRANT ALL ON vl TO PUBLIC;
INSERT INTO r SELECT 'block: Lisa''s read of the result hides Nisse in every new list (right, wrong, gstat, board)',
  NOT ((SELECT kn FROM kk) = ANY (pg_temp.ks((SELECT v->'pub'->'res'->'gs'->'wrong' FROM vl)) || pg_temp.ks((SELECT v->'pub'->'res'->'gs'->'right' FROM vl))
        || pg_temp.ks((SELECT v->'pub'->'gstat' FROM vl)) || pg_temp.ks((SELECT v->'pub'->'board' FROM vl))))
  AND jsonb_array_length((SELECT v->'pub'->'gstat' FROM vl)) = 3,
  left((SELECT (v->'pub'->'res'->'gs')::text FROM vl), 300);
INSERT INTO r SELECT 'block: Oskar (no block) still sees Nisse in the wrong list', (SELECT kn FROM kk) = ANY (pg_temp.ks(pg_temp.st(:O)->'pub'->'res'->'gs'->'wrong')), '';

-- ================= grants and the table =================
INSERT INTO r SELECT 'grants: guess + step for authenticated, not anon; the close is internal; spel_guesses has RLS and no client grant',
  CASE WHEN to_regprocedure('public.gissa_guess(uuid,text)') IS NULL OR to_regprocedure('public.gissa_step(uuid,integer)') IS NULL
         OR to_regprocedure('public.olnu_gissa_close(uuid)') IS NULL OR to_regclass('public.spel_guesses') IS NULL THEN false ELSE
  has_function_privilege('authenticated', 'public.gissa_guess(uuid,text)', 'execute') AND has_function_privilege('authenticated', 'public.gissa_step(uuid,integer)', 'execute')
  AND NOT has_function_privilege('anon', 'public.gissa_guess(uuid,text)', 'execute') AND NOT has_function_privilege('authenticated', 'public.olnu_gissa_close(uuid)', 'execute')
  AND (SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.spel_guesses'))
  AND NOT has_table_privilege('authenticated', 'public.spel_guesses', 'select') END, '';

SELECT k, ok, d FROM r;
SELECT 'gissa-0561 done', bool_and(coalesce(ok, false)), count(*) FROM r;
ROLLBACK;
