-- 0554 🎉 Spel rooms: the standard game flow (lane gmspel, owner I-161 + I-162, 17 Dec 2026; plan: ops plan/games/PLAN.md,
-- findings: ops plan/games/review.md GR-02, 03, 04, 07, 09, 11, 19). COORDINATOR-RUN, staging first.
-- Owner: "It's like we're playing Kahoot when we're playing Cards Against Humanity." A late joiner landed IN the running
-- round (cards, answers) with no host OK, any player could start / go on / end, and a sleeping host lost the host role.
--
-- How (rule A3, scripts/ci/no-anchor-patch.mjs): each changed function is a FULL create or replace. Source of each text =
-- pg_get_functiondef of a local copy = schema snapshot + base + every release file (incl. 0342 act_cfg and 0440 gm0440 host
-- handover); the CI rehearsal database (rh_lf) has the same md5 for all 9 functions. The review (ops plan/games/review.md §1)
-- found that copy = live. SAFETY: the first block below compares md5(prosrc) of the 9 live bodies with that source. A
-- different body (someone changed it after 0440) STOPS the file with an error, so it never reverts other work silently.
-- A body that already has the marker 'gm0554' passes (safe to run twice). spel_act has 2 accepted sources: live (with 0342
-- act_cfg, per the review) and the CI rehearsal (0342 is not in order.txt); the new text keeps the 0342 'cfg' branch. Coordinator: on a stop, send me the live
-- pg_get_functiondef of the named function.
-- What it changes:
--   spel_players.seat text       NEW column: 'play' (default = every old row) · 'req' (asked to join a running game, waits
--                                for the host) · 'watch' (let in, plays from the next round) · 'no' (host said "Inte nu").
--   spel_players.req_at          NEW column: when the request was made / answered.
--   olnu_spel_max(text)          NEW: max players per game (kort 10, the others 16 = the numbers in the game list).
--   spel_quiz_first(uuid)        NEW RPC: each member's FIRST drink of tonight (drink_log), for the quiz question
--                                "Vem kom ut först ikväll?" (it used the LAST activity time of group_now). Members only.
--   olnu_spel_active             a seat is kept 90 s in a round (pick, vote, judge), 5 min in the lobby / result / end
--                                (was 75 s everywhere); only seat 'play' counts.
--   olnu_spel_view               + me.seat, me.req_at, host_k, host_away (host quiet 45 s), min, max, watch[], reqs[];
--                                players[] = seated only; 'on' = the seat is kept; a request sees no game content (pub {}).
--   olnu_spel_board / _deal      seated players only (a request gets no cards).
--   olnu_spel_round              a watcher plays from the next round; the judge is never a request.
--   spel_group                   counts seated players; + seat, host_name, min, max, reqs (host only).
--   spel_state                   lobby / end = a seat for everybody who waits; a seat that was not kept = a new request.
--   spel_open                    lobby / end = a seat (max per game, 'room_full'); a running game = a REQUEST (seat 'req',
--                                no cards). An abandoned running game goes back to the lobby. One live room per group:
--                                calls olnu_group_live_room (0556, GM-invite) when it exists → 'room_exists'.
--   spel_act                     start / next / end / lobby / let / deny = host only (or anyone seated when the host was
--                                quiet 45 s, like party_act) → 'not_host'; play / vote / best / force = seated only →
--                                'not_seated'; NEW acts 'let' / 'deny' (p_val = the k of the request) and 'ask' (ask again
--                                after "Inte nu"); 'end' before the goal marks pub.aborted; 'start' refuses > max ('too_many').
-- Old client: still works for the round itself. A late joiner on an old client gets a request with no game content and
--   cannot answer ('not_seated' toast) until the new client loads.
-- New client + server without 0554: no 'v554' key in the view = the client uses its old rules (no request flow).
-- Information only: no count, no goal, no push (no-drinking-push rule).
-- Additive. Safe to run twice. CR LF safe (olnu_strip_cr at the end; the md5 check reads the stored LF bodies). Needs: 0168/0169/0185/0186/0341
--   (spel_*), 0440 (olnu_spel_host, host handover), 0165 (drink_log), olnu_uid, olnu_party_name, olnu_ub_hidden (0403),
--   olnu_strip_cr (0436). Optional: 0556 olnu_group_live_room(uuid) (any order: checked at run time with to_regprocedure).
-- Check after the run (expect t, t, t, t, t, t, t):
--   select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'spel_players' and column_name = 'seat'),
--     position('gm0554' in pg_get_functiondef('public.spel_act(uuid,text,text,jsonb)'::regprocedure)) > 0,
--     position('gm0554' in pg_get_functiondef('public.spel_open(uuid,text)'::regprocedure)) > 0,
--     position('gm0554' in pg_get_functiondef('public.olnu_spel_view(uuid,uuid)'::regprocedure)) > 0,
--     position('gm0440' in pg_get_functiondef('public.spel_act(uuid,text,text,jsonb)'::regprocedure)) > 0,
--     not has_function_privilege('anon', 'public.spel_quiz_first(uuid)', 'execute'),
--     not has_function_privilege('anon', 'public.olnu_spel_max(text)', 'execute');

-- ---------- table: seats ----------
alter table public.spel_players add column if not exists seat text not null default 'play';
alter table public.spel_players add column if not exists req_at timestamptz;
do $c$ begin
  if not exists (select 1 from pg_constraint where conname = 'spel_players_seat_check' and conrelid = 'public.spel_players'::regclass) then
    alter table public.spel_players add constraint spel_players_seat_check check (seat in ('play', 'req', 'watch', 'no'));
  end if;
end $c$;

-- ---------- max players per game (the game list: Skämskort 3–10, the others 2–16 / 3–16) ----------
create or replace function public.olnu_spel_max(p_game text)
returns integer language sql immutable set search_path = public as $$
  select case when p_game = 'kort' then 10 else 16 end;
$$;
revoke all on function public.olnu_spel_max(text) from public;
do $g$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on function public.olnu_spel_max(text) from anon, authenticated';
  end if;
end $g$;

-- ---------- quiz: each member's first drink of tonight ----------
-- "Vem kom ut först ikväll?" = the member with the earliest drink of this night (not a check-in, not undone, not a ghost
-- drink). Members who are in 👻 Spökläge now and blocked users (0403) are left out, like group_now.
create or replace function public.spel_quiz_first(p_group_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := public.olnu_uid(); v jsonb;
begin
  if v_uid is null or not exists (select 1 from public.group_members m where m.group_id = p_group_id and m.user_id = v_uid) then
    raise exception 'not_member';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('name', x.name, 'at', x.at) order by x.at), '[]'::jsonb) into v from (
    select m.display_name as name, min(d.at) as at
      from public.group_members m join public.drink_log d on d.user_id = m.user_id
     where m.group_id = p_group_id and d.night > now() and d.at > now() - interval '24 hours'
       and d.kind <> 'checkin' and not d.undone and not d.ghost
       and not public.olnu_ub_hidden(v_uid, m.user_id)
       and not exists (select 1 from public.beers b where b.user_id = m.user_id and coalesce(b.ghost, false) and b.expires_at > now())
     group by m.user_id, m.display_name) x;
  return jsonb_build_object('v', 1, 'first', v);
end $$;
revoke all on function public.spel_quiz_first(uuid) from public;
do $g$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on function public.spel_quiz_first(uuid) from anon';
    execute 'grant execute on function public.spel_quiz_first(uuid) to authenticated';
  end if;
end $g$;

-- ---------- safety: the live bodies must be the source of the texts below (md5 of prosrc), or already 0554 ----------
do $chk$
declare x record;
begin
  for x in select * from (values
    ('public.olnu_spel_active(uuid)', array['488a1a3e9548a80786b80fb710d822f1']),
    ('public.olnu_spel_board(uuid)', array['7ae2372a6d6ada1d96cfda02b692e6dd']),
    ('public.olnu_spel_deal(uuid)', array['5aa51e20ab4bc619cafe4368c8b119dd']),
    ('public.olnu_spel_round(uuid)', array['7198effc557f54630d20458002c04d98']),
    ('public.olnu_spel_view(uuid,uuid)', array['b7a57e8a13cbe4f42e93fc5b48884d84']),
    ('public.spel_group(uuid)', array['10b5ca19d3421fb3703e42f2744d98f4']),
    ('public.spel_state(uuid,integer)', array['71e76e6440c349479efd29aa27c56466']),
    ('public.spel_open(uuid,text)', array['09cb0e3846f622503f4166612f9675fe']),
    ('public.spel_act(uuid,text,text,jsonb)', array['8b7f084624a6226938c6ff19ef12b244', '8fe8121cca00f4f6832fdea62d66dbcb'])
  ) v(fn, want) loop
    if position('gm0554' in (select prosrc from pg_proc where oid = x.fn::regprocedure)) = 0
       and (select md5(prosrc) from pg_proc where oid = x.fn::regprocedure) <> all (x.want) then
      raise exception '0554: % is not the expected source (md5 of its body differs). Stop: ask lane gmspel to rebuild it from the live text.', x.fn;
    end if;
  end loop;
end $chk$;

-- ---------- olnu_spel_active: a seated player keeps the seat 90 s in a round, 5 min between rounds (source md5 488a1a3e9548a80786b80fb710d822f1) ----------
CREATE OR REPLACE FUNCTION public.olnu_spel_active(p_room uuid)
 RETURNS uuid[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(array(select p.user_id from public.spel_players p
                         where p.room_id = p_room and p.status = 'in' and p.seat = 'play'   -- gm0554 seat hold (standard flow §5)
                           and p.seen_at > now() - (select case when r.phase in ('pick', 'vote', 'judge') then interval '90 seconds' else interval '5 minutes' end
                                                      from public.spel_rooms r where r.id = p_room)
                         order by p.ord), '{}'::uuid[]);
$function$;

-- ---------- olnu_spel_board: seated players (and anyone with points) only (source md5 7ae2372a6d6ada1d96cfda02b692e6dd) ----------
CREATE OR REPLACE FUNCTION public.olnu_spel_board(p_room uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object('k', p.k, 'name', p.name, 'score', p.score) order by p.score desc, p.ord), '[]'::jsonb)
    from public.spel_players p where p.room_id = p_room and ((p.status = 'in' and p.seat in ('play', 'watch')) or p.score > 0);   -- gm0554
$function$;

-- ---------- olnu_spel_deal: no cards for a request (source md5 5aa51e20ab4bc619cafe4368c8b119dd) ----------
CREATE OR REPLACE FUNCTION public.olnu_spel_deal(p_room uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r public.spel_rooms; v_deck int[]; v_nw int; p record; v_need int; v_held int[];
begin
  select * into r from public.spel_rooms where id = p_room for update;
  v_nw := coalesce((r.sec->'cfg'->>'nw')::int, 0);
  if r.game <> 'kort' or v_nw < 10 then return; end if;
  v_deck := coalesce(array(select x::int from jsonb_array_elements_text(coalesce(r.sec->'white', '[]'::jsonb)) x), '{}'::int[]);
  for p in select user_id, hand from public.spel_players where room_id = p_room and status = 'in' and seat = 'play' order by ord loop   -- gm0554 no cards for a request
    v_need := 7 - coalesce(cardinality(p.hand), 0);
    if v_need <= 0 then continue; end if;
    if coalesce(cardinality(v_deck), 0) < v_need then
      v_held := coalesce(array(select unnest(s.hand) from public.spel_players s where s.room_id = p_room and s.status = 'in'), '{}'::int[]);
      v_deck := v_deck || public.olnu_spel_deck(v_nw, v_held || v_deck);
    end if;
    update public.spel_players set hand = hand || v_deck[1:v_need] where room_id = p_room and user_id = p.user_id;
    v_deck := coalesce(v_deck[v_need + 1:], '{}'::int[]);
  end loop;
  update public.spel_rooms set sec = jsonb_set(sec, '{white}', to_jsonb(v_deck)) where id = p_room;
end; $function$;

-- ---------- olnu_spel_round: a let-in watcher plays from this round; the judge is always seated (source md5 7198effc557f54630d20458002c04d98) ----------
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

-- ---------- olnu_spel_view: seats, server host, requests, watchers; a request sees no game (source md5 b7a57e8a13cbe4f42e93fc5b48884d84) ----------
CREATE OR REPLACE FUNCTION public.olnu_spel_view(p_room uuid, p_uid uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r public.spel_rooms; me public.spel_players; v_done uuid[]; v_players jsonb; v_mine jsonb; v_judge uuid; v_jon boolean;
  v_force boolean := false; v_c text; v_act0554 uuid[]; v_h0554 uuid; v_hs0554 timestamptz; v_hide0554 boolean;
begin
  select * into r from public.spel_rooms where id = p_room;
  select * into me from public.spel_players where room_id = p_room and user_id = p_uid;
  v_act0554 := public.olnu_spel_active(p_room);   -- gm0554
  v_h0554 := case when r.created_by = any (v_act0554) then r.created_by else v_act0554[1] end;
  select seen_at into v_hs0554 from public.spel_players where room_id = p_room and user_id = v_h0554;
  v_hide0554 := coalesce(me.seat, 'req') in ('req', 'no') and r.phase not in ('lobby', 'end');
  v_judge := nullif(r.sec->>'judge', '')::uuid;
  v_done := coalesce(array(select i.user_id from public.spel_inputs i where i.room_id = p_room and i.game_no = r.game_no and i.round = r.round), '{}'::uuid[]);
  select coalesce(jsonb_agg(jsonb_build_object('k', p.k, 'name', p.name, 'score', p.score, 'is_me', p.user_id = p_uid,
           'done', p.user_id = any (v_done), 'judge', r.game = 'kort' and p.user_id = v_judge,
           'on', p.user_id = any (v_act0554), 'away', p.seen_at < now() - interval '20 seconds') order by p.ord), '[]'::jsonb)
    into v_players from public.spel_players p where p.room_id = p_room and p.status = 'in' and p.seat = 'play';
  select i.val into v_mine from public.spel_inputs i where i.room_id = p_room and i.game_no = r.game_no and i.round = r.round and i.user_id = p_uid;
  select p.status = 'in' and p.seen_at > now() - interval '40 seconds' into v_jon from public.spel_players p where p.room_id = p_room and p.user_id = v_judge;
  if r.phase in ('pick', 'vote') then
    v_force := (p_uid = v_judge or p_uid = r.created_by) and cardinality(v_done) > 0
            or r.updated_at < now() - interval '75 seconds'
            or (p_uid = any (v_done) and r.updated_at < now() - interval '25 seconds');
  elsif r.phase = 'judge' then
    v_force := p_uid = v_judge or not coalesce(v_jon, false);
  end if;
  select k into v_c from public.spel_players where room_id = p_room and user_id = r.created_by;
  return jsonb_build_object('v', r.v, 'now', now(), 'id', r.id, 'group_id', r.group_id, 'game', r.game, 'phase', r.phase,
    'round', r.round, 'goal', r.goal, 'game_no', r.game_no, 'pub', case when v_hide0554 then '{}'::jsonb else r.pub end, 'closed', r.closed or r.expires_at <= now(),
    'expires_at', r.expires_at, 'creator_k', v_c, 'judge_on', coalesce(v_jon, false),
    'me', jsonb_build_object('k', me.k, 'name', me.name, 'score', me.score, 'status', me.status, 'seat', coalesce(me.seat, 'req'), 'req_at', me.req_at,
      'hand', case when r.game = 'kort' and r.phase <> 'lobby' and me.seat = 'play' then to_jsonb(me.hand) else '[]'::jsonb end,
      'judge', r.game = 'kort' and p_uid = v_judge, 'mine', v_mine, 'can_force', v_force),
    'players', v_players, 'v554', 1,
    'host_k', (select k from public.spel_players where room_id = p_room and user_id = v_h0554),
    'host_away', coalesce(v_hs0554 < now() - interval '45 seconds', false),
    'min', case when r.game in ('kort', 'vem') then 3 else 2 end, 'max', public.olnu_spel_max(r.game),
    'watch', (select coalesce(jsonb_agg(jsonb_build_object('k', p.k, 'name', p.name) order by p.ord), '[]'::jsonb)
                from public.spel_players p where p.room_id = p_room and p.status = 'in' and p.seat = 'watch'),
    'reqs', (select coalesce(jsonb_agg(jsonb_build_object('k', p.k, 'name', p.name, 'at', p.req_at) order by p.req_at), '[]'::jsonb)
               from public.spel_players p where p.room_id = p_room and p.status = 'in' and p.seat = 'req' and p.seen_at > now() - interval '5 minutes'));
end; $function$;

-- ---------- spel_group: seated count, the host name, my seat, requests (host only) (source md5 10b5ca19d3421fb3703e42f2744d98f4) ----------
CREATE OR REPLACE FUNCTION public.spel_group(p_group_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_uid uuid := public.olnu_uid(); r public.spel_rooms; v_n int; v_names jsonb; v_in boolean;
begin
  if not exists (select 1 from public.group_members m where m.group_id = p_group_id and m.user_id = v_uid)
     and not public.olnu_evg_member(p_group_id, v_uid) then raise exception 'not_member'; end if;
  select * into r from public.spel_rooms where group_id = p_group_id and not closed and expires_at > now() order by created_at desc limit 1;
  if r.id is null then return jsonb_build_object('room', null); end if;
  select count(*)::int, coalesce(jsonb_agg(p.name order by p.seen_at desc), '[]'::jsonb) into v_n, v_names
    from public.spel_players p where p.room_id = r.id and p.user_id = any (public.olnu_spel_active(r.id));   -- gm0554
  select exists (select 1 from public.spel_players p where p.room_id = r.id and p.user_id = v_uid and p.status = 'in') into v_in;
  if v_n = 0 then return jsonb_build_object('room', null); end if;
  return jsonb_build_object('room', jsonb_build_object('id', r.id, 'game', r.game, 'phase', r.phase, 'round', r.round, 'n', v_n,
    'names', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (select jsonb_array_elements(v_names) x limit 4) s), 'is_in', v_in, 'v554', 1,
    'seat', (select p.seat from public.spel_players p where p.room_id = r.id and p.user_id = v_uid and p.status = 'in'),
    'host_name', (select p.name from public.spel_players p where p.room_id = r.id and p.user_id = public.olnu_spel_host(r.id)),
    'min', case when r.game in ('kort', 'vem') then 3 else 2 end, 'max', public.olnu_spel_max(r.game),
    'reqs', case when v_uid = public.olnu_spel_host(r.id) then
      (select coalesce(jsonb_agg(jsonb_build_object('k', p.k, 'name', p.name, 'at', p.req_at) order by p.req_at), '[]'::jsonb)
         from public.spel_players p where p.room_id = r.id and p.status = 'in' and p.seat = 'req' and p.seen_at > now() - interval '5 minutes')
      else '[]'::jsonb end));
end; $function$;

-- ---------- spel_state: lobby / end = a seat for everybody; a seat that was not kept = a new request (source md5 71e76e6440c349479efd29aa27c56466) ----------
CREATE OR REPLACE FUNCTION public.spel_state(p_room uuid, p_v integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_uid uuid := public.olnu_uid(); r public.spel_rooms; me public.spel_players;
begin
  select * into r from public.spel_rooms where id = p_room;
  if r.id is null then raise exception 'room_not_found'; end if;
  select * into me from public.spel_players where room_id = p_room and user_id = v_uid;
  if me.user_id is null or me.status <> 'in' then raise exception 'not_in_room'; end if;
  if r.closed or r.expires_at <= now() then return jsonb_build_object('closed', true, 'v', r.v, 'id', r.id); end if;
  -- gm0554 seats: in the lobby / at the end everybody who waits gets a seat; a seat that was not kept (90 s in a round,
  -- 5 min between rounds) = a new join request (the host lets in again)
  if r.phase in ('lobby', 'end') and me.seat <> 'play' then
    update public.spel_players set seat = 'play', seen_at = now() where room_id = p_room and user_id = v_uid returning * into me;
    update public.spel_rooms set v = v + 1 where id = p_room returning * into r;
  elsif r.phase not in ('lobby', 'end') and me.seat = 'play' and not (v_uid = any (public.olnu_spel_active(p_room))) then
    update public.spel_players set seat = 'req', req_at = now(), seen_at = now() where room_id = p_room and user_id = v_uid returning * into me;
    update public.spel_rooms set v = v + 1 where id = p_room returning * into r;
  end if;
  if me.seen_at < now() - interval '10 seconds' then
    update public.spel_players set seen_at = now() where room_id = p_room and user_id = v_uid;
  end if;
  if r.phase in ('pick', 'vote') and r.updated_at < now() - interval '20 seconds' then
    perform public.olnu_spel_auto(p_room);
    select * into r from public.spel_rooms where id = p_room;
  end if;
  if not (r.created_by = any (public.olnu_spel_active(p_room))) and v_uid = (public.olnu_spel_active(p_room))[1] then   -- gm0440 GM1
    update public.spel_rooms set created_by = v_uid, v = v + 1 where id = p_room returning * into r;
  end if;
  if coalesce(p_v, 0) = r.v then return jsonb_build_object('same', true, 'v', r.v); end if;
  return public.olnu_spel_view(p_room, v_uid);
end; $function$;

-- ---------- spel_open: lobby = a seat, running game = a request; one live room per group (source md5 09cb0e3846f622503f4166612f9675fe) ----------
CREATE OR REPLACE FUNCTION public.spel_open(p_group_id uuid, p_game text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_uid uuid := public.olnu_uid(); r public.spel_rooms; v_name text; me public.spel_players; v_ord int; v_seat0554 text; v_run0554 boolean; v_live0554 jsonb; v_n0554 int;
begin
  if p_game is not null and p_game not in ('kort', 'vem', 'aldrig', 'hellre', 'quiz') then raise exception 'invalid_game'; end if;
  select public.olnu_party_name(m.display_name) into v_name from public.group_members m where m.group_id = p_group_id and m.user_id = v_uid;
  if not found then
    if public.olnu_evg_member(p_group_id, v_uid) then v_name := public.olnu_party_name(public.olnu_friend_name(v_uid));
    else raise exception 'not_member'; end if;
  end if;
  if not public.olnu_party_lim(v_uid, 'spel_open', 60, interval '10 minutes') then raise exception 'slow_down'; end if;
  perform pg_advisory_xact_lock(hashtext('olnu-spel:' || p_group_id::text));
  select * into r from public.spel_rooms where group_id = p_group_id and not closed and expires_at > now() order by created_at desc limit 1 for update;
  if r.id is not null and r.created_by <> v_uid and cardinality(public.olnu_spel_active(r.id)) = 0 then   -- gm0440 GM1: an empty room → the caller hosts
    update public.spel_rooms set created_by = v_uid where id = r.id returning * into r;
  end if;
  if r.id is null and to_regprocedure('public.olnu_group_live_room(uuid)') is not null then   -- gm0554 one live room per group (0556)
    execute 'select to_jsonb(public.olnu_group_live_room($1))' into v_live0554 using p_group_id;
    if v_live0554 is not null and jsonb_typeof(v_live0554) <> 'null' and v_live0554 <> 'false'::jsonb
       and not (jsonb_typeof(v_live0554) = 'object'
                and coalesce(v_live0554->>'id', v_live0554->>'room_id', v_live0554->>'room', v_live0554->>'code') is null) then
      raise exception 'room_exists';
    end if;
  end if;
  if r.id is null then
    insert into public.spel_rooms (group_id, game, created_by) values (p_group_id, coalesce(p_game, 'kort'), v_uid) returning * into r;
  elsif p_game is not null and r.game <> p_game and r.phase in ('lobby', 'end') and v_uid = coalesce(public.olnu_spel_host(r.id), v_uid) then   -- gm0440 GM2
    update public.spel_rooms set game = p_game, phase = 'lobby', pub = '{}'::jsonb, v = v + 1, updated_at = now() where id = r.id returning * into r;
  end if;
  select * into me from public.spel_players where room_id = r.id and user_id = v_uid;
  -- gm0554 seats (standard flow): lobby / end = a seat at once (up to the game's max); a running game = a join REQUEST
  -- (the host lets in → watcher → plays from the next round). My own kept seat stays (90 s in a round, 5 min between).
  v_run0554 := r.phase not in ('lobby', 'end');
  if v_run0554 and cardinality(public.olnu_spel_active(r.id)) = 0 then   -- nobody is left in a running game: a new lobby
    update public.spel_rooms set phase = 'lobby', pub = '{}'::jsonb, v = v + 1, updated_at = now() where id = r.id returning * into r;
    v_run0554 := false;
  end if;
  v_seat0554 := case
    when me.user_id is not null and me.status = 'in' and me.seat = 'play' and v_uid = any (public.olnu_spel_active(r.id)) then 'play'
    when not v_run0554 then 'play'
    when me.user_id is not null and me.status = 'in' and me.seat in ('req', 'watch', 'no') then me.seat
    else 'req' end;
  if v_seat0554 = 'play' and not (me.user_id is not null and me.status = 'in' and me.seat = 'play' and v_uid = any (public.olnu_spel_active(r.id))) then
    select count(*)::int into v_n0554 from public.spel_players p where p.room_id = r.id and p.user_id <> v_uid
       and (p.user_id = any (public.olnu_spel_active(r.id)) or (p.status = 'in' and p.seat = 'watch'));
    if v_n0554 >= public.olnu_spel_max(r.game) then raise exception 'room_full'; end if;
  end if;
  if me.user_id is null then
    select coalesce(max(ord), 0) + 1 into v_ord from public.spel_players where room_id = r.id;
    insert into public.spel_players (room_id, user_id, k, name, ord, seat, req_at)
      values (r.id, v_uid, public.olnu_spel_k(r.id, v_uid), coalesce(v_name, 'Soldat'), v_ord, v_seat0554, case when v_seat0554 = 'req' then now() end);
  elsif me.status <> 'in' or me.seen_at < now() - interval '10 seconds' or me.name <> coalesce(v_name, me.name) or me.seat is distinct from v_seat0554 then
    update public.spel_players set status = 'in', seen_at = now(), name = coalesce(v_name, name), seat = v_seat0554,
           req_at = case when v_seat0554 = 'req' and (me.status <> 'in' or me.seat <> 'req') then now() else req_at end
     where room_id = r.id and user_id = v_uid;
  end if;
  if me.user_id is null or me.status <> 'in' or me.seat is distinct from v_seat0554 then
    update public.spel_rooms set v = v + 1, expires_at = greatest(expires_at, now() + interval '2 hours') where id = r.id;
    if r.game = 'kort' and r.phase in ('pick', 'judge', 'result') then perform public.olnu_spel_deal(r.id); end if;
  end if;
  return public.olnu_spel_view(r.id, v_uid);
end; $function$;

-- ---------- spel_act: host-only steps, seated-only answers, join requests (let / deny / ask), aborted end (source md5 8b7f084624a6226938c6ff19ef12b244) ----------
CREATE OR REPLACE FUNCTION public.spel_act(p_room uuid, p_act text, p_val text DEFAULT NULL::text, p_data jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := public.olnu_uid(); r public.spel_rooms; me public.spel_players; v_game text; v_n int; v_goal int;
  v_cards int[]; v_i int; v_w uuid; v_s int; v_cfg jsonb; v_sec jsonb; v_view jsonb; v_h0554 uuid; v_can0554 boolean; t0554 public.spel_players; v_n0554 int;
begin
  if not public.olnu_party_lim(v_uid, 'spel_act', 200, interval '1 minute') then raise exception 'slow_down'; end if;
  select * into r from public.spel_rooms where id = p_room for update;
  if r.id is null then raise exception 'room_not_found'; end if;
  if r.closed or r.expires_at <= now() then raise exception 'room_closed'; end if;
  select * into me from public.spel_players where room_id = p_room and user_id = v_uid;
  if me.user_id is null or me.status <> 'in' then raise exception 'not_in_room'; end if;
  update public.spel_players set seen_at = now() where room_id = p_room and user_id = v_uid and seen_at < now() - interval '5 seconds';
  v_view := public.olnu_spel_view(p_room, v_uid);
  -- gm0554 standard flow: only the host starts, goes on, ends, goes back to the lobby and answers join requests (another
  -- seated player only when the host was quiet 45 s, like party_act); only a seated player plays, votes or picks.
  v_h0554 := public.olnu_spel_host(p_room);
  v_can0554 := v_h0554 is null or v_h0554 = v_uid
    or (me.seat = 'play' and exists (select 1 from public.spel_players h where h.room_id = p_room and h.user_id = v_h0554 and h.seen_at < now() - interval '45 seconds'));
  if p_act in ('start', 'next', 'end', 'lobby', 'let', 'deny') and not v_can0554 then raise exception 'not_host'; end if;
  if p_act in ('play', 'vote', 'best', 'force') and me.seat <> 'play' then raise exception 'not_seated'; end if;
  if p_act in ('let', 'deny') then   -- the host answers a join request: p_val = the k of the player who asked
    select * into t0554 from public.spel_players where room_id = p_room and k = p_val and status = 'in' and seat = 'req';
    if t0554.user_id is null then raise exception 'not_now'; end if;
    if p_act = 'let' then
      select count(*)::int into v_n0554 from public.spel_players p where p.room_id = p_room
         and (p.user_id = any (public.olnu_spel_active(p_room)) or (p.status = 'in' and p.seat = 'watch'));
      if v_n0554 >= public.olnu_spel_max(r.game) then raise exception 'room_full'; end if;
      update public.spel_players set seat = case when r.phase in ('lobby', 'end') then 'play' else 'watch' end, req_at = now()
       where room_id = p_room and user_id = t0554.user_id;
    else
      update public.spel_players set seat = 'no', req_at = now() where room_id = p_room and user_id = t0554.user_id;
    end if;
    update public.spel_rooms set v = v + 1 where id = p_room;
    return public.olnu_spel_view(p_room, v_uid);
  elsif p_act = 'ask' then   -- ask again after "Inte nu" (30 s apart)
    if me.seat <> 'no' then raise exception 'not_now'; end if;
    if me.req_at > now() - interval '30 seconds' then raise exception 'slow_down'; end if;
    update public.spel_players set seat = case when r.phase in ('lobby', 'end') then 'play' else 'req' end, req_at = now(), seen_at = now()
     where room_id = p_room and user_id = v_uid;
    update public.spel_rooms set v = v + 1 where id = p_room;
    return public.olnu_spel_view(p_room, v_uid);
  end if;

  if p_act = 'start' then
    if r.phase not in ('lobby', 'end') then raise exception 'not_now'; end if;
    v_game := coalesce(nullif(p_data->>'game', ''), r.game);
    if v_game <> r.game and v_uid <> coalesce(public.olnu_spel_host(p_room), v_uid) then raise exception 'not_host'; end if;   -- gm0440 GM2
    if v_game not in ('kort', 'vem', 'aldrig', 'hellre', 'quiz') then raise exception 'invalid_game'; end if;
    v_n := cardinality(public.olnu_spel_active(p_room));
    if v_n < (case when v_game in ('kort', 'vem') then 3 else 2 end) then raise exception 'too_few'; end if;
    if v_n > public.olnu_spel_max(v_game) then raise exception 'too_many'; end if;   -- gm0554 GR-19
    if v_game = 'quiz' then
      if jsonb_typeof(p_data->'qs') <> 'array' or jsonb_array_length(p_data->'qs') < 3 or jsonb_array_length(p_data->'qs') > 30
         or exists (select 1 from jsonb_array_elements(p_data->'qs') q where jsonb_typeof(q->'o') <> 'array' or jsonb_array_length(q->'o') not between 2 and 4
                      or length(coalesce(q->>'q', '')) not between 3 and 160 or coalesce((q->>'a')::int, -1) not between 0 and jsonb_array_length(q->'o') - 1
                      or exists (select 1 from jsonb_array_elements_text(q->'o') o where length(o) not between 1 and 48))
      then raise exception 'invalid_content'; end if;
    end if;
    v_goal := coalesce((p_data->>'goal')::int, case when v_game = 'kort' then 5 else 12 end);
    v_goal := case when v_game = 'kort' then least(15, greatest(2, v_goal)) else least(50, greatest(3, v_goal)) end;
    if v_game = 'quiz' then v_goal := least(v_goal, jsonb_array_length(p_data->'qs')); end if;
    v_sec := r.sec - 'judge' - 'amap';
    if v_game = 'kort' then
      if jsonb_typeof(p_data->'bp') <> 'array' or jsonb_array_length(p_data->'bp') < 5 or jsonb_array_length(p_data->'bp') > 2000
         or coalesce((p_data->>'nw')::int, 0) < 30 or (p_data->>'nw')::int > 5000 then raise exception 'invalid_content'; end if;
      v_cfg := jsonb_build_object('nw', (p_data->>'nw')::int, 'bp', p_data->'bp');
      if coalesce(r.sec->'cfg'->>'nw', '') <> (p_data->>'nw') or coalesce(jsonb_array_length(r.sec->'cfg'->'bp'), 0) <> jsonb_array_length(p_data->'bp') then
        v_sec := v_sec - 'white' - 'black';
      end if;
      v_sec := v_sec || jsonb_build_object('cfg', v_cfg);
    elsif v_game = 'quiz' then
      v_sec := v_sec || jsonb_build_object('qq', (select jsonb_agg(jsonb_build_object('q', q->>'q', 'o', q->'o') order by n) from jsonb_array_elements(p_data->'qs') with ordinality x(q, n)),
                                           'qa', (select jsonb_agg((q->>'a')::int order by n) from jsonb_array_elements(p_data->'qs') with ordinality x(q, n)));
    else
      if coalesce((p_data->>'np')::int, 0) < 5 or (p_data->>'np')::int > 5000 then raise exception 'invalid_content'; end if;
      v_sec := v_sec || jsonb_build_object('cfg', coalesce(r.sec->'cfg', '{}'::jsonb) || jsonb_build_object('np', (p_data->>'np')::int));
    end if;
    v_sec := v_sec || jsonb_build_object('pen', case when p_data->>'pen' in ('utm', 'skal', 'streck', 'klunk') then p_data->>'pen' else 'utm' end);
    update public.spel_players set score = 0, hand = '{}'::int[] where room_id = p_room;
    update public.spel_players set seat = 'play' where room_id = p_room and status = 'in' and seat in ('watch', 'req');
    update public.spel_rooms set game = v_game, goal = v_goal, game_no = game_no + 1, round = 0, sec = v_sec, pub = '{}'::jsonb,
      expires_at = greatest(expires_at, now() + interval '2 hours') where id = p_room;
    perform public.olnu_spel_round(p_room);

  elsif p_act = 'play' then
    if r.game <> 'kort' or r.phase <> 'pick' then raise exception 'not_now'; end if;
    if v_uid = (r.sec->>'judge')::uuid then raise exception 'not_now'; end if;
    if jsonb_typeof(p_data->'cards') <> 'array' then raise exception 'invalid_cards'; end if;
    v_cards := array(select x::int from jsonb_array_elements_text(p_data->'cards') x);
    if cardinality(v_cards) <> (r.pub->>'pick')::int or not (v_cards <@ me.hand)
       or (select count(distinct x) from unnest(v_cards) x) <> cardinality(v_cards) then raise exception 'invalid_cards'; end if;
    insert into public.spel_inputs (room_id, game_no, round, user_id, val) values (p_room, r.game_no, r.round, v_uid, to_jsonb(v_cards))
      on conflict (room_id, game_no, round, user_id) do update set val = excluded.val, updated_at = now();
    update public.spel_rooms set v = v + 1 where id = p_room;
    perform public.olnu_spel_auto(p_room);

  elsif p_act = 'vote' then
    if r.game = 'kort' or r.phase <> 'vote' then raise exception 'not_now'; end if;
    if r.game = 'vem' then
      if p_val is null or p_val = me.k or not exists (select 1 from public.spel_players p where p.room_id = p_room and p.k = p_val and p.status = 'in' and p.seat = 'play') then
        raise exception 'invalid_vote'; end if;
    elsif r.game = 'aldrig' then
      if p_val is null or p_val not in ('y', 'n') then raise exception 'invalid_vote'; end if;
    elsif r.game = 'quiz' then
      if p_val is null or p_val !~ '^[0-3]$' or p_val::int >= coalesce(jsonb_array_length(r.pub->'q'->'o'), 0) then raise exception 'invalid_vote'; end if;
    else
      if p_val is null or p_val not in ('a', 'b') then raise exception 'invalid_vote'; end if;
    end if;
    insert into public.spel_inputs (room_id, game_no, round, user_id, val) values (p_room, r.game_no, r.round, v_uid, to_jsonb(p_val))
      on conflict (room_id, game_no, round, user_id) do update set val = excluded.val, updated_at = now();
    update public.spel_rooms set v = v + 1 where id = p_room;
    perform public.olnu_spel_auto(p_room);

  elsif p_act = 'best' then
    if r.game <> 'kort' or r.phase <> 'judge' then raise exception 'not_now'; end if;
    if not coalesce((v_view->'me'->>'can_force')::boolean, false) then raise exception 'not_judge'; end if;
    v_i := nullif(p_val, '')::int;
    if v_i is null or v_i < 0 or v_i >= jsonb_array_length(r.sec->'amap') then raise exception 'invalid_vote'; end if;
    v_w := (r.sec->'amap'->>v_i)::uuid;
    update public.spel_players set score = score + 1 where room_id = p_room and user_id = v_w returning score into v_s;
    update public.spel_rooms set phase = case when v_s >= r.goal then 'end' else 'result' end, v = v + 1, updated_at = now(),
      pub = pub || jsonb_build_object('win', jsonb_build_object('i', v_i, 'k', public.olnu_spel_k(p_room, v_w),
              'name', public.olnu_party_name((select name from public.spel_players where room_id = p_room and user_id = v_w)),
              'cards', r.pub->'answers'->v_i->'cards', 'score', v_s),
            'board', public.olnu_spel_board(p_room))
     where id = p_room;

  elsif p_act = 'force' then
    if r.phase not in ('pick', 'vote') then raise exception 'not_now'; end if;
    if not coalesce((v_view->'me'->>'can_force')::boolean, false) then raise exception 'not_now'; end if;
    perform public.olnu_spel_close(p_room);

  elsif p_act = 'next' then
    if r.phase <> 'result' then raise exception 'not_now'; end if;
    if r.game <> 'kort' and r.round >= r.goal then
      update public.spel_rooms set phase = 'end', v = v + 1, updated_at = now(), pub = pub || jsonb_build_object('board', public.olnu_spel_board(p_room)) where id = p_room;
    else
      perform public.olnu_spel_round(p_room);
    end if;

  elsif p_act = 'end' then
    if r.phase = 'lobby' then raise exception 'not_now'; end if;
    update public.spel_rooms set phase = 'end', v = v + 1, updated_at = now(), pub = pub || jsonb_build_object('board', public.olnu_spel_board(p_room),
      'aborted', not (r.game <> 'kort' and r.phase = 'result' and r.round >= r.goal)) where id = p_room;

  elsif p_act = 'lobby' then
    if r.phase <> 'end' then raise exception 'not_now'; end if;
    update public.spel_players set seat = 'play' where room_id = p_room and status = 'in' and seat <> 'play';   -- back in the lobby: a seat for all
    update public.spel_rooms set phase = 'lobby', pub = '{}'::jsonb, v = v + 1, updated_at = now() where id = p_room;

  elsif p_act = 'game' then
    if v_uid <> coalesce(public.olnu_spel_host(p_room), v_uid) then raise exception 'not_host'; end if;   -- gm0440 GM2
    if r.phase not in ('lobby', 'end') then raise exception 'not_now'; end if;
    if coalesce(p_val, '') not in ('kort', 'vem', 'aldrig', 'hellre', 'quiz') then raise exception 'invalid_game'; end if;
    update public.spel_rooms set game = p_val, phase = 'lobby', pub = '{}'::jsonb, v = v + 1, updated_at = now() where id = p_room;

  elsif p_act = 'cfg' then   -- gms 0342 act_cfg
    if r.phase not in ('lobby', 'end') then raise exception 'not_now'; end if;
    if v_uid <> coalesce((case when r.created_by = any (public.olnu_spel_active(p_room)) then r.created_by
                                else (public.olnu_spel_active(p_room))[1] end), v_uid) then raise exception 'not_host'; end if;
    update public.spel_rooms set v = v + 1, updated_at = now(),
      pub = pub || jsonb_build_object('cfg', jsonb_build_object(
        'pen', case when p_data->>'pen' in ('utm', 'skal', 'streck', 'klunk') then p_data->>'pen' else coalesce(r.pub->'cfg'->>'pen', 'utm') end,
        'goal', least(50, greatest(2, coalesce(nullif(p_data->>'goal', '')::int, (r.pub->'cfg'->>'goal')::int, 12)))))
     where id = p_room;

  elsif p_act = 'leave' then
    update public.spel_players set status = 'left' where room_id = p_room and user_id = v_uid;
    if r.created_by = v_uid then   -- gm0440 GM1: the host leaves → the next active player is the host
      update public.spel_rooms set created_by = coalesce((public.olnu_spel_active(p_room))[1], created_by) where id = p_room;
    end if;
    update public.spel_rooms set v = v + 1 where id = p_room;
    perform public.olnu_spel_auto(p_room);
    return jsonb_build_object('left', true);
  else
    raise exception 'not_now';
  end if;
  return public.olnu_spel_view(p_room, v_uid);
end; $function$;

select public.olnu_strip_cr();
