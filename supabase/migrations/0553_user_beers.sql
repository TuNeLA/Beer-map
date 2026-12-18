-- 0553 · User-added beers (owner I-160 "beer menu 10x", lane bmadd, 17 Dec 2026). COORDINATOR-RUN (RULES §5), staging first.
-- NOT run by the lane. Additive and idempotent: new tables, new functions, no change to an existing function or table.
-- Why: a missing beer was a dead end (ux-review BM-02). The user adds it in 10-15 s and can pick it at once.
--   Others see it after 3 different people added the same beer, or after the owner approves it (plan/beermenu catalogue 2.5).
-- What it adds:
--   Tables (RLS on, no policy, no grant: only the functions below read or write them):
--     user_beers (id 'u<base36>', user_id = the first adder, name, brewery, style, country ISO2, ean + ean_alt, status
--       mine|live|hidden, adds, reports, owner_at, created_at, updated_at; folded name / brewery and keys for search and dedupe)
--     user_beer_adds (beer_id, user_id, created_at)            one row per person who added the beer (= who may see a 'mine' beer)
--     user_beer_reports (beer_id, reporter_id, reason, created_at)   one report per person and beer
--   RPCs (security definer, fixed search_path, auth.uid() check in the body, execute for authenticated only):
--     beer_add(name, brewery, style, country, ean) -> {id, status mine|dup, dup_id, live, n, b, s, c, e, src}
--       src 'user' = a user beer; src 'off' / 'wd' / ... = the beer is in the catalogue (0552 beer_catalog): dup, live, no
--       new row (lane bmadd2, 18 Dec). Then s is the catalogue style id (styles.json), and a / af come too.
--     beer_report(id, reason) -> {count, hidden}
--     user_beers_for_me() -> [{id, n, b, s, c, e, st, at, own}]   the beers I added (also a dup I added), not hidden
--     user_beer_search(q, lim) -> [{id, n, b, s, c, a, e, p, src 'user', mine, st}]   same row shape as beer_search (0552)
--   Owner RPCs (owner key + lockout of olnu_wd_owner_ok; anon + authenticated like owner_funnel):
--     owner_user_beers(key, status, lim)   the queue: hidden first, then mine by adds
--     owner_user_beer_set(key, id, status) live = approve, hidden = take off, mine = back to the adders only
--   Helpers (internal, no grant): olnu_ub_fold, olnu_ub_key, olnu_ub_brew_key, olnu_ub_ean, olnu_ub_newid, olnu_ub_bad,
--     olnu_ub_row, olnu_ub_cat (the catalogue dedupe)
-- Rules in beer_add (the app checks the same first: docs/js/beeradd.js, tests/unit/beeradd.test.mjs):
--   name 2-60 characters, brewery empty or 2-60, Latin / Greek / Cyrillic letters, digits, space and . , ' ’ & + / ! ? ( ) : # % ° -
--   at least one letter; no link, e-mail or phone number; no character 5 times in a row; not a junk word ("test", "asdf" ...);
--   no word of the small list below and no hit of the app's word filter (ugc_badwords, 0207) -> 'bad_word'.
--   style = one of the 10 kinds of the ÖL! strip (lager pilsner ipa apa stout vete ale sour alkfri annan).
--   country = null or 2 letters. ean = null or EAN-8 / UPC-A / EAN-13 with a right check digit (UPC-A is stored as EAN-13).
--   Rate limit: 10 adds per person per 24 h (rows in user_beer_adds); per IP key 30 calls per hour and 3000 calls per 24 h
--     for all callers (gw_link_hits, the pattern of link_preview / join_group / funnel_src: 0311 / 0510 / 0520 / 0550).
--   Dedupe, 1. the catalogue (0552, when it is there): the same EAN (id, e, ea), or the same "brewery name" key, or (with a
--     brewery) the same name key + brewery key = that catalogue beer ('dup', its id, src 'off'). Rules: olnu_ub_cat.
--     2. user beers: the same EAN (ean or ean_alt), or the same name key and brewery key (an empty brewery matches any) = the
--     existing beer: 'dup' with its id. A new EAN on a dup is kept as an alias (ean_alt, max 5). 3 different adders = 'live'.
--   Reports: 3 reports from different people = 'hidden' (as beer reviews, 0526 A26). Reports from before an owner
--     decision do not count. Not one's own beer (the first adder). 10 reports per person per day.
-- Search: user_beer_search finds live beers + the caller's own (also 'mine') beers by name, brewery or EAN.
--   0552 (lane bmdata) owns beer_search. This file does not touch it: the app calls both and merges (lane BM-ui).
-- Privacy: no position, no bar, no photo. The adder's id is never in an answer (only "own": true / false for the caller).
--   Personal data: user_id / reporter_id are uuid columns, so the erase function (0209) re-keys them like the others.
-- Old client / new client: an old client never calls these. A new client on an old server gets PGRST202 and keeps the beer
--   on the phone only (beeradd.js queue).
-- Owner queue (SQL editor):  select public.owner_user_beers('<key>', null, 100);
--   approve: select public.owner_user_beer_set('<key>', 'u...', 'live');   take off: ... 'hidden'
-- Needs: gw_link_hits + olnu_gw_client_key (0311), ugc_badwords + olnu_mask_text (0207), olnu_wd_owner_ok (0031),
--   olnu_strip_cr (0436). Runs AFTER 0552 (release order); without beer_catalog the catalogue step is skipped (to_regclass).
-- Check after the run (expect t, t, t, t, t, t, t):
--   select to_regclass('public.user_beers') is not null, to_regclass('public.user_beer_adds') is not null,
--     not has_function_privilege('anon', 'public.beer_add(text, text, text, text, text)', 'execute'),
--     has_function_privilege('authenticated', 'public.beer_add(text, text, text, text, text)', 'execute'),
--     not has_function_privilege('anon', 'public.user_beer_search(text, integer)', 'execute'),
--     public.olnu_ub_key('Heineken Beer 33cl') = 'heineken',
--     (select bool_and(p.prosecdef and p.proconfig::text like '%search_path=public%') from pg_proc p
--       where p.oid in ('public.beer_add(text, text, text, text, text)'::regprocedure, 'public.beer_report(text, text)'::regprocedure,
--         'public.user_beers_for_me()'::regprocedure, 'public.user_beer_search(text, integer)'::regprocedure));

create table if not exists public.user_beers (
  id        text primary key check (id ~ '^u[0-9a-z]{6,16}$'),
  user_id   uuid not null,
  name      text not null check (char_length(name) between 2 and 60),
  brewery   text null check (brewery is null or char_length(brewery) between 2 and 60),
  style     text not null check (style in ('lager', 'pilsner', 'ipa', 'apa', 'stout', 'vete', 'ale', 'sour', 'alkfri', 'annan')),
  country   text null check (country is null or country ~ '^[A-Z]{2}$'),
  ean       text null check (ean is null or ean ~ '^([0-9]{8}|[0-9]{13})$'),
  ean_alt   text[] not null default '{}',
  name_fold text not null default '',
  brew_fold text not null default '',
  name_key  text not null default '',
  brew_key  text not null default '',
  status    text not null default 'mine' check (status in ('mine', 'live', 'hidden')),
  adds      integer not null default 1,
  reports   integer not null default 0,
  owner_at  timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists user_beers_ean on public.user_beers (ean) where ean is not null;
create index if not exists user_beers_ean_alt on public.user_beers using gin (ean_alt);
create index if not exists user_beers_key on public.user_beers (name_key);
create index if not exists user_beers_status on public.user_beers (status, created_at desc);
alter table public.user_beers enable row level security;
revoke all on table public.user_beers from public, anon, authenticated;

create table if not exists public.user_beer_adds (
  beer_id    text not null,
  user_id    uuid not null,
  created_at timestamptz not null default now(),
  primary key (beer_id, user_id)
);
create index if not exists user_beer_adds_user on public.user_beer_adds (user_id, created_at desc);
alter table public.user_beer_adds enable row level security;
revoke all on table public.user_beer_adds from public, anon, authenticated;

create table if not exists public.user_beer_reports (
  beer_id     text not null,
  reporter_id uuid not null,
  reason      text not null check (reason in ('spam', 'rude', 'wrong', 'dup', 'other')),
  created_at  timestamptz not null default now(),
  primary key (beer_id, reporter_id)
);
create index if not exists user_beer_reports_rep on public.user_beer_reports (reporter_id, created_at desc);
alter table public.user_beer_reports enable row level security;
revoke all on table public.user_beer_reports from public, anon, authenticated;

-- ---------- helpers ----------
-- the words of a text, folded: lower case, no accents (å ä ö -> a a o, æ -> ae, ß -> ss), only a-z 0-9, Greek and Cyrillic
-- letters (ё -> е, й -> и, ά -> α: the same as NFD in the app) and single spaces
-- (lane bmadd2: Greek / Cyrillic letters were allowed by olnu_ub_bad but folded away, so "Пиво Жигулёвское" was 'bad_name')
create or replace function public.olnu_ub_fold(p text)
returns text language sql immutable set search_path = public as $$
  select btrim(regexp_replace(
    translate(translate(replace(replace(replace(replace(lower(coalesce(p, '')), 'æ', 'ae'), 'ø', 'o'), 'œ', 'oe'), 'ß', 'ss'),
      'åäáàâãāéèêëēíìîïóòôõöōúùûüūýÿñçšžčřěůł',
      'aaaaaaaeeeeeiiiioooooouuuuuyyncszcreul'),
      'ёйάέήίόύώϊϋΐΰ',
      'еиαεηιουωιυιυ'),
    '[^a-z0-9α-ωа-я]+', ' ', 'g'));
$$;

-- the name key: folded words without beer and pack words and pack sizes, each word once, sorted
-- ("Heineken Beer 33cl" = "heineken"; "Norrlands Guld Export" = "export guld norrlands"). Same as scripts/beer/checks.mjs coreKey.
create or replace function public.olnu_ub_key(p text)
returns text language sql immutable set search_path = public as $$
  select coalesce(string_agg(distinct w, ' ' order by w), '')
    from regexp_split_to_table(public.olnu_ub_fold(regexp_replace(coalesce(p, ''), '([0-9]+([.,][0-9]+)?) ?(cl|ml|l)\M', ' ', 'gi')), ' ') w
   where w <> ''
     and w <> all (array['beer', 'bier', 'biere', 'birra', 'cerveza', 'cervesa', 'cerveja', 'ol', 'olut', 'alus', 'piwo', 'pivo',
       'bryggeri', 'brewery', 'brewing', 'brauerei', 'flaska', 'flasche', 'bottle', 'can', 'burk', 'boks', 'dose', 'lata',
       'st', 'stk', 'pk', 'pack', 'x', 'cl', 'ml', 'l'])
     and w !~ '^(33|50|150|250|275|330|355|440|500|568|660|750)$'
     and w !~ '^x[0-9]+$';
$$;

-- the brewery key: folded words without company words (AB, AS, Ltd, Bryggeri ...), each word once, sorted
create or replace function public.olnu_ub_brew_key(p text)
returns text language sql immutable set search_path = public as $$
  select coalesce(string_agg(distinct w, ' ' order by w), '')
    from regexp_split_to_table(public.olnu_ub_fold(p), ' ') w
   where w <> ''
     and w <> all (array['as', 'ab', 'a', 's', 'sa', 'bv', 'b', 'v', 'ag', 'gmbh', 'ltd', 'inc', 'co', 'oy', 'aps', 'nv', 'srl', 'spa',
       'plc', 'the', 'de', 'la', 'le', 'and', 'och', 'og', 'bryggeri', 'brewery', 'brewing', 'brewers', 'brouwerij', 'brauerei',
       'bryghus', 'bryggerier', 'group', 'beer', 'bier', 'ol', 'olut']);
$$;

-- an EAN-8 / UPC-A / EAN-13 with a right check digit -> the stored form (UPC-A gets a leading 0 = EAN-13); else null
create or replace function public.olnu_ub_ean(p text)
returns text language plpgsql immutable set search_path = public as $$
declare v text := regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g'); n int; s int := 0; i int;
begin
  if char_length(v) = 12 then v := '0' || v; end if;
  n := char_length(v);
  if n not in (8, 13) then return null; end if;
  for i in 1 .. n - 1 loop
    s := s + substr(v, n - i, 1)::int * case when i % 2 = 1 then 3 else 1 end;
  end loop;
  if (10 - s % 10) % 10 <> substr(v, n, 1)::int then return null; end if;
  return v;
end $$;

-- a new id: 'u' + 10 base36 characters (about 2^52 values)
create or replace function public.olnu_ub_newid()
returns text language plpgsql volatile set search_path = public as $$
declare n bigint := floor(random() * 4503599627370496)::bigint; s text := ''; a text := '0123456789abcdefghijklmnopqrstuvwxyz';
begin
  loop
    s := substr(a, (n % 36)::int + 1, 1) || s;
    n := n / 36;
    exit when n = 0;
  end loop;
  return 'u' || lpad(s, 10, '0');
end $$;

-- why a name or brewery text is refused (null = ok). p_kind: 'name' or 'brewery'.
create or replace function public.olnu_ub_bad(p text, p_kind text)
returns text language plpgsql stable set search_path = public as $$
declare v text := p; f text;
begin
  if v is null or char_length(v) < 2 or char_length(v) > 60 then return 'bad_' || p_kind; end if;
  if v !~ '^[A-Za-z0-9À-ÖØ-öø-ɏͰ-ϿЀ-ӿ .,''’&+/!?():#%°-]+$' then return 'bad_' || p_kind; end if;
  if v !~ '[A-Za-zÀ-ÖØ-öø-ɏͰ-ϿЀ-ӿ]' then return 'bad_' || p_kind; end if;
  if v ~* '(https?:|www\.|@|\.(com|se|net|org|io|nu|eu|info)\M)' then return 'bad_' || p_kind; end if;
  if regexp_replace(v, '[ ./-]', '', 'g') ~ '[0-9]{7,}' then return 'bad_' || p_kind; end if;
  if v ~ '(.)\1{4,}' then return 'bad_' || p_kind; end if;
  f := public.olnu_ub_fold(v);
  if f in ('test', 'testing', 'testar', 'asdf', 'asdfg', 'qwerty', 'hej', 'hello', 'lol', 'abc', 'xxx', 'ol', 'beer', 'oel',
           'okand', 'unknown', 'vet ej', 'vet inte', 'nej', 'ja', 'ingen', 'none', 'null', 'undefined', 'namn', 'name') then
    return 'bad_word';
  end if;
  if f ~ '(^| )(fuck|shit|kuk|bajs|porr|porn|hitler|nazi|heil|cunt|fitt|neger|nigg)' then return 'bad_word'; end if;
  if public.olnu_mask_text(v) is distinct from v then return 'bad_word'; end if;
  return null;
end $$;

-- a user beer row as the app reads it (same short keys as beer_search: n b s c a e p src)
create or replace function public.olnu_ub_row(b public.user_beers, p_uid uuid)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object('id', b.id, 'n', b.name, 'b', b.brewery, 's', b.style, 'c', b.country, 'a', null, 'e', b.ean, 'p', 0,
    'src', 'user', 'st', b.status, 'mine', exists (select 1 from public.user_beer_adds a where a.beer_id = b.id and a.user_id = p_uid));
$$;

-- the catalogue beer (0552 beer_catalog) that is the same as an add, as a beer_add answer (status 'dup', src of the row);
-- null = none, or no catalogue table yet (0552 not run). The same beer (keys: olnu_ub_key / olnu_ub_brew_key):
--   1. the same EAN: id, e or one of ea (a UPC-A with or without its leading 0);
--   2. the same full key = key of "brewery name" ("Pripps" + "Blå" = "Pripps Blå" = "Blå" by Pripps);
--   3. only when a brewery is given: the same name key, and the catalogue brewery is empty, the same, or only a brand that
--      is in the name ("Norrlands Guld" by "Norrlands Guld" = "Norrlands Guld" by Spendrups).
-- No brewery given: only 1 and 2 (a bare "Lager" is not some brewery's "Lager"), and 2+ breweries = not clear = null.
-- Null = a user beer is made.
create or replace function public.olnu_ub_cat(p_name text, p_brew text, p_ean text)
returns jsonb language plpgsql stable set search_path = public as $$
declare
  v_codes text[];
  v_nk text := public.olnu_ub_key(p_name);
  v_bk text := public.olnu_ub_brew_key(p_brew);
  v_ck text := public.olnu_ub_key(public.olnu_ub_brew_key(p_brew) || ' ' || coalesce(p_name, ''));
  v_w  text;
  v_id text;
  v_n  int := 0;
  v_o  jsonb;
begin
  if to_regclass('public.beer_catalog') is null then return null; end if;
  if p_ean is not null then
    v_codes := array[p_ean, case when p_ean like '0%' then substr(p_ean, 2) else '0' || p_ean end];
    select c.id into v_id from public.beer_catalog c
     where c.id = any (v_codes) or c.e = any (v_codes) or c.ea && v_codes
     order by (c.id = any (v_codes) or c.e = any (v_codes)) desc, c.g, c.id limit 1;
  end if;
  if v_id is null then
    -- the longest word of the name key is a cheap filter (trigram index on q); then the keys
    select w into v_w from unnest(string_to_array(v_nk, ' ')) w order by char_length(w) desc, w limit 1;
    if coalesce(v_w, '') = '' then return null; end if;
    select (array_agg(x.id order by x.f desc, x.g, x.id))[1], count(distinct x.bk) into v_id, v_n from (
      select c.id, c.g, y.ck = v_ck f, y.bk
        from public.beer_catalog c,
             lateral (select public.olnu_ub_brew_key(c.b) bk, public.olnu_ub_key(c.n) nk,
                             public.olnu_ub_key(public.olnu_ub_brew_key(c.b) || ' ' || c.n) ck) y
       where c.q like '%' || v_w || '%'
         and (y.ck = v_ck
              or (v_bk <> '' and y.nk = v_nk
                  and (y.bk in ('', v_bk) or string_to_array(y.bk, ' ') <@ string_to_array(v_nk, ' '))))
       limit 50) x;
    -- order: the full key hit, then the Swedish / Nordic group. Not clear: no brewery given and 2+ breweries.
    if v_id is null or (v_bk = '' and v_n > 1) then return null; end if;
  end if;
  if v_id is null then return null; end if;
  select jsonb_build_object('id', c.id, 'status', 'dup', 'dup_id', c.id, 'live', true, 'n', c.n, 'b', nullif(c.b, ''), 's', c.s,
           'c', c.c, 'a', c.a, 'af', c.af, 'e', c.e, 'src', c.src)
    into v_o from public.beer_catalog c where c.id = v_id;
  return v_o;
end $$;

-- ---------- beer_add ----------
create or replace function public.beer_add(p_name text, p_brewery text, p_style text, p_country text, p_ean text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_uid  uuid := auth.uid();
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_brew text := nullif(btrim(regexp_replace(coalesce(p_brewery, ''), '\s+', ' ', 'g')), '');
  v_style text := lower(btrim(coalesce(p_style, '')));
  v_cc   text := nullif(upper(btrim(coalesce(p_country, ''))), '');
  v_raw  text := nullif(regexp_replace(coalesce(p_ean, ''), '\s', '', 'g'), '');
  v_ean  text;
  v_nk   text;
  v_bk   text;
  v_why  text;
  v_k    text;
  v_slot bigint := floor(extract(epoch from now()) / 600)::bigint;
  v_n    bigint;
  v_b    public.user_beers;
  v_id   text;
  v_cat  jsonb;
  i      int;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  -- 1. the input (cheap checks first; nothing is written before they pass)
  v_why := public.olnu_ub_bad(v_name, 'name');
  if v_why is not null then raise exception '%', v_why; end if;
  if v_brew is not null then
    v_why := public.olnu_ub_bad(v_brew, 'brewery');
    if v_why is not null then raise exception '%', v_why; end if;
  end if;
  if v_style not in ('lager', 'pilsner', 'ipa', 'apa', 'stout', 'vete', 'ale', 'sour', 'alkfri', 'annan') then raise exception 'bad_style'; end if;
  if v_cc is not null and v_cc !~ '^[A-Z]{2}$' then raise exception 'bad_country'; end if;
  if v_raw is not null then
    v_ean := public.olnu_ub_ean(v_raw);
    if v_ean is null then raise exception 'bad_ean'; end if;
  end if;
  v_nk := public.olnu_ub_key(v_name);
  v_bk := public.olnu_ub_brew_key(v_brew);
  if v_nk = '' then raise exception 'bad_name'; end if;

  -- 2. rate limits: per person (24 h), per IP key (1 h), all callers (24 h)
  if (select count(*) from public.user_beer_adds a where a.user_id = v_uid and a.created_at > now() - interval '1 day') >= 10 then
    raise exception 'slow_down';
  end if;
  select coalesce(sum(h.n), 0) into v_n from public.gw_link_hits h where h.k = 'b553:all' and h.slot > v_slot - 144;
  if v_n >= 3000 then raise exception 'slow_down'; end if;
  v_k := public.olnu_gw_client_key();
  if v_k is not null and v_k <> 'none' then
    select coalesce(sum(h.n), 0) into v_n from public.gw_link_hits h where h.k = 'b553:' || v_k and h.slot > v_slot - 6;
    if v_n >= 30 then raise exception 'slow_down'; end if;
    insert into public.gw_link_hits as h (k, slot, n, bad) values ('b553:' || v_k, v_slot, 1, 0)
    on conflict (k, slot) do update set n = h.n + 1;
  end if;
  insert into public.gw_link_hits as h (k, slot, n, bad) values ('b553:all', v_slot, 1, 0)
  on conflict (k, slot) do update set n = h.n + 1;

  -- 3. dedupe (one add of the same beer at a time: a lock on the name key and on the EAN)
  perform pg_advisory_xact_lock(hashtext('ub553:' || v_nk));
  if v_ean is not null then perform pg_advisory_xact_lock(hashtext('ub553:' || v_ean)); end if;
  -- 3a. the catalogue (0552) first: the beer is there already = that beer, no new row (lane bmadd2)
  v_cat := public.olnu_ub_cat(v_name, v_brew, v_ean);
  if v_cat is not null then return v_cat; end if;
  if v_ean is not null then
    select * into v_b from public.user_beers b where b.ean = v_ean or v_ean = any (b.ean_alt) order by b.created_at limit 1;
  end if;
  if v_b.id is null then
    select * into v_b from public.user_beers b
     where b.name_key = v_nk and (b.brew_key = v_bk or b.brew_key = '' or v_bk = '')
     order by (b.status = 'live') desc, b.adds desc, b.created_at limit 1;
  end if;

  if v_b.id is not null then
    if v_b.status = 'hidden' then raise exception 'hidden_beer'; end if;
    insert into public.user_beer_adds (beer_id, user_id) values (v_b.id, v_uid) on conflict (beer_id, user_id) do nothing;
    select count(*) into v_n from public.user_beer_adds a where a.beer_id = v_b.id;
    update public.user_beers b
       set adds = v_n,
           status = case when b.status = 'mine' and v_n >= 3 then 'live' else b.status end,
           ean = coalesce(b.ean, v_ean),
           ean_alt = case when v_ean is null or b.ean is null or b.ean = v_ean or v_ean = any (b.ean_alt) or cardinality(b.ean_alt) >= 5
                          then b.ean_alt else b.ean_alt || v_ean end,
           brewery = coalesce(b.brewery, v_brew),
           brew_fold = case when b.brewery is null and v_brew is not null then public.olnu_ub_fold(v_brew) else b.brew_fold end,
           brew_key = case when b.brew_key = '' then v_bk else b.brew_key end,
           country = coalesce(b.country, v_cc),
           updated_at = now()
     where b.id = v_b.id
    returning * into v_b;
    return jsonb_build_object('id', v_b.id, 'status', 'dup', 'dup_id', v_b.id, 'live', v_b.status = 'live',
      'n', v_b.name, 'b', v_b.brewery, 's', v_b.style, 'c', v_b.country, 'e', v_b.ean, 'src', 'user');
  end if;

  -- 4. a new beer: visible at once to the adder ('mine')
  for i in 1 .. 5 loop
    v_id := public.olnu_ub_newid();
    exit when not exists (select 1 from public.user_beers b where b.id = v_id);
  end loop;
  insert into public.user_beers (id, user_id, name, brewery, style, country, ean, name_fold, brew_fold, name_key, brew_key)
  values (v_id, v_uid, v_name, v_brew, v_style, v_cc, v_ean, public.olnu_ub_fold(v_name), public.olnu_ub_fold(v_brew), v_nk, v_bk)
  returning * into v_b;
  insert into public.user_beer_adds (beer_id, user_id) values (v_id, v_uid);
  return jsonb_build_object('id', v_b.id, 'status', 'mine', 'dup_id', null, 'live', false,
    'n', v_b.name, 'b', v_b.brewery, 's', v_b.style, 'c', v_b.country, 'e', v_b.ean, 'src', 'user');
end $$;

-- ---------- beer_report: 3 people = hidden ----------
create or replace function public.beer_report(p_id text, p_reason text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_b   public.user_beers;
  v_n   integer;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if p_reason is null or p_reason not in ('spam', 'rude', 'wrong', 'dup', 'other') then raise exception 'invalid_reason'; end if;
  select * into v_b from public.user_beers b where b.id = p_id;
  -- only a beer the caller can see: live, or one the caller added
  if v_b.id is null or v_b.status = 'hidden'
     or (v_b.status <> 'live' and not exists (select 1 from public.user_beer_adds a where a.beer_id = v_b.id and a.user_id = v_uid)) then
    raise exception 'not_found';
  end if;
  if v_b.user_id = v_uid then raise exception 'own_beer'; end if;
  if (select count(*) from public.user_beer_reports r where r.reporter_id = v_uid and r.created_at > now() - interval '1 day') >= 10 then
    raise exception 'slow_down';
  end if;
  insert into public.user_beer_reports (beer_id, reporter_id, reason) values (v_b.id, v_uid, p_reason)
  on conflict (beer_id, reporter_id) do nothing;
  select count(*) into v_n from public.user_beer_reports r
   where r.beer_id = v_b.id and (v_b.owner_at is null or r.created_at > v_b.owner_at);
  update public.user_beers b set reports = v_n, updated_at = now(),
         status = case when v_n >= 3 then 'hidden' else b.status end
   where b.id = v_b.id
  returning b.status into v_b.status;
  return jsonb_build_object('count', v_n, 'hidden', v_b.status = 'hidden');
end $$;

-- ---------- user_beers_for_me: the beers I added (new or dup), newest first, max 200 ----------
create or replace function public.user_beers_for_me()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  return coalesce((
    select jsonb_agg(x.o order by x.at desc) from (
      select jsonb_build_object('id', b.id, 'n', b.name, 'b', b.brewery, 's', b.style, 'c', b.country, 'e', b.ean,
               'st', b.status, 'at', a.created_at, 'own', b.user_id = v_uid) o, a.created_at at
        from public.user_beer_adds a join public.user_beers b on b.id = a.beer_id
       where a.user_id = v_uid and b.status <> 'hidden'
       order by a.created_at desc limit 200) x), '[]'::jsonb);
end $$;

-- ---------- user_beer_search: live beers + my own, by name, brewery or EAN (no empty query) ----------
create or replace function public.user_beer_search(p_q text, p_lim integer default 20)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_uid  uuid := auth.uid();
  v_q    text := public.olnu_ub_fold(left(coalesce(p_q, ''), 60));
  v_e    text;
  v_lim  int := least(greatest(coalesce(p_lim, 20), 1), 50);
  v_slot bigint := floor(extract(epoch from now()) / 600)::bigint;
  v_n    bigint;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if v_q = '' then return '[]'::jsonb; end if;
  -- rate limit: 300 searches per person per 10 minutes (typing calls it often; the table is small)
  select coalesce(sum(h.n), 0) into v_n from public.gw_link_hits h where h.k = 'q553:' || v_uid::text and h.slot = v_slot;
  if v_n >= 300 then return '[]'::jsonb; end if;
  insert into public.gw_link_hits as h (k, slot, n, bad) values ('q553:' || v_uid::text, v_slot, 1, 0)
  on conflict (k, slot) do update set n = h.n + 1;
  if v_q ~ '^[0-9]{8,14}$' then v_e := public.olnu_ub_ean(v_q); end if;
  return coalesce((
    select jsonb_agg(public.olnu_ub_row(x.ub, v_uid) order by x.rk, x.adds desc, x.name) from (
      select b ub, b.adds, b.name, case when v_e is not null and (b.ean = v_e or v_e = any (b.ean_alt)) then 0
                       when b.name_fold = v_q then 1
                       when b.name_fold like v_q || '%' then 2
                       when ' ' || b.name_fold like '% ' || v_q || '%' then 3
                       when b.brew_fold like v_q || '%' then 4 else 5 end rk
        from public.user_beers b
       where b.status <> 'hidden'
         and (b.status = 'live' or exists (select 1 from public.user_beer_adds a where a.beer_id = b.id and a.user_id = v_uid))
         and ((v_e is not null and (b.ean = v_e or v_e = any (b.ean_alt)))
              or b.name_fold like '%' || v_q || '%' or b.brew_fold like '%' || v_q || '%'
              or (b.name_fold || ' ' || b.brew_fold) like '%' || v_q || '%')
       order by rk, b.adds desc, b.name limit v_lim) x), '[]'::jsonb);
end $$;

-- ---------- owner: the queue and the decision ----------
create or replace function public.owner_user_beers(p_key text, p_status text default null, p_lim integer default 100)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare v_lim int := least(greatest(coalesce(p_lim, 100), 1), 500);
begin
  if not public.olnu_wd_owner_ok(p_key) then
    return jsonb_build_object('code', 'PT403', 'message', 'forbidden', 'details', null, 'hint', null);
  end if;
  return coalesce((
    select jsonb_agg(x.o order by x.o1, x.o2 desc, x.o3 desc) from (
      select jsonb_build_object('id', b.id, 'name', b.name, 'brewery', b.brewery, 'style', b.style, 'country', b.country,
               'ean', b.ean, 'ean_alt', b.ean_alt, 'status', b.status, 'adds', b.adds, 'reports', b.reports, 'owner_at', b.owner_at,
               'created_at', b.created_at,
               'reasons', (select jsonb_object_agg(r.reason, r.n) from (select rr.reason, count(*) n from public.user_beer_reports rr
                             where rr.beer_id = b.id group by rr.reason) r)) o,
             case b.status when 'hidden' then 0 when 'mine' then 1 else 2 end o1, b.adds o2, b.created_at o3
        from public.user_beers b
       where p_status is null or b.status = p_status
       order by o1, o2 desc, o3 desc limit v_lim) x), '[]'::jsonb);
end $$;

create or replace function public.owner_user_beer_set(p_key text, p_id text, p_status text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare v_st text;
begin
  if not public.olnu_wd_owner_ok(p_key) then
    return jsonb_build_object('code', 'PT403', 'message', 'forbidden', 'details', null, 'hint', null);
  end if;
  if p_status is null or p_status not in ('live', 'mine', 'hidden') then raise exception 'invalid_status'; end if;
  update public.user_beers b set status = p_status, owner_at = now(), reports = 0, updated_at = now()
   where b.id = p_id returning b.status into v_st;
  return jsonb_build_object('ok', v_st is not null, 'status', v_st);
end $$;

-- ---------- grants ----------
do $$
declare
  f text;
  v_rpcs text[] := array['public.beer_add(text, text, text, text, text)', 'public.beer_report(text, text)',
    'public.user_beers_for_me()', 'public.user_beer_search(text, integer)'];
  v_owner text[] := array['public.owner_user_beers(text, text, integer)', 'public.owner_user_beer_set(text, text, text)'];
  v_help text[] := array['public.olnu_ub_fold(text)', 'public.olnu_ub_key(text)', 'public.olnu_ub_brew_key(text)', 'public.olnu_ub_ean(text)',
    'public.olnu_ub_newid()', 'public.olnu_ub_bad(text, text)', 'public.olnu_ub_row(public.user_beers, uuid)',
    'public.olnu_ub_cat(text, text, text)'];
begin
  foreach f in array v_rpcs loop
    execute 'revoke all on function ' || f || ' from public';
    execute 'revoke all on function ' || f || ' from anon';
    execute 'grant execute on function ' || f || ' to authenticated';
  end loop;
  foreach f in array v_owner loop
    execute 'revoke all on function ' || f || ' from public';
    execute 'grant execute on function ' || f || ' to anon, authenticated';
  end loop;
  foreach f in array v_help loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated';
  end loop;
end $$;

select public.olnu_strip_cr();
