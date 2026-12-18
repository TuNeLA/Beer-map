-- 0561 🎯 Gissa gänget (lane bgissa, owner I-164 Wave B, 19 Dec 2026; ops plan/games/t2 SYNTHESIS §1 row 3, reports T02 vem,
-- T03 aldrig, T04 hellre; brief plan/games/t2/WAVE-B-BRIEFS.md row "bgissa"). COORDINATOR-RUN, staging first. AFTER 0554 + 0557.
-- The three Spel poll modes (vem = Vem i gänget?, aldrig = Jag har aldrig, hellre = Hellre eller?) become ONE guessing game:
-- everyone answers in secret, everyone ALSO guesses the gang (hellre: which side most pick; aldrig: how many have done it;
-- vem: whom the gang picks). Points go ONLY to good guesses. Nobody gets a point or a penalty for being in the smaller side,
-- for "Jag har", or for being the one the gang named (T02-02, T03-02, T04-01). No drinks anywhere.
--
-- What it adds (NEW objects only; no shared function is changed by this file):
--   spel_guesses                  NEW table (room_id, game_no, round, user_id, val, at): one guess per player per round.
--                                 RLS on, no policies, no grants (RPCs only, like spel_inputs). Rows are only inserted or updated.
--   gissa_guess(room, val)        NEW RPC (authenticated): a seated player's guess in the 'vote' phase (upsert until the round
--                                 closes). val: hellre 'a' | 'b'; aldrig '0'..'<seated players>'; vem = the k of a seated player
--                                 (me too; never a player hidden from me by a block, 0403/0557). val null = read my guess.
--                                 The client sends the guess BEFORE its answer (spel_act 'vote'), so the last answer that closes
--                                 the round never beats its own guess.
--   gissa_step(room, step)        NEW RPC (authenticated): the host's reveal step in the 'result' phase (pub.rv = 0..3), so the
--                                 staged reveal ("Vem gissade rätt?") shows on EVERY phone at the same time. Host rule = spel_act's
--                                 (the host, or a seated player when the host was quiet 45 s). Answer = olnu_spel_view (block scrub).
--   olnu_gissa_close(room)        NEW internal (no grants): closes a vem / aldrig / hellre 'vote' round INSTEAD of the old branch
--                                 of olnu_spel_close (that branch gave +1 to the smaller side, to every "Jag har" and to the most
--                                 named player). Writes pub.res (the old keys counts/n/top, yes/no, a/b, so an old client still
--                                 draws the split; no 'drink' key) + pub.res.gs (the guesses) + pub.board + pub.gstat (game stats
--                                 for the end titles; also kept in sec.gstat per game_no). Returns false (does nothing) when the
--                                 room is not a vem / aldrig / hellre room in the 'vote' phase.
--   HOOK (Needs coordinator, ONE line in olnu_spel_close, first line of its "elsif r.phase = 'vote' then" branch):
--     if r.game in ('vem', 'aldrig', 'hellre') and to_regprocedure('public.olnu_gissa_close(uuid)') is not null then
--       if public.olnu_gissa_close(p_room) then return; end if; end if;   -- bgissa 0561
--     Without the hook nothing breaks: guesses are stored, the old close runs, the client shows no guess result.
-- Privacy (0557 rules hold): every list in pub.res.gs is [{k, name, …}] and the storyteller is story_k / story_name, so
--   olnu_gp_scrub (olnu_spel_view) hides a blocked player in every read; pub.gstat is a list with k too. A vem guess on a
--   hidden player = 'invalid_guess'. The vem votes stay secret (counts only, as before). 👻 Spöke: game data only (no place).
-- Information only: no count of drinks, no push, nothing that pushes drinking. Additive. Safe to run twice. CR LF safe.
-- Needs: 0168/0169 (spel tables), 0070 (olnu_party_lim), 0403 (olnu_ub_hidden), 0554 (seats, olnu_spel_host), 0557 (olnu_gp_member,
--   olnu_spel_view with the scrub), 0436 (olnu_strip_cr).
-- Check after the run (expect t, t, t, t, t, t):
--   select to_regclass('public.spel_guesses') is not null,
--     has_function_privilege('authenticated', 'public.gissa_guess(uuid,text)', 'execute'),
--     has_function_privilege('authenticated', 'public.gissa_step(uuid,integer)', 'execute'),
--     not has_function_privilege('anon', 'public.gissa_guess(uuid,text)', 'execute'),
--     not has_function_privilege('authenticated', 'public.olnu_gissa_close(uuid)', 'execute'),
--     (select relrowsecurity from pg_class where oid = 'public.spel_guesses'::regclass);

create table if not exists public.spel_guesses (
  room_id    uuid not null references public.spel_rooms (id),
  game_no    int not null,
  round      int not null,
  user_id    uuid not null,
  val        text not null,
  at         timestamptz not null default now(),
  primary key (room_id, game_no, round, user_id)
);
alter table public.spel_guesses enable row level security;
revoke all on public.spel_guesses from public;
do $g$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on public.spel_guesses from anon, authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant all on public.spel_guesses to service_role';
  end if;
end $g$;

-- ---------- gissa_guess: my guess this round (val null = read it) ----------
create or replace function public.gissa_guess(p_room uuid, p_val text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public.olnu_uid(); r public.spel_rooms; me public.spel_players; v text := btrim(coalesce(p_val, '')); v_n int; v_old text;
begin
  if v_uid is null then raise exception 'not_in_room'; end if;
  if not public.olnu_party_lim(v_uid, 'gissa_guess', 120, interval '1 minute') then raise exception 'slow_down'; end if;
  select * into r from public.spel_rooms where id = p_room;
  if r.id is null then raise exception 'room_not_found'; end if;
  if r.closed or r.expires_at <= now() then raise exception 'room_closed'; end if;
  if not public.olnu_gp_member(r.group_id, v_uid) then raise exception 'not_in_room'; end if;   -- 0557 T14-07
  select * into me from public.spel_players where room_id = p_room and user_id = v_uid;
  if me.user_id is null or me.status <> 'in' then raise exception 'not_in_room'; end if;
  select g.val into v_old from public.spel_guesses g where g.room_id = p_room and g.game_no = r.game_no and g.round = r.round and g.user_id = v_uid;
  if p_val is null then return jsonb_build_object('ok', true, 'g', v_old, 'round', r.round, 'game_no', r.game_no); end if;
  if coalesce(me.seat, 'req') <> 'play' then raise exception 'not_seated'; end if;
  if r.game not in ('vem', 'aldrig', 'hellre') or r.phase <> 'vote' then raise exception 'not_now'; end if;
  if r.game = 'hellre' then
    if v not in ('a', 'b') then raise exception 'invalid_guess'; end if;
  elsif r.game = 'aldrig' then
    select count(*)::int into v_n from public.spel_players p where p.room_id = p_room and p.status = 'in' and p.seat = 'play';
    if v !~ '^[0-9]{1,2}$' or v::int > v_n then raise exception 'invalid_guess'; end if;
    v := (v::int)::text;
  else   -- vem: a seated player (me too), never one hidden from me by a block (either way)
    if not exists (select 1 from public.spel_players p where p.room_id = p_room and p.k = v and p.status = 'in' and p.seat = 'play'
                     and (p.user_id = v_uid or not public.olnu_ub_hidden(v_uid, p.user_id))) then raise exception 'invalid_guess'; end if;
  end if;
  insert into public.spel_guesses (room_id, game_no, round, user_id, val) values (p_room, r.game_no, r.round, v_uid, v)
    on conflict (room_id, game_no, round, user_id) do update set val = excluded.val, at = now();
  return jsonb_build_object('ok', true, 'g', v, 'round', r.round, 'game_no', r.game_no);
end $$;

-- ---------- gissa_step: the host shows the next reveal step on every phone ----------
create or replace function public.gissa_step(p_room uuid, p_step int default 1)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.olnu_uid(); r public.spel_rooms; me public.spel_players; v_h uuid; v_s int := least(3, greatest(0, coalesce(p_step, 1)));
begin
  if v_uid is null then raise exception 'not_in_room'; end if;
  if not public.olnu_party_lim(v_uid, 'gissa_step', 60, interval '1 minute') then raise exception 'slow_down'; end if;
  select * into r from public.spel_rooms where id = p_room for update;
  if r.id is null then raise exception 'room_not_found'; end if;
  if r.closed or r.expires_at <= now() then raise exception 'room_closed'; end if;
  if not public.olnu_gp_member(r.group_id, v_uid) then raise exception 'not_in_room'; end if;
  select * into me from public.spel_players where room_id = p_room and user_id = v_uid;
  if me.user_id is null or me.status <> 'in' then raise exception 'not_in_room'; end if;
  v_h := public.olnu_spel_host(p_room);   -- the spel_act host rule (0554)
  if not (v_h is null or v_h = v_uid or (me.seat = 'play' and exists (select 1 from public.spel_players h where h.room_id = p_room
          and h.user_id = v_h and h.seen_at < now() - interval '45 seconds'))) then raise exception 'not_host'; end if;
  if r.game not in ('vem', 'aldrig', 'hellre') or r.phase <> 'result' then raise exception 'not_now'; end if;
  if coalesce((r.pub->>'rv')::int, 0) < v_s then   -- a step only goes forward (a double tap is a no-op)
    update public.spel_rooms set pub = pub || jsonb_build_object('rv', v_s), v = v + 1 where id = p_room;
  end if;
  return public.olnu_spel_view(p_room, v_uid);
end $$;

-- ---------- olnu_gissa_close: score the guesses (internal; called by olnu_spel_close through the hook) ----------
create or replace function public.olnu_gissa_close(p_room uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  r public.spel_rooms; p record; v_res jsonb := '{}'::jsonb; v_top text[] := '{}'::text[]; v_truth text; v_ny int := 0; v_nn int := 0;
  v_na int := 0; v_nb int := 0; v_np int := 0; v_ans text; v_g text; v_ok boolean; v_pts int; v_odd boolean; v_maj boolean;
  v_right jsonb := '[]'::jsonb; v_wrong jsonb := '[]'::jsonb; v_gl jsonb := '[]'::jsonb; v_ng int := 0; v_stat jsonb; v_old jsonb;
  v_row jsonb; v_sk text; v_sn text; v_n int;
begin
  select * into r from public.spel_rooms where id = p_room for update;
  if r.id is null or r.phase <> 'vote' or r.game not in ('vem', 'aldrig', 'hellre') then return false; end if;
  -- 1. the answers of the players who are still in the room (a leaver's answer and a vote on a leaver do not count, T02-11)
  if r.game = 'vem' then
    with v as (
      select i.val #>> '{}' as t from public.spel_inputs i join public.spel_players q on q.room_id = i.room_id and q.user_id = i.user_id
       where i.room_id = p_room and i.game_no = r.game_no and i.round = r.round and q.status = 'in'
    ), c as (
      select q.k, q.name, q.ord, (select count(*) from v where v.t = q.k)::int as n from public.spel_players q where q.room_id = p_room and q.status = 'in'
    )
    select jsonb_build_object('counts', coalesce((select jsonb_agg(jsonb_build_object('k', c.k, 'name', c.name, 'n', c.n) order by c.n desc, c.ord) from c where c.n > 0), '[]'::jsonb),
                              'n', (select count(*) from v where v.t is distinct from 'p')::int, 'pass', (select count(*) from v where v.t = 'p')::int),
           coalesce(array(select c.k from c where c.n > 0 and c.n = (select max(n) from c)), '{}'::text[])
      into v_res, v_top;
    v_res := v_res || jsonb_build_object('top', to_jsonb(v_top));
  elsif r.game = 'aldrig' then
    select jsonb_build_object(
      'yes', coalesce(jsonb_agg(jsonb_build_object('k', q.k, 'name', q.name) order by q.ord) filter (where i.val #>> '{}' = 'y'), '[]'::jsonb),
      'no', coalesce(jsonb_agg(jsonb_build_object('k', q.k, 'name', q.name) order by q.ord) filter (where i.val #>> '{}' = 'n'), '[]'::jsonb),
      'pass', count(*) filter (where i.val #>> '{}' = 'p'))
      into v_res
      from public.spel_inputs i join public.spel_players q on q.room_id = i.room_id and q.user_id = i.user_id
     where i.room_id = p_room and i.game_no = r.game_no and i.round = r.round and q.status = 'in';
    v_ny := jsonb_array_length(v_res->'yes'); v_nn := jsonb_array_length(v_res->'no');
    v_truth := v_ny::text;
  else   -- hellre
    select jsonb_build_object(
      'a', coalesce(jsonb_agg(jsonb_build_object('k', q.k, 'name', q.name) order by q.ord) filter (where i.val #>> '{}' = 'a'), '[]'::jsonb),
      'b', coalesce(jsonb_agg(jsonb_build_object('k', q.k, 'name', q.name) order by q.ord) filter (where i.val #>> '{}' = 'b'), '[]'::jsonb),
      'pass', count(*) filter (where i.val #>> '{}' = 'p'))
      into v_res
      from public.spel_inputs i join public.spel_players q on q.room_id = i.room_id and q.user_id = i.user_id
     where i.room_id = p_room and i.game_no = r.game_no and i.round = r.round and q.status = 'in';
    v_na := jsonb_array_length(v_res->'a'); v_nb := jsonb_array_length(v_res->'b');
    v_truth := case when v_na > v_nb then 'a' when v_nb > v_na then 'b' else null end;   -- a tie: nobody guessed right
  end if;
  -- 2. every player in the room: the guess, the points (+1 right; hellre: +1 more for a right guess from the smaller side,
  --    "ensam men klok", T04 change 1), the stats for the end titles (right guesses, answers with / against the gang)
  v_old := case when coalesce((r.sec->'gstat'->>'no')::int, -1) = r.game_no then coalesce(r.sec->'gstat'->'list', '[]'::jsonb) else '[]'::jsonb end;
  v_stat := '[]'::jsonb;
  for p in select q.user_id, q.k, q.name, q.ord from public.spel_players q where q.room_id = p_room and q.status = 'in' and q.seat = 'play' order by q.ord loop
    select i.val #>> '{}' into v_ans from public.spel_inputs i where i.room_id = p_room and i.game_no = r.game_no and i.round = r.round and i.user_id = p.user_id;
    select g.val into v_g from public.spel_guesses g where g.room_id = p_room and g.game_no = r.game_no and g.round = r.round and g.user_id = p.user_id;
    v_ok := case when v_g is null then false
                 when r.game = 'vem' then v_g = any (v_top)
                 else v_truth is not null and v_g = v_truth end;
    v_odd := case when r.game = 'hellre' then v_truth is not null and v_ans in ('a', 'b') and v_ans <> v_truth
                  when r.game = 'aldrig' then v_ans in ('y', 'n') and v_ny <> v_nn and (case when v_ans = 'y' then v_ny < v_nn else v_nn < v_ny end)
                  else false end;
    v_maj := case when r.game = 'hellre' then v_truth is not null and v_ans = v_truth
                  when r.game = 'aldrig' then v_ans in ('y', 'n') and v_ny <> v_nn and not v_odd
                  else false end;
    v_pts := case when v_ok then 1 + (case when r.game = 'hellre' and v_odd then 1 else 0 end) else 0 end;
    if v_g is not null then
      v_ng := v_ng + 1;
      if v_ok then v_right := v_right || jsonb_build_array(jsonb_build_object('k', p.k, 'name', p.name, 'p', v_pts));
      else v_wrong := v_wrong || jsonb_build_array(jsonb_build_object('k', p.k, 'name', p.name)); end if;
      if r.game <> 'vem' then v_gl := v_gl || jsonb_build_array(jsonb_build_object('k', p.k, 'name', p.name, 'g', v_g, 'ok', v_ok)); end if;
    end if;
    if v_pts > 0 then update public.spel_players set score = score + v_pts where room_id = p_room and user_id = p.user_id; end if;
    select e into v_row from jsonb_array_elements(v_old) e where e->>'k' = p.k limit 1;
    v_row := jsonb_build_object('k', p.k, 'name', p.name,
      'r', coalesce((v_row->>'r')::int, 0) + (case when v_ok then 1 else 0 end),
      'g', coalesce((v_row->>'g')::int, 0) + (case when v_g is not null then 1 else 0 end),
      'odd', coalesce((v_row->>'odd')::int, 0) + (case when v_odd then 1 else 0 end),
      'maj', coalesce((v_row->>'maj')::int, 0) + (case when v_maj then 1 else 0 end),
      'n', coalesce((v_row->>'n')::int, 0) + (case when v_ans is not null and v_ans <> 'p' then 1 else 0 end));
    v_stat := v_stat || jsonb_build_array(v_row);
  end loop;
  -- players who left keep their earlier stats (the end list shows the whole game)
  v_stat := v_stat || coalesce((select jsonb_agg(e) from jsonb_array_elements(v_old) e
                                 where not exists (select 1 from jsonb_array_elements(v_stat) s where s->>'k' = e->>'k')), '[]'::jsonb);
  -- 3. aldrig "berätta" (T03 change 1): one of the "Jag har" players may tell the story (an offer, not a penalty: pass is OK)
  if r.game = 'aldrig' and v_ny > 0 then
    select e->>'k', e->>'name' into v_sk, v_sn from jsonb_array_elements(v_res->'yes') e order by random() limit 1;
  end if;
  select count(*)::int into v_n from public.spel_players q where q.room_id = p_room and q.status = 'in' and q.seat = 'play';
  v_res := v_res || jsonb_build_object('gs', jsonb_build_object('v', 1,
    'truth', case when r.game = 'vem' then to_jsonb(v_top) when v_truth is null then 'null'::jsonb else to_jsonb(v_truth) end,
    'ng', v_ng, 'np', v_n, 'right', v_right, 'wrong', v_wrong, 'g', v_gl,
    'story_k', v_sk, 'story_name', v_sn));
  update public.spel_rooms set phase = 'result', v = v + 1, updated_at = now(),
    pub = pub || jsonb_build_object('res', v_res, 'board', public.olnu_spel_board(p_room), 'gstat', v_stat, 'rv', 0),
    sec = sec || jsonb_build_object('gstat', jsonb_build_object('no', r.game_no, 'list', v_stat))
   where id = p_room;
  return true;
end $$;

-- ---------- grants ----------
revoke all on function public.gissa_guess(uuid, text) from public;
revoke all on function public.gissa_step(uuid, int) from public;
revoke all on function public.olnu_gissa_close(uuid) from public;
do $t$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on function public.gissa_guess(uuid, text) from anon';
    execute 'revoke all on function public.gissa_step(uuid, int) from anon';
    execute 'revoke all on function public.olnu_gissa_close(uuid) from anon, authenticated';
    execute 'grant execute on function public.gissa_guess(uuid, text) to authenticated';
    execute 'grant execute on function public.gissa_step(uuid, int) to authenticated';
  end if;
end $t$;

select public.olnu_strip_cr();
