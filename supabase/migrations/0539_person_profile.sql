-- 0539 · ONE person profile (lane profile, owner 13 Dec 2026: "When I click on someone, I want to see their profile").
-- COORDINATOR-RUN, staging first. Client: docs/js/profilecard.js (PROFCARD.open from every place a person shows).
-- What it adds:
--   person_profile(p_key text, p_group_id uuid, p_k text, p_pin text, p_fid bigint) -> jsonb   NEW, read only.
--     The caller names the person in ONE of four ways (the same forms the app already has on screen):
--       p_key            friend_list / avatars_for(null) key (olnu_inv_key): a friend or a group mate
--       p_group_id + p_k the member key of a chat the caller may read (olnu_chat_can): group, event / temp chat, DM
--       p_pin            a map pin id (olnu_resolve_pin): only a pin of a friend or a group mate (never a stranger's pin)
--       p_fid            a friendships row id of the caller (accepted or pending; the Vänner list and the Inkorg)
--     Answer (privacy by level, the caller never gets more than the app already shows elsewhere):
--       me        {v, me:true, name, seed, a, r, md}
--       blocked   {v, blocked:true, bid, name}          the caller blocked this person (bid = my_blocks id for unblock_user)
--       known     {v, known:true, name, key, fr, fid, add, groups, dm, find_key, seed, a, r, md}
--                 known = an accepted friend or a shared group (the olnu_inv_cands rule).
--                 fr = 'friend' | 'out' (I asked) | 'in' (they asked) | 'none'; fid = that friendships id (friend_remove /
--                 friend_answer); add = {g, k} for friend_request when not friends.
--       stranger  {v, known:false, name, seed, a, r, dm}  (a person in an event / temp chat or a DM only). No key, no groups,
--                 no medals, no town, no counts.
--     Never: a position, a home, a town, a drink count. Across a block from THEIR side: 'invalid_target' (the same answer
--     as a person that does not exist, so a block is not shown to the blocked person).
--   Errors: not_authenticated, not_member (p_group_id the caller may not read), invalid_target.
-- Grants: execute for authenticated only (revoked from public and anon). SECURITY DEFINER, fixed search_path, the caller
-- from public.olnu_uid() (raises not_authenticated) in the body.
-- Old client: never calls it. New client + server without 0539: PGRST202 = the profile page builds from the old reads
-- (avatars_for, group_friend_states, beerlib_favs_for) as the old card did.
-- Additive. Safe to run twice. CR LF safe. Needs: olnu_uid, olnu_inv_key, olnu_inv_cands, olnu_chief_k, olnu_chat_can,
--   olnu_is_temp_group, olnu_friend_name, olnu_resolve_pin, olnu_dm_friends, olnu_avatar_pub, olnu_strip_cr (0436).
-- Check after the run (expect t, t, t, t):
--   select to_regprocedure('public.person_profile(text,uuid,text,text,bigint)') is not null,
--     not has_function_privilege('anon', 'public.person_profile(text,uuid,text,text,bigint)', 'execute'),
--     has_function_privilege('authenticated', 'public.person_profile(text,uuid,text,text,bigint)', 'execute'),
--     (select prosecdef from pg_proc where oid = 'public.person_profile(text,uuid,text,text,bigint)'::regprocedure);

create or replace function public.person_profile(p_key text default null, p_group_id uuid default null, p_k text default null,
                                                 p_pin text default null, p_fid bigint default null)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare
  v_uid uuid := public.olnu_uid();
  v_o uuid;
  v_nm text;
  v_beer bigint;
  v_f public.friendships;
  v_blk public.user_blocks;
  v_known boolean;
  v_g1 uuid;
  v_groups jsonb;
  v_pub jsonb;
  v_fr text;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  -- 1. Who: one of the four forms. Each form finds only a person the caller can already see.
  if nullif(btrim(coalesce(p_key, '')), '') is not null then
    select c.uid into v_o from public.olnu_inv_cands(v_uid) c where c.k = btrim(p_key) limit 1;
  elsif p_group_id is not null and nullif(btrim(coalesce(p_k, '')), '') is not null then
    if not public.olnu_chat_can(p_group_id, v_uid, false) then raise exception 'not_member'; end if;
    select u.uid into v_o from (
      select m.user_id as uid from public.group_members m where m.group_id = p_group_id
      union select t.a from public.dm_threads t where t.group_id = p_group_id
      union select t.b from public.dm_threads t where t.group_id = p_group_id
      union select gm.user_id from public.group_msgs gm where gm.group_id = p_group_id and gm.expires_at > now()
      union select v_uid
    ) u where u.uid is not null and public.olnu_chief_k(p_group_id, u.uid) = btrim(p_k) limit 1;
    select mm.display_name into v_nm from public.group_members mm where mm.group_id = p_group_id and mm.user_id = v_o;
  elsif nullif(btrim(coalesce(p_pin, '')), '') is not null then
    v_beer := public.olnu_resolve_pin(v_uid, p_pin);
    if v_beer is not null then select b.user_id into v_o from public.beers b where b.id = v_beer; end if;
    -- a stranger's pin never opens a profile (the map shows strangers without a name)
    if v_o is not null and v_o <> v_uid and not exists (select 1 from public.olnu_inv_cands(v_uid) c where c.uid = v_o) then
      v_o := null;
    end if;
  elsif p_fid is not null then
    select * into v_f from public.friendships x
     where x.id = p_fid and (x.a = v_uid or x.b = v_uid) and x.status in ('accepted', 'pending');
    if v_f.id is not null then v_o := case when v_f.a = v_uid then v_f.b else v_f.a end; end if;
  end if;
  if v_o is null then raise exception 'invalid_target'; end if;
  v_nm := coalesce(v_nm, public.olnu_friend_name(v_o), '?');

  -- 2. Me: the same page, my own data.
  if v_o = v_uid then
    return jsonb_build_object('v', 1, 'me', true, 'name', v_nm) || public.olnu_avatar_pub(v_uid);
  end if;

  -- 3. Blocks. Mine: a small page with "Häv blockering". Theirs: the same answer as "nobody".
  select * into v_blk from public.user_blocks k where k.blocker = v_uid and k.blocked = v_o and k.active limit 1;
  if v_blk.blocker is not null then
    return jsonb_build_object('v', 1, 'blocked', true, 'name', coalesce(v_blk.name, v_nm),
      'bid', substr(md5(v_blk.blocker::text || ':' || v_blk.blocked::text || ':olnu-ub'), 1, 16));
  end if;
  if exists (select 1 from public.user_blocks k where k.blocker = v_o and k.blocked = v_uid and k.active) then
    raise exception 'invalid_target';
  end if;

  -- 4. Friendship state and shared groups (temp groups and DMs are never group_members rows).
  select * into v_f from public.friendships x
   where least(x.a, x.b) = least(v_uid, v_o) and greatest(x.a, x.b) = greatest(v_uid, v_o);
  v_fr := case when v_f.status = 'accepted' then 'friend'
               when v_f.status = 'pending' and v_f.requester = v_uid then 'out'
               when v_f.status = 'pending' then 'in'
               else 'none' end;
  select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'name', z.name) order by z.name, z.id), '[]'::jsonb) into v_groups
    from (select g.id, g.name from public.group_members a
            join public.group_members b on b.group_id = a.group_id and b.user_id = v_o
            join public.groups g on g.id = a.group_id
           where a.user_id = v_uid order by g.name, g.id limit 20) z;
  v_g1 := case when p_group_id is not null and exists (select 1 from jsonb_array_elements(v_groups) e where e->>'id' = p_group_id::text)
               then p_group_id else (v_groups->0->>'id')::uuid end;
  v_known := v_fr = 'friend' or v_g1 is not null;
  v_pub := public.olnu_avatar_pub(v_o);

  if not v_known then
    return jsonb_build_object('v', 1, 'known', false, 'name', v_nm,
      'dm', exists (select 1 from public.dm_threads t where t.a = least(v_uid, v_o) and t.b = greatest(v_uid, v_o)))
      || (v_pub - 'md');
  end if;
  return jsonb_build_object('v', 1, 'known', true, 'name', v_nm,
      'key', public.olnu_inv_key(v_uid, v_o),
      'fr', v_fr, 'fid', case when v_fr <> 'none' then v_f.id end,
      'add', case when v_fr <> 'friend' and v_g1 is not null then jsonb_build_object('g', v_g1, 'k', public.olnu_chief_k(v_g1, v_o)) end,
      'groups', v_groups,
      'dm', exists (select 1 from public.dm_threads t where t.a = least(v_uid, v_o) and t.b = greatest(v_uid, v_o))
            or public.olnu_dm_friends(v_uid, v_o),
      'find_key', case when v_fr = 'friend' then 'f' || v_f.id
                       when v_g1 is not null then 'g' || v_g1 || ':' || public.olnu_chief_k(v_g1, v_o) end)
    || v_pub;
end; $function$;

revoke all on function public.person_profile(text, uuid, text, text, bigint) from public;
revoke all on function public.person_profile(text, uuid, text, text, bigint) from anon;
grant execute on function public.person_profile(text, uuid, text, text, bigint) to authenticated;

select public.olnu_strip_cr();
