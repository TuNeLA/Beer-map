-- 0562 (lane bimp, I-164 Wave B "best of the best", 18 Dec 2026): Imposter rework + Krogspionen mode (server side).
-- COORDINATOR-RUN, staging first. RUN ORDER: AFTER 0555 / 0557. Findings: ops plan/games/t2/T06-imposter, T17-newgames §4.5,
-- T19-05 (reveal on every phone). Client: docs/js/party-imposter.js + docs/js/party-imposter-words.js.
-- NEW functions only. No shared function is replaced here. The game runs through them only after the coordinator adds the
-- one-line hooks (lane DONE file "Needs coordinator", draft hook file supabase/tests/imposter-0562-hooks.sql) in:
--   olnu_party_start (live md5 of prosrc e52743bacecc5ed378cea5c1c6b672c4) · olnu_party_next (bbab1aee503a1a3f69b32fed81112534)
--   olnu_party_need (d67ab73ca4487831fcc738dbc6aab765) · party_act (5c6ad4f6d317f5da5cf6e37e96958f37)
--   olnu_party_view (460225740b00a77ca3e3396ae102adf7)   (md5 from a local rehearsal DB = base + release files through 0558)
-- Without the hooks nothing changes (the old Imposter keeps running), so this file is safe on its own.
-- The imposter state machine of 0071 olnu_party_next moves into olnu_imp_next (same flow, same pub keys) with these changes:
--   T06-02 vote: the host can only count when ALL players voted or the vote clock (pub.vote_end, 'vsec' s) ran out
--          ('votes_missing'). Any player may send 'timeup' at 0, so a sleeping host phone does not stall the room.
--          A tie = ONE re-vote between the tied players (result.after = 'revote'), then the old rule (imposter wins / next lap).
--   T06-03 the hint to the imposter is OFF unless the host turns it on (opts.hint must be true).
--   T06-09 two imposters need 6 players (with 5 the server deals one).
--   T06-10 points: crew win +2 each, imposter win +3 each (also a steal by a right guess). pub.awards = fun lines on the end
--          screen from public facts only (bluff = the imposter's vote count). Who voted for whom stays secret.
--   T06-11 typed clues (opts.clues = 'type'): the turn player sends act 'clue'; pub.clues = [{k, name, w, c}] in order.
--          A crew clue that holds the secret word is refused ('clue_is_word'); an imposter clue is never checked (no leak).
--   T19-05 staged reveal on every phone: pub.rv = the reveal step, the host moves it with act 'imp' 'step'.
--   T17 Krogspionen (opts.mode = 'krog'): list rows "Place|Role;Role;…". Crew sees the place and an own role
--          (olnu_imp_priv), the spy sees nothing; pub.places = up to 10 options for the spy's guess (the right one is in it).
--   Timers: pub.turn_at + pub.csec (soft clue clock), pub.vote_end (server time).
-- Privacy: every list in pub holds {k, name} items, so olnu_gp_scrub (0557) hides blocked players as before.
-- No drinking words in any text of this file. Additive. Safe to run twice. CR LF safe.
-- Check after the run (expect t, t, t, t, t, t):
--   select to_regprocedure('public.olnu_imp_next(uuid,boolean)') is not null,
--     to_regprocedure('public.olnu_imp_start(uuid,jsonb,uuid[],jsonb,jsonb)') is not null,
--     to_regprocedure('public.olnu_imp_act(uuid,uuid,text,text,boolean)') is not null,
--     to_regprocedure('public.olnu_imp_priv(uuid,uuid)') is not null,
--     not has_function_privilege('authenticated', 'public.olnu_imp_next(uuid,boolean)', 'execute'),
--     not has_function_privilege('anon', 'public.olnu_imp_act(uuid,uuid,text,text,boolean)', 'execute');

-- ---------- start: called by olnu_party_start (hook) after its own imposter branch; returns {pub, sec} ----------
create or replace function public.olnu_imp_start(p_room uuid, p_data jsonb, p_ids uuid[], p_pub jsonb, p_sec jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_opts jsonb := coalesce(p_data->'opts', '{}'::jsonb); v_list jsonb; v_n int; v_i int; v_pick text; v_w text; v_h text;
  v_imp int; v_imps uuid[]; v_mode text; v_typed boolean; v_vs int; v_roles text[]; v_rmap jsonb := '{}'::jsonb;
  v_places jsonb; v_crew uuid[]; v_j int; v_cat text;
begin
  if jsonb_typeof(v_opts) <> 'object' then v_opts := '{}'::jsonb; end if;
  v_mode := case when v_opts->>'mode' = 'krog' then 'krog' else 'word' end;
  v_typed := coalesce(v_opts->>'clues', '') = 'type';
  v_vs := coalesce(nullif(regexp_replace(coalesce(v_opts->>'vsec', ''), '[^0-9]', '', 'g'), '')::int, 60);
  v_vs := least(180, greatest(30, v_vs));
  v_n := coalesce(cardinality(p_ids), 0);
  v_imp := least(2, greatest(1, coalesce((p_pub->>'imp_n')::int, 1)));
  if v_imp = 2 and v_n < 6 then v_imp := 1; end if;                                    -- T06-09
  v_imps := (public.olnu_party_shuffle(p_ids))[1:v_imp];
  v_list := public.olnu_party_list(p_data->'list', 10, 600, 90);
  v_i := floor(random() * jsonb_array_length(v_list))::int;
  v_pick := v_list->>v_i;
  v_w := public.olnu_party_text(split_part(v_pick, '|', 1), 40);
  v_h := public.olnu_party_text(split_part(v_pick, '|', 2), 40);
  if v_w is null then raise exception 'invalid_content'; end if;
  p_sec := coalesce(p_sec, '{}'::jsonb) || jsonb_build_object('word', v_w, 'imps', to_jsonb(v_imps));
  if v_mode = 'krog' then
    -- roles: "Bartendern;Stamgästen;…" (max 12, each max 30 chars); every crew player gets one, in a shuffled order
    select coalesce(array_agg(x.t order by x.o), '{}'::text[]) into v_roles from (
      select public.olnu_party_text(s.r, 30) as t, random() as o from unnest(string_to_array(split_part(v_pick, '|', 2), ';')) as s(r)
    ) x where x.t is not null;
    if cardinality(v_roles) = 0 then v_roles := array['Gäst']; end if;
    v_roles := v_roles[1:12];
    v_crew := coalesce(array(select u from unnest(public.olnu_party_shuffle(p_ids)) u where not (u = any (v_imps))), '{}'::uuid[]);
    for v_j in 1 .. coalesce(cardinality(v_crew), 0) loop
      v_rmap := v_rmap || jsonb_build_object(v_crew[v_j]::text, v_roles[1 + ((v_j - 1) % cardinality(v_roles))]);
    end loop;
    -- the spy's options: the place + up to 9 others, shuffled
    select coalesce(jsonb_agg(z.p order by random()), '[]'::jsonb) into v_places from (
      select v_w as p
      union all
      (select y.p from (select distinct public.olnu_party_text(split_part(e.val, '|', 1), 40) as p
                          from jsonb_array_elements_text(v_list) as e(val)) y
        where y.p is not null and lower(y.p) <> lower(v_w) order by random() limit 9)
    ) z;
    p_sec := p_sec || jsonb_build_object('hint', null, 'roles', v_rmap);
    v_cat := 'Krogspionen';
  else
    p_sec := p_sec || jsonb_build_object('hint', v_h);
    v_places := null;
    v_cat := coalesce(p_pub->>'cat', public.olnu_party_text(v_opts->>'cat', 40));
  end if;
  p_pub := coalesce(p_pub, '{}'::jsonb) || jsonb_build_object('mode', v_mode, 'typed', v_typed, 'clues', '[]'::jsonb,
    'vsec', v_vs, 'csec', case when v_typed then 40 else 20 end, 'imp_n', v_imp,
    'hint', coalesce((v_opts->>'hint')::boolean, false) and v_mode = 'word',            -- T06-03: off unless asked
    'places', v_places, 'cat', v_cat, 'v562', 1);
  return jsonb_build_object('pub', p_pub, 'sec', p_sec);
end; $$;

-- ---------- who must act now (olnu_party_need hook) ----------
create or replace function public.olnu_imp_need(p_room uuid)
returns uuid[] language plpgsql stable security definer set search_path = public as $$
declare r public.party_rooms; v_u uuid;
begin
  select * into r from public.party_rooms where id = p_room;
  if r.id is null then return '{}'::uuid[]; end if;
  if r.phase in ('roles', 'vote') then return public.olnu_party_ids(p_room, 'in'); end if;
  if r.phase = 'guess' and r.sec ? 'guesser' then return array[(r.sec->>'guesser')::uuid]; end if;
  if r.phase = 'clue' and coalesce((r.pub->>'typed')::boolean, false) then
    v_u := public.olnu_party_uid(p_room, r.pub->>'turn_k');
    if v_u is not null then return array[v_u]; end if;
  end if;
  return '{}'::uuid[];
end; $$;

-- ---------- the state machine (olnu_party_next hook: an imposter room returns this) ----------
create or replace function public.olnu_imp_next(p_room uuid, p_force boolean)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  r public.party_rooms;
  v_need uuid[]; v_all boolean := false; v_pub jsonb; v_sec jsonb; v_phase text; v_step int; v_n int; v_vs int;
  v_in uuid[]; v_tg uuid[]; v_t jsonb; v_imps uuid[]; v_out uuid; v_outk text; v_after text; v_win text; v_go text;
  v_il int; v_cl int; v_g text; v_ok boolean; v_fin uuid[]; v_ord jsonb; v_end timestamptz; v_aw jsonb := '[]'::jsonb; v_cy text;
begin
  select * into r from public.party_rooms where id = p_room for update;
  if r.id is null or r.game <> 'imposter' or r.phase in ('lobby', 'end') then return false; end if;
  v_need := public.olnu_imp_need(p_room);
  if cardinality(v_need) > 0 and r.pub->>'rk' is not null then
    select count(distinct i.user_id) >= cardinality(v_need) into v_all from public.party_inputs i
     where i.room_id = p_room and i.game_no = r.game_no and i.rk = r.pub->>'rk' and i.user_id = any (v_need);
  end if;
  if not p_force and not v_all then return false; end if;
  v_pub := r.pub; v_sec := r.sec; v_phase := r.phase; v_step := r.step;
  v_imps := coalesce(array(select x::uuid from jsonb_array_elements_text(r.sec->'imps') x), '{}'::uuid[]);
  v_vs := least(180, greatest(30, coalesce((v_pub->>'vsec')::int, 60)));
  v_cy := coalesce(v_pub->>'cycle', '1');

  if r.phase = 'roles' then
    v_n := jsonb_array_length(v_pub->'order');
    v_phase := 'clue'; v_step := 0;
    v_pub := v_pub || jsonb_build_object('rk', null, 'turn_k', v_pub->'order'->0->>'k', 'turn_name', v_pub->'order'->0->>'name',
      'clue_round', 1, 'turns', v_n * coalesce((v_pub->>'rounds')::int, 2), 'turn_at', now());
  elsif r.phase = 'clue' then
    v_n := greatest(1, jsonb_array_length(v_pub->'order'));
    v_step := v_step + 1;
    if v_step >= coalesce((v_pub->>'turns')::int, v_n) then
      v_phase := 'vote';
      v_pub := v_pub || jsonb_build_object('rk', 'vote:' || v_cy, 'turn_k', null, 'turn_name', null, 'turn_at', null,
        'vote_end', now() + make_interval(secs => v_vs));
    else
      v_pub := v_pub || jsonb_build_object('turn_k', v_pub->'order'->(v_step % v_n)->>'k',
        'turn_name', v_pub->'order'->(v_step % v_n)->>'name', 'clue_round', v_step / v_n + 1, 'turn_at', now());
    end if;
  elsif r.phase = 'vote' then
    if not v_all then
      v_end := (v_pub->>'vote_end')::timestamptz;
      if v_end is null then   -- an old client moved to the vote without a clock: start it now
        update public.party_rooms set pub = pub || jsonb_build_object('vote_end', now() + make_interval(secs => v_vs)), v = v + 1, updated_at = now()
         where id = p_room;
        return true;
      end if;
      if now() < v_end - interval '2 seconds' then raise exception 'votes_missing'; end if;   -- T06-02
    end if;
    v_in := public.olnu_party_ids(p_room, 'in');
    v_tg := v_in;
    if coalesce((v_pub->>'revote')::boolean, false) then
      v_tg := coalesce(array(select public.olnu_party_uid(p_room, t->>'k') from jsonb_array_elements(coalesce(v_pub->'tied', '[]'::jsonb)) t), '{}'::uuid[]);
    end if;
    v_t := public.olnu_party_tally(p_room, r.game_no, r.pub->>'rk', v_in, v_tg);
    if jsonb_array_length(v_t->'top') = 1 then v_outk := v_t->'top'->>0; v_out := public.olnu_party_uid(p_room, v_outk); end if;
    if v_out is null then
      if jsonb_array_length(v_t->'top') > 1 and not coalesce((v_pub->>'revote')::boolean, false) then v_after := 'revote';
      elsif coalesce((v_pub->>'elim')::boolean, false) then v_after := 'clue';
      else v_after := 'end'; v_win := 'imp'; end if;
    else
      update public.party_players set status = 'out', out_round = coalesce((v_pub->>'cycle')::int, 1)
       where room_id = p_room and user_id = v_out;
      if v_out = any (v_imps) then
        v_after := 'guess';
      else
        select count(*) filter (where p.user_id = any (v_imps)), count(*) filter (where not (p.user_id = any (v_imps)))
          into v_il, v_cl from public.party_players p where p.room_id = p_room and p.status = 'in';
        if coalesce((v_pub->>'elim')::boolean, false) and v_il < v_cl then v_after := 'clue'; else v_after := 'end'; v_win := 'imp'; end if;
      end if;
    end if;
    v_phase := 'result';
    v_pub := v_pub || jsonb_build_object('rk', null, 'tally', v_t, 'out_k', v_outk, 'rv', 0, 'vote_end', null,
      'out_name', public.olnu_party_pname(p_room, v_out), 'out_imp', case when v_out is null then null else v_out = any (v_imps) end,
      'after', v_after, 'win', v_win,
      'ties', case when v_after = 'revote' then (select coalesce(jsonb_agg(c.x order by c.x->>'name'), '[]'::jsonb)
                                                  from jsonb_array_elements(v_t->'counts') c(x) where c.x->'k' <@ (v_t->'top'))
                   else null end);
  elsif r.phase = 'result' then
    if v_pub->>'after' = 'revote' then
      v_phase := 'vote';
      v_pub := v_pub || jsonb_build_object('rk', 'vote:' || v_cy || 'b', 'revote', true,
        'tied', (select coalesce(jsonb_agg(jsonb_build_object('k', t->>'k', 'name', t->>'name')), '[]'::jsonb)
                   from jsonb_array_elements(coalesce(v_pub->'ties', '[]'::jsonb)) t),
        'vote_end', now() + make_interval(secs => greatest(30, v_vs / 2)), 'tally', null, 'after', null, 'rv', null, 'win', null);
    elsif v_pub->>'after' = 'guess' then
      v_out := public.olnu_party_uid(p_room, v_pub->>'out_k');
      if v_out is null then v_go := 'end'; v_pub := v_pub || jsonb_build_object('win', 'crew');
      else
        v_phase := 'guess';
        v_sec := v_sec || jsonb_build_object('guesser', v_out);
        v_pub := v_pub || jsonb_build_object('rk', 'guess:' || v_cy, 'guesser_k', v_pub->>'out_k', 'guesser_name', v_pub->>'out_name');
      end if;
    else
      v_go := v_pub->>'after';
    end if;
  elsif r.phase = 'guess' then
    select i.val into v_g from public.party_inputs i
     where i.room_id = p_room and i.game_no = r.game_no and i.rk = r.pub->>'rk' and i.user_id = (r.sec->>'guesser')::uuid;
    v_ok := v_g is not null and public.olnu_party_same_word(v_g, r.sec->>'word');
    select count(*) into v_il from public.party_players p where p.room_id = p_room and p.status = 'in' and p.user_id = any (v_imps);
    if v_ok then v_after := 'end'; v_win := 'imp';
    elsif v_il = 0 or not coalesce((v_pub->>'elim')::boolean, false) then v_after := 'end'; v_win := 'crew';
    else v_after := 'clue'; v_win := null; end if;
    v_phase := 'guessed';
    v_pub := v_pub || jsonb_build_object('rk', null, 'guess', coalesce(v_g, ''), 'guess_ok', v_ok, 'after', v_after, 'win', v_win);
  elsif r.phase = 'guessed' then
    v_go := v_pub->>'after';
  end if;

  if v_go = 'clue' then
    v_in := public.olnu_party_ids(p_room, 'in');
    v_ord := public.olnu_party_people(p_room, v_in);
    v_phase := 'clue'; v_step := 0;
    v_pub := v_pub || jsonb_build_object('cycle', coalesce((v_pub->>'cycle')::int, 1) + 1, 'order', v_ord,
      'turns', cardinality(v_in), 'clue_round', 1, 'turn_k', v_ord->0->>'k', 'turn_name', v_ord->0->>'name', 'turn_at', now(),
      'rk', null, 'tally', null, 'after', null, 'out_k', null, 'out_name', null, 'out_imp', null, 'guess', null, 'guess_ok', null,
      'revote', null, 'tied', null, 'ties', null, 'rv', null, 'vote_end', null);
  elsif v_go = 'end' then
    v_win := coalesce(v_pub->>'win', 'crew');
    if v_win = 'imp' then   -- T06-10: imposter win +3 (also a steal by a right guess)
      v_fin := v_imps;
      update public.party_players set score = score + 3 where room_id = p_room and user_id = any (v_imps) and status <> 'left';
      select coalesce(jsonb_agg(jsonb_build_object('t', case when coalesce((v_pub->>'guess_ok')::boolean, false) then 'steal' else 'bluff' end,
               'k', p.k, 'name', p.name,
               'n', coalesce((select (c->>'n')::int from jsonb_array_elements(coalesce(v_pub->'tally'->'counts', '[]'::jsonb)) c where c->>'k' = p.k), 0))), '[]'::jsonb)
        into v_aw from public.party_players p where p.room_id = p_room and p.user_id = any (v_imps) and p.status <> 'left';
    else                    -- crew win +2 each
      v_fin := coalesce(array(select p.user_id from public.party_players p where p.room_id = p_room and p.in_game
                                and p.status <> 'left' and not (p.user_id = any (v_imps))), '{}'::uuid[]);
      update public.party_players set score = score + 2 where room_id = p_room and user_id = any (v_fin);
      v_aw := jsonb_build_array(jsonb_build_object('t', 'crew', 'n', cardinality(v_fin)));
    end if;
    v_phase := 'end';
    v_pub := v_pub || jsonb_build_object('rk', null, 'win', v_win, 'word', r.sec->>'word',
      'hint_word', case when coalesce((v_pub->>'hint')::boolean, false) then r.sec->>'hint' else null end,
      'imps', public.olnu_party_people(p_room, v_imps), 'awards', v_aw, 'winners', public.olnu_party_finish(p_room, v_fin),
      'vote_end', null, 'turn_at', null);
  end if;

  if v_phase is not distinct from r.phase and v_step = r.step and v_pub = r.pub then return false; end if;
  update public.party_rooms set phase = v_phase, step = v_step, pub = v_pub, sec = v_sec, v = v + 1, updated_at = now()
   where id = p_room;
  return true;
end; $$;

-- ---------- new acts (party_act hook): 'clue' = a typed clue; 'imp' + p_val tovote | step | timeup ----------
-- party_act has checked the room, the membership (0557) and the seat, and holds the room row lock. p_can = host rights.
create or replace function public.olnu_imp_act(p_room uuid, p_uid uuid, p_act text, p_val text, p_can boolean)
returns void language plpgsql security definer set search_path = public as $$
declare r public.party_rooms; me public.party_players; v_w text; v_imps uuid[]; v_vs int;
begin
  select * into r from public.party_rooms where id = p_room for update;
  select * into me from public.party_players where room_id = p_room and user_id = p_uid;
  if r.id is null or r.game <> 'imposter' or me.user_id is null or me.status = 'left' then raise exception 'not_now'; end if;
  v_vs := least(180, greatest(30, coalesce((r.pub->>'vsec')::int, 60)));
  if p_act = 'clue' then
    if r.phase <> 'clue' or not coalesce((r.pub->>'typed')::boolean, false) or me.k is distinct from r.pub->>'turn_k' or me.status <> 'in' then
      raise exception 'not_your_turn';
    end if;
    v_w := public.olnu_party_text(p_val, 30);
    if v_w is null then raise exception 'invalid_answer'; end if;
    v_imps := coalesce(array(select x::uuid from jsonb_array_elements_text(r.sec->'imps') x), '{}'::uuid[]);
    -- a crew clue may not give the word away; an imposter clue is never checked (an error would tell him the word)
    if not (p_uid = any (v_imps)) and (public.olnu_party_same_word(v_w, r.sec->>'word')
        or position(public.olnu_party_norm(r.sec->>'word') in public.olnu_party_norm(v_w)) > 0) then
      raise exception 'clue_is_word';
    end if;
    update public.party_rooms set pub = pub || jsonb_build_object('clues', coalesce(pub->'clues', '[]'::jsonb)
             || jsonb_build_array(jsonb_build_object('k', me.k, 'name', me.name, 'w', v_w, 'c', coalesce((pub->>'cycle')::int, 1)))),
           v = v + 1, updated_at = now()
     where id = p_room;
    perform public.olnu_imp_next(p_room, true);
  elsif p_act = 'imp' and p_val = 'tovote' then
    if not p_can then raise exception 'not_host'; end if;
    if r.phase <> 'clue' then raise exception 'not_now'; end if;
    update public.party_rooms set phase = 'vote', v = v + 1, updated_at = now(),
           pub = pub || jsonb_build_object('rk', 'vote:' || coalesce(pub->>'cycle', '1'), 'turn_k', null, 'turn_name', null, 'turn_at', null,
                                           'vote_end', now() + make_interval(secs => v_vs))
     where id = p_room;
  elsif p_act = 'imp' and p_val = 'step' then
    if not p_can then raise exception 'not_host'; end if;
    if r.phase <> 'result' then raise exception 'not_now'; end if;
    update public.party_rooms set pub = pub || jsonb_build_object('rv', least(3, coalesce((pub->>'rv')::int, 0) + 1)), v = v + 1, updated_at = now()
     where id = p_room;
  elsif p_act = 'imp' and p_val = 'timeup' then
    -- any player: the vote clock ran out → count (no-op when it is not time, or already counted)
    if r.phase = 'vote' and r.pub->>'vote_end' is not null and now() >= (r.pub->>'vote_end')::timestamptz - interval '2 seconds' then
      perform public.olnu_imp_next(p_room, true);
    end if;
  else
    raise exception 'invalid_act';
  end if;
end; $$;

-- ---------- private part of the view (olnu_party_view hook): the Krogspionen role of a crew player ----------
create or replace function public.olnu_imp_priv(p_room uuid, p_uid uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r public.party_rooms;
begin
  select * into r from public.party_rooms where id = p_room;
  if r.id is null or r.game <> 'imposter' or r.phase in ('lobby', 'end') then return '{}'::jsonb; end if;
  if r.pub->>'mode' = 'krog' and r.sec->'roles' ? p_uid::text then
    return jsonb_build_object('role', r.sec->'roles'->>p_uid::text);
  end if;
  return '{}'::jsonb;
end; $$;

do $g$
declare f text;
begin
  foreach f in array array['olnu_imp_start(uuid,jsonb,uuid[],jsonb,jsonb)', 'olnu_imp_need(uuid)', 'olnu_imp_next(uuid,boolean)',
      'olnu_imp_act(uuid,uuid,text,text,boolean)', 'olnu_imp_priv(uuid,uuid)'] loop
    execute 'revoke all on function public.' || f || ' from public';
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute 'revoke all on function public.' || f || ' from anon, authenticated';
    end if;
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute 'grant execute on function public.' || f || ' to service_role';
    end if;
  end loop;
end $g$;

select public.olnu_strip_cr();
