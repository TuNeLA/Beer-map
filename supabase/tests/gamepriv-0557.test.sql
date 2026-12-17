-- 0557 (lane a1priv, owner I-164 Wave A): 🔒 game privacy. Block + Spöke in every spel_* / party_* read, vote and join;
-- party code = group members only (T14-06); a member removed from the group leaves the room (T14-07); quiz_facts (T05-01/02/03).
-- LOCAL / CI copy only (rh_lf). One transaction, ROLLBACK at the end. Runs the migration twice (idempotent).
-- usage:
--   psql -d rh_lf -X -v ON_ERROR_STOP=1 -v mig=supabase/migrations/0557_game_privacy.sql -f supabase/tests/gamepriv-0557.test.sql
-- Old code proof: the same database with -v mig=/dev/null → every line not marked "guard" prints |f| and the last line is
--   "gamepriv-0557 done|f|".
-- Prints "name|ok|detail" lines; any "|f|" = fail. Last line: "gamepriv-0557 done|t|".
\pset format unaligned
\pset tuples_only on
BEGIN;
\i :mig
\i :mig
CREATE TEMP TABLE r (k text, ok boolean, d text);
GRANT ALL ON r TO PUBLIC;
-- users: A Anton (host), L Lisa, O Oskar, N Nisse, I Ida (👻 Spöke tonight), D Doris (check-in only), S a stranger, E Erik
INSERT INTO auth.users (id, aud, role, is_anonymous) SELECT u::uuid, 'authenticated', 'authenticated', true FROM unnest(array[
  '00000000-0000-4000-8000-0000005570a1', '00000000-0000-4000-8000-0000005570b2', '00000000-0000-4000-8000-0000005570c3',
  '00000000-0000-4000-8000-0000005570d4', '00000000-0000-4000-8000-0000005570e5', '00000000-0000-4000-8000-0000005570f6',
  '00000000-0000-4000-8000-000000557007', '00000000-0000-4000-8000-000000557008']) u;
INSERT INTO public.groups (id, name, code, created_by) VALUES
  ('00000000-0000-4000-8000-000000055701', 'Spelgänget', 'PRVS72', '00000000-0000-4000-8000-0000005570a1'),
  ('00000000-0000-4000-8000-000000055702', 'Quizgänget', 'PRVS73', '00000000-0000-4000-8000-0000005570a1'),
  ('00000000-0000-4000-8000-000000055703', 'Partygänget', 'PRVS74', '00000000-0000-4000-8000-0000005570a1');
INSERT INTO public.group_members (group_id, user_id, display_name) SELECT g::uuid, u::uuid, n
  FROM (VALUES ('00000000-0000-4000-8000-000000055701', '00000000-0000-4000-8000-0000005570a1', 'Anton'),
               ('00000000-0000-4000-8000-000000055701', '00000000-0000-4000-8000-0000005570b2', 'Lisa'),
               ('00000000-0000-4000-8000-000000055701', '00000000-0000-4000-8000-0000005570c3', 'Oskar'),
               ('00000000-0000-4000-8000-000000055701', '00000000-0000-4000-8000-0000005570d4', 'Nisse'),
               ('00000000-0000-4000-8000-000000055702', '00000000-0000-4000-8000-0000005570a1', 'Anton'),
               ('00000000-0000-4000-8000-000000055702', '00000000-0000-4000-8000-0000005570b2', 'Lisa'),
               ('00000000-0000-4000-8000-000000055702', '00000000-0000-4000-8000-0000005570c3', 'Oskar'),
               ('00000000-0000-4000-8000-000000055702', '00000000-0000-4000-8000-0000005570d4', 'Nisse'),
               ('00000000-0000-4000-8000-000000055702', '00000000-0000-4000-8000-0000005570e5', 'Ida'),
               ('00000000-0000-4000-8000-000000055702', '00000000-0000-4000-8000-0000005570f6', 'Doris'),
               ('00000000-0000-4000-8000-000000055703', '00000000-0000-4000-8000-0000005570a1', 'Anton'),
               ('00000000-0000-4000-8000-000000055703', '00000000-0000-4000-8000-0000005570b2', 'Lisa'),
               ('00000000-0000-4000-8000-000000055703', '00000000-0000-4000-8000-0000005570c3', 'Oskar'),
               ('00000000-0000-4000-8000-000000055703', '00000000-0000-4000-8000-0000005570d4', 'Nisse'),
               ('00000000-0000-4000-8000-000000055703', '00000000-0000-4000-8000-000000557008', 'Erik')) v(g, u, n);
-- blocks (0403): Lisa blocked Nisse; Erik blocked Anton
INSERT INTO public.user_blocks (blocker, blocked, active, name) VALUES
  ('00000000-0000-4000-8000-0000005570b2', '00000000-0000-4000-8000-0000005570d4', true, 'Nisse'),
  ('00000000-0000-4000-8000-000000557008', '00000000-0000-4000-8000-0000005570a1', true, 'Anton');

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
-- the k's in a jsonb list
CREATE OR REPLACE FUNCTION pg_temp.ks(x jsonb) RETURNS text[] LANGUAGE sql AS $$ SELECT coalesce(array(SELECT e->>'k' FROM jsonb_array_elements(coalesce(x, '[]'::jsonb)) e), '{}') $$;
CREATE OR REPLACE FUNCTION pg_temp.names(x jsonb) RETURNS text[] LANGUAGE sql AS $$ SELECT coalesce(array(SELECT e->>'name' FROM jsonb_array_elements(coalesce(x, '[]'::jsonb)) e), '{}') $$;
\set A '''00000000-0000-4000-8000-0000005570a1'''
\set L '''00000000-0000-4000-8000-0000005570b2'''
\set O '''00000000-0000-4000-8000-0000005570c3'''
\set N '''00000000-0000-4000-8000-0000005570d4'''
\set I '''00000000-0000-4000-8000-0000005570e5'''
\set D '''00000000-0000-4000-8000-0000005570f6'''
\set S '''00000000-0000-4000-8000-000000557007'''
\set E '''00000000-0000-4000-8000-000000557008'''

-- ================= Spel rooms (group 1): block at the join, block during the game, removed member =================
INSERT INTO c SELECT 'sa', pg_temp.as_(:A, 'public.spel_open(''00000000-0000-4000-8000-000000055701''::uuid, ''vem'')');
CREATE TEMP TABLE sr AS SELECT (pg_temp.j('sa')->>'id')::uuid AS id;
GRANT ALL ON sr TO PUBLIC;
INSERT INTO c SELECT 'sl', pg_temp.as_(:L, 'public.spel_open(''00000000-0000-4000-8000-000000055701''::uuid, null)');
INSERT INTO c SELECT 'so', pg_temp.as_(:O, 'public.spel_open(''00000000-0000-4000-8000-000000055701''::uuid, null)');
INSERT INTO r SELECT 'guard: lobby join is one tap (Lisa, Oskar seated)', pg_temp.j('sl')->'me'->>'seat' = 'play' AND pg_temp.j('so')->'me'->>'seat' = 'play', left(coalesce(pg_temp.e('sl'), '') || coalesce(pg_temp.e('so'), ''), 120);
INSERT INTO c SELECT 'sn', pg_temp.as_(:N, 'public.spel_open(''00000000-0000-4000-8000-000000055701''::uuid, null)');
INSERT INTO r SELECT 'T02-04 join: Lisa blocked Nisse → Nisse gets no seat (not_available)', pg_temp.e('sn') LIKE '%not_available%', left(c.v, 120) FROM c WHERE k = 'sn';
INSERT INTO r SELECT 'T02-04 join: no row for Nisse in the room (no request to the host either)', NOT EXISTS (SELECT 1 FROM public.spel_players p WHERE p.room_id = (SELECT id FROM sr) AND p.user_id = :N), '';
INSERT INTO c SELECT 'sstart', pg_temp.as_(:A, 'public.spel_act(''' || (SELECT id FROM sr) || '''::uuid, ''start'', null, ''{"game":"vem","np":50,"deck":{"dry":true,"hot":false}}''::jsonb)');
INSERT INTO r SELECT 'C1 deck: the start stores the dealt deck kind; the view shows it', pg_temp.j('sstart')->>'phase' = 'vote' AND pg_temp.j('sstart')->'deck' = '{"dry": true, "hot": false}'::jsonb,
  left(coalesce(pg_temp.e('sstart'), '') || coalesce((pg_temp.j('sstart')->'deck')::text, 'no deck'), 160);
CREATE TEMP TABLE kk AS SELECT (SELECT k FROM public.spel_players WHERE room_id = (SELECT id FROM sr) AND user_id = :A) AS ka,
  (SELECT k FROM public.spel_players WHERE room_id = (SELECT id FROM sr) AND user_id = :L) AS kl,
  (SELECT k FROM public.spel_players WHERE room_id = (SELECT id FROM sr) AND user_id = :O) AS ko;
GRANT ALL ON kk TO PUBLIC;
-- during the round Oskar blocks Anton
INSERT INTO public.user_blocks (blocker, blocked, active, name) VALUES (:O, :A, true, 'Anton');
INSERT INTO c SELECT 'ovA', pg_temp.as_(:O, 'public.spel_act(''' || (SELECT id FROM sr) || '''::uuid, ''vote'', ''' || (SELECT ka FROM kk) || ''', null)');
INSERT INTO r SELECT 'T02-04 vote list: Oskar cannot vote on Anton (blocked) → invalid_vote', pg_temp.e('ovA') LIKE '%invalid_vote%', left(c.v, 120) FROM c WHERE k = 'ovA';
INSERT INTO c SELECT 'ovp', pg_temp.as_(:O, 'public.spel_act(''' || (SELECT id FROM sr) || '''::uuid, ''vote'', ''p'', null)');
INSERT INTO r SELECT 'T03-04 Passa: vote ''p'' is taken (no name in any list)', pg_temp.e('ovp') = '' AND pg_temp.j('ovp')->'me'->>'mine' = 'p', left(c.v, 120) FROM c WHERE k = 'ovp';
INSERT INTO c SELECT 'ost', pg_temp.as_(:O, 'public.spel_state(''' || (SELECT id FROM sr) || '''::uuid, 0)');
INSERT INTO r SELECT 'T02-04 read: Oskar''s player list has no Anton', NOT ((SELECT ka FROM kk) = ANY (pg_temp.ks(pg_temp.j('ost')->'players'))) AND jsonb_array_length(pg_temp.j('ost')->'players') = 2,
  (pg_temp.j('ost')->'players')::text;
INSERT INTO c SELECT 'lvA', pg_temp.as_(:L, 'public.spel_act(''' || (SELECT id FROM sr) || '''::uuid, ''vote'', ''' || (SELECT ka FROM kk) || ''', null)');
INSERT INTO c SELECT 'avL', pg_temp.as_(:A, 'public.spel_act(''' || (SELECT id FROM sr) || '''::uuid, ''vote'', ''' || (SELECT kl FROM kk) || ''', null)');
INSERT INTO c SELECT 'ost2', pg_temp.as_(:O, 'public.spel_state(''' || (SELECT id FROM sr) || '''::uuid, 0)');
INSERT INTO c SELECT 'lst2', pg_temp.as_(:L, 'public.spel_state(''' || (SELECT id FROM sr) || '''::uuid, 0)');
INSERT INTO c SELECT 'ast2', pg_temp.as_(:A, 'public.spel_state(''' || (SELECT id FROM sr) || '''::uuid, 0)');
INSERT INTO r SELECT 'guard: the round closed (all 3 answered, one Passa)', pg_temp.j('lst2')->>'phase' = 'result', left(c.v, 160) FROM c WHERE k = 'lst2';
INSERT INTO r SELECT 'guard: Lisa (no block) sees Anton''s votes in the result', (SELECT ka FROM kk) = ANY (pg_temp.ks(pg_temp.j('lst2')->'pub'->'res'->'counts')), (pg_temp.j('lst2')->'pub'->'res')::text;
INSERT INTO r SELECT 'T02-04 result: Oskar''s result has no Anton (counts, top, board)', NOT ((SELECT ka FROM kk) = ANY (pg_temp.ks(pg_temp.j('ost2')->'pub'->'res'->'counts')))
  AND NOT (pg_temp.j('ost2')->'pub'->'res'->'top' ? (SELECT ka FROM kk)) AND NOT ((SELECT ka FROM kk) = ANY (pg_temp.ks(pg_temp.j('ost2')->'pub'->'board'))), (pg_temp.j('ost2')->'pub')::text;
INSERT INTO r SELECT 'T02-04 result: Anton''s board has no Oskar (either way)', NOT ((SELECT ko FROM kk) = ANY (pg_temp.ks(pg_temp.j('ast2')->'pub'->'board'))) AND NOT ((SELECT ko FROM kk) = ANY (pg_temp.ks(pg_temp.j('ast2')->'players'))),
  (pg_temp.j('ast2')->'pub'->'board')::text;
INSERT INTO c SELECT 'ogrp', pg_temp.as_(:O, 'public.spel_group(''00000000-0000-4000-8000-000000055701''::uuid)');
INSERT INTO r SELECT 'T02-04 group card: Oskar sees no Anton (names, host name)', NOT (pg_temp.j('ogrp')->'room'->'names' ? 'Anton') AND pg_temp.j('ogrp')->'room'->>'host_name' IS NULL, left(c.v, 200) FROM c WHERE k = 'ogrp';
-- T14-07: Lisa leaves the group during the game
INSERT INTO c SELECT 'lleave', pg_temp.as_(:L, 'public.leave_group(''00000000-0000-4000-8000-000000055701''::uuid)');
INSERT INTO c SELECT 'lst3', pg_temp.as_(:L, 'public.spel_state(''' || (SELECT id FROM sr) || '''::uuid, 0)');
INSERT INTO r SELECT 'T14-07 removed member: Lisa''s poll is refused (not_in_room)', pg_temp.e('lst3') LIKE '%not_in_room%', left(coalesce(pg_temp.e('lleave'), '') || c.v, 160) FROM c WHERE k = 'lst3';
INSERT INTO c SELECT 'lnext', pg_temp.as_(:L, 'public.spel_act(''' || (SELECT id FROM sr) || '''::uuid, ''ask'', null, null)');
INSERT INTO r SELECT 'T14-07 removed member: Lisa cannot act', pg_temp.e('lnext') LIKE '%not_in_room%', left(c.v, 120) FROM c WHERE k = 'lnext';
INSERT INTO c SELECT 'ast3', pg_temp.as_(:A, 'public.spel_state(''' || (SELECT id FROM sr) || '''::uuid, 0)');
INSERT INTO r SELECT 'T14-07 a member''s poll marks Lisa ''left''; she is not in Anton''s list', (SELECT p.status FROM public.spel_players p WHERE p.room_id = (SELECT id FROM sr) AND p.user_id = :L) = 'left'
  AND NOT ((SELECT kl FROM kk) = ANY (pg_temp.ks(pg_temp.j('ast3')->'players'))), left(c.v, 160) FROM c WHERE k = 'ast3';

-- ================= 🧠 quiz_facts (group 2) =================
UPDATE public.user_blocks SET active = false WHERE blocker = :O AND blocked = :A;   -- Oskar's block above is lifted again
-- tonight: Doris only checked in (first, 3 h 30 ago), Oskar out at Pitchers (3 h ago), Anton (2 h 50 ago), Ida 👻 (6 h ago,
-- ghost pin now), Nisse at a bar (7 h ago; Lisa, a player, blocked him)
INSERT INTO public.beers (user_id, lat, lng, precise, beer_count, expires_at, ghost) VALUES
  (:A, 60.1, 15.1, false, 2, now() + interval '5 hours', false), (:O, 60.1, 15.1, false, 3, now() + interval '5 hours', false),
  (:I, 60.1, 15.1, false, 6, now() + interval '5 hours', true), (:N, 60.1, 15.1, false, 1, now() + interval '5 hours', false);
INSERT INTO public.checkins (user_id, bar_id, bar_name, lat, lng, expires_at) VALUES
  (:O, 'x-pitchers', 'Pitchers', 60.1, 15.1, now() + interval '5 hours'), (:I, 'x-bishops', 'Bishops Arms', 60.1, 15.1, now() + interval '5 hours'),
  (:N, 'x-hemlig', 'Hemliga baren', 60.1, 15.1, now() + interval '5 hours'), (:D, 'x-kebab', 'Kebabhaket', 60.1, 15.1, now() + interval '5 hours');
INSERT INTO public.drink_log (user_id, at, night, kind) SELECT u, now(), now() + interval '5 hours', 'beer' FROM unnest(array[:A, :O, :I, :N]::uuid[]) u
  WHERE NOT EXISTS (SELECT 1 FROM public.drink_log d WHERE d.user_id = u);
INSERT INTO public.drink_log (user_id, at, night, kind) SELECT :D, now(), now() + interval '5 hours', 'checkin'
  WHERE NOT EXISTS (SELECT 1 FROM public.drink_log d WHERE d.user_id = :D);
UPDATE public.drink_log SET night = now() + interval '5 hours', undone = false, ghost = false,
  at = now() - CASE user_id WHEN :D THEN interval '210 minutes' WHEN :O THEN interval '180 minutes' WHEN :A THEN interval '170 minutes'
                            WHEN :I THEN interval '360 minutes' ELSE interval '420 minutes' END
 WHERE user_id IN (:A, :O, :I, :N, :D);
INSERT INTO c SELECT 'qa', pg_temp.as_(:A, 'public.spel_open(''00000000-0000-4000-8000-000000055702''::uuid, ''quiz'')');
CREATE TEMP TABLE qr AS SELECT (pg_temp.j('qa')->>'id')::uuid AS id;
GRANT ALL ON qr TO PUBLIC;
INSERT INTO c SELECT 'ql', pg_temp.as_(:L, 'public.spel_open(''00000000-0000-4000-8000-000000055702''::uuid, null)');
INSERT INTO c SELECT 'qf', pg_temp.as_(:A, 'public.quiz_facts(''' || (SELECT id FROM qr) || '''::uuid)');
INSERT INTO r SELECT 'T05-02 quiz_facts: no Nisse anywhere (a PLAYER, Lisa, blocked him; the host did not)', c.v NOT LIKE 'ERR:%' AND c.v NOT LIKE '%Nisse%' AND 'Doris' = ANY (pg_temp.names(pg_temp.j('qf')->'members')), left(c.v, 300) FROM c WHERE k = 'qf';
INSERT INTO r SELECT 'T05-01 quiz_facts: Ida (👻 Spöke) is in no tonight fact (out, first)', NOT ('Ida' = ANY (pg_temp.names(pg_temp.j('qf')->'out'))) AND NOT ('Ida' = ANY (pg_temp.names(pg_temp.j('qf')->'first')))
  AND 'Ida' = ANY (pg_temp.names(pg_temp.j('qf')->'members')), left(coalesce((pg_temp.j('qf')->'out')::text, '') || coalesce((pg_temp.j('qf')->'first')::text, ''), 200);
INSERT INTO r SELECT 'T05-05 quiz_facts: no drink count at all', c.v NOT LIKE 'ERR:%' AND c.v !~ '"(beers|others|total|drinks|beer_count)"', left(c.v, 200) FROM c WHERE k = 'qf';
INSERT INTO r SELECT 'quiz_facts: out now = Oskar at Pitchers (check-in), not Anton (no exact place)', pg_temp.j('qf')->'out' @> '[{"name": "Oskar", "place": "Pitchers"}]'::jsonb AND jsonb_array_length(pg_temp.j('qf')->'out') = 1,
  (pg_temp.j('qf')->'out')::text;
INSERT INTO r SELECT 'T05-03 first out = Doris (check-in only), then Oskar, Anton; 30 min gap = ask it', pg_temp.names(pg_temp.j('qf')->'first') = array['Doris', 'Oskar', 'Anton'] AND (pg_temp.j('qf')->>'first_ok')::boolean,
  (pg_temp.j('qf')->'first')::text;
UPDATE public.drink_log SET at = now() - interval '185 minutes' WHERE user_id = :D;
INSERT INTO c SELECT 'qf2', pg_temp.as_(:A, 'public.quiz_facts(''' || (SELECT id FROM qr) || '''::uuid)');
INSERT INTO r SELECT 'T05-03 tie rule: the first two 5 min apart → first_ok false', NOT coalesce((pg_temp.j('qf2')->>'first_ok')::boolean, true), left(c.v, 200) FROM c WHERE k = 'qf2';
INSERT INTO c SELECT 'qfo', pg_temp.as_(:O, 'public.quiz_facts(''' || (SELECT id FROM qr) || '''::uuid)');
INSERT INTO r SELECT 'quiz_facts: a member who is not in the room is refused (not_in_room)', pg_temp.e('qfo') LIKE '%not_in_room%', left(c.v, 120) FROM c WHERE k = 'qfo';
INSERT INTO c SELECT 'qfs', pg_temp.as_(:S, 'public.quiz_facts(''' || (SELECT id FROM qr) || '''::uuid)');
INSERT INTO r SELECT 'quiz_facts: a stranger is refused (not_member)', pg_temp.e('qfs') LIKE '%not_member%', left(c.v, 120) FROM c WHERE k = 'qfs';
INSERT INTO r SELECT 'quiz_facts: no anon execute', CASE WHEN to_regprocedure('public.quiz_facts(uuid)') IS NULL THEN false ELSE NOT has_function_privilege('anon', 'public.quiz_facts(uuid)', 'execute') END, '';

-- ================= Party rooms (group 3): code = members only, block at the join and in reads, removed member =================
INSERT INTO c SELECT 'pa', pg_temp.as_(:A, 'public.party_create(''00000000-0000-4000-8000-000000055703''::uuid, null, ''imposter'')');
CREATE TEMP TABLE pr AS SELECT (pg_temp.j('pa')->>'id')::uuid AS id, pg_temp.j('pa')->>'code' AS code;
GRANT ALL ON pr TO PUBLIC;
INSERT INTO c SELECT 'ps', pg_temp.as_(:S, 'public.party_join(''' || (SELECT code FROM pr) || ''', ''Sven'')');
INSERT INTO r SELECT 'T14-06 a stranger with the 4 letters gets no seat (not_member)', pg_temp.e('ps') LIKE '%not_member%'
  AND NOT EXISTS (SELECT 1 FROM public.party_players p WHERE p.room_id = (SELECT id FROM pr) AND p.user_id = :S), left(c.v, 120) FROM c WHERE k = 'ps';
INSERT INTO c SELECT 'pl', pg_temp.as_(:L, 'public.party_join(''' || (SELECT code FROM pr) || ''', null)');
INSERT INTO c SELECT 'po', pg_temp.as_(:O, 'public.party_join(''' || (SELECT code FROM pr) || ''', null)');
INSERT INTO r SELECT 'guard: members join with the code (Lisa, Oskar in)', pg_temp.j('pl')->'me'->>'status' = 'in' AND pg_temp.j('po')->'me'->>'status' = 'in', left(coalesce(pg_temp.e('pl'), '') || coalesce(pg_temp.e('po'), ''), 120);
INSERT INTO c SELECT 'pn', pg_temp.as_(:N, 'public.party_join(''' || (SELECT code FROM pr) || ''', null)');
INSERT INTO r SELECT 'T02-04 party join: Lisa blocked Nisse → no seat for Nisse (not_available)', pg_temp.e('pn') LIKE '%not_available%', left(c.v, 120) FROM c WHERE k = 'pn';
INSERT INTO c SELECT 'pe', pg_temp.as_(:E, 'public.party_join(''' || (SELECT code FROM pr) || ''', null)');
INSERT INTO r SELECT 'T02-04 party join, other way: Erik blocked Anton (host) → no seat for Erik', pg_temp.e('pe') LIKE '%not_available%', left(c.v, 120) FROM c WHERE k = 'pe';
-- Lisa blocks Anton (the host) in the lobby
INSERT INTO public.user_blocks (blocker, blocked, active, name) VALUES (:L, :A, true, 'Anton');
INSERT INTO c SELECT 'plst', pg_temp.as_(:L, 'public.party_state(''' || (SELECT id FROM pr) || '''::uuid, 0)');
INSERT INTO r SELECT 'T02-04 party read: Lisa''s view has no Anton (players, host name)', NOT ('Anton' = ANY (pg_temp.names(pg_temp.j('plst')->'players'))) AND pg_temp.j('plst')->>'host_name' IS NULL
  AND 'Oskar' = ANY (pg_temp.names(pg_temp.j('plst')->'players')), left(c.v, 200) FROM c WHERE k = 'plst';
INSERT INTO c SELECT 'plg', pg_temp.as_(:L, 'public.party_group(''00000000-0000-4000-8000-000000055703''::uuid)');
INSERT INTO r SELECT 'T02-04 party group card: Lisa sees no host name', pg_temp.j('plg')->'room'->>'host_name' IS NULL AND pg_temp.j('plg')->'room'->>'code' IS NOT NULL, left(c.v, 200) FROM c WHERE k = 'plg';
-- T14-07: Oskar leaves the group
INSERT INTO c SELECT 'oleave', pg_temp.as_(:O, 'public.leave_group(''00000000-0000-4000-8000-000000055703''::uuid)');
INSERT INTO c SELECT 'post', pg_temp.as_(:O, 'public.party_state(''' || (SELECT id FROM pr) || '''::uuid, 0)');
INSERT INTO r SELECT 'T14-07 party: the removed member''s poll is refused (not_in_room)', pg_temp.e('post') LIKE '%not_in_room%', left(coalesce(pg_temp.e('oleave'), '') || c.v, 160) FROM c WHERE k = 'post';
INSERT INTO c SELECT 'poact', pg_temp.as_(:O, 'public.party_act(''' || (SELECT id FROM pr) || '''::uuid, ''ready'', null, null)');
INSERT INTO r SELECT 'T14-07 party: the removed member cannot act', pg_temp.e('poact') LIKE '%not_in_room%', left(c.v, 120) FROM c WHERE k = 'poact';
INSERT INTO c SELECT 'past', pg_temp.as_(:A, 'public.party_state(''' || (SELECT id FROM pr) || '''::uuid, 0)');
INSERT INTO r SELECT 'T14-07 party: a member''s poll marks Oskar ''left''', (SELECT p.status FROM public.party_players p WHERE p.room_id = (SELECT id FROM pr) AND p.user_id = :O) = 'left'
  AND NOT ('Oskar' = ANY (pg_temp.names(pg_temp.j('past')->'players'))), left(c.v, 160) FROM c WHERE k = 'past';
INSERT INTO c SELECT 'po2', pg_temp.as_(:O, 'public.party_join(''' || (SELECT code FROM pr) || ''', null)');
INSERT INTO r SELECT 'T14-06/07 party: the removed member cannot join again with the code (not_member)', pg_temp.e('po2') LIKE '%not_member%', left(c.v, 120) FROM c WHERE k = 'po2';

-- ================= gminvite "Needs coordinator" 2: the 0452 game-start triggers are off =================
INSERT INTO r SELECT '0452 game-start push triggers disabled', NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname IN ('olnu_game_start_party', 'olnu_game_start_spel') AND tgenabled <> 'D'),
  (SELECT string_agg(tgname || '=' || tgenabled::text, ',') FROM pg_trigger WHERE tgname LIKE 'olnu_game_start%');

SELECT k, ok, d FROM r;
SELECT 'gamepriv-0557 done', bool_and(coalesce(ok, false)), count(*) FROM r;
ROLLBACK;
