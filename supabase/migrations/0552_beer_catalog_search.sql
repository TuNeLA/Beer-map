-- 0552 · Beer catalogue on the server + typo-tolerant search (lane bmdata, owner I-160, 17 Dec 2026).
-- COORDINATOR-RUN, staging first. Additive and idempotent: 2 extensions (if not there), 1 new table, 3 indexes, 2 new
--   functions (create or replace). No change to an existing table or function. No user data.
-- Why: the phone keeps about 5 000 beers (docs/data/beer/core.json); the full catalogue (about 9 000 now, about 30 000 with
--   Wikidata later, then user beers) is searched here. Contract (ops plan/beermenu/PLAN.md): beer_search(q, country, lim)
--   -> jsonb rows {id, n, b, s, c, a, e, p, src} (+ af; i + cr = the photo key and its credit when there is a photo).
-- Data: the table starts EMPTY. The coordinator loads it with the files of scripts/beer-catalog-load.mjs (idempotent
--   upserts, made from the same core.json + c/*.json as the app). Licence of the rows: Open Food Facts, ODbL (src 'off').
-- Search rules (beer_search):
--   1. an EAN / UPC (6-14 digits) matches id, e or one of ea (the other EANs of the beer) first; 12 and 13 digits with a
--      leading 0 are the same code.
--   2. text: beer_norm (lower case, no accents: "Blå" = "bla", æ = ae, ø = o, ß = ss) on the query and on name + brewery
--      (column q); a row matches when q contains the query, or the trigram word similarity is 0.3 or more (typos:
--      "hieneken" finds Heineken). Order: EAN hit, q starts with the query, q contains it, similarity, has a photo, our
--      Swedish / Nordic groups first, shorter name.
--   3. country (ISO2, optional) filters on c. lim: 1-50 (default 20). A query of less than 2 letters or digits returns [].
-- Rate limit (gw_link_hits, key = md5 of the IP, 10-minute slots; the same pattern as 0550 funnel_src):
--   per IP key: 1500 calls per hour (search as you type, many phones behind one bar Wi-Fi). All callers: 200000 per 24 h.
--   Over a limit: [] (the app keeps its core file results). A failing counter never breaks the search.
-- Security: beer_search is SECURITY DEFINER because the table is closed (RLS on, no policy, no grants to anon /
--   authenticated). Public on purpose: anon may search (the beer menu works before an account exists); it reads only the
--   catalogue and writes only the rate-limit rows. Fixed search_path, extension objects schema-qualified. No auth.uid()
--   check on purpose (no user data).
-- Needs: 0311 (gw_link_hits, olnu_gw_client_key), olnu_strip_cr (0436). Supabase: pg_trgm and unaccent in schema extensions.
-- Old client / new client: an old client never calls it. A new client on an old server gets PGRST202 and uses core.json only.
-- Check after the run (expect t, t, t, t, t, t):
--   select to_regclass('public.beer_catalog') is not null,
--     has_function_privilege('anon', 'public.beer_search(text,text,integer)', 'execute'),
--     not has_function_privilege('public', 'public.beer_search(text,text,integer)', 'execute'),
--     public.beer_norm('Pripps Blå Ölet') = 'pripps bla olet',
--     jsonb_typeof(public.beer_search('heineken')) = 'array',
--     (select p.prosecdef and p.proconfig::text like '%search_path=public%' from pg_proc p where p.oid = 'public.beer_search(text,text,integer)'::regprocedure);
-- After the load (scripts/beer-catalog-load.mjs): expect about 9 000 rows and Heineken first for a typo:
--   select count(*) from public.beer_catalog;
--   select public.beer_search('hieneken', null, 3);

create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;

-- the search form of a text: lower case, no accents, only letters and digits, one space between words
create or replace function public.beer_norm(p text)
returns text
language sql
immutable
parallel safe
set search_path = public, pg_temp
as $$
  select btrim(regexp_replace(extensions.unaccent('extensions.unaccent'::regdictionary, lower(coalesce(p, ''))), '[^[:alnum:]]+', ' ', 'g'))
$$;

create table if not exists public.beer_catalog (
  id         text primary key check (id ~ '^[0-9A-Za-z_-]{1,40}$'),
  n          text not null check (length(n) between 1 and 120),           -- name
  b          text not null default '' check (length(b) <= 80),           -- brewery / brand
  s          text not null default '' check (length(s) <= 40),           -- style id (docs/data/beer/styles.json)
  c          text check (c is null or c ~ '^[A-Z]{2}$'),                 -- country of the brand (ISO2), null = not known
  a          numeric(4,1) check (a is null or (a >= 0 and a <= 16)),     -- ABV when plausible
  af         smallint not null default 0 check (af in (0, 1)),           -- alcohol-free (with evidence)
  e          text check (e is null or e ~ '^[0-9]{6,14}$'),              -- the EAN / UPC
  ea         text[] not null default '{}',                               -- other EANs of the same beer
  p          smallint not null default 0 check (p in (0, 1, 2)),         -- photo: 0 none, 1 our file img/<id>.jpg, 2 Open Food Facts (key i)
  i          text not null default '' check (length(i) <= 40),           -- Open Food Facts photo key ("front_fr.17") when p = 2
  cr         text not null default '' check (length(cr) <= 60),          -- photo credit (CC BY-SA uploader)
  g          smallint not null default 3 check (g between 0 and 9),      -- group: 0 se, 1 nordic, 2 world_se_likely, 3 world, 4 wd
  src        text not null default 'off' check (src in ('off', 'wd', 'user', 'brewery', 'bar')),
  q          text generated always as (public.beer_norm(n || ' ' || b)) stored,
  updated_at timestamptz not null default now()
);
alter table public.beer_catalog enable row level security;
revoke all on table public.beer_catalog from public, anon, authenticated;

create index if not exists beer_catalog_q_trgm on public.beer_catalog using gin (q extensions.gin_trgm_ops);
create index if not exists beer_catalog_ea on public.beer_catalog using gin (ea);
create index if not exists beer_catalog_e on public.beer_catalog (e);

create or replace function public.beer_search(q text, country text default null, lim int default 20)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_q    text := left(btrim(coalesce(q, '')), 60);
  v_n    text;
  v_cc   text := case when country ~ '^[A-Za-z]{2}$' then upper(country) end;
  v_lim  int := least(greatest(coalesce(lim, 20), 1), 50);
  v_codes text[] := '{}';
  v_k    text;
  v_slot bigint := floor(extract(epoch from now()) / 600)::bigint;
  v_ip   bigint := 0;
  v_all  bigint := 0;
  v_out  jsonb;
begin
  v_n := public.beer_norm(v_q);
  if length(replace(v_n, ' ', '')) < 2 then return '[]'::jsonb; end if;
  -- rate limit (a broken counter never blocks the search)
  begin
    select coalesce(sum(h.n), 0) into v_all from public.gw_link_hits h where h.k = 's552:all' and h.slot > v_slot - 144;
    if v_all >= 200000 then return '[]'::jsonb; end if;
    v_k := public.olnu_gw_client_key();
    if v_k is not null and v_k <> 'none' then
      select coalesce(sum(h.n), 0) into v_ip from public.gw_link_hits h where h.k = 's552:' || v_k and h.slot > v_slot - 6;
      if v_ip >= 1500 then return '[]'::jsonb; end if;
      insert into public.gw_link_hits as h (k, slot, n, bad) values ('s552:' || v_k, v_slot, 1, 0)
      on conflict (k, slot) do update set n = h.n + 1;
    end if;
    insert into public.gw_link_hits as h (k, slot, n, bad) values ('s552:all', v_slot, 1, 0)
    on conflict (k, slot) do update set n = h.n + 1;
  exception when others then
    null;
  end;
  if v_q ~ '^[0-9]{6,14}$' then
    v_codes := array[v_q, '0' || v_q, case when v_q like '0%' then substr(v_q, 2) else v_q end];
  end if;
  perform set_config('pg_trgm.word_similarity_threshold', '0.3', true);
  select coalesce(jsonb_agg(x.j order by x.ord), '[]'::jsonb) into v_out
  from (
    select jsonb_build_object('id', c.id, 'n', c.n, 'b', c.b, 's', c.s, 'c', c.c, 'a', c.a, 'e', c.e, 'p', c.p, 'src', c.src, 'af', c.af)
             || case when c.p > 0 then jsonb_build_object('i', c.i, 'cr', c.cr) else '{}'::jsonb end as j,
           row_number() over (order by
             (c.id = any(v_codes) or c.e = any(v_codes) or c.ea && v_codes) desc,
             (c.q like v_n || '%') desc,
             (c.q like '%' || v_n || '%') desc,
             extensions.word_similarity(v_n, c.q) desc,
             (c.p > 0) desc, c.g, length(c.n), c.id) as ord
    from public.beer_catalog c
    where (v_cc is null or c.c = v_cc)
      and ((cardinality(v_codes) > 0 and (c.id = any(v_codes) or c.e = any(v_codes) or c.ea && v_codes))
           or c.q like '%' || v_n || '%'
           or v_n operator(extensions.<%) c.q)
    order by ord
    limit v_lim
  ) x;
  return v_out;
end $$;

revoke all on function public.beer_search(text, text, integer) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'grant execute on function public.beer_search(text, text, integer) to anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'grant execute on function public.beer_search(text, text, integer) to authenticated'; end if;
end $$;

select public.olnu_strip_cr();
