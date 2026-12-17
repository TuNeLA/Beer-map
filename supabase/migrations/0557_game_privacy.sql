-- 0557 🔒 Game privacy (lane a1priv, owner I-164 Wave A, 18 Dec 2026; findings: ops plan/games/t2 T02-04, T05-01, T05-02,
-- T05-03, T14-06, T14-07; brief: plan/games/t2/WAVE-A-BRIEFS.md "A1 privacy"). COORDINATOR-RUN, staging first. AFTER 0554 + 0555 + 0556.
-- Hard rule: privacy always holds. Before this file: no spel_* / party_* function looked at user_blocks; the 🧠 quiz was built on
-- the HOST phone with the host's block list and showed a 👻 Spöke member's drinks tonight as the right answer; a stranger with a
-- 4-letter party code sat down in a GROUP room; a member removed from the group kept playing.
--
-- How (rule A3, scripts/ci/no-anchor-patch.mjs): each changed function is a FULL create or replace. Source of each text =
-- pg_get_functiondef on a local rehearsal copy (schema snapshot + base + every release file incl. 0554 / 0555 / 0556 =
-- the texts of those files) with the /* a1p0557 */ lines added. SAFETY: the first block compares md5(prosrc) of the 11 live
-- bodies with that source; a different body STOPS the file (no silent revert). A body that already has 'a1p0557' passes (run twice = ok).
-- Decisions (T14 CHECKLIST defaults, owner answers only to change):
--   Block (0403 user_blocks, either way, olnu_ub_hidden):
--     JOIN   no new seat and no join request next to a present player (seen in 5 min) with a block either way: 'not_available'
--            (spel_open, party_join, spel_act 'ask'). The host's 'let' of such a request = "Inte nu" (seat 'no' / request 'no').
--            (HF-32: Anton blocked Nisse → Nisse asks → no seat, the host gets no request.)
--     READ   a block made DURING a game: the two stay seated, but each read hides the other: players, watch, reqs, the board,
--            every pub list with a 'k' (votes, results, winners), '<x>_name' next to a hidden '<x>_k', quiz pick names
--            (olnu_spel_view, olnu_party_view, spel_group, party_group). A vote / answer on a hidden player = 'invalid_vote'.
--   👻 Spöke tonight (ghost pin now, or a ghost drink tonight): a Spöke member may join and play (Q1 default: in-app yes); the
--     game reads show names and game data only (no place, no drinks). spel_group's name list leaves out a Spöke player (except me).
--     quiz_facts leaves every Spöke member out of every "tonight" fact and sum.
--   T14-06 a party code of a GROUP room seats members of that group only (group_members or event-group write access): else 'not_member'.
--   T14-07 a member removed from the group: every state poll / act of a member marks him 'left' (spel_players.status, party_players.status;
--     his open party request = 'no'); his own state / act = 'not_in_room'. (No row trigger: the word for that event is not allowed here.)
-- What it adds / changes:
--   olnu_gp_member(group, uid)      member of the group (or write access to the event group); null group = true (code-only party room)
--   olnu_gp_ghost(uid)              👻 Spöke tonight
--   olnu_gp_scrub(pub, ks, names)   removes hidden players from a jsonb tree (see READ above)
--   olnu_gp_blocked_spel / _party   a present player has a block with uid (either way)
--   olnu_gp_gone_spel / _party      marks players who are no longer group members 'left'
--   quiz_facts(room)                NEW RPC (T05-01/02/03, T05-05): the 🧠 Gängkollen facts for the PLAYERS of the room, built on the
--                                   server. Members blocked by ANY player are left out; Spöke members are left out of every tonight
--                                   fact (out now, place, first out) and of the out-now count. No drink counts at all (the drink
--                                   ranking questions are cut, T05-05). "Vem kom ut först": the first drink_log row tonight (any
--                                   kind, check-ins too; not undone, not a ghost drink; members who went home stay in), first_ok =
--                                   the first two are 10 min or more apart (else no question). Caller = a player of the room.
--   spel_act 'start'                stores the dealt deck kind (p_data.deck {dry, hot}) in sec.deck; the view shows it as 'deck'
--                                   (C1 step 2: every phone maps the dealt index through the same filtered list).
--   spel_act 'vote'                 'p' = 🤐 Passa in vem / aldrig / hellre (in no list, no score; T03-04, T20-05).
--   0452 game-start triggers        DISABLED (gminvite DONE "Needs coordinator" 2: a 2nd slow push that skips the block rule).
-- Old client: works (new keys only; 'not_available' shows the generic error text until the new client loads).
-- Information only: no count, no goal, no push (no-drinking-push rule). Additive. Safe to run twice. CR LF safe.
-- Needs: 0403 (olnu_ub_hidden), 0165 (drink_log), 0554, 0555, 0556, olnu_strip_cr (0436).
-- Check after the run (expect t, t, t, t, t, t, t, t, t):
--   select position('a1p0557' in pg_get_functiondef('public.spel_act(uuid,text,text,jsonb)'::regprocedure)) > 0,
--     position('a1p0557' in pg_get_functiondef('public.spel_open(uuid,text)'::regprocedure)) > 0,
--     position('a1p0557' in pg_get_functiondef('public.olnu_spel_view(uuid,uuid)'::regprocedure)) > 0,
--     position('a1p0557' in pg_get_functiondef('public.party_join(text,text)'::regprocedure)) > 0,
--     position('a1p0557' in pg_get_functiondef('public.olnu_party_view(uuid,uuid)'::regprocedure)) > 0,
--     to_regprocedure('public.quiz_facts(uuid)') is not null,
--     not has_function_privilege('anon', 'public.quiz_facts(uuid)', 'execute'),
--     not has_function_privilege('authenticated', 'public.olnu_gp_scrub(jsonb,text[],text[],text)', 'execute'),
--     not exists (select 1 from pg_trigger where tgname in ('olnu_game_start_party', 'olnu_game_start_spel') and tgenabled <> 'D');

-- ---------- helpers ----------
create or replace function public.olnu_gp_member(p_group uuid, p_uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select p_group is null or (p_uid is not null and (
    exists (select 1 from public.group_members m where m.group_id = p_group and m.user_id = p_uid)
    or public.olnu_evg_member(p_group, p_uid)));
$$;

-- 👻 Spöke tonight: a ghost pin now, or a drink logged as a ghost this night
create or replace function public.olnu_gp_ghost(p_uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select p_uid is not null and (
    exists (select 1 from public.beers b where b.user_id = p_uid and coalesce(b.ghost, false) and b.expires_at > now())
    or exists (select 1 from public.drink_log d where d.user_id = p_uid and d.night > now() and d.at > now() - interval '24 hours' and d.ghost));
$$;

-- Removes the hidden players (k in p_ks) from a jsonb tree: array items {k: hidden} and hidden k strings go; the 'name' of an
-- object with a hidden k and '<x>_name' next to a hidden '<x>_k' become null; name strings in a 'names' / 'winners' list go.
create or replace function public.olnu_gp_scrub(p jsonb, p_ks text[], p_names text[], p_key text default null)
returns jsonb language plpgsql immutable set search_path = public as $$
declare v jsonb; x jsonb; kk text;
begin
  if p is null or coalesce(cardinality(p_ks), 0) = 0 then return p; end if;
  if jsonb_typeof(p) = 'array' then
    v := '[]'::jsonb;
    for x in select e from jsonb_array_elements(p) e loop
      if jsonb_typeof(x) = 'object' and x->>'k' = any (p_ks) then continue; end if;
      if jsonb_typeof(x) = 'string' and (x #>> '{}' = any (p_ks)
         or (coalesce(p_key, '') in ('names', 'winners') and x #>> '{}' = any (coalesce(p_names, '{}'::text[])))) then continue; end if;
      v := v || jsonb_build_array(public.olnu_gp_scrub(x, p_ks, p_names, p_key));
    end loop;
    return v;
  elsif jsonb_typeof(p) = 'object' then
    v := '{}'::jsonb;
    for kk, x in select e.key, e.value from jsonb_each(p) e loop
      v := v || jsonb_build_object(kk, public.olnu_gp_scrub(x, p_ks, p_names, kk));
    end loop;
    if v->>'k' = any (p_ks) and v ? 'name' then v := v || jsonb_build_object('name', null); end if;
    for kk in select e.key from jsonb_each_text(p) e where right(e.key, 2) = '_k' and e.value = any (p_ks) loop
      if v ? (left(kk, -2) || '_name') then v := v || jsonb_build_object(left(kk, -2) || '_name', null); end if;
    end loop;
    return v;
  end if;
  return p;
end $$;

-- a present player of the room (seen in the last 5 min) has a block with p_uid, either way
create or replace function public.olnu_gp_blocked_spel(p_room uuid, p_uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.spel_players p where p.room_id = p_room and p.user_id <> p_uid and p.status = 'in'
                   and p.seen_at > now() - interval '5 minutes' and public.olnu_ub_hidden(p_uid, p.user_id));
$$;
create or replace function public.olnu_gp_blocked_party(p_room uuid, p_uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.party_players p where p.room_id = p_room and p.user_id <> p_uid and p.status <> 'left'
                   and p.seen_at > now() - interval '5 minutes' and public.olnu_ub_hidden(p_uid, p.user_id));
$$;

-- T14-07: players who are no longer members of the room's group leave the room (true = somebody left)
create or replace function public.olnu_gp_gone_spel(p_room uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_g uuid; v_n int;
begin
  select group_id into v_g from public.spel_rooms where id = p_room;
  if v_g is null then return false; end if;
  update public.spel_players p set status = 'left' where p.room_id = p_room and p.status = 'in' and not public.olnu_gp_member(v_g, p.user_id);
  get diagnostics v_n = row_count;
  if v_n = 0 then return false; end if;
  update public.spel_rooms set v = v + 1 where id = p_room;
  perform public.olnu_spel_auto(p_room);
  return true;
end $$;
create or replace function public.olnu_gp_gone_party(p_room uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_g uuid; v_n int;
begin
  select group_id into v_g from public.party_rooms where id = p_room;
  if v_g is null then return false; end if;
  update public.party_reqs q set status = 'no', decided_at = now()
   where q.room_id = p_room and q.status = 'ask' and not public.olnu_gp_member(v_g, q.user_id);
  update public.party_players p set status = 'left', is_host = false
   where p.room_id = p_room and p.status <> 'left' and not public.olnu_gp_member(v_g, p.user_id);
  get diagnostics v_n = row_count;
  if v_n = 0 then return false; end if;
  update public.party_rooms set v = v + 1, updated_at = now() where id = p_room;
  perform public.olnu_party_next(p_room, false);
  return true;
end $$;

do $g$
declare f text;
begin
  foreach f in array array['olnu_gp_member(uuid,uuid)', 'olnu_gp_ghost(uuid)', 'olnu_gp_scrub(jsonb,text[],text[],text)',
      'olnu_gp_blocked_spel(uuid,uuid)', 'olnu_gp_blocked_party(uuid,uuid)', 'olnu_gp_gone_spel(uuid)', 'olnu_gp_gone_party(uuid)'] loop
    execute 'revoke all on function public.' || f || ' from public';
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute 'revoke all on function public.' || f || ' from anon, authenticated';
    end if;
  end loop;
end $g$;

-- ---------- safety: each live body must be the 0554 / 0555 text this file was built on (md5 of prosrc), or already 0557 ----------
do $chk$
declare x record;
begin
  for x in select * from (values
    ('public.olnu_spel_view(uuid,uuid)', '2dd02bca3e65b4d20659b9049e725d7c'),
    ('public.spel_group(uuid)', '395bf0d3a884bbdd21fc325f6f0ed3b8'),
    ('public.spel_state(uuid,integer)', 'a562c22f8f0717b97d9a0c90a815605a'),
    ('public.spel_open(uuid,text)', '081ce2d0881664601a80335b18459d8a'),
    ('public.spel_act(uuid,text,text,jsonb)', '28507029be3a19872f21ae5fd16a763c'),
    ('public.party_join(text,text)', '4aab6a9678216e995c116eaa758fc0d0'),
    ('public.party_state(uuid,integer)', '810faf8edabe87fc2d48dc2212c0e7f7'),
    ('public.party_act(uuid,text,text,jsonb)', '04031525f3995f82138d67b8c8ec0628'),
    ('public.olnu_party_act555(uuid,text,text)', '4646813d74fd2667b00fd2548fa19399'),
    ('public.olnu_party_view(uuid,uuid)', '086da48ef83d8136bebffe7b79a713fe'),
    ('public.party_group(uuid)', '10216c3b1d51a0fc6ca03330ef80248f')
  ) v(fn, want) loop
    if position('a1p0557' in (select prosrc from pg_proc where oid = x.fn::regprocedure)) = 0
       and (select md5(prosrc) from pg_proc where oid = x.fn::regprocedure) <> x.want then
      raise exception '0557: % is not the expected source (md5 of its body differs). Stop: ask lane a1priv to rebuild it from the live text.', x.fn;
    end if;
  end loop;
end $chk$;

-- ---------- olnu_spel_view(uuid,uuid) (source md5 2dd02bca3e65b4d20659b9049e725d7c) ----------
CREATE OR REPLACE FUNCTION public.olnu_spel_view(p_room uuid, p_uid uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r public.spel_rooms; me public.spel_players; v_done uuid[]; v_players jsonb; v_mine jsonb; v_judge uuid; v_jon boolean;
  v_force boolean := false; v_c text; v_act0554 uuid[]; v_h0554 uuid; v_hs0554 timestamptz; v_hide0554 boolean;
  v_hk0557 text[]; v_hn0557 text[];
begin
  select * into r from public.spel_rooms where id = p_room;
  select * into me from public.spel_players where room_id = p_room and user_id = p_uid;
  v_act0554 := public.olnu_spel_active(p_room);   -- gm0554
  v_h0554 := case when r.created_by = any (v_act0554) then r.created_by else v_act0554[1] end;
  select seen_at into v_hs0554 from public.spel_players where room_id = p_room and user_id = v_h0554;
  v_hide0554 := coalesce(me.seat, 'req') in ('req', 'no') and r.phase not in ('lobby', 'end');
  v_judge := nullif(r.sec->>'judge', '')::uuid;
  -- a1p0557 block (0403, either way): the players I must not see are left out of every list, and out of pub (votes, results, board)
  v_hk0557 := coalesce(array(select p.k from public.spel_players p where p.room_id = p_room and p.user_id <> p_uid
                               and public.olnu_ub_hidden(p_uid, p.user_id)), '{}'::text[]);
  v_hn0557 := coalesce(array(select p.name from public.spel_players p where p.room_id = p_room and p.k = any (v_hk0557)), '{}'::text[]);
  v_done := coalesce(array(select i.user_id from public.spel_inputs i where i.room_id = p_room and i.game_no = r.game_no and i.round = r.round), '{}'::uuid[]);
  select coalesce(jsonb_agg(jsonb_build_object('k', p.k, 'name', p.name, 'score', p.score, 'is_me', p.user_id = p_uid,
           'done', p.user_id = any (v_done), 'judge', r.game = 'kort' and p.user_id = v_judge,
           'on', p.user_id = any (v_act0554), 'away', p.seen_at < now() - interval '20 seconds') order by p.ord), '[]'::jsonb)
    into v_players from public.spel_players p where p.room_id = p_room and p.status = 'in' and p.seat = 'play' and not (p.k = any (v_hk0557));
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
    'round', r.round, 'goal', r.goal, 'game_no', r.game_no, 'pub', case when v_hide0554 then '{}'::jsonb else public.olnu_gp_scrub(r.pub, v_hk0557, v_hn0557) end, 'closed', r.closed or r.expires_at <= now(),
    'expires_at', r.expires_at, 'creator_k', v_c, 'judge_on', coalesce(v_jon, false),
    'me', jsonb_build_object('k', me.k, 'name', me.name, 'score', me.score, 'status', me.status, 'seat', coalesce(me.seat, 'req'), 'req_at', me.req_at,
      'hand', case when r.game = 'kort' and r.phase <> 'lobby' and me.seat = 'play' then to_jsonb(me.hand) else '[]'::jsonb end,
      'judge', r.game = 'kort' and p_uid = v_judge, 'mine', v_mine, 'can_force', v_force),
    'players', v_players, 'v554', 1, 'v557', 1, 'deck', r.sec->'deck',
    'host_k', (select k from public.spel_players where room_id = p_room and user_id = v_h0554),
    'host_away', coalesce(v_hs0554 < now() - interval '45 seconds', false),
    'min', case when r.game in ('kort', 'vem') then 3 else 2 end, 'max', public.olnu_spel_max(r.game),
    'watch', (select coalesce(jsonb_agg(jsonb_build_object('k', p.k, 'name', p.name) order by p.ord), '[]'::jsonb)
                from public.spel_players p where p.room_id = p_room and p.status = 'in' and p.seat = 'watch' and not (p.k = any (v_hk0557))),
    'reqs', (select coalesce(jsonb_agg(jsonb_build_object('k', p.k, 'name', p.name, 'at', p.req_at) order by p.req_at), '[]'::jsonb)
               from public.spel_players p where p.room_id = p_room and p.status = 'in' and p.seat = 'req' and p.seen_at > now() - interval '5 minutes'
                and not (p.k = any (v_hk0557))));
end; $function$;

-- ---------- spel_group(uuid) (source md5 395bf0d3a884bbdd21fc325f6f0ed3b8) ----------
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
  -- a1p0557: names = not blocked with me (0403) and not in 👻 Spöke tonight (unless it is me); the count stays
  select count(*)::int, coalesce(jsonb_agg(p.name order by p.seen_at desc) filter (where not public.olnu_ub_hidden(v_uid, p.user_id)
           and (p.user_id = v_uid or not public.olnu_gp_ghost(p.user_id))), '[]'::jsonb) into v_n, v_names
    from public.spel_players p where p.room_id = r.id and p.user_id = any (public.olnu_spel_active(r.id));   -- gm0554
  select exists (select 1 from public.spel_players p where p.room_id = r.id and p.user_id = v_uid and p.status = 'in') into v_in;
  if v_n = 0 then return jsonb_build_object('room', null); end if;
  return jsonb_build_object('room', jsonb_build_object('id', r.id, 'game', r.game, 'phase', r.phase, 'round', r.round, 'n', v_n,
    'names', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (select jsonb_array_elements(v_names) x limit 4) s), 'is_in', v_in, 'v554', 1,
    'seat', (select p.seat from public.spel_players p where p.room_id = r.id and p.user_id = v_uid and p.status = 'in'),
    'host_name', (select p.name from public.spel_players p where p.room_id = r.id and p.user_id = public.olnu_spel_host(r.id)
                    and not public.olnu_ub_hidden(v_uid, p.user_id)),   -- a1p0557
    'min', case when r.game in ('kort', 'vem') then 3 else 2 end, 'max', public.olnu_spel_max(r.game),
    'reqs', case when v_uid = public.olnu_spel_host(r.id) then
      (select coalesce(jsonb_agg(jsonb_build_object('k', p.k, 'name', p.name, 'at', p.req_at) order by p.req_at), '[]'::jsonb)
         from public.spel_players p where p.room_id = r.id and p.status = 'in' and p.seat = 'req' and p.seen_at > now() - interval '5 minutes'
          and not public.olnu_ub_hidden(v_uid, p.user_id))
      else '[]'::jsonb end));
end; $function$;

-- ---------- spel_state(uuid,integer) (source md5 a562c22f8f0717b97d9a0c90a815605a) ----------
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
  -- a1p0557 T14-07: a member removed from the group leaves the room (every poll of a member marks it) and reads nothing
  if not public.olnu_gp_member(r.group_id, v_uid) then raise exception 'not_in_room'; end if;
  if public.olnu_gp_gone_spel(p_room) then select * into r from public.spel_rooms where id = p_room; end if;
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

-- ---------- spel_open(uuid,text) (source md5 081ce2d0881664601a80335b18459d8a) ----------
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
  -- a1p0557 block (0403, either way): no new seat and no request next to a player who blocked me or whom I blocked
  -- (a kept seat stays: a block made during the game hides the two from each other in every read)
  if not (me.user_id is not null and me.status = 'in' and me.seen_at > now() - interval '5 minutes')
     and public.olnu_gp_blocked_spel(r.id, v_uid) then raise exception 'not_available'; end if;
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

-- ---------- spel_act(uuid,text,text,jsonb) (source md5 28507029be3a19872f21ae5fd16a763c) ----------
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
  if not public.olnu_gp_member(r.group_id, v_uid) then raise exception 'not_in_room'; end if;   -- a1p0557 T14-07
  perform public.olnu_gp_gone_spel(p_room);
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
    if p_act = 'let' and public.olnu_gp_blocked_spel(p_room, t0554.user_id) then   -- a1p0557 a block came after the request: no seat
      update public.spel_players set seat = 'no', req_at = now() where room_id = p_room and user_id = t0554.user_id;
      update public.spel_rooms set v = v + 1 where id = p_room;
      return public.olnu_spel_view(p_room, v_uid);
    end if;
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
    if public.olnu_gp_blocked_spel(p_room, v_uid) then raise exception 'not_available'; end if;   -- a1p0557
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
    -- a1p0557 the deck the starter dealt from (C1 step 2): dry = no drink-tagged cards, hot = the opt-in spicy lines.
    -- Every phone maps the dealt index through the SAME filtered list (view key 'deck'); none = the full deck (old client).
    v_sec := (v_sec - 'deck') || case when jsonb_typeof(p_data->'deck') = 'object' then jsonb_build_object('deck', jsonb_build_object(
      'dry', coalesce(p_data->'deck'->'dry', 'true'::jsonb) <> 'false'::jsonb, 'hot', coalesce(p_data->'deck'->'hot', 'false'::jsonb) = 'true'::jsonb))
      else '{}'::jsonb end;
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
      if p_val is null or (p_val <> 'p' and (p_val = me.k or not exists (select 1 from public.spel_players p where p.room_id = p_room and p.k = p_val and p.status = 'in' and p.seat = 'play'
          and not public.olnu_ub_hidden(v_uid, p.user_id)))) then   -- a1p0557 never a vote on a blocked player; 'p' = Passa
        raise exception 'invalid_vote'; end if;
    elsif r.game = 'aldrig' then
      if p_val is null or p_val not in ('y', 'n', 'p') then raise exception 'invalid_vote'; end if;   -- a1p0557 'p' = Passa (in no list)
    elsif r.game = 'quiz' then
      if p_val is null or p_val !~ '^[0-3]$' or p_val::int >= coalesce(jsonb_array_length(r.pub->'q'->'o'), 0) then raise exception 'invalid_vote'; end if;
    else
      if p_val is null or p_val not in ('a', 'b', 'p') then raise exception 'invalid_vote'; end if;   -- a1p0557 'p' = Passa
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

-- ---------- party_join(text,text) (source md5 4aab6a9678216e995c116eaa758fc0d0) ----------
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
  -- a1p0557 T14-06: the code of a GROUP room lets in members of that group only (a stranger with the 4 letters: refused)
  if r.group_id is not null and not public.olnu_gp_member(r.group_id, v_uid) then raise exception 'not_member'; end if;
  select * into v_old from public.party_players where room_id = r.id and user_id = v_uid;
  -- a1p0557 block (0403, either way): no new seat and no request next to a player who blocked me or whom I blocked
  if not (v_old.user_id is not null and v_old.status <> 'left' and v_old.seen_at > now() - interval '5 minutes')
     and public.olnu_gp_blocked_party(r.id, v_uid) then raise exception 'not_available'; end if;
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

-- ---------- party_state(uuid,integer) (source md5 810faf8edabe87fc2d48dc2212c0e7f7) ----------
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
  -- a1p0557 T14-07: a member removed from the group leaves the room (every poll of a member marks it) and reads nothing
  if not public.olnu_gp_member(r.group_id, v_uid) then raise exception 'not_in_room'; end if;
  if public.olnu_gp_gone_party(p_room) then select * into r from public.party_rooms where id = p_room; end if;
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

-- ---------- party_act(uuid,text,text,jsonb) (source md5 04031525f3995f82138d67b8c8ec0628) ----------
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

-- ---------- olnu_party_act555(uuid,text,text) (source md5 4646813d74fd2667b00fd2548fa19399) ----------
CREATE OR REPLACE FUNCTION public.olnu_party_act555(p_room uuid, p_act text, p_val text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  if p_act = 'deny' or public.olnu_gp_blocked_party(p_room, q.user_id) then   -- a1p0557 a block came after the request: no seat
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
end $function$;

-- ---------- olnu_party_view(uuid,uuid) (source md5 086da48ef83d8136bebffe7b79a713fe) ----------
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

-- ---------- party_group(uuid) (source md5 10216c3b1d51a0fc6ca03330ef80248f) ----------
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
  select p.name into v_host from public.party_players p where p.room_id = r.id and p.user_id = r.host
     and not public.olnu_ub_hidden(v_uid, p.user_id);   -- a1p0557 block
  return jsonb_build_object('room', jsonb_build_object('id', r.id, 'code', r.code, 'game', r.game, 'phase', r.phase,
    'n', v_n, 'host_name', v_host, 'round', r.round, 'max', public.olnu_party_max(r.game) /*gm0555*/,
    'req', (select q.status from public.party_reqs q where q.room_id = r.id and q.user_id = v_uid), 'is_in', coalesce(v_in, false), 'is_host', r.host = v_uid, 'expires_at', r.expires_at));
end; $function$;

-- ---------- quiz_facts(room): the 🧠 Gängkollen facts, built on the server for the players of the room (T05-01/02/03/05) ----------
-- Subjects = the members of the room's group that NO player of the room has a block with (either way). Every "tonight" fact
-- (out now, the place, the first out, the out-now count) leaves out 👻 Spöke members. No drink count is given out at all.
-- k = a key for this room only (not the group key). The phone builds the questions from these facts (spel-quiz.js).
create or replace function public.quiz_facts(p_room uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := public.olnu_uid(); r public.spel_rooms; v_pl uuid[]; v_ids uuid[]; v_tn uuid[];
  v_chief uuid; v_owner uuid; v_mem jsonb; v_out jsonb; v_first jsonb; v_live int; v_ok boolean := false;
begin
  if v_uid is null then raise exception 'not_member'; end if;
  select * into r from public.spel_rooms where id = p_room;
  if r.id is null then raise exception 'room_not_found'; end if;
  if not public.olnu_gp_member(r.group_id, v_uid) then raise exception 'not_member'; end if;
  if not exists (select 1 from public.spel_players p where p.room_id = p_room and p.user_id = v_uid and p.status = 'in') then
    raise exception 'not_in_room';
  end if;
  -- the players: seated (play / watch) and the caller
  v_pl := array(select p.user_id from public.spel_players p where p.room_id = p_room and p.status = 'in' and p.seat in ('play', 'watch')
                union select v_uid);
  -- the subjects: members that no player has a block with
  v_ids := coalesce(array(select gm.user_id from public.group_members gm where gm.group_id = r.group_id
                    and not exists (select 1 from unnest(v_pl) u(x) where public.olnu_ub_hidden(u.x, gm.user_id))), '{}'::uuid[]);
  -- the subjects of tonight's facts: no 👻 Spöke member
  v_tn := coalesce(array(select x from unnest(v_ids) x where not public.olnu_gp_ghost(x)), '{}'::uuid[]);
  v_chief := public.olnu_chief_of(r.group_id);
  v_owner := public.olnu_owner_of(r.group_id);
  select coalesce(jsonb_agg(jsonb_build_object('k', substr(md5('olnu-qf:' || p_room::text || ':' || gm.user_id::text), 1, 10),
           'name', gm.display_name, 'meriter', public.olnu_meriter(gm.user_id),
           'rank', (select x.idx from public.olnu_rank_of(public.olnu_meriter(gm.user_id)) x),
           'is_chief', coalesce(gm.user_id = v_chief, false), 'is_owner', coalesce(gm.user_id = v_owner, false),
           'joined_at', gm.joined_at, 'home_town', public.olnu_home_town(gm.user_id), 'plays', gm.user_id = any (v_pl))
           order by gm.joined_at), '[]'::jsonb)
    into v_mem from public.group_members gm where gm.group_id = r.group_id and gm.user_id = any (v_ids);
  select count(*)::int into v_live from unnest(v_tn) x where coalesce((select po.is_out from public.olnu_friend_out(x) po limit 1), false);
  -- out now with a place (the group_now rule: a live pin that is not a ghost; place = the check-in, else an exact bar snap)
  select coalesce(jsonb_agg(jsonb_build_object('k', substr(md5('olnu-qf:' || p_room::text || ':' || o.user_id::text), 1, 10),
           'name', o.name, 'place', o.place) order by o.name), '[]'::jsonb) into v_out from (
    select gm.user_id, gm.display_name as name,
           coalesce((select c.bar_name from public.checkins c where c.user_id = gm.user_id and c.expires_at > now() order by c.created_at desc limit 1),
                    case when b.precise and b.snap_bar is not null then (select bl.name from public.bars_lite bl where bl.id = b.snap_bar) end) as place
      from public.group_members gm join public.beers b on b.user_id = gm.user_id
     where gm.group_id = r.group_id and gm.user_id = any (v_tn) and b.expires_at > now() and not coalesce(b.stopped, false)
       and not coalesce(b.ghost, false) and coalesce(b.beer_count, 0) + coalesce(b.other_count, 0) > 0) o
   where o.place is not null;
  -- "Vem kom ut först ikväll?": the first drink_log row of this night (any kind, check-ins too; not undone, not a ghost drink).
  -- People who went home stay in (the row stays). Spöke members are out (v_tn).
  select coalesce(jsonb_agg(jsonb_build_object('k', substr(md5('olnu-qf:' || p_room::text || ':' || f.user_id::text), 1, 10),
           'name', f.name, 'at', f.at) order by f.at), '[]'::jsonb) into v_first from (
    select gm.user_id, gm.display_name as name, min(d.at) as at
      from public.group_members gm join public.drink_log d on d.user_id = gm.user_id
     where gm.group_id = r.group_id and gm.user_id = any (v_tn) and d.night > now() and d.at > now() - interval '24 hours'
       and not d.undone and not d.ghost
     group by gm.user_id, gm.display_name) f;
  if jsonb_array_length(v_first) >= 2 then
    v_ok := (v_first->1->>'at')::timestamptz - (v_first->0->>'at')::timestamptz >= interval '10 minutes';
  end if;
  return jsonb_build_object('v', 1, 'n', cardinality(v_ids), 'players', cardinality(v_pl), 'members', v_mem,
    'live_n', v_live, 'out', v_out, 'first', v_first, 'first_ok', v_ok);
end $$;
revoke all on function public.quiz_facts(uuid) from public;
do $g$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on function public.quiz_facts(uuid) from anon';
    execute 'grant execute on function public.quiz_facts(uuid) to authenticated';
  end if;
end $g$;

-- ---------- the 0452 game-start push triggers: off (one invite path = 0556 game_invite, which skips blocks) ----------
do $t$ begin
  if exists (select 1 from pg_trigger where tgname = 'olnu_game_start_party' and tgrelid = 'public.party_rooms'::regclass) then
    execute 'alter table public.party_rooms disable trigger olnu_game_start_party';
  end if;
  if exists (select 1 from pg_trigger where tgname = 'olnu_game_start_spel' and tgrelid = 'public.spel_rooms'::regclass) then
    execute 'alter table public.spel_rooms disable trigger olnu_game_start_spel';
  end if;
end $t$;

select public.olnu_strip_cr();
