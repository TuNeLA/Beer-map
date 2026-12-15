-- 0549 (lane sweepH, PLAN G20): ONE "out" rule for a person. NEEDS THE COORDINATOR'S OK: it changes an old function (not SMALL, C28).
-- COORDINATOR-RUN, not run by the lane. Client: none (social.js, gpage.js, profilecard.js, avatar.js read `live` as before).
-- The bug: the same person showed "Int' ute" in Vänner and as out ("live", green dot) in Grupper. Two server rules:
--   Vänner  = my_friends.out = olnu_friend_out(uid): a check-in (3 h) OR a beer pin that is not expired, not stopped, NOT ghost and
--             has 1+ drinks; and NOT after "Hemma" (after_nights.home_at) or "Hej då" (crew_byes) tonight.
--   Grupper = group_status_v2.live: a beer pin that is not expired and not stopped. A ghost pin counted ("Spöke: ingen ser dig"
--             was not true in the group), a check-in only did not count, Hemma / Hej då did not count.
-- The fix: group_status_v2.live = olnu_friend_out(member).is_out. group_status_v3 reads v2, so both lists follow. The beer counts
-- (beers, others) do not change ("Ölen räknas ändå" in ghost). Same signature, same return type, same grants (re-stated below).
-- Cost: olnu_friend_out per member = 4 small index reads + olnu_town_of (one small table). Groups are small.
-- Additive and idempotent (create or replace). Safe to run two times. Undo = run the old text from supabase/schema/functions/group_status_v2(uuid).sql.
-- Post-check (expect t):
--   select position('olnu_ub_hidden' in pg_get_functiondef('public.group_status_v2(uuid)'::regprocedure)) > 0;
--   select position('olnu_friend_out' in pg_get_functiondef('public.group_status_v2(uuid)'::regprocedure)) > 0;
create or replace function public.group_status_v2(p_group_id uuid)
 RETURNS TABLE(name text, beers integer, others integer, other_kind text, live boolean, total integer, is_me boolean, k text, is_owner boolean, is_chief boolean, is_vice boolean, is_acting boolean, home_town text, can_remove boolean, joined_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid   uuid := public.olnu_uid();
  v_chief uuid;
  v_owner uuid;
  v_act   uuid;
begin
  if not exists (select 1 from public.group_members m where m.group_id = p_group_id and m.user_id = v_uid) then
    raise exception 'not_member';
  end if;
  v_chief := public.olnu_chief_of(p_group_id);
  v_owner := public.olnu_owner_of(p_group_id);
  v_act := public.olnu_acting_vice(p_group_id);
  return query
  select gm.display_name,
         coalesce(case when b.expires_at > now() then b.beer_count end, 0)::int,
         coalesce(case when b.expires_at > now() then b.other_count end, 0)::int,
         case when b.expires_at > now() then b.other_kind end,
         coalesce((select po.is_out from public.olnu_friend_out(gm.user_id) po limit 1), false),   -- 0549: ONE "out" rule (= Vänner)
         public.olnu_lifetime(gm.user_id),
         (gm.user_id = v_uid),
         public.olnu_chief_k(p_group_id, gm.user_id),
         coalesce(gm.user_id = v_owner, false),
         coalesce(gm.user_id = v_chief, false),
         public.olnu_is_vice(p_group_id, gm.user_id),
         coalesce(gm.user_id = v_act, false),
         public.olnu_home_town(gm.user_id),
         public.olnu_remove_block(p_group_id, v_uid, gm.user_id) is null,
         gm.joined_at
    from public.group_members gm
    left join public.beers b on b.user_id = gm.user_id
   where gm.group_id = p_group_id and not public.olnu_ub_hidden(v_uid, gm.user_id)   -- keep 0403 block filter (live has it; the schema copy was stale)
   order by 2 desc, 3 desc, 1;
end; $function$;

revoke all on function public.group_status_v2(uuid) from public, anon;
grant execute on function public.group_status_v2(uuid) to authenticated;
grant execute on function public.group_status_v2(uuid) to service_role;

select public.olnu_strip_cr();
