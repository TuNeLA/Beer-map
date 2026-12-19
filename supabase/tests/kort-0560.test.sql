-- 0560 (lane bkort, owner I-164 Wave B): 🃏 Skämskort judge reveal (pub.rv), reactions (pub.re), "Vem skrev vad?" (authors after
-- the crown), "Skriv egna kort" (write, moderation, report, mix into the deck), "Kvällens bästa svar" (end). Block rule of 0557 holds.
-- LOCAL / CI copy only (rh_lf). One transaction, ROLLBACK at the end. Runs the migration twice (idempotent).
-- usage:
--   psql -d rh_lf -X -v ON_ERROR_STOP=1 -v mig=supabase/migrations/0560_kort_reveal.sql -f supabase/tests/kort-0560.test.sql
-- Old code proof: the same database with -v mig=/dev/null stops at the first olnu_kort_bad call (the function does not exist).
-- Prints "name|ok|detail" lines; any "|f|" = fail. Last line: "kort-0560 done|t|".
\pset format unaligned
\pset tuples_only on
BEGIN;
\i :mig
\i :mig
CREATE TEMP TABLE r (k text, ok boolean, d text);
GRANT ALL ON r TO PUBLIC;
-- users: A Anton (host, judge of round 1), L Lisa, O Oskar, N Nisse, S a stranger (not in the group)
INSERT INTO auth.users (id, aud, role, is_anonymous) SELECT u::uuid, 'authenticated', 'authenticated', true FROM unnest(array[
  '00000000-0000-4000-8000-0000005600a1', '00000000-0000-4000-8000-0000005600b2', '00000000-0000-4000-8000-0000005600c3',
  '00000000-0000-4000-8000-0000005600d4', '00000000-0000-4000-8000-0000005600e5']) u;
INSERT INTO public.groups (id, name, code, created_by) VALUES
  ('00000000-0000-4000-8000-000000056001', 'Kortgänget', 'KRTS62', '00000000-0000-4000-8000-0000005600a1');
INSERT INTO public.group_members (group_id, user_id, display_name) SELECT '00000000-0000-4000-8000-000000056001'::uuid, u::uuid, n
  FROM (VALUES ('00000000-0000-4000-8000-0000005600a1', 'Anton'), ('00000000-0000-4000-8000-0000005600b2', 'Lisa'),
               ('00000000-0000-4000-8000-0000005600c3', 'Oskar'), ('00000000-0000-4000-8000-0000005600d4', 'Nisse')) v(u, n);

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
\set A '''00000000-0000-4000-8000-0000005600a1'''
\set L '''00000000-0000-4000-8000-0000005600b2'''
\set O '''00000000-0000-4000-8000-0000005600c3'''
\set N '''00000000-0000-4000-8000-0000005600d4'''
\set S '''00000000-0000-4000-8000-0000005600e5'''

-- ================= moderation (the same samples as tests/unit/bkort.test.mjs) =================
INSERT INTO r SELECT 'bad: OK lines pass', public.olnu_kort_bad('Oskars dansmoves på Mallis', 'w') IS NULL AND public.olnu_kort_bad('Det Lisa aldrig erkänner: ___.', 'b') IS NULL
  AND public.olnu_kort_bad('Ta en klunk vatten', 'w') IS NULL AND public.olnu_kort_bad('Korv som smakar barndom', 'w') IS NULL AND public.olnu_kort_bad('Vad gör gubbarna i skogen?', 'w') IS NULL
  AND public.olnu_kort_bad('Sju öl och 100 000 kr', 'w') IS NULL AND public.olnu_kort_bad('Lisa bjuder in till bastu', 'w') IS NULL, '';
INSERT INTO r SELECT 'bad: each rule stops its line', public.olnu_kort_bad('x', 'w') = 'length' AND public.olnu_kort_bad('Kort ___ och ___ här', 'b') = 'blanks'
  AND public.olnu_kort_bad('Ett ___ kort', 'w') = 'blanks' AND public.olnu_kort_bad('Kolla www.exempel.se', 'w') = 'link' AND public.olnu_kort_bad('Ring 070-123 45 67', 'w') = 'number'
  AND public.olnu_kort_bad('En 12-åring på bussen', 'w') = 'minor' AND public.olnu_kort_bad('Grannens ungar', 'w') = 'minor' AND public.olnu_kort_bad('Drick en till', 'w') = 'drink'
  AND public.olnu_kort_bad('Den som ___ BJUDER', 'b') = 'drink' AND public.olnu_kort_bad('Din blatte', 'w') = 'slur', '';

-- ================= lobby: write cards =================
INSERT INTO c SELECT 'oa', pg_temp.as_(:A, 'public.spel_open(''00000000-0000-4000-8000-000000056001''::uuid, ''kort'')');
CREATE TEMP TABLE sr AS SELECT (pg_temp.j('oa')->>'id')::uuid AS id;
GRANT ALL ON sr TO PUBLIC;
\set R '(SELECT id FROM sr)'
INSERT INTO c SELECT 'ol', pg_temp.as_(:L, 'public.spel_open(''00000000-0000-4000-8000-000000056001''::uuid, null)');
INSERT INTO c SELECT 'oo', pg_temp.as_(:O, 'public.spel_open(''00000000-0000-4000-8000-000000056001''::uuid, null)');
INSERT INTO c SELECT 'on', pg_temp.as_(:N, 'public.spel_open(''00000000-0000-4000-8000-000000056001''::uuid, null)');
INSERT INTO r SELECT 'guard: 4 players seated', (SELECT count(*) FROM public.spel_players WHERE room_id = (SELECT id FROM sr) AND seat = 'play') = 4, '';
INSERT INTO c SELECT 'w1', pg_temp.as_(:L, 'public.olnu_kort_act(''' || (SELECT id FROM sr) || '''::uuid, ''write'', null, ''{"kind":"w","t":"  Oskars   dansmoves på Mallis "}''::jsonb)');
INSERT INTO c SELECT 'w2', pg_temp.as_(:L, 'public.olnu_kort_act(''' || (SELECT id FROM sr) || '''::uuid, ''write'', null, ''{"kind":"b","t":"Det Lisa aldrig erkänner: _____."}''::jsonb)');
INSERT INTO c SELECT 'w3', pg_temp.as_(:L, 'public.olnu_kort_act(''' || (SELECT id FROM sr) || '''::uuid, ''write'', null, ''{"kind":"w","t":"Drick en till"}''::jsonb)');
INSERT INTO c SELECT 'w4', pg_temp.as_(:L, 'public.olnu_kort_act(''' || (SELECT id FROM sr) || '''::uuid, ''write'', null, ''{"kind":"w","t":"Lisas ex på Mallis"}''::jsonb)');
INSERT INTO c SELECT 'w5', pg_temp.as_(:L, 'public.olnu_kort_act(''' || (SELECT id FROM sr) || '''::uuid, ''write'', null, ''{"kind":"w","t":"Nisses gamla moped"}''::jsonb)');
INSERT INTO c SELECT 'w6', pg_temp.as_(:N, 'public.olnu_kort_act(''' || (SELECT id FROM sr) || '''::uuid, ''write'', null, ''{"kind":"w","t":"oskars DANSMOVES på mallis"}''::jsonb)');
INSERT INTO c SELECT 'w7', pg_temp.as_(:N, 'public.olnu_kort_act(''' || (SELECT id FROM sr) || '''::uuid, ''write'', null, ''{"kind":"w","t":"Nisses hemliga bastulåt"}''::jsonb)');
INSERT INTO c SELECT 'ws', pg_temp.as_(:S, 'public.olnu_kort_act(''' || (SELECT id FROM sr) || '''::uuid, ''write'', null, ''{"kind":"w","t":"En främling skriver"}''::jsonb)');
INSERT INTO r SELECT 'write: a white and a black card (spaces and the blank cleaned)', pg_temp.e('w1') = '' AND pg_temp.e('w2') = ''
  AND (SELECT txt FROM public.spel_kort_cards WHERE room_id = (SELECT id FROM sr) AND n = 1) = 'Oskars dansmoves på Mallis'
  AND (SELECT txt FROM public.spel_kort_cards WHERE room_id = (SELECT id FROM sr) AND n = 2) = 'Det Lisa aldrig erkänner: ___.', pg_temp.e('w1') || pg_temp.e('w2');
INSERT INTO r SELECT 'write: a drink push is stopped (bad_text:drink)', pg_temp.e('w3') LIKE '%bad_text:drink%', pg_temp.e('w3');
INSERT INTO r SELECT 'write: 3 cards per player, the 4th = too_many', pg_temp.e('w4') = '' AND pg_temp.e('w5') LIKE '%too_many%', pg_temp.e('w5');
INSERT INTO r SELECT 'write: the same text twice = same_card', pg_temp.e('w6') LIKE '%same_card%', pg_temp.e('w6');
INSERT INTO r SELECT 'write: a stranger cannot write (not_in_room)', pg_temp.e('ws') LIKE '%not_in_room%', pg_temp.e('ws');
INSERT INTO r SELECT 'write: the view comes back (one call = a fresh screen)', (pg_temp.j('w1')->'view'->>'phase') = 'lobby', left(c.v, 80) FROM c WHERE k = 'w1';

-- ================= start: the cards go into the deck =================
INSERT INTO c SELECT 'st', pg_temp.as_(:A, 'public.spel_act(''' || (SELECT id FROM sr) || '''::uuid, ''start'', null, ''{"game":"kort","goal":5,"nw":40,"bp":[1,1,1,1,1,1,1,1,1,1],"deck":{"dry":true,"hot":false}}''::jsonb)');
INSERT INTO r SELECT 'guard: start = pick, A is the judge', pg_temp.j('st')->>'phase' = 'pick' AND (SELECT sec->>'judge' FROM public.spel_rooms WHERE id = (SELECT id FROM sr)) = :A, pg_temp.e('st');
INSERT INTO c SELECT 'i0', pg_temp.as_(:O, 'public.olnu_kort_info(''' || (SELECT id FROM sr) || '''::uuid)');
-- own cards: the deck (white) + every hand. Without the 0566 round hook the white cards wait near the top of the deck; with it
-- (olnu_kort_mix before the first deal) they are already in a hand. Both are right: each card is in the game exactly once.
CREATE OR REPLACE FUNCTION pg_temp.own_w() RETURNS int[] LANGUAGE sql AS $$
  SELECT coalesce(array(SELECT y.x FROM (SELECT x::int AS x FROM jsonb_array_elements_text((SELECT sec->'white' FROM public.spel_rooms WHERE id = (SELECT id FROM sr))) x
    UNION ALL SELECT unnest(hand) FROM public.spel_players WHERE room_id = (SELECT id FROM sr)) y WHERE y.x >= 10000 ORDER BY y.x), '{}') $$;
INSERT INTO r SELECT 'mix: own white cards are in the game (deck top or a hand, once each), the black card is the next prompt',
  pg_temp.own_w() = '{10001,10003,10004}'::int[]
  AND (SELECT (sec->'black'->>0)::int = 10002 OR (pub->>'black')::int = 10002 FROM public.spel_rooms WHERE id = (SELECT id FROM sr))
  AND (SELECT count(*) FROM public.spel_kort_cards WHERE room_id = (SELECT id FROM sr) AND mixed = 1) = 4,
  pg_temp.own_w()::text || ' / ' || (SELECT left((sec->'black')::text, 40) FROM public.spel_rooms WHERE id = (SELECT id FROM sr));
INSERT INTO r SELECT 'mix: a 2nd read adds nothing twice', pg_temp.as_(:O, 'public.olnu_kort_info(''' || (SELECT id FROM sr) || '''::uuid)') NOT LIKE 'ERR:%'
  AND pg_temp.own_w() = '{10001,10003,10004}'::int[], pg_temp.own_w()::text;
INSERT INTO r SELECT 'info: cards with text, no writer before the crown', jsonb_array_length(pg_temp.j('i0')->'cards') = 4
  AND (pg_temp.j('i0')->'cards'->0->>'t') = 'Oskars dansmoves på Mallis' AND (pg_temp.j('i0')->'cards'->0->>'by') IS NULL AND pg_temp.j('i0')->'authors' = 'null'::jsonb,
  left(coalesce(pg_temp.e('i0'), '') || (pg_temp.j('i0')->'cards')::text, 200);
-- during the round Oskar blocks Nisse (0403): Oskar must not read Nisse's card text or name
INSERT INTO public.user_blocks (blocker, blocked, active, name) VALUES (:O, :N, true, 'Nisse');
INSERT INTO c SELECT 'i1', pg_temp.as_(:O, 'public.olnu_kort_info(''' || (SELECT id FROM sr) || '''::uuid)');
INSERT INTO c SELECT 'i1l', pg_temp.as_(:L, 'public.olnu_kort_info(''' || (SELECT id FROM sr) || '''::uuid)');
INSERT INTO r SELECT 'block: Oskar reads Nisse''s card as text null; Lisa reads it',
  (SELECT x->>'t' FROM jsonb_array_elements(pg_temp.j('i1')->'cards') x WHERE (x->>'id')::int = 10004) IS NULL
  AND (SELECT x->>'t' FROM jsonb_array_elements(pg_temp.j('i1l')->'cards') x WHERE (x->>'id')::int = 10004) = 'Nisses hemliga bastulåt', '';

-- ================= the round: L, O, N play; the judge reveals one by one =================
INSERT INTO c SELECT 'pl', pg_temp.as_(:L, 'public.spel_act(''' || (SELECT id FROM sr) || '''::uuid, ''play'', null, jsonb_build_object(''cards'', jsonb_build_array(' || (SELECT hand[1] FROM public.spel_players WHERE room_id = (SELECT id FROM sr) AND user_id = :L) || ')))');
INSERT INTO c SELECT 'po', pg_temp.as_(:O, 'public.spel_act(''' || (SELECT id FROM sr) || '''::uuid, ''play'', null, jsonb_build_object(''cards'', jsonb_build_array(' || (SELECT hand[1] FROM public.spel_players WHERE room_id = (SELECT id FROM sr) AND user_id = :O) || ')))');
INSERT INTO c SELECT 'pn', pg_temp.as_(:N, 'public.spel_act(''' || (SELECT id FROM sr) || '''::uuid, ''play'', null, jsonb_build_object(''cards'', jsonb_build_array(' || (SELECT hand[1] FROM public.spel_players WHERE room_id = (SELECT id FROM sr) AND user_id = :N) || ')))');
INSERT INTO r SELECT 'guard: all played = judge phase, 3 answers, no rv yet', (SELECT phase = 'judge' AND jsonb_array_length(pub->'answers') = 3 AND pub->'rv' IS NULL FROM public.spel_rooms WHERE id = (SELECT id FROM sr)),
  pg_temp.e('pl') || pg_temp.e('po') || pg_temp.e('pn');
CREATE TEMP TABLE am AS SELECT (SELECT sec->'amap' FROM public.spel_rooms WHERE id = (SELECT id FROM sr)) AS a;
GRANT ALL ON am TO PUBLIC;
INSERT INTO c SELECT 's0', pg_temp.as_(:L, 'public.olnu_kort_act(''' || (SELECT id FROM sr) || '''::uuid, ''step'', ''2'')');
INSERT INTO r SELECT 'step: a player who is not the judge cannot step (not_judge)', pg_temp.e('s0') LIKE '%not_judge%', pg_temp.e('s0');
INSERT INTO c SELECT 's1', pg_temp.as_(:A, 'public.olnu_kort_act(''' || (SELECT id FROM sr) || '''::uuid, ''step'', ''1'')');
INSERT INTO r SELECT 'step: the judge shows answer 1 on every phone (view pub.rv = 1)', (pg_temp.j('s1')->'view'->'pub'->>'rv')::int = 1, pg_temp.e('s1');
INSERT INTO c SELECT 'i2', pg_temp.as_(:L, 'public.olnu_kort_info(''' || (SELECT id FROM sr) || '''::uuid)');
INSERT INTO r SELECT 'info: no authors while the judge reads', pg_temp.j('i2')->'authors' = 'null'::jsonb, left(c.v, 120) FROM c WHERE k = 'i2';
-- reactions: Lisa reacts on answer 0 (or 1 if answer 0 is hers? no: rv = 1, so only answer 0 is open)
INSERT INTO c SELECT 'rx', pg_temp.as_(CASE WHEN (SELECT a->>0 FROM am) = :L THEN :O::uuid ELSE :L::uuid END, 'public.olnu_kort_act(''' || (SELECT id FROM sr) || '''::uuid, ''react'', ''laugh'', ''{"i":0}''::jsonb)');
INSERT INTO c SELECT 'rx2', pg_temp.as_(CASE WHEN (SELECT a->>0 FROM am) = :L THEN :O::uuid ELSE :L::uuid END, 'public.olnu_kort_act(''' || (SELECT id FROM sr) || '''::uuid, ''react'', ''laugh'', ''{"i":0}''::jsonb)');
INSERT INTO c SELECT 'rx3', pg_temp.as_(:A, 'public.olnu_kort_act(''' || (SELECT id FROM sr) || '''::uuid, ''react'', ''laugh'', ''{"i":1}''::jsonb)');
INSERT INTO c SELECT 'rx4', pg_temp.as_((SELECT (a->>0)::uuid FROM am), 'public.olnu_kort_act(''' || (SELECT id FROM sr) || '''::uuid, ''react'', ''wow'', ''{"i":0}''::jsonb)');
INSERT INTO c SELECT 'rx5', pg_temp.as_(:A, 'public.olnu_kort_act(''' || (SELECT id FROM sr) || '''::uuid, ''react'', ''beer'', ''{"i":0}''::jsonb)');
INSERT INTO r SELECT 'react: one tap counts once (a 2nd tap of the same kind = no change)', (pg_temp.j('rx2')->'view'->'pub'->'re'->'0'->>'laugh')::int = 1, left(coalesce(pg_temp.e('rx2'), ''), 100);
INSERT INTO r SELECT 'react: an answer that is not shown yet = invalid_vote', pg_temp.e('rx3') LIKE '%invalid_vote%', pg_temp.e('rx3');
INSERT INTO r SELECT 'react: not on your own answer (own_card)', pg_temp.e('rx4') LIKE '%own_card%', pg_temp.e('rx4');
INSERT INTO r SELECT 'react: only the 4 kinds (no other word)', pg_temp.e('rx5') LIKE '%invalid_vote%', pg_temp.e('rx5');
INSERT INTO c SELECT 's2', pg_temp.as_(:A, 'public.olnu_kort_act(''' || (SELECT id FROM sr) || '''::uuid, ''step'', ''9'')');
INSERT INTO c SELECT 's3', pg_temp.as_(:A, 'public.olnu_kort_act(''' || (SELECT id FROM sr) || '''::uuid, ''step'', ''2'')');
INSERT INTO r SELECT 'step: never past the pick (answers + 1 = 4), never back', (pg_temp.j('s2')->'view'->'pub'->>'rv')::int = 4 AND (pg_temp.j('s3')->'view'->'pub'->>'rv')::int = 4, pg_temp.e('s2') || pg_temp.e('s3');

-- ================= the crown: authors ("Vem skrev vad?") and the best answer =================
INSERT INTO c SELECT 'bw', pg_temp.as_(:A, 'public.spel_act(''' || (SELECT id FROM sr) || '''::uuid, ''best'', ''0'')');
INSERT INTO c SELECT 'i3', pg_temp.as_(:L, 'public.olnu_kort_info(''' || (SELECT id FROM sr) || '''::uuid)');
INSERT INTO c SELECT 'i3o', pg_temp.as_(:O, 'public.olnu_kort_info(''' || (SELECT id FROM sr) || '''::uuid)');
INSERT INTO r SELECT 'authors: after the crown every answer has its writer (k + name), in answer order',
  pg_temp.j('bw')->>'phase' = 'result' AND jsonb_array_length(pg_temp.j('i3')->'authors') = 3
  AND (SELECT bool_and(x->>'name' IS NOT NULL AND (x->>'i')::int = o::int - 1) FROM jsonb_array_elements(pg_temp.j('i3')->'authors') WITH ORDINALITY y(x, o)),
  left(coalesce(pg_temp.e('i3'), '') || coalesce((pg_temp.j('i3')->'authors')::text, ''), 200);
INSERT INTO r SELECT 'block: Oskar sees no name for Nisse''s answer', (SELECT x->>'name' FROM jsonb_array_elements(pg_temp.j('i3o')->'authors') x
   WHERE (x->>'i')::int = (SELECT o::int - 1 FROM jsonb_array_elements_text((SELECT a FROM am)) WITH ORDINALITY z(u, o) WHERE z.u = :N)) IS NULL
  AND (SELECT count(*) FROM jsonb_array_elements(pg_temp.j('i3o')->'authors') x WHERE x->>'name' IS NOT NULL) = 2, left((pg_temp.j('i3o')->'authors')::text, 200);
INSERT INTO r SELECT 'info: the writer of an own card shows after the crown (Lisa''s card, by = Lisa)',
  (SELECT x->>'by' FROM jsonb_array_elements(pg_temp.j('i3')->'cards') x WHERE (x->>'id')::int = 10001) = 'Lisa', '';
INSERT INTO r SELECT 'keep: the crowned answer is remembered once (g, r, cards, reactions)',
  (SELECT jsonb_array_length(sec->'khist') = 1 AND (sec->'khist'->0->>'g')::int = game_no AND (sec->'khist'->0->>'r')::int = 1 AND (sec->'khist'->0->>'re')::int = 1 FROM public.spel_rooms WHERE id = (SELECT id FROM sr)),
  (SELECT left((sec->'khist')::text, 160) FROM public.spel_rooms WHERE id = (SELECT id FROM sr));

-- ================= report =================
INSERT INTO c SELECT 'rp', pg_temp.as_(:O, 'public.olnu_kort_act(''' || (SELECT id FROM sr) || '''::uuid, ''report'', ''10001'')');
INSERT INTO c SELECT 'rp2', pg_temp.as_(:L, 'public.olnu_kort_act(''' || (SELECT id FROM sr) || '''::uuid, ''report'', ''10003'')');
INSERT INTO r SELECT 'report: another player''s card = hidden at once + a report row (text + writer) for the owner',
  (SELECT status FROM public.spel_kort_cards WHERE room_id = (SELECT id FROM sr) AND n = 1) = 'gone'
  AND EXISTS (SELECT 1 FROM public.spel_kort_reports WHERE room_id = (SELECT id FROM sr) AND n = 1 AND user_id = :O AND author = :L AND txt = 'Oskars dansmoves på Mallis'), pg_temp.e('rp');
INSERT INTO r SELECT 'report: the writer takes back an own card (gone, no report row)', (SELECT status FROM public.spel_kort_cards WHERE room_id = (SELECT id FROM sr) AND n = 3) = 'gone'
  AND NOT EXISTS (SELECT 1 FROM public.spel_kort_reports WHERE room_id = (SELECT id FROM sr) AND n = 3), pg_temp.e('rp2');
INSERT INTO c SELECT 'w8', pg_temp.as_(:L, 'public.olnu_kort_act(''' || (SELECT id FROM sr) || '''::uuid, ''write'', null, ''{"kind":"w","t":"Lisas nya karaokelåt"}''::jsonb)');
INSERT INTO r SELECT 'write: a card that is gone frees a place (Lisa writes again)', pg_temp.e('w8') = '', pg_temp.e('w8');
INSERT INTO r SELECT 'write: a card written mid-game goes into the deck at once', (SELECT (sec->'white') @> '[10005]'::jsonb FROM public.spel_rooms WHERE id = (SELECT id FROM sr)), '';

-- ================= end: the best answers of the game =================
INSERT INTO c SELECT 'en', pg_temp.as_(:A, 'public.spel_act(''' || (SELECT id FROM sr) || '''::uuid, ''end'')');
INSERT INTO c SELECT 'i4', pg_temp.as_(:L, 'public.olnu_kort_info(''' || (SELECT id FROM sr) || '''::uuid)');
INSERT INTO r SELECT 'best: the end lists the crowned answers of the game (black, cards, name)', jsonb_array_length(pg_temp.j('i4')->'best') = 1
  AND (pg_temp.j('i4')->'best'->0->>'name') IS NOT NULL AND jsonb_typeof(pg_temp.j('i4')->'best'->0->'c') = 'array', left(coalesce(pg_temp.e('i4'), '') || coalesce((pg_temp.j('i4')->'best')::text, ''), 200);
INSERT INTO c SELECT 'is', pg_temp.as_(:S, 'public.olnu_kort_info(''' || (SELECT id FROM sr) || '''::uuid)');
INSERT INTO r SELECT 'info: a stranger reads nothing (not_in_room)', pg_temp.e('is') LIKE '%not_in_room%', pg_temp.e('is');

-- ================= grants =================
INSERT INTO r SELECT 'grants: info + act for signed-in users only; helpers and tables closed',
  has_function_privilege('authenticated', 'public.olnu_kort_act(uuid,text,text,jsonb)', 'execute') AND has_function_privilege('authenticated', 'public.olnu_kort_info(uuid)', 'execute')
  AND NOT has_function_privilege('anon', 'public.olnu_kort_act(uuid,text,text,jsonb)', 'execute') AND NOT has_function_privilege('anon', 'public.olnu_kort_info(uuid)', 'execute')
  AND NOT has_function_privilege('authenticated', 'public.olnu_kort_mix(uuid)', 'execute') AND NOT has_function_privilege('authenticated', 'public.olnu_kort_keep(uuid)', 'execute')
  AND NOT has_function_privilege('authenticated', 'public.olnu_kort_bad(text,text)', 'execute')
  AND NOT has_table_privilege('authenticated', 'public.spel_kort_cards', 'select') AND NOT has_table_privilege('anon', 'public.spel_kort_reports', 'select'), '';

SELECT k, ok, d FROM r;
SELECT 'kort-0560 done', bool_and(ok) AND count(*) >= 30, count(*) FROM r;
ROLLBACK;
