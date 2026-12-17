-- 0555 (lane gmparty, owner I-161 / I-162, 17 Dec 2026): 🎲 Party rooms follow the standard game flow
-- (pintsnow-ops plan/games/PLAN.md "The standard flow", review GR-03, GR-07, GR-18, GR-19). COORDINATOR-RUN, staging first.
-- Additive and idempotent: new table + new helper functions + 6 full CREATE OR REPLACE (rule A3, scripts/ci/no-anchor-patch.mjs).
-- Each replaced function = its LIVE text (pg_get_functiondef after base + all release files incl. the 0440 gm0440 splices,
-- local rehearsal DB, 17 Dec) with the /*gm0555*/ lines added. Nothing else changed. md5 of the source text:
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

-- ---------- party_join (source: live text, md5 6b2e1db6): a join during a running game = a request (GR-03) ----------
CREATE OR REPLACE FUNCTION public.party_join(p_code text, p_name text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := public.olnu_uid(); v_code text; r public.party_rooms; v_name text; v_gname text; v_n int; v_old public.party_players;
  v_base text; v_i int := 1;
begin
  if not public.olnu_party_lim(v_uid, 'join', 30, interval '10 minutes') then raise exception 'slow_down'; end if;
  v_code := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z]', '', 'g'));
  if length(v_code) <> 4 then raise exception 'room_not_found'; end if;
  select * into r from public.party_rooms where code = v_code and not closed and expires_at > now()
   order by created_at desc limit 1 for update;
  if r.id is null then raise exception 'room_not_found'; end if;
  select * into v_old from public.party_players where room_id = r.id and user_id = v_uid;
  if r.group_id is not null then
    select gm.display_name into v_gname from public.group_members gm where gm.group_id = r.group_id and gm.user_id = v_uid;
    if v_gname is null and public.olnu_evg_member(r.group_id, v_uid) then v_gname := public.olnu_friend_name(v_uid); end if;
  end if;
  v_name := public.olnu_party_name(coalesce(nullif(btrim(coalesce(p_name, '')), ''), v_gname, v_old.name));
  if v_name is null then raise exception 'invalid_name'; end if;
  v_base := v_name;
  while exists (select 1 from public.party_players p where p.room_id = r.id and p.user_id <> v_uid and p.status <> 'left'
                 and lower(p.name) = lower(v_name)) loop
    v_i := v_i + 1; v_name := left(v_base, 17) || ' ' || v_i;
  end loop;
  if r.phase not in ('lobby', 'end') and (v_old.user_id is null or v_old.status = 'left') then   /*gm0555*/ -- GR-03: ask the host
    return public.olnu_party_ask(r.id, v_uid, v_name);
  end if;
  if v_old.user_id is null then
    select count(*) into v_n from public.party_players p where p.room_id = r.id and p.status <> 'left';
    if v_n >= 16 then raise exception 'room_full'; end if;
    insert into public.party_players (room_id, user_id, k, name, status, ord)
    values (r.id, v_uid, public.olnu_party_k(r.id, v_uid), v_name, case when r.phase in ('lobby', 'end') then 'in' else 'wait' end, 900);
  else
    update public.party_players set name = v_name, seen_at = now(),
           status = case when status = 'left' then case when r.phase in ('lobby', 'end') then 'in' else 'wait' end else status end
     where room_id = r.id and user_id = v_uid;
  end if;
  update public.party_rooms set v = v + 1, updated_at = now() where id = r.id;
  return public.olnu_party_view(r.id, v_uid);
end; $function$;

-- ---------- party_state (source md5 c1aa9b37, incl. gm0440): request view; host keeps the role while his seat is kept (GR-07); host_quiet ----------
CREATE OR REPLACE FUNCTION public.party_state(p_room uuid, p_v integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_uid uuid := public.olnu_uid(); r public.party_rooms; me public.party_players; v_away boolean; h0440 public.party_players; v_new0440 uuid;
begin
  select * into r from public.party_rooms where id = p_room;
  if r.id is null then raise exception 'room_not_found'; end if;
  select * into me from public.party_players where room_id = p_room and user_id = v_uid;
  if me.user_id is null or me.status = 'left' then
    if exists (select 1 from public.party_reqs q where q.room_id = p_room and q.user_id = v_uid and q.status in ('ask', 'no')) then   /*gm0555*/
      return public.olnu_party_reqview(p_room, v_uid);
    end if;
    raise exception 'not_in_room';
  end if;
  if r.closed or r.expires_at <= now() then
    return jsonb_build_object('closed', true, 'expired', r.expires_at <= now(), 'v', r.v, 'id', r.id, 'code', r.code);
  end if;
  if me.seen_at < now() - interval '10 seconds' then
    update public.party_players set seen_at = now() where room_id = p_room and user_id = v_uid;
  end if;
  -- gm0440 GM1: the host left or went quiet (> 60 s): the next player takes over, in his own poll (one writer)
  select * into h0440 from public.party_players where room_id = p_room and user_id = r.host;
  if h0440.user_id is null or h0440.status = 'left' or h0440.seen_at < now() - public.olnu_party_grace(r.phase) then
    select p.user_id into v_new0440 from public.party_players p
     where p.room_id = p_room and p.status <> 'left' and p.user_id <> r.host and p.seen_at > now() - interval '30 seconds'
     order by (p.status = 'tv'), p.ord, p.joined_at limit 1;
    if v_new0440 = v_uid then
      update public.party_players set is_host = false,
             status = case when status = 'tv' then case when r.phase in ('lobby', 'end') then 'in' else 'wait' end else status end
       where room_id = p_room and user_id = r.host;
      update public.party_players set is_host = true where room_id = p_room and user_id = v_uid;
      update public.party_rooms set host = v_uid, v = v + 1, updated_at = now() where id = p_room returning * into r;
    end if;
  end if;
  if coalesce(p_v, 0) = r.v then
    select h.status = 'left' or h.seen_at < now() - public.olnu_party_grace(r.phase) into v_away
      from public.party_players h where h.room_id = p_room and h.user_id = r.host;
    return jsonb_build_object('same', true, 'v', r.v, 'host_away', coalesce(v_away, true),
      'host_quiet', exists (select 1 from public.party_players h where h.room_id = p_room and h.user_id = r.host and h.seen_at < now() - interval '40 seconds'));
  end if;
  return public.olnu_party_view(p_room, v_uid);
end; $function$;

-- ---------- party_act (source md5 8f7a4a23, incl. gm0440): host grace (GR-07), let / deny / abort, max players (GR-19) ----------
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
      if v_t is null or v_t = v_uid then raise exception 'invalid_vote'; end if;
      if not exists (select 1 from public.party_players p where p.room_id = p_room and p.user_id = v_t and p.status = 'in') then
        raise exception 'invalid_vote';
      end if;
      v_val := p_val;
    elsif p_act = 'answer' then
      if r.phase <> 'write' then raise exception 'not_now'; end if;
      if r.game = 'hatten' and r.pub->>'pk' = 'w' then
        if public.olnu_party_uid(p_room, p_val) is null then raise exception 'invalid_answer'; end if;
        v_val := p_val;
      else
        v_val := public.olnu_party_text(p_val, case when r.game = 'flocken' then 30 else 60 end);
        if v_val is null then raise exception 'invalid_answer'; end if;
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
  else
    raise exception 'invalid_act';
  end if;
  return public.olnu_party_view(p_room, v_uid);
end; $function$;

-- ---------- party_create (source md5 500604bd, incl. gm0440): one live game per group (0556), the 2 min rule = 5 min ----------
CREATE OR REPLACE FUNCTION public.party_create(p_group_id uuid DEFAULT NULL::uuid, p_name text DEFAULT NULL::text, p_game text DEFAULT 'imposter'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := public.olnu_uid(); v_name text; v_code text; v_id uuid; v_try int := 0; v_gname text;
  v_abc text := 'ABCDEFGHJKLMNPQRSTUVWXYZ';
begin
  if p_game is null or p_game not in ('imposter', 'survivor', 'hatten', 'flocken', 'vagen') then raise exception 'invalid_game'; end if;
  if p_group_id is not null then
    select gm.display_name into v_gname from public.group_members gm where gm.group_id = p_group_id and gm.user_id = v_uid;
    if not found then
      if public.olnu_evg_member(p_group_id, v_uid) then v_gname := public.olnu_friend_name(v_uid);
      else raise exception 'not_member'; end if;
    end if;
  end if;
  v_name := public.olnu_party_name(coalesce(nullif(btrim(coalesce(p_name, '')), ''), v_gname));
  if v_name is null then raise exception 'invalid_name'; end if;
  if p_group_id is not null and public.olnu_party_other_live(p_group_id) then raise exception 'game_live'; end if;   /*gm0555*/
  if p_group_id is not null and exists (select 1 from public.party_rooms x where x.group_id = p_group_id and not x.closed   -- gm0440 GM1
       and x.expires_at > now() and x.host <> v_uid and exists (select 1 from public.party_players q where q.room_id = x.id
       and q.status <> 'left' and q.seen_at > now() - interval '5 minutes')) then raise exception 'room_exists'; end if;
  if not public.olnu_party_lim(v_uid, 'create', 15, interval '1 hour') then raise exception 'slow_down'; end if;
  update public.party_rooms set closed = true, v = v + 1, updated_at = now()
   where host = v_uid and not closed and expires_at > now();
  loop
    v_try := v_try + 1;
    v_code := '';
    for i in 1..4 loop v_code := v_code || substr(v_abc, 1 + floor(random() * length(v_abc))::int, 1); end loop;
    exit when not exists (select 1 from public.party_rooms r where r.code = v_code and not r.closed and r.expires_at > now());
    if v_try > 40 then raise exception 'busy'; end if;
  end loop;
  insert into public.party_rooms (code, host, group_id, game) values (v_code, v_uid, p_group_id, p_game) returning id into v_id;
  insert into public.party_players (room_id, user_id, k, name, is_host, status, ord)
  values (v_id, v_uid, public.olnu_party_k(v_id, v_uid), v_name, true, 'in', 0);
  return public.olnu_party_view(v_id, v_uid);
end; $function$;

-- ---------- olnu_party_view (source md5 3c7a5bb6): open requests for the host, host grace, max players ----------
CREATE OR REPLACE FUNCTION public.olnu_party_view(p_room uuid, p_uid uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r public.party_rooms; me public.party_players; h public.party_players;
  v_need uuid[]; v_done uuid[]; v_pub jsonb; v_priv jsonb := '{}'::jsonb; v_players jsonb; v_mine text; v_imps uuid[];
  v_away boolean; v_idx int;
begin
  select * into r from public.party_rooms where id = p_room;
  select * into me from public.party_players where room_id = p_room and user_id = p_uid;
  select * into h from public.party_players where room_id = p_room and user_id = r.host;
  v_need := public.olnu_party_need(p_room);
  v_done := coalesce(array(select i.user_id from public.party_inputs i
                            where i.room_id = p_room and i.game_no = r.game_no and i.rk = r.pub->>'rk'), '{}'::uuid[]);
  v_away := h.user_id is null or h.status = 'left' or h.seen_at < now() - public.olnu_party_grace(r.phase);   /*gm0555*/
  select coalesce(jsonb_agg(jsonb_build_object('k', p.k, 'name', p.name, 'is_host', p.is_host, 'status', p.status,
           'in_game', p.in_game, 'score', p.score, 'wins', p.wins, 'is_me', p.user_id = p_uid,
           'done', p.user_id = any (v_done), 'need', p.user_id = any (v_need), 'on', p.seen_at > now() - interval '40 seconds')
           order by p.is_host desc, p.ord, p.joined_at), '[]'::jsonb)
    into v_players from public.party_players p where p.room_id = p_room and p.status <> 'left';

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

  return jsonb_build_object('v', r.v, 'now', now(), 'id', r.id, 'code', r.code, 'game', r.game, 'phase', r.phase,
    'round', r.round, 'step', r.step, 'game_no', r.game_no, 'opts', r.opts, 'expires_at', r.expires_at,
    'group_id', r.group_id, 'closed', r.closed or r.expires_at <= now(),
    'host_k', h.k, 'host_name', h.name, 'host_away', v_away,
    'me', jsonb_build_object('k', me.k, 'name', me.name, 'is_host', me.is_host, 'status', me.status, 'in_game', me.in_game,
      'score', me.score, 'wins', me.wins, 'can_host', me.is_host or (v_away and me.status in ('in', 'out', 'wait', 'tv'))),
    'players', v_players, 'pub', v_pub, 'priv', v_priv,
    'reqs', case when me.is_host then public.olnu_party_reqs(p_room) else '[]'::jsonb end, 'max', public.olnu_party_max(r.game));
end; $function$;

-- ---------- party_group (source md5 d752a2ff): round + max + my request (the group card and the join path) ----------
CREATE OR REPLACE FUNCTION public.party_group(p_group_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_uid uuid := public.olnu_uid(); r public.party_rooms; v_n int; v_in boolean; v_host text;
begin
  if not exists (select 1 from public.group_members gm where gm.group_id = p_group_id and gm.user_id = v_uid)
     and not public.olnu_evg_member(p_group_id, v_uid) then
    raise exception 'not_member';
  end if;
  select * into r from public.party_rooms where group_id = p_group_id and not closed and expires_at > now()
   order by created_at desc limit 1;
  if r.id is null then return jsonb_build_object('room', null); end if;
  select count(*) filter (where p.status <> 'left'), bool_or(p.user_id = v_uid and p.status <> 'left')
    into v_n, v_in from public.party_players p where p.room_id = r.id;
  select p.name into v_host from public.party_players p where p.room_id = r.id and p.user_id = r.host;
  return jsonb_build_object('room', jsonb_build_object('id', r.id, 'code', r.code, 'game', r.game, 'phase', r.phase,
    'n', v_n, 'host_name', v_host, 'round', r.round, 'max', public.olnu_party_max(r.game) /*gm0555*/,
    'req', (select q.status from public.party_reqs q where q.room_id = r.id and q.user_id = v_uid), 'is_in', coalesce(v_in, false), 'is_host', r.host = v_uid, 'expires_at', r.expires_at));
end; $function$;

select public.olnu_strip_cr();
