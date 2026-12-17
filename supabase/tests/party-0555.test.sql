-- 0555 (lane gmparty, owner I-161 / I-162): 🎲 Party rooms follow the standard game flow.
-- LOCAL / CI copy only (rh_lf). One transaction, ROLLBACK at the end. Runs the migration twice (idempotent).
-- usage:
--   psql -d rh_lf -X -v ON_ERROR_STOP=1 -v mig=supabase/migrations/0555_party_flow.sql -f supabase/tests/party-0555.test.sql
-- Old code proof: the same database with -v mig=/dev/null → the GR-03 / GR-07 / GR-18 / GR-19 / abort / game_live lines
--   print |f| and the last line is "party-0555 done|f|" (lines marked "guard" also pass on old code: the party lobby and the
--   host-only start were already right, review §3.2).
-- Prints "name|ok|detail" lines; any "|f|" = fail. Last line: "party-0555 done|t|".
\pset format unaligned
\pset tuples_only on
BEGIN;
\i :mig
\i :mig
CREATE TEMP TABLE r (k text, ok boolean, d text);
GRANT ALL ON r TO PUBLIC;
-- users: A host, L + O players, N late joiner, D late joiner (denied), Y under 18
INSERT INTO auth.users (id, aud, role, is_anonymous) SELECT u::uuid, 'authenticated', 'authenticated', true FROM unnest(array[
  '00000000-0000-4000-8000-0000000555a1', '00000000-0000-4000-8000-0000000555b2', '00000000-0000-4000-8000-0000000555c3',
  '00000000-0000-4000-8000-0000000555d4', '00000000-0000-4000-8000-0000000555e5', '00000000-0000-4000-8000-0000000555f6']) u;
INSERT INTO public.groups (id, name, code, created_by) VALUES
  ('00000000-0000-4000-8000-000000055501', 'Partygänget', 'PQRS55', '00000000-0000-4000-8000-0000000555a1'),
  ('00000000-0000-4000-8000-000000055502', 'Andra gänget', 'PQRS56', '00000000-0000-4000-8000-0000000555c3');
INSERT INTO public.group_members (group_id, user_id, display_name) SELECT '00000000-0000-4000-8000-000000055501', u::uuid, n
  FROM (VALUES ('00000000-0000-4000-8000-0000000555a1', 'Anton'), ('00000000-0000-4000-8000-0000000555b2', 'Lisa'),
               ('00000000-0000-4000-8000-0000000555c3', 'Oskar'), ('00000000-0000-4000-8000-0000000555d4', 'Nisse'),
               ('00000000-0000-4000-8000-0000000555e5', 'Doris')) v(u, n);
INSERT INTO public.group_members (group_id, user_id, display_name) VALUES ('00000000-0000-4000-8000-000000055502', '00000000-0000-4000-8000-0000000555c3', 'Oskar');
INSERT INTO public.user_safety (user_id, age_ok) VALUES ('00000000-0000-4000-8000-0000000555f6', false)
  ON CONFLICT (user_id) DO UPDATE SET age_ok = false;

-- call an RPC as a user: the jsonb answer as text, or "ERR:<message>"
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
\set A '''00000000-0000-4000-8000-0000000555a1'''
\set L '''00000000-0000-4000-8000-0000000555b2'''
\set O '''00000000-0000-4000-8000-0000000555c3'''
\set N '''00000000-0000-4000-8000-0000000555d4'''
\set D '''00000000-0000-4000-8000-0000000555e5'''
\set Y '''00000000-0000-4000-8000-0000000555f6'''
\set G '''00000000-0000-4000-8000-000000055501'''
\set G2 '''00000000-0000-4000-8000-000000055502'''

-- lobby: the host creates, two join with one tap (no request in the lobby)
INSERT INTO c SELECT 'create', pg_temp.as_(:A, 'public.party_create(''00000000-0000-4000-8000-000000055501''::uuid, null, ''imposter'')');
CREATE TEMP TABLE rm AS SELECT (pg_temp.j('create')->>'id')::uuid AS id, pg_temp.j('create')->>'code' AS code;
GRANT ALL ON rm TO PUBLIC;
INSERT INTO c SELECT 'jl', pg_temp.as_(:L, 'public.party_join(''' || (SELECT code FROM rm) || ''', null)');
INSERT INTO c SELECT 'jo', pg_temp.as_(:O, 'public.party_join(''' || (SELECT code FROM rm) || ''', null)');
INSERT INTO r SELECT 'guard: lobby join is one tap (status in, name from the group)', pg_temp.j('jl')->'me'->>'status' = 'in' AND pg_temp.j('jl')->'me'->>'name' = 'Lisa', c.v FROM c WHERE k = 'jl';
INSERT INTO r SELECT 'guard: the lobby shows nothing of the game (pub empty, no word)', pg_temp.j('jo')->'pub' = '{}'::jsonb AND NOT (pg_temp.j('jo')->'priv' ? 'word'), (pg_temp.j('jo')->'pub')::text;
INSERT INTO c SELECT 'lstart', pg_temp.as_(:L, 'public.party_act(''' || (SELECT id FROM rm) || '''::uuid, ''start'', null, ''{"game":"imposter","list":["Öl|dryck","Vin|dryck","Cider|dryck","Saft|dryck","Mjölk|dryck","Te|dryck","Kaffe|dryck","Läsk|dryck","Vatten|dryck","Juice|dryck"]}''::jsonb)');
INSERT INTO r SELECT 'guard: a player cannot start (not_host)', pg_temp.e('lstart') LIKE '%not_host%', pg_temp.e('lstart');
INSERT INTO c SELECT 'start', pg_temp.as_(:A, 'public.party_act(''' || (SELECT id FROM rm) || '''::uuid, ''start'', null, ''{"game":"imposter","list":["Öl|dryck","Vin|dryck","Cider|dryck","Saft|dryck","Mjölk|dryck","Te|dryck","Kaffe|dryck","Läsk|dryck","Vatten|dryck","Juice|dryck"]}''::jsonb)');
INSERT INTO r SELECT 'guard: the host starts → roles', pg_temp.j('start')->>'phase' = 'roles', left(c.v, 200) FROM c WHERE k = 'start';
INSERT INTO c SELECT 'lnext', pg_temp.as_(:L, 'public.party_act(''' || (SELECT id FROM rm) || '''::uuid, ''next'', null, null)');
INSERT INTO r SELECT 'guard: a player cannot advance (not_host)', pg_temp.e('lnext') LIKE '%not_host%', pg_temp.e('lnext');
-- GR-07 in a round: the host is quiet 61 s (old rule: 45 s steer, 60 s handover) → still the host, nobody else may steer
UPDATE public.party_players SET seen_at = now() - interval '61 seconds' WHERE user_id = :A;
INSERT INTO c SELECT 'lst61', pg_temp.as_(:L, 'public.party_state(''' || (SELECT id FROM rm) || '''::uuid, 0)');
INSERT INTO c SELECT 'ost61', pg_temp.as_(:O, 'public.party_state(''' || (SELECT id FROM rm) || '''::uuid, 0)');   -- both poll: the next host is first by the shuffled order
INSERT INTO r SELECT 'GR-07 round: host asleep 61 s keeps the host role', (SELECT p.is_host FROM public.party_players p WHERE p.user_id = :A AND p.room_id = (SELECT id FROM rm)), pg_temp.j('lst61')->>'host_name';
INSERT INTO c SELECT 'lnext61', pg_temp.as_(:L, 'public.party_act(''' || (SELECT id FROM rm) || '''::uuid, ''next'', null, null)');
INSERT INTO r SELECT 'GR-07 round: a player cannot steer while the host seat is kept (not_host)', pg_temp.e('lnext61') LIKE '%not_host%', coalesce(pg_temp.e('lnext61'), '') || left(coalesce(pg_temp.j('lnext61')->>'phase', ''), 20);
UPDATE public.party_players SET seen_at = now() WHERE user_id = :A;

-- GR-03: a join during the game = a request, no seat, no data
INSERT INTO c SELECT 'jn', pg_temp.as_(:N, 'public.party_join(''' || (SELECT code FROM rm) || ''', null)');
INSERT INTO r SELECT 'GR-03 late join = request (req.status ask, no me, no priv)', pg_temp.j('jn')->'req'->>'status' = 'ask' AND NOT (pg_temp.j('jn') ? 'me') AND NOT (pg_temp.j('jn') ? 'priv'), left(c.v, 200) FROM c WHERE k = 'jn';
INSERT INTO r SELECT 'GR-03 the requester has no seat yet', NOT EXISTS (SELECT 1 FROM public.party_players p WHERE p.user_id = :N AND p.room_id = (SELECT id FROM rm)), '';
INSERT INTO c SELECT 'nst', pg_temp.as_(:N, 'public.party_state(''' || (SELECT id FROM rm) || '''::uuid, 0)');
INSERT INTO r SELECT 'GR-03 requester poll = request view', pg_temp.j('nst')->'req'->>'status' = 'ask', left(c.v, 160) FROM c WHERE k = 'nst';
INSERT INTO c SELECT 'ast', pg_temp.as_(:A, 'public.party_state(''' || (SELECT id FROM rm) || '''::uuid, 0)');
INSERT INTO r SELECT 'GR-03 host view lists the request (Nisse)', pg_temp.j('ast')->'reqs'->0->>'name' = 'Nisse', (pg_temp.j('ast')->'reqs')::text;
INSERT INTO c SELECT 'lst', pg_temp.as_(:L, 'public.party_state(''' || (SELECT id FROM rm) || '''::uuid, 0)');
INSERT INTO r SELECT 'GR-03 a player does not see the requests', coalesce(jsonb_array_length(pg_temp.j('lst')->'reqs'), 0) = 0 AND pg_temp.j('lst') ? 'reqs', (pg_temp.j('lst')->'reqs')::text;
INSERT INTO c SELECT 'llet', pg_temp.as_(:L, 'public.party_act(''' || (SELECT id FROM rm) || '''::uuid, ''let'', ''' || coalesce(pg_temp.j('ast')->'reqs'->0->>'k', 'x') || ''', null)');
INSERT INTO r SELECT 'GR-03 a player cannot let in (not_host)', pg_temp.e('llet') LIKE '%not_host%', pg_temp.e('llet');
INSERT INTO c SELECT 'alet', pg_temp.as_(:A, 'public.party_act(''' || (SELECT id FROM rm) || '''::uuid, ''let'', ''' || coalesce(pg_temp.j('ast')->'reqs'->0->>'k', 'x') || ''', null)');
INSERT INTO c SELECT 'nst2', pg_temp.as_(:N, 'public.party_state(''' || (SELECT id FROM rm) || '''::uuid, 0)');
INSERT INTO r SELECT 'GR-03 host accepts → wait (watch), no secret word (guard: old code also gave wait, with no OK)', pg_temp.j('nst2')->'me'->>'status' = 'wait' AND NOT (pg_temp.j('nst2')->'priv' ? 'word') AND NOT (pg_temp.j('nst2')->'priv' ? 'imp'), left(coalesce(pg_temp.e('alet'), '') || c.v, 200) FROM c WHERE k = 'nst2';
-- GR-03 decline
INSERT INTO c SELECT 'jd', pg_temp.as_(:D, 'public.party_join(''' || (SELECT code FROM rm) || ''', null)');
INSERT INTO c SELECT 'ast2', pg_temp.as_(:A, 'public.party_state(''' || (SELECT id FROM rm) || '''::uuid, 0)');
INSERT INTO c SELECT 'adeny', pg_temp.as_(:A, 'public.party_act(''' || (SELECT id FROM rm) || '''::uuid, ''deny'', ''' || coalesce(pg_temp.j('ast2')->'reqs'->0->>'k', 'x') || ''', null)');
INSERT INTO c SELECT 'dst', pg_temp.as_(:D, 'public.party_state(''' || (SELECT id FROM rm) || '''::uuid, 0)');
INSERT INTO r SELECT 'GR-03 host declines → the asker sees "no", no seat', pg_temp.j('dst')->'req'->>'status' = 'no' AND NOT EXISTS (SELECT 1 FROM public.party_players p WHERE p.user_id = :D AND p.room_id = (SELECT id FROM rm)), left(c.v, 160) FROM c WHERE k = 'dst';
INSERT INTO c SELECT 'jd2', pg_temp.as_(:D, 'public.party_join(''' || (SELECT code FROM rm) || ''', null)');
INSERT INTO r SELECT 'GR-03 asking again at once after a no = still no (no spam)', pg_temp.j('jd2')->'req'->>'status' = 'no', left(c.v, 120) FROM c WHERE k = 'jd2';
-- GR-18: under 18 → no seat, no request
INSERT INTO c SELECT 'jy', pg_temp.as_(:Y, 'public.party_join(''' || (SELECT code FROM rm) || ''', ''Ylva'')');
INSERT INTO r SELECT 'GR-18 an under-18 user cannot ask to join (age_blocked)', pg_temp.e('jy') LIKE '%age_blocked%', left(c.v, 120) FROM c WHERE k = 'jy';
INSERT INTO c SELECT 'cy', pg_temp.as_(:Y, 'public.party_create(null, ''Ylva'', ''imposter'')');
INSERT INTO r SELECT 'GR-18 an under-18 user cannot create a room (age_blocked)', pg_temp.e('cy') LIKE '%age_blocked%', left(c.v, 120) FROM c WHERE k = 'cy';

-- early end = "Spelet avbröts": no winner, no results row
INSERT INTO c SELECT 'labort', pg_temp.as_(:L, 'public.party_act(''' || (SELECT id FROM rm) || '''::uuid, ''abort'', null, null)');
INSERT INTO r SELECT 'abort: a player cannot end the game (not_host)', pg_temp.e('labort') LIKE '%not_host%', pg_temp.e('labort');
INSERT INTO c SELECT 'abort', pg_temp.as_(:A, 'public.party_act(''' || (SELECT id FROM rm) || '''::uuid, ''abort'', null, null)');
INSERT INTO r SELECT 'abort: host ends early → phase end, aborted, no winner', pg_temp.j('abort')->>'phase' = 'end' AND (pg_temp.j('abort')->'pub'->>'aborted')::boolean AND jsonb_array_length(pg_temp.j('abort')->'pub'->'winners') = 0, left(c.v, 160) FROM c WHERE k = 'abort';
INSERT INTO r SELECT 'guard: abort leaves no results row, no win', NOT EXISTS (SELECT 1 FROM public.party_results x WHERE x.room_id = (SELECT id FROM rm)) AND NOT EXISTS (SELECT 1 FROM public.party_players p WHERE p.room_id = (SELECT id FROM rm) AND p.wins > 0), '';
-- owner B10: the accepted late joiner gets a seat at the next game
INSERT INTO c SELECT 'lobby', pg_temp.as_(:A, 'public.party_act(''' || (SELECT id FROM rm) || '''::uuid, ''lobby'', null, null)');
INSERT INTO r SELECT 'B10 accepted late joiner is seated (in) for the next game', (SELECT p.status FROM public.party_players p WHERE p.user_id = :N AND p.room_id = (SELECT id FROM rm)) = 'in', coalesce(pg_temp.e('lobby'), '');
-- GR-07 in the lobby: 4 min asleep keeps host; 6 min passes it on
UPDATE public.party_players SET seen_at = now() - interval '4 minutes' WHERE user_id = :A;
INSERT INTO c SELECT 'lst4', pg_temp.as_(:L, 'public.party_state(''' || (SELECT id FROM rm) || '''::uuid, 0)');
INSERT INTO c SELECT 'ost4', pg_temp.as_(:O, 'public.party_state(''' || (SELECT id FROM rm) || '''::uuid, 0)');
INSERT INTO c SELECT 'nst4', pg_temp.as_(:N, 'public.party_state(''' || (SELECT id FROM rm) || '''::uuid, 0)');
INSERT INTO r SELECT 'GR-07 lobby: host asleep 4 min keeps the host role', (SELECT p.is_host FROM public.party_players p WHERE p.user_id = :A AND p.room_id = (SELECT id FROM rm)), pg_temp.j('lst4')->>'host_name';
UPDATE public.party_players SET seen_at = now() - interval '6 minutes' WHERE user_id = :A;
-- the next host = the first seated player by game order (shuffled at start): every player polls once
INSERT INTO c SELECT 'lst6', pg_temp.as_(:L, 'public.party_state(''' || (SELECT id FROM rm) || '''::uuid, 0)');
INSERT INTO c SELECT 'ost6', pg_temp.as_(:O, 'public.party_state(''' || (SELECT id FROM rm) || '''::uuid, 0)');
INSERT INTO c SELECT 'nst6', pg_temp.as_(:N, 'public.party_state(''' || (SELECT id FROM rm) || '''::uuid, 0)');
INSERT INTO r SELECT 'guard: GR-07 lobby: after 5 min the host role passes on', (SELECT p.name FROM public.party_players p WHERE p.is_host AND p.room_id = (SELECT id FROM rm)) IN ('Lisa', 'Oskar', 'Nisse'),
  (SELECT p.name FROM public.party_players p WHERE p.is_host AND p.room_id = (SELECT id FROM rm));
CREATE TEMP TABLE hk AS SELECT p.user_id FROM public.party_players p WHERE p.is_host AND p.room_id = (SELECT id FROM rm);
GRANT ALL ON hk TO PUBLIC;
-- GR-19: Radarn max 12 seated players
INSERT INTO auth.users (id, aud, role, is_anonymous) SELECT ('00000000-0000-4000-8000-0000005559' || lpad(i::text, 2, '0'))::uuid, 'authenticated', 'authenticated', true FROM generate_series(1, 10) i;
INSERT INTO public.party_players (room_id, user_id, k, name, status, ord)
  SELECT (SELECT id FROM rm), ('00000000-0000-4000-8000-0000005559' || lpad(i::text, 2, '0'))::uuid, 'x' || i, 'Extra ' || i, 'in', 900 FROM generate_series(1, 10) i;
INSERT INTO c SELECT 'vmax', pg_temp.as_((SELECT user_id FROM hk), 'public.party_act(''' || (SELECT id FROM rm) || '''::uuid, ''start'', null, ''{"game":"vagen","list":["Kallt|Varmt","Litet|Stort","Dåligt|Bra"]}''::jsonb)');
INSERT INTO r SELECT 'GR-19 Radarn with 14 players → too_many', pg_temp.e('vmax') LIKE '%too_many%', left(c.v, 120) FROM c WHERE k = 'vmax';
INSERT INTO c SELECT 'imax', pg_temp.as_((SELECT user_id FROM hk), 'public.party_act(''' || (SELECT id FROM rm) || '''::uuid, ''start'', null, ''{"game":"flocken","list":["a","b","c"]}''::jsonb)');
INSERT INTO r SELECT 'GR-19 guard: Flocken with 14 players starts (max 16)', pg_temp.j('imax')->>'phase' = 'write', left(c.v, 120) FROM c WHERE k = 'imax';
-- party_group: round for the group card
INSERT INTO c SELECT 'pg', pg_temp.as_(:D, 'public.party_group(''00000000-0000-4000-8000-000000055501''::uuid)');
INSERT INTO r SELECT 'party_group gives round + max for the card', (pg_temp.j('pg')->'room' ? 'round') AND (pg_temp.j('pg')->'room'->>'max')::int = 16, left(c.v, 200) FROM c WHERE k = 'pg';
-- one live game per group (0556 olnu_group_live_room, here a stand-in)
CREATE OR REPLACE FUNCTION public.olnu_group_live_room(p_group uuid) RETURNS jsonb LANGUAGE sql AS $$ SELECT jsonb_build_object('sys', 'spel', 'room', gen_random_uuid()) $$;
INSERT INTO c SELECT 'glive', pg_temp.as_(:O, 'public.party_create(''00000000-0000-4000-8000-000000055502''::uuid, null, ''imposter'')');
INSERT INTO r SELECT 'one live game: a Spel room runs → party_create says game_live', pg_temp.e('glive') LIKE '%game_live%', left(c.v, 120) FROM c WHERE k = 'glive';
CREATE OR REPLACE FUNCTION public.olnu_group_live_room(p_group uuid) RETURNS jsonb LANGUAGE sql AS $$ SELECT null::jsonb $$;
INSERT INTO c SELECT 'gfree', pg_temp.as_(:O, 'public.party_create(''00000000-0000-4000-8000-000000055502''::uuid, null, ''imposter'')');
INSERT INTO r SELECT 'guard: no live game → party_create works', pg_temp.j('gfree')->>'phase' = 'lobby', left(c.v, 120) FROM c WHERE k = 'gfree';

SELECT k, ok, d FROM r;
SELECT 'party-0555 done', bool_and(coalesce(ok, false)), count(*) FROM r;
ROLLBACK;
