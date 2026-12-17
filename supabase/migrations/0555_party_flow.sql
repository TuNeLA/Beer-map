-- 0555 (lane gmparty, owner I-161 / I-162, 17 Dec 2026): 🎲 Party rooms follow the standard game flow
-- (pintsnow-ops plan/games/PLAN.md "The standard flow", review GR-03, GR-07, GR-18, GR-19). COORDINATOR-RUN, staging first.
-- Additive and idempotent: new table + new helper functions + marker splices (/*gm0555*/) into the LIVE function bodies with
-- public.olnu_fixmo_patch (0481: CR-safe, every anchor must be found exactly once, a 2nd run says "skip").
-- So this file never copies (and never reverts) other changes (0440 gm0440 splices stay).
-- Sources (pg_get_functiondef after base + all release files, local rehearsal DB, 17 Dec), md5 of the text:
--   party_join 6b2e1db6 · party_create 500604bd · party_state c1aa9b37 · party_act 8f7a4a23 · party_group d752a2ff
--   olnu_party_view 3c7a5bb6 · olnu_s510_age_tg 4371e9c2 (0510, used as it is)
-- What it changes:
--   GR-03 join during a game = a REQUEST. party_join on a running room (phase not lobby / end) for a person who is not
--         seated (new, or left / kicked) stores a row in party_reqs and answers {req:{status:'ask'}} (no seat, no data).
--         The host gets the open requests in olnu_party_view.reqs and answers with party_act 'let' / 'deny' (p_val = k).
--         'let' = status 'wait' now (watches, no secret data) and a seat at the next game (owner default B10).
--         party_state for a person with an open / denied request answers the small request view (not 'not_in_room').
--         In the lobby and on the end screen a join is still one tap, no request (research §3.3).
--   GR-07 a sleeping host keeps the host role while his seat is kept: 90 s in a round, 5 min in the lobby / end
--         (olnu_party_grace). Before: 60 s (handover in party_state) and 45 s (other players could steer).
--   GR-18 18+: the 0510 age trigger function (olnu_s510_age_tg, raise 'age_blocked') now also runs on party_players and
--         party_reqs inserts (party_create, party_join, a request). Before: only group_members had it.
--   GR-19 server max players per game (olnu_party_max: Radarn 12, the others 16): party_act 'start' raises 'too_many'.
--   Early end: party_act 'abort' (host only, a running game) = phase 'end' with pub.aborted, no winner, no results row.
--   One live room per group across both systems: party_create asks public.olnu_group_live_room(group) when it exists
--         (0556, lane gminvite; checked with to_regprocedure at run time) and raises 'game_live' when another game runs.
--         The old "a room seen in the last 2 min" rule (gm0440) now uses 5 min (= the lobby seat time).
-- Old clients keep working: new keys only; 'let' / 'deny' / 'abort' are new acts; a request answer has no 'me' (an old
-- client shows its "Hoppsan" line, then the next poll), see docs/js/party-ui.js for the new client.

-- ---------- requests to join a running game ----------
create table if not exists public.party_reqs (
  room_id uuid not null references public.party_rooms (id),
  user_id uuid not null,
  k text not null,
  name text not null,
  status text not null default 'ask' check (status in ('ask', 'ok', 'no')),
  at timestamptz not null default now(),
  decided_at timestamptz,
  primary key (room_id, user_id)
);
create index if not exists party_reqs_room_k on public.party_reqs (room_id, k);
alter table public.party_reqs enable row level security;
revoke all on table public.party_reqs from public;
do $g$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on table public.party_reqs from anon, authenticated';
  end if;
end $g$;

-- ---------- GR-18: the 18+ check on every party seat and request (same trigger function as group_members, 0510) ----------
do $g$ begin
  if to_regprocedure('public.olnu_s510_age_tg()') is not null then
    execute 'create or replace trigger olnu_s555_age_party before insert on public.party_players for each row execute function public.olnu_s510_age_tg()';
    execute 'create or replace trigger olnu_s555_age_preq before insert on public.party_reqs for each row execute function public.olnu_s510_age_tg()';
  end if;
end $g$;

-- ---------- helpers ----------
-- GR-07: how long a quiet seat (and the host role) is kept: 5 min in the lobby / on the end screen, 90 s in a round.
create or replace function public.olnu_party_grace(p_phase text)
returns interval language sql immutable set search_path = public as $$
  select case when p_phase in ('lobby', 'end') then interval '5 minutes' else interval '90 seconds' end;
$$;

-- GR-19: max players per game (the list in party-ui.js GAMES: Radarn 3–12, the others 3–16).
create or replace function public.olnu_party_max(p_game text)
returns int language sql immutable set search_path = public as $$
  select case when p_game = 'vagen' then 12 else 16 end;
$$;

-- The request view: what a person who asked to join sees (no players, no game data).
create or replace function public.olnu_party_reqview(p_room uuid, p_uid uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare r public.party_rooms; q public.party_reqs; v_host text; v_st text;
begin
  select * into r from public.party_rooms where id = p_room;
  select * into q from public.party_reqs where room_id = p_room and user_id = p_uid;
  if r.id is null or q.user_id is null then raise exception 'not_in_room'; end if;
  select p.name into v_host from public.party_players p where p.room_id = p_room and p.user_id = r.host;
  v_st := case when q.status = 'ask' and q.at <= now() - interval '2 minutes' then 'gone' else q.status end;
  return jsonb_build_object('req', jsonb_build_object('status', v_st, 'name', q.name, 'at', q.at),
    'v', r.v, 'id', r.id, 'code', r.code, 'game', r.game, 'phase', r.phase, 'round', r.round, 'group_id', r.group_id,
    'host_name', v_host, 'closed', r.closed or r.expires_at <= now());
end $$;

-- GR-03: store (or renew) a request. A "no" stays for 2 min (no spam to the host). Bumps v: the host's poll redraws.
create or replace function public.olnu_party_ask(p_room uuid, p_uid uuid, p_name text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare q public.party_reqs;
begin
  select * into q from public.party_reqs where room_id = p_room and user_id = p_uid for update;
  if q.user_id is not null and q.status = 'no' and q.decided_at > now() - interval '2 minutes' then
    return public.olnu_party_reqview(p_room, p_uid);
  end if;
  if q.user_id is not null and q.status = 'ask' and q.at > now() - interval '2 minutes' then
    return public.olnu_party_reqview(p_room, p_uid);
  end if;
  insert into public.party_reqs (room_id, user_id, k, name, status, at, decided_at)
  values (p_room, p_uid, public.olnu_party_k(p_room, p_uid), p_name, 'ask', now(), null)
  on conflict (room_id, user_id) do update set status = 'ask', at = now(), decided_at = null, name = excluded.name, k = excluded.k;
  update public.party_rooms set v = v + 1, updated_at = now() where id = p_room;
  return public.olnu_party_reqview(p_room, p_uid);
end $$;

-- The open requests for the host view: [{k, name, at}], oldest first, max 6.
create or replace function public.olnu_party_reqs(p_room uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('k', x.k, 'name', x.name, 'at', x.at) order by x.at), '[]'::jsonb)
    from (select q.k, q.name, q.at from public.party_reqs q
           where q.room_id = p_room and q.status = 'ask' and q.at > now() - interval '2 minutes'
           order by q.at limit 6) x;
$$;

-- The new host acts: 'let' / 'deny' a request (p_val = its k), 'abort' = end a running game early (no winner).
-- party_act checks the host first (v_can) and locks the room row.
create or replace function public.olnu_party_act555(p_room uuid, p_act text, p_val text)
returns void language plpgsql security definer set search_path = public as $$
declare r public.party_rooms; q public.party_reqs; v_old public.party_players; v_n int; v_st text;
begin
  select * into r from public.party_rooms where id = p_room;
  if p_act = 'abort' then
    if r.phase in ('lobby', 'end') then raise exception 'not_now'; end if;
    update public.party_rooms set phase = 'end', step = 0, v = v + 1, updated_at = now(),
           pub = jsonb_build_object('aborted', true, 'rk', null, 'winners', '[]'::jsonb), sec = '{}'::jsonb
     where id = p_room;
    return;
  end if;
  select * into q from public.party_reqs where room_id = p_room and k = p_val for update;
  if q.user_id is null or q.status <> 'ask' then raise exception 'not_now'; end if;
  if p_act = 'deny' then
    update public.party_reqs set status = 'no', decided_at = now() where room_id = p_room and user_id = q.user_id;
  else
    select count(*) into v_n from public.party_players p where p.room_id = p_room and p.status <> 'left' and p.user_id <> q.user_id;
    if v_n >= 16 then raise exception 'room_full'; end if;
    v_st := case when r.phase in ('lobby', 'end') then 'in' else 'wait' end;
    select * into v_old from public.party_players where room_id = p_room and user_id = q.user_id;
    if v_old.user_id is null then
      insert into public.party_players (room_id, user_id, k, name, status, ord)
      values (p_room, q.user_id, public.olnu_party_k(p_room, q.user_id), q.name, v_st, 900);
    elsif v_old.status = 'left' then
      update public.party_players set status = v_st, is_host = false, in_game = false, seen_at = now()
       where room_id = p_room and user_id = q.user_id;
    end if;
    update public.party_reqs set status = 'ok', decided_at = now() where room_id = p_room and user_id = q.user_id;
  end if;
  update public.party_rooms set v = v + 1, updated_at = now() where id = p_room;
end $$;

-- GR-19: too many seated players for this game → 'too_many' (the host kicks one, or picks another game).
create or replace function public.olnu_party_maxok(p_room uuid, p_data jsonb)
returns void language plpgsql stable security definer set search_path = public as $$
declare r public.party_rooms; v_game text; v_n int;
begin
  select * into r from public.party_rooms where id = p_room;
  v_game := coalesce(nullif(p_data->>'game', ''), r.game);
  select count(*) into v_n from public.party_players p where p.room_id = p_room and p.status <> 'left';
  if lower(coalesce(p_data->'opts'->>'tv', '')) in ('true', 't', '1') then v_n := v_n - 1; end if;
  if v_n > public.olnu_party_max(v_game) then raise exception 'too_many'; end if;
end $$;

-- One live game per group across both systems: true = another game (not a 🎲 party room) runs in this group.
-- Asks public.olnu_group_live_room(uuid) (0556, lane gminvite) when it exists. Accepted answers: null / false = free;
-- an object with 'sys' (or 'system') = 'party' = a party room (the party rules below handle it); any other non-empty
-- answer (true, 'spel', an object of a spel room, a uuid that is not a party room) = another game is live.
create or replace function public.olnu_party_other_live(p_group uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare v jsonb; v_sys text;
begin
  if p_group is null or to_regprocedure('public.olnu_group_live_room(uuid)') is null then return false; end if;
  execute 'select to_jsonb(public.olnu_group_live_room($1))' into v using p_group;
  if v is null or v = 'null'::jsonb or v = 'false'::jsonb or v = '{}'::jsonb or v = '""'::jsonb then return false; end if;
  if jsonb_typeof(v) = 'object' then
    v_sys := coalesce(v->>'sys', v->>'system', v->>'kind');
    if v_sys is null and (v ? 'room' and jsonb_typeof(v->'room') in ('object', 'null')) then
      if v->'room' is null or v->'room' = 'null'::jsonb then return false; end if;
      v_sys := coalesce(v->'room'->>'sys', v->'room'->>'system', v->'room'->>'kind');
    end if;
    return coalesce(v_sys, '') <> 'party';
  end if;
  if jsonb_typeof(v) = 'string' then
    if v #>> '{}' = 'party' then return false; end if;
    if v #>> '{}' ~ '^[0-9a-f-]{36}$' and exists (select 1 from public.party_rooms x where x.id = (v #>> '{}')::uuid) then return false; end if;
  end if;
  return true;
end $$;

do $g$
declare f text;
begin
  foreach f in array array['olnu_party_reqview(uuid,uuid)', 'olnu_party_ask(uuid,uuid,text)', 'olnu_party_reqs(uuid)',
      'olnu_party_act555(uuid,text,text)', 'olnu_party_maxok(uuid,jsonb)', 'olnu_party_other_live(uuid)',
      'olnu_party_grace(text)', 'olnu_party_max(text)'] loop
    execute 'revoke all on function public.' || f || ' from public';
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute 'revoke all on function public.' || f || ' from anon, authenticated';
    end if;
  end loop;
end $g$;

-- ---------- party_join: a join during a running game = a request (GR-03) ----------
select public.olnu_fixmo_patch('public.party_join(text, text)', '/*gm0555*/',
  array[$a$
  if v_old.user_id is null then
    select count(*) into v_n$a$],
  array[$a$
  if r.phase not in ('lobby', 'end') and (v_old.user_id is null or v_old.status = 'left') then   /*gm0555*/ -- GR-03: ask the host
    return public.olnu_party_ask(r.id, v_uid, v_name);
  end if;
  if v_old.user_id is null then
    select count(*) into v_n$a$]);

-- ---------- party_state: request view; the host keeps the role while his seat is kept (GR-07); host_quiet (> 40 s) ----------
select public.olnu_fixmo_patch('public.party_state(uuid, integer)', '/*gm0555*/',
  array[$a$if me.user_id is null or me.status = 'left' then raise exception 'not_in_room'; end if;$a$,
        $a$h0440.seen_at < now() - interval '60 seconds' then$a$,
        $a$h.seen_at < now() - interval '45 seconds' into v_away$a$,
        $a$return jsonb_build_object('same', true, 'v', r.v, 'host_away', coalesce(v_away, true));$a$],
  array[$a$if me.user_id is null or me.status = 'left' then
    if exists (select 1 from public.party_reqs q where q.room_id = p_room and q.user_id = v_uid and q.status in ('ask', 'no')) then   /*gm0555*/
      return public.olnu_party_reqview(p_room, v_uid);
    end if;
    raise exception 'not_in_room';
  end if;$a$,
        $a$h0440.seen_at < now() - public.olnu_party_grace(r.phase) then$a$,
        $a$h.seen_at < now() - public.olnu_party_grace(r.phase) into v_away$a$,
        $a$return jsonb_build_object('same', true, 'v', r.v, 'host_away', coalesce(v_away, true),
      'host_quiet', exists (select 1 from public.party_players h where h.room_id = p_room and h.user_id = r.host and h.seen_at < now() - interval '40 seconds'));$a$]);

-- ---------- party_act: host grace (GR-07), let / deny / abort, max players (GR-19) ----------
select public.olnu_fixmo_patch('public.party_act(uuid, text, text, jsonb)', '/*gm0555*/',
  array[$a$h.seen_at < now() - interval '45 seconds';$a$,
        $a$if p_act in ('start', 'next', 'tovote', 'accept', 'all', 'lobby', 'game', 'kick') and not v_can$a$,
        $a$if p_act = 'start' then
    perform public.olnu_party_start($a$,
        $a$
  elsif p_act = 'kick' then$a$],
  array[$a$h.seen_at < now() - public.olnu_party_grace(r.phase);   /*gm0555*/$a$,
        $a$if p_act in ('start', 'next', 'tovote', 'accept', 'all', 'lobby', 'game', 'kick', 'let', 'deny', 'abort') and not v_can$a$,
        $a$if p_act = 'start' then
    perform public.olnu_party_maxok(p_room, coalesce(p_data, '{}'::jsonb));
    perform public.olnu_party_start($a$,
        $a$
  elsif p_act in ('let', 'deny', 'abort') then
    perform public.olnu_party_act555(p_room, p_act, p_val);
  elsif p_act = 'kick' then$a$]);

-- ---------- party_create: one live game per group (0556), the 2 min rule = 5 min ----------
select public.olnu_fixmo_patch('public.party_create(uuid, text, text)', '/*gm0555*/',
  array[$a$  if p_group_id is not null and exists (select 1 from public.party_rooms x where x.group_id = p_group_id and not x.closed$a$,
        $a$q.seen_at > now() - interval '2 minutes')) then raise exception 'room_exists'; end if;$a$],
  array[$a$  if p_group_id is not null and public.olnu_party_other_live(p_group_id) then raise exception 'game_live'; end if;   /*gm0555*/
  if p_group_id is not null and exists (select 1 from public.party_rooms x where x.group_id = p_group_id and not x.closed$a$,
        $a$q.seen_at > now() - interval '5 minutes')) then raise exception 'room_exists'; end if;$a$]);

-- ---------- olnu_party_view: open requests for the host, host grace, max players ----------
select public.olnu_fixmo_patch('public.olnu_party_view(uuid, uuid)', '/*gm0555*/',
  array[$a$h.seen_at < now() - interval '45 seconds';$a$,
        $a$'players', v_players, 'pub', v_pub, 'priv', v_priv);$a$],
  array[$a$h.seen_at < now() - public.olnu_party_grace(r.phase);   /*gm0555*/$a$,
        $a$'players', v_players, 'pub', v_pub, 'priv', v_priv,
    'reqs', case when me.is_host then public.olnu_party_reqs(p_room) else '[]'::jsonb end, 'max', public.olnu_party_max(r.game));$a$]);

-- ---------- party_group: round + max + my request (the group card and the join path) ----------
select public.olnu_fixmo_patch('public.party_group(uuid)', '/*gm0555*/',
  array[$a$'n', v_n, 'host_name', v_host,$a$],
  array[$a$'n', v_n, 'host_name', v_host, 'round', r.round, 'max', public.olnu_party_max(r.game) /*gm0555*/,
    'req', (select q.status from public.party_reqs q where q.room_id = r.id and q.user_id = v_uid),$a$]);

select public.olnu_strip_cr();
