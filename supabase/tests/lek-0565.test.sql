-- 0565 (lane blek, I-164 Wave B): Kvällens lekar. Bingo claims + "Stämmer?" (T13-04), missions with no drink log (T13-02),
-- Hemlig agent auto-start + morning vote of the out members (T13-05), lek_feed privacy (block, Spöke) (T13-01).
-- LOCAL / CI copy only (rh_lf). One transaction, ROLLBACK at the end. Runs the migration twice. usage:
--   psql -d rh_lf -X -v ON_ERROR_STOP=1 -v mig=supabase/migrations/0565_lek_night.sql -f supabase/tests/lek-0565.test.sql
-- Old code proof: -v mig=supabase/migrations/0558_game_delivery.sql → the 0017 rules: 3 taps by 3 people = a line, home needs a
-- beer, every member must vote (|f| lines), and the new functions do not exist (error).
-- Prints "name|ok|detail" lines; any "|f|" = fail. Last line: "lek-0565 done|t|".
\pset format unaligned
\pset tuples_only on
BEGIN;
-- the catalog is data (not in the schema snapshot): a small copy of 0017's rows
INSERT INTO public.game_mission_cat (id, kind, goal, needs_group) VALUES
  ('m001', 'checkin_bars', 2, false), ('m017', 'skal_give', 3, false), ('m029', 'skal_get', 3, false), ('m066', 'home', 1, false),
  ('m076', 'water', 1, false), ('m088', 'beer_type', 2, false), ('m098', 'queue_report', 1, false), ('m114', 'early', 1, false),
  ('m122', 'other_none', 1, false)
ON CONFLICT (id) DO UPDATE SET active = true;
-- a mission given tonight before the file: beer_type (needs beer logs) → must be swapped by the file
INSERT INTO public.game_missions (user_id, night, slot, mission, kind, goal)
VALUES ('00000000-0000-4000-8000-000000056501', public.olnu_night_of(now()), 1, 'm088', 'beer_type', 2),
       ('00000000-0000-4000-8000-000000056501', public.olnu_night_of(now()), 2, 'm001', 'checkin_bars', 2)
ON CONFLICT DO NOTHING;
\i :mig
\i :mig
-- people: 01 Anton, 02 Lisa, 03 Nisse, 04 Oskar, 05 Eva (Spöke tonight)
INSERT INTO auth.users (id, aud, role) SELECT ('00000000-0000-4000-8000-0000000565' || n)::uuid, 'authenticated', 'authenticated'
  FROM unnest(array['01', '02', '03', '04', '05']) n ON CONFLICT DO NOTHING;
CREATE OR REPLACE FUNCTION pg_temp.u(p text) RETURNS uuid LANGUAGE sql AS $$ SELECT ('00000000-0000-4000-8000-0000000565' || p)::uuid $$;
CREATE OR REPLACE FUNCTION pg_temp.g(p text) RETURNS uuid LANGUAGE sql AS $$ SELECT ('00000000-0000-4000-8000-0000000566' || p)::uuid $$;
CREATE OR REPLACE FUNCTION pg_temp.as_u(p text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', '{"sub":"' || pg_temp.u(p) || '","role":"authenticated"}', true);
  PERFORM set_config('request.jwt.claim.sub', pg_temp.u(p)::text, true);
END $$;
CREATE OR REPLACE FUNCTION pg_temp.err(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN EXECUTE p_sql; RETURN 'no error'; EXCEPTION WHEN others THEN RETURN sqlerrm; END $$;
-- fixed clock: 22:00 local tonight (T), next morning 09:00 (M)
CREATE OR REPLACE FUNCTION pg_temp.t() RETURNS timestamptz LANGUAGE sql AS $$ SELECT '2026-12-19 22:00:00+01'::timestamptz $$;
CREATE OR REPLACE FUNCTION pg_temp.n() RETURNS timestamptz LANGUAGE sql AS $$ SELECT public.olnu_night_of(pg_temp.t()) $$;
CREATE OR REPLACE FUNCTION pg_temp.tick(p_u text, p_g text, p_i int, p_on boolean DEFAULT true) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.olnu_g_tick(pg_temp.u(p_u), pg_temp.g(p_g), p_i, p_on, pg_temp.t()) $$;
CREATE OR REPLACE FUNCTION pg_temp.chk(p_u text, p_g text, p_i int, p_ok boolean DEFAULT true) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.olnu_lek_check(pg_temp.u(p_u), pg_temp.g(p_g), p_i, p_ok, pg_temp.t()) $$;
CREATE OR REPLACE FUNCTION pg_temp.lines(p_g text) RETURNS int LANGUAGE sql AS $$
  SELECT (public.olnu_g_group(pg_temp.u('01'), pg_temp.g(p_g), pg_temp.t(), false, null) -> 'bingo' ->> 'lines')::int $$;
CREATE TEMP TABLE r (k text, ok boolean, d text);
GRANT ALL ON r TO PUBLIC;
CREATE TEMP TABLE j (k text, v jsonb);
GRANT ALL ON j TO PUBLIC;

-- groups: a0 (all 5) · b0 (Anton, Lisa) · c0 (Anton, Lisa, Eva, Oskar) · d0 (Anton, Lisa, Nisse; agent off)
INSERT INTO public.groups (id, name, code) VALUES (pg_temp.g('a0'), 'Lekgänget', 'LEK565'), (pg_temp.g('b0'), 'Två', 'LEK566'),
  (pg_temp.g('c0'), 'Spökgänget', 'LEK567'), (pg_temp.g('d0'), 'Avstängt', 'LEK568');
INSERT INTO public.group_members (group_id, user_id, display_name)
SELECT pg_temp.g('a0'), pg_temp.u(x), n FROM (VALUES ('01', 'Anton'), ('02', 'Lisa'), ('03', 'Nisse'), ('04', 'Oskar'), ('05', 'Eva')) v(x, n);
INSERT INTO public.group_members (group_id, user_id, display_name) VALUES
  (pg_temp.g('b0'), pg_temp.u('01'), 'Anton'), (pg_temp.g('b0'), pg_temp.u('02'), 'Lisa'),
  (pg_temp.g('c0'), pg_temp.u('01'), 'Anton'), (pg_temp.g('c0'), pg_temp.u('02'), 'Lisa'), (pg_temp.g('c0'), pg_temp.u('05'), 'Eva'),
  (pg_temp.g('c0'), pg_temp.u('04'), 'Oskar'),
  (pg_temp.g('d0'), pg_temp.u('01'), 'Anton'), (pg_temp.g('d0'), pg_temp.u('02'), 'Lisa'), (pg_temp.g('d0'), pg_temp.u('03'), 'Nisse');
INSERT INTO public.game_bingo_cards (group_id, night, card, n) VALUES
  (pg_temp.g('a0'), pg_temp.n(), array[10, 11, 12, 13, 14, 15, 16, 17, 18], 80),
  (pg_temp.g('b0'), pg_temp.n(), array[20, 21, 22, 23, 24, 25, 26, 27, 28], 80);

-- ---------- T13-04 bingo: a claim counts only after "Stämmer" by others ----------
INSERT INTO r SELECT 'need: 5 members = 2, 2 members = 1', public.olnu_lek_need(pg_temp.g('a0')) = 2 AND public.olnu_lek_need(pg_temp.g('b0')) = 1,
  public.olnu_lek_need(pg_temp.g('a0')) || '/' || public.olnu_lek_need(pg_temp.g('b0'));
INSERT INTO j SELECT 't0', pg_temp.tick('01', 'a0', 0);
INSERT INTO j SELECT 't1', pg_temp.tick('02', 'a0', 1);
INSERT INTO j SELECT 't2', pg_temp.tick('03', 'a0', 2);
INSERT INTO r SELECT '3 taps by 3 people on row 1 = NO line (T13-04)', pg_temp.lines('a0') = 0
  AND (SELECT lines FROM public.game_bingo_cards WHERE group_id = pg_temp.g('a0')) = 0, pg_temp.lines('a0')::text;
INSERT INTO r SELECT 'a tick is a waiting claim', (v ->> 'claim')::boolean AND v ->> 'state' = 'wait', v::text FROM j WHERE k = 't0';
INSERT INTO r SELECT 'the claimer cannot say Stämmer to his own claim', pg_temp.err($q$SELECT pg_temp.chk('01', 'a0', 0)$q$) LIKE '%is_yours%',
  pg_temp.err($q$SELECT pg_temp.chk('01', 'a0', 0)$q$);
INSERT INTO j SELECT 'c1', pg_temp.tick('02', 'a0', 0);   -- Lisa taps Anton's waiting square = "Stämmer"
INSERT INTO r SELECT '1 yes of 2 needed: still waiting', v ->> 'state' = 'wait' AND pg_temp.lines('a0') = 0, v::text FROM j WHERE k = 'c1';
INSERT INTO j SELECT 'c2', pg_temp.chk('03', 'a0', 0);
INSERT INTO r SELECT '2 yes: the square counts', v ->> 'state' = 'ok'
  AND EXISTS (SELECT 1 FROM public.game_bingo_ticks WHERE group_id = pg_temp.g('a0') AND idx = 0 AND ticked AND user_id = pg_temp.u('01')), v::text FROM j WHERE k = 'c2';
INSERT INTO j SELECT 'c3', pg_temp.chk('01', 'a0', 1);
INSERT INTO j SELECT 'c4', pg_temp.chk('04', 'a0', 1);
INSERT INTO j SELECT 'c5', pg_temp.chk('01', 'a0', 2);
INSERT INTO j SELECT 'c6', pg_temp.chk('05', 'a0', 2);
INSERT INTO r SELECT 'all 3 squares confirmed = BINGO (new_bingo once)', (v ->> 'new_bingo')::boolean AND pg_temp.lines('a0') = 1
  AND NOT ((SELECT v FROM j WHERE k = 'c4') ->> 'new_bingo')::boolean, v::text FROM j WHERE k = 'c6';
INSERT INTO r SELECT 'untick by someone else = not_yours', pg_temp.err($q$SELECT pg_temp.tick('02', 'a0', 0, false)$q$) LIKE '%not_yours%',
  pg_temp.err($q$SELECT pg_temp.tick('02', 'a0', 0, false)$q$);
INSERT INTO j SELECT 'u0', pg_temp.tick('01', 'a0', 0, false);
INSERT INTO r SELECT 'untick by the ticker: square and line go', pg_temp.lines('a0') = 0 AND v ->> 'state' = 'off', v::text FROM j WHERE k = 'u0';
INSERT INTO j SELECT 'n1', pg_temp.chk('05', 'a0', 1, false);
INSERT INTO r SELECT '1 "Stämmer inte" of 2: the square stays', (SELECT ticked FROM public.game_bingo_ticks WHERE group_id = pg_temp.g('a0') AND idx = 1),
  (SELECT v::text FROM j WHERE k = 'n1');
INSERT INTO j SELECT 'n2', pg_temp.chk('03', 'a0', 1, false);
INSERT INTO r SELECT '2 "Stämmer inte" take a counted square away', v ->> 'state' = 'no'
  AND NOT (SELECT ticked FROM public.game_bingo_ticks WHERE group_id = pg_temp.g('a0') AND idx = 1), v::text FROM j WHERE k = 'n2';
-- group b0 (need 1): Anton claims all 9, Lisa confirms → Helt hus
SELECT pg_temp.tick('01', 'b0', i) FROM generate_series(0, 8) i \g /dev/null
INSERT INTO r SELECT 'b0: 9 claims by one player = no line yet', pg_temp.lines('b0') = 0, pg_temp.lines('b0')::text;
INSERT INTO j SELECT 'b' || i, pg_temp.chk('02', 'b0', i) FROM generate_series(0, 8) i;
INSERT INTO r SELECT 'b0: all 9 confirmed = Helt hus (full_at, new_full once)', (SELECT full_at IS NOT NULL FROM public.game_bingo_cards WHERE group_id = pg_temp.g('b0'))
  AND (SELECT count(*) FROM j WHERE k LIKE 'b%' AND (v ->> 'new_full')::boolean) = 1, (SELECT v::text FROM j WHERE k = 'b8');

-- ---------- T13-02 missions: no kind needs a drink log ----------
INSERT INTO r SELECT 'catalog: beer_type, early, other_none, skal_get not handed out',
  NOT EXISTS (SELECT 1 FROM public.game_mission_cat WHERE active AND kind IN ('beer_type', 'early', 'other_none', 'skal_get')),
  (SELECT string_agg(kind || ':' || active, ',') FROM public.game_mission_cat);
INSERT INTO r SELECT 'tonight''s beer_type mission swapped to a free kind (slot kept)',
  (SELECT kind FROM public.game_missions WHERE user_id = pg_temp.u('01') AND night = public.olnu_night_of(now()) AND slot = 1) NOT IN ('beer_type', 'early', 'other_none', 'skal_get', 'checkin_bars'),
  (SELECT string_agg(slot || ':' || kind, ',') FROM public.game_missions WHERE user_id = pg_temp.u('01') AND night = public.olnu_night_of(now()));
INSERT INTO public.game_facts (user_id, night, home_at) VALUES (pg_temp.u('03'), pg_temp.n(), pg_temp.t() + interval '2 hours')
  ON CONFLICT (user_id, night) DO UPDATE SET home_at = excluded.home_at;
INSERT INTO r SELECT '"Jag är hemma" 00:00 with NO beer logged = home mission done',
  public.olnu_g_progress(pg_temp.u('03'), pg_temp.n(), 'home', pg_temp.t() + interval '2 hours') = 1,
  public.olnu_g_progress(pg_temp.u('03'), pg_temp.n(), 'home', pg_temp.t() + interval '2 hours')::text;
INSERT INTO public.game_facts (user_id, night, home_at) VALUES (pg_temp.u('04'), pg_temp.n(), pg_temp.t() + interval '5 hours')
  ON CONFLICT (user_id, night) DO UPDATE SET home_at = excluded.home_at;
INSERT INTO r SELECT '"Jag är hemma" at 03:00 = not done (before 02:00 rule kept)',
  public.olnu_g_progress(pg_temp.u('04'), pg_temp.n(), 'home', pg_temp.t() + interval '5 hours') = 0, '';
SELECT pg_temp.as_u('01') \g /dev/null
SELECT public.olnu_g_assign(pg_temp.u('02'), pg_temp.n() + d * interval '1 day', pg_temp.t() + d * interval '1 day') FROM generate_series(1, 20) d \g /dev/null
INSERT INTO r SELECT 'assign never gives an inactive kind (20 nights)', count(*) = 60
  AND NOT bool_or(kind IN ('beer_type', 'early', 'other_none', 'skal_get')), string_agg(DISTINCT kind, ',')
  FROM public.game_missions WHERE user_id = pg_temp.u('02') AND night > pg_temp.n();

-- ---------- T13-05 Hemlig agent: auto-start ----------
-- out now (check-ins tonight): Anton, Lisa, Nisse, Eva. Eva is a 👻 Spöke (ghost pin now).
INSERT INTO public.checkins (user_id, bar_id, bar_name, lat, lng, expires_at)
SELECT pg_temp.u(x), 'bar1', 'Bar 1', 60.15, 15.19, pg_temp.n() FROM unnest(array['01', '02', '03', '05']) x;
INSERT INTO public.beers (user_id, lat, lng, expires_at, ghost) VALUES (pg_temp.u('05'), 60.15, 15.19, now() + interval '3 hours', true);
INSERT INTO r SELECT 'auto agent not before 19:00', NOT public.olnu_lek_agent_auto(pg_temp.g('a0'), pg_temp.t() - interval '7 hours'), '';
INSERT INTO j SELECT 'auto', to_jsonb(public.olnu_lek_agent_auto(pg_temp.g('a0'), pg_temp.t()));
INSERT INTO r SELECT 'a0: 3 out (no Spöke) at 22:00 = agent chosen automatically', (SELECT v = 'true' FROM j WHERE k = 'auto')
  AND (SELECT auto AND agent IN (pg_temp.u('01'), pg_temp.u('02'), pg_temp.u('03')) FROM public.game_agents WHERE group_id = pg_temp.g('a0') AND night = pg_temp.n()),
  (SELECT agent::text FROM public.game_agents WHERE group_id = pg_temp.g('a0'));
INSERT INTO r SELECT 'auto agent: no ''Startad av'' name in game_group (started_by = nobody)',
  (public.olnu_g_group(pg_temp.u('04'), pg_temp.g('a0'), pg_temp.t(), true, 80) -> 'agent' ->> 'by') IS NULL,
  (public.olnu_g_group(pg_temp.u('04'), pg_temp.g('a0'), pg_temp.t(), true, 80) -> 'agent')::text;
INSERT INTO r SELECT 'a0: once per night', NOT public.olnu_lek_agent_auto(pg_temp.g('a0'), pg_temp.t() + interval '1 hour')
  AND (SELECT count(*) FROM public.game_agents WHERE group_id = pg_temp.g('a0')) = 1, '';
INSERT INTO r SELECT 'c0: 2 out + a Spöke = no agent (the Spöke never counts)', NOT public.olnu_lek_agent_auto(pg_temp.g('c0'), pg_temp.t()), '';
SELECT pg_temp.as_u('02') \g /dev/null
INSERT INTO r SELECT 'd0: switched off by a member = no agent', (public.lek_set_agent_auto(pg_temp.g('d0'), false) ->> 'ok')::boolean
  AND NOT public.olnu_lek_agent_auto(pg_temp.g('d0'), pg_temp.t()), '';
SELECT pg_temp.as_u('04') \g /dev/null
INSERT INTO r SELECT 'a non-member cannot switch it', pg_temp.err($q$SELECT public.lek_set_agent_auto(pg_temp.g('d0'), true)$q$) LIKE '%not_member%', '';

-- ---------- T13-05 morning vote: the members who were OUT vote ----------
CREATE OR REPLACE FUNCTION pg_temp.m() RETURNS timestamptz LANGUAGE sql AS $$ SELECT pg_temp.t() + interval '11 hours' $$;
CREATE OR REPLACE FUNCTION pg_temp.agent() RETURNS uuid LANGUAGE sql AS $$ SELECT agent FROM public.game_agents WHERE group_id = pg_temp.g('a0') AND night = pg_temp.n() $$;
INSERT INTO r SELECT 'needed = out members minus the agent = 3 (Oskar stayed home)', public.olnu_lek_voters(pg_temp.g('a0'), pg_temp.n(), pg_temp.agent()) = 3,
  public.olnu_lek_voters(pg_temp.g('a0'), pg_temp.n(), pg_temp.agent())::text;
SELECT public.olnu_g_vote(pg_temp.u(x), pg_temp.g('a0'), public.olnu_g_key(pg_temp.g('a0'), pg_temp.u('04')), pg_temp.m())
  FROM unnest(array['01', '02', '03']) x WHERE pg_temp.u(x) <> pg_temp.agent() \g /dev/null
INSERT INTO r SELECT '2 of 3 out voters: not revealed yet', (SELECT revealed_at IS NULL FROM public.game_agents WHERE group_id = pg_temp.g('a0')), '';
SELECT public.olnu_g_vote(pg_temp.u('05'), pg_temp.g('a0'), public.olnu_g_key(pg_temp.g('a0'), pg_temp.agent()), pg_temp.m()) \g /dev/null
INSERT INTO r SELECT 'all out members voted at 09:00 = revealed (Oskar, home, not needed)',
  (SELECT revealed_at IS NOT NULL AND correct = 1 FROM public.game_agents WHERE group_id = pg_temp.g('a0')),
  (SELECT row(revealed_at, correct, votes)::text FROM public.game_agents WHERE group_id = pg_temp.g('a0'));

-- ---------- T13-01 Kvällens spår: lek_feed + privacy ----------
INSERT INTO public.game_missions (user_id, night, slot, mission, kind, goal, progress, done_at) VALUES
  (pg_temp.u('05'), pg_temp.n(), 1, 'm001', 'checkin_bars', 2, 2, pg_temp.t()),
  (pg_temp.u('03'), pg_temp.n(), 1, 'm076', 'water', 1, 1, pg_temp.t());
INSERT INTO j SELECT 'fA', public.olnu_lek_group(pg_temp.u('01'), pg_temp.g('a0'), pg_temp.t());
INSERT INTO r SELECT 'feed: events of tonight (tick, line, agent, mission)',
  (SELECT count(*) FROM jsonb_array_elements(v -> 'events') e WHERE e ->> 't' IN ('tick', 'line', 'agent', 'mission')) >= 4, (v -> 'events')::text FROM j WHERE k = 'fA';
INSERT INTO r SELECT 'feed: no mission event of the Spöke (Eva), Nisse''s is there',
  NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v -> 'events') e WHERE e ->> 't' = 'mission' AND e ->> 'name' = 'Eva')
  AND EXISTS (SELECT 1 FROM jsonb_array_elements(v -> 'events') e WHERE e ->> 't' = 'mission' AND e ->> 'name' = 'Nisse'), '' FROM j WHERE k = 'fA';
INSERT INTO r SELECT 'feed: the agent''s mission is never in another member''s feed',
  (v -> 'agent' ->> 'mission') IS NULL OR pg_temp.agent() = pg_temp.u('01'), (v -> 'agent')::text FROM j WHERE k = 'fA';
INSERT INTO public.user_blocks (blocker, blocked) VALUES (pg_temp.u('02'), pg_temp.u('01'));
INSERT INTO j SELECT 'fL', public.olnu_lek_group(pg_temp.u('02'), pg_temp.g('a0'), pg_temp.t());
INSERT INTO r SELECT 'feed: Lisa blocked Anton = no Anton event, no Anton name anywhere', position('Anton' in v::text) = 0, v::text FROM j WHERE k = 'fL';
INSERT INTO r SELECT 'feed: claims carry my answer (mine) and the need', (v -> 'bingo' ->> 'need')::int = 2
  AND EXISTS (SELECT 1 FROM jsonb_array_elements(v -> 'bingo' -> 'claims') c WHERE c ? 'mine'), (v -> 'bingo')::text FROM j WHERE k = 'fL';
SELECT pg_temp.as_u('01') \g /dev/null
INSERT INTO r SELECT 'lek_feed (RPC) as Anton: his 4 groups', jsonb_array_length(public.lek_feed() -> 'groups') = 4, '';
INSERT INTO r SELECT 'grants: anon cannot call lek_feed / lek_bingo_check; nobody calls olnu_lek_check',
  NOT has_function_privilege('anon', 'public.lek_feed()', 'execute') AND NOT has_function_privilege('anon', 'public.lek_bingo_check(uuid,integer,boolean)', 'execute')
  AND NOT has_function_privilege('authenticated', 'public.olnu_lek_check(uuid,uuid,integer,boolean,timestamptz)', 'execute')
  AND has_function_privilege('authenticated', 'public.lek_feed()', 'execute'), '';
-- Uppdrag klart (now() night): only the agent
INSERT INTO public.game_agents (group_id, night, agent, mission, started_by, auto) VALUES (pg_temp.g('b0'), public.olnu_night_of(now()), pg_temp.u('01'), 7, pg_temp.u('01'), true);
INSERT INTO r SELECT 'Uppdrag klart: the agent can report it', (public.lek_agent_done(pg_temp.g('b0')) ->> 'ok')::boolean, '';
SELECT pg_temp.as_u('02') \g /dev/null
INSERT INTO r SELECT 'Uppdrag klart: another member cannot (no_agent)', pg_temp.err($q$SELECT public.lek_agent_done(pg_temp.g('b0'))$q$) LIKE '%no_agent%', '';

SELECT k || '|' || CASE WHEN coalesce(ok, false) THEN 't' ELSE 'f' END || '|' || left(coalesce(d, ''), 300) FROM r;
SELECT 'lek-0565 done|' || CASE WHEN bool_and(coalesce(ok, false)) AND count(*) >= 30 THEN 't' ELSE 'f' END || '|' || count(*) FROM r;
ROLLBACK;
