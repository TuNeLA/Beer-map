-- 0558 (lane a2deliv, I-164 wave A): "Kör igen" re-invite (T14-02), host join requests in the poll read (T14-01), mute games
-- per group (T15-06), grants. LOCAL / CI copy only (rh_lf). One transaction, ROLLBACK at the end. Runs the migration twice. usage:
--   psql -d rh_lf -X -v ON_ERROR_STOP=1 -v mig=supabase/migrations/0558_game_delivery.sql -f supabase/tests/gamedeliv-0558.test.sql
-- Old code proof: -v mig=supabase/migrations/0556_game_invite.sql (the 0556 functions again) → the T14-01 / T14-02 / mute lines say |f|.
-- Prints "name|ok|detail" lines; any "|f|" = fail. Last line: "gamedeliv-0558 done|t|".
\pset format unaligned
\pset tuples_only on
BEGIN;
\i :mig
\i :mig
-- people: 01 host Anton, 02 Lisa, 03 Nisse (asks to join), 04 Vem (not a member), 05 Oskar (plays in the spel room)
INSERT INTO auth.users (id, aud, role) SELECT ('00000000-0000-4000-8000-0000005580' || n)::uuid, 'authenticated', 'authenticated'
  FROM unnest(array['01', '02', '03', '04', '05']) n ON CONFLICT DO NOTHING;
CREATE OR REPLACE FUNCTION pg_temp.u(p text) RETURNS uuid LANGUAGE sql AS $$ SELECT ('00000000-0000-4000-8000-0000005580' || p)::uuid $$;
CREATE OR REPLACE FUNCTION pg_temp.g(p text) RETURNS uuid LANGUAGE sql AS $$ SELECT ('00000000-0000-4000-8000-0000005580' || p)::uuid $$;
CREATE OR REPLACE FUNCTION pg_temp.as_u(p text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', '{"sub":"' || pg_temp.u(p) || '","role":"authenticated"}', true);
  PERFORM set_config('request.jwt.claim.sub', pg_temp.u(p)::text, true);
END $$;
CREATE OR REPLACE FUNCTION pg_temp.err(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN EXECUTE p_sql; RETURN 'no error'; EXCEPTION WHEN others THEN RETURN sqlerrm; END $$;
CREATE OR REPLACE FUNCTION pg_temp.inv(p_g text, p_sys text, p_room text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.game_invite(pg_temp.g(p_g), p_sys, pg_temp.g(p_room)::text, 'kort') $$;
CREATE TEMP TABLE r (k text, ok boolean, d text);
GRANT ALL ON r TO PUBLIC;
CREATE TEMP TABLE gi (k text, j jsonb);
GRANT ALL ON gi TO PUBLIC;
-- group a0 (Anton, Lisa, Nisse, Oskar), group b0 (Anton, Lisa)
INSERT INTO public.groups (id, name, code) VALUES (pg_temp.g('a0'), 'Spelgänget', 'GKV558'), (pg_temp.g('b0'), 'Andra gänget', 'GKV559');
INSERT INTO public.group_members (group_id, user_id, display_name)
SELECT pg_temp.g('a0'), pg_temp.u(x), n FROM (VALUES ('01', 'Anton'), ('02', 'Lisa'), ('03', 'Nisse'), ('05', 'Oskar')) v(x, n);
INSERT INTO public.group_members (group_id, user_id, display_name) VALUES (pg_temp.g('b0'), pg_temp.u('01'), 'Anton'), (pg_temp.g('b0'), pg_temp.u('02'), 'Lisa');
-- spel rooms c1..c7 in a0 (host Anton, Oskar seated in c1), a party room d1 in b0 (host Anton)
INSERT INTO public.spel_rooms (id, group_id, game, created_by)
SELECT pg_temp.g('c' || n), pg_temp.g('a0'), 'kort', pg_temp.u('01') FROM generate_series(1, 7) n;
INSERT INTO public.spel_players (room_id, user_id, k, name)
SELECT pg_temp.g('c' || n), pg_temp.u('01'), 'k1', 'Anton' FROM generate_series(1, 7) n;
INSERT INTO public.spel_players (room_id, user_id, k, name) VALUES (pg_temp.g('c1'), pg_temp.u('05'), 'k5', 'Oskar');
INSERT INTO public.party_rooms (id, code, host, group_id, game) VALUES (pg_temp.g('d1'), 'QWRS', pg_temp.u('01'), pg_temp.g('b0'), 'imposter');
INSERT INTO public.party_players (room_id, user_id, k, name, is_host) VALUES (pg_temp.g('d1'), pg_temp.u('01'), 'k1', 'Anton', true);

-- ---------- T14-02: "Kör igen" is not eaten by the 2-min limit ----------
SELECT pg_temp.as_u('01') \g /dev/null
INSERT INTO gi SELECT 'a', pg_temp.inv('a0', 'spel', 'c1');
INSERT INTO r SELECT 'first lobby invite ok, game_no stored', (j ->> 'ok')::boolean
  AND (SELECT game_no FROM public.game_invites WHERE id = (j ->> 'id')::bigint) = 0, j::text FROM gi WHERE k = 'a';
INSERT INTO gi SELECT 'b', pg_temp.inv('a0', 'spel', 'c1');
INSERT INTO r SELECT 'double tap (same room, same game) = slow_down', j ->> 'reason' = 'slow_down', j::text FROM gi WHERE k = 'b';
UPDATE public.spel_rooms SET game_no = 1, phase = 'lobby' WHERE id = pg_temp.g('c1');   -- one game was played, "Kör igen" = lobby again
INSERT INTO gi SELECT 'c', pg_temp.inv('a0', 'spel', 'c1');
INSERT INTO r SELECT 'Kör igen 30 s later (game_no 1) = ok', (j ->> 'ok')::boolean, j::text FROM gi WHERE k = 'c';
INSERT INTO gi SELECT 'd', pg_temp.inv('a0', 'spel', 'c2');
INSERT INTO r SELECT 'another room within 2 min = slow_down', j ->> 'reason' = 'slow_down', j::text FROM gi WHERE k = 'd';
-- night cap: 6 rooms per group per night; the room count does not grow with re-invites of one room
UPDATE public.game_invites SET created_at = created_at - interval '3 minutes' WHERE host = pg_temp.u('01');
INSERT INTO public.game_invites (group_id, sys, room_id, game, host, night, created_at, expires_at, game_no)
SELECT pg_temp.g('a0'), 'spel', pg_temp.g('c' || n), 'kort', pg_temp.u('01'), public.olnu_night_of(public.olnu_crew_now()),
       now() - interval '2 hours', now() - interval '75 minutes', 0
  FROM generate_series(2, 6) n;   -- rooms c2..c6 announced earlier tonight: 6 rooms in all
INSERT INTO gi SELECT 'e', pg_temp.inv('a0', 'spel', 'c7');
INSERT INTO r SELECT '7th room of a group tonight = night_cap', j ->> 'reason' = 'night_cap', j::text FROM gi WHERE k = 'e';
UPDATE public.spel_rooms SET game_no = 2 WHERE id = pg_temp.g('c1');
INSERT INTO gi SELECT 'f', pg_temp.inv('a0', 'spel', 'c1');
INSERT INTO r SELECT 'a known room may still re-invite under the room cap', (j ->> 'ok')::boolean, j::text FROM gi WHERE k = 'f';
INSERT INTO public.game_invites (group_id, sys, room_id, game, host, night, created_at, expires_at, game_no)
SELECT pg_temp.g('a0'), 'spel', pg_temp.g('c1'), 'kort', pg_temp.u('01'), public.olnu_night_of(public.olnu_crew_now()),
       now() - interval '2 hours', now() - interval '75 minutes', 0
  FROM generate_series(1, 5);   -- c1 now has 8 announces tonight
UPDATE public.game_invites SET created_at = created_at - interval '3 minutes' WHERE host = pg_temp.u('01') AND created_at > now() - interval '5 minutes';
UPDATE public.spel_rooms SET game_no = 3 WHERE id = pg_temp.g('c1');
INSERT INTO gi SELECT 'g', pg_temp.inv('a0', 'spel', 'c1');
INSERT INTO r SELECT '9th announce of one room tonight = night_cap', j ->> 'reason' = 'night_cap', j::text FROM gi WHERE k = 'g';

-- ---------- mute games per group ----------
SELECT pg_temp.as_u('04') \g /dev/null
INSERT INTO r SELECT 'game_mute: a non-member = not_member', pg_temp.err('select public.game_mute(pg_temp.g(''a0''), true)') ~ 'not_member', '';
SELECT pg_temp.as_u('02') \g /dev/null
INSERT INTO r SELECT 'Lisa sees the c1 invite before muting', EXISTS (SELECT 1 FROM jsonb_array_elements(public.game_invites_for_me() -> 'list') e
  WHERE e ->> 'room' = pg_temp.g('c1')::text), public.game_invites_for_me()::text;
INSERT INTO r SELECT 'game_mute read = not muted', public.game_mute(pg_temp.g('a0'), null) ->> 'muted' = 'false', '';
INSERT INTO r SELECT 'game_mute on = muted', public.game_mute(pg_temp.g('a0'), true) ->> 'muted' = 'true', '';
INSERT INTO r SELECT 'game_mutes_mine lists the muted group (and only mine)', public.game_mutes_mine() -> 'groups' = jsonb_build_array(pg_temp.g('a0')), public.game_mutes_mine()::text;
INSERT INTO r SELECT 'muted group: no invite in the list', NOT EXISTS (SELECT 1 FROM jsonb_array_elements(public.game_invites_for_me() -> 'list') e
  WHERE e ->> 'group_id' = pg_temp.g('a0')::text), public.game_invites_for_me()::text;
RESET ROLE;
INSERT INTO r SELECT 'muted member: not in the push list (olnu_gi_to)', NOT EXISTS (SELECT 1 FROM public.olnu_gi_to((SELECT (j ->> 'id')::bigint FROM gi WHERE k = 'f')) t
  WHERE t.user_id = pg_temp.u('02')) AND EXISTS (SELECT 1 FROM public.olnu_gi_to((SELECT (j ->> 'id')::bigint FROM gi WHERE k = 'f')) t WHERE t.user_id = pg_temp.u('03')), '';
SELECT pg_temp.as_u('02') \g /dev/null
INSERT INTO r SELECT 'game_mute off = not muted', public.game_mute(pg_temp.g('a0'), false) ->> 'muted' = 'false', '';
INSERT INTO r SELECT 'unmuted: the invite is back', EXISTS (SELECT 1 FROM jsonb_array_elements(public.game_invites_for_me() -> 'list') e WHERE e ->> 'group_id' = pg_temp.g('a0')::text), '';
INSERT INTO r SELECT 'game_mutes_mine empty after unmute', public.game_mutes_mine() -> 'groups' = '[]'::jsonb, '';
INSERT INTO r SELECT 'mute is per group (b0 untouched)', public.game_mute(pg_temp.g('b0'), null) ->> 'muted' = 'false', '';

-- ---------- T14 HF-09 / HF-10: an empty or dead lobby is no invite ----------
RESET ROLE;
UPDATE public.spel_players SET seen_at = now() - interval '6 minutes' WHERE room_id = pg_temp.g('c1');
SELECT pg_temp.as_u('02') \g /dev/null
INSERT INTO r SELECT 'dead lobby (nobody seen for 6 min) = no invite', NOT EXISTS (SELECT 1 FROM jsonb_array_elements(public.game_invites_for_me() -> 'list') e
  WHERE e ->> 'room' = pg_temp.g('c1')::text), '';
RESET ROLE;
UPDATE public.spel_players SET seen_at = now(), status = 'left' WHERE room_id = pg_temp.g('c1');
SELECT pg_temp.as_u('02') \g /dev/null
INSERT INTO r SELECT 'everybody left the lobby = no invite', NOT EXISTS (SELECT 1 FROM jsonb_array_elements(public.game_invites_for_me() -> 'list') e
  WHERE e ->> 'room' = pg_temp.g('c1')::text), '';
RESET ROLE;
UPDATE public.spel_players SET status = 'in' WHERE room_id = pg_temp.g('c1');
SELECT pg_temp.as_u('02') \g /dev/null
INSERT INTO r SELECT 'back in the lobby = the invite is back (guard)', EXISTS (SELECT 1 FROM jsonb_array_elements(public.game_invites_for_me() -> 'list') e
  WHERE e ->> 'room' = pg_temp.g('c1')::text), '';

-- ---------- T14-01: the host sees join requests in the poll read (both systems) ----------
UPDATE public.spel_rooms SET phase = 'pick' WHERE id = pg_temp.g('c1');
INSERT INTO public.spel_players (room_id, user_id, k, name, seat, req_at) VALUES (pg_temp.g('c1'), pg_temp.u('03'), 'k3', 'Nisse', 'req', now());
INSERT INTO public.party_players (room_id, user_id, k, name) VALUES (pg_temp.g('d1'), pg_temp.u('02'), 'k2', 'Lisa');
INSERT INTO public.party_reqs (room_id, user_id, k, name, status, at) VALUES (pg_temp.g('d1'), pg_temp.u('05'), 'k5', 'Oskar', 'ask', now());
SELECT pg_temp.as_u('01') \g /dev/null
INSERT INTO gi SELECT 'h', public.game_invites_for_me();
INSERT INTO r SELECT 'host sees 2 requests: Nisse (spel, k3) and Oskar (party, code QWRS)', jsonb_array_length(j -> 'reqs') = 2
  AND EXISTS (SELECT 1 FROM jsonb_array_elements(j -> 'reqs') e WHERE e ->> 'sys' = 'spel' AND e ->> 'k' = 'k3' AND e ->> 'name' = 'Nisse' AND e ->> 'room' = pg_temp.g('c1')::text)
  AND EXISTS (SELECT 1 FROM jsonb_array_elements(j -> 'reqs') e WHERE e ->> 'sys' = 'party' AND e ->> 'code' = 'QWRS' AND e ->> 'name' = 'Oskar'), j::text FROM gi WHERE k = 'h';
RESET ROLE;
INSERT INTO public.user_blocks (blocker, blocked) VALUES (pg_temp.u('01'), pg_temp.u('03'));
SELECT pg_temp.as_u('01') \g /dev/null
INSERT INTO r SELECT 'block: the host never sees a request of someone he blocked (Nisse gone, Oskar stays)', jsonb_array_length(j -> 'reqs') = 1
  AND j -> 'reqs' -> 0 ->> 'name' = 'Oskar', j::text FROM (SELECT public.game_invites_for_me() j) x;
RESET ROLE;
UPDATE public.user_blocks SET active = false WHERE blocker = pg_temp.u('01') AND blocked = pg_temp.u('03');
SELECT pg_temp.as_u('01') \g /dev/null
INSERT INTO r SELECT 'the request list has no user ids', NOT ((j -> 'reqs')::text ~ '0000005580(0[1-5])'), '' FROM gi WHERE k = 'h';
SELECT pg_temp.as_u('05') \g /dev/null
INSERT INTO r SELECT 'a seated player who is not the host sees no requests', jsonb_array_length(public.game_invites_for_me() -> 'reqs') = 0, '';
SELECT pg_temp.as_u('02') \g /dev/null
INSERT INTO r SELECT 'a party player who is not the host sees no requests', jsonb_array_length(public.game_invites_for_me() -> 'reqs') = 0, '';
RESET ROLE;
UPDATE public.party_reqs SET status = 'no' WHERE room_id = pg_temp.g('d1');
UPDATE public.spel_players SET seat = 'watch' WHERE room_id = pg_temp.g('c1') AND user_id = pg_temp.u('03');
SELECT pg_temp.as_u('01') \g /dev/null
INSERT INTO r SELECT 'answered requests are gone', jsonb_array_length(public.game_invites_for_me() -> 'reqs') = 0, '';
RESET ROLE;
UPDATE public.party_reqs SET status = 'ask', at = now() - interval '3 minutes' WHERE room_id = pg_temp.g('d1');
SELECT pg_temp.as_u('01') \g /dev/null
INSERT INTO r SELECT 'a party request older than 2 min is gone', jsonb_array_length(public.game_invites_for_me() -> 'reqs') = 0, '';
RESET ROLE;
UPDATE public.party_reqs SET at = now() WHERE room_id = pg_temp.g('d1');
UPDATE public.party_rooms SET closed = true WHERE id = pg_temp.g('d1');
SELECT pg_temp.as_u('01') \g /dev/null
INSERT INTO r SELECT 'a closed room shows no requests', jsonb_array_length(public.game_invites_for_me() -> 'reqs') = 0, '';
INSERT INTO r SELECT 'answer shape v 2 keeps list', public.game_invites_for_me() ->> 'v' = '2' AND jsonb_typeof(public.game_invites_for_me() -> 'list') = 'array', '';

-- ---------- grants ----------
RESET ROLE;
INSERT INTO r SELECT 'grants: game_mute only for authenticated, tables closed',
  has_function_privilege('authenticated', 'public.game_mute(uuid,boolean)', 'execute')
  AND NOT has_function_privilege('anon', 'public.game_mute(uuid,boolean)', 'execute')
  AND NOT has_table_privilege('authenticated', 'public.game_mutes', 'select')
  AND NOT has_table_privilege('anon', 'public.game_mutes', 'insert')
  AND NOT has_function_privilege('anon', 'public.game_invites_for_me()', 'execute')
  AND NOT has_function_privilege('authenticated', 'public.olnu_gi_to(bigint)', 'execute')
  AND has_function_privilege('authenticated', 'public.game_mutes_mine()', 'execute')
  AND NOT has_function_privilege('anon', 'public.game_mutes_mine()', 'execute'), '';
SELECT k, ok, d FROM r;
SELECT 'gamedeliv-0558 done', NOT EXISTS (SELECT 1 FROM r WHERE NOT ok), '';
ROLLBACK;
