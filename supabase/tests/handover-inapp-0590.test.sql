-- 0590 (lane r-join): the "Öppna i Safari" ticket: 10 minutes, one take. The other sources as in 0175.
-- LOCAL / CI copy only (rh_lf). One transaction, ROLLBACK at the end. Runs the migration twice (idempotent).
-- usage:
--   psql -d rh_lf -X -v ON_ERROR_STOP=1 -v mig=supabase/migrations/0590_handover_inapp.sql -f supabase/tests/handover-inapp-0590.test.sql
-- Old code proof: run it on rh_pre (sql-rehearsal.mjs --twice --pre 0590) with -v mig=/dev/null → the lines "inapp ..." print |f|.
-- Prints "name|ok|detail" lines; any "|f|" = fail. Last line: "handover-inapp-0590 done|t|".
\pset format unaligned
\pset tuples_only on
BEGIN;
CREATE TEMP TABLE r (n serial, k text, ok boolean, d text);
INSERT INTO auth.users (id, aud, role, is_anonymous) VALUES ('00000000-0000-4000-8000-0000005900a1', 'authenticated', 'authenticated', true);
CREATE OR REPLACE FUNCTION pg_temp.take_(p text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN RETURN public.handover_take(p) ->> 'box'; EXCEPTION WHEN raise_exception THEN RETURN SQLERRM; END $$;
CREATE OR REPLACE FUNCTION pg_temp.mins(p text) RETURNS int LANGUAGE sql AS $$
  SELECT round(extract(epoch FROM expires_at - now()) / 60)::int FROM public.handover_tickets WHERE id_hash = public.olnu_ho_hash(p) $$;
\i :mig
\i :mig
SELECT set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000005900a1","role":"authenticated"}', true);
SELECT set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000005900a1', true);
DO $$
DECLARE a text := repeat('a', 22); h text := repeat('h', 22); m text := repeat('m', 22); e text := repeat('e', 22); b text := repeat('B', 40);
BEGIN
  PERFORM public.handover_put(a, b, 'inapp'); PERFORM public.handover_put(h, b, 'home'); PERFORM public.handover_put(m, b, 'moved'); PERFORM public.handover_put(e, b, 'inapp');
  UPDATE public.handover_tickets SET expires_at = now() - interval '1 second' WHERE id_hash = public.olnu_ho_hash(e);
  INSERT INTO r (k, ok, d) VALUES
    ('inapp: it lives 10 minutes', pg_temp.mins(a) = 10, pg_temp.mins(a)::text),
    ('home: 30 minutes as before (guard)', pg_temp.mins(h) = 30, pg_temp.mins(h)::text),
    ('inapp: the first take gives the box', pg_temp.take_(a) = b, ''),
    ('inapp: the second take gives nothing', pg_temp.take_(a) = 'handover_gone', ''),
    ('inapp: too late = nothing', pg_temp.take_(e) = 'handover_gone', ''),
    ('home: a reload may take it again within 2 minutes (guard)', pg_temp.take_(h) = b AND pg_temp.take_(h) = b, ''),
    ('moved: the mark is seen, and is never a ticket', public.handover_status(m) = 'open' AND pg_temp.take_(m) = 'handover_gone', public.handover_status(m)),
    ('no mark = unknown (guard)', public.handover_status(repeat('x', 22)) = 'unknown', ''),
    ('grants: put signed in only, take for the new browser (guard)', NOT has_function_privilege('anon', 'public.handover_put(text,text,text)', 'execute')
        AND has_function_privilege('authenticated', 'public.handover_put(text,text,text)', 'execute') AND has_function_privilege('anon', 'public.handover_take(text)', 'execute'), '');
  INSERT INTO r (k, ok, d) SELECT 'inapp: the box is empty after the take', box = '', '' FROM public.handover_tickets WHERE id_hash = public.olnu_ho_hash(a);   -- its own statement: it sees the take
END $$;
SELECT k || '|' || CASE WHEN ok THEN 't' ELSE 'f' END || '|' || left(coalesce(d, ''), 200) FROM r ORDER BY n;
SELECT 'handover-inapp-0590 done|' || CASE WHEN bool_and(coalesce(ok, false)) THEN 't' ELSE 'f' END || '|' FROM r;
ROLLBACK;
