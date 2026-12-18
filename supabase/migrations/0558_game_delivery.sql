-- 0558 (lane a2deliv, I-164 wave A, 18 Dec 2026): game invites arrive, once; the host sees join requests; mute games per group.
-- COORDINATOR-RUN, staging first. RUN ORDER: AFTER 0556 (it replaces 3 functions of 0556). No order need with 0554 / 0555 / 0557.
-- Findings: plan/games/t2/T14-hostflow (T14-01, T14-02), T15-notify (T15-06 mute), ops repo.
-- Sources (newest definitions, scripts/sql/newest-def.mjs, md5 of the printed text): all three are from 0556_game_invite.sql:
--   game_invite(uuid,text,text,text) 984f9583cfc68a7269a0c7f2c5a83bdd · game_invites_for_me() 6cf88b4b222ad82061fbec8f26364852
--   olnu_gi_to(bigint) dc7510b18b57f2cde8e9745ca97ca439. Each is a FULL create or replace of that text + the changes below.
-- What changes:
--   game_invites.game_no     NEW column: the room's game_no when the invite was made ("Kör igen" = the same room, a higher game_no).
--   game_mutes               NEW table (user_id, group_id, muted, updated_at): "Tysta spel i den här gruppen". RLS on, no grants.
--                            Unmute = the same row with muted = false (rows are only inserted or updated).
--   olnu_gi_to(bigint)       + a member who muted games of that group gets nothing (no push, not counted in n).
--   game_invite(...)         T14-02: the 2-min limit no longer eats "Kör igen". slow_down only when (a) the same room and the same
--                            game_no was announced in the last 2 min (a double tap), or (b) the host announced ANOTHER room in the
--                            last 2 min. The night cap counts first announces of a room (6 rooms per group per night) and at most
--                            8 announces per room per night. The answer is the same shape as 0556 ({ok,id,n,expires_at} or {ok:false,reason}).
--   game_invites_for_me()    + muted groups are left out; + only a LIVE room (a player not 'left' seen in the last 5 min, the
--                            olnu_group_live_room rule: an empty or dead lobby is no invite, T14 HF-09 / HF-10); + 'reqs' = open join requests of the rooms I host now (both systems):
--                            [{sys, room, code, group_id, group_name, game, k, name, at}], max 6, oldest first. T14-01: the host
--                            sees a request from any screen (the read rides the map poll bundle, 0 extra requests). Only the host
--                            of that room gets them (spel: olnu_spel_host = me; party: party_rooms.host = me). Request names are
--                            the names the requester chose for that room. A request from someone blocked either way
--                            (olnu_ub_hidden) is never listed here (hard rule; the in-room views are lane A1's 0557).
--   game_mute(uuid, boolean) NEW RPC (authenticated, members only): p_on true = mute, false = unmute, null = read. {ok, muted}.
--   game_mutes_mine()        NEW read RPC (authenticated): {v, groups: [group ids I muted]}. The group page reads THIS (a "_mine"
--                            name = a read for warm.js; a game_mute call 2.5 s after a tap made every cached screen dirty).
-- No drinking words, no counts of drinks. Additive. Safe to run twice. CR LF safe.
-- Check after the run (expect t, t, t, t, t, t):
--   select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'game_invites' and column_name = 'game_no'),
--     to_regclass('public.game_mutes') is not null,
--     has_function_privilege('authenticated', 'public.game_mute(uuid,boolean)', 'execute'),
--     not has_function_privilege('anon', 'public.game_mute(uuid,boolean)', 'execute'),
--     not has_table_privilege('authenticated', 'public.game_mutes', 'select'),
--     has_function_privilege('authenticated', 'public.game_mutes_mine()', 'execute');

alter table public.game_invites add column if not exists game_no int;
create index if not exists game_invites_room_idx on public.game_invites (room_id, created_at desc);

create table if not exists public.game_mutes (
  user_id    uuid not null,
  group_id   uuid not null,
  muted      boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (user_id, group_id)
);
create index if not exists game_mutes_group_idx on public.game_mutes (group_id) where muted;
alter table public.game_mutes enable row level security;
revoke all on table public.game_mutes from public, anon, authenticated;

-- who may get an invite (0556) + not a member who muted games of this group
create or replace function public.olnu_gi_to(p_id bigint)
returns table (user_id uuid) language sql stable security definer set search_path = public as $$
  select x.user_id
    from public.game_invites i
    join lateral (
      select m.user_id from public.group_members m where m.group_id = i.group_id
      union
      select e.user_id from public.olnu_evg_people(i.group_id) e where public.olnu_evg_member(i.group_id, e.user_id)
    ) x on true
   where i.id = p_id
     and x.user_id <> i.host
     and not public.olnu_ub_hidden(i.host, x.user_id)
     and not public.olnu_after_ghost(x.user_id, i.night)
     and not exists (select 1 from public.game_mutes gm where gm.user_id = x.user_id and gm.group_id = i.group_id and gm.muted)   -- a2deliv
     and not (i.sys = 'spel' and exists (select 1 from public.spel_players p where p.room_id = i.room_id and p.user_id = x.user_id and p.status <> 'left'))
     and not (i.sys = 'party' and exists (select 1 from public.party_players p where p.room_id = i.room_id and p.user_id = x.user_id and p.status <> 'left'));
$$;

create or replace function public.game_invite(p_group uuid, p_sys text, p_room text, p_game text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_night timestamptz := public.olnu_night_of(public.olnu_crew_now());
  v_room uuid; v_game text; v_code text; v_name text; v_id bigint; v_n int; v_exp timestamptz; v_gno int;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if p_group is null or not (exists (select 1 from public.group_members m where m.group_id = p_group and m.user_id = v_uid)
                             or public.olnu_evg_member(p_group, v_uid)) then
    raise exception 'not_member';
  end if;
  if p_sys is null or p_sys not in ('spel', 'party') then raise exception 'invalid_sys'; end if;
  if p_room is null or p_room !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'invalid_room'; end if;
  v_room := p_room::uuid;
  -- the room must be live, of this group, and the caller must be its host or a seated player
  if p_sys = 'spel' then
    select r.game, r.game_no into v_game, v_gno from public.spel_rooms r
     where r.id = v_room and r.group_id = p_group and not r.closed and r.expires_at > now()
       and (r.created_by = v_uid or exists (select 1 from public.spel_players p where p.room_id = r.id and p.user_id = v_uid and p.status <> 'left'));
  else
    select r.game, r.code, r.game_no into v_game, v_code, v_gno from public.party_rooms r
     where r.id = v_room and r.group_id = p_group and not r.closed and r.expires_at > now()
       and (r.host = v_uid or exists (select 1 from public.party_players p where p.room_id = r.id and p.user_id = v_uid and p.status <> 'left'));
  end if;
  if v_game is null then return jsonb_build_object('ok', false, 'reason', 'no_room'); end if;
  if v_game = '' and coalesce(p_game, '') ~ '^[a-z_]{2,20}$' then v_game := p_game; end if;   -- the room's own game wins
  v_gno := coalesce(v_gno, 0);
  -- limits (one at a time per group: two fast taps never both pass)
  perform pg_advisory_xact_lock(hashtextextended('olnu_game_invite:' || p_group::text, 0));
  -- a2deliv (T14-02): a double tap (same room, same game_no, 2 min) or the host announcing ANOTHER room within 2 min = slow_down.
  -- "Kör igen" (the same room after a played game: a higher game_no) always passes.
  if exists (select 1 from public.game_invites i where i.room_id = v_room and coalesce(i.game_no, -1) = v_gno
               and i.created_at > now() - interval '2 minutes')
     or exists (select 1 from public.game_invites i where i.host = v_uid and i.room_id <> v_room
               and i.created_at > now() - interval '2 minutes') then
    return jsonb_build_object('ok', false, 'reason', 'slow_down');
  end if;
  -- night cap: 6 rooms per group per night (first announces), 8 announces per room per night
  if (not exists (select 1 from public.game_invites i where i.group_id = p_group and i.night = v_night and i.room_id = v_room)
      and (select count(distinct i.room_id) from public.game_invites i where i.group_id = p_group and i.night = v_night) >= 6)
     or (select count(*) from public.game_invites i where i.room_id = v_room and i.night = v_night) >= 8 then
    return jsonb_build_object('ok', false, 'reason', 'night_cap');
  end if;
  v_name := left(coalesce(nullif((select m.display_name from public.group_members m where m.group_id = p_group and m.user_id = v_uid), ''),
                          (select e.name from public.olnu_evg_people(p_group) e where e.user_id = v_uid limit 1), 'Nån'), 24);
  insert into public.game_invites (group_id, sys, room_id, code, game, host, host_name, night, game_no)
  values (p_group, p_sys, v_room, v_code, left(v_game, 20), v_uid, v_name, v_night, v_gno)
  returning id, expires_at into v_id, v_exp;
  select count(*)::int into v_n from public.olnu_gi_to(v_id);
  return jsonb_build_object('ok', true, 'id', v_id, 'n', v_n, 'expires_at', v_exp);
end; $$;

-- the in-app pop-up list (rides the map poll bundle) + open join requests of the rooms I host (T14-01)
create or replace function public.game_invites_for_me()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_out jsonb; v_reqs jsonb;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select coalesce(jsonb_agg(z.j order by z.created_at desc), '[]'::jsonb) into v_out from (
    select distinct on (i.room_id) i.created_at,
           jsonb_build_object('id', i.id, 'sys', i.sys, 'group_id', i.group_id, 'group_name', coalesce(left(g.name, 30), ''),
             'room', i.room_id, 'code', i.code, 'game', i.game, 'host_name', i.host_name,
             'phase', coalesce(sr.phase, pr.phase), 'at', i.created_at, 'expires_at', i.expires_at) j
      from public.game_invites i
      left join public.groups g on g.id = i.group_id
      left join public.spel_rooms sr on i.sys = 'spel' and sr.id = i.room_id
      left join public.party_rooms pr on i.sys = 'party' and pr.id = i.room_id
     where i.expires_at > now()
       and i.host <> v_uid
       and (exists (select 1 from public.group_members m where m.group_id = i.group_id and m.user_id = v_uid)
            or public.olnu_evg_member(i.group_id, v_uid))
       and ((i.sys = 'spel' and sr.id is not null and not sr.closed and sr.expires_at > now()
               and exists (select 1 from public.spel_players p where p.room_id = i.room_id and p.status <> 'left' and p.seen_at > now() - interval '5 minutes')
               and not exists (select 1 from public.spel_players p where p.room_id = i.room_id and p.user_id = v_uid and p.status <> 'left'))
         or (i.sys = 'party' and pr.id is not null and not pr.closed and pr.expires_at > now()
               and exists (select 1 from public.party_players p where p.room_id = i.room_id and p.status <> 'left' and p.seen_at > now() - interval '5 minutes')
               and not exists (select 1 from public.party_players p where p.room_id = i.room_id and p.user_id = v_uid and p.status <> 'left')))
       and not exists (select 1 from public.game_mutes gm where gm.user_id = v_uid and gm.group_id = i.group_id and gm.muted)   -- a2deliv
       and not public.olnu_ub_hidden(i.host, v_uid)
       and not public.olnu_after_ghost(v_uid, i.night)
     order by i.room_id, i.created_at desc
  ) z;
  -- a2deliv (T14-01): open join requests of the rooms I host now (spel seat 'req' seen in 5 min; party_reqs 'ask' of the last 2 min)
  select coalesce(jsonb_agg(q.j order by q.at), '[]'::jsonb) into v_reqs from (
    select x.j, x.at from (
      select p.req_at as at, jsonb_build_object('sys', 'spel', 'room', r.id, 'code', null, 'group_id', r.group_id,
               'group_name', coalesce(left(g.name, 30), ''), 'game', r.game, 'k', p.k, 'name', p.name, 'at', p.req_at) j
        from public.spel_players me
        join public.spel_rooms r on r.id = me.room_id and not r.closed and r.expires_at > now()
        join public.spel_players p on p.room_id = r.id and p.status = 'in' and p.seat = 'req' and p.seen_at > now() - interval '5 minutes'
        left join public.groups g on g.id = r.group_id
       where me.user_id = v_uid and me.status = 'in' and me.seen_at > now() - interval '3 hours'
         and public.olnu_spel_host(r.id) = v_uid
         and not public.olnu_ub_hidden(v_uid, p.user_id)   -- block either way: never a request (or a name) from a blocked person
      union all
      select q.at, jsonb_build_object('sys', 'party', 'room', r.id, 'code', r.code, 'group_id', r.group_id,
               'group_name', coalesce(left(g.name, 30), ''), 'game', r.game, 'k', q.k, 'name', q.name, 'at', q.at) j
        from public.party_rooms r
        join public.party_reqs q on q.room_id = r.id and q.status = 'ask' and q.at > now() - interval '2 minutes'
        left join public.groups g on g.id = r.group_id
       where r.host = v_uid and not r.closed and r.expires_at > now()
         and not public.olnu_ub_hidden(v_uid, q.user_id)
    ) x order by x.at limit 6
  ) q;
  return jsonb_build_object('v', 2, 'list', (select coalesce(jsonb_agg(e), '[]'::jsonb) from (select e from jsonb_array_elements(v_out) e limit 3) s),
    'reqs', v_reqs);
end; $$;

-- "Tysta spel i den här gruppen": p_on true = mute, false = unmute, null = read only
create or replace function public.game_mute(p_group uuid, p_on boolean)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_m boolean;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if p_group is null or not (exists (select 1 from public.group_members m where m.group_id = p_group and m.user_id = v_uid)
                             or public.olnu_evg_member(p_group, v_uid)) then
    raise exception 'not_member';
  end if;
  if p_on is not null then
    insert into public.game_mutes (user_id, group_id, muted, updated_at) values (v_uid, p_group, p_on, now())
    on conflict (user_id, group_id) do update set muted = excluded.muted, updated_at = now();
  end if;
  select gm.muted into v_m from public.game_mutes gm where gm.user_id = v_uid and gm.group_id = p_group;
  return jsonb_build_object('ok', true, 'muted', coalesce(v_m, false));
end; $$;

-- the groups I muted (read only; the group page switch)
create or replace function public.game_mutes_mine()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  return jsonb_build_object('v', 1, 'groups', coalesce((select jsonb_agg(gm.group_id order by gm.group_id) from public.game_mutes gm
    where gm.user_id = v_uid and gm.muted), '[]'::jsonb));
end; $$;

revoke all on function public.olnu_gi_to(bigint) from public, anon, authenticated;
revoke all on function public.game_invite(uuid, text, text, text) from public, anon;
grant execute on function public.game_invite(uuid, text, text, text) to authenticated;
revoke all on function public.game_invites_for_me() from public, anon;
grant execute on function public.game_invites_for_me() to authenticated;
revoke all on function public.game_mute(uuid, boolean) from public, anon;
grant execute on function public.game_mute(uuid, boolean) to authenticated;
revoke all on function public.game_mutes_mine() from public, anon;
grant execute on function public.game_mutes_mine() to authenticated;

select public.olnu_strip_cr();
