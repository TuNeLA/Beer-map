-- 0560 🃏 Skämskort: judge reveal, "Vem skrev vad?", "Skriv egna kort" (lane bkort, owner I-164 Wave B "best of the best",
-- 19 Dec 2026; findings: ops plan/games/t2 T01-01, T01-03, T01-11, T19-12, T20-06; brief: plan/games/t2/WAVE-B-BRIEFS.md "bkort").
-- COORDINATOR-RUN, staging first. AFTER 0554 + 0557 (it calls olnu_spel_view, olnu_gp_member, olnu_gp_gone_spel, spel_act tables).
-- Rule: no shared function is replaced here. The game logic is in NEW functions (olnu_kort_*). One optional hook in the shared
-- olnu_spel_round is in the DONE file ("Needs coordinator"): without it, cards written in the lobby go into the deck at the
-- first read of a running game (olnu_kort_info / olnu_kort_act), so they come one round later. Nothing breaks without it.
-- What it adds:
--   spel_kort_cards                 cards a player of the room writes ("Skriv egna kort"): white (answer) or black (prompt, at most
--                                   one blank). Id in the game = 10000 + n (the built-in decks are < 5000, spel_act 'start' checks it).
--                                   status 'ok' | 'gone' (reported, or taken back by the writer). mixed = the game_no it went into.
--   spel_kort_reports               one row per report (card text + writer, for the owner's review). A report hides the card at once.
--   olnu_kort_bad(text, kind)       the moderation check (length, blanks, link / mail, phone number, minors, drink push, slurs).
--                                   The app has the same list (docs/js/spel-kort.js PN.spelKort.bad); the server decides.
--   olnu_kort_mix(room)             puts the room's 'ok' cards that are not in this game yet into the decks (sec.white / sec.black):
--                                   white near the top (dealt at the next refill), black every 2nd card from the top.
--   olnu_kort_keep(room)            remembers each crowned answer of the game in sec.khist (for "Kvällens bästa svar" at the end).
--   olnu_kort_info(room)            RPC: the room's own cards (text; writer only after the crown), the authors of the round
--                                   ("Vem skrev vad?", only in result / end) and the best answers of the game (end).
--   olnu_kort_act(room, act, val, data)  RPC: 'step' (the judge shows answer n on every phone: pub.rv; n + 1 = all read, the
--                                   pick), 'react' (one tap per
--                                   player, answer and kind: pub.re counts), 'write' (a new own card), 'report' (hide a card + a
--                                   report row; the writer's own card = taken back).
-- Privacy (0557 rules hold): a card whose writer has a block with me (either way) reads as text null (the app shows "Dolt kort");
--   an author I must not see has k / name null; the reveal never names a writer before the judge has crowned. Spöke: names only.
-- No drink push: the check stops "drick", "klunk", "shot", "en till", "bjuder" (water lines are OK). Reactions are counts only.
-- Old client: works (new keys only: pub.rv, pub.re, pub.kg; the deck ids >= 10000 show "…" on an old phone).
-- Additive. Safe to run twice. CR LF safe.
-- Check after the run (expect t, t, t, t, t, t):
--   select to_regclass('public.spel_kort_cards') is not null, to_regclass('public.spel_kort_reports') is not null,
--     has_function_privilege('authenticated', 'public.olnu_kort_act(uuid,text,text,jsonb)', 'execute'),
--     not has_function_privilege('anon', 'public.olnu_kort_info(uuid)', 'execute'),
--     not has_function_privilege('authenticated', 'public.olnu_kort_mix(uuid)', 'execute'),
--     public.olnu_kort_bad('Drick en till', 'w') = 'drink';

-- ---------- tables (RLS on, no policy: only the functions below read or write them) ----------
create table if not exists public.spel_kort_cards (
  room_id uuid not null,
  n int not null,
  kind text not null check (kind in ('w', 'b')),
  txt text not null,
  user_id uuid not null,
  status text not null default 'ok' check (status in ('ok', 'gone')),
  mixed int not null default 0,
  created_at timestamptz not null default now(),
  primary key (room_id, n)
);
create table if not exists public.spel_kort_reports (
  room_id uuid not null,
  n int not null,
  user_id uuid not null,
  author uuid,
  txt text,
  at timestamptz not null default now(),
  primary key (room_id, n, user_id)
);
create index if not exists spel_kort_reports_at on public.spel_kort_reports (at);
alter table public.spel_kort_cards enable row level security;
alter table public.spel_kort_reports enable row level security;
revoke all on table public.spel_kort_cards from public, anon, authenticated;
revoke all on table public.spel_kort_reports from public, anon, authenticated;

-- ---------- moderation: null = OK, else the reason (length, blanks, link, number, minor, drink, slur) ----------
create or replace function public.olnu_kort_bad(p_txt text, p_kind text)
returns text language plpgsql immutable set search_path = public as $$
declare
  t text := lower(translate(coalesce(p_txt, ''), 'ÅÄÖÉÜ', 'åäöéü'));
  b text := '(^|[^a-zåäöéü0-9_])'; e text := '($|[^a-zåäöéü0-9_])';
  v_bl int := (length(coalesce(p_txt, '')) - length(replace(coalesce(p_txt, ''), '___', ''))) / 3;
begin
  if p_kind = 'w' and char_length(btrim(coalesce(p_txt, ''))) not between 2 and 70 then return 'length'; end if;
  if p_kind = 'b' and char_length(btrim(coalesce(p_txt, ''))) not between 8 and 120 then return 'length'; end if;
  if (p_kind = 'w' and v_bl > 0) or (p_kind = 'b' and v_bl > 1) then return 'blanks'; end if;
  if t ~ '(https?:|www\.|[a-z0-9-]\.(se|com|nu|net|org|io|app|me)($|[^a-z])|@[a-z0-9-]+\.[a-z])' then return 'link'; end if;
  if t ~ '[0-9]([ -]?[0-9]){6,}' then return 'number'; end if;
  if t ~ (b || '(barn(?!dom)[a-zåäö]*|[a-zåäö]+barn(et|en|ens|ets|s)?|unge|ungen|ungar|ungarna|tonåring[a-zåäö]*|minderårig[a-zåäö]*|konfirm[a-zåäö]*|lågstadie[a-zåäö]*|mellanstadie[a-zåäö]*|högstadie[a-zåäö]*|dagis[a-zåäö]*|förskole[a-zåäö]*)' || e)
     or t ~ '[0-9]+ *-? *åring'
     or t ~ (b || '(ett|två|tre|fyra|fem|sex|sju|åtta|nio|tio|elva|tolv|tretton|fjorton|femton|sexton|sjutton) ?-?åring') then return 'minor'; end if;
  if t !~ 'vatten' and t ~ (b || '(drick|dricker|dricka|drickas|klunk[a-zåäö]*|shot|shots|shotten|botten upp|svep|svepa|sveper|hinka|hinkar|bjuder(?! in)|en till)' || e) then return 'drink'; end if;
  if t ~ (b || '(neger|negern|negrer|negrerna|nigg[a-zåäö]*|svartskall[a-zåäö]*|blatte|blattar|blattarna|zigenar[a-zåäö]*|bögjävl[a-zåäö]*|bögjävel|mongo|cp-[a-zåäö]+|cpskad[a-zåäö]*|retard[a-zåäö]*|efterbliv[a-zåäö]*|hora|horan|hororna|våldt[a-zåäö]*|pedofil[a-zåäö]*|incest|självmord[a-zåäö]*)' || e) then return 'slur'; end if;
  return null;
end $$;

-- ---------- the room's own cards into this game's decks (white near the top, black every 2nd card) ----------
create or replace function public.olnu_kort_mix(p_room uuid)
returns int language plpgsql security definer set search_path = public as $$
declare
  r public.spel_rooms; c record; v_w int[]; v_b int[]; v_held int[]; v_id int; v_at int; v_nb int := 0; v_n int := 0;
begin
  select * into r from public.spel_rooms where id = p_room for update;
  if r.id is null or r.game <> 'kort' or r.phase not in ('pick', 'judge', 'result') then return 0; end if;
  if not exists (select 1 from public.spel_kort_cards k where k.room_id = p_room and k.status = 'ok' and k.mixed <> r.game_no) then return 0; end if;
  v_w := coalesce(array(select x::int from jsonb_array_elements_text(coalesce(r.sec->'white', '[]'::jsonb)) x), '{}'::int[]);
  v_b := coalesce(array(select x::int from jsonb_array_elements_text(coalesce(r.sec->'black', '[]'::jsonb)) x), '{}'::int[]);
  v_held := coalesce(array(select unnest(s.hand) from public.spel_players s where s.room_id = p_room and s.status = 'in'), '{}'::int[]);
  for c in select k.n, k.kind from public.spel_kort_cards k where k.room_id = p_room and k.status = 'ok' and k.mixed <> r.game_no order by random() loop
    v_id := 10000 + c.n;
    if c.kind = 'w' and not (v_id = any (v_w)) and not (v_id = any (v_held)) then
      v_at := 1 + floor(random() * (least(coalesce(cardinality(v_w), 0), 5) + 1))::int;
      v_w := coalesce(v_w[1:v_at - 1], '{}'::int[]) || v_id || coalesce(v_w[v_at:], '{}'::int[]);
    elsif c.kind = 'b' and not (v_id = any (v_b)) and coalesce((r.pub->>'black')::int, -1) <> v_id then
      v_at := least(coalesce(cardinality(v_b), 0) + 1, 1 + 2 * v_nb);
      v_b := coalesce(v_b[1:v_at - 1], '{}'::int[]) || v_id || coalesce(v_b[v_at:], '{}'::int[]);
      v_nb := v_nb + 1;
    end if;
    update public.spel_kort_cards set mixed = r.game_no where room_id = p_room and n = c.n;
    v_n := v_n + 1;
  end loop;
  update public.spel_rooms set sec = sec || jsonb_build_object('white', to_jsonb(v_w), 'black', to_jsonb(v_b)) where id = p_room;
  return v_n;
end $$;

-- ---------- remember the crowned answer of this round (once per game_no + round) ----------
create or replace function public.olnu_kort_keep(p_room uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r public.spel_rooms; v_i int; v_u text; v_re int;
begin
  select * into r from public.spel_rooms where id = p_room for update;
  if r.id is null or r.game <> 'kort' or r.phase not in ('result', 'end') or jsonb_typeof(r.pub->'win') <> 'object' then return; end if;
  if exists (select 1 from jsonb_array_elements(coalesce(r.sec->'khist', '[]'::jsonb)) h where (h->>'g')::int = r.game_no and (h->>'r')::int = r.round) then return; end if;
  v_i := (r.pub->'win'->>'i')::int;
  v_u := r.sec->'amap'->>v_i;
  select coalesce(sum(x.value::int), 0) into v_re from jsonb_each_text(coalesce(r.pub->'re'->(v_i::text), '{}'::jsonb)) x;
  update public.spel_rooms set sec = jsonb_set(sec, '{khist}', (case when (coalesce(sec->'khist'->0->>'g', '0'))::int = r.game_no
      then coalesce(sec->'khist', '[]'::jsonb) else '[]'::jsonb end)
    || jsonb_build_array(jsonb_build_object('g', r.game_no, 'r', r.round, 'b', r.pub->'black', 'c', r.pub->'win'->'cards', 'u', v_u, 're', v_re)))
   where id = p_room;
end $$;

-- ---------- RPC: the room's own cards, the authors after the crown, the best answers of the game ----------
create or replace function public.olnu_kort_info(p_room uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public.olnu_uid(); r public.spel_rooms; me public.spel_players; v_show boolean; v_cards jsonb; v_auth jsonb := null; v_best jsonb := null;
begin
  if not public.olnu_party_lim(v_uid, 'kort_info', 120, interval '1 minute') then raise exception 'slow_down'; end if;
  select * into r from public.spel_rooms where id = p_room;
  if r.id is null then raise exception 'room_not_found'; end if;
  if not public.olnu_gp_member(r.group_id, v_uid) then raise exception 'not_in_room'; end if;
  perform public.olnu_gp_gone_spel(p_room);
  select * into me from public.spel_players where room_id = p_room and user_id = v_uid;
  if me.user_id is null or me.status <> 'in' then raise exception 'not_in_room'; end if;
  if r.game = 'kort' and not r.closed then
    perform public.olnu_kort_mix(p_room);
    perform public.olnu_kort_keep(p_room);
    select * into r from public.spel_rooms where id = p_room;
  end if;
  -- a writer, an author: only after the crown, and never a join request (0554: a request sees no game)
  v_show := r.game = 'kort' and r.phase in ('result', 'end') and coalesce(me.seat, 'req') not in ('req', 'no');
  select coalesce(jsonb_agg(jsonb_build_object('id', 10000 + k.n, 'kind', k.kind, 'mine', k.user_id = v_uid, 'gone', k.status = 'gone',
           't', case when k.user_id <> v_uid and public.olnu_ub_hidden(v_uid, k.user_id) then null else k.txt end,
           'by', case when v_show and (k.user_id = v_uid or not public.olnu_ub_hidden(v_uid, k.user_id))
                      then public.olnu_party_name((select p.name from public.spel_players p where p.room_id = p_room and p.user_id = k.user_id)) end)
           order by k.n), '[]'::jsonb)
    into v_cards from public.spel_kort_cards k where k.room_id = p_room;
  if v_show and jsonb_typeof(r.pub->'win') = 'object' then
    select coalesce(jsonb_agg(case when u.uid is null or (u.uid <> v_uid and public.olnu_ub_hidden(v_uid, u.uid))
                                   then jsonb_build_object('i', u.i - 1, 'k', null, 'name', null)
                                   else jsonb_build_object('i', u.i - 1, 'k', p.k, 'name', public.olnu_party_name(p.name), 'me', u.uid = v_uid) end
             order by u.i), '[]'::jsonb)
      into v_auth
      from jsonb_array_elements_text(coalesce(r.sec->'amap', '[]'::jsonb)) with ordinality u0(t, i)
      cross join lateral (select nullif(u0.t, '')::uuid as uid, u0.i as i) u
      left join public.spel_players p on p.room_id = p_room and p.user_id = u.uid;
  end if;
  if r.game = 'kort' and r.phase = 'end' then
    select coalesce(jsonb_agg(x.o order by x.re desc, x.rr), '[]'::jsonb) into v_best from (
      select jsonb_build_object('b', h->'b', 'c', h->'c', 're', (h->>'re')::int, 'r', (h->>'r')::int,
               'name', case when (h->>'u')::uuid <> v_uid and public.olnu_ub_hidden(v_uid, (h->>'u')::uuid) then null
                            else public.olnu_party_name((select p.name from public.spel_players p where p.room_id = p_room and p.user_id = (h->>'u')::uuid)) end) as o,
             (h->>'re')::int as re, (h->>'r')::int as rr
        from jsonb_array_elements(coalesce(r.sec->'khist', '[]'::jsonb)) h where (h->>'g')::int = r.game_no
       order by (h->>'re')::int desc, (h->>'r')::int limit 3) x;
  end if;
  return jsonb_build_object('v', r.v, 'game_no', r.game_no, 'round', r.round, 'phase', r.phase, 'cards', v_cards, 'authors', v_auth,
    'best', v_best, 'mine_n', (select count(*) from public.spel_kort_cards k where k.room_id = p_room and k.user_id = v_uid and k.status = 'ok'),
    'max', 3, 'k560', 1);
end $$;

-- ---------- RPC: step (the judge's reveal), react, write, report ----------
create or replace function public.olnu_kort_act(p_room uuid, p_act text, p_val text default null, p_data jsonb default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public.olnu_uid(); r public.spel_rooms; me public.spel_players; v_view jsonb; v_na int; v_rv int; v_n int; v_i int;
  v_key text; v_u jsonb; v_kind text; v_t text; v_bad text; c public.spel_kort_cards;
begin
  if not public.olnu_party_lim(v_uid, 'kort_act', 120, interval '1 minute') then raise exception 'slow_down'; end if;
  select * into r from public.spel_rooms where id = p_room for update;
  if r.id is null then raise exception 'room_not_found'; end if;
  if r.closed or r.expires_at <= now() then raise exception 'room_closed'; end if;
  if not public.olnu_gp_member(r.group_id, v_uid) then raise exception 'not_in_room'; end if;
  perform public.olnu_gp_gone_spel(p_room);
  select * into me from public.spel_players where room_id = p_room and user_id = v_uid;
  if me.user_id is null or me.status <> 'in' then raise exception 'not_in_room'; end if;
  if r.game <> 'kort' then raise exception 'not_now'; end if;
  v_na := coalesce(jsonb_array_length(case when jsonb_typeof(r.pub->'answers') = 'array' then r.pub->'answers' end), 0);
  v_rv := coalesce((r.pub->>'rv')::int, 1);

  if p_act = 'step' then   -- the judge (or anyone when the judge is away: can_force) shows answer n on every phone
    if r.phase <> 'judge' or v_na = 0 then raise exception 'not_now'; end if;
    v_view := public.olnu_spel_view(p_room, v_uid);
    if me.seat <> 'play' or not coalesce((v_view->'me'->>'can_force')::boolean, false) then raise exception 'not_judge'; end if;
    v_n := least(v_na + 1, greatest(1, coalesce(nullif(p_val, '')::int, 1)));   -- n + 1 = all read: the pick
    if r.pub->>'rv' is null or v_n > v_rv then
      update public.spel_rooms set pub = pub || jsonb_build_object('rv', greatest(v_n, case when r.pub->>'rv' is null then 1 else v_rv end)), v = v + 1 where id = p_room;
    end if;

  elsif p_act = 'react' then   -- one tap per player, answer and kind; counts only (no names)
    if r.phase not in ('judge', 'result') or coalesce(me.seat, 'req') not in ('play', 'watch') then raise exception 'not_now'; end if;
    if coalesce(p_val, '') not in ('laugh', 'wow', 'salute', 'hide') then raise exception 'invalid_vote'; end if;
    v_i := nullif(p_data->>'i', '')::int;
    if v_i is null or v_i < 0 or v_i >= v_na or (r.phase = 'judge' and v_i >= v_rv) then raise exception 'invalid_vote'; end if;
    if r.sec->'amap'->>v_i = v_uid::text then raise exception 'own_card'; end if;
    v_key := v_uid::text || ':' || v_i || ':' || p_val;
    v_u := case when (r.sec->'kre'->>'g')::int = r.game_no and (r.sec->'kre'->>'r')::int = r.round then coalesce(r.sec->'kre'->'u', '[]'::jsonb) else '[]'::jsonb end;
    if not (v_u ? v_key) then
      update public.spel_rooms set v = v + 1,
        sec = sec || jsonb_build_object('kre', jsonb_build_object('g', r.game_no, 'r', r.round, 'u', v_u || to_jsonb(v_key))),
        pub = pub || jsonb_build_object('re', coalesce(pub->'re', '{}'::jsonb) || jsonb_build_object(v_i::text,
                coalesce(pub->'re'->(v_i::text), '{}'::jsonb) || jsonb_build_object(p_val, coalesce((pub->'re'->(v_i::text)->>p_val)::int, 0) + 1)))
       where id = p_room returning * into r;
      if r.phase = 'result' and (r.pub->'win'->>'i')::int = v_i then   -- the crowned answer: its count in "Kvällens bästa svar"
        update public.spel_rooms set sec = jsonb_set(sec, '{khist}', coalesce((select jsonb_agg(case when (h->>'g')::int = r.game_no and (h->>'r')::int = r.round
            then h || jsonb_build_object('re', coalesce((h->>'re')::int, 0) + 1) else h end) from jsonb_array_elements(coalesce(r.sec->'khist', '[]'::jsonb)) h), '[]'::jsonb))
         where id = p_room;
      end if;
    end if;

  elsif p_act = 'write' then   -- "Skriv egna kort": a card about the gang, into this room's deck
    if coalesce(me.seat, 'req') not in ('play', 'watch') then raise exception 'not_seated'; end if;
    v_kind := p_data->>'kind';
    if coalesce(v_kind, '') not in ('w', 'b') then raise exception 'invalid_content'; end if;
    v_t := btrim(regexp_replace(regexp_replace(regexp_replace(coalesce(p_data->>'t', ''), '[\u0000-\u001f<>]', ' ', 'g'), '\s+', ' ', 'g'), '_{2,}', '___', 'g'));
    v_bad := public.olnu_kort_bad(v_t, v_kind);
    if v_bad is not null then raise exception 'bad_text:%', v_bad; end if;
    if (select count(*) from public.spel_kort_cards k where k.room_id = p_room and k.user_id = v_uid and k.status = 'ok') >= 3 then raise exception 'too_many'; end if;
    if (select count(*) from public.spel_kort_cards k where k.room_id = p_room) >= 40 then raise exception 'room_full'; end if;
    if exists (select 1 from public.spel_kort_cards k where k.room_id = p_room and k.status = 'ok' and lower(k.txt) = lower(v_t)) then raise exception 'same_card'; end if;
    insert into public.spel_kort_cards (room_id, n, kind, txt, user_id)
      values (p_room, coalesce((select max(k.n) from public.spel_kort_cards k where k.room_id = p_room), 0) + 1, v_kind, v_t, v_uid);
    perform public.olnu_kort_mix(p_room);
    update public.spel_rooms set v = v + 1, pub = pub || jsonb_build_object('kg', coalesce((pub->>'kg')::int, 0) + 1) where id = p_room;

  elsif p_act = 'report' then   -- hide a card at once; another writer's card also leaves a report row for the owner
    v_n := nullif(p_val, '')::int - 10000;
    select * into c from public.spel_kort_cards k where k.room_id = p_room and k.n = v_n;
    if c.room_id is null then raise exception 'invalid_cards'; end if;
    if c.user_id <> v_uid then
      insert into public.spel_kort_reports (room_id, n, user_id, author, txt) values (p_room, c.n, v_uid, c.user_id, c.txt) on conflict do nothing;
    end if;
    if c.status <> 'gone' then
      update public.spel_kort_cards set status = 'gone' where room_id = p_room and n = c.n;
      update public.spel_rooms set v = v + 1, pub = pub || jsonb_build_object('kg', coalesce((pub->>'kg')::int, 0) + 1) where id = p_room;
    end if;
  else
    raise exception 'not_now';
  end if;
  return jsonb_build_object('view', public.olnu_spel_view(p_room, v_uid));
end $$;

-- ---------- grants ----------
revoke all on function public.olnu_kort_bad(text, text) from public, anon, authenticated;
revoke all on function public.olnu_kort_mix(uuid) from public, anon, authenticated;
revoke all on function public.olnu_kort_keep(uuid) from public, anon, authenticated;
revoke all on function public.olnu_kort_info(uuid) from public, anon;
revoke all on function public.olnu_kort_act(uuid, text, text, jsonb) from public, anon;
grant execute on function public.olnu_kort_info(uuid) to authenticated;
grant execute on function public.olnu_kort_act(uuid, text, text, jsonb) to authenticated;

select public.olnu_strip_cr();
