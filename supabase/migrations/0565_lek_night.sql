-- 0565 Kvällens lekar + Hemlig agent (lane blek, I-164 Wave B, 19 Dec 2026). COORDINATOR-RUN, staging first. AFTER 0557.
-- Findings: ops plan/games/t2/T13-lek/report.md T13-01 (feed), T13-02 (missions that need beer logs), T13-04 (bingo: 3 taps by
-- 3 people = BINGO, no proof), T13-05 (Hemlig agent: manual start, vote needs every member). Brief: plan/games/t2/WAVE-B-BRIEFS.md "blek".
--
-- How (rule A3, scripts/ci/no-anchor-patch.mjs): 3 changed functions are FULL create or replace. Source of each text =
-- pg_get_functiondef on a local rehearsal copy (schema snapshot + every release file up to 0558), with the /* blek0565 */ lines
-- added. SAFETY: the first block compares md5(prosrc) of the 3 live bodies with that source; a different body STOPS the file.
-- A body that already has 'blek0565' passes (run twice = ok). Nothing in a SHARED game function (spel_* / party_*) is changed.
--
-- 1. Missions never need a drink log (T13-02, hard rule):
--    - kinds beer_type, early, other_none (0187 did it once) and skal_get (a skål can only land on your own drink pin) are not handed
--      out (active = false, again on every run). Missions of those kinds that were already given TONIGHT and are not done get an
--      active mission of a free kind instead (same slot).
--    - olnu_g_progress 'home': "Jag är hemma" before 02:00 counts with no beer at all (was: needed 1 beer first).
-- 2. Kvällsbingo with proof (T13-04): a tick is a CLAIM first (game_bingo_claims, state 'wait'). Other members answer
--    "Stämmer?" (lek_bingo_check). It counts when `need` others said yes: need = 0 (1 member), 1 (2-3 members), 2 (4+).
--    `need` others saying no takes the square away again (also a counted one). Only the one who ticked can untick (as before).
--    Only counted squares are in game_bingo_ticks, so olnu_g_group / evg_lek / game_poll show counted squares and lines only,
--    with NO change to them. "Helt hus" = all 9 counted (game_bingo_cards.full_at).
--    olnu_g_tick (tick_bingo, also old clients) now makes a claim; a 2nd member tapping a waiting square = "Stämmer".
-- 3. Hemlig agent (T13-05): auto-start (olnu_lek_agent_auto) when 3+ members are out right now (visible pin or check-in, no Spöke),
--    19:00-03:00, max 1 per group per night, off per group (lek_set_agent_auto). The agent is a random one of them (started_by =
--    the nil uuid, so no 'Startad av' name can point at anyone). Only the
--    agent sees the mission (olnu_g_me 'agent' list, unchanged). The agent may report "Uppdrag klart" (lek_agent_done).
--    Morning vote (unchanged RPC vote_agent): the reveal comes when every member who was OUT that night (minus the agent) voted,
--    or at 12:00 (was: every member).
-- 4. "Kvällens spår" (T13-01): lek_feed() = per group: crawl + next stop, bingo (claims + my answer), agent state, and the last
--    25 events of tonight (tick, line, full house, crawl, crawl done, agent chosen, vote open, reveal, mission done).
--    Privacy (0557 rules): a blocked person (either way, olnu_ub_hidden) gives no event and no name; a 👻 Spöke member gives no
--    mission event and is never chosen as agent (bingo ticks = game data, shown). Push: none here (notify-group = coordinator).
-- Old client: works (tick_bingo answers with the old keys + 'claim'; new RPCs are only called by the new client).
-- Information only: no drink count anywhere, no "most" ranking. Additive. Safe to run twice. CR LF safe.
-- Needs: 0017, 0187, 0206 (olnu_ub_hidden), 0557 (olnu_gp_ghost), olnu_strip_cr (0436).
-- Check after the run (expect t, t, t, t, t, t, t, t):
--   select position('blek0565' in pg_get_functiondef('public.olnu_g_tick(uuid,uuid,integer,boolean,timestamptz)'::regprocedure)) > 0,
--     position('blek0565' in pg_get_functiondef('public.olnu_g_progress(uuid,timestamptz,text,timestamptz)'::regprocedure)) > 0,
--     position('blek0565' in pg_get_functiondef('public.olnu_g_reveal(uuid,timestamptz,timestamptz)'::regprocedure)) > 0,
--     to_regprocedure('public.lek_feed()') is not null,
--     not has_function_privilege('anon', 'public.lek_feed()', 'execute'),
--     not has_function_privilege('authenticated', 'public.olnu_lek_check(uuid,uuid,integer,boolean,timestamptz)', 'execute'),
--     not exists (select 1 from public.game_mission_cat where active and kind in ('beer_type', 'early', 'other_none', 'skal_get')),
--     to_regclass('public.game_bingo_claims') is not null;

-- ---------- safety: each live body must be the text this file was built on (md5 of prosrc), or already 0565 ----------
do $chk$
declare x record;
begin
  for x in select * from (values
    ('public.olnu_g_tick(uuid,uuid,integer,boolean,timestamptz)', 'b9ef5a965e58e3e24876af59fd608160'),
    ('public.olnu_g_progress(uuid,timestamptz,text,timestamptz)', 'b2f203c597331f113b52c1c4d3ee5cb0'),
    ('public.olnu_g_reveal(uuid,timestamptz,timestamptz)', 'bc79cc719d10f8c96e7bc9e071830217')
  ) v(fn, want) loop
    if position('blek0565' in (select prosrc from pg_proc where oid = x.fn::regprocedure)) = 0
       and (select md5(prosrc) from pg_proc where oid = x.fn::regprocedure) <> x.want then
      raise exception '0565: % is not the expected source (md5 of its body differs). Stop: ask lane blek to rebuild it from the live text.', x.fn;
    end if;
  end loop;
end $chk$;

-- ---------- tables (RLS on, no policies, no client access) ----------
create table if not exists public.game_bingo_claims (
  group_id   uuid not null,
  night      timestamptz not null,
  idx        smallint not null check (idx between 0 and 8),
  user_id    uuid not null,
  state      text not null default 'wait' check (state in ('wait', 'ok', 'no', 'off')),
  at         timestamptz not null default now(),
  primary key (group_id, night, idx)
);
create table if not exists public.game_bingo_checks (
  group_id   uuid not null,
  night      timestamptz not null,
  idx        smallint not null check (idx between 0 and 8),
  voter      uuid not null,
  claim_at   timestamptz not null,
  ok         boolean not null,
  at         timestamptz not null default now(),
  primary key (group_id, night, idx, voter)
);
create index if not exists game_bingo_checks_voter_idx on public.game_bingo_checks (voter);
create table if not exists public.lek_group_opts (
  group_id   uuid primary key,
  agent_auto boolean not null default true,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
alter table public.game_bingo_cards add column if not exists full_at timestamptz;
alter table public.game_agents add column if not exists auto boolean not null default false;
alter table public.game_agents add column if not exists done_at timestamptz;

do $$
declare t text;
begin
  foreach t in array array['game_bingo_claims', 'game_bingo_checks', 'lek_group_opts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public', t);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke all on table public.%I from anon', t); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke all on table public.%I from authenticated', t); end if;
    if exists (select 1 from pg_roles where rolname = 'service_role') then execute format('grant all on table public.%I to service_role', t); end if;
  end loop;
end $$;

-- ---------- 1. missions: no kind that needs a drink log ----------
update public.game_mission_cat set active = false where kind in ('beer_type', 'early', 'other_none', 'skal_get') and active;

-- Tonight's missions of those kinds (given before this file) that are not done: an active mission of a kind the user has not got.
do $$
declare r record; v record;
begin
  for r in select gm.* from public.game_missions gm
            where gm.night > now() and gm.done_at is null and gm.kind in ('beer_type', 'early', 'other_none', 'skal_get') loop
    select c.id, c.kind, c.goal into v from public.game_mission_cat c
     where c.active and not c.needs_group
       and c.kind not in (select x.kind from public.game_missions x where x.user_id = r.user_id and x.night = r.night)
     order by md5(r.user_id::text || ':' || c.id) limit 1;
    if v.id is not null then
      update public.game_missions gm set mission = v.id, kind = v.kind, goal = v.goal, progress = 0
       where gm.user_id = r.user_id and gm.night = r.night and gm.slot = r.slot and gm.done_at is null;
    end if;
  end loop;
end $$;

-- ---------- olnu_g_progress (source md5 b2f203c597331f113b52c1c4d3ee5cb0) ----------
create or replace function public.olnu_g_progress(p_uid uuid, p_night timestamp with time zone, p_kind text, p_now timestamp with time zone)
 returns integer
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare
  v      int := 0;
  v_from timestamptz := p_night - interval '30 hours';
  v_eve  timestamp := public.olnu_evening(p_night)::timestamp;
  v_beers int; v_others int; v_first timestamptz; v_home timestamptz;
begin
  begin
    if p_kind = 'checkin_bars' then
      select count(distinct c.bar_id) into v from public.medal_checkins c where c.user_id = p_uid and c.night = p_night;
    elsif p_kind = 'skal_give' then
      select count(*) into v from public.skals s
       where s.user_id = p_uid and s.created_at > v_from and public.olnu_night_of(s.created_at) = p_night;
    elsif p_kind = 'skal_get' then
      select count(distinct s.user_id) into v from public.skals s join public.beers b on b.id = s.beer_id
       where b.user_id = p_uid and b.expires_at = p_night and s.user_id <> p_uid;
    elsif p_kind = 'chat' then
      select count(*) into v from public.group_msgs m
       where m.user_id = p_uid and m.created_at > v_from and public.olnu_night_of(m.created_at) = p_night
         and not exists (select 1 from public.dm_threads d where d.group_id = m.group_id);
    elsif p_kind = 'rally_yes' then
      select count(*) into v from public.rally_answers a join public.rallies r on r.id = a.rally_id
       where a.user_id = p_uid and a.answer = 'yes' and r.user_id <> p_uid and r.expires_at = p_night;
    elsif p_kind = 'group_out' then
      select coalesce(max(x.n), 0) into v from (
        select gm.group_id, count(*) filter (where public.olnu_g_live(o.user_id, p_night, p_now)) as n
          from public.group_members gm join public.group_members o on o.group_id = gm.group_id
         where gm.user_id = p_uid
         group by gm.group_id) x;
    elsif p_kind = 'water' then
      select coalesce(max(f.water), 0) into v from public.game_facts f where f.user_id = p_uid and f.night = p_night;
    elsif p_kind = 'beer_type' then
      select count(distinct t.type) into v from public.beer_types t
       where t.user_id = p_uid and t.night = p_night and t.type <> 'annan';
    elsif p_kind = 'queue_report' then
      select count(*) into v from public.bar_queue q
       where q.user_id = p_uid and q.created_at > v_from and public.olnu_night_of(q.created_at) = p_night;
    elsif p_kind = 'tip' then
      select count(*) into v from public.bar_tips t
       where t.user_id = p_uid and t.created_at > v_from and public.olnu_night_of(t.created_at) = p_night;
    elsif p_kind in ('home', 'early', 'other_none') then
      select mn.beers, mn.others, mn.first_at into v_beers, v_others, v_first
        from public.medal_nights mn where mn.user_id = p_uid and mn.night = p_night;
      select f.home_at into v_home from public.game_facts f where f.user_id = p_uid and f.night = p_night;
      if p_kind = 'home' then
        -- blek0565 (T13-02): "Jag är hemma" before 02:00 counts with no drink logged at all (was: needed 1 beer first)
        if v_home is not null
           and (v_home at time zone 'Europe/Stockholm') < (p_night at time zone 'Europe/Stockholm') - interval '3 hours' then
          v := 1;
        end if;
      elsif p_kind = 'early' then
        if coalesce(v_beers, 0) >= 1 and v_first is not null
           and (v_first at time zone 'Europe/Stockholm') < v_eve + interval '20 hours' then
          v := 1;
        end if;
      else
        if coalesce(v_beers, 0) >= 1 and coalesce(v_others, 0) = 0
           and ((p_now at time zone 'Europe/Stockholm') >= v_eve + interval '23 hours' or v_home is not null) then
          v := 1;
        end if;
      end if;
    end if;
  exception when others then
    v := 0;
  end;
  return coalesce(v, 0);
end;
$function$;

-- ---------- 2. bingo helpers ----------
-- How many OTHER members must say "Stämmer" (and how many "Stämmer inte" take it away): 0 alone, 1 for 2-3, 2 for 4+.
create or replace function public.olnu_lek_need(p_group uuid)
returns int language sql stable security definer set search_path = public as $$
  select case when x.n >= 4 then 2 when x.n >= 2 then 1 else 0 end
    from (select greatest(
            (select count(*) from public.group_members m where m.group_id = p_group),
            coalesce((select count(*) from public.olnu_evg_people(p_group) e), 0))::int as n) x;
$$;

-- Lines and full house from the COUNTED squares (game_bingo_ticks). The card keeps the highest line count (as 0017).
create or replace function public.olnu_lek_sync(p_group uuid, p_night timestamptz, p_now timestamptz)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_card record; v_arr int[]; v_lines int; v_new boolean := false; v_full boolean := false;
begin
  select * into v_card from public.game_bingo_cards b where b.group_id = p_group and b.night = p_night;
  if not found then return jsonb_build_object('lines', 0, 'new_bingo', false, 'new_full', false, 'ticked', '[]'::jsonb); end if;
  select array_agg(t.idx::int order by t.idx) into v_arr from public.game_bingo_ticks t
   where t.group_id = p_group and t.night = p_night and t.ticked;
  v_lines := public.olnu_g_lines(v_arr);
  if v_lines > v_card.lines then
    update public.game_bingo_cards b set lines = v_lines, bingo_at = coalesce(b.bingo_at, p_now)
     where b.group_id = p_group and b.night = p_night;
    v_new := true;
  end if;
  if coalesce(array_length(v_arr, 1), 0) >= 9 and v_card.full_at is null then
    update public.game_bingo_cards b set full_at = p_now where b.group_id = p_group and b.night = p_night and b.full_at is null;
    v_full := true;
  end if;
  return jsonb_build_object('lines', v_lines, 'new_bingo', v_new, 'new_full', v_full,
    'ticked', to_jsonb(coalesce(v_arr, '{}'::int[])));
end; $$;

-- A claim's answers: yes / no counts from members other than the claimer, for this claim only (claim_at = the claim time).
create or replace function public.olnu_lek_votes(p_group uuid, p_night timestamptz, p_idx int)
returns table (yes int, no int) language sql stable security definer set search_path = public as $$
  select count(*) filter (where k.ok)::int, count(*) filter (where not k.ok)::int
    from public.game_bingo_claims c
    join public.game_bingo_checks k on k.group_id = c.group_id and k.night = c.night and k.idx = c.idx
                                   and k.claim_at = c.at and k.voter <> c.user_id
   where c.group_id = p_group and c.night = p_night and c.idx = p_idx;
$$;

-- Apply the answers of one claim: enough yes = counted (into game_bingo_ticks), enough no = taken away.
create or replace function public.olnu_lek_apply(p_group uuid, p_night timestamptz, p_idx int, p_now timestamptz)
returns text language plpgsql security definer set search_path = public as $$
declare c record; v_yes int; v_no int; v_need int := public.olnu_lek_need(p_group);
begin
  select * into c from public.game_bingo_claims x where x.group_id = p_group and x.night = p_night and x.idx = p_idx;
  if not found or c.state = 'off' then return coalesce(c.state, 'none'); end if;
  select v.yes, v.no into v_yes, v_no from public.olnu_lek_votes(p_group, p_night, p_idx) v;
  if v_need >= 1 and coalesce(v_no, 0) >= v_need then
    update public.game_bingo_claims x set state = 'no' where x.group_id = p_group and x.night = p_night and x.idx = p_idx;
    update public.game_bingo_ticks t set ticked = false, updated_at = p_now
     where t.group_id = p_group and t.night = p_night and t.idx = p_idx and t.ticked;
    return 'no';
  end if;
  if c.state = 'wait' and coalesce(v_yes, 0) >= v_need then
    update public.game_bingo_claims x set state = 'ok' where x.group_id = p_group and x.night = p_night and x.idx = p_idx;
    insert into public.game_bingo_ticks as t (group_id, night, idx, user_id, ticked, updated_at)
    values (p_group, p_night, p_idx, c.user_id, true, p_now)
    on conflict (group_id, night, idx) do update set user_id = excluded.user_id, ticked = true, updated_at = excluded.updated_at;
    return 'ok';
  end if;
  return c.state;
end; $$;

-- "Stämmer?" answer by p_uid (not the claimer). A counted square of the time before 0565 gets its claim row first.
create or replace function public.olnu_lek_check(p_uid uuid, p_group uuid, p_idx int, p_ok boolean, p_now timestamptz)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_night timestamptz := public.olnu_night_of(p_now); c record; t record; v_ch int; v_state text; v_sync jsonb;
begin
  if not public.olnu_g_member(p_group, p_uid) then raise exception 'not_member'; end if;
  if p_idx is null or p_idx not between 0 and 8 then raise exception 'invalid_idx'; end if;
  perform pg_advisory_xact_lock(hashtextextended('olnu_bingo:' || p_group::text, 0));
  if not exists (select 1 from public.game_bingo_cards b where b.group_id = p_group and b.night = v_night) then raise exception 'no_card'; end if;
  select * into c from public.game_bingo_claims x where x.group_id = p_group and x.night = v_night and x.idx = p_idx;
  if not found then
    select * into t from public.game_bingo_ticks x where x.group_id = p_group and x.night = v_night and x.idx = p_idx and x.ticked;
    if not found then raise exception 'no_claim'; end if;
    insert into public.game_bingo_claims (group_id, night, idx, user_id, state, at) values (p_group, v_night, p_idx, t.user_id, 'ok', t.updated_at)
    on conflict do nothing;
    select * into c from public.game_bingo_claims x where x.group_id = p_group and x.night = v_night and x.idx = p_idx;
  end if;
  if c.state in ('off', 'no') then raise exception 'no_claim'; end if;
  if c.user_id = p_uid then raise exception 'is_yours'; end if;
  select f.bingo_changes into v_ch from public.game_facts f where f.user_id = p_uid and f.night = v_night;
  if coalesce(v_ch, 0) >= 100 then raise exception 'slow_down'; end if;
  insert into public.game_facts as f (user_id, night, bingo_changes) values (p_uid, v_night, 1)
  on conflict (user_id, night) do update set bingo_changes = f.bingo_changes + 1;
  insert into public.game_bingo_checks as k (group_id, night, idx, voter, claim_at, ok, at)
  values (p_group, v_night, p_idx, p_uid, c.at, coalesce(p_ok, true), p_now)
  on conflict (group_id, night, idx, voter) do update set claim_at = excluded.claim_at, ok = excluded.ok, at = excluded.at;
  v_state := public.olnu_lek_apply(p_group, v_night, p_idx, p_now);
  v_sync := public.olnu_lek_sync(p_group, v_night, p_now);
  return jsonb_build_object('ok', true, 'state', v_state) || v_sync;
end; $$;

-- ---------- olnu_g_tick (source md5 b9ef5a965e58e3e24876af59fd608160) ----------
create or replace function public.olnu_g_tick(p_uid uuid, p_group uuid, p_idx integer, p_on boolean, p_now timestamp with time zone)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_night timestamptz := public.olnu_night_of(p_now);
  v_card  record;
  v_t     record;
  v_c     record;
  v_ch    int;
  v_on    boolean := coalesce(p_on, true);
  v_state text := null;
  v_sync  jsonb;
begin
  if not public.olnu_g_member(p_group, p_uid) then
    raise exception 'not_member';
  end if;
  if p_idx is null or p_idx not between 0 and 8 then
    raise exception 'invalid_idx';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('olnu_bingo:' || p_group::text, 0));
  select * into v_card from public.game_bingo_cards b where b.group_id = p_group and b.night = v_night;
  if not found then
    raise exception 'no_card';
  end if;
  -- blek0565 (T13-04): a tick is a claim; it counts when other members say "Stämmer" (olnu_lek_check / olnu_lek_apply)
  select * into v_t from public.game_bingo_ticks t where t.group_id = p_group and t.night = v_night and t.idx = p_idx and t.ticked;
  select * into v_c from public.game_bingo_claims c where c.group_id = p_group and c.night = v_night and c.idx = p_idx;
  if v_on then
    if v_t.idx is not null then
      v_state := 'ok';                                   -- already counted
    elsif v_c.idx is not null and v_c.state = 'wait' and v_c.user_id <> p_uid then
      return public.olnu_lek_check(p_uid, p_group, p_idx, true, p_now) || jsonb_build_object('claim', false);
    elsif v_c.idx is not null and v_c.state = 'wait' then
      v_state := 'wait';                                 -- my own claim, nothing to change
    else
      select f.bingo_changes into v_ch from public.game_facts f where f.user_id = p_uid and f.night = v_night;
      if coalesce(v_ch, 0) >= 100 then
        raise exception 'slow_down';
      end if;
      insert into public.game_facts as f (user_id, night, bingo_changes) values (p_uid, v_night, 1)
      on conflict (user_id, night) do update set bingo_changes = f.bingo_changes + 1;
      insert into public.game_bingo_claims as c (group_id, night, idx, user_id, state, at)
      values (p_group, v_night, p_idx, p_uid, 'wait', p_now)
      on conflict (group_id, night, idx) do update set user_id = excluded.user_id, state = 'wait', at = excluded.at;
      v_state := public.olnu_lek_apply(p_group, v_night, p_idx, p_now);   -- alone in the group: counts at once
    end if;
  else
    if v_t.idx is not null then
      if v_t.user_id <> p_uid then
        raise exception 'not_yours';
      end if;
      update public.game_bingo_ticks t set ticked = false, updated_at = p_now
       where t.group_id = p_group and t.night = v_night and t.idx = p_idx;
      update public.game_bingo_claims c set state = 'off' where c.group_id = p_group and c.night = v_night and c.idx = p_idx;
      v_state := 'off';
    elsif v_c.idx is not null and v_c.state = 'wait' then
      if v_c.user_id <> p_uid then
        raise exception 'not_yours';
      end if;
      update public.game_bingo_claims c set state = 'off' where c.group_id = p_group and c.night = v_night and c.idx = p_idx;
      v_state := 'off';
    end if;
  end if;
  v_sync := public.olnu_lek_sync(p_group, v_night, p_now);
  return jsonb_build_object('ok', true, 'claim', v_on and v_state = 'wait', 'state', v_state) || v_sync;
end;
$function$;

-- lek_bingo_check(p_group_id, p_idx, p_ok) → {ok, state: wait|ok|no, lines, new_bingo, new_full, ticked}.
-- Errors: not_member, invalid_idx, no_card, no_claim, is_yours, slow_down.
create or replace function public.lek_bingo_check(p_group_id uuid, p_idx int, p_ok boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.olnu_uid();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  return public.olnu_lek_check(v_uid, p_group_id, p_idx, p_ok, now());
end; $$;

-- ---------- 3. Hemlig agent ----------
-- ---------- olnu_g_reveal (source md5 bc79cc719d10f8c96e7bc9e071830217) ----------
create or replace function public.olnu_g_reveal(p_group uuid, p_night timestamp with time zone, p_now timestamp with time zone)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  -- blek0565 (T13-05): reveal when every member who was OUT that night (minus the agent) voted, or at 12:00 (was: every member)
  update public.game_agents a
     set revealed_at = p_now,
         correct = (select count(*) from public.game_agent_votes v
                     where v.group_id = a.group_id and v.night = a.night and v.suspect = a.agent),
         votes = (select count(*) from public.game_agent_votes v where v.group_id = a.group_id and v.night = a.night)
   where a.group_id = p_group and a.night = p_night and a.revealed_at is null and p_now >= p_night
     and (p_now >= ((p_night at time zone 'Europe/Stockholm') + interval '7 hours') at time zone 'Europe/Stockholm'
          or (select count(*) from public.game_agent_votes v where v.group_id = a.group_id and v.night = a.night)
             >= public.olnu_lek_voters(p_group, p_night, a.agent));
end;
$function$;

-- Votes needed for the morning reveal: members who were out that night, minus the agent (at least 1).
create or replace function public.olnu_lek_voters(p_group uuid, p_night timestamptz, p_agent uuid)
returns int language sql stable security definer set search_path = public as $$
  select greatest(1, count(*))::int from public.group_members m
   where m.group_id = p_group and m.user_id <> p_agent and public.olnu_g_outtonight(m.user_id, p_night);
$$;

-- Auto-start: 3+ members out right now (no Spöke), 19:00-03:00 local, once per group per night, unless the group switched it off.
create or replace function public.olnu_lek_agent_auto(p_group uuid, p_now timestamptz)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_night timestamptz := public.olnu_night_of(p_now);
  v_h int := extract(hour from (p_now at time zone 'Europe/Stockholm'))::int;
  v_live uuid[];
begin
  if not (v_h >= 19 or v_h < 3) then return false; end if;
  if exists (select 1 from public.game_agents a where a.group_id = p_group and a.night = v_night) then return false; end if;
  if exists (select 1 from public.lek_group_opts o where o.group_id = p_group and not o.agent_auto) then return false; end if;
  if (select count(*) from public.group_members m where m.group_id = p_group) < 3 then return false; end if;
  select array_agg(m.user_id) into v_live from public.group_members m
   where m.group_id = p_group and public.olnu_g_live(m.user_id, v_night, p_now) and not public.olnu_gp_ghost(m.user_id);
  if coalesce(array_length(v_live, 1), 0) < 3 then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended('olnu_agent:' || p_group::text, 0));
  insert into public.game_agents (group_id, night, agent, mission, started_by, created_at, auto)
  values (p_group, v_night, v_live[1 + floor(random() * array_length(v_live, 1))::int], floor(random() * 1000)::int,
          '00000000-0000-0000-0000-000000000000'::uuid, p_now, true)   -- started_by: nobody (no name is shown for an auto agent)
  on conflict do nothing;
  return found;
end; $$;

-- lek_set_agent_auto(p_group_id, p_on): any member switches the auto agent on / off for the group. Error: not_member.
create or replace function public.lek_set_agent_auto(p_group_id uuid, p_on boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.olnu_uid();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.group_members m where m.group_id = p_group_id and m.user_id = v_uid) then raise exception 'not_member'; end if;
  insert into public.lek_group_opts as o (group_id, agent_auto, updated_by, updated_at) values (p_group_id, coalesce(p_on, true), v_uid, now())
  on conflict (group_id) do update set agent_auto = excluded.agent_auto, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  return jsonb_build_object('ok', true, 'agent_auto', coalesce(p_on, true));
end; $$;

-- lek_agent_done(p_group_id): the agent says "Uppdrag klart" tonight. Errors: not_member, no_agent (not the agent tonight).
create or replace function public.lek_agent_done(p_group_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.olnu_uid(); v_night timestamptz := public.olnu_night_of(now()); v_at timestamptz;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not public.olnu_g_member(p_group_id, v_uid) then raise exception 'not_member'; end if;
  update public.game_agents a set done_at = coalesce(a.done_at, now())
   where a.group_id = p_group_id and a.night = v_night and a.agent = v_uid
  returning a.done_at into v_at;
  if v_at is null then raise exception 'no_agent'; end if;
  return jsonb_build_object('ok', true, 'done_at', v_at);
end; $$;

-- ---------- 4. Kvällens spår ----------
-- One group for the feed (caller = member, checked by lek_feed). Names of blocked people are never in it.
create or replace function public.olnu_lek_group(p_uid uuid, p_group uuid, p_now timestamptz)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_night timestamptz := public.olnu_night_of(p_now);
  v_prev  timestamptz := public.olnu_g_prev(public.olnu_night_of(p_now));
  v_need  int := public.olnu_lek_need(p_group);
  v_card  record; v_c record; v_a record; v_ap record;
  v_crawl jsonb := null; v_bingo jsonb := null; v_agent jsonb := null; v_prevj jsonb := null; v_ev jsonb;
begin
  -- crawl: the newest open route tonight; the next stop = the first stop no member checked in at
  select * into v_c from public.game_crawls c where c.group_id = p_group and c.night = v_night and not c.closed order by c.id desc limit 1;
  if found then
    select jsonb_build_object('id', v_c.id, 'n', v_c.n, 'done', v_c.done_at is not null,
             'done_n', count(*) filter (where x.done),
             'by', (select m.display_name from public.group_members m where m.group_id = p_group and m.user_id = v_c.user_id
                      and not public.olnu_ub_hidden(p_uid, m.user_id)),
             'is_mine', v_c.user_id = p_uid,
             'next', (select jsonb_build_object('i', y.i, 'name', y.name, 'lat', y.lat, 'lng', y.lng) from (
                        select (s.ord - 1)::int as i, s.v ->> 'name' as name, (s.v ->> 'lat')::float8 as lat, (s.v ->> 'lng')::float8 as lng, s.ord
                          from jsonb_array_elements(v_c.stops) with ordinality s(v, ord)
                         where not exists (select 1 from public.group_members m join public.medal_checkins mc
                                             on mc.user_id = m.user_id and mc.night = v_night and mc.bar_id = s.v ->> 'id'
                                            where m.group_id = p_group)
                         order by s.ord limit 1) y))
      into v_crawl
      from (select exists (select 1 from public.group_members m join public.medal_checkins mc
                             on mc.user_id = m.user_id and mc.night = v_night and mc.bar_id = s.v ->> 'id'
                            where m.group_id = p_group) as done
              from jsonb_array_elements(v_c.stops) s(v)) x;
  end if;

  -- bingo: counted squares + open claims (with my answer)
  select * into v_card from public.game_bingo_cards b where b.group_id = p_group and b.night = v_night;
  if found then
    v_bingo := jsonb_build_object('card', to_jsonb(v_card.card), 'n', v_card.n, 'need', v_need,
      'lines', public.olnu_g_lines((select array_agg(t.idx::int) from public.game_bingo_ticks t
                                     where t.group_id = p_group and t.night = v_night and t.ticked)),
      'full', v_card.full_at is not null,
      'counted', coalesce((select jsonb_agg(t.idx order by t.idx) from public.game_bingo_ticks t
                            where t.group_id = p_group and t.night = v_night and t.ticked), '[]'::jsonb),
      'claims', coalesce((select jsonb_agg(jsonb_build_object('idx', c.idx, 'sq', v_card.card[c.idx + 1], 'state', c.state,
                     'name', case when public.olnu_ub_hidden(p_uid, c.user_id) then null
                                  else (select m.display_name from public.group_members m where m.group_id = p_group and m.user_id = c.user_id) end,
                     'is_me', c.user_id = p_uid, 'at', c.at, 'yes', v.yes, 'no', v.no,
                     'mine', (select k.ok from public.game_bingo_checks k where k.group_id = c.group_id and k.night = c.night
                                and k.idx = c.idx and k.voter = p_uid and k.claim_at = c.at)) order by c.at desc)
                    from public.game_bingo_claims c, lateral public.olnu_lek_votes(c.group_id, c.night, c.idx) v
                   where c.group_id = p_group and c.night = v_night and c.state in ('wait', 'ok')), '[]'::jsonb));
  end if;

  -- agent tonight (the mission only for the agent) and last night's vote
  perform public.olnu_lek_agent_auto(p_group, p_now);
  select * into v_a from public.game_agents a where a.group_id = p_group and a.night = v_night;
  if found then
    v_agent := jsonb_build_object('active', true, 'auto', v_a.auto, 'is_me', v_a.agent = p_uid,
      'mission', case when v_a.agent = p_uid then v_a.mission end,
      'done', case when v_a.agent = p_uid then v_a.done_at is not null end, 'at', v_a.created_at);
  end if;
  begin perform public.olnu_g_reveal(p_group, v_prev, p_now); exception when others then null; end;
  select * into v_ap from public.game_agents a where a.group_id = p_group and a.night = v_prev;
  if found then
    v_prevj := jsonb_build_object('voting', v_ap.revealed_at is null, 'revealed', v_ap.revealed_at is not null,
      'votes', (select count(*) from public.game_agent_votes v where v.group_id = p_group and v.night = v_prev),
      'needed', public.olnu_lek_voters(p_group, v_prev, v_ap.agent), 'is_agent', v_ap.agent = p_uid,
      'voted', exists (select 1 from public.game_agent_votes v where v.group_id = p_group and v.night = v_prev and v.voter = p_uid),
      'done', case when v_ap.revealed_at is not null or v_ap.agent = p_uid then v_ap.done_at is not null end);
  end if;

  -- tonight's events (newest first)
  select coalesce(jsonb_agg(z.e order by (z.e ->> 'at') desc), '[]'::jsonb) into v_ev from (
   select u.e from (
    select jsonb_build_object('t', 'tick', 'at', c.at, 'idx', c.idx, 'sq', v_card.card[c.idx + 1], 'state', c.state,
             'name', (select m.display_name from public.group_members m where m.group_id = p_group and m.user_id = c.user_id),
             'is_me', c.user_id = p_uid) as e
      from public.game_bingo_claims c
     where c.group_id = p_group and c.night = v_night and c.state in ('wait', 'ok') and not public.olnu_ub_hidden(p_uid, c.user_id)
    union all
    select jsonb_build_object('t', 'line', 'at', v_card.bingo_at, 'n', v_card.lines) where v_card.bingo_at is not null
    union all
    select jsonb_build_object('t', 'full', 'at', v_card.full_at) where v_card.full_at is not null
    union all
    select jsonb_build_object('t', 'crawl', 'at', c.created_at, 'n', c.n, 'is_me', c.user_id = p_uid,
             'name', (select m.display_name from public.group_members m where m.group_id = p_group and m.user_id = c.user_id))
      from public.game_crawls c
     where c.group_id = p_group and c.night = v_night and not c.closed and not public.olnu_ub_hidden(p_uid, c.user_id)
    union all
    select jsonb_build_object('t', 'crawl_done', 'at', c.done_at, 'n', c.n)
      from public.game_crawls c where c.group_id = p_group and c.night = v_night and c.done_at is not null
    union all
    select jsonb_build_object('t', 'agent', 'at', a.created_at) from public.game_agents a where a.group_id = p_group and a.night = v_night
    union all
    select jsonb_build_object('t', 'vote', 'at', a.night) from public.game_agents a
     where a.group_id = p_group and a.night = v_prev and a.revealed_at is null
    union all
    select jsonb_build_object('t', 'reveal', 'at', a.revealed_at) from public.game_agents a
     where a.group_id = p_group and a.night = v_prev and a.revealed_at is not null
    union all
    select jsonb_build_object('t', 'mission', 'at', gm.done_at, 'm', gm.mission, 'name', m.display_name, 'is_me', gm.user_id = p_uid)
      from public.group_members m
      join public.game_missions gm on gm.user_id = m.user_id and gm.night = v_night and gm.done_at is not null
     where m.group_id = p_group and not public.olnu_ub_hidden(p_uid, m.user_id)
       and (m.user_id = p_uid or not public.olnu_gp_ghost(m.user_id))
       and gm.kind not in ('beer_type', 'early', 'other_none', 'skal_get')
   ) u(e) order by (u.e ->> 'at') desc limit 25) z;

  return jsonb_build_object('crawl', v_crawl, 'bingo', v_bingo, 'agent', v_agent, 'agent_prev', v_prevj,
    'agent_auto', coalesce((select o.agent_auto from public.lek_group_opts o where o.group_id = p_group), true),
    'events', v_ev);
end; $$;

-- lek_feed() → {v, night, now, groups: [{id, name, crawl, bingo, agent, agent_prev, agent_auto, events}]} for the caller's
-- groups (no DM threads, max 10). It also auto-starts tonight's agent where 3+ are out. Error: not_authenticated.
create or replace function public.lek_feed()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.olnu_uid(); v_now timestamptz := now(); v_gs jsonb;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select coalesce(jsonb_agg(public.olnu_lek_group(v_uid, x.id, v_now) || jsonb_build_object('id', x.id, 'name', x.name)
                            order by x.created_at), '[]'::jsonb)
    into v_gs
    from (select g.id, g.name, g.created_at from public.groups g
            join public.group_members m on m.group_id = g.id and m.user_id = v_uid
           where not exists (select 1 from public.dm_threads d where d.group_id = g.id)
           order by g.created_at limit 10) x;
  return jsonb_build_object('v', 1, 'night', public.olnu_night_of(v_now), 'now', v_now, 'groups', v_gs);
end; $$;

-- ---------- grants ----------
do $$
declare f text;
begin
  foreach f in array array['public.olnu_lek_need(uuid)', 'public.olnu_lek_sync(uuid,timestamptz,timestamptz)',
      'public.olnu_lek_votes(uuid,timestamptz,integer)', 'public.olnu_lek_apply(uuid,timestamptz,integer,timestamptz)',
      'public.olnu_lek_check(uuid,uuid,integer,boolean,timestamptz)', 'public.olnu_lek_voters(uuid,timestamptz,uuid)',
      'public.olnu_lek_agent_auto(uuid,timestamptz)', 'public.olnu_lek_group(uuid,uuid,timestamptz)',
      'public.olnu_g_tick(uuid,uuid,integer,boolean,timestamptz)', 'public.olnu_g_progress(uuid,timestamptz,text,timestamptz)',
      'public.olnu_g_reveal(uuid,timestamptz,timestamptz)'] loop
    execute format('revoke all on function %s from public', f);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke all on function %s from anon', f); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke all on function %s from authenticated', f); end if;
  end loop;
  foreach f in array array['public.lek_feed()', 'public.lek_bingo_check(uuid,integer,boolean)',
      'public.lek_set_agent_auto(uuid,boolean)', 'public.lek_agent_done(uuid)'] loop
    execute format('revoke all on function %s from public', f);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke all on function %s from anon', f); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('grant execute on function %s to authenticated', f); end if;
    if exists (select 1 from pg_roles where rolname = 'service_role') then execute format('grant execute on function %s to service_role', f); end if;
  end loop;
end $$;

select public.olnu_strip_cr();
