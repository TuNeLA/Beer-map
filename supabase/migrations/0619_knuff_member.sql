-- 0619 (lane r-group, I-167 R-27): "Vinka" on Ute nu in a group: a knuff to a group-mate who is NOT on the map tonight.
-- knuff_send (0312) needs a live pin (p_beer_id). This one needs only the shared group and the member key that the member list gives.
--   knuff_member(p_group_id, p_k) -> {ok, id} | {ok:false, why:'slow_down', wait_s} (authenticated)
--                                    errors: not_authenticated, invalid_target (not my group, not a member, me), blocked
-- Same table, same limits and the same push as 0312: 1 per pair per 30 min, 20 per hour in total, never when one of the two blocked
-- the other. It tells nobody where a person is. Additive only, safe to run again.

create or replace function public.knuff_member(p_group_id uuid, p_k text)
returns jsonb language plpgsql volatile security definer set search_path to 'public' as $$
declare
  v_uid uuid := public.olnu_uid(); v_to uuid; v_last timestamptz; v_id bigint;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  -- olnu_find_resolve (0047) checks that I am a member of the group and that the key is another member of it
  select t.uid into v_to from public.olnu_find_resolve('g' || p_group_id::text || ':' || coalesce(p_k, ''), v_uid) t;
  if v_to is null or v_to = v_uid then raise exception 'invalid_target'; end if;
  if public.olnu_dm_blocked(v_uid, v_to) then raise exception 'blocked'; end if;
  perform pg_advisory_xact_lock(hashtextextended('olnu-knuff:' || v_uid::text, 0));
  select max(k.created_at) into v_last from public.gw_knuffs k
   where k.from_uid = v_uid and k.to_uid = v_to and k.created_at > now() - interval '30 minutes';
  if v_last is not null then
    return jsonb_build_object('ok', false, 'why', 'slow_down',
      'wait_s', greatest(1, ceil(extract(epoch from (v_last + interval '30 minutes' - now()))))::int);
  end if;
  if (select count(*) from public.gw_knuffs k where k.from_uid = v_uid and k.created_at > now() - interval '1 hour') >= 20 then
    return jsonb_build_object('ok', false, 'why', 'slow_down', 'wait_s', 600);
  end if;
  insert into public.gw_knuffs (from_uid, to_uid, beer_id) values (v_uid, v_to, null) returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

revoke all on function public.knuff_member(uuid, text) from public, anon;
grant execute on function public.knuff_member(uuid, text) to authenticated;

select public.olnu_strip_cr();
