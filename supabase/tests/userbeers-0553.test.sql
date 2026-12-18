-- 0553 (lane bmadd, owner I-160 BM-add): user-added beers. Rate limit, dedupe, mine vs live, report, search, owner queue.
-- LOCAL / CI copy only (rh_lf). One transaction, ROLLBACK at the end. Runs the migration twice (idempotent).
-- usage:
--   psql -d rh_lf -X -v ON_ERROR_STOP=1 -v mig=supabase/migrations/0553_user_beers.sql -f supabase/tests/userbeers-0553.test.sql
-- Old code proof: a database without 0553 and -v mig=/dev/null stops at the first beer_add call (function does not exist).
-- Prints "name|ok|detail" lines; any "|f|" = fail. Last line: "userbeers-0553 done|t|".
\pset format unaligned
\pset tuples_only on
BEGIN;
SELECT to_regclass('public.beer_catalog') IS NULL AS need552 \gset
\if :need552
\i supabase/migrations/0552_beer_catalog_search.sql
\endif
\i :mig
\i :mig
INSERT INTO auth.users (id, aud, role, is_anonymous) VALUES
  ('00000000-0000-4000-8000-000000000a01', 'authenticated', 'authenticated', true),
  ('00000000-0000-4000-8000-000000000a02', 'authenticated', 'authenticated', true),
  ('00000000-0000-4000-8000-000000000a03', 'authenticated', 'authenticated', true),
  ('00000000-0000-4000-8000-000000000a04', 'authenticated', 'authenticated', true),
  ('00000000-0000-4000-8000-000000000a05', 'authenticated', 'authenticated', true);
CREATE TEMP TABLE r (k text, ok boolean, d text);
GRANT ALL ON r TO PUBLIC;
CREATE OR REPLACE FUNCTION pg_temp.as_user(p text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', ('00000000-0000-4000-8000-000000000' || p)::uuid, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', ('00000000-0000-4000-8000-000000000' || p), true);
  PERFORM set_config('request.headers', json_build_object('x-forwarded-for', '10.0.0.' || right(p, 1))::text, true);
END $$;
-- the error code of one call ('' = no error)
CREATE OR REPLACE FUNCTION pg_temp.err(p_sql text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  RETURN '';
EXCEPTION WHEN others THEN RETURN SQLERRM;
END $$;
CREATE TEMP TABLE ids (k text primary key, id text);
GRANT ALL ON ids TO PUBLIC;

-- ---------- helpers ----------
INSERT INTO r SELECT 'fold: å ä ö æ ß and signs', public.olnu_ub_fold('Åbro Bryggeri – Ölstugan Æble Straße!') = 'abro bryggeri olstugan aeble strasse', public.olnu_ub_fold('Åbro Bryggeri – Ölstugan Æble Straße!');
INSERT INTO r SELECT 'fold: translate lists have the same length', char_length('åäáàâãāéèêëēíìîïóòôõöōúùûüūýÿñçšžčřěůł') = char_length('aaaaaaaeeeeeiiiioooooouuuuuyyncszcreul'), '';
INSERT INTO r SELECT 'fold: Greek and Cyrillic letters stay (ё -> е, й -> и, ά -> α; = the app)', public.olnu_ub_fold('Пиво ЖИГУЛЁВСКОЕ Μύθος Ölstugan') = 'пиво жигулевское μυθος olstugan', public.olnu_ub_fold('Пиво ЖИГУЛЁВСКОЕ Μύθος Ölstugan');
INSERT INTO r SELECT 'key: beer words, pack sizes and word order', public.olnu_ub_key('Heineken Beer 33cl') = 'heineken' AND public.olnu_ub_key('Guld Norrlands Öl 50 cl') = 'guld norrlands', public.olnu_ub_key('Guld Norrlands Öl 50 cl');
INSERT INTO r SELECT 'brewery key: company words', public.olnu_ub_brew_key('Spendrups Bryggeri AB') = 'spendrups', public.olnu_ub_brew_key('Spendrups Bryggeri AB');
INSERT INTO r SELECT 'ean: check digit, UPC-A -> EAN-13, EAN-8', public.olnu_ub_ean('7310070006615') = '7310070006615' AND public.olnu_ub_ean('7310070006617') IS NULL
  AND public.olnu_ub_ean('036000291452') = '0036000291452' AND public.olnu_ub_ean('96385074') = '96385074' AND public.olnu_ub_ean('123') IS NULL, '';
INSERT INTO r SELECT 'new id: u + 10 base36', public.olnu_ub_newid() ~ '^u[0-9a-z]{10}$', public.olnu_ub_newid();

-- ---------- input checks ----------
SELECT pg_temp.as_user('a01') \g /dev/null
INSERT INTO r SELECT 'anon (no uid) is refused', (SELECT pg_temp.err($q$SELECT set_config('request.jwt.claims', '{}', true), set_config('request.jwt.claim.sub', '', true), public.beer_add('Duvel', null, 'ale', 'BE', null)$q$)) ~ 'not_authenticated', '';
SELECT pg_temp.as_user('a01') \g /dev/null
INSERT INTO r SELECT 'name too short', pg_temp.err($q$SELECT public.beer_add('D', null, 'ale', null, null)$q$) = 'bad_name', '';
INSERT INTO r SELECT 'name with a link', pg_temp.err($q$SELECT public.beer_add('Köp på www.spam.se', null, 'ale', null, null)$q$) = 'bad_name', '';
INSERT INTO r SELECT 'name with a phone number', pg_temp.err($q$SELECT public.beer_add('Ring 070-123 45 67', null, 'ale', null, null)$q$) = 'bad_name', '';
INSERT INTO r SELECT 'name with odd signs', pg_temp.err($q$SELECT public.beer_add('Öl <script>', null, 'ale', null, null)$q$) = 'bad_name', '';
INSERT INTO r SELECT 'name aaaaa', pg_temp.err($q$SELECT public.beer_add('Laaaaaager', null, 'lager', null, null)$q$) = 'bad_name', '';
INSERT INTO r SELECT 'junk word "test"', pg_temp.err($q$SELECT public.beer_add('Test', null, 'lager', null, null)$q$) = 'bad_word', '';
INSERT INTO r SELECT 'profanity (own list)', pg_temp.err($q$SELECT public.beer_add('Fuck IPA', null, 'ipa', null, null)$q$) = 'bad_word', '';
-- the base copy has no rows in ugc_badwords (live has the 0207 list): one test pattern proves the filter is asked
INSERT INTO public.ugc_badwords (pattern, note) VALUES ('\mzzfulord\w*', 'test 0553') ON CONFLICT (pattern) DO NOTHING;
INSERT INTO r SELECT 'profanity (word filter 0207)', pg_temp.err($q$SELECT public.beer_add('Zzfulord Lager', null, 'lager', null, null)$q$) = 'bad_word', '';
INSERT INTO r SELECT 'bad brewery', pg_temp.err($q$SELECT public.beer_add('Duvel', 'x@y', 'ale', null, null)$q$) = 'bad_brewery', '';
INSERT INTO r SELECT 'bad style', pg_temp.err($q$SELECT public.beer_add('Duvel', null, 'wine', null, null)$q$) = 'bad_style', '';
INSERT INTO r SELECT 'bad country', pg_temp.err($q$SELECT public.beer_add('Duvel', null, 'ale', 'BEL', null)$q$) = 'bad_country', '';
INSERT INTO r SELECT 'bad EAN check digit', pg_temp.err($q$SELECT public.beer_add('Duvel', null, 'ale', null, '5411681014006')$q$) = 'bad_ean', '';
INSERT INTO r SELECT 'only beer words is no name', pg_temp.err($q$SELECT public.beer_add('Beer 33 cl', null, 'lager', null, null)$q$) = 'bad_name', '';
INSERT INTO r SELECT 'nothing was written by refused calls', NOT EXISTS (SELECT 1 FROM public.user_beers), '';

-- ---------- a new beer: mine ----------
INSERT INTO ids SELECT 'duvel', (public.beer_add('  Duvel  ', 'Duvel Moortgat', 'ale', 'be', '5411681014005') ->> 'id');
INSERT INTO r SELECT 'a new beer: status mine, id u…, fields cleaned', (SELECT b.status = 'mine' AND b.name = 'Duvel' AND b.country = 'BE' AND b.ean = '5411681014005' AND b.id ~ '^u[0-9a-z]{10}$'
  FROM public.user_beers b WHERE b.id = (SELECT id FROM ids WHERE k = 'duvel')), (SELECT row_to_json(b)::text FROM public.user_beers b);
INSERT INTO r SELECT 'the adder sees it at once (for_me + search)', jsonb_array_length(public.user_beers_for_me()) = 1
  AND (public.user_beer_search('duv', 20) -> 0 ->> 'id') = (SELECT id FROM ids WHERE k = 'duvel')
  AND (public.user_beer_search('duv', 20) -> 0 ->> 'src') = 'user' AND (public.user_beer_search('duv', 20) -> 0 ->> 'mine') = 'true', public.user_beer_search('duv', 20)::text;
INSERT INTO r SELECT 'search by EAN and by brewery', (public.user_beer_search('5411681014005', 20) -> 0 ->> 'id') = (SELECT id FROM ids WHERE k = 'duvel')
  AND (public.user_beer_search('moortgat', 20) -> 0 ->> 'id') = (SELECT id FROM ids WHERE k = 'duvel'), '';
INSERT INTO r SELECT 'an empty search gives nothing', public.user_beer_search('  ', 20) = '[]'::jsonb, '';
-- the same user again = dup of the own beer, no new row
INSERT INTO r SELECT 'the same beer again: dup, same id', (SELECT x ->> 'status' = 'dup' AND x ->> 'dup_id' = (SELECT id FROM ids WHERE k = 'duvel') FROM public.beer_add('DUVEL', null, 'ale', null, null) x)
  AND (SELECT count(*) FROM public.user_beers) = 1, '';

-- ---------- others: not visible while mine; dedupe; 3 adders = live ----------
SELECT pg_temp.as_user('a02') \g /dev/null
INSERT INTO r SELECT 'another user does not see a mine beer', public.user_beer_search('duvel', 20) = '[]'::jsonb AND public.user_beers_for_me() = '[]'::jsonb, '';
INSERT INTO r SELECT 'another user can not report a beer it can not see', pg_temp.err($q$SELECT public.beer_report((SELECT id FROM ids WHERE k = 'duvel'), 'spam')$q$) = 'not_found', '';
INSERT INTO r SELECT 'user 2 adds the same EAN with another name: dup', (SELECT x ->> 'status' = 'dup' AND x ->> 'id' = (SELECT id FROM ids WHERE k = 'duvel') AND x ->> 'live' = 'false'
  FROM public.beer_add('Duvel Belgian Golden Ale', null, 'ale', null, '5411681014005') x), '';
INSERT INTO r SELECT 'user 2 sees it now (an adder)', jsonb_array_length(public.user_beer_search('duvel', 20)) = 1 AND (public.user_beers_for_me() -> 0 ->> 'own') = 'false', public.user_beers_for_me()::text;
SELECT pg_temp.as_user('a03') \g /dev/null
INSERT INTO r SELECT 'user 3: same name + brewery (other spelling), new EAN: dup, now live', (SELECT x ->> 'status' = 'dup' AND x ->> 'live' = 'true'
  FROM public.beer_add('duvel', 'Duvel Moortgat NV', 'ale', null, '5411681014012') x), '';
INSERT INTO r SELECT 'the new EAN is kept as an alias', (SELECT b.adds = 3 AND b.status = 'live' AND b.ean_alt = ARRAY['5411681014012'] FROM public.user_beers b WHERE b.id = (SELECT id FROM ids WHERE k = 'duvel')), (SELECT row_to_json(b)::text FROM public.user_beers b);
SELECT pg_temp.as_user('a04') \g /dev/null
INSERT INTO r SELECT 'live: a 4th user finds it without adding it (also by the alias EAN)', (public.user_beer_search('duvel', 20) -> 0 ->> 'mine') = 'false'
  AND (public.user_beer_search('5411681014012', 20) -> 0 ->> 'id') = (SELECT id FROM ids WHERE k = 'duvel'), public.user_beer_search('duvel', 20)::text;
INSERT INTO r SELECT 'a Cyrillic name is a name (old: folded away = bad_name)', pg_temp.err($q$SELECT public.beer_add('Жигулёвское', null, 'lager', 'RU', null)$q$) = '', pg_temp.err($q$SELECT public.beer_add('Жигулёвское', null, 'lager', 'RU', null)$q$);
-- other brewery = another beer
INSERT INTO ids SELECT 'juicy1', public.beer_add('Juicy IPA', 'Ringnes', 'ipa', null, null) ->> 'id';
INSERT INTO ids SELECT 'juicy2', public.beer_add('Juicy IPA', 'Carlsberg', 'ipa', null, null) ->> 'id';
INSERT INTO r SELECT 'same name, other brewery = 2 beers', (SELECT count(DISTINCT id) FROM ids WHERE k LIKE 'juicy%') = 2, '';

-- ---------- report: not own; 3 people = hidden ----------
SELECT pg_temp.as_user('a01') \g /dev/null
INSERT INTO r SELECT 'the first adder can not report the own beer', pg_temp.err($q$SELECT public.beer_report((SELECT id FROM ids WHERE k = 'duvel'), 'spam')$q$) = 'own_beer', '';
INSERT INTO r SELECT 'a bad reason is refused', pg_temp.err($q$SELECT public.beer_report((SELECT id FROM ids WHERE k = 'duvel'), 'hate')$q$) = 'invalid_reason', '';
SELECT pg_temp.as_user('a02') \g /dev/null
INSERT INTO r SELECT 'report 1', (public.beer_report((SELECT id FROM ids WHERE k = 'duvel'), 'wrong') ->> 'hidden') = 'false', '';
INSERT INTO r SELECT 'the same person twice counts once', (public.beer_report((SELECT id FROM ids WHERE k = 'duvel'), 'spam') ->> 'count') = '1', '';
SELECT pg_temp.as_user('a03') \g /dev/null
SELECT public.beer_report((SELECT id FROM ids WHERE k = 'duvel'), 'rude') \g /dev/null
SELECT pg_temp.as_user('a04') \g /dev/null
INSERT INTO r SELECT 'report 3 from 3 people: hidden', (public.beer_report((SELECT id FROM ids WHERE k = 'duvel'), 'spam') ->> 'hidden') = 'true', '';
INSERT INTO r SELECT 'a hidden beer is not in search', public.user_beer_search('duvel', 20) = '[]'::jsonb, '';
SELECT pg_temp.as_user('a01') \g /dev/null
INSERT INTO r SELECT 'a hidden beer is not in my list (also for the adder)', public.user_beers_for_me() = '[]'::jsonb, '';
SELECT pg_temp.as_user('a05') \g /dev/null
INSERT INTO r SELECT 'adding a hidden beer again is refused', pg_temp.err($q$SELECT public.beer_add('Duvel', null, 'ale', null, null)$q$) = 'hidden_beer', '';

-- ---------- owner: key, approve ----------
INSERT INTO public.owner_keys (key_hash) VALUES (encode(extensions.digest('test-owner-key-0553', 'sha256'), 'hex'));
INSERT INTO r SELECT 'owner queue: a wrong key gets 403', (public.owner_user_beers('wrong', null, 10) ->> 'code') = 'PT403', '';
INSERT INTO r SELECT 'owner queue: hidden first, with reasons', (public.owner_user_beers('test-owner-key-0553', null, 10) -> 0 ->> 'status') = 'hidden'
  AND (public.owner_user_beers('test-owner-key-0553', null, 10) -> 0 -> 'reasons' ->> 'spam') = '1', public.owner_user_beers('test-owner-key-0553', null, 10)::text;
INSERT INTO r SELECT 'owner approves: answer live', (public.owner_user_beer_set('test-owner-key-0553', (SELECT id FROM ids WHERE k = 'duvel'), 'live') ->> 'status') = 'live', '';
INSERT INTO r SELECT 'owner approves: row live, reports 0', (SELECT b.status = 'live' AND b.reports = 0 FROM public.user_beers b WHERE b.id = (SELECT id FROM ids WHERE k = 'duvel')), '';
-- one transaction = one now(): move the decision 1 minute back, so a new report is "after" it (each RPC is its own transaction on the server)
UPDATE public.user_beers SET owner_at = now() - interval '1 minute' WHERE id = (SELECT id FROM ids WHERE k = 'duvel');
UPDATE public.user_beer_reports SET created_at = now() - interval '2 minutes' WHERE beer_id = (SELECT id FROM ids WHERE k = 'duvel');
INSERT INTO r SELECT 'old reports do not hide it again', (public.user_beer_search('duvel', 20) -> 0 ->> 'id') = (SELECT id FROM ids WHERE k = 'duvel'), '';
SELECT pg_temp.as_user('a05') \g /dev/null
INSERT INTO r SELECT 'a report after the owner decision counts from 1', (SELECT x ->> 'count' = '1' AND x ->> 'hidden' = 'false' FROM public.beer_report((SELECT id FROM ids WHERE k = 'duvel'), 'spam') x), '';
SELECT pg_temp.as_user('a02') \g /dev/null
-- owner approves a mine beer of one person
INSERT INTO ids SELECT 'local', public.beer_add('Ludvika Hembrygd', 'Ludvika Mikrobryggeri', 'lager', 'SE', null) ->> 'id';
SELECT pg_temp.as_user('a03') \g /dev/null
INSERT INTO r SELECT 'before approval: not visible to others', public.user_beer_search('hembrygd', 20) = '[]'::jsonb, '';
SELECT public.owner_user_beer_set('test-owner-key-0553', (SELECT id FROM ids WHERE k = 'local'), 'live') \g /dev/null
INSERT INTO r SELECT 'owner approval: live for everyone', (public.user_beer_search('hembrygd', 20) -> 0 ->> 'st') = 'live', '';

-- ---------- the catalogue (0552) first (lane bmadd2): a beer that is there is that beer, no new user beer ----------
-- Old code proof: on the 0553 of lane bmadd (no olnu_ub_cat) each of these adds made a new 'mine' user beer.
SELECT pg_temp.as_user('a03') \g /dev/null
INSERT INTO public.beer_catalog (id, n, b, s, c, e, ea, g, src) VALUES
  ('7310070006615', 'Blå', 'Pripps', 'ljus-lager', 'SE', '7310070006615', '{}', 0, 'off'),
  ('036000291452', 'Catupc Lager', 'Upcbrew', 'ljus-lager', 'US', '036000291452', '{}', 3, 'off'),
  ('cat-hazy-a', 'Kattfjord Hazy', 'Alfabryggeriet', 'neipa', 'SE', null, '{4006040011118}', 0, 'off'),
  ('cat-hazy-b', 'Kattfjord Hazy', 'Betabryggeriet', 'neipa', 'NO', null, '{}', 1, 'off'),
  ('cat-plain', 'Kattlager', 'Premiumbrand', 'ljus-lager', 'NL', null, '{}', 3, 'off'),
  ('cat-brand', 'Kattguld Export', 'Kattguld', 'ljus-lager', 'SE', null, '{}', 0, 'off')
  ON CONFLICT (id) DO NOTHING;
CREATE TEMP TABLE n0 AS SELECT (SELECT count(*) FROM public.user_beers) ub, (SELECT count(*) FROM public.user_beer_adds) ua;
GRANT ALL ON n0 TO PUBLIC;
INSERT INTO r SELECT 'catalogue: "brewery name" typed as the name = the catalogue beer', (SELECT x ->> 'status' = 'dup' AND x ->> 'id' = '7310070006615' AND x ->> 'dup_id' = '7310070006615'
  AND x ->> 'src' = 'off' AND x ->> 'live' = 'true' AND x ->> 's' = 'ljus-lager' FROM public.beer_add('Pripps Blå 33 cl', null, 'lager', null, null) x), public.beer_add('Pripps Blå 33 cl', null, 'lager', null, null)::text;
INSERT INTO r SELECT 'catalogue: name + brewery = the catalogue beer', (public.beer_add('Blå', 'Pripps Bryggeri AB', 'lager', 'SE', null) ->> 'id') = '7310070006615', '';
INSERT INTO r SELECT 'catalogue: the same EAN with another name = the catalogue beer', (public.beer_add('Helt Annat Namn', null, 'lager', null, '7310070006615') ->> 'id') = '7310070006615', '';
INSERT INTO r SELECT 'catalogue: a UPC-A (12 digits in the catalogue) = the same code', (public.beer_add('Upc Test Lager', null, 'lager', null, '036000291452') ->> 'id') = '036000291452', '';
INSERT INTO r SELECT 'catalogue: an other EAN of the beer (ea)', (public.beer_add('Hazy Something', null, 'ipa', null, '4006040011118') ->> 'id') = 'cat-hazy-a', '';
INSERT INTO r SELECT 'catalogue: a dup writes no user beer and no add row', (SELECT count(*) FROM public.user_beers) = (SELECT ub FROM n0)
  AND (SELECT count(*) FROM public.user_beer_adds) = (SELECT ua FROM n0), '';
INSERT INTO r SELECT 'catalogue: brewery given picks that brewery', (public.beer_add('Kattfjord Hazy', 'Betabryggeriet', 'ipa', null, null) ->> 'id') = 'cat-hazy-b', '';
INSERT INTO r SELECT 'catalogue: a name only (no brewery, not the full key) is not a catalogue beer', (SELECT x ->> 'status' = 'mine' AND x ->> 'src' = 'user' AND x ->> 'id' ~ '^u'
  FROM public.beer_add('Kattfjord Hazy', null, 'ipa', null, null) x), '';
INSERT INTO r SELECT 'catalogue: a bare name is not some brewery''s beer of that name', (public.beer_add('Kattlager', null, 'lager', null, null) ->> 'src') = 'user', '';
INSERT INTO r SELECT 'catalogue: the catalogue "brewery" is only a brand in the name = that beer', (public.beer_add('Kattguld Export', 'Spendrups', 'lager', null, null) ->> 'id') = 'cat-brand', '';
INSERT INTO r SELECT 'catalogue: another brewery = not that beer', (public.beer_add('Blå', 'Spendrups', 'lager', null, null) ->> 'src') = 'user', '';

-- ---------- rate limits ----------
SELECT pg_temp.as_user('a05') \g /dev/null
DO $$ BEGIN FOR i IN 1 .. 10 LOOP PERFORM public.beer_add('Ratetest Pale ' || chr(96 + i), null, 'apa', null, null); END LOOP; END $$;
INSERT INTO r SELECT 'per person: 10 adds in 24 h, the 11th is slow_down', (SELECT count(*) FROM public.user_beer_adds a WHERE a.user_id = '00000000-0000-4000-8000-000000000a05') = 10
  AND pg_temp.err($q$SELECT public.beer_add('Ratetest Pale k', null, 'apa', null, null)$q$) = 'slow_down', '';
UPDATE public.user_beer_adds SET created_at = now() - interval '25 hours' WHERE user_id = '00000000-0000-4000-8000-000000000a05';
INSERT INTO r SELECT 'per person: after 24 h it works again', pg_temp.err($q$SELECT public.beer_add('Ratetest Pale l', null, 'apa', null, null)$q$) = '', '';
-- per IP key: 30 calls per hour (the counter of this IP is set near the limit)
INSERT INTO public.gw_link_hits (k, slot, n, bad)
  SELECT 'b553:' || public.olnu_gw_client_key(), floor(extract(epoch from now()) / 600)::bigint, 30, 0
  ON CONFLICT (k, slot) DO UPDATE SET n = 30;
INSERT INTO r SELECT 'per IP: 30 calls per hour, then slow_down', pg_temp.err($q$SELECT public.beer_add('Ratetest Pale m', null, 'apa', null, null)$q$) = 'slow_down', '';
SELECT pg_temp.as_user('a04') \g /dev/null
INSERT INTO r SELECT 'another IP is not blocked', pg_temp.err($q$SELECT public.beer_add('Ratetest Pale n', null, 'apa', null, null)$q$) = '', '';
INSERT INTO public.gw_link_hits (k, slot, n, bad) VALUES ('b553:all', floor(extract(epoch from now()) / 600)::bigint, 3000, 0)
  ON CONFLICT (k, slot) DO UPDATE SET n = 3000;
INSERT INTO r SELECT 'all callers: 3000 per 24 h, then slow_down', pg_temp.err($q$SELECT public.beer_add('Ratetest Pale o', null, 'apa', null, null)$q$) = 'slow_down', '';

-- ---------- security ----------
INSERT INTO r SELECT 'RPCs: not anon, not public; authenticated yes', bool_and(NOT has_function_privilege('anon', f, 'execute') AND has_function_privilege('authenticated', f, 'execute')), string_agg(f, ',')
  FROM unnest(ARRAY['public.beer_add(text, text, text, text, text)', 'public.beer_report(text, text)', 'public.user_beers_for_me()', 'public.user_beer_search(text, integer)']) f;
INSERT INTO r SELECT 'helpers: nobody', bool_and(NOT has_function_privilege('authenticated', f, 'execute') AND NOT has_function_privilege('anon', f, 'execute')), ''
  FROM unnest(ARRAY['public.olnu_ub_fold(text)', 'public.olnu_ub_bad(text, text)', 'public.olnu_ub_ean(text)', 'public.olnu_ub_newid()']) f;
INSERT INTO r SELECT 'tables: RLS on, no grant to anon / authenticated', bool_and(c.relrowsecurity AND NOT has_table_privilege('authenticated', c.oid, 'select') AND NOT has_table_privilege('anon', c.oid, 'select')), ''
  FROM pg_class c WHERE c.oid IN ('public.user_beers'::regclass, 'public.user_beer_adds'::regclass, 'public.user_beer_reports'::regclass);
INSERT INTO r SELECT 'security definer RPCs: fixed search_path + auth.uid() in the body', bool_and(p.prosecdef AND p.proconfig::text LIKE '%search_path=public%' AND p.prosrc LIKE '%auth.uid()%'), ''
  FROM pg_proc p WHERE p.oid IN ('public.beer_add(text, text, text, text, text)'::regprocedure, 'public.beer_report(text, text)'::regprocedure,
    'public.user_beers_for_me()'::regprocedure, 'public.user_beer_search(text, integer)'::regprocedure);
INSERT INTO r SELECT 'no answer holds a user id', position('00000000-0000-4000-8000' in public.user_beers_for_me()::text || public.user_beer_search('ratetest', 50)::text) = 0, '';

SELECT k, ok, d FROM r ORDER BY ctid;
SELECT 'userbeers-0553 done', bool_and(ok), '' FROM r;
ROLLBACK;
