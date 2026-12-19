-- 0559 (lane bquiz, I-164 Wave B, 19 Dec 2026): 🧠 Gängkollen = a real quiz. Timer, speed points, live rank, end awards,
-- more drink-free question facts. Findings: ops plan/games/t2/T05-quiz (T05-04, T05-07, T05-09, T05-10), T18-06, T19-04/08.
-- COORDINATOR-RUN, staging first. RUN ORDER: AFTER 0554 and 0557 (it reads spel_rooms / spel_inputs / spel_players and
-- calls olnu_spel_close / olnu_spel_view / olnu_gp_member as they are after 0557). No order need with 0558.
-- It replaces NO existing function. No shared function is changed (spel_act, spel_state, olnu_spel_close, olnu_spel_round,
-- olnu_spel_view ... stay as they are). The quiz logic hangs on two NEW triggers that act only on rooms with game = 'quiz':
--   olnu_quiz_input   BEFORE INSERT OR UPDATE ON spel_inputs (row of the CURRENT round of a quiz room):
--                     - the first answer is locked: an UPDATE (a second tap) is skipped, so the answer AND its time stay
--                       (T05-04 "lock the first answer"; spel_act upserts with on conflict do update).
--                     - an answer later than the deadline + 2 s grace is refused: exception 'too_late'.
--   olnu_quiz_room    BEFORE UPDATE ON spel_rooms, only when a quiz room changes phase or round:
--                     - a question opens (phase 'vote'): pub.qt = seconds (sec.qt, default 20, 10..30) and pub.dl = t0 + qt.
--                     - the round closes (vote → result; olnu_spel_close already wrote pub.res): speed points for each right
--                       answer = round(1000 * (1 - t / T / 2)) (500..1000, t = answer time, capped at T), 0 when wrong or no
--                       answer. History in sec.qh (sec is never sent to a phone). Every score is SET to the sum of the
--                       game (so the +1 of olnu_spel_close is replaced, not added). pub.res.pts = [{k, name, p, ms, ok, ans,
--                       tot, rk, up}] (rank after, places moved up), pub.res.qt; pub.board again (the new scores).
--                     - the game ends (→ 'end'): pub.awards = {fast: {k, name, ms}, streak: {k, name, n}, pct, n}: fastest
--                       average right answer (>= 2 right), longest run of right answers (>= 2), the gang's % right. One
--                       winner per award (a tie = no award). Fun titles from skill only: no drinks, no "worst".
--   quiz_tick(uuid)   NEW RPC (authenticated, a player of the room): the deadline passed → the round closes now (no human
--                     tap, T05-04). Any phone calls it when its timer reaches 0; the server checks its OWN clock. Answer = the
--                     room view (olnu_spel_view), like spel_act.
--   quiz_more(uuid)   NEW RPC (authenticated, a player of the room): more question facts (T05-07), drink-free, from
--                     COMPLETED nights of the last 30 days only (nothing of tonight: no Spöke leak), for the same subjects as
--                     quiz_facts (0557): group members that no player of the room has a block with, either way.
--                     {v, bars: [{name, n}] (the gang's check-in bars, most nights first), spread: [{k, name, n}] (number of
--                     different bars per member), medals: [{k, name, n}] (number of medals), days: [{d, n}] (ISO weekday of
--                     the gang's nights out)}. k = the quiz_facts key (the same person = the same k). No drink counts.
-- Privacy: every k / name in pub goes through olnu_gp_scrub in olnu_spel_view (0557) like the rest of pub (objects with a
-- hidden k are removed from lists; a lone object keeps k with name null).
-- No drinking words in any text. Additive. Safe to run twice. CR LF safe.
-- Check after the run (expect t, t, t, t, t, t):
--   select exists (select 1 from pg_trigger where tgname = 'olnu_quiz_input' and tgrelid = 'public.spel_inputs'::regclass),
--     exists (select 1 from pg_trigger where tgname = 'olnu_quiz_room' and tgrelid = 'public.spel_rooms'::regclass),
--     has_function_privilege('authenticated', 'public.quiz_tick(uuid)', 'execute'),
--     not has_function_privilege('anon', 'public.quiz_tick(uuid)', 'execute'),
--     has_function_privilege('authenticated', 'public.quiz_more(uuid)', 'execute'),
--     not has_function_privilege('anon', 'public.quiz_more(uuid)', 'execute');

-- the answer time of a quiz room: sec.qt (seconds), 10..30, default 20
create or replace function public.olnu_quiz_qt(p_sec jsonb)
returns int language sql immutable set search_path = public as $$
  select least(30, greatest(10, coalesce(case when (p_sec->>'qt') ~ '^[0-9]{1,3}$' then (p_sec->>'qt')::int end, 20)));
$$;

-- ---------- answers: the first answer is locked; no answer after the deadline ----------
create or replace function public.olnu_quiz_input_tg()
returns trigger language plpgsql set search_path = public as $$
declare r public.spel_rooms;
begin
  select * into r from public.spel_rooms where id = new.room_id;
  if r.id is null or r.game <> 'quiz' or r.phase <> 'vote' or new.game_no <> r.game_no or new.round <> r.round then return new; end if;
  if tg_op = 'UPDATE' then return null; end if;   -- a second tap: the first answer and its time stay
  if (r.pub->>'dl') is not null and now() > (r.pub->>'dl')::timestamptz + interval '2 seconds' then raise exception 'too_late'; end if;
  return new;
end $$;

-- ---------- a round's speed points (called by the room trigger when a quiz round closes) ----------
create or replace function public.olnu_quiz_score(p_new public.spel_rooms)
returns jsonb language plpgsql set search_path = public as $$
declare
  v_a int := coalesce(case when (p_new.sec->'qa'->>(p_new.round - 1)) ~ '^[0-9]$' then (p_new.sec->'qa'->>(p_new.round - 1))::int end, -1);
  v_t int := coalesce(case when (p_new.pub->>'qt') ~ '^[0-9]{1,3}$' then (p_new.pub->>'qt')::int end, public.olnu_quiz_qt(p_new.sec));
  v_t0 timestamptz := coalesce((p_new.pub->>'t0')::timestamptz, now());
  v_h jsonb; v_rows jsonb; v_pts jsonb;
begin
  v_h := case when jsonb_typeof(p_new.sec->'qh') = 'object' and (p_new.sec->'qh'->>'g') = p_new.game_no::text then p_new.sec->'qh'
              else jsonb_build_object('g', p_new.game_no, 'r', '[]'::jsonb) end;
  -- this round once (a second close of the same round replaces it)
  v_h := jsonb_set(v_h, '{r}', coalesce((select jsonb_agg(x order by o) from jsonb_array_elements(v_h->'r') with ordinality e(x, o)
                                          where (x->>'n')::int <> p_new.round), '[]'::jsonb));
  select coalesce(jsonb_agg(jsonb_build_object('u', z.user_id, 'ok', z.ok, 'ms', z.ms,
           'p', case when z.ok then round(1000 * (1 - (z.ms / (v_t * 1000.0)) / 2))::int else 0 end) order by z.user_id), '[]'::jsonb)
    into v_rows from (
    select i.user_id, (i.val #>> '{}') = v_a::text as ok,
           greatest(0, least(v_t * 1000, round(extract(epoch from (i.updated_at - v_t0)) * 1000)::int)) as ms
      from public.spel_inputs i join public.spel_players p on p.room_id = i.room_id and p.user_id = i.user_id
     where i.room_id = p_new.id and i.game_no = p_new.game_no and i.round = p_new.round) z;
  v_h := jsonb_set(v_h, '{r}', (v_h->'r') || jsonb_build_array(jsonb_build_object('n', p_new.round, 'a', v_rows)));
  -- totals before / after this round, rank before / after (competition rank: equal scores share a place)
  with h as (
    select (a->>'u')::uuid as u, (x->>'n')::int as n, (a->>'p')::int as p
      from jsonb_array_elements(v_h->'r') x, jsonb_array_elements(x->'a') a
  ), t as (
    select pl.user_id, pl.k, pl.name, pl.ord,
           coalesce((select sum(h.p) from h where h.u = pl.user_id and h.n < p_new.round), 0)::int as b,
           coalesce((select sum(h.p) from h where h.u = pl.user_id), 0)::int as tot
      from public.spel_players pl where pl.room_id = p_new.id
  ), s as (
    update public.spel_players pl set score = t.tot from t where pl.room_id = p_new.id and pl.user_id = t.user_id returning pl.user_id
  ), rk as (
    select t.*, rank() over (order by t.tot desc) as rk, rank() over (order by t.b desc) as rk0
      from t join public.spel_players pl on pl.room_id = p_new.id and pl.user_id = t.user_id
     where pl.status = 'in' and pl.seat in ('play', 'watch')
  )
  select coalesce(jsonb_agg(jsonb_build_object('k', rk.k, 'name', rk.name, 'tot', rk.tot, 'rk', rk.rk, 'up', (rk.rk0 - rk.rk)::int,
           'ans', r1.x is not null, 'ok', coalesce((r1.x->>'ok')::boolean, false), 'p', coalesce((r1.x->>'p')::int, 0),
           'ms', (r1.x->>'ms')::int) order by rk.tot desc, rk.ord), '[]'::jsonb)
    into v_pts
    from rk left join lateral (select a as x from jsonb_array_elements(v_rows) a where (a->>'u')::uuid = rk.user_id limit 1) r1 on true
   where (select count(*) from s) >= 0;
  return jsonb_build_object('qh', v_h, 'pts', v_pts, 'qt', v_t);
end $$;

-- ---------- end awards from the game's history (skill only) ----------
create or replace function public.olnu_quiz_awards(p_new public.spel_rooms)
returns jsonb language plpgsql stable set search_path = public as $$
declare v_h jsonb := p_new.sec->'qh'; v_fast jsonb; v_streak jsonb; v_pct int; v_n int;
begin
  if jsonb_typeof(v_h) <> 'object' or (v_h->>'g') <> p_new.game_no::text then return null; end if;
  with h as (
    select (a->>'u')::uuid as u, (x->>'n')::int as n, (a->>'ok')::boolean as ok, (a->>'ms')::int as ms
      from jsonb_array_elements(v_h->'r') x, jsonb_array_elements(x->'a') a
  ), pl as (
    select p.user_id, p.k, p.name from public.spel_players p where p.room_id = p_new.id and p.status = 'in' and p.seat in ('play', 'watch')
  ), f as (
    select pl.k, pl.name, round(avg(h.ms))::int as ms, count(*) as n from h join pl on pl.user_id = h.u where h.ok group by pl.k, pl.name having count(*) >= 2
  )
  select case when (select count(*) from f f2 where f2.ms = (select min(ms) from f)) = 1
              then (select jsonb_build_object('k', f.k, 'name', f.name, 'ms', f.ms) from f order by f.ms limit 1) end
    into v_fast;
  -- longest run of right answers in round order (a missing or wrong answer ends a run)
  with rounds as (select (x->>'n')::int as n, x->'a' as a from jsonb_array_elements(v_h->'r') x),
  pl as (select p.user_id, p.k, p.name from public.spel_players p where p.room_id = p_new.id and p.status = 'in' and p.seat in ('play', 'watch')),
  g as (
    select pl.k, pl.name, rounds.n,
           exists (select 1 from jsonb_array_elements(rounds.a) y where (y->>'u')::uuid = pl.user_id and (y->>'ok')::boolean) as ok
      from pl cross join rounds
  ), runs as (
    select k, name, n, ok, n - row_number() over (partition by k, ok order by n) as grp from g
  ), best as (
    select k, name, max(c)::int as n from (select k, name, grp, count(*) as c from runs where ok group by k, name, grp) q group by k, name
  )
  select case when (select max(n) from best) >= 2 and (select count(*) from best b2 where b2.n = (select max(n) from best)) = 1
              then (select jsonb_build_object('k', b.k, 'name', b.name, 'n', b.n) from best b order by b.n desc limit 1) end
    into v_streak;
  select count(*)::int, case when count(*) > 0 then round(100.0 * count(*) filter (where (a->>'ok')::boolean) / count(*))::int end
    into v_n, v_pct
    from jsonb_array_elements(v_h->'r') x, jsonb_array_elements(x->'a') a
   where exists (select 1 from public.spel_players p where p.room_id = p_new.id and p.user_id = (a->>'u')::uuid and p.status = 'in');
  return jsonb_build_object('fast', v_fast, 'streak', v_streak, 'pct', v_pct, 'n', v_n);
end $$;

-- ---------- the room trigger: deadline at the start, points at the close, awards at the end ----------
create or replace function public.olnu_quiz_room_tg()
returns trigger language plpgsql set search_path = public as $$
declare v_t int; v_s jsonb;
begin
  if new.game <> 'quiz' then return new; end if;
  if new.phase = 'vote' and (old.phase is distinct from 'vote' or old.round is distinct from new.round) then
    v_t := public.olnu_quiz_qt(new.sec);
    new.pub := new.pub || jsonb_build_object('qt', v_t,
      'dl', coalesce((new.pub->>'t0')::timestamptz, now()) + make_interval(secs => v_t));
  elsif new.phase = 'result' and old.phase = 'vote' then
    v_s := public.olnu_quiz_score(new);
    new.sec := new.sec || jsonb_build_object('qh', v_s->'qh');
    new.pub := new.pub || jsonb_build_object('res', coalesce(new.pub->'res', '{}'::jsonb) || jsonb_build_object('pts', v_s->'pts', 'qt', v_s->'qt'),
      'board', public.olnu_spel_board(new.id));
  elsif new.phase = 'end' and old.phase is distinct from 'end' then
    new.pub := new.pub || jsonb_build_object('awards', public.olnu_quiz_awards(new), 'board', public.olnu_spel_board(new.id));
  end if;
  return new;
end $$;

create or replace trigger olnu_quiz_input before insert or update on public.spel_inputs
  for each row execute function public.olnu_quiz_input_tg();
create or replace trigger olnu_quiz_room before update on public.spel_rooms
  for each row when (new.game = 'quiz' and (old.phase is distinct from new.phase or old.round is distinct from new.round))
  execute function public.olnu_quiz_room_tg();

-- ---------- quiz_tick: the deadline passed → close the round now (server clock) ----------
create or replace function public.quiz_tick(p_room uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.olnu_uid(); r public.spel_rooms;
begin
  if v_uid is null then raise exception 'not_member'; end if;
  if not public.olnu_party_lim(v_uid, 'quiz_tick', 60, interval '1 minute') then raise exception 'slow_down'; end if;
  select * into r from public.spel_rooms where id = p_room for update;
  if r.id is null then raise exception 'room_not_found'; end if;
  if not public.olnu_gp_member(r.group_id, v_uid) then raise exception 'not_in_room'; end if;
  if not exists (select 1 from public.spel_players p where p.room_id = p_room and p.user_id = v_uid and p.status = 'in') then
    raise exception 'not_in_room';
  end if;
  if r.closed or r.expires_at <= now() then raise exception 'room_closed'; end if;
  if r.game = 'quiz' and r.phase = 'vote' and (r.pub->>'dl') is not null and now() >= (r.pub->>'dl')::timestamptz then
    perform public.olnu_spel_close(p_room);
  end if;
  return public.olnu_spel_view(p_room, v_uid);
end $$;

-- ---------- quiz_more: drink-free facts of the last 30 days (completed nights only) ----------
create or replace function public.quiz_more(p_room uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := public.olnu_uid(); r public.spel_rooms; v_pl uuid[]; v_ids uuid[];
  v_bars jsonb; v_spread jsonb; v_medals jsonb; v_days jsonb;
begin
  if v_uid is null then raise exception 'not_member'; end if;
  select * into r from public.spel_rooms where id = p_room;
  if r.id is null then raise exception 'room_not_found'; end if;
  if not public.olnu_gp_member(r.group_id, v_uid) then raise exception 'not_member'; end if;
  if not exists (select 1 from public.spel_players p where p.room_id = p_room and p.user_id = v_uid and p.status = 'in') then
    raise exception 'not_in_room';
  end if;
  -- the players (seated + the caller) and the subjects: members that no player has a block with (the quiz_facts rule, 0557)
  v_pl := array(select p.user_id from public.spel_players p where p.room_id = p_room and p.status = 'in' and p.seat in ('play', 'watch')
                union select v_uid);
  v_ids := coalesce(array(select gm.user_id from public.group_members gm where gm.group_id = r.group_id
                    and not exists (select 1 from unnest(v_pl) u(x) where public.olnu_ub_hidden(u.x, gm.user_id))), '{}'::uuid[]);
  -- check-in nights: completed nights (night <= now()) of the last 30 days, not a ghost row, not undone
  with ci as (
    select d.user_id, d.night, coalesce(nullif(d.bar_id, ''), d.bar_name) as bar, d.bar_name
      from public.drink_log d
     where d.user_id = any (v_ids) and d.kind = 'checkin' and d.night <= now() and d.night > now() - interval '30 days'
       and not coalesce(d.undone, false) and not coalesce(d.ghost, false) and d.bar_name is not null
  )
  select
    (select coalesce(jsonb_agg(jsonb_build_object('name', b.name, 'n', b.n) order by b.n desc, b.name), '[]'::jsonb) from (
       select max(ci.bar_name) as name, count(distinct (ci.user_id, ci.night))::int as n from ci group by ci.bar order by 2 desc limit 8) b),
    (select coalesce(jsonb_agg(jsonb_build_object('k', substr(md5('olnu-qf:' || p_room::text || ':' || s.user_id::text), 1, 10),
             'name', s.name, 'n', s.n) order by s.n desc, s.name), '[]'::jsonb) from (
       select ci.user_id, (select gm.display_name from public.group_members gm where gm.group_id = r.group_id and gm.user_id = ci.user_id) as name,
              count(distinct ci.bar)::int as n from ci group by ci.user_id) s where s.name is not null),
    (select coalesce(jsonb_agg(jsonb_build_object('d', w.d, 'n', w.n) order by w.n desc, w.d), '[]'::jsonb) from (
       select extract(isodow from ((x.night - interval '8 hours') at time zone 'Europe/Stockholm'))::int as d, count(*)::int as n
         from (select distinct ci.user_id, ci.night from ci) x group by 1) w)
    into v_bars, v_spread, v_days;
  -- medals: number of different medals per member (rewards, like meriter; not a drink count)
  select coalesce(jsonb_agg(jsonb_build_object('k', substr(md5('olnu-qf:' || p_room::text || ':' || m.user_id::text), 1, 10),
           'name', m.name, 'n', m.n) order by m.n desc, m.name), '[]'::jsonb) into v_medals from (
    select um.user_id, gm.display_name as name, count(distinct um.medal)::int as n
      from public.user_medals um join public.group_members gm on gm.group_id = r.group_id and gm.user_id = um.user_id
     where um.user_id = any (v_ids) and um.earned_at <= now() - interval '24 hours'
     group by um.user_id, gm.display_name) m;
  return jsonb_build_object('v', 1, 'bars', v_bars, 'spread', v_spread, 'medals', v_medals, 'days', v_days);
end $$;

revoke all on function public.olnu_quiz_qt(jsonb) from public, anon;
revoke all on function public.olnu_quiz_input_tg() from public, anon, authenticated;
revoke all on function public.olnu_quiz_room_tg() from public, anon, authenticated;
revoke all on function public.olnu_quiz_score(public.spel_rooms) from public, anon, authenticated;
revoke all on function public.olnu_quiz_awards(public.spel_rooms) from public, anon, authenticated;
revoke all on function public.quiz_tick(uuid) from public, anon;
grant execute on function public.quiz_tick(uuid) to authenticated;
revoke all on function public.quiz_more(uuid) from public, anon;
grant execute on function public.quiz_more(uuid) to authenticated;

select public.olnu_strip_cr();
