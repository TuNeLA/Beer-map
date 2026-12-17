-- 0554 🎉 Spel rooms: the standard game flow (lane gmspel, owner I-161 + I-162, 17 Dec 2026; plan: ops plan/games/PLAN.md,
-- findings: ops plan/games/review.md GR-02, 03, 04, 07, 09, 11, 19). COORDINATOR-RUN, staging first.
-- Owner: "It's like we're playing Kahoot when we're playing Cards Against Humanity." A late joiner landed IN the running
-- round (cards, answers) with no host OK, any player could start / go on / end, and a sleeping host lost the host role.
--
-- How: every existing function is changed by SPLICES into its live text (like 0342 / 0440): check the marker 'gm0554',
-- replace each anchor that must occur exactly once, run the new text. So this file never copies (and never reverts) other
-- changes. A missing anchor stops the run with an error (no half splice). Anchors were taken from pg_get_functiondef of a
-- local copy = schema snapshot + base + release files + 0342 + 0440 (the review's sim database, same as live per review).
--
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
-- Additive. Safe to run twice. CR LF safe (anchors use E'\n'; olnu_strip_cr at the end). Needs: 0168/0169/0185/0186/0341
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

-- ---------- the splice helper (session only: pg_temp, gone when the session ends) ----------
create or replace function pg_temp.sp0554(p_fn text, p_a text[], p_b text[])
returns void language plpgsql as $f$
declare v_def text; i int;
begin
  v_def := pg_get_functiondef(p_fn::regprocedure);
  if position('gm0554' in v_def) > 0 then return; end if;
  for i in 1 .. array_length(p_a, 1) loop
    if (length(v_def) - length(replace(v_def, p_a[i], ''))) / length(p_a[i]) <> 1 then
      raise exception '% anchor % not found once', p_fn, i;
    end if;
    v_def := replace(v_def, p_a[i], p_b[i]);
  end loop;
  if position('gm0554' in v_def) = 0 then raise exception '% splice has no marker', p_fn; end if;
  execute v_def;
end $f$;

-- ---------- olnu_spel_active: a seated player keeps the seat 90 s in a round, 5 min between rounds ----------
select pg_temp.sp0554('public.olnu_spel_active(uuid)',
  array[E'where p.room_id = p_room and p.status = ''in'' and p.seen_at > now() - interval ''75 seconds'''],
  array[$r$where p.room_id = p_room and p.status = 'in' and p.seat = 'play'   -- gm0554 seat hold (standard flow §5)
                           and p.seen_at > now() - (select case when r.phase in ('pick', 'vote', 'judge') then interval '90 seconds' else interval '5 minutes' end
                                                      from public.spel_rooms r where r.id = p_room)$r$]);

-- ---------- olnu_spel_board / olnu_spel_deal: seated players only ----------
select pg_temp.sp0554('public.olnu_spel_board(uuid)',
  array[E'where p.room_id = p_room and (p.status = ''in'' or p.score > 0);'],
  array[$r$where p.room_id = p_room and ((p.status = 'in' and p.seat in ('play', 'watch')) or p.score > 0);   -- gm0554$r$]);

select pg_temp.sp0554('public.olnu_spel_deal(uuid)',
  array[E'for p in select user_id, hand from public.spel_players where room_id = p_room and status = ''in'' order by ord loop'],
  array[$r$for p in select user_id, hand from public.spel_players where room_id = p_room and status = 'in' and seat = 'play' order by ord loop   -- gm0554 no cards for a request$r$]);

-- ---------- olnu_spel_round: a let-in watcher plays from this round; the judge is always seated ----------
select pg_temp.sp0554('public.olnu_spel_round(uuid)',
  array[E'select * into r from public.spel_rooms where id = p_room for update;\n  if r.game = ''kort'' then',
        E'where p.room_id = p_room and p.status = ''in'' order by (p.ord <= v_jo), p.ord limit 1;'],
  array[$r$select * into r from public.spel_rooms where id = p_room for update;
  update public.spel_players set seat = 'play' where room_id = p_room and status = 'in' and seat = 'watch';   -- gm0554 watcher → player
  if r.game = 'kort' then$r$,
        $r$where p.room_id = p_room and p.status = 'in' and p.seat = 'play' order by (p.ord <= v_jo), p.ord limit 1;$r$]);

-- ---------- olnu_spel_view: seats, server host, requests, watchers; a request sees no game ----------
select pg_temp.sp0554('public.olnu_spel_view(uuid,uuid)',
  array[E'v_force boolean := false; v_c text;',
        E'v_judge := nullif(r.sec->>''judge'', '''')::uuid;',
        E'''on'', p.seen_at > now() - interval ''75 seconds'') order by p.ord), ''[]''::jsonb)\n    into v_players from public.spel_players p where p.room_id = p_room and p.status = ''in'';',
        E'''pub'', r.pub,',
        E'''status'', me.status,',
        E'''hand'', case when r.game = ''kort'' and r.phase <> ''lobby'' then',
        E'''players'', v_players);'],
  array[$r$v_force boolean := false; v_c text; v_act0554 uuid[]; v_h0554 uuid; v_hs0554 timestamptz; v_hide0554 boolean;$r$,
        $r$v_act0554 := public.olnu_spel_active(p_room);   -- gm0554
  v_h0554 := case when r.created_by = any (v_act0554) then r.created_by else v_act0554[1] end;
  select seen_at into v_hs0554 from public.spel_players where room_id = p_room and user_id = v_h0554;
  v_hide0554 := coalesce(me.seat, 'req') in ('req', 'no') and r.phase not in ('lobby', 'end');
  v_judge := nullif(r.sec->>'judge', '')::uuid;$r$,
        $r$'on', p.user_id = any (v_act0554), 'away', p.seen_at < now() - interval '20 seconds') order by p.ord), '[]'::jsonb)
    into v_players from public.spel_players p where p.room_id = p_room and p.status = 'in' and p.seat = 'play';$r$,
        $r$'pub', case when v_hide0554 then '{}'::jsonb else r.pub end,$r$,
        $r$'status', me.status, 'seat', coalesce(me.seat, 'req'), 'req_at', me.req_at,$r$,
        $r$'hand', case when r.game = 'kort' and r.phase <> 'lobby' and me.seat = 'play' then$r$,
        $r$'players', v_players, 'v554', 1,
    'host_k', (select k from public.spel_players where room_id = p_room and user_id = v_h0554),
    'host_away', coalesce(v_hs0554 < now() - interval '45 seconds', false),
    'min', case when r.game in ('kort', 'vem') then 3 else 2 end, 'max', public.olnu_spel_max(r.game),
    'watch', (select coalesce(jsonb_agg(jsonb_build_object('k', p.k, 'name', p.name) order by p.ord), '[]'::jsonb)
                from public.spel_players p where p.room_id = p_room and p.status = 'in' and p.seat = 'watch'),
    'reqs', (select coalesce(jsonb_agg(jsonb_build_object('k', p.k, 'name', p.name, 'at', p.req_at) order by p.req_at), '[]'::jsonb)
               from public.spel_players p where p.room_id = p_room and p.status = 'in' and p.seat = 'req' and p.seen_at > now() - interval '5 minutes'));$r$]);

-- ---------- spel_group: seated count, the host's name, the seat, requests for the host ----------
select pg_temp.sp0554('public.spel_group(uuid)',
  array[E'from public.spel_players p where p.room_id = r.id and p.status = ''in'' and p.seen_at > now() - interval ''75 seconds'';',
        E'''is_in'', v_in));'],
  array[$r$from public.spel_players p where p.room_id = r.id and p.user_id = any (public.olnu_spel_active(r.id));   -- gm0554$r$,
        $r$'is_in', v_in, 'v554', 1,
    'seat', (select p.seat from public.spel_players p where p.room_id = r.id and p.user_id = v_uid and p.status = 'in'),
    'host_name', (select p.name from public.spel_players p where p.room_id = r.id and p.user_id = public.olnu_spel_host(r.id)),
    'min', case when r.game in ('kort', 'vem') then 3 else 2 end, 'max', public.olnu_spel_max(r.game),
    'reqs', case when v_uid = public.olnu_spel_host(r.id) then
      (select coalesce(jsonb_agg(jsonb_build_object('k', p.k, 'name', p.name, 'at', p.req_at) order by p.req_at), '[]'::jsonb)
         from public.spel_players p where p.room_id = r.id and p.status = 'in' and p.seat = 'req' and p.seen_at > now() - interval '5 minutes')
      else '[]'::jsonb end));$r$]);

-- ---------- spel_state: lobby / end = a seat for everybody; a seat that was not kept = a new request ----------
select pg_temp.sp0554('public.spel_state(uuid,integer)',
  array[E'\n  if me.seen_at < now() - interval ''10 seconds'' then\n    update public.spel_players set seen_at = now() where room_id = p_room and user_id = v_uid;'],
  array[$r$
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
    update public.spel_players set seen_at = now() where room_id = p_room and user_id = v_uid;$r$]);

-- ---------- spel_open: lobby = a seat, running game = a request; one live room per group ----------
select pg_temp.sp0554('public.spel_open(uuid,text)',
  array[E'me public.spel_players; v_ord int;',
        E'\n  if r.id is null then\n    insert into public.spel_rooms',
        E'\n  select * into me from public.spel_players where room_id = r.id and user_id = v_uid;\n  if me.user_id is null then\n    select coalesce(max(ord), 0) + 1 into v_ord from public.spel_players where room_id = r.id;\n    insert into public.spel_players (room_id, user_id, k, name, ord) values (r.id, v_uid, public.olnu_spel_k(r.id, v_uid), coalesce(v_name, ''Soldat''), v_ord);\n  elsif me.status <> ''in'' or me.seen_at < now() - interval ''10 seconds'' or me.name <> coalesce(v_name, me.name) then\n    update public.spel_players set status = ''in'', seen_at = now(), name = coalesce(v_name, name) where room_id = r.id and user_id = v_uid;\n  end if;\n  if me.user_id is null or me.status <> ''in'' then'],
  array[$r$me public.spel_players; v_ord int; v_seat0554 text; v_run0554 boolean; v_live0554 jsonb; v_n0554 int;$r$,
        $r$
  if r.id is null and to_regprocedure('public.olnu_group_live_room(uuid)') is not null then   -- gm0554 one live room per group (0556)
    execute 'select to_jsonb(public.olnu_group_live_room($1))' into v_live0554 using p_group_id;
    if v_live0554 is not null and jsonb_typeof(v_live0554) <> 'null' and v_live0554 <> 'false'::jsonb
       and not (jsonb_typeof(v_live0554) = 'object'
                and coalesce(v_live0554->>'id', v_live0554->>'room_id', v_live0554->>'room', v_live0554->>'code') is null) then
      raise exception 'room_exists';
    end if;
  end if;
  if r.id is null then
    insert into public.spel_rooms$r$,
        $r$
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
  if me.user_id is null or me.status <> 'in' or me.seat is distinct from v_seat0554 then$r$]);

-- ---------- spel_act: host-only steps, seated-only answers, join requests ----------
select pg_temp.sp0554('public.spel_act(uuid,text,text,jsonb)',
  array[E'v_cfg jsonb; v_sec jsonb; v_view jsonb;',
        E'\n  v_view := public.olnu_spel_view(p_room, v_uid);\n',
        E'if v_n < (case when v_game in (''kort'', ''vem'') then 3 else 2 end) then raise exception ''too_few''; end if;',
        E'update public.spel_players set score = 0, hand = ''{}''::int[] where room_id = p_room;',
        E'p.k = p_val and p.status = ''in'')',
        E'elsif p_act = ''end'' then\n    if r.phase = ''lobby'' then raise exception ''not_now''; end if;\n    update public.spel_rooms set phase = ''end'', v = v + 1, updated_at = now(), pub = pub || jsonb_build_object(''board'', public.olnu_spel_board(p_room))',
        E'elsif p_act = ''lobby'' then\n    if r.phase <> ''end'' then raise exception ''not_now''; end if;'],
  array[$r$v_cfg jsonb; v_sec jsonb; v_view jsonb; v_h0554 uuid; v_can0554 boolean; t0554 public.spel_players; v_n0554 int;$r$,
        $r$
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
$r$,
        $r$if v_n < (case when v_game in ('kort', 'vem') then 3 else 2 end) then raise exception 'too_few'; end if;
    if v_n > public.olnu_spel_max(v_game) then raise exception 'too_many'; end if;   -- gm0554 GR-19$r$,
        $r$update public.spel_players set score = 0, hand = '{}'::int[] where room_id = p_room;
    update public.spel_players set seat = 'play' where room_id = p_room and status = 'in' and seat in ('watch', 'req');$r$,
        $r$p.k = p_val and p.status = 'in' and p.seat = 'play')$r$,
        $r$elsif p_act = 'end' then
    if r.phase = 'lobby' then raise exception 'not_now'; end if;
    update public.spel_rooms set phase = 'end', v = v + 1, updated_at = now(), pub = pub || jsonb_build_object('board', public.olnu_spel_board(p_room),
      'aborted', not (r.game <> 'kort' and r.phase = 'result' and r.round >= r.goal))$r$,
        $r$elsif p_act = 'lobby' then
    if r.phase <> 'end' then raise exception 'not_now'; end if;
    update public.spel_players set seat = 'play' where room_id = p_room and status = 'in' and seat <> 'play';   -- back in the lobby: a seat for all$r$]);

select public.olnu_strip_cr();
