-- 0546 · Group merit list with the member key (lane sweepE, review13 T-37, 14 Dec 2026).
-- COORDINATOR-RUN, staging first. Client: docs/js/meriter.js (Profil › Meriter, scope "Gruppen").
-- Why: the profile lane left "a name on the top list cannot open a profile (the list sends no key)". The GROUP list shows
--   only members of a group the caller is in; the person page (0539 person_profile) opens a group mate by
--   p_group_id + p_k (the member key, olnu_chief_k). This function = meriter_board for scope 'group' + that key.
--   The TOWN list is not changed: its opt-in is "show my name", not "open my profile for strangers" (owner default).
-- What it adds:
--   meriter_board_k(p_scope, p_group_id, p_lat, p_lng, p_period, p_km)
--     -> table(rank, name, meriter, title, is_me, home_town, k)   NEW, read only, scope 'group' only.
--   Not "stable": olnu_board_rl writes its rate-limit row (as in meriter_board).
--   Same rows, order, rate limit (olnu_board_rl) and errors as meriter_board's group branch (0036); k = olnu_chief_k(group, member).
--   Errors: not_authenticated, invalid_period, invalid_scope (anything but 'group'), not_member.
-- Grants: execute for authenticated only (revoked from public and anon). SECURITY DEFINER, fixed search_path, the caller
-- from public.olnu_uid() (raises not_authenticated) and the membership check in the body.
-- Old client: never calls it. New client + server without 0546: PGRST202 = meriter.js uses meriter_board (names only).
-- Additive. Safe to run twice. CR LF safe. Needs: olnu_uid, olnu_board_rl, olnu_night_of, olnu_week_start, olnu_meriter,
--   meriter_log, olnu_rank_of, olnu_home_town, olnu_chief_k (0030), olnu_strip_cr (0436).
-- Check after the run (expect t, t, t, t):
--   select to_regprocedure('public.meriter_board_k(text,uuid,double precision,double precision,text,double precision)') is not null,
--     not has_function_privilege('anon', 'public.meriter_board_k(text,uuid,double precision,double precision,text,double precision)', 'execute'),
--     has_function_privilege('authenticated', 'public.meriter_board_k(text,uuid,double precision,double precision,text,double precision)', 'execute'),
--     (select prosecdef from pg_proc where oid = 'public.meriter_board_k(text,uuid,double precision,double precision,text,double precision)'::regprocedure);

create or replace function public.meriter_board_k(p_scope text default 'group', p_group_id uuid default null,
                                                  p_lat float8 default null, p_lng float8 default null,
                                                  p_period text default 'week', p_km float8 default 20)
returns table(rank integer, name text, meriter integer, title text, is_me boolean, home_town text, k text)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_uid    uuid := public.olnu_uid();
  v_scope  text := lower(btrim(coalesce(p_scope, 'group')));
  v_period text := lower(btrim(coalesce(p_period, 'week')));
  v_night  timestamptz := public.olnu_night_of(now());
  v_wstart timestamptz := ((public.olnu_week_start(now()) + interval '29 hours') at time zone 'Europe/Stockholm');
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if v_period not in ('tonight', 'week', 'all') then raise exception 'invalid_period'; end if;
  if v_scope <> 'group' then raise exception 'invalid_scope'; end if;
  if p_group_id is null or not exists (select 1 from public.group_members m where m.group_id = p_group_id and m.user_id = v_uid) then
    raise exception 'not_member';
  end if;
  perform public.olnu_board_rl(v_uid);
  return query
  with u as (
    select gm.user_id, gm.display_name as nm from public.group_members gm where gm.group_id = p_group_id
  ), v as (
    select u.user_id, u.nm,
           case when v_period = 'all' then public.olnu_meriter(u.user_id)
                else coalesce((select sum(l.pts) from public.meriter_log l where l.user_id = u.user_id
                                and l.night >= case when v_period = 'tonight' then v_night else v_wstart end), 0)::int end as m
      from u
  ), rk as (
    select v.*, rank() over (order by v.m desc)::int as rn, row_number() over (order by v.m desc, v.nm) as o from v
  )
  select rk.rn, rk.nm, rk.m, (select r.title from public.olnu_rank_of(public.olnu_meriter(rk.user_id)) r),
         rk.user_id = v_uid, public.olnu_home_town(rk.user_id), public.olnu_chief_k(p_group_id, rk.user_id)
    from rk where rk.o <= 20 or rk.user_id = v_uid order by rk.o;
end; $$;

revoke all on function public.meriter_board_k(text, uuid, float8, float8, text, float8) from public;
revoke all on function public.meriter_board_k(text, uuid, float8, float8, text, float8) from anon;
grant execute on function public.meriter_board_k(text, uuid, float8, float8, text, float8) to authenticated;

select public.olnu_strip_cr();
