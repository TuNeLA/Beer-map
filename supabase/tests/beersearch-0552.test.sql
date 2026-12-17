-- 0552 (lane bmdata, owner I-160): the server beer catalogue and beer_search, on the REAL catalogue rows.
-- LOCAL / CI copy only (rh_lf). One transaction, ROLLBACK at the end. Runs the migration twice and the load twice (idempotent).
-- usage:
--   node scripts/beer-catalog-load.mjs --one --out /tmp/bl
--   psql -d rh_lf -X -v ON_ERROR_STOP=1 -v mig=supabase/migrations/0552_beer_catalog_search.sql -v data=/tmp/bl/beer-catalog-all.sql -f supabase/tests/beersearch-0552.test.sql
-- Old code proof: without 0552 (-v mig=/dev/null) the load stops at once: relation "public.beer_catalog" does not exist.
-- Prints "name|ok|detail" lines; any "|f|" = fail. Last line: "beersearch-0552 done|t|".
\pset format unaligned
\pset tuples_only on
BEGIN;
\i :mig
\i :mig
\i :data
CREATE TEMP TABLE ct AS SELECT id, ctid AS t FROM public.beer_catalog;   -- an UPDATE makes a new row version (new ctid)
\i :data
CREATE TEMP TABLE r (k text, ok boolean, d text);
GRANT ALL ON r TO PUBLIC;
-- the names of the first rows of a search, joined
CREATE OR REPLACE FUNCTION pg_temp.top(p_q text, p_cc text DEFAULT NULL, p_lim int DEFAULT 5) RETURNS text LANGUAGE sql AS $$
  SELECT string_agg(e.value ->> 'n' || ' (' || coalesce(e.value ->> 'b', '') || ')', ' ; ' ORDER BY e.ordinality)
    FROM jsonb_array_elements(public.beer_search(p_q, p_cc, p_lim)) WITH ORDINALITY e;
$$;
CREATE OR REPLACE FUNCTION pg_temp.first(p_q text, p_key text DEFAULT 'n') RETURNS text LANGUAGE sql AS $$
  SELECT public.beer_search(p_q, NULL, 5) -> 0 ->> p_key;
$$;

INSERT INTO r SELECT 'the catalogue is loaded (about 9 000 beers)', count(*) > 8000, count(*)::text FROM public.beer_catalog;
INSERT INTO r SELECT 'a second load changes no row (idempotent)', count(*) = 0, count(*)::text || ' rows rewritten' FROM public.beer_catalog c JOIN ct ON ct.id = c.id WHERE ct.t <> c.ctid;
INSERT INTO r SELECT 'typo: "hieneken" finds Heineken first', pg_temp.first('hieneken') ILIKE 'heineken%', pg_temp.top('hieneken');
INSERT INTO r SELECT 'typo: "heinken" finds Heineken first', pg_temp.first('heinken') ILIKE 'heineken%', pg_temp.top('heinken');
INSERT INTO r SELECT '"pripps" finds Pripps Blå', EXISTS (SELECT 1 FROM jsonb_array_elements(public.beer_search('pripps', NULL, 10)) e
  WHERE e.value ->> 'n' ILIKE 'pripps bl%' OR e.value ->> 'b' = 'Pripps Blå'), pg_temp.top('pripps', NULL, 10);
INSERT INTO r SELECT '"pripps blå" and "pripps bla" give the same first beer (å = a)', pg_temp.first('pripps blå', 'id') = pg_temp.first('pripps bla', 'id')
  AND pg_temp.first('pripps blå') ILIKE 'pripps%', pg_temp.top('pripps blå');
INSERT INTO r SELECT 'an EAN finds its beer first', pg_temp.first('7310401006697', 'id') = '7310401006697', pg_temp.top('7310401006697');
INSERT INTO r SELECT 'the EAN of a duplicate (alias) finds the kept beer', pg_temp.first('5701598035881', 'id') = '5701598035874', pg_temp.top('5701598035881');
INSERT INTO r SELECT 'a 12-digit UPC finds the 13-digit code with a leading 0', pg_temp.first('817099004594', 'id') = '0817099004594', pg_temp.top('817099004594');
INSERT INTO r SELECT 'a brewery finds its beers ("mikkeller")', (SELECT count(*) FROM jsonb_array_elements(public.beer_search('mikkeller', NULL, 10)) e
  WHERE e.value ->> 'b' ILIKE '%mikkeller%' OR e.value ->> 'n' ILIKE '%mikkeller%') >= 5, pg_temp.top('mikkeller', NULL, 10);
INSERT INTO r SELECT 'country filter: only beers of that country', NOT EXISTS (SELECT 1 FROM jsonb_array_elements(public.beer_search('lager', 'se', 20)) e
  WHERE e.value ->> 'c' IS DISTINCT FROM 'SE') AND jsonb_array_length(public.beer_search('lager', 'se', 20)) > 0, pg_temp.top('lager', 'se');
INSERT INTO r SELECT 'the row shape of the contract', (SELECT bool_and(e.value ?& array['id', 'n', 'b', 's', 'c', 'a', 'e', 'p', 'src'])
  FROM jsonb_array_elements(public.beer_search('heineken', NULL, 20)) e), '';
INSERT INTO r SELECT 'a photo row carries its credit', (SELECT bool_and(coalesce(e.value ->> 'cr', '') <> '')
  FROM jsonb_array_elements(public.beer_search('heineken', NULL, 20)) e WHERE (e.value ->> 'p')::int > 0), '';
INSERT INTO r SELECT 'lim: 5 gives 5 rows, 500 gives at most 50', jsonb_array_length(public.beer_search('lager', NULL, 5)) = 5
  AND jsonb_array_length(public.beer_search('lager', NULL, 500)) <= 50, '';
INSERT INTO r SELECT 'one letter, empty and only signs give []', public.beer_search('a') = '[]'::jsonb AND public.beer_search('') = '[]'::jsonb
  AND public.beer_search(NULL) = '[]'::jsonb AND public.beer_search('%%__') = '[]'::jsonb, '';
INSERT INTO r SELECT 'no hit gives []', public.beer_search('qqxxzzqq') = '[]'::jsonb, '';
-- security: anon may call the search, but not read the table
INSERT INTO r SELECT 'anon can not read the table', NOT has_table_privilege('anon', 'public.beer_catalog', 'select'), '';
INSERT INTO r SELECT 'anon can not write the table', NOT has_table_privilege('anon', 'public.beer_catalog', 'insert'), '';
SET LOCAL ROLE anon;
INSERT INTO r SELECT 'anon can search', pg_temp.first('hieneken') ILIKE 'heineken%', '';
RESET ROLE;
-- rate limit: one IP key over 1500 calls in the last hour gets []
SELECT set_config('request.headers', '{"x-forwarded-for": "203.0.113.52"}', true) \g /dev/null
INSERT INTO r SELECT 'an IP under the limit gets rows', jsonb_array_length(public.beer_search('heineken')) > 0, '';
INSERT INTO public.gw_link_hits (k, slot, n, bad) VALUES ('s552:' || md5('olnu-gw|203.0.113.52'), floor(extract(epoch from now()) / 600)::bigint - 1, 1500, 0)
  ON CONFLICT (k, slot) DO UPDATE SET n = 1500;
INSERT INTO r SELECT 'an IP over the limit gets []', public.beer_search('heineken') = '[]'::jsonb, '';
SELECT set_config('request.headers', '{"x-forwarded-for": "203.0.113.53"}', true) \g /dev/null
INSERT INTO r SELECT 'another IP still gets rows', jsonb_array_length(public.beer_search('heineken')) > 0, '';
INSERT INTO r SELECT 'the counter holds no query text (only key, slot, n)', NOT EXISTS (SELECT 1 FROM public.gw_link_hits WHERE k ILIKE '%heineken%'), '';

SELECT k, ok, d FROM r ORDER BY ctid;
SELECT 'beersearch-0552 done', bool_and(ok), '' FROM r;
ROLLBACK;
