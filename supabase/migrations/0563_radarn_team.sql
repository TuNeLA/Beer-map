-- 0563 (lane bradar, I-164 Wave B, 19 Dec 2026): Radarn (game id 'vagen') = a TEAM dial, fair points, a round history.
-- COORDINATOR-RUN, staging first. No order need with other files (needs 0071 + 0557: olnu_party_lim, olnu_gp_member, olnu_uid).
-- Findings: ops plan/games/t2/T10-vagen (T10-01 no team play, T10-04 free points, T10-12 thin end), SYNTHESIS §1 #5.
-- This file changes NO existing function. It adds 3 NEW functions. The game uses them only after ONE hook line in the shared
-- olnu_party_next (the coordinator adds it in the hooks file; text in the lane DONE "Needs coordinator"):
--   after  "if not p_force and not v_all then return false; end if;"  add
--          "if r.game = 'vagen' then return public.olnu_vagen_next(p_room); end if;   -- bradar 0563"
--   (base text of olnu_party_next = 0071_party_logic.sql, md5(prosrc) on a local rehearsal copy bbab1aee503a1a3f69b32fed81112534).
--   Without the hook the old code runs (each player alone, old bands): nothing breaks.
-- What it adds:
--   olnu_vagen_pts(val, target)   the band points: 4 = within 3, 3 = within 8, 2 = within 13, else 0. No value = 0 (T10-04:
--                                 a dial nobody moved gets nothing; the old 1-point band of +-25 is gone).
--   olnu_vagen_next(room)         the Radarn steps (called by olnu_party_next with the room row locked):
--                                 clue -> guess: pub.mode = opts.mode ('solo' = "Var och en", else 'lag'), pub.dial = null;
--                                   'lag': rk = 'dial:<round>:0' (every dial move makes a new rk, so a lock is for ONE dial value).
--                                 guess -> score: 'lag' = ONE score for the team: every player in the game (guessers + the seer)
--                                   gets olnu_vagen_pts(pub.dial.val); pub.team = the team total, pub.team_max = 4 x round.
--                                   'solo' = each locked guess alone (new bands); the seer gets the rounded average (as before).
--                                   pub.hist += {r, scale, target, val, pts, psy_k, psy_name, mode}: the end recap (T10-12).
--                                 score -> next round / end: as 0071 (next seer in the order who is still here), dial reset.
--   olnu_vagen_dial(room, val)    NEW RPC (authenticated): a guesser moves the ONE team dial (0-100). Only in 'lag' + 'guess', only a
--                                 player 'in' the game who is not the seer, only a member of the room's group (0557 rule). Rate
--                                 limit 240 / min (olnu_party_lim 'dial'). pub.dial = {val, k, name, n}; pub.hands = who moved it
--                                 (k + name, max 12). Answer: {ok, v, val, n} only (no names: the view scrubs blocked players).
-- Privacy (0557): every new pub field with a player uses 'k' + 'name' (dial, hands, hist psy_k/psy_name), so olnu_gp_scrub in
-- olnu_party_view hides a blocked player as in every other list. No drink words, no drink counts. Additive. Safe to run twice.
-- Check after the run (expect t, t, t, t, t, t):
--   select to_regprocedure('public.olnu_vagen_next(uuid)') is not null,
--     has_function_privilege('authenticated', 'public.olnu_vagen_dial(uuid,text)', 'execute'),
--     not has_function_privilege('anon', 'public.olnu_vagen_dial(uuid,text)', 'execute'),
--     not has_function_privilege('authenticated', 'public.olnu_vagen_next(uuid)', 'execute'),
--     public.olnu_vagen_pts(50, 47) = 4 and public.olnu_vagen_pts(50, 42) = 3 and public.olnu_vagen_pts(50, 37) = 2,
--     public.olnu_vagen_pts(50, 36) = 0 and public.olnu_vagen_pts(null, 50) = 0;

create or replace function public.olnu_vagen_pts(p_val int, p_tg int)
returns int language sql immutable set search_path = public as $$
  select case when p_val is null or p_tg is null then 0
              when abs(p_val - p_tg) <= 3 then 4 when abs(p_val - p_tg) <= 8 then 3 when abs(p_val - p_tg) <= 13 then 2 else 0 end;
$$;

create or replace function public.olnu_vagen_next(p_room uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  r public.party_rooms; v_pub jsonb; v_sec jsonb; v_phase text; v_round int; v_mode text; v_tg int; v_val int; v_p int;
  v_sum int := 0; v_cnt int := 0; v_arr jsonb := '[]'::jsonb; v_x record; v_list jsonb; v_s text; v_nx jsonb; v_team int;
begin
  select * into r from public.party_rooms where id = p_room for update;
  if r.id is null or r.game <> 'vagen' or r.phase in ('lobby', 'end') then return false; end if;
  v_pub := r.pub; v_sec := r.sec; v_phase := r.phase; v_round := r.round;
  v_mode := case when coalesce(r.pub->>'mode', r.opts->>'mode', 'lag') = 'solo' then 'solo' else 'lag' end;

  if r.phase = 'clue' then
    v_phase := 'guess';
    v_pub := v_pub || jsonb_build_object('mode', v_mode, 'dial', null, 'hands', '[]'::jsonb,
      'rk', case when v_mode = 'lag' then 'dial:' || r.round || ':0' else 'slide:' || r.round end);

  elsif r.phase = 'guess' then
    v_tg := coalesce((r.sec->>'target')::int, 50);
    if v_mode = 'lag' then
      v_val := case when jsonb_typeof(r.pub->'dial') = 'object' then (r.pub->'dial'->>'val')::int end;
      v_p := public.olnu_vagen_pts(v_val, v_tg);
      update public.party_players set score = score + v_p where room_id = p_room and in_game and status = 'in';
      v_team := coalesce((v_pub->>'team')::int, 0) + v_p;
      v_pub := v_pub || jsonb_build_object('rk', null, 'target', v_tg, 'guesses', '[]'::jsonb, 'psy_pts', v_p,
        'team_val', v_val, 'team_pts', v_p, 'team', v_team, 'team_max', 4 * r.round);
    else
      for v_x in select i.user_id, least(100, greatest(0, i.val::int)) as val from public.party_inputs i
                  where i.room_id = p_room and i.game_no = r.game_no and i.rk = r.pub->>'rk' and i.val ~ '^[0-9]{1,3}$'
                    and i.user_id = any (public.olnu_party_need(p_room)) order by abs(i.val::int - v_tg) loop
        v_p := public.olnu_vagen_pts(v_x.val, v_tg);
        v_sum := v_sum + v_p; v_cnt := v_cnt + 1;
        update public.party_players set score = score + v_p where room_id = p_room and user_id = v_x.user_id;
        v_arr := v_arr || jsonb_build_array(jsonb_build_object('k', public.olnu_party_k(p_room, v_x.user_id),
          'name', public.olnu_party_pname(p_room, v_x.user_id), 'val', v_x.val, 'pts', v_p));
      end loop;
      v_p := case when v_cnt > 0 then round(v_sum::numeric / v_cnt)::int else 0 end;
      update public.party_players set score = score + v_p where room_id = p_room and k = v_pub->>'psy_k';
      v_pub := v_pub || jsonb_build_object('rk', null, 'target', v_tg, 'guesses', v_arr, 'psy_pts', v_p, 'team_val', null, 'team_pts', null);
    end if;
    v_pub := v_pub || jsonb_build_object('hist', coalesce(v_pub->'hist', '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
      'r', r.round, 'scale', v_pub->'scale', 'target', v_tg, 'val', v_val, 'pts', v_p, 'psy_k', v_pub->>'psy_k',
      'psy_name', v_pub->>'psy_name', 'mode', v_mode)));
    v_phase := 'score';

  elsif r.phase = 'score' then
    if r.round >= coalesce((v_pub->>'rounds')::int, 1) then
      v_phase := 'end';
      v_pub := v_pub || jsonb_build_object('rk', null, 'winners', public.olnu_party_finish(p_room, public.olnu_party_top(p_room)));
    else
      v_round := r.round + 1;
      v_list := r.sec->'list';
      -- the next seer: the next player in the order who is still here (as 0071)
      select e into v_nx from jsonb_array_elements(v_pub->'order') with ordinality as o(e, i)
       where exists (select 1 from public.party_players p where p.room_id = p_room and p.k = o.e->>'k' and p.status = 'in')
       order by ((o.i - 1) - ((v_round - 1) % greatest(1, jsonb_array_length(v_pub->'order'))) + 100) % 100 limit 1;
      v_s := v_list->>((v_round - 1) % greatest(1, jsonb_array_length(v_list)));
      v_sec := v_sec || jsonb_build_object('target', 5 + floor(random() * 91)::int);
      v_phase := 'clue';
      v_pub := v_pub || jsonb_build_object('rk', null, 'psy_k', v_nx->>'k', 'psy_name', v_nx->>'name', 'target', null, 'guesses', null,
        'dial', null, 'hands', '[]'::jsonb, 'team_val', null, 'team_pts', null,
        'scale', jsonb_build_array(split_part(v_s, '|', 1), coalesce(nullif(split_part(v_s, '|', 2), ''), '?')));
    end if;
  end if;

  if v_phase is not distinct from r.phase and v_round = r.round and v_pub = r.pub then return false; end if;
  update public.party_rooms set phase = v_phase, round = v_round, pub = v_pub, sec = v_sec, v = v + 1, updated_at = now()
   where id = p_room;
  return true;
end; $$;

-- a guesser moves the ONE team dial
create or replace function public.olnu_vagen_dial(p_room uuid, p_val text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public.olnu_uid(); r public.party_rooms; me public.party_players; v_val int; v_n int; v_hands jsonb;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not public.olnu_party_lim(v_uid, 'dial', 240, interval '1 minute') then raise exception 'slow_down'; end if;
  if p_val is null or p_val !~ '^[0-9]{1,3}$' or p_val::int > 100 then raise exception 'invalid_answer'; end if;
  v_val := p_val::int;
  select * into r from public.party_rooms where id = p_room for update;
  if r.id is null then raise exception 'room_not_found'; end if;
  if not public.olnu_gp_member(r.group_id, v_uid) then raise exception 'not_in_room'; end if;   -- 0557 rule
  select * into me from public.party_players where room_id = p_room and user_id = v_uid;
  if me.user_id is null or me.status = 'left' then raise exception 'not_in_room'; end if;
  if r.closed or r.expires_at <= now() then raise exception 'room_closed'; end if;
  if r.game <> 'vagen' or r.phase <> 'guess' or coalesce(r.pub->>'mode', '') <> 'lag'
     or me.status <> 'in' or not me.in_game or me.k is not distinct from r.pub->>'psy_k' then raise exception 'not_now'; end if;
  update public.party_players set seen_at = now() where room_id = p_room and user_id = v_uid;
  v_n := coalesce((r.pub->'dial'->>'n')::int, 0);
  if jsonb_typeof(r.pub->'dial') = 'object' and (r.pub->'dial'->>'val')::int = v_val then
    return jsonb_build_object('ok', true, 'v', r.v, 'val', v_val, 'n', v_n);
  end if;
  v_n := v_n + 1;
  v_hands := coalesce(r.pub->'hands', '[]'::jsonb);
  if jsonb_typeof(v_hands) <> 'array' then v_hands := '[]'::jsonb; end if;
  if not exists (select 1 from jsonb_array_elements(v_hands) h where h->>'k' = me.k) and jsonb_array_length(v_hands) < 12 then
    v_hands := v_hands || jsonb_build_array(jsonb_build_object('k', me.k, 'name', me.name));
  end if;
  update public.party_rooms set v = v + 1, updated_at = now(),
         pub = pub || jsonb_build_object('dial', jsonb_build_object('val', v_val, 'k', me.k, 'name', me.name, 'n', v_n),
                                         'hands', v_hands, 'rk', 'dial:' || r.round || ':' || v_n)
   where id = p_room;
  return jsonb_build_object('ok', true, 'v', r.v + 1, 'val', v_val, 'n', v_n);
end; $$;

revoke all on function public.olnu_vagen_pts(int, int) from public, anon, authenticated;
revoke all on function public.olnu_vagen_next(uuid) from public, anon, authenticated;
revoke all on function public.olnu_vagen_dial(uuid, text) from public, anon;
grant execute on function public.olnu_vagen_dial(uuid, text) to authenticated;

select public.olnu_strip_cr();
