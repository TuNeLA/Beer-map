-- 0556 (lane gminvite, I-161): game invites. Rate limits, who gets it (block, ghost, in the room, push kind off), the in-app
-- list, the one-time push claim, the live-room helper of both systems, grants.
-- LOCAL / CI copy only (rh_lf). One transaction, ROLLBACK at the end. Runs the migration twice (idempotent). usage:
--   psql -d rh_lf -X -v ON_ERROR_STOP=1 -v mig=supabase/migrations/0556_game_invite.sql -f supabase/tests/gameinvite-0556.test.sql
-- Old code proof: -v mig=/dev/null → the script stops at the first game_invite call (function does not exist).
-- Prints "name|ok|detail" lines; any "|f|" = fail. Last line: "gameinvite-0556 done|t|".
\pset format unaligned
\pset tuples_only on
BEGIN;
\i :mig
\i :mig
-- people: 01 host Oggelito, 02 Lisa, 03 Kalle (blocked BY the host), 04 Nisse (ghost tonight), 05 Ida (already in the room),
-- 06 Pelle (push kind 'spel' off), 07 Sara (blocked the host), 08 Vem (not a member)
INSERT INTO auth.users (id, aud, role) SELECT ('00000000-0000-4000-8000-0000005560' || n)::uuid, 'authenticated', 'authenticated'
  FROM unnest(array['01', '02', '03', '04', '05', '06', '07', '08']) n ON CONFLICT DO NOTHING;
CREATE OR REPLACE FUNCTION pg_temp.u(p text) RETURNS uuid LANGUAGE sql AS $$ SELECT ('00000000-0000-4000-8000-0000005560' || p)::uuid $$;
CREATE OR REPLACE FUNCTION pg_temp.as_u(p text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', '{"sub":"' || pg_temp.u(p) || '","role":"authenticated"}', true);
  PERFORM set_config('request.jwt.claim.sub', pg_temp.u(p)::text, true);
END $$;
CREATE OR REPLACE FUNCTION pg_temp.err(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN EXECUTE p_sql; RETURN 'no error'; EXCEPTION WHEN others THEN RETURN sqlerrm; END $$;
CREATE TEMP TABLE r (k text, ok boolean, d text);
GRANT ALL ON r TO PUBLIC;
-- two groups: G (all of them) and H (host + Lisa)
INSERT INTO public.groups (id, name, code) VALUES ('00000000-0000-4000-8000-0000005560a0', 'Spelgänget', 'GJV556'),
  ('00000000-0000-4000-8000-0000005560b0', 'Andra gänget', 'GJV557');
INSERT INTO public.group_members (group_id, user_id, display_name)
SELECT '00000000-0000-4000-8000-0000005560a0', pg_temp.u(x), n FROM (VALUES ('01', 'Oggelito'), ('02', 'Lisa'), ('03', 'Kalle'), ('04', 'Nisse'),
  ('05', 'Ida'), ('06', 'Pelle'), ('07', 'Sara')) v(x, n);
INSERT INTO public.group_members (group_id, user_id, display_name) VALUES ('00000000-0000-4000-8000-0000005560b0', pg_temp.u('01'), 'Ogge'),
  ('00000000-0000-4000-8000-0000005560b0', pg_temp.u('02'), 'Lisa');
INSERT INTO public.user_blocks (blocker, blocked) VALUES (pg_temp.u('01'), pg_temp.u('03')), (pg_temp.u('07'), pg_temp.u('01'));
INSERT INTO public.drink_log (user_id, at, night, kind, ghost)
  VALUES (pg_temp.u('04'), now(), public.olnu_night_of(public.olnu_crew_now()), 'beer', true);
INSERT INTO public.push_prefs (user_id, off) VALUES (pg_temp.u('06'), array['spel']);
-- a spel room in G (host + Ida in it) and a party room in H
INSERT INTO public.spel_rooms (id, group_id, game, created_by) VALUES ('00000000-0000-4000-8000-0000005560c1', '00000000-0000-4000-8000-0000005560a0', 'kort', pg_temp.u('01'));
INSERT INTO public.spel_players (room_id, user_id, k, name) VALUES ('00000000-0000-4000-8000-0000005560c1', pg_temp.u('01'), 'k1', 'Oggelito'),
  ('00000000-0000-4000-8000-0000005560c1', pg_temp.u('05'), 'k5', 'Ida');
INSERT INTO public.party_rooms (id, code, host, group_id, game) VALUES ('00000000-0000-4000-8000-0000005560d1', 'QWRT', pg_temp.u('01'), '00000000-0000-4000-8000-0000005560b0', 'imposter');
INSERT INTO public.party_players (room_id, user_id, k, name, is_host) VALUES ('00000000-0000-4000-8000-0000005560d1', pg_temp.u('01'), 'k1', 'Ogge', true);

-- live-room helper (both systems; an empty / old room is not live)
INSERT INTO r SELECT 'live room G = the spel room', public.olnu_group_live_room('00000000-0000-4000-8000-0000005560a0') ->> 'room' = '00000000-0000-4000-8000-0000005560c1'
  AND public.olnu_group_live_room('00000000-0000-4000-8000-0000005560a0') ->> 'sys' = 'spel', coalesce(public.olnu_group_live_room('00000000-0000-4000-8000-0000005560a0')::text, 'null');
INSERT INTO r SELECT 'live room H = the party room (code)', public.olnu_group_live_room('00000000-0000-4000-8000-0000005560b0') ->> 'code' = 'QWRT', '';
UPDATE public.party_players SET seen_at = now() - interval '6 minutes' WHERE room_id = '00000000-0000-4000-8000-0000005560d1';
INSERT INTO r SELECT 'live room: nobody seen for 6 min = none', public.olnu_group_live_room('00000000-0000-4000-8000-0000005560b0') IS NULL, '';
UPDATE public.party_players SET seen_at = now() WHERE room_id = '00000000-0000-4000-8000-0000005560d1';
SELECT pg_temp.as_u('08') \g /dev/null
INSERT INTO r SELECT 'live room: a non-member gets null', public.olnu_group_live_room('00000000-0000-4000-8000-0000005560a0') IS NULL, '';

-- game_invite: member check, room check
INSERT INTO r SELECT 'non-member = not_member', pg_temp.err('select public.game_invite(''00000000-0000-4000-8000-0000005560a0'', ''spel'', ''00000000-0000-4000-8000-0000005560c1'', ''kort'')') ~ 'not_member', '';
SELECT pg_temp.as_u('02') \g /dev/null
INSERT INTO r SELECT 'Lisa is not in the room = no_room', (public.game_invite('00000000-0000-4000-8000-0000005560a0', 'spel', '00000000-0000-4000-8000-0000005560c1', 'kort') ->> 'reason') = 'no_room', '';
INSERT INTO r SELECT 'bad sys = invalid_sys', pg_temp.err('select public.game_invite(''00000000-0000-4000-8000-0000005560a0'', ''x'', ''00000000-0000-4000-8000-0000005560c1'', ''kort'')') ~ 'invalid_sys', '';
SELECT pg_temp.as_u('01') \g /dev/null
CREATE TEMP TABLE gi (k text, j jsonb);
GRANT ALL ON gi TO PUBLIC;
INSERT INTO gi SELECT 'a', public.game_invite('00000000-0000-4000-8000-0000005560a0', 'spel', '00000000-0000-4000-8000-0000005560c1', 'hellre');
INSERT INTO r SELECT 'host invite ok, n = 2 (Lisa, Pelle: not Kalle/Sara blocked, Nisse ghost, Ida in)', (j ->> 'ok')::boolean AND (j ->> 'n')::int = 2, j::text FROM gi WHERE k = 'a';
INSERT INTO r SELECT 'the answer has no user ids', NOT (j::text ~ '0000005560'), j::text FROM gi WHERE k = 'a';
INSERT INTO r SELECT 'the room game wins over p_game', (SELECT game FROM public.game_invites WHERE id = (j ->> 'id')::bigint) = 'kort', '' FROM gi WHERE k = 'a';
-- rate limits: 1 per host per 2 min
INSERT INTO gi SELECT 'b', public.game_invite('00000000-0000-4000-8000-0000005560b0', 'party', '00000000-0000-4000-8000-0000005560d1', 'imposter');
INSERT INTO r SELECT '2nd invite within 2 min = slow_down', j ->> 'reason' = 'slow_down', j::text FROM gi WHERE k = 'b';
UPDATE public.game_invites SET created_at = created_at - interval '3 minutes' WHERE host = pg_temp.u('01');
INSERT INTO gi SELECT 'c', public.game_invite('00000000-0000-4000-8000-0000005560b0', 'party', '00000000-0000-4000-8000-0000005560d1', 'imposter');
INSERT INTO r SELECT 'after 2 min: party invite ok, code kept', (j ->> 'ok')::boolean AND (SELECT code FROM public.game_invites WHERE id = (j ->> 'id')::bigint) = 'QWRT', j::text FROM gi WHERE k = 'c';
-- 6 per group per night
INSERT INTO public.game_invites (group_id, sys, room_id, game, host, night, created_at, expires_at)   -- 5 old ones of tonight (expired)
SELECT '00000000-0000-4000-8000-0000005560a0', 'spel', '00000000-0000-4000-8000-0000005560c1', 'kort', pg_temp.u('05'), public.olnu_night_of(public.olnu_crew_now()),
       now() - interval '2 hours', now() - interval '75 minutes'
  FROM generate_series(1, 5);
UPDATE public.game_invites SET created_at = created_at - interval '3 minutes' WHERE host = pg_temp.u('01');
INSERT INTO gi SELECT 'd', public.game_invite('00000000-0000-4000-8000-0000005560a0', 'spel', '00000000-0000-4000-8000-0000005560c1', 'kort');
INSERT INTO r SELECT '7th invite of a group tonight = night_cap', j ->> 'reason' = 'night_cap', j::text FROM gi WHERE k = 'd';
-- the in-app list
SELECT pg_temp.as_u('02') \g /dev/null
INSERT INTO r SELECT 'Lisa sees 2 invites (G spel + H party), newest first, with host + game', jsonb_array_length(j -> 'list') = 2
  AND j -> 'list' -> 0 ->> 'sys' = 'party' AND j -> 'list' -> 1 ->> 'host_name' = 'Oggelito' AND j -> 'list' -> 1 ->> 'game' = 'kort'
  AND j -> 'list' -> 1 ->> 'phase' = 'lobby', j::text FROM (SELECT public.game_invites_for_me() j) x;
INSERT INTO r SELECT 'in-app list has no user ids', NOT (public.game_invites_for_me()::text ~ '0000005560(0[1-8])'), '';
SELECT pg_temp.as_u('03') \g /dev/null
INSERT INTO r SELECT 'Kalle (blocked by the host) sees nothing', jsonb_array_length(public.game_invites_for_me() -> 'list') = 0, '';
SELECT pg_temp.as_u('07') \g /dev/null
INSERT INTO r SELECT 'Sara (blocked the host) sees nothing', jsonb_array_length(public.game_invites_for_me() -> 'list') = 0, '';
SELECT pg_temp.as_u('04') \g /dev/null
INSERT INTO r SELECT 'Nisse (ghost tonight) sees nothing', jsonb_array_length(public.game_invites_for_me() -> 'list') = 0, '';
SELECT pg_temp.as_u('05') \g /dev/null
INSERT INTO r SELECT 'Ida (in the room) sees nothing', jsonb_array_length(public.game_invites_for_me() -> 'list') = 0, '';
SELECT pg_temp.as_u('06') \g /dev/null
INSERT INTO r SELECT 'Pelle (push off) still gets the in-app pop-up', jsonb_array_length(public.game_invites_for_me() -> 'list') = 1, '';
SELECT pg_temp.as_u('01') \g /dev/null
INSERT INTO r SELECT 'the host sees no own invite', jsonb_array_length(public.game_invites_for_me() -> 'list') = 0, '';
-- a closed room: its invite is gone from the list
UPDATE public.party_rooms SET closed = true WHERE id = '00000000-0000-4000-8000-0000005560d1';
SELECT pg_temp.as_u('02') \g /dev/null
INSERT INTO r SELECT 'closed room = invite gone', jsonb_array_length(public.game_invites_for_me() -> 'list') = 1, '';
-- the push claim (service role in notify-group): host only, once, push list without push-off / blocked / ghost / in-room
RESET ROLE;
UPDATE public.game_invites SET created_at = now() - interval '1 minute' WHERE id = (SELECT (j ->> 'id')::bigint FROM gi WHERE k = 'a');
UPDATE public.game_invites SET created_at = now() - interval '6 minutes' WHERE id = (SELECT (j ->> 'id')::bigint FROM gi WHERE k = 'c');
INSERT INTO r SELECT 'push claim after 5 min = no_invite (a late push is noise)', public.game_invite_push((SELECT (j ->> 'id')::bigint FROM gi WHERE k = 'c'), pg_temp.u('01')) ->> 'reason' = 'no_invite', '';
INSERT INTO r SELECT 'push claim by someone else = no_invite', public.game_invite_push((SELECT (j ->> 'id')::bigint FROM gi WHERE k = 'a'), pg_temp.u('02')) ->> 'ok' = 'false', '';
INSERT INTO gi SELECT 'p', public.game_invite_push((SELECT (j ->> 'id')::bigint FROM gi WHERE k = 'a'), pg_temp.u('01'));
INSERT INTO r SELECT 'push claim: to = only Lisa (Pelle has spel off)', j ->> 'ok' = 'true' AND j -> 'to' = jsonb_build_array(pg_temp.u('02'))
  AND j ->> 'host_name' = 'Oggelito' AND j ->> 'group_name' = 'Spelgänget' AND j ->> 'game' = 'kort', j::text FROM gi WHERE k = 'p';
INSERT INTO r SELECT 'push claim twice = no_invite (one push per invite)', public.game_invite_push((SELECT (j ->> 'id')::bigint FROM gi WHERE k = 'a'), pg_temp.u('01')) ->> 'reason' = 'no_invite', '';
-- grants
INSERT INTO r SELECT 'grants: anon none, authenticated only the 2 RPCs, table closed',
  NOT has_function_privilege('anon', 'public.game_invite(uuid,text,text,text)', 'execute')
  AND NOT has_function_privilege('anon', 'public.game_invites_for_me()', 'execute')
  AND has_function_privilege('authenticated', 'public.game_invite(uuid,text,text,text)', 'execute')
  AND has_function_privilege('authenticated', 'public.game_invites_for_me()', 'execute')
  AND NOT has_function_privilege('authenticated', 'public.game_invite_push(bigint,uuid)', 'execute')
  AND has_function_privilege('service_role', 'public.game_invite_push(bigint,uuid)', 'execute')
  AND NOT has_function_privilege('authenticated', 'public.olnu_group_live_room(uuid)', 'execute')
  AND NOT has_function_privilege('authenticated', 'public.olnu_gi_to(bigint)', 'execute')
  AND NOT has_table_privilege('authenticated', 'public.game_invites', 'select')
  AND NOT has_table_privilege('anon', 'public.game_invites', 'insert'), '';
INSERT INTO r SELECT 'push kind spel can be stored', 'spel' = any(public.olnu_push_cats()), '';
SELECT k, ok, d FROM r;
SELECT 'gameinvite-0556 done', NOT EXISTS (SELECT 1 FROM r WHERE NOT ok), '';
ROLLBACK;
