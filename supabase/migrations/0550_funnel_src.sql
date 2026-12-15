-- 0550 · Where the opens come from: ?src=<tag> counts (lane growth1, 15 Dec 2026; QR poster for bars + one-tap group invite).
-- COORDINATOR-RUN, staging first. Additive and idempotent: 1 new function (create or replace). No table, no trigger, no
--   change to an existing function. It writes into pn_funnel_daily (0540) through olnu_funnel_bump (0540).
-- Why: very few new people (owner, Dec 2026). The QR poster (?src=qr-a5) and the shared group link (?src=invite) must show
--   if they bring people. The app (js/srcount.js) calls funnel_src once per tag per phone per day, also BEFORE an account
--   exists (the first open of a QR scan has no account: lazy start, app-poll.js). So anon may call it (public on purpose).
-- What it counts (pn_funnel_daily, day = pnlog_day(now()), the same day as 0540):
--   step 'src'          every accepted call (all tags together)
--   step 's_<tag>'      one per tag: '-' becomes '_', the tag is cut to 14 characters (the step check of 0540 is
--                       ^[a-z0-9_]{1,16}$). Example: qr-a5 -> s_qr_a5, invite -> s_invite.
--   step 's_other'      when 30 different s_ steps exist for that day already (random tags cannot fill the table).
-- Privacy: day + step + count only. No user id, no group id, no position, no text. The rate limit uses the same short
--   counter rows as link_preview / join_group (gw_link_hits, key = md5 of the IP, 10-minute slots; 0311 / 0510 / 0520).
-- Rate limit (a bad caller can only make the numbers a little wrong, never block the app):
--   per IP key: 60 calls per hour (a bar Wi-Fi or a mobile NAT has many phones on one IP: not lower).
--   all callers: 5000 calls per 24 hours. Over a limit: the call returns false and counts nothing.
-- Security: SECURITY DEFINER (pn_funnel_daily, gw_link_hits and olnu_funnel_bump are closed to anon and authenticated),
--   fixed search_path, input checked with a regex before any write. No auth.uid() check on purpose: a first open has no
--   account. Execute: anon + authenticated only (revoked from public).
-- Needs: 0540 (pn_funnel_daily, olnu_funnel_bump), 0311 (gw_link_hits, olnu_gw_client_key), pnlog_day (0330), olnu_strip_cr (0436).
-- Old client / new client: an old client never calls it. A new client on an old server gets PGRST202 and stops (srcount.js).
-- Check after the run (expect t, t, t, t, t):
--   select has_function_privilege('anon', 'public.funnel_src(text)', 'execute'),
--     not has_function_privilege('public', 'public.funnel_src(text)', 'execute'),
--     public.funnel_src('BAD tag!') = false,
--     public.funnel_src('qr-a5') = true,
--     (select p.prosecdef and p.proconfig::text like '%search_path=public%' from pg_proc p where p.oid = 'public.funnel_src(text)'::regprocedure);
-- Then (a new statement: the row above is not visible inside the same select): expect t
--   select n > 0 from public.pn_funnel_daily where day = public.pnlog_day(now()) and step = 's_qr_a5';
-- Read: select day, step, n from public.pn_funnel_daily where step = 'src' or step like 's\_%' order by day desc, step;
--   (owner_funnel(key, days) shows the same steps: it returns every step of a day.)

create or replace function public.funnel_src(p_src text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_k    text;
  v_slot bigint := floor(extract(epoch from now()) / 600)::bigint;
  v_day  date := public.pnlog_day(now());
  v_ip   bigint := 0;
  v_all  bigint := 0;
  v_tags int := 0;
  v_step text;
begin
  if p_src is null or p_src !~ '^[a-z0-9-]{1,24}$' then return false; end if;
  -- rate limit: all callers, 24 hours (144 slots)
  select coalesce(sum(h.n), 0) into v_all from public.gw_link_hits h where h.k = 's550:all' and h.slot > v_slot - 144;
  if v_all >= 5000 then return false; end if;
  -- rate limit: one IP key, 1 hour (6 slots)
  v_k := public.olnu_gw_client_key();
  if v_k is not null and v_k <> 'none' then
    select coalesce(sum(h.n), 0) into v_ip from public.gw_link_hits h where h.k = 's550:' || v_k and h.slot > v_slot - 6;
    if v_ip >= 60 then return false; end if;
    insert into public.gw_link_hits as h (k, slot, n, bad) values ('s550:' || v_k, v_slot, 1, 0)
    on conflict (k, slot) do update set n = h.n + 1;
  end if;
  insert into public.gw_link_hits as h (k, slot, n, bad) values ('s550:all', v_slot, 1, 0)
  on conflict (k, slot) do update set n = h.n + 1;
  -- the step of this tag; a new step only while the day has fewer than 30 s_ steps
  v_step := 's_' || left(replace(p_src, '-', '_'), 14);
  if not exists (select 1 from public.pn_funnel_daily f where f.day = v_day and f.step = v_step) then
    select count(*) into v_tags from public.pn_funnel_daily f where f.day = v_day and f.step like 's\_%';
    if v_tags >= 30 then v_step := 's_other'; end if;
  end if;
  perform public.olnu_funnel_bump('src');
  perform public.olnu_funnel_bump(v_step);
  return true;
exception when others then
  return false;   -- a counter never breaks the app
end $$;

revoke all on function public.funnel_src(text) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'grant execute on function public.funnel_src(text) to anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'grant execute on function public.funnel_src(text) to authenticated'; end if;
end $$;

select public.olnu_strip_cr();
