-- 0564 Flocken + Bluffen (lane bflock, I-164 Wave B, 19 Dec 2026; ops plan/games/t2: T09 Flocken, T08 + T17 §4.1 Bluffen).
-- COORDINATOR-RUN, staging first. AFTER 0557. Additive: only NEW functions (olnu_flock_* / olnu_bluff_* / olnu_bf_*).
-- No shared function is changed here. The game runs through 4 one-line hooks that the coordinator adds in the shared
-- functions (one file for all Wave B hooks). Without the hooks nothing changes (the old Flocken / hatten code runs).
--   H1 olnu_party_next, right after "v_pub := r.pub; v_sec := r.sec; ...":
--        if public.olnu_bf_mine(r) then return public.olnu_bf_next(p_room); end if;   -- bflock 0564
--   H2 olnu_party_start, right before the last "update public.party_rooms set game = v_game ...":
--        if v_game in ('flocken', 'hatten') then select x.pub, x.sec into v_pub, v_sec from public.olnu_bf_start(p_room, v_game, p_data, v_pub, v_sec) x; end if;   -- bflock 0564
--   H3 party_act 'answer', right after "if v_val is null then raise exception 'invalid_answer'; end if;" (the text branch):
--        perform public.olnu_bluff_check(p_room, v_val);   -- bflock 0564: a bluff that is the truth = 'is_truth'
--   H4 party_act, a new branch before "elsif p_act = 'kick' then":
--        elsif p_act = 'fmerge' then if not v_can then raise exception 'not_host'; end if; perform public.olnu_flock_merge(p_room, p_val);   -- bflock 0564
-- What the player sees:
--   Flocken (T09-01/02/03/10): fair matching. "Hund" = "Hunden" = "hund", "Åre" = "Are", "7" = "sju", "Café" = "Cafe",
--     "Ibrahimović" = "Ibrahimovic", "Pilsner" = "Pilsener" (1 typo). Emoji answers stay apart (🍺 is not 🍻). The label of a
--     group = the most common spelling (not "PILSNER"). The host can merge two groups after the reveal ("Slå ihop", T09 §4.1):
--     the points are counted again. "Välj ett" rounds (v|prompt|A|B|C|D): 4 buttons, same matching. pub.t0 = the start of the
--     write step (ms) for the soft timer on every phone. pub.why = herd / tie / alone / none (the reason line, T09-09).
--   Bluffen (rename of "Namn i hatten", T08, T17 §4.1; Fibbage / Psych style), game id stays 'hatten' (party_act 'best', 'all',
--     olnu_party_need and olnu_party_view work as they are), pub.pk = 'b':
--     write  everyone writes a fake answer for a true fact with a blank (a fake = the truth is refused, H3; without H3 it is left out)
--     vote   the fakes + the truth, shuffled (same fakes = one choice with 2 writers); everyone picks what they think is true
--     reveal the host steps (or auto-plays) one choice at a time on EVERY phone (olnu_party_view shows pub.slips up to r.step):
--            fakes with the fewest fooled first, each with its writers and who fell for it; the truth last, with who found it
--     score  +2 for the truth, +1 per friend you fooled (each writer of a shared fake). Best bluff of the round = the fake(s)
--            with the most fooled: ties are shared, 0 fooled = no best bluff (T08-05/06). The points come at 'score', not at
--            the vote (the live score list must not tell the answer before the reveal).
--     end    olnu_party_top: every player with the top score (> 0) wins (ties shared), all 0 = no winner.
-- Privacy (0557): every list of people in pub is [{k, name}] (olnu_party_people), so olnu_gp_scrub hides a blocked player.
-- Information only: no count, no goal, no drink text. Safe to run twice. CR LF safe. Needs 0070-0072, 0555, 0557, 0436.
-- Check after the run (expect t, t, t, t, t, t):
--   select public.olnu_flock_key('Hunden') = public.olnu_flock_key('hund'), public.olnu_flock_key('Åre') = public.olnu_flock_key('Are'),
--     public.olnu_flock_key('sju') = public.olnu_flock_key('7'), public.olnu_flock_key('🍺') <> public.olnu_flock_key('🍻'),
--     to_regprocedure('public.olnu_bf_next(uuid)') is not null,
--     not has_function_privilege('authenticated', 'public.olnu_bf_next(uuid)', 'execute');

-- ---------- Flocken: the match key ----------
-- lower case; letters folded (é = e, ć = c, å/ä = a, ö = o, æ = ae, ß = ss); punctuation and spaces out; a leading
-- en / ett / den / det / the / a / an out; number words 0-20 = digits; common Swedish endings out (iterated: sommaren = sommar,
-- hundarna = hund, vintern = vinter). Only symbols (emoji) = the text itself, so 🍺 and 🍻 stay apart (T09-02).
create or replace function public.olnu_flock_word(p text)
returns text language plpgsql immutable set search_path = public as $$
declare w text := p; i int;
begin
  w := case w when 'noll' then '0' when 'zero' then '0' when 'ett' then '1' when 'one' then '1' when 'tva' then '2' when 'two' then '2'
    when 'tre' then '3' when 'three' then '3' when 'fyra' then '4' when 'four' then '4' when 'fem' then '5' when 'five' then '5'
    when 'sex' then '6' when 'six' then '6' when 'sju' then '7' when 'seven' then '7' when 'atta' then '8' when 'eight' then '8'
    when 'nio' then '9' when 'nine' then '9' when 'tio' then '10' when 'ten' then '10' when 'elva' then '11' when 'eleven' then '11'
    when 'tolv' then '12' when 'twelve' then '12' when 'tretton' then '13' when 'fjorton' then '14' when 'femton' then '15'
    when 'sexton' then '16' when 'sjutton' then '17' when 'arton' then '18' when 'nitton' then '19' when 'tjugo' then '20'
    when 'twenty' then '20' else w end;
  if w !~ '^[a-z]+$' then return w; end if;
  for i in 1..3 loop
    if length(w) >= 6 and w ~ '[^s]s$' then w := left(w, -1);
    elsif length(w) >= 7 and w ~ '(arna|orna|erna)$' then w := left(w, -4);
    elsif length(w) >= 6 and w ~ 'ern$' then w := left(w, -1);
    elsif length(w) >= 6 and w ~ '(ar|er|or)$' then w := left(w, -2);
    elsif length(w) >= 4 and w ~ '(en|et)$' then w := left(w, -2);
    else exit;
    end if;
  end loop;
  return w;
end; $$;

create or replace function public.olnu_flock_key(p text)
returns text language plpgsql immutable set search_path = public as $$
declare s text; ws text[]; w text; o text := '';
begin
  s := lower(btrim(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g')));
  if s = '' then return ''; end if;
  s := translate(s, 'àáâãäåāăąçćčďđèéêëēėęěìíîïīįłñńňòóôõöøōőŕřśšşťùúûüūůűųýÿźżž',
                    'aaaaaaaaaccccddeeeeeeeeiiiiiilnnnooooooooorrsssstuuuuuuuuyyzzz');
  s := replace(replace(replace(s, 'æ', 'ae'), 'ß', 'ss'), 'œ', 'oe');
  s := btrim(regexp_replace(s, '[^a-z0-9]+', ' ', 'g'));
  if s = '' then return '#' || lower(btrim(p)); end if;   -- only symbols / emoji: the text itself
  ws := string_to_array(s, ' ');
  if cardinality(ws) > 1 and ws[1] in ('en', 'ett', 'ei', 'den', 'det', 'the', 'a', 'an') then ws := ws[2:]; end if;
  foreach w in array ws loop o := o || public.olnu_flock_word(w); end loop;
  return o;
end; $$;

-- Two keys are the same answer with a typo: letters only, 1 typo (both 4+ letters, one 5+), 2 typos (9+ letters).
create or replace function public.olnu_flock_near(a text, b text)
returns boolean language plpgsql immutable set search_path = public as $$
declare la int := length(coalesce(a, '')); lb int := length(coalesce(b, ''));
begin
  if a is null or b is null or a = b then return a = b; end if;
  if a !~ '^[a-z]+$' or b !~ '^[a-z]+$' or least(la, lb) < 4 or greatest(la, lb) < 5 then return false; end if;
  return public.olnu_party_lev(a, b) <= case when least(la, lb) >= 9 then 2 else 1 end;
end; $$;

-- The answers of one step in groups, biggest first: [{a (label), n, who: [{k, name}]}]. A lone answer joins the biggest group
-- it is near (a typo); two lone near answers join each other. Label = the most common spelling (a tie: not ALL CAPS, then
-- the first sent), first letter in capitals (T09-10).
create or replace function public.olnu_flock_groups(p_room uuid, p_game int, p_rk text, p_in uuid[])
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare g jsonb; n int; i int; j int; v_out jsonb := '[]'::jsonb; v_lab text; v_ids uuid[];
begin
  select coalesce(jsonb_agg(jsonb_build_object('key', x.key, 'n', x.n, 't0', x.t0, 'ids', x.ids, 'vals', x.vals, 'x', false)
           order by x.n desc, x.t0), '[]'::jsonb) into g
    from (select public.olnu_flock_key(i.val) as key, count(*)::int as n, min(i.created_at) as t0,
                 to_jsonb(array_agg(i.user_id order by i.created_at)) as ids, to_jsonb(array_agg(i.val order by i.created_at)) as vals
            from public.party_inputs i
           where i.room_id = p_room and i.game_no = p_game and i.rk = p_rk and i.user_id = any (p_in)
           group by 1 having public.olnu_flock_key(min(i.val)) <> '') x;
  n := jsonb_array_length(g);
  for j in reverse n - 1..0 loop
    if (g->j->>'n')::int <> 1 then continue; end if;
    for i in 0..n - 1 loop
      if i = j or (g->i->>'x')::boolean then continue; end if;
      if public.olnu_flock_near(g->i->>'key', g->j->>'key') then
        g := jsonb_set(g, array[i::text], (g->i) || jsonb_build_object('n', (g->i->>'n')::int + 1,
               'ids', (g->i->'ids') || (g->j->'ids'), 'vals', (g->i->'vals') || (g->j->'vals')));
        g := jsonb_set(g, array[j::text, 'x'], 'true'::jsonb);
        exit;
      end if;
    end loop;
  end loop;
  for i in 0..n - 1 loop
    if (g->i->>'x')::boolean then continue; end if;
    select v.t into v_lab from (
      select e.t, count(*) as c, min(e.o) as o from jsonb_array_elements_text(g->i->'vals') with ordinality as e(t, o) group by e.t
    ) v order by v.c desc, (v.t = upper(v.t) and v.t <> lower(v.t)), v.o limit 1;
    v_ids := array(select x::uuid from jsonb_array_elements_text(g->i->'ids') x);
    v_out := v_out || jsonb_build_array(jsonb_build_object('a', upper(left(v_lab, 1)) || substr(v_lab, 2), 'n', cardinality(v_ids),
      'who', public.olnu_party_people(p_room, v_ids), 't0', g->i->'t0'));
  end loop;
  select coalesce(jsonb_agg(e - 't0' order by (e->>'n')::int desc, e->>'t0'), '[]'::jsonb) into v_out from jsonb_array_elements(v_out) e;
  return v_out;
end; $$;

-- Score the groups of a round (Herd Mentality rules, as before): the ONE biggest group of 2+ gets +1 each; the only lone
-- answer (with 2+ groups) gets Kängan (the pink cow). p_sec.fl_award / fl_cow0 = an earlier count of this round (a merge):
-- it is taken back first. Returns {pub: {...}, sec: {...}} (only the keys of this round).
create or replace function public.olnu_flock_score(p_room uuid, p_groups jsonb, p_sec jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_max int; v_top int; v_lone int; v_award uuid[] := '{}'::uuid[]; v_cow uuid; v_cowk text; v_why text; v_old uuid[];
begin
  v_old := coalesce(array(select x::uuid from jsonb_array_elements_text(coalesce(p_sec->'fl_award', '[]'::jsonb)) x), '{}'::uuid[]);
  if cardinality(v_old) > 0 then
    update public.party_players set score = greatest(0, score - 1) where room_id = p_room and user_id = any (v_old);
  end if;
  v_cow := nullif(p_sec->>'fl_cow0', '')::uuid;
  select coalesce(max((e->>'n')::int), 0) into v_max from jsonb_array_elements(p_groups) e;
  select count(*) filter (where (e->>'n')::int = v_max), count(*) filter (where (e->>'n')::int = 1)
    into v_top, v_lone from jsonb_array_elements(p_groups) e;
  v_why := case when v_max = 0 then 'none' when v_max >= 2 and v_top = 1 then 'herd' when v_max >= 2 then 'tie' else 'alone' end;
  if v_why = 'herd' then
    v_award := coalesce(array(select public.olnu_party_uid(p_room, w->>'k') from jsonb_array_elements(p_groups->0->'who') w
                               where public.olnu_party_uid(p_room, w->>'k') is not null), '{}'::uuid[]);
    update public.party_players set score = score + 1 where room_id = p_room and user_id = any (v_award);
  end if;
  if v_lone = 1 and jsonb_array_length(p_groups) >= 2 then
    select e->'who'->0->>'k' into v_cowk from jsonb_array_elements(p_groups) e where (e->>'n')::int = 1;
    v_cow := coalesce(public.olnu_party_uid(p_room, v_cowk), v_cow);
  else v_cowk := null;
  end if;
  return jsonb_build_object(
    'pub', jsonb_build_object('groups', p_groups, 'herd', case when v_why = 'herd' then 0 end, 'why', v_why,
      'cow_k', v_cowk, 'cow_new', v_cowk is not null, 'cow_name', case when v_cowk is not null then public.olnu_party_pname(p_room, v_cow) end,
      'cow_hold', public.olnu_party_k(p_room, v_cow)),
    'sec', jsonb_build_object('cow', v_cow, 'fl_award', to_jsonb(v_award), 'fl_cow0', coalesce(p_sec->>'fl_cow0', '')));
end; $$;

-- H4 'fmerge' (host, Flocken score step): p_val = "i,j" (two group indexes of pub.groups). Group j joins group i, the round is
-- counted again (Family Feud style judge, T09 §4.1: "Cola" and "Coca-Cola" are the same for this table).
create or replace function public.olnu_flock_merge(p_room uuid, p_val text)
returns void language plpgsql security definer set search_path = public as $$
declare r public.party_rooms; i int; j int; g jsonb; vj jsonb; v_n int;
begin
  select * into r from public.party_rooms where id = p_room for update;
  if r.game <> 'flocken' or r.phase <> 'score' or coalesce(p_val, '') !~ '^[0-9]{1,2},[0-9]{1,2}$' then raise exception 'not_now'; end if;
  i := split_part(p_val, ',', 1)::int; j := split_part(p_val, ',', 2)::int;
  g := coalesce(r.pub->'groups', '[]'::jsonb); v_n := jsonb_array_length(g);
  if i = j or i >= v_n or j >= v_n then raise exception 'invalid_answer'; end if;
  if (g->j->>'n')::int > (g->i->>'n')::int then g := jsonb_set(g, array[i::text, 'a'], g->j->'a'); end if;
  g := jsonb_set(g, array[i::text], (g->i) || jsonb_build_object('n', (g->i->>'n')::int + (g->j->>'n')::int,
         'who', (g->i->'who') || (g->j->'who'), 'merged', true));
  g := g - j;
  select coalesce(jsonb_agg(e order by (e->>'n')::int desc, o), '[]'::jsonb) into g from jsonb_array_elements(g) with ordinality as x(e, o);
  vj := public.olnu_flock_score(p_room, g, r.sec);
  update public.party_rooms set pub = r.pub || (vj->'pub') || jsonb_build_object('merges', coalesce((r.pub->>'merges')::int, 0) + 1),
         sec = r.sec || (vj->'sec'), v = v + 1, updated_at = now()
   where id = p_room;
end; $$;

-- ---------- Bluffen ----------
-- A content line from the host: "b|<fact with ___>|<truth>|<other right spellings, ; between>"
create or replace function public.olnu_bluff_same(p_txt text, p_line text)
returns boolean language plpgsql immutable set search_path = public as $$
declare v_k text := public.olnu_flock_key(p_txt); t text;
begin
  if v_k = '' then return false; end if;
  foreach t in array array[split_part(p_line, '|', 3)] || string_to_array(split_part(p_line, '|', 4), ';') loop
    if btrim(t) = '' then continue; end if;
    if v_k = public.olnu_flock_key(t) or public.olnu_flock_near(v_k, public.olnu_flock_key(t))
       or (length(v_k) <= 3 and v_k = public.olnu_flock_key(t)) then return true; end if;
  end loop;
  return false;
end; $$;

-- H3: a bluff that is the truth is refused ('is_truth'; the phone says "Det är sanningen! Hitta på något annat.").
create or replace function public.olnu_bluff_check(p_room uuid, p_val text)
returns void language plpgsql stable security definer set search_path = public as $$
declare r public.party_rooms;
begin
  select * into r from public.party_rooms where id = p_room;
  if r.game = 'hatten' and r.pub->>'pk' = 'b' and r.phase = 'write'
     and public.olnu_bluff_same(p_val, r.sec->'list'->>(r.round - 1)) then raise exception 'is_truth'; end if;
end; $$;

create or replace function public.olnu_bf_ms()
returns bigint language sql stable set search_path = public as $$ select (extract(epoch from now()) * 1000)::bigint; $$;

-- write -> vote: the choices. Same fakes (match key) = one choice with all writers; a fake = the truth is left out.
create or replace function public.olnu_bluff_choices(r public.party_rooms)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_line text := r.sec->'list'->>(r.round - 1); v_in uuid[] := public.olnu_party_ids(r.id, 'in');
  v_c jsonb; v_lucky uuid[];
begin
  v_lucky := coalesce(array(select i.user_id from public.party_inputs i where i.room_id = r.id and i.game_no = r.game_no
    and i.rk = r.pub->>'rk' and i.user_id = any (v_in) and public.olnu_bluff_same(i.val, v_line) order by i.created_at), '{}'::uuid[]);
  with f as (
    select public.olnu_flock_key(i.val) as key, (array_agg(i.val order by i.created_at))[1] as t,
           to_jsonb(array_agg(i.user_id::text order by i.created_at)) as by
      from public.party_inputs i
     where i.room_id = r.id and i.game_no = r.game_no and i.rk = r.pub->>'rk' and i.user_id = any (v_in)
       and not (i.user_id = any (v_lucky)) and public.olnu_flock_key(i.val) <> ''
     group by 1
  ), a as (
    select f.t, f.by, false as truth from f
    union all select split_part(v_line, '|', 3), '[]'::jsonb, true
  )
  select coalesce(jsonb_agg(jsonb_build_object('t', a.t, 'by', a.by, 'truth', a.truth) order by random()), '[]'::jsonb) into v_c from a;
  return jsonb_build_object('c', v_c, 'lucky', to_jsonb(v_lucky));
end; $$;

-- vote -> reveal: who picked what. Returns {slips (reveal order), pts {uid: n}, best [...]}.
create or replace function public.olnu_bluff_tally(r public.party_rooms)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_in uuid[] := public.olnu_party_ids(r.id, 'in'); c jsonb := coalesce(r.sec->'slips', '[]'::jsonb);
  v_slips jsonb := '[]'::jsonb; v_pts jsonb := '{}'::jsonb; v_x record; v_by uuid[]; v_pick uuid[]; v_max int := 0; v_best jsonb := '[]'::jsonb;
  v_truth jsonb; u uuid; v_n int;
begin
  for v_x in select e.x, (e.i - 1)::int as idx from jsonb_array_elements(c) with ordinality as e(x, i) loop
    v_by := coalesce(array(select b::uuid from jsonb_array_elements_text(coalesce(v_x.x->'by', '[]'::jsonb)) b), '{}'::uuid[]);
    v_pick := coalesce(array(select i.user_id from public.party_inputs i where i.room_id = r.id and i.game_no = r.game_no
      and i.rk = r.pub->>'rk' and i.user_id = any (v_in) and i.val = v_x.idx::text and not (i.user_id = any (v_by)) order by i.created_at), '{}'::uuid[]);
    v_n := cardinality(v_pick);
    if coalesce((v_x.x->>'truth')::boolean, false) then
      foreach u in array v_pick loop v_pts := v_pts || jsonb_build_object(u::text, coalesce((v_pts->>u::text)::int, 0) + 2); end loop;
      v_truth := jsonb_build_object('t', v_x.x->>'t', 'truth', true, 'n', v_n, 'found', public.olnu_party_people(r.id, v_pick),
        'lucky', public.olnu_party_people(r.id, coalesce(array(select x::uuid from jsonb_array_elements_text(coalesce(r.sec->'lucky', '[]'::jsonb)) x), '{}'::uuid[])));
    else
      foreach u in array v_by loop v_pts := v_pts || jsonb_build_object(u::text, coalesce((v_pts->>u::text)::int, 0) + v_n); end loop;
      v_slips := v_slips || jsonb_build_array(jsonb_build_object('t', v_x.x->>'t', 'truth', false, 'n', v_n,
        'by', public.olnu_party_people(r.id, v_by), 'fooled', public.olnu_party_people(r.id, v_pick)));
      v_max := greatest(v_max, v_n);
    end if;
  end loop;
  select coalesce(jsonb_agg(e order by (e->>'n')::int, e->>'t'), '[]'::jsonb) into v_slips from jsonb_array_elements(v_slips) e;
  if v_max > 0 then
    select coalesce(jsonb_agg(jsonb_build_object('t', e->>'t', 'n', (e->>'n')::int, 'by', e->'by')), '[]'::jsonb) into v_best
      from jsonb_array_elements(v_slips) e where (e->>'n')::int = v_max;
  end if;
  return jsonb_build_object('slips', v_slips || coalesce(jsonb_build_array(v_truth), '[]'::jsonb), 'pts', v_pts, 'best', v_best);
end; $$;

-- ---------- the two hooks: start (H2) and next (H1) ----------
create or replace function public.olnu_bf_mine(r public.party_rooms)
returns boolean language sql immutable set search_path = public as $$
  select r.game = 'flocken' or (r.game = 'hatten' and r.pub->>'pk' = 'b');
$$;

-- H2: the start data of Flocken (choices of a "Välj ett" round, t0) and Bluffen (the fact without the truth). Other games: as they are.
create or replace function public.olnu_bf_start(p_room uuid, p_game text, p_data jsonb, p_pub jsonb, p_sec jsonb)
returns table (pub jsonb, sec jsonb) language plpgsql security definer set search_path = public as $$
declare v_s text := coalesce(p_sec->'list'->>0, '');
begin
  if p_game = 'flocken' then
    return query select p_pub || public.olnu_flock_prompt(v_s) || jsonb_build_object('t0', public.olnu_bf_ms(), 'groups', null, 'why', null), p_sec;
  elsif p_game = 'hatten' and v_s like 'b|%' then
    if exists (select 1 from jsonb_array_elements_text(p_sec->'list') x where x not like 'b|%' or split_part(x, '|', 3) = '') then
      raise exception 'invalid_content';
    end if;
    return query select jsonb_build_object('rk', 'ans:1', 'rounds', jsonb_array_length(p_sec->'list'), 'pk', 'b',
      'prompt', split_part(v_s, '|', 2), 't0', public.olnu_bf_ms(), 'slips', null, 'slip_n', 0), p_sec;
  else
    return query select p_pub, p_sec;
  end if;
end; $$;

-- A Flocken prompt: "v|Bästa sås?|Bearnaise|Ketchup|..." = a "Välj ett" round (choices on the phone), else a written answer.
create or replace function public.olnu_flock_prompt(p text)
returns jsonb language sql immutable set search_path = public as $$
  select case when p like 'v|%' then jsonb_build_object('prompt', split_part(p, '|', 2),
      'choices', (select coalesce(jsonb_agg(x order by o), '[]'::jsonb) from unnest((string_to_array(p, '|'))[3:6]) with ordinality as u(x, o) where btrim(x) <> ''))
    else jsonb_build_object('prompt', p, 'choices', null) end;
$$;

-- H1: one step of Flocken / Bluffen. The caller (olnu_party_next) holds the row lock and has checked "forced or all in".
create or replace function public.olnu_bf_next(p_room uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare r public.party_rooms; v_pub jsonb; v_sec jsonb; v_phase text; v_round int; v_step int; vj jsonb; v_s text; v_uk text;
begin
  select * into r from public.party_rooms where id = p_room for update;
  if r.id is null or r.phase in ('lobby', 'end') or not public.olnu_bf_mine(r) then return false; end if;
  v_pub := r.pub; v_sec := r.sec; v_phase := r.phase; v_round := r.round; v_step := r.step;

  if r.game = 'flocken' then
    if r.phase = 'write' then
      v_sec := v_sec || jsonb_build_object('fl_award', '[]'::jsonb, 'fl_cow0', coalesce(r.sec->>'cow', ''));
      vj := public.olnu_flock_score(p_room, public.olnu_flock_groups(p_room, r.game_no, r.pub->>'rk', public.olnu_party_ids(p_room, 'in')), v_sec);
      v_pub := v_pub || (vj->'pub') || jsonb_build_object('rk', null, 'merges', 0);
      v_sec := v_sec || (vj->'sec');
      v_phase := 'score';
    elsif r.phase = 'score' then
      if r.round >= coalesce((v_pub->>'rounds')::int, 1) then
        v_phase := 'end';
        v_pub := v_pub || jsonb_build_object('rk', null,
          'winners', public.olnu_party_finish(p_room, public.olnu_party_top(p_room, nullif(r.sec->>'cow', '')::uuid)));
      else
        v_round := r.round + 1; v_phase := 'write';
        v_pub := v_pub || public.olnu_flock_prompt(r.sec->'list'->>(v_round - 1)) || jsonb_build_object('rk', 'ans:' || v_round,
          'groups', null, 'herd', null, 'why', null, 'cow_new', false, 'cow_k', null, 'merges', 0, 't0', public.olnu_bf_ms());
      end if;
    end if;
  else   -- Bluffen
    if r.phase = 'write' then
      vj := public.olnu_bluff_choices(r);
      v_sec := v_sec || jsonb_build_object('slips', (select coalesce(jsonb_agg(jsonb_build_object('t', e->>'t', 'by', e->'by', 'truth', e->'truth')), '[]'::jsonb)
                 from jsonb_array_elements(vj->'c') e),
        'auth', (select coalesce(jsonb_agg(e->'by'->0), '[]'::jsonb) from jsonb_array_elements(vj->'c') e), 'lucky', vj->'lucky');
      v_phase := 'vote';
      v_pub := v_pub || jsonb_build_object('rk', 'best:' || r.round, 't0', public.olnu_bf_ms(),
        'choices', (select coalesce(jsonb_agg(jsonb_build_object('t', e->>'t')), '[]'::jsonb) from jsonb_array_elements(vj->'c') e),
        'lucky', public.olnu_party_people(p_room, coalesce(array(select x::uuid from jsonb_array_elements_text(vj->'lucky') x), '{}'::uuid[])));
    elsif r.phase = 'vote' then
      vj := public.olnu_bluff_tally(r);
      v_sec := v_sec || jsonb_build_object('pts', vj->'pts');
      v_phase := 'reveal'; v_step := 0;
      v_pub := v_pub || jsonb_build_object('rk', null, 'slips', vj->'slips', 'slip_n', jsonb_array_length(vj->'slips'), 'best', vj->'best');
    elsif r.phase = 'reveal' then
      if v_step < coalesce((v_pub->>'slip_n')::int, 0) then
        v_step := v_step + 1;
      else
        for v_uk in select jsonb_object_keys(coalesce(r.sec->'pts', '{}'::jsonb)) loop
          update public.party_players set score = score + (r.sec->'pts'->>v_uk)::int where room_id = p_room and user_id = v_uk::uuid;
        end loop;
        v_phase := 'score';
        v_pub := v_pub || jsonb_build_object('pts', (select coalesce(jsonb_agg(p.e || jsonb_build_object('pts', (r.sec->'pts'->>p.id)::int)
            order by (r.sec->'pts'->>p.id)::int desc), '[]'::jsonb)
          from (select x.id, (public.olnu_party_people(p_room, array[x.id::uuid]))->0 as e
                  from jsonb_object_keys(coalesce(r.sec->'pts', '{}'::jsonb)) x(id) where (r.sec->'pts'->>x.id)::int > 0) p where p.e is not null));
        v_sec := v_sec - 'pts';
      end if;
    elsif r.phase = 'score' then
      if r.round >= coalesce((v_pub->>'rounds')::int, 1) then
        v_phase := 'end';
        v_pub := v_pub || jsonb_build_object('rk', null, 'winners', public.olnu_party_finish(p_room, public.olnu_party_top(p_room)));
      else
        v_round := r.round + 1; v_phase := 'write'; v_step := 0;
        v_s := r.sec->'list'->>(v_round - 1);
        v_pub := v_pub || jsonb_build_object('rk', 'ans:' || v_round, 'prompt', split_part(v_s, '|', 2), 't0', public.olnu_bf_ms(),
          'choices', null, 'lucky', null, 'slips', null, 'slip_n', 0, 'best', null, 'pts', null);
        v_sec := v_sec - 'slips' - 'auth' - 'lucky';
      end if;
    end if;
  end if;

  if v_phase is not distinct from r.phase and v_step = r.step and v_round = r.round and v_pub = r.pub then return false; end if;
  update public.party_rooms set phase = v_phase, round = v_round, step = v_step, pub = v_pub, sec = v_sec, v = v + 1, updated_at = now()
   where id = p_room;
  return true;
end; $$;

do $$
declare f text;
begin
  foreach f in array array['olnu_flock_groups(uuid, integer, text, uuid[])', 'olnu_flock_score(uuid, jsonb, jsonb)', 'olnu_flock_merge(uuid, text)',
    'olnu_bluff_check(uuid, text)', 'olnu_bluff_choices(public.party_rooms)', 'olnu_bluff_tally(public.party_rooms)',
    'olnu_bf_start(uuid, text, jsonb, jsonb, jsonb)', 'olnu_bf_next(uuid)', 'olnu_bf_mine(public.party_rooms)', 'olnu_bf_ms()']
  loop
    execute 'revoke all on function public.' || f || ' from public';
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute 'revoke all on function public.' || f || ' from anon, authenticated';
    end if;
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute 'grant execute on function public.' || f || ' to service_role';
    end if;
  end loop;
end $$;

select public.olnu_strip_cr();
