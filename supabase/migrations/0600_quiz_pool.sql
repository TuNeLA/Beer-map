-- 0600 (lane r-games, review 26 Dec 2026, R-44): Gängkollen does not repeat. "Vem sa det?" from Citatboken, and questions that the
-- group writes. COORDINATOR-RUN, staging first. AFTER 0557 + 0559 + 0560 (it uses olnu_gp_member, olnu_ub_hidden, olnu_kort_bad).
-- It replaces NO existing function and touches no room logic. Old client: works (it never calls these). New client on an old
-- database: works (the phone of the host remembers the asked questions itself; no quotes, no own questions).
-- What it adds:
--   quiz_asked                      the questions a group has had: a short key (question type + a hash made on the phone), and when.
--                                   No text, no name, no user.
--   quiz_own                        questions the group writes: the text, the right answer first, 1-3 wrong answers, the writer.
--                                   status 'ok' | 'gone' (taken back by the writer, or reported by a member: gone_by, gone_at).
--   olnu_quiz_own_bad(q, o)         the check: lengths (question 8-120, answers 1-48), 2-4 different answers, and the rules of
--                                   olnu_kort_bad (0560: no links, numbers, minors, drink push, slurs). null = OK.
--   olnu_quiz_room(room, uid)       the shared gate: a player of a quiz room of the group, else an exception; returns the room.
--   quiz_pool(room)                 RPC (a player): {v, asked: [keys, newest first, max 300], quotes: [{id, k, name, body}],
--                                   own: [{id, q, o, mine}], mine_n, max}. k = the quiz_facts key (0557) of the quoted member.
--   quiz_asked_add(room, keys)      RPC (a player, max 30 keys): these questions were in the game that starts now.
--   quiz_own_add(room, q, o)        RPC (a seated player): a new question for the group (max 20 live ones per writer).
--   quiz_own_gone(room, id)         RPC (a player): take back (the writer) or report (another member). It is gone at once.
-- Privacy (the 0557 rules hold): a quote is only used when it is revealed (reveal_at) and not hidden, the quoted name is a member
--   that no player of the room has a block with, and no player has a block with the one who saved it. An own question is only
--   used when its writer is still a member and no player has a block with the writer. The writer's name is never sent.
-- No drinking words, no counts, no push. Additive. Safe to run twice. CR LF safe.
-- Check after the run (expect t, t, t, t, t, t, t, t):
--   select to_regclass('public.quiz_asked') is not null, to_regclass('public.quiz_own') is not null,
--     has_function_privilege('authenticated', 'public.quiz_pool(uuid)', 'execute'),
--     not has_function_privilege('anon', 'public.quiz_pool(uuid)', 'execute'),
--     has_function_privilege('authenticated', 'public.quiz_own_add(uuid,text,jsonb)', 'execute'),
--     not has_function_privilege('anon', 'public.quiz_asked_add(uuid,text[])', 'execute'),
--     not has_function_privilege('authenticated', 'public.olnu_quiz_room(uuid,uuid)', 'execute'),
--     public.olnu_quiz_own_bad('Drick en till nu, Anton?', '["ja","nej"]'::jsonb) = 'drink';

-- ---------- tables (RLS on, no policy: only the functions below read or write them) ----------
create table if not exists public.quiz_asked (
  group_id uuid not null,
  qk text not null check (qk ~ '^[a-z0-9:_-]{1,40}$'),
  at timestamptz not null default now(),
  primary key (group_id, qk)
);
create index if not exists quiz_asked_at on public.quiz_asked (group_id, at desc);
create table if not exists public.quiz_own (
  id bigserial primary key,
  group_id uuid not null,
  user_id uuid not null,
  q text not null,
  o jsonb not null,
  status text not null default 'ok' check (status in ('ok', 'gone')),
  created_at timestamptz not null default now(),
  gone_by uuid,
  gone_at timestamptz
);
create index if not exists quiz_own_group on public.quiz_own (group_id, status, id desc);
create index if not exists quiz_own_user on public.quiz_own (user_id);
alter table public.quiz_asked enable row level security;
alter table public.quiz_own enable row level security;
revoke all on table public.quiz_asked from public, anon, authenticated;
revoke all on table public.quiz_own from public, anon, authenticated;
revoke all on sequence public.quiz_own_id_seq from public, anon, authenticated;

-- ---------- the check of an own question: null = OK, else the reason ----------
create or replace function public.olnu_quiz_own_bad(p_q text, p_o jsonb)
returns text language plpgsql immutable set search_path = public as $$
declare v_t text; v_b text; v_n int := 0; v_seen text[] := '{}'::text[];
begin
  if char_length(btrim(coalesce(p_q, ''))) not between 8 and 120 then return 'length'; end if;
  if position('___' in p_q) > 0 then return 'blanks'; end if;
  v_b := public.olnu_kort_bad(p_q, 'b');
  if v_b is not null then return v_b; end if;
  if jsonb_typeof(p_o) is distinct from 'array' then return 'answers'; end if;
  if jsonb_array_length(p_o) not between 2 and 4 then return 'answers'; end if;
  for v_t in select x from jsonb_array_elements_text(p_o) x loop
    v_t := btrim(coalesce(v_t, ''));
    if char_length(v_t) not between 1 and 48 then return 'answers'; end if;
    if lower(v_t) = any (v_seen) then return 'same'; end if;
    v_seen := v_seen || lower(v_t);
    v_b := public.olnu_kort_bad('- ' || v_t, 'w');   -- '- ': an answer may be one letter or digit long
    if v_b is not null then return v_b; end if;
    v_n := v_n + 1;
  end loop;
  return null;
end $$;

-- ---------- the gate: a player of an open Gängkollen room, still a member of its group ----------
create or replace function public.olnu_quiz_room(p_room uuid, p_uid uuid)
returns public.spel_rooms language plpgsql stable security definer set search_path = public as $$
declare r public.spel_rooms;
begin
  if p_uid is null then raise exception 'not_member'; end if;
  select * into r from public.spel_rooms where id = p_room;
  if r.id is null then raise exception 'room_not_found'; end if;
  if r.closed or r.expires_at <= now() then raise exception 'room_closed'; end if;
  if not public.olnu_gp_member(r.group_id, p_uid) then raise exception 'not_member'; end if;
  if not exists (select 1 from public.spel_players p where p.room_id = p_room and p.user_id = p_uid and p.status = 'in' and p.seat in ('play', 'watch')) then
    raise exception 'not_in_room';
  end if;
  if r.game <> 'quiz' then raise exception 'not_now'; end if;
  return r;
end $$;

-- ---------- quiz_pool: what was asked, the quotes, the group's own questions ----------
create or replace function public.quiz_pool(p_room uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := public.olnu_uid(); r public.spel_rooms; v_pl uuid[]; v_ids uuid[];
  v_asked jsonb; v_quotes jsonb; v_own jsonb; v_mine int;
begin
  r := public.olnu_quiz_room(p_room, v_uid);
  -- the players (seated + the caller) and the subjects: members that no player has a block with (the quiz_facts rule, 0557)
  v_pl := array(select p.user_id from public.spel_players p where p.room_id = p_room and p.status = 'in' and p.seat in ('play', 'watch')
                union select v_uid);
  v_ids := coalesce(array(select gm.user_id from public.group_members gm where gm.group_id = r.group_id
                    and not exists (select 1 from unnest(v_pl) u(x) where public.olnu_ub_hidden(u.x, gm.user_id))), '{}'::uuid[]);
  select coalesce(jsonb_agg(a.qk order by a.at desc, a.qk), '[]'::jsonb) into v_asked
    from (select qa.qk, qa.at from public.quiz_asked qa where qa.group_id = r.group_id order by qa.at desc, qa.qk limit 300) a;
  -- "Vem sa det?": the quoted name must be exactly one member of the group (a free text name or two with one name = no question)
  select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'k', substr(md5('olnu-qf:' || p_room::text || ':' || z.uid::text), 1, 10),
           'name', z.name, 'body', z.body) order by z.id desc), '[]'::jsonb) into v_quotes from (
    select gq.id, gq.body, m.uid, m.name
      from public.gang_quotes gq
      join lateral (select min(gm.user_id::text)::uuid as uid, min(gm.display_name) as name, count(*) as n
                      from public.group_members gm where gm.group_id = r.group_id and lower(btrim(gm.display_name)) = lower(btrim(gq.who))) m on m.n = 1
     where gq.group_id = r.group_id and not gq.hidden and gq.reveal_at <= now() and m.uid = any (v_ids)
       and not exists (select 1 from unnest(v_pl) u(x) where public.olnu_ub_hidden(u.x, gq.user_id))
     order by gq.id desc limit 80) z;
  select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'q', w.q, 'o', w.o, 'mine', w.user_id = v_uid) order by w.id desc), '[]'::jsonb) into v_own from (
    select qo.* from public.quiz_own qo
     where qo.group_id = r.group_id and qo.status = 'ok' and qo.user_id = any (v_ids) order by qo.id desc limit 80) w;
  select count(*)::int into v_mine from public.quiz_own qo where qo.group_id = r.group_id and qo.user_id = v_uid and qo.status = 'ok';
  return jsonb_build_object('v', 1, 'asked', v_asked, 'quotes', v_quotes, 'own', v_own, 'mine_n', v_mine, 'max', 20);
end $$;

-- ---------- the questions of the game that starts now ----------
create or replace function public.quiz_asked_add(p_room uuid, p_keys text[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.olnu_uid(); r public.spel_rooms; v_n int;
begin
  if not public.olnu_party_lim(v_uid, 'quiz_asked', 20, interval '1 minute') then raise exception 'slow_down'; end if;
  r := public.olnu_quiz_room(p_room, v_uid);
  if coalesce(cardinality(p_keys), 0) not between 1 and 30 then raise exception 'invalid_content'; end if;
  if exists (select 1 from unnest(p_keys) k where k is null or k !~ '^[a-z0-9:_-]{1,40}$') then raise exception 'invalid_content'; end if;
  insert into public.quiz_asked as qa (group_id, qk, at)
    select r.group_id, k, clock_timestamp() from (select distinct k from unnest(p_keys) k) x
    on conflict (group_id, qk) do update set at = excluded.at;
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'n', v_n);
end $$;

-- ---------- a question that the group writes ----------
create or replace function public.quiz_own_add(p_room uuid, p_q text, p_o jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.olnu_uid(); r public.spel_rooms; v_q text; v_o jsonb; v_bad text; v_id bigint;
begin
  if not public.olnu_party_lim(v_uid, 'quiz_own', 20, interval '1 minute') then raise exception 'slow_down'; end if;
  r := public.olnu_quiz_room(p_room, v_uid);
  v_q := btrim(regexp_replace(regexp_replace(coalesce(p_q, ''), '[\u0001-\u001f<>]', ' ', 'g'), '\s+', ' ', 'g'));
  if jsonb_typeof(p_o) is distinct from 'array' then raise exception 'bad_text:answers'; end if;
  select jsonb_agg(btrim(regexp_replace(regexp_replace(coalesce(x, ''), '[\u0001-\u001f<>]', ' ', 'g'), '\s+', ' ', 'g')) order by n)
    into v_o from jsonb_array_elements_text(p_o) with ordinality e(x, n);
  v_bad := public.olnu_quiz_own_bad(v_q, v_o);
  if v_bad is not null then raise exception 'bad_text:%', v_bad; end if;
  if (select count(*) from public.quiz_own qo where qo.group_id = r.group_id and qo.user_id = v_uid and qo.status = 'ok') >= 20 then raise exception 'too_many'; end if;
  if exists (select 1 from public.quiz_own qo where qo.group_id = r.group_id and qo.status = 'ok' and lower(qo.q) = lower(v_q)) then raise exception 'same_card'; end if;
  insert into public.quiz_own (group_id, user_id, q, o) values (r.group_id, v_uid, v_q, v_o) returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.quiz_own_gone(p_room uuid, p_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := public.olnu_uid(); r public.spel_rooms;
begin
  if not public.olnu_party_lim(v_uid, 'quiz_own', 20, interval '1 minute') then raise exception 'slow_down'; end if;
  r := public.olnu_quiz_room(p_room, v_uid);
  update public.quiz_own qo set status = 'gone', gone_by = v_uid, gone_at = now()
   where qo.id = p_id and qo.group_id = r.group_id and qo.status = 'ok';
  return jsonb_build_object('ok', found);
end $$;

-- ---------- grants ----------
revoke all on function public.olnu_quiz_own_bad(text, jsonb) from public, anon, authenticated;
revoke all on function public.olnu_quiz_room(uuid, uuid) from public, anon, authenticated;
revoke all on function public.quiz_pool(uuid) from public, anon;
revoke all on function public.quiz_asked_add(uuid, text[]) from public, anon;
revoke all on function public.quiz_own_add(uuid, text, jsonb) from public, anon;
revoke all on function public.quiz_own_gone(uuid, bigint) from public, anon;
grant execute on function public.quiz_pool(uuid) to authenticated;
grant execute on function public.quiz_asked_add(uuid, text[]) to authenticated;
grant execute on function public.quiz_own_add(uuid, text, jsonb) to authenticated;
grant execute on function public.quiz_own_gone(uuid, bigint) to authenticated;

select public.olnu_strip_cr();
