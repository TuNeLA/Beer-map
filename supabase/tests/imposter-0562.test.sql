-- 0562 (lane bimp, I-164 Wave B): Imposter rework + Krogspionen (server). LOCAL / CI copy only. One transaction, ROLLBACK.
-- usage (the hook file = the coordinator's one-line hooks in the shared party functions; lane draft: supabase/tests/imposter-0562-hooks.sql):
--   psql -d bimp_lf -X -v ON_ERROR_STOP=1 -v mig=supabase/migrations/0562_imposter.sql -v hooks=<hook file> -f supabase/tests/imposter-0562.test.sql
-- Old code proof: -v mig=/dev/null -v hooks=/dev/null → the T06-xx / KROG lines print |f| (lines marked "guard" pass on old code too).
-- Prints "name|ok|detail" lines; any "|f|" = fail. Last line: "imposter-0562 done|t|<n>".
\pset format unaligned
\pset tuples_only on
BEGIN;
\i :mig
\i :mig
\i :hooks
CREATE TEMP TABLE r (k text, ok boolean, d text);
GRANT ALL ON r TO PUBLIC;
INSERT INTO auth.users (id, aud, role, is_anonymous) SELECT u::uuid, 'authenticated', 'authenticated', true FROM unnest(array[
  '00000000-0000-4000-8000-0000000562a1', '00000000-0000-4000-8000-0000000562b2', '00000000-0000-4000-8000-0000000562c3',
  '00000000-0000-4000-8000-0000000562d4', '00000000-0000-4000-8000-0000000562e5', '00000000-0000-4000-8000-0000000562f6']) u;
INSERT INTO public.groups (id, name, code, created_by) VALUES ('00000000-0000-4000-8000-000000056201', 'Imposterligan', 'MPSAXZ', '00000000-0000-4000-8000-0000000562a1');
INSERT INTO public.group_members (group_id, user_id, display_name) SELECT '00000000-0000-4000-8000-000000056201', u::uuid, n
  FROM (VALUES ('00000000-0000-4000-8000-0000000562a1', 'Ada'), ('00000000-0000-4000-8000-0000000562b2', 'Bo'),
               ('00000000-0000-4000-8000-0000000562c3', 'Cia'), ('00000000-0000-4000-8000-0000000562d4', 'Dan'),
               ('00000000-0000-4000-8000-0000000562e5', 'Eva'), ('00000000-0000-4000-8000-0000000562f6', 'Fia')) v(u, n);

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
CREATE TEMP TABLE rm (id uuid);
GRANT ALL ON rm TO PUBLIC;
CREATE OR REPLACE FUNCTION pg_temp.rid() RETURNS uuid LANGUAGE sql AS $$ SELECT id FROM rm LIMIT 1 $$;
CREATE OR REPLACE FUNCTION pg_temp.act(u uuid, a text, v text, d jsonb default null) RETURNS text LANGUAGE sql AS $$
  SELECT pg_temp.as_(u, format('public.party_act(%L::uuid, %L, %L, %L::jsonb)', pg_temp.rid(), a, v, d)) $$;
CREATE OR REPLACE FUNCTION pg_temp.st(u uuid) RETURNS jsonb LANGUAGE sql AS $$
  SELECT CASE WHEN x LIKE 'ERR:%' THEN jsonb_build_object('err', x) ELSE x::jsonb END
    FROM pg_temp.as_(u, format('public.party_state(%L::uuid, 0)', pg_temp.rid())) x $$;
CREATE OR REPLACE FUNCTION pg_temp.room() RETURNS public.party_rooms LANGUAGE sql AS $$ SELECT * FROM public.party_rooms WHERE id = pg_temp.rid() $$;
CREATE OR REPLACE FUNCTION pg_temp.uk(k text) RETURNS uuid LANGUAGE sql AS $$ SELECT user_id FROM public.party_players WHERE room_id = pg_temp.rid() AND party_players.k = $1 $$;
CREATE OR REPLACE FUNCTION pg_temp.ku(u uuid) RETURNS text LANGUAGE sql AS $$ SELECT k FROM public.party_players WHERE room_id = pg_temp.rid() AND user_id = $1 $$;
-- the imposters (test only: read from the room row) and the crew
CREATE OR REPLACE FUNCTION pg_temp.imps() RETURNS uuid[] LANGUAGE sql AS $$
  SELECT coalesce(array(SELECT x::uuid FROM jsonb_array_elements_text((SELECT sec->'imps' FROM public.party_rooms WHERE id = pg_temp.rid())) x), '{}') $$;
CREATE OR REPLACE FUNCTION pg_temp.crew() RETURNS uuid[] LANGUAGE sql AS $$
  SELECT array(SELECT user_id FROM public.party_players WHERE room_id = pg_temp.rid() AND status = 'in' AND NOT (user_id = ANY (pg_temp.imps())) ORDER BY ord) $$;
-- everyone in the game says "ready"
CREATE OR REPLACE FUNCTION pg_temp.allready() RETURNS void LANGUAGE plpgsql AS $$
DECLARE u uuid; BEGIN FOR u IN SELECT user_id FROM public.party_players WHERE room_id = pg_temp.rid() AND status = 'in' LOOP PERFORM pg_temp.act(u, 'ready', null); END LOOP; END $$;
\set A '''00000000-0000-4000-8000-0000000562a1'''
\set B '''00000000-0000-4000-8000-0000000562b2'''
\set C '''00000000-0000-4000-8000-0000000562c3'''
\set D '''00000000-0000-4000-8000-0000000562d4'''
\set E '''00000000-0000-4000-8000-0000000562e5'''
\set F '''00000000-0000-4000-8000-0000000562f6'''
\set WORDS '''["Hamburgare|bröd","Pizza|ost","Tacos|krydda","Sushi|ris","Pannkaka|stek","Köttbullar|lingon","Lasagne|lager","Kebab|spett","Gröt|frukost","Soppa|sked","Korv|grill"]'''

-- room with 5 players (A host, B C D E)
INSERT INTO rm SELECT (pg_temp.as_(:A, 'public.party_create(''00000000-0000-4000-8000-000000056201''::uuid, null, ''imposter'')')::jsonb->>'id')::uuid;
SELECT pg_temp.as_(u, format('public.party_join(%L, null)', (SELECT code FROM public.party_rooms WHERE id = pg_temp.rid()))) FROM unnest(array[:B, :C, :D, :E]::uuid[]) u \g /dev/null

-- T06-09 + T06-03: 2 imposters asked with 5 players → 1; the hint is off when the host did not turn it on
SELECT pg_temp.act(:A, 'start', null, ('{"game":"imposter","opts":{"imp":2,"cat":"Mat","clues":"type","vsec":45},"list":' || :WORDS || '}')::jsonb) \g /dev/null
INSERT INTO r SELECT 'guard: start → roles', (pg_temp.room()).phase = 'roles', (pg_temp.room()).phase;
INSERT INTO r SELECT 'T06-09 two imposters need 6 players (5 → 1 imposter)', (pg_temp.room()).pub->>'imp_n' = '1' AND cardinality(pg_temp.imps()) = 1, (pg_temp.room()).pub->>'imp_n';
INSERT INTO r SELECT 'T06-03 hint off by default (pub.hint false, the imposter view has no hint)',
  (pg_temp.room()).pub->>'hint' = 'false' AND (pg_temp.st((pg_temp.imps())[1])->'priv'->>'hint') IS NULL, (pg_temp.st((pg_temp.imps())[1])->'priv')::text;
INSERT INTO r SELECT 'guard: crew sees the word, the imposter does not', pg_temp.st((pg_temp.crew())[1])->'priv'->>'word' IS NOT NULL
  AND NOT (pg_temp.st((pg_temp.imps())[1])->'priv' ? 'word'), '';
INSERT INTO r SELECT 'T06-11 typed clues + timers in pub (typed, clues [], vsec 45)', (pg_temp.room()).pub->>'typed' = 'true' AND (pg_temp.room()).pub->'clues' = '[]'::jsonb
  AND (pg_temp.room()).pub->>'vsec' = '45', left(((pg_temp.room()).pub)::text, 300);

-- roles → clue: the turn clock starts on the server
SELECT pg_temp.allready() \g /dev/null
INSERT INTO r SELECT 'guard: all ready → clue', (pg_temp.room()).phase = 'clue', (pg_temp.room()).phase;
INSERT INTO r SELECT 'T06-05 turn clock: pub.turn_at + csec 40 (typed)', (pg_temp.room()).pub->>'turn_at' IS NOT NULL AND (pg_temp.room()).pub->>'csec' = '40', '';
-- make the first turn a crew player (test control: the order is shuffled)
UPDATE public.party_rooms SET pub = pub || jsonb_build_object('turn_k', pg_temp.ku((pg_temp.crew())[1]), 'turn_name', 'x') WHERE id = pg_temp.rid();
INSERT INTO r SELECT 'T06-11 the turn player needs to act (need = the turn player)', (SELECT bool_and((p->>'need')::boolean = (p->>'k' = pg_temp.ku((pg_temp.crew())[1])))
  FROM jsonb_array_elements(pg_temp.st(:A)->'players') p WHERE p->>'status' = 'in'), '';
CREATE TEMP TABLE t (k text primary key, v text);
GRANT ALL ON t TO PUBLIC;
INSERT INTO t SELECT 'w1', pg_temp.act((pg_temp.crew())[1], 'clue', 'en ' || lower((pg_temp.room()).sec->>'word') || ' till');
INSERT INTO r SELECT 'T06-11 a crew clue that holds the word is refused (clue_is_word)', v LIKE 'ERR:%clue_is_word%', v FROM t WHERE k = 'w1';
INSERT INTO t SELECT 'w2', pg_temp.act((pg_temp.crew())[2], 'clue', 'bröd');
INSERT INTO r SELECT 'T06-11 not your turn → refused', v LIKE 'ERR:%not_your_turn%', v FROM t WHERE k = 'w2';
INSERT INTO t SELECT 'w3', pg_temp.act((pg_temp.crew())[1], 'clue', '  Bröd  ');
INSERT INTO r SELECT 'T06-11 typed clue is stored in order and the turn moves on', (pg_temp.room()).pub->'clues'->0->>'w' = 'Bröd'
  AND (pg_temp.room()).pub->'clues'->0->>'k' = pg_temp.ku((pg_temp.crew())[1]) AND (pg_temp.room()).step = 1, left(((pg_temp.room()).pub->'clues')::text, 200);
-- the imposter's clue is never checked (an error would tell him the word)
UPDATE public.party_rooms SET pub = pub || jsonb_build_object('turn_k', pg_temp.ku((pg_temp.imps())[1])) WHERE id = pg_temp.rid();
INSERT INTO t SELECT 'w4', pg_temp.act((pg_temp.imps())[1], 'clue', (pg_temp.room()).sec->>'word');
INSERT INTO r SELECT 'T06-11 the imposter clue is not checked (no word leak)', v NOT LIKE 'ERR:%' AND (pg_temp.room()).pub->'clues'->1->>'w' = (pg_temp.room()).sec->>'word', left(v, 80) FROM t WHERE k = 'w4';
-- host → vote: the vote clock (45 s) starts
INSERT INTO t SELECT 'tv', pg_temp.act(:B, 'imp', 'tovote');
INSERT INTO r SELECT 'T06-02 a player cannot move to the vote (not_host)', v LIKE 'ERR:%not_host%', v FROM t WHERE k = 'tv';
SELECT pg_temp.act(:A, 'imp', 'tovote') \g /dev/null
INSERT INTO r SELECT 'T06-02 vote has a server clock (vote_end about 45 s ahead)', (pg_temp.room()).phase = 'vote'
  AND ((pg_temp.room()).pub->>'vote_end')::timestamptz BETWEEN now() + interval '40 seconds' AND now() + interval '50 seconds', (pg_temp.room()).pub->>'vote_end';
-- 2 of 5 vote, the host tries to count → refused, still the vote
SELECT pg_temp.act((pg_temp.crew())[1], 'vote', pg_temp.ku((pg_temp.imps())[1])) \g /dev/null
SELECT pg_temp.act((pg_temp.crew())[2], 'vote', pg_temp.ku((pg_temp.imps())[1])) \g /dev/null
INSERT INTO t SELECT 'early', pg_temp.act(:A, 'next', null);
INSERT INTO r SELECT 'T06-02 the host cannot count at 2 of 5 (votes_missing, still vote)', v LIKE 'ERR:%votes_missing%' AND (pg_temp.room()).phase = 'vote', left(v, 80) FROM t WHERE k = 'early';
INSERT INTO t SELECT 'tu1', pg_temp.act(:C, 'imp', 'timeup');
INSERT INTO r SELECT 'T06-02 timeup before the clock ends = nothing', v NOT LIKE 'ERR:%' AND (pg_temp.room()).phase = 'vote', left(v, 60) FROM t WHERE k = 'tu1';
-- the clock runs out → any player can make the count happen
UPDATE public.party_rooms SET pub = pub || jsonb_build_object('vote_end', now() - interval '1 second') WHERE id = pg_temp.rid();
INSERT INTO t SELECT 'tu2', pg_temp.act((pg_temp.crew())[3], 'imp', 'timeup');
INSERT INTO r SELECT 'T06-02 clock over → a player''s timeup counts the votes (result, the imposter is out)', (pg_temp.room()).phase = 'result'
  AND (pg_temp.room()).pub->>'out_imp' = 'true' AND (pg_temp.room()).pub->>'rv' = '0', (pg_temp.room()).phase || ' ' || coalesce((pg_temp.room()).pub->>'out_imp', '-');
-- T19-05: the host moves the reveal step; a player cannot
INSERT INTO t SELECT 'st1', pg_temp.act(:B, 'imp', 'step');
INSERT INTO r SELECT 'T19-05 a player cannot move the reveal (not_host)', v LIKE 'ERR:%not_host%', v FROM t WHERE k = 'st1';
SELECT pg_temp.act(:A, 'imp', 'step') \g /dev/null
INSERT INTO r SELECT 'T19-05 the host moves the reveal step (rv 1, every phone reads it)', pg_temp.st(:C)->'pub'->>'rv' = '1', pg_temp.st(:C)->'pub'->>'rv';
-- result → guess → a wrong guess → crew wins: +2 each crew, 0 for the imposter
SELECT pg_temp.act(:A, 'next', null) \g /dev/null
INSERT INTO r SELECT 'guard: caught imposter → guess', (pg_temp.room()).phase = 'guess', (pg_temp.room()).phase;
-- a wrong guess = a word that is NOT in the list ("Pizza" was in it: 1 game in 11 the server picked it, the guess was right = a steal)
SELECT pg_temp.act((pg_temp.imps())[1], 'guess', 'Zebrafinkboll') \g /dev/null
SELECT pg_temp.act(:A, 'next', null) \g /dev/null
INSERT INTO r SELECT 'T06-10 crew win: +2 for each crew player, 0 for the imposter', (pg_temp.room()).phase = 'end'
  AND (SELECT bool_and(score = 2) FROM public.party_players WHERE room_id = pg_temp.rid() AND user_id = ANY (pg_temp.crew() || (SELECT array_agg(user_id) FROM public.party_players WHERE room_id = pg_temp.rid() AND status = 'out' AND NOT (user_id = ANY (pg_temp.imps())))))
  AND (SELECT score FROM public.party_players WHERE room_id = pg_temp.rid() AND user_id = (pg_temp.imps())[1]) = 0,
  (SELECT string_agg(name || '=' || score, ' ') FROM public.party_players WHERE room_id = pg_temp.rid());
INSERT INTO r SELECT 'T06-10 end: awards + the hint word only when hints were on', (pg_temp.room()).pub->'awards'->0->>'t' = 'crew' AND (pg_temp.room()).pub->>'hint_word' IS NULL,
  left(((pg_temp.room()).pub->'awards')::text, 120);

-- ===== game 2: a tie → ONE re-vote between the tied players (say mode, 6 players, 2 imposters allowed) =====
SELECT pg_temp.as_(:F, format('public.party_join(%L, null)', (SELECT code FROM public.party_rooms WHERE id = pg_temp.rid()))) \g /dev/null
SELECT pg_temp.act(:A, 'lobby', null) \g /dev/null
SELECT pg_temp.act(:A, 'start', null, ('{"game":"imposter","opts":{"imp":2,"cat":"Mat","rounds":1,"hint":true},"list":' || :WORDS || '}')::jsonb) \g /dev/null
INSERT INTO r SELECT 'T06-09 6 players → 2 imposters allowed', (pg_temp.room()).pub->>'imp_n' = '2' AND cardinality(pg_temp.imps()) = 2, (pg_temp.room()).pub->>'imp_n';
INSERT INTO r SELECT 'guard: hint on when the host asks (the imposter sees it)', pg_temp.st((pg_temp.imps())[1])->'priv'->>'hint' IS NOT NULL, (pg_temp.st((pg_temp.imps())[1])->'priv')::text;
INSERT INTO r SELECT 'guard: say mode: typed false, csec 20', (pg_temp.room()).pub->>'typed' = 'false' AND (pg_temp.room()).pub->>'csec' = '20', '';
SELECT pg_temp.allready() \g /dev/null
SELECT pg_temp.act(:A, 'imp', 'tovote') \g /dev/null
-- votes: crew1, crew2, crew3 split 3-3 between crew4 and imp1 (crew4/imp1 vote each other)
CREATE TEMP TABLE pl AS SELECT pg_temp.crew() AS c, pg_temp.imps() AS i;
GRANT ALL ON pl TO PUBLIC;
SELECT pg_temp.act(c[1], 'vote', pg_temp.ku(i[1])), pg_temp.act(c[2], 'vote', pg_temp.ku(i[1])), pg_temp.act(c[3], 'vote', pg_temp.ku(c[4])),
       pg_temp.act(i[2], 'vote', pg_temp.ku(c[4])), pg_temp.act(c[4], 'vote', pg_temp.ku(i[1])), pg_temp.act(i[1], 'vote', pg_temp.ku(c[4])) FROM pl \g /dev/null
INSERT INTO r SELECT 'T06-02 tie (3-3) → result.after = revote with the 2 tied players', (pg_temp.room()).phase = 'result' AND (pg_temp.room()).pub->>'after' = 'revote'
  AND jsonb_array_length((pg_temp.room()).pub->'ties') = 2, coalesce((pg_temp.room()).pub->>'after', '-') || ' ' || coalesce(((pg_temp.room()).pub->'ties')::text, '');
INSERT INTO r SELECT 'guard: nobody is out after a tie', NOT EXISTS (SELECT 1 FROM public.party_players WHERE room_id = pg_temp.rid() AND status = 'out'), '';
SELECT pg_temp.act(:A, 'next', null) \g /dev/null
INSERT INTO r SELECT 'T06-02 re-vote: vote phase again, rk …b, tied list, a new clock', (pg_temp.room()).phase = 'vote' AND (pg_temp.room()).pub->>'rk' LIKE '%b'
  AND jsonb_array_length((pg_temp.room()).pub->'tied') = 2 AND (pg_temp.room()).pub->>'vote_end' IS NOT NULL, coalesce((pg_temp.room()).pub->>'rk', '-');
-- re-vote: a vote for a player who is not tied does not count; 4 votes on imp1, 2 on crew4
SELECT pg_temp.act(c[1], 'vote', pg_temp.ku(i[1])), pg_temp.act(c[2], 'vote', pg_temp.ku(i[1])), pg_temp.act(c[3], 'vote', pg_temp.ku(i[1])),
       pg_temp.act(i[2], 'vote', pg_temp.ku(c[1])), pg_temp.act(c[4], 'vote', pg_temp.ku(i[1])), pg_temp.act(i[1], 'vote', pg_temp.ku(c[4])) FROM pl \g /dev/null
INSERT INTO r SELECT 'T06-02 re-vote counts only the tied players → the imposter is out', (pg_temp.room()).phase = 'result' AND (pg_temp.room()).pub->>'out_imp' = 'true'
  AND NOT ((pg_temp.room()).pub->'tally'->'counts' @> jsonb_build_array(jsonb_build_object('k', (SELECT pg_temp.ku(c[1]) FROM pl)))), left(((pg_temp.room()).pub->'tally'->'counts')::text, 200);
-- the other imposter is still in (no elimination) → the caught one guesses right → the imposters win: +3 each
SELECT pg_temp.act(:A, 'next', null) \g /dev/null
SELECT pg_temp.act(i[1], 'guess', lower((pg_temp.room()).sec->>'word')) FROM pl \g /dev/null
SELECT pg_temp.act(:A, 'next', null) \g /dev/null
INSERT INTO r SELECT 'T06-10 a steal: imposters +3 each, crew 0, award steal', (pg_temp.room()).phase = 'end' AND (pg_temp.room()).pub->>'win' = 'imp'
  AND (SELECT bool_and(score = 3) FROM public.party_players WHERE room_id = pg_temp.rid() AND user_id = ANY ((SELECT i FROM pl)::uuid[]))
  AND (SELECT bool_and(score = 0) FROM public.party_players WHERE room_id = pg_temp.rid() AND user_id = ANY ((SELECT c FROM pl)::uuid[]))
  AND (pg_temp.room()).pub->'awards'->0->>'t' = 'steal', (SELECT string_agg(name || '=' || score, ' ') FROM public.party_players WHERE room_id = pg_temp.rid());
INSERT INTO r SELECT 'guard: hint word shown at the end when hints were on', (pg_temp.room()).pub->>'hint_word' = (pg_temp.room()).sec->>'hint', coalesce((pg_temp.room()).pub->>'hint_word', '-');

-- ===== game 3: Krogspionen =====
SELECT pg_temp.act(:A, 'lobby', null) \g /dev/null
INSERT INTO t SELECT 'kstart', pg_temp.act(:A, 'start', null, '{"game":"imposter","opts":{"mode":"krog","hint":true},"list":["Sportbaren|Bartendern;Stamgästen;Kocken","Hotellobbyn|Receptionisten;Gästen;Städaren","Bowlinghallen|Banvakten;Spelaren","Korvkiosken|Kassören;Kunden","Taxikön|Chauffören;Väntaren","Dansgolvet|Dansaren;DJ:n","Biografen|Biljettkontrollanten;Tittaren","Spelhallen|Mästaren;Nybörjaren","Karaokebaren|Sångaren;Publiken","Pizzerian|Pizzabagaren;Gästen","Brandstationen|Brandmannen"]}'::jsonb);
INSERT INTO r SELECT 'guard: Krogspionen starts', v NOT LIKE 'ERR:%', left(v, 120) FROM t WHERE k = 'kstart';
INSERT INTO r SELECT 'KROG mode krog, cat Krogspionen, no hint', (pg_temp.room()).pub->>'mode' = 'krog' AND (pg_temp.room()).pub->>'cat' = 'Krogspionen'
  AND (pg_temp.room()).pub->>'hint' = 'false' AND (pg_temp.room()).sec->>'hint' IS NULL, left(((pg_temp.room()).pub)::text, 200);
INSERT INTO r SELECT 'KROG crew: the place + an own role from that place', (SELECT bool_and(pg_temp.st(u)->'priv'->>'word' = (pg_temp.room()).sec->>'word' AND pg_temp.st(u)->'priv'->>'role' IS NOT NULL)
  FROM unnest(pg_temp.crew()) u), (pg_temp.st((pg_temp.crew())[1])->'priv')::text;
INSERT INTO r SELECT 'KROG spy: no place, no role', (SELECT bool_and(NOT (pg_temp.st(u)->'priv' ? 'word') AND NOT (pg_temp.st(u)->'priv' ? 'role')) FROM unnest(pg_temp.imps()) u),
  (pg_temp.st((pg_temp.imps())[1])->'priv')::text;
INSERT INTO r SELECT 'KROG pub.places: 10 options, the place is one of them, no duplicates', jsonb_array_length((pg_temp.room()).pub->'places') = 10
  AND (pg_temp.room()).pub->'places' @> to_jsonb((pg_temp.room()).sec->>'word')
  AND (SELECT count(DISTINCT x) FROM jsonb_array_elements_text((pg_temp.room()).pub->'places') x) = 10, ((pg_temp.room()).pub->'places')::text;

-- ===== privacy (0557): a clue of a player I blocked is not in my view =====
SELECT pg_temp.act(:A, 'lobby', null) \g /dev/null
SELECT pg_temp.act(:A, 'start', null, ('{"game":"imposter","opts":{"clues":"type"},"list":' || :WORDS || '}')::jsonb) \g /dev/null
SELECT pg_temp.allready() \g /dev/null
UPDATE public.party_rooms SET pub = pub || jsonb_build_object('turn_k', pg_temp.ku(:C)) WHERE id = pg_temp.rid();
UPDATE public.party_rooms SET sec = sec || jsonb_build_object('imps', jsonb_build_array(:F::text)) WHERE id = pg_temp.rid();
SELECT pg_temp.act(:C, 'clue', 'grill') \g /dev/null
INSERT INTO public.user_blocks (blocker, blocked, active, name) VALUES (:B, :C, true, 'Cia');
INSERT INTO r SELECT 'privacy: B blocked C → no clue of C in B''s view; D still sees it',
  NOT ((pg_temp.st(:B)->'pub'->'clues')::text LIKE '%grill%') AND (pg_temp.st(:D)->'pub'->'clues')::text LIKE '%grill%', (pg_temp.st(:B)->'pub'->'clues')::text;

SELECT k, ok, d FROM r;
SELECT 'imposter-0562 done', bool_and(coalesce(ok, false)), count(*) FROM r;
ROLLBACK;
