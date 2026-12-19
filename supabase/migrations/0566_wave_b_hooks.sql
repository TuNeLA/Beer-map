-- 0566 Wave B hooks (I-164, coordinator file). The shared game functions with the one-line hooks of the Wave B lanes.
-- Base = the LIVE definitions (md5 of prosrc checked 19 Dec 2026 against live: olnu_party_next bbab1aee…, olnu_party_start
-- e52743ba…, party_act 5c6ad4f6…). Each hook line ends with a "-- <lane> <sql no.>" note. Other lanes add their hooks here.
-- Apply AFTER the lane files (0559-0565). Additive: create or replace keeps grants, owner, security definer and search_path.
-- Hooks: bflock 0564 (H1 olnu_party_next, H2 olnu_party_start, H3 + H4 party_act); bgissa 0561 (olnu_spel_close); bradar 0563 (olnu_party_next); bimp 0562 (olnu_party_start, olnu_party_next, olnu_party_need, party_act, olnu_party_view); bkort 0560 (olnu_spel_round).
CREATE OR REPLACE FUNCTION public.olnu_party_next(p_room uuid, p_force boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r public.party_rooms;
  v_need uuid[]; v_all boolean := false; v_pub jsonb; v_sec jsonb; v_phase text; v_round int; v_step int;
  v_in uuid[]; v_t jsonb; v_imps uuid[]; v_out uuid; v_outk text; v_after text; v_win text; v_n int; v_go text;
  v_il int; v_cl int; v_g text; v_ok boolean; v_x record; v_slips jsonb; v_auth jsonb; v_s text; v_nm text;
  v_fin uuid[]; v_jury uuid[]; v_w uuid; v_max int; v_list jsonb; v_tg int; v_d int; v_p int; v_arr jsonb;
  v_sum int; v_cnt int; v_cow uuid; v_ord jsonb;
begin
  if (select x.game from public.party_rooms x where x.id = p_room) = 'imposter' then return public.olnu_imp_next(p_room, p_force); end if;   -- bimp 0562
  select * into r from public.party_rooms where id = p_room for update;
  if r.id is null or r.phase in ('lobby', 'end') then return false; end if;
  v_need := public.olnu_party_need(p_room);
  if cardinality(v_need) > 0 then
    select count(distinct i.user_id) >= cardinality(v_need) into v_all from public.party_inputs i
     where i.room_id = p_room and i.game_no = r.game_no and i.rk = r.pub->>'rk' and i.user_id = any (v_need);
  end if;
  if not p_force and not v_all then return false; end if;
  if r.game = 'vagen' then return public.olnu_vagen_next(p_room); end if;   -- bradar 0563
  v_pub := r.pub; v_sec := r.sec; v_phase := r.phase; v_round := r.round; v_step := r.step;
  if public.olnu_bf_mine(r) then return public.olnu_bf_next(p_room); end if;   -- bflock 0564

  if r.game = 'imposter' then
    v_imps := coalesce(array(select x::uuid from jsonb_array_elements_text(r.sec->'imps') x), '{}'::uuid[]);
    if r.phase = 'roles' then
      v_n := jsonb_array_length(v_pub->'order');
      v_phase := 'clue'; v_step := 0;
      v_pub := v_pub || jsonb_build_object('rk', null, 'turn_k', v_pub->'order'->0->>'k', 'turn_name', v_pub->'order'->0->>'name',
        'clue_round', 1, 'turns', v_n * coalesce((v_pub->>'rounds')::int, 2));
    elsif r.phase = 'clue' then
      v_n := greatest(1, jsonb_array_length(v_pub->'order'));
      v_step := v_step + 1;
      if v_step >= coalesce((v_pub->>'turns')::int, v_n) then
        v_phase := 'vote';
        v_pub := v_pub || jsonb_build_object('rk', 'vote:' || coalesce(v_pub->>'cycle', '1'), 'turn_k', null, 'turn_name', null);
      else
        v_pub := v_pub || jsonb_build_object('turn_k', v_pub->'order'->(v_step % v_n)->>'k',
          'turn_name', v_pub->'order'->(v_step % v_n)->>'name', 'clue_round', v_step / v_n + 1);
      end if;
    elsif r.phase = 'vote' then
      v_in := public.olnu_party_ids(p_room, 'in');
      v_t := public.olnu_party_tally(p_room, r.game_no, r.pub->>'rk', v_in, v_in);
      if jsonb_array_length(v_t->'top') = 1 then v_outk := v_t->'top'->>0; v_out := public.olnu_party_uid(p_room, v_outk); end if;
      if v_out is null then
        if coalesce((v_pub->>'elim')::boolean, false) then v_after := 'clue'; else v_after := 'end'; v_win := 'imp'; end if;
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
      v_pub := v_pub || jsonb_build_object('rk', null, 'tally', v_t, 'out_k', v_outk,
        'out_name', public.olnu_party_pname(p_room, v_out), 'out_imp', case when v_out is null then null else v_out = any (v_imps) end,
        'after', v_after, 'win', v_win);
    elsif r.phase = 'result' then
      if v_pub->>'after' = 'guess' then
        v_out := public.olnu_party_uid(p_room, v_pub->>'out_k');
        if v_out is null then v_go := 'end'; v_pub := v_pub || jsonb_build_object('win', 'crew');
        else
          v_phase := 'guess';
          v_sec := v_sec || jsonb_build_object('guesser', v_out);
          v_pub := v_pub || jsonb_build_object('rk', 'guess:' || coalesce(v_pub->>'cycle', '1'), 'guesser_k', v_pub->>'out_k',
            'guesser_name', v_pub->>'out_name');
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
        'turns', cardinality(v_in), 'clue_round', 1, 'turn_k', v_ord->0->>'k', 'turn_name', v_ord->0->>'name',
        'rk', null, 'tally', null, 'after', null, 'out_k', null, 'out_name', null, 'out_imp', null, 'guess', null, 'guess_ok', null);
    elsif v_go = 'end' then
      v_win := coalesce(v_pub->>'win', 'crew');
      if v_win = 'imp' then
        v_fin := v_imps;
        update public.party_players set score = score + 2 where room_id = p_room and user_id = any (v_imps);
      else
        v_fin := coalesce(array(select p.user_id from public.party_players p where p.room_id = p_room and p.in_game
                                  and p.status <> 'left' and not (p.user_id = any (v_imps))), '{}'::uuid[]);
        update public.party_players set score = score + 1 where room_id = p_room and user_id = any (v_fin);
      end if;
      v_phase := 'end';
      v_pub := v_pub || jsonb_build_object('rk', null, 'win', v_win, 'word', r.sec->>'word', 'hint_word', r.sec->>'hint',
        'imps', public.olnu_party_people(p_room, v_imps), 'winners', public.olnu_party_finish(p_room, v_fin));
    end if;

  elsif r.game = 'survivor' then
    if r.phase = 'challenge' then
      v_phase := 'vote';
      v_pub := v_pub || jsonb_build_object('rk', 'vote:' || r.round);
    elsif r.phase = 'vote' then
      v_in := public.olnu_party_ids(p_room, 'in');
      v_t := public.olnu_party_tally(p_room, r.game_no, r.pub->>'rk', v_in, v_in);
      if jsonb_array_length(v_t->'top') >= 1 then
        v_outk := v_t->'top'->>(floor(random() * jsonb_array_length(v_t->'top')))::int;
        v_out := public.olnu_party_uid(p_room, v_outk);
      end if;
      if v_out is null and cardinality(v_in) > 0 then
        v_out := v_in[1 + floor(random() * cardinality(v_in))::int]; v_outk := public.olnu_party_k(p_room, v_out);
      end if;
      update public.party_players set status = 'out', out_round = r.round where room_id = p_room and user_id = v_out;
      select count(*) into v_n from public.party_players p where p.room_id = p_room and p.status = 'in';
      v_phase := 'result';
      v_pub := v_pub || jsonb_build_object('rk', null, 'tally', v_t, 'out_k', v_outk, 'out_name', public.olnu_party_pname(p_room, v_out),
        'tie', jsonb_array_length(v_t->'top') <> 1, 'after', case when v_n <= 2 then 'final' else 'challenge' end);
    elsif r.phase = 'result' then
      select count(*) into v_n from public.party_players p where p.room_id = p_room and p.status = 'in';
      if v_n <= 2 then
        v_fin := public.olnu_party_ids(p_room, 'in');
        v_phase := 'final';
        v_pub := v_pub || jsonb_build_object('rk', 'jury', 'finalists', public.olnu_party_people(p_room, v_fin), 'tally', null);
      else
        v_round := r.round + 1;
        v_list := r.sec->'list';
        v_phase := 'challenge';
        v_pub := v_pub || jsonb_build_object('rk', null, 'tally', null, 'out_k', null, 'out_name', null,
          'prompt', v_list->>((v_round - 1) % greatest(1, jsonb_array_length(v_list))));
      end if;
    elsif r.phase = 'final' then
      v_fin := public.olnu_party_ids(p_room, 'in');
      v_jury := public.olnu_party_need(p_room);
      v_t := public.olnu_party_tally(p_room, r.game_no, 'jury', v_jury, v_fin);
      if jsonb_array_length(v_t->'top') >= 1 then
        v_w := public.olnu_party_uid(p_room, v_t->'top'->>(floor(random() * jsonb_array_length(v_t->'top')))::int);
      end if;
      if v_w is null and cardinality(v_fin) > 0 then v_w := v_fin[1 + floor(random() * cardinality(v_fin))::int]; end if;
      update public.party_players set score = score + case when user_id = v_w then 3 else 1 end
       where room_id = p_room and user_id = any (v_fin);
      v_phase := 'end';
      v_pub := v_pub || jsonb_build_object('rk', null, 'tally', v_t, 'tie', jsonb_array_length(v_t->'top') <> 1,
        'winner_k', public.olnu_party_k(p_room, v_w), 'winners', public.olnu_party_finish(p_room, array[v_w]));
    end if;

  elsif r.game = 'hatten' then
    if r.phase = 'write' then
      v_in := public.olnu_party_ids(p_room, 'in');
      v_slips := '[]'::jsonb; v_auth := '[]'::jsonb;
      for v_x in select i.user_id, i.val from public.party_inputs i
                  where i.room_id = p_room and i.game_no = r.game_no and i.rk = r.pub->>'rk' and i.user_id = any (v_in)
                  order by random() loop
        if v_pub->>'pk' = 'w' then
          select p.name into v_nm from public.party_players p where p.room_id = p_room and p.k = v_x.val and p.status <> 'left';
          if v_nm is null then continue; end if;
          v_slips := v_slips || jsonb_build_array(jsonb_build_object('t', v_nm, 'tk', v_x.val));
        else
          v_slips := v_slips || jsonb_build_array(jsonb_build_object('t', v_x.val));
        end if;
        v_auth := v_auth || to_jsonb(v_x.user_id::text);
      end loop;
      v_sec := v_sec || jsonb_build_object('slips', v_slips, 'auth', v_auth);
      v_phase := 'reveal'; v_step := 0;
      v_pub := v_pub || jsonb_build_object('rk', null, 'slips', v_slips, 'slip_n', jsonb_array_length(v_slips), 'counts', null, 'best', null);
    elsif r.phase = 'reveal' then
      if v_step < coalesce((v_pub->>'slip_n')::int, 0) then
        v_step := v_step + 1;
      elsif v_pub->>'pk' = 'w' then
        select coalesce(jsonb_agg(jsonb_build_object('k', c.tk, 'name', c.t, 'n', c.n) order by c.n desc, c.t), '[]'::jsonb), max(c.n)
          into v_arr, v_max
          from (select s->>'tk' as tk, s->>'t' as t, count(*)::int as n from jsonb_array_elements(v_pub->'slips') s group by 1, 2) c;
        update public.party_players p set score = p.score + 1
          from jsonb_array_elements(r.sec->'slips') with ordinality as s(x, i)
         where p.room_id = p_room and p.user_id = (r.sec->'auth'->>(s.i::int - 1))::uuid
           and (select count(*) from jsonb_array_elements(r.sec->'slips') s2 where s2->>'tk' = s.x->>'tk') = v_max;
        v_phase := 'score';
        v_pub := v_pub || jsonb_build_object('counts', v_arr,
          'top', coalesce((select jsonb_agg(e) from jsonb_array_elements(v_arr) e where (e->>'n')::int = v_max), '[]'::jsonb));
      else
        v_phase := 'vote';
        v_pub := v_pub || jsonb_build_object('rk', 'best:' || r.round);
      end if;
    elsif r.phase = 'vote' then
      v_in := public.olnu_party_ids(p_room, 'in');
      v_slips := '[]'::jsonb;
      for v_x in select s.x, (s.i - 1)::int as idx from jsonb_array_elements(r.sec->'slips') with ordinality as s(x, i) order by s.i loop
        select count(*) into v_n from public.party_inputs i
         where i.room_id = p_room and i.game_no = r.game_no and i.rk = r.pub->>'rk' and i.user_id = any (v_in) and i.val = v_x.idx::text;
        v_w := (r.sec->'auth'->>v_x.idx)::uuid;
        update public.party_players set score = score + v_n where room_id = p_room and user_id = v_w;
        v_slips := v_slips || jsonb_build_array(v_x.x || jsonb_build_object('n', v_n, 'by', public.olnu_party_pname(p_room, v_w),
          'by_k', public.olnu_party_k(p_room, v_w)));
      end loop;
      v_phase := 'score';
      v_pub := v_pub || jsonb_build_object('rk', null, 'best',
        coalesce((select jsonb_agg(e order by (e->>'n')::int desc) from jsonb_array_elements(v_slips) e), '[]'::jsonb));
    elsif r.phase = 'score' then
      if r.round >= coalesce((v_pub->>'rounds')::int, 1) then
        v_go := 'end';
      else
        v_round := r.round + 1;
        v_s := r.sec->'list'->>(v_round - 1);
        v_phase := 'write'; v_step := 0;
        v_pub := v_pub || jsonb_build_object('rk', 'ans:' || v_round, 'pk', case when v_s like 'w|%' then 'w' else 't' end,
          'prompt', case when v_s ~ '^[wt]\|' then substr(v_s, 3) else v_s end, 'slips', null, 'slip_n', 0, 'counts', null, 'top', null, 'best', null);
      end if;
    end if;
    if v_go = 'end' then
      v_phase := 'end';
      v_pub := v_pub || jsonb_build_object('rk', null, 'winners', public.olnu_party_finish(p_room, public.olnu_party_top(p_room)));
    end if;

  elsif r.game = 'flocken' then
    if r.phase = 'write' then
      v_in := public.olnu_party_ids(p_room, 'in');
      v_arr := '[]'::jsonb; v_max := 0; v_cnt := 0;
      for v_x in select public.olnu_party_norm(i.val) as nk, min(i.val) as a, array_agg(i.user_id order by i.created_at) as ids, count(*)::int as n
                   from public.party_inputs i
                  where i.room_id = p_room and i.game_no = r.game_no and i.rk = r.pub->>'rk' and i.user_id = any (v_in)
                  group by 1 order by count(*) desc, min(i.created_at) loop
        v_arr := v_arr || jsonb_build_array(jsonb_build_object('a', v_x.a, 'n', v_x.n, 'who', public.olnu_party_people(p_room, v_x.ids)));
        if v_x.n > v_max then v_max := v_x.n; end if;
      end loop;
      select count(*) into v_cnt from jsonb_array_elements(v_arr) e where (e->>'n')::int = v_max;
      v_pub := v_pub || jsonb_build_object('herd', null, 'cow_k', null, 'cow_new', false);
      if v_max >= 2 and v_cnt = 1 then
        update public.party_players p set score = p.score + 1
          from jsonb_array_elements(v_arr->0->'who') w where p.room_id = p_room and p.k = w->>'k';
        v_pub := v_pub || jsonb_build_object('herd', 0);
      end if;
      select count(*) into v_cnt from jsonb_array_elements(v_arr) e where (e->>'n')::int = 1;
      if v_cnt = 1 and jsonb_array_length(v_arr) >= 2 then
        select e->'who'->0->>'k' into v_s from jsonb_array_elements(v_arr) e where (e->>'n')::int = 1;
        v_cow := public.olnu_party_uid(p_room, v_s);
        v_sec := v_sec || jsonb_build_object('cow', v_cow);
        v_pub := v_pub || jsonb_build_object('cow_k', v_s, 'cow_name', public.olnu_party_pname(p_room, v_cow), 'cow_new', true);
      end if;
      v_phase := 'score';
      v_pub := v_pub || jsonb_build_object('rk', null, 'groups', v_arr);
    elsif r.phase = 'score' then
      if r.round >= coalesce((v_pub->>'rounds')::int, 1) then
        v_phase := 'end';
        v_pub := v_pub || jsonb_build_object('rk', null,
          'winners', public.olnu_party_finish(p_room, public.olnu_party_top(p_room, (r.sec->>'cow')::uuid)));
      else
        v_round := r.round + 1;
        v_phase := 'write';
        v_pub := v_pub || jsonb_build_object('rk', 'ans:' || v_round, 'prompt', r.sec->'list'->>(v_round - 1), 'groups', null, 'herd', null, 'cow_new', false);
      end if;
    end if;

  elsif r.game = 'vagen' then
    if r.phase = 'clue' then
      v_phase := 'guess';
      v_pub := v_pub || jsonb_build_object('rk', 'slide:' || r.round);
    elsif r.phase = 'guess' then
      v_tg := coalesce((r.sec->>'target')::int, 50);
      v_arr := '[]'::jsonb; v_sum := 0; v_cnt := 0;
      for v_x in select i.user_id, least(100, greatest(0, i.val::int)) as val from public.party_inputs i
                  where i.room_id = p_room and i.game_no = r.game_no and i.rk = r.pub->>'rk'
                    and i.user_id = any (public.olnu_party_need(p_room)) order by abs(i.val::int - v_tg) loop
        v_d := abs(v_x.val - v_tg);
        v_p := case when v_d <= 4 then 4 when v_d <= 9 then 3 when v_d <= 16 then 2 when v_d <= 25 then 1 else 0 end;
        v_sum := v_sum + v_p; v_cnt := v_cnt + 1;
        update public.party_players set score = score + v_p where room_id = p_room and user_id = v_x.user_id;
        v_arr := v_arr || jsonb_build_array(jsonb_build_object('k', public.olnu_party_k(p_room, v_x.user_id),
          'name', public.olnu_party_pname(p_room, v_x.user_id), 'val', v_x.val, 'pts', v_p));
      end loop;
      v_p := case when v_cnt > 0 then round(v_sum::numeric / v_cnt)::int else 0 end;
      update public.party_players set score = score + v_p where room_id = p_room and k = v_pub->>'psy_k';
      v_phase := 'score';
      v_pub := v_pub || jsonb_build_object('rk', null, 'target', v_tg, 'guesses', v_arr, 'psy_pts', v_p);
    elsif r.phase = 'score' then
      if r.round >= coalesce((v_pub->>'rounds')::int, 1) then
        v_phase := 'end';
        v_pub := v_pub || jsonb_build_object('rk', null, 'winners', public.olnu_party_finish(p_room, public.olnu_party_top(p_room)));
      else
        v_round := r.round + 1;
        v_list := r.sec->'list';
        select e into v_arr from jsonb_array_elements(v_pub->'order') with ordinality as o(e, i)
         where exists (select 1 from public.party_players p where p.room_id = p_room and p.k = o.e->>'k' and p.status = 'in')
         order by ((o.i - 1) - ((v_round - 1) % greatest(1, jsonb_array_length(v_pub->'order'))) + 100) % 100 limit 1;
        v_s := v_list->>((v_round - 1) % greatest(1, jsonb_array_length(v_list)));
        v_sec := v_sec || jsonb_build_object('target', 5 + floor(random() * 91)::int);
        v_phase := 'clue';
        v_pub := v_pub || jsonb_build_object('rk', null, 'psy_k', v_arr->>'k', 'psy_name', v_arr->>'name', 'target', null, 'guesses', null,
          'scale', jsonb_build_array(split_part(v_s, '|', 1), coalesce(nullif(split_part(v_s, '|', 2), ''), '?')));
      end if;
    end if;
  end if;

  if v_phase is not distinct from r.phase and v_step = r.step and v_round = r.round and v_pub = r.pub then
    return false;
  end if;
  update public.party_rooms set phase = v_phase, round = v_round, step = v_step, pub = v_pub, sec = v_sec,
         v = v + 1, updated_at = now()
   where id = p_room;
  return true;
end; $function$;

CREATE OR REPLACE FUNCTION public.olnu_party_start(p_room uuid, p_data jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r public.party_rooms;
  v_game text; v_opts jsonb; v_tv boolean; v_ids uuid[]; v_n int; v_list jsonb; v_pub jsonb; v_sec jsonb;
  v_phase text; v_pick text; v_w text; v_h text; v_imp int; v_rounds int; v_imps uuid[]; v_s text;
begin
  select * into r from public.party_rooms where id = p_room for update;
  if r.phase not in ('lobby', 'end') then raise exception 'not_now'; end if;
  v_game := coalesce(nullif(p_data->>'game', ''), r.game);
  if v_game not in ('imposter', 'survivor', 'hatten', 'flocken', 'vagen') then raise exception 'invalid_game'; end if;
  v_opts := coalesce(p_data->'opts', '{}'::jsonb);
  if jsonb_typeof(v_opts) <> 'object' then v_opts := '{}'::jsonb; end if;
  v_tv := coalesce((v_opts->>'tv')::boolean, false);

  update public.party_players p
     set status = case when p.status = 'left' then 'left' when p.is_host and v_tv then 'tv' else 'in' end,
         score = 0, out_round = null, in_game = false
   where p.room_id = p_room;
  v_ids := public.olnu_party_shuffle(public.olnu_party_ids(p_room, 'in'));
  v_n := cardinality(v_ids);
  if v_n < 3 then raise exception 'too_few'; end if;
  update public.party_players p set in_game = true, ord = x.i
    from unnest(v_ids) with ordinality as x(id, i) where p.room_id = p_room and p.user_id = x.id;

  if v_game = 'imposter' then
    v_imp := least(2, greatest(1, coalesce((v_opts->>'imp')::int, 1)));
    if v_imp = 2 and v_n < 5 and to_regprocedure('public.olnu_imp_start(uuid,jsonb,uuid[],jsonb,jsonb)') is null then raise exception 'too_few'; end if;   -- bimp 0562: olnu_imp_start deals 1 imposter under 6
    v_rounds := least(3, greatest(1, coalesce((v_opts->>'rounds')::int, 2)));
    v_list := public.olnu_party_list(p_data->'list', 10, 600, 90);
    v_pick := v_list->>(floor(random() * jsonb_array_length(v_list)))::int;
    v_w := public.olnu_party_text(split_part(v_pick, '|', 1), 40);
    v_h := public.olnu_party_text(split_part(v_pick, '|', 2), 40);
    if v_w is null then raise exception 'invalid_content'; end if;
    v_imps := (public.olnu_party_shuffle(v_ids))[1:v_imp];
    v_sec := jsonb_build_object('word', v_w, 'hint', v_h, 'imps', to_jsonb(v_imps));
    v_pub := jsonb_build_object('rk', 'ready', 'cat', public.olnu_party_text(v_opts->>'cat', 40),
      'emo', public.olnu_party_text(v_opts->>'emo', 8), 'order', public.olnu_party_people(p_room, v_ids),
      'imp_n', v_imp, 'rounds', v_rounds, 'elim', coalesce((v_opts->>'elim')::boolean, false),
      'hint', coalesce((v_opts->>'hint')::boolean, true), 'cycle', 1);
    v_phase := 'roles';
  elsif v_game = 'survivor' then
    v_list := public.olnu_party_list(p_data->'list', 3, 60, 160);
    v_sec := jsonb_build_object('list', v_list);
    v_pub := jsonb_build_object('rk', null, 'prompt', v_list->>0, 'order', public.olnu_party_people(p_room, v_ids));
    v_phase := 'challenge';
  elsif v_game = 'hatten' then
    v_list := public.olnu_party_list(p_data->'list', 3, 15, 160);
    v_sec := jsonb_build_object('list', v_list);
    v_s := v_list->>0;
    v_pub := jsonb_build_object('rk', 'ans:1', 'rounds', jsonb_array_length(v_list),
      'pk', case when v_s like 'w|%' then 'w' else 't' end,
      'prompt', case when v_s ~ '^[wt]\|' then substr(v_s, 3) else v_s end);
    v_phase := 'write';
  elsif v_game = 'flocken' then
    v_list := public.olnu_party_list(p_data->'list', 3, 15, 160);
    v_sec := jsonb_build_object('list', v_list);
    v_pub := jsonb_build_object('rk', 'ans:1', 'rounds', jsonb_array_length(v_list), 'prompt', v_list->>0);
    v_phase := 'write';
  else
    v_list := public.olnu_party_list(p_data->'list', 3, 40, 90);
    v_rounds := least(jsonb_array_length(v_list), 12, greatest(3, coalesce((v_opts->>'rounds')::int, v_n)));
    v_sec := jsonb_build_object('list', v_list, 'target', 5 + floor(random() * 91)::int);
    v_s := v_list->>0;
    v_pub := jsonb_build_object('rk', null, 'rounds', v_rounds, 'order', public.olnu_party_people(p_room, v_ids),
      'psy_k', public.olnu_party_k(p_room, v_ids[1]), 'psy_name', public.olnu_party_pname(p_room, v_ids[1]),
      'scale', jsonb_build_array(split_part(v_s, '|', 1), coalesce(nullif(split_part(v_s, '|', 2), ''), '?')));
    v_phase := 'clue';
  end if;

  if v_game in ('flocken', 'hatten') then select x.pub, x.sec into v_pub, v_sec from public.olnu_bf_start(p_room, v_game, p_data, v_pub, v_sec) x; end if;   -- bflock 0564
  if v_game = 'imposter' then v_list := public.olnu_imp_start(p_room, p_data, v_ids, v_pub, v_sec); v_pub := v_list->'pub'; v_sec := v_list->'sec'; end if;   -- bimp 0562
  update public.party_rooms set game = v_game, opts = v_opts, phase = v_phase, round = 1, step = 0, game_no = r.game_no + 1,
         pub = v_pub, sec = v_sec, started_at = now(), v = r.v + 1, updated_at = now()
   where id = p_room;
end; $function$;

CREATE OR REPLACE FUNCTION public.party_act(p_room uuid, p_act text, p_val text DEFAULT NULL::text, p_data jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := public.olnu_uid(); r public.party_rooms; me public.party_players; h public.party_players;
  v_can boolean; v_need uuid[]; v_val text; v_t uuid; v_n int; v_new uuid; v_fin jsonb;
begin
  if not public.olnu_party_lim(v_uid, 'act', 150, interval '1 minute') then raise exception 'slow_down'; end if;
  select * into r from public.party_rooms where id = p_room for update;
  if r.id is null then raise exception 'room_not_found'; end if;
  if not public.olnu_gp_member(r.group_id, v_uid) then raise exception 'not_in_room'; end if;   -- a1p0557 T14-07
  if public.olnu_gp_gone_party(p_room) then select * into r from public.party_rooms where id = p_room; end if;
  select * into me from public.party_players where room_id = p_room and user_id = v_uid;
  if me.user_id is null or me.status = 'left' then raise exception 'not_in_room'; end if;
  if r.closed or r.expires_at <= now() then raise exception 'room_closed'; end if;
  select * into h from public.party_players where room_id = p_room and user_id = r.host;
  v_can := me.is_host or h.user_id is null or h.status = 'left' or h.seen_at < now() - public.olnu_party_grace(r.phase);   /*gm0555*/
  update public.party_players set seen_at = now() where room_id = p_room and user_id = v_uid;

  if p_act in ('start', 'next', 'tovote', 'accept', 'all', 'lobby', 'game', 'kick', 'let', 'deny', 'abort') and not v_can then raise exception 'not_host'; end if;

  if p_act = 'start' then
    perform public.olnu_party_maxok(p_room, coalesce(p_data, '{}'::jsonb));
    perform public.olnu_party_start(p_room, coalesce(p_data, '{}'::jsonb));
  elsif p_act = 'next' then
    perform public.olnu_party_next(p_room, true);
  elsif p_act = 'tovote' then
    if r.game <> 'imposter' or r.phase <> 'clue' then raise exception 'not_now'; end if;
    update public.party_rooms set phase = 'vote', v = v + 1, updated_at = now(),
           pub = pub || jsonb_build_object('rk', 'vote:' || coalesce(pub->>'cycle', '1'), 'turn_k', null, 'turn_name', null)
     where id = p_room;
  elsif p_act = 'accept' then
    if r.game <> 'imposter' or r.phase <> 'guessed' or coalesce((r.pub->>'guess_ok')::boolean, false)
       or coalesce(r.pub->>'guess', '') = '' then raise exception 'not_now'; end if;
    update public.party_rooms set v = v + 1, updated_at = now(),
           pub = pub || jsonb_build_object('guess_ok', true, 'accepted', true, 'after', 'end', 'win', 'imp')
     where id = p_room;
  elsif p_act = 'all' then
    if r.game <> 'hatten' or r.phase <> 'reveal' then raise exception 'not_now'; end if;
    update public.party_rooms set step = coalesce((pub->>'slip_n')::int, 0), v = v + 1, updated_at = now() where id = p_room;
  elsif p_act = 'lobby' then
    update public.party_players set status = case when status = 'left' then 'left' when status = 'tv' then 'tv' else 'in' end,
           in_game = false, out_round = null
     where room_id = p_room;
    update public.party_rooms set phase = 'lobby', pub = '{}'::jsonb, sec = '{}'::jsonb, round = 0, step = 0, v = v + 1, updated_at = now()
     where id = p_room;
  elsif p_act = 'game' then
    if not me.is_host then raise exception 'not_host'; end if;   -- gm0440 GM2
    if r.phase not in ('lobby', 'end') then raise exception 'not_now'; end if;
    if p_val is null or p_val not in ('imposter', 'survivor', 'hatten', 'flocken', 'vagen') then raise exception 'invalid_game'; end if;
    update public.party_players set status = case when status in ('left', 'tv') then status else 'in' end, in_game = false
     where room_id = p_room;
    update public.party_rooms set game = p_val, phase = 'lobby', pub = '{}'::jsonb, sec = '{}'::jsonb, v = v + 1, updated_at = now()
     where id = p_room;
  elsif p_act in ('let', 'deny', 'abort') then
    perform public.olnu_party_act555(p_room, p_act, p_val);
  elsif p_act = 'fmerge' then if not v_can then raise exception 'not_host'; end if; perform public.olnu_flock_merge(p_room, p_val);   -- bflock 0564
  elsif p_act = 'kick' then
    v_t := public.olnu_party_uid(p_room, p_val);
    if v_t is null or v_t = v_uid or v_t = r.host then raise exception 'invalid_member'; end if;
    update public.party_players set status = 'left' where room_id = p_room and user_id = v_t;
    update public.party_rooms set v = v + 1, updated_at = now() where id = p_room;
    perform public.olnu_party_next(p_room, false);
  elsif p_act = 'close' then
    if not me.is_host then raise exception 'not_host'; end if;
    update public.party_rooms set closed = true, v = v + 1, updated_at = now() where id = p_room;
    return jsonb_build_object('closed', true, 'v', r.v + 1, 'id', r.id, 'code', r.code);
  elsif p_act = 'leave' then
    update public.party_players set status = 'left', is_host = false where room_id = p_room and user_id = v_uid;
    if me.is_host then
      select p.user_id into v_new from public.party_players p where p.room_id = p_room and p.status <> 'left'
       order by (p.status = 'tv'), p.seen_at desc, p.joined_at limit 1;
      if v_new is null then
        update public.party_rooms set closed = true, v = v + 1, updated_at = now() where id = p_room;
      else
        update public.party_players set is_host = true where room_id = p_room and user_id = v_new;
        update public.party_rooms set host = v_new, v = v + 1, updated_at = now() where id = p_room;
      end if;
    else
      update public.party_rooms set v = v + 1, updated_at = now() where id = p_room;
    end if;
    perform public.olnu_party_next(p_room, false);
    return jsonb_build_object('left', true, 'v', r.v + 1, 'id', r.id, 'code', r.code);
  elsif p_act = 'done' then
    if r.game = 'imposter' and r.phase = 'clue' and me.k = r.pub->>'turn_k' then
      perform public.olnu_party_next(p_room, true);
    elsif r.game = 'vagen' and r.phase = 'clue' and me.k = r.pub->>'psy_k' then
      perform public.olnu_party_next(p_room, true);
    else
      raise exception 'not_your_turn';
    end if;
  elsif p_act in ('ready', 'vote', 'answer', 'best', 'slide', 'guess') then
    v_need := public.olnu_party_need(p_room);
    if not (v_uid = any (v_need)) or r.pub->>'rk' is null then raise exception 'not_now'; end if;
    if p_act = 'ready' then
      if r.phase <> 'roles' then raise exception 'not_now'; end if;
      v_val := '1';
    elsif p_act = 'vote' then
      if r.phase not in ('vote', 'final') or r.game not in ('imposter', 'survivor') then raise exception 'not_now'; end if;
      v_t := public.olnu_party_uid(p_room, p_val);
      if v_t is null or v_t = v_uid or public.olnu_ub_hidden(v_uid, v_t) then raise exception 'invalid_vote'; end if;   -- a1p0557 block
      if not exists (select 1 from public.party_players p where p.room_id = p_room and p.user_id = v_t and p.status = 'in') then
        raise exception 'invalid_vote';
      end if;
      v_val := p_val;
    elsif p_act = 'answer' then
      if r.phase <> 'write' then raise exception 'not_now'; end if;
      if r.game = 'hatten' and r.pub->>'pk' = 'w' then
        if public.olnu_party_uid(p_room, p_val) is null or public.olnu_ub_hidden(v_uid, public.olnu_party_uid(p_room, p_val)) then
          raise exception 'invalid_answer'; end if;   -- a1p0557 block
        v_val := p_val;
      else
        v_val := public.olnu_party_text(p_val, case when r.game = 'flocken' then 30 else 60 end);
        if v_val is null then raise exception 'invalid_answer'; end if;
        perform public.olnu_bluff_check(p_room, v_val);   -- bflock 0564: a bluff that is the truth = 'is_truth'
      end if;
    elsif p_act = 'best' then
      if r.game <> 'hatten' or r.phase <> 'vote' or p_val !~ '^[0-9]{1,2}$' then raise exception 'not_now'; end if;
      if p_val::int >= jsonb_array_length(coalesce(r.sec->'slips', '[]'::jsonb)) then raise exception 'invalid_vote'; end if;
      if r.sec->'auth'->>(p_val::int) = v_uid::text then raise exception 'own_answer'; end if;
      v_val := p_val;
    elsif p_act = 'slide' then
      if r.game <> 'vagen' or r.phase <> 'guess' or p_val !~ '^[0-9]{1,3}$' or p_val::int > 100 then raise exception 'invalid_answer'; end if;
      v_val := p_val;
    elsif p_act = 'guess' then
      if r.game <> 'imposter' or r.phase <> 'guess' then raise exception 'not_now'; end if;
      v_val := coalesce(public.olnu_party_text(p_val, 40), '?');
    end if;
    insert into public.party_inputs (room_id, game_no, rk, user_id, val) values (p_room, r.game_no, r.pub->>'rk', v_uid, v_val)
    on conflict (room_id, game_no, rk, user_id) do update set val = excluded.val, updated_at = now();
    update public.party_rooms set v = v + 1, updated_at = now() where id = p_room;
    perform public.olnu_party_next(p_room, false);
  elsif p_act in ('clue', 'imp') then
    perform public.olnu_imp_act(p_room, v_uid, p_act, p_val, v_can);   -- bimp 0562
  else
    raise exception 'invalid_act';
  end if;
  return public.olnu_party_view(p_room, v_uid);
end; $function$;

-- olnu_spel_close: live body md5 aa27e525… + bgissa 0561 hook.
CREATE OR REPLACE FUNCTION public.olnu_spel_close(p_room uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r public.spel_rooms; x record; v_i int := 0; v_ans jsonb := '[]'::jsonb; v_map jsonb := '[]'::jsonb; v_cards int[];
  v_res jsonb; v_top text[]; v_na int; v_nb int; v_drink text;
begin
  select * into r from public.spel_rooms where id = p_room for update;
  if r.phase = 'pick' then
    for x in select i.user_id, i.val from public.spel_inputs i join public.spel_players p on p.room_id = i.room_id and p.user_id = i.user_id
              where i.room_id = p_room and i.game_no = r.game_no and i.round = r.round and p.status = 'in'
                and i.user_id <> (r.sec->>'judge')::uuid order by random() loop
      v_cards := array(select y::int from jsonb_array_elements_text(x.val) y);
      v_ans := v_ans || jsonb_build_array(jsonb_build_object('i', v_i, 'cards', to_jsonb(v_cards)));
      v_map := v_map || jsonb_build_array(x.user_id::text);
      update public.spel_players set hand = coalesce(array(select h from unnest(hand) h where not (h = any (v_cards))), '{}'::int[])
       where room_id = p_room and user_id = x.user_id;
      v_i := v_i + 1;
    end loop;
    if v_i = 0 then perform public.olnu_spel_round(p_room); return; end if;
    update public.spel_rooms set phase = 'judge', v = v + 1, updated_at = now(),
      pub = pub || jsonb_build_object('answers', v_ans, 't1', now()), sec = jsonb_set(sec, '{amap}', v_map)
     where id = p_room;
  elsif r.phase = 'vote' then
    if r.game in ('vem', 'aldrig', 'hellre') and to_regprocedure('public.olnu_gissa_close(uuid)') is not null then if public.olnu_gissa_close(p_room) then return; end if; end if;   -- bgissa 0561
    if r.game = 'vem' then
      with v as (
        select i.val #>> '{}' as t from public.spel_inputs i where i.room_id = p_room and i.game_no = r.game_no and i.round = r.round
      ), c as (
        select p.k, p.name, p.ord, (select count(*) from v where v.t = p.k)::int as n from public.spel_players p where p.room_id = p_room and p.status = 'in'
      )
      select jsonb_build_object('counts', coalesce((select jsonb_agg(jsonb_build_object('k', c.k, 'name', c.name, 'n', c.n) order by c.n desc, c.ord) from c where c.n > 0), '[]'::jsonb),
                                'n', (select count(*) from v)::int),
             coalesce(array(select c.k from c where c.n > 0 and c.n = (select max(n) from c)), '{}'::text[])
        into v_res, v_top;
      v_res := v_res || jsonb_build_object('top', to_jsonb(v_top));
      update public.spel_players set score = score + 1 where room_id = p_room and k = any (v_top);
    elsif r.game = 'aldrig' then
      select jsonb_build_object(
        'yes', coalesce(jsonb_agg(jsonb_build_object('k', p.k, 'name', p.name) order by p.ord) filter (where i.val #>> '{}' = 'y'), '[]'::jsonb),
        'no', coalesce(jsonb_agg(jsonb_build_object('k', p.k, 'name', p.name) order by p.ord) filter (where i.val #>> '{}' = 'n'), '[]'::jsonb))
        into v_res
        from public.spel_inputs i join public.spel_players p on p.room_id = i.room_id and p.user_id = i.user_id
       where i.room_id = p_room and i.game_no = r.game_no and i.round = r.round;
      update public.spel_players p set score = score + 1 from public.spel_inputs i
       where p.room_id = p_room and i.room_id = p_room and i.user_id = p.user_id and i.game_no = r.game_no and i.round = r.round and i.val #>> '{}' = 'y';
    elsif r.game = 'quiz' then
      v_drink := coalesce(r.sec->'qa'->>(r.round - 1), '0');
      select jsonb_build_object('a', v_drink::int,
        'picks', coalesce((select jsonb_agg(jsonb_build_object('i', z.o, 'names', z.names) order by z.o) from (
            select (i.val #>> '{}')::int as o, jsonb_agg(p.name order by p.ord) as names
              from public.spel_inputs i join public.spel_players p on p.room_id = i.room_id and p.user_id = i.user_id
             where i.room_id = p_room and i.game_no = r.game_no and i.round = r.round group by 1) z), '[]'::jsonb),
        'right', coalesce((select jsonb_agg(jsonb_build_object('k', p.k, 'name', p.name) order by p.ord)
              from public.spel_inputs i join public.spel_players p on p.room_id = i.room_id and p.user_id = i.user_id
             where i.room_id = p_room and i.game_no = r.game_no and i.round = r.round and i.val #>> '{}' = v_drink), '[]'::jsonb),
        'wrong', coalesce((select jsonb_agg(jsonb_build_object('k', p.k, 'name', p.name) order by p.ord)
              from public.spel_inputs i join public.spel_players p on p.room_id = i.room_id and p.user_id = i.user_id
             where i.room_id = p_room and i.game_no = r.game_no and i.round = r.round and i.val #>> '{}' <> v_drink), '[]'::jsonb))
        into v_res;
      update public.spel_players p set score = score + 1 from public.spel_inputs i
       where p.room_id = p_room and i.room_id = p_room and i.user_id = p.user_id and i.game_no = r.game_no and i.round = r.round and i.val #>> '{}' = v_drink;
    else
      select jsonb_build_object(
        'a', coalesce(jsonb_agg(jsonb_build_object('k', p.k, 'name', p.name) order by p.ord) filter (where i.val #>> '{}' = 'a'), '[]'::jsonb),
        'b', coalesce(jsonb_agg(jsonb_build_object('k', p.k, 'name', p.name) order by p.ord) filter (where i.val #>> '{}' = 'b'), '[]'::jsonb))
        into v_res
        from public.spel_inputs i join public.spel_players p on p.room_id = i.room_id and p.user_id = i.user_id
       where i.room_id = p_room and i.game_no = r.game_no and i.round = r.round;
      v_na := jsonb_array_length(v_res->'a'); v_nb := jsonb_array_length(v_res->'b');
      v_drink := case when v_na = v_nb then null when v_na < v_nb then 'a' else 'b' end;
      v_res := v_res || jsonb_build_object('drink', v_drink);
      if v_drink is not null then
        update public.spel_players p set score = score + 1 from public.spel_inputs i
         where p.room_id = p_room and i.room_id = p_room and i.user_id = p.user_id and i.game_no = r.game_no and i.round = r.round and i.val #>> '{}' = v_drink;
      end if;
    end if;
    update public.spel_rooms set phase = 'result', v = v + 1, updated_at = now(),
      pub = pub || jsonb_build_object('res', coalesce(v_res, '{}'::jsonb), 'board', public.olnu_spel_board(p_room))
     where id = p_room;
  end if;
end; $function$;

-- olnu_party_need: live body md5 d67ab73c… + bimp 0562 hook.
CREATE OR REPLACE FUNCTION public.olnu_party_need(p_room uuid)
 RETURNS uuid[]
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r public.party_rooms;
begin
  select * into r from public.party_rooms where id = p_room;
  if r.id is null then return '{}'::uuid[]; end if;
  if r.game = 'imposter' then return public.olnu_imp_need(p_room); end if;   -- bimp 0562
  if r.game = 'imposter' then
    if r.phase in ('roles', 'vote') then return public.olnu_party_ids(p_room, 'in'); end if;
    if r.phase = 'guess' and r.sec ? 'guesser' then return array[(r.sec->>'guesser')::uuid]; end if;
  elsif r.game = 'survivor' then
    if r.phase = 'vote' then return public.olnu_party_ids(p_room, 'in'); end if;
    if r.phase = 'final' then
      return coalesce(array(select p.user_id from public.party_players p where p.room_id = p_room and p.status = 'out' and p.in_game order by p.ord), '{}'::uuid[]);
    end if;
  elsif r.game in ('hatten', 'flocken') then
    if r.phase in ('write', 'vote') then return public.olnu_party_ids(p_room, 'in'); end if;
  elsif r.game = 'vagen' then
    if r.phase = 'guess' then
      return coalesce(array(select p.user_id from public.party_players p where p.room_id = p_room and p.status = 'in'
                             and p.k is distinct from r.pub->>'psy_k' order by p.ord), '{}'::uuid[]);
    end if;
  end if;
  return '{}'::uuid[];
end; $function$;

-- olnu_party_view: live body md5 46022574… + bimp 0562 hook.
CREATE OR REPLACE FUNCTION public.olnu_party_view(p_room uuid, p_uid uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r public.party_rooms; me public.party_players; h public.party_players;
  v_need uuid[]; v_done uuid[]; v_pub jsonb; v_priv jsonb := '{}'::jsonb; v_players jsonb; v_mine text; v_imps uuid[];
  v_away boolean; v_idx int; v_hk0557 text[]; v_hn0557 text[];
begin
  select * into r from public.party_rooms where id = p_room;
  select * into me from public.party_players where room_id = p_room and user_id = p_uid;
  select * into h from public.party_players where room_id = p_room and user_id = r.host;
  -- a1p0557 block (0403, either way): the players and requests I must not see are left out of every list and of pub
  v_hk0557 := coalesce(array(select p.k from public.party_players p where p.room_id = p_room and p.user_id <> p_uid and public.olnu_ub_hidden(p_uid, p.user_id)
                             union select q.k from public.party_reqs q where q.room_id = p_room and q.user_id <> p_uid and public.olnu_ub_hidden(p_uid, q.user_id)), '{}'::text[]);
  v_hn0557 := coalesce(array(select p.name from public.party_players p where p.room_id = p_room and p.k = any (v_hk0557)), '{}'::text[]);
  v_need := public.olnu_party_need(p_room);
  v_done := coalesce(array(select i.user_id from public.party_inputs i
                            where i.room_id = p_room and i.game_no = r.game_no and i.rk = r.pub->>'rk'), '{}'::uuid[]);
  v_away := h.user_id is null or h.status = 'left' or h.seen_at < now() - public.olnu_party_grace(r.phase);   /*gm0555*/
  select coalesce(jsonb_agg(jsonb_build_object('k', p.k, 'name', p.name, 'is_host', p.is_host, 'status', p.status,
           'in_game', p.in_game, 'score', p.score, 'wins', p.wins, 'is_me', p.user_id = p_uid,
           'done', p.user_id = any (v_done), 'need', p.user_id = any (v_need), 'on', p.seen_at > now() - interval '40 seconds')
           order by p.is_host desc, p.ord, p.joined_at), '[]'::jsonb)
    into v_players from public.party_players p where p.room_id = p_room and p.status <> 'left' and not (p.k = any (v_hk0557));

  v_pub := r.pub;
  if r.game = 'hatten' and r.phase = 'reveal' then
    v_pub := jsonb_set(v_pub, '{slips}', coalesce((select jsonb_agg(s.x order by s.i) from jsonb_array_elements(r.pub->'slips')
      with ordinality as s(x, i) where s.i <= r.step), '[]'::jsonb));
  end if;

  if r.pub ? 'rk' and r.pub->>'rk' is not null then
    select i.val into v_mine from public.party_inputs i
     where i.room_id = p_room and i.game_no = r.game_no and i.rk = r.pub->>'rk' and i.user_id = p_uid;
    v_priv := v_priv || jsonb_build_object('mine', v_mine);
  end if;
  if r.game = 'imposter' and me.in_game and r.phase not in ('lobby', 'end') then
    v_imps := coalesce(array(select x::uuid from jsonb_array_elements_text(r.sec->'imps') x), '{}'::uuid[]);
    if p_uid = any (v_imps) then
      v_priv := v_priv || jsonb_build_object('imp', true, 'imp_n', cardinality(v_imps),
        'hint', case when coalesce((r.pub->>'hint')::boolean, true) then r.sec->>'hint' else null end);
    else
      v_priv := v_priv || jsonb_build_object('imp', false, 'word', r.sec->>'word');
    end if;
  elsif r.game = 'vagen' and r.phase in ('clue', 'guess') and me.k = r.pub->>'psy_k' then
    v_priv := v_priv || jsonb_build_object('target', (r.sec->>'target')::int);
  elsif r.game = 'hatten' and r.phase = 'vote' then
    select (a.i - 1)::int into v_idx from jsonb_array_elements_text(r.sec->'auth') with ordinality as a(u, i) where a.u = p_uid::text limit 1;
    v_priv := v_priv || jsonb_build_object('my_slip', v_idx);
  end if;

  if r.game = 'imposter' and me.in_game and r.phase not in ('lobby', 'end') then v_priv := v_priv || public.olnu_imp_priv(p_room, p_uid); end if;   -- bimp 0562
  v_pub := public.olnu_gp_scrub(v_pub, v_hk0557, v_hn0557);
  return jsonb_build_object('v', r.v, 'now', now(), 'id', r.id, 'code', r.code, 'game', r.game, 'phase', r.phase,
    'round', r.round, 'step', r.step, 'game_no', r.game_no, 'opts', r.opts, 'expires_at', r.expires_at,
    'group_id', r.group_id, 'closed', r.closed or r.expires_at <= now(),
    'host_k', h.k, 'host_name', case when h.k = any (v_hk0557) then null else h.name end, 'host_away', v_away,
    'me', jsonb_build_object('k', me.k, 'name', me.name, 'is_host', me.is_host, 'status', me.status, 'in_game', me.in_game,
      'score', me.score, 'wins', me.wins, 'can_host', me.is_host or (v_away and me.status in ('in', 'out', 'wait', 'tv'))),
    'players', v_players, 'pub', v_pub, 'priv', v_priv,
    'reqs', case when me.is_host then public.olnu_gp_scrub(public.olnu_party_reqs(p_room), v_hk0557, v_hn0557) else '[]'::jsonb end, 'v557', 1, 'max', public.olnu_party_max(r.game));
end; $function$;

-- olnu_spel_round: live body md5 1ba5d8e8… + bkort 0560 hook (own cards come in round 1).
CREATE OR REPLACE FUNCTION public.olnu_spel_round(p_room uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r public.spel_rooms; v_j uuid; v_jn text; v_jo int; v_bl int[]; v_b int; v_nb int; v_pick int;
  v_np int; v_dk int[]; v_p int; v_key text;
begin
  select * into r from public.spel_rooms where id = p_room for update;
  update public.spel_players set seat = 'play' where room_id = p_room and status = 'in' and seat = 'watch';   -- gm0554 watcher → player
  if r.game = 'kort' then
    v_jo := coalesce((r.sec->>'jord')::int, -1);
    select p.user_id, p.name, p.ord into v_j, v_jn, v_jo from public.spel_players p
     where p.room_id = p_room and p.status = 'in' and p.user_id = any (public.olnu_spel_active(p_room))
     order by (p.ord <= v_jo), p.ord limit 1;
    if v_j is null then
      select p.user_id, p.name, p.ord into v_j, v_jn, v_jo from public.spel_players p
       where p.room_id = p_room and p.status = 'in' and p.seat = 'play' order by (p.ord <= v_jo), p.ord limit 1;
    end if;
    v_nb := coalesce(jsonb_array_length(r.sec->'cfg'->'bp'), 0);
    v_bl := coalesce(array(select x::int from jsonb_array_elements_text(coalesce(r.sec->'black', '[]'::jsonb)) x), '{}'::int[]);
    if coalesce(cardinality(v_bl), 0) = 0 then v_bl := public.olnu_spel_deck(v_nb); end if;
    v_b := v_bl[1]; v_bl := coalesce(v_bl[2:], '{}'::int[]);
    v_pick := least(2, greatest(1, coalesce((r.sec->'cfg'->'bp'->>v_b)::int, 1)));
    update public.spel_rooms set phase = 'pick', round = r.round + 1, v = v + 1, updated_at = now(),
      pub = jsonb_build_object('round', r.round + 1, 'judge_k', public.olnu_spel_k(p_room, v_j), 'judge_name', v_jn,
        'black', v_b, 'pick', v_pick, 'goal', r.goal, 't0', now(), 'pen', coalesce(r.sec->>'pen', 'utm')),
      sec = sec || jsonb_build_object('judge', v_j, 'jord', v_jo, 'black', to_jsonb(v_bl), 'amap', '[]'::jsonb)
     where id = p_room;
    if to_regprocedure('public.olnu_kort_mix(uuid)') is not null then perform public.olnu_kort_mix(p_room); end if;   -- bkort 0560
    perform public.olnu_spel_deal(p_room);
  elsif r.game = 'quiz' then
    v_p := r.round;
    update public.spel_rooms set phase = 'vote', round = r.round + 1, v = v + 1, updated_at = now(),
      pub = jsonb_build_object('round', r.round + 1, 'prompt', v_p, 'q', coalesce(r.sec->'qq'->v_p, '{}'::jsonb), 'goal', r.goal, 't0', now(), 'pen', coalesce(r.sec->>'pen', 'utm'))
     where id = p_room;
  else
    v_key := 'd_' || r.game;
    v_np := greatest(1, coalesce((r.sec->'cfg'->>'np')::int, 1));
    v_dk := coalesce(array(select x::int from jsonb_array_elements_text(coalesce(r.sec->v_key, '[]'::jsonb)) x where x::int < v_np), '{}'::int[]);
    if coalesce(cardinality(v_dk), 0) = 0 then v_dk := public.olnu_spel_deck(v_np); end if;
    v_p := v_dk[1]; v_dk := coalesce(v_dk[2:], '{}'::int[]);
    update public.spel_rooms set phase = 'vote', round = r.round + 1, v = v + 1, updated_at = now(),
      pub = jsonb_build_object('round', r.round + 1, 'prompt', v_p, 'goal', r.goal, 't0', now(), 'pen', coalesce(r.sec->>'pen', 'utm')),
      sec = jsonb_set(sec, array[v_key], to_jsonb(v_dk))
     where id = p_room;
  end if;
end; $function$;

select public.olnu_strip_cr();
