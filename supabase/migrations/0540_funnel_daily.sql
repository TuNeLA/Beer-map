-- 0540 · Server funnel counters (lane telem3, 13 Dec 2026; audit/logs2.md item 2 and section 7.1).
-- COORDINATOR-RUN, staging first. Additive and idempotent: 1 table, 3 functions (create or replace), 11 triggers (create or replace).
-- Why: the live (stable) app is almost blind in the logs. 5 of 6 stable users never said "Ja" to diagnostics, so the
--   onboarding steps (ob.*) and the anonymous pings never arrive. The SERVER already sees each step in the normal app calls.
--   It now counts them: day + step + count. No user id, no group id, no position, no text, no IP. Nothing is read from the
--   phone (ePrivacy 5(3) / LEK 9 kap. 28 § do not apply: the app sends these calls anyway, to work).
-- Steps (pn_funnel_daily.step), each counted when the row that proves it is written:
--   acct        a new account (auth.users insert; anonymous or e-mail)
--   seen        the server saw the account for the first time (user_seen insert; the app is open and signed in)
--   age         the age gate said yes (user_safety.age_ok becomes true)
--   name        the first name (user_names.name becomes not null)
--   night1      the first drink_log row of the account (ÖL!, another drink or a check-in = the 1st night out)
--   beer1       the first drink_log row that is not a check-in (the 1st ÖL! or other drink)
--   night2      a drink_log row that makes the account's 2nd night (night = drink_log.night)
--   group1      a group join when the account is in no other group
--   invite1     the account's first share card (an invite link made: share_cards insert)
--   invite_open an invite link was opened (share_cards.hits grows; one per open)
--   push1       the account's first push subscription
-- Read: owner_funnel(p_key, p_days) (owner key, same check as owner_pnlog_x), or SQL:
--   select day, step, n from public.pn_funnel_daily order by day desc, step;
-- Day = public.pnlog_day(now()) (Stockholm time - 5 h, the same day as pn_events).
-- Safety: an app write never fails because of a counter (every trigger body catches every error).
-- Security: olnu_funnel_bump and olnu_funnel_trg are not callable as RPCs: execute revoked from public, anon, authenticated
--   (the trigger function returns trigger: it cannot be called at all, only fired). SECURITY DEFINER because auth.users rows
--   are written by the auth role, which has no right on public tables. No auth.uid() check: no caller, no input from a user.
--   owner_funnel is public on purpose like the other owner_* functions: its body checks the owner key (olnu_wd_owner_ok).
-- Needs: pnlog_day (0330), olnu_wd_owner_ok (0031), olnu_strip_cr (0436); tables user_seen, user_safety, user_names, drink_log,
--   group_members, share_cards, push_subscriptions.
-- Old client / new client: no client change is needed. The client lane telem3 only holds the ob.* events until "Ja".
-- Post-checks (staging, then live; expect t, t, t, t, 11, t):
--   select to_regclass('public.pn_funnel_daily') is not null,
--     not has_function_privilege('authenticated', 'public.olnu_funnel_bump(text)', 'execute'),
--     not has_function_privilege('anon', 'public.olnu_funnel_bump(text)', 'execute'),
--     has_function_privilege('anon', 'public.owner_funnel(text, integer)', 'execute'),
--     (select count(*) from pg_trigger where tgname like 'olnu_funnel_%' and not tgisinternal),
--     (select public.owner_funnel('wrong-key', 7)->>'message') = 'forbidden';
--   Then on /test/ (staging): a new anonymous sign-in, the age gate, a name, one ÖL! → today: acct, seen, age, name, night1, beer1 = 1.

create table if not exists public.pn_funnel_daily (
  day  date not null,
  step text not null check (step ~ '^[a-z0-9_]{1,16}$'),
  n    bigint not null default 0,
  primary key (day, step)
);
alter table public.pn_funnel_daily enable row level security;
revoke all on public.pn_funnel_daily from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on public.pn_funnel_daily from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke all on public.pn_funnel_daily from authenticated'; end if;
end $$;

-- +1 for (today, step). Never raises.
create or replace function public.olnu_funnel_bump(p_step text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_step is null or p_step !~ '^[a-z0-9_]{1,16}$' then return; end if;
  insert into public.pn_funnel_daily (day, step, n) values (public.pnlog_day(now()), p_step, 1)
  on conflict (day, step) do update set n = public.pn_funnel_daily.n + 1;
exception when others then
  null;   -- a counter never blocks the app
end $$;

-- one trigger function for every table (TG_TABLE_NAME + TG_OP). Reads only the new row and the account's own older rows.
create or replace function public.olnu_funnel_trg()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_other int;
begin
  begin
    if tg_table_schema = 'auth' and tg_table_name = 'users' then
      perform public.olnu_funnel_bump('acct');
    elsif tg_table_name = 'user_seen' then
      perform public.olnu_funnel_bump('seen');
    elsif tg_table_name = 'user_safety' then
      perform public.olnu_funnel_bump('age');
    elsif tg_table_name = 'user_names' then
      perform public.olnu_funnel_bump('name');
    elsif tg_table_name = 'drink_log' then
      if not exists (select 1 from public.drink_log d where d.user_id = new.user_id and d.id <> new.id) then
        perform public.olnu_funnel_bump('night1');
      end if;
      if new.kind <> 'checkin' and not exists (select 1 from public.drink_log d where d.user_id = new.user_id and d.id <> new.id and d.kind <> 'checkin') then
        perform public.olnu_funnel_bump('beer1');
      end if;
      if not exists (select 1 from public.drink_log d where d.user_id = new.user_id and d.id <> new.id and d.night = new.night) then
        select count(*) into v_other from (select distinct d.night from public.drink_log d
                                            where d.user_id = new.user_id and d.night <> new.night limit 2) x;
        if v_other = 1 then perform public.olnu_funnel_bump('night2'); end if;
      end if;
    elsif tg_table_name = 'group_members' then
      if not exists (select 1 from public.group_members m where m.user_id = new.user_id and m.group_id <> new.group_id) then
        perform public.olnu_funnel_bump('group1');
      end if;
    elsif tg_table_name = 'share_cards' then
      if tg_op = 'INSERT' then
        if not exists (select 1 from public.share_cards c where c.user_id = new.user_id and c.token <> new.token) then
          perform public.olnu_funnel_bump('invite1');
        end if;
      else
        perform public.olnu_funnel_bump('invite_open');
      end if;
    elsif tg_table_name = 'push_subscriptions' then
      if not exists (select 1 from public.push_subscriptions p where p.user_id = new.user_id and p.id <> new.id) then
        perform public.olnu_funnel_bump('push1');
      end if;
    end if;
  exception when others then
    null;   -- never block a sign-up, a beer, a join or a push subscription
  end;
  return new;
end $$;

do $$
declare f text;
begin
  foreach f in array array['public.olnu_funnel_bump(text)', 'public.olnu_funnel_trg()'] loop
    execute 'revoke all on function ' || f || ' from public';
    if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on function ' || f || ' from anon'; end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke all on function ' || f || ' from authenticated'; end if;
  end loop;
end $$;

create or replace trigger olnu_funnel_acct after insert on auth.users
  for each row execute function public.olnu_funnel_trg();
create or replace trigger olnu_funnel_seen after insert on public.user_seen
  for each row execute function public.olnu_funnel_trg();
create or replace trigger olnu_funnel_age_i after insert on public.user_safety
  for each row when (new.age_ok is true) execute function public.olnu_funnel_trg();
create or replace trigger olnu_funnel_age_u after update of age_ok on public.user_safety
  for each row when (new.age_ok is true and old.age_ok is distinct from true) execute function public.olnu_funnel_trg();
create or replace trigger olnu_funnel_name_i after insert on public.user_names
  for each row when (new.name is not null) execute function public.olnu_funnel_trg();
create or replace trigger olnu_funnel_name_u after update of name on public.user_names
  for each row when (new.name is not null and old.name is null) execute function public.olnu_funnel_trg();
create or replace trigger olnu_funnel_drink after insert on public.drink_log
  for each row execute function public.olnu_funnel_trg();
create or replace trigger olnu_funnel_group after insert on public.group_members
  for each row execute function public.olnu_funnel_trg();
create or replace trigger olnu_funnel_card_i after insert on public.share_cards
  for each row execute function public.olnu_funnel_trg();
create or replace trigger olnu_funnel_card_u after update of hits on public.share_cards
  for each row when (new.hits > old.hits) execute function public.olnu_funnel_trg();
create or replace trigger olnu_funnel_push after insert on public.push_subscriptions
  for each row execute function public.olnu_funnel_trg();

-- owner panel / coordinator: the last p_days days (1..90), one row per day: { day, acct, seen, age, ... }
create or replace function public.owner_funnel(p_key text, p_days int default 14)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare d int := least(greatest(coalesce(p_days, 14), 1), 90);
begin
  if not public.olnu_wd_owner_ok(p_key) then
    return jsonb_build_object('code', 'PT403', 'message', 'forbidden', 'details', null, 'hint', null);
  end if;
  return jsonb_build_object('v', 1, 'days', coalesce((
    select jsonb_agg(x.o order by x.day desc) from (
      select f.day, jsonb_build_object('day', f.day) || jsonb_object_agg(f.step, f.n) o
        from public.pn_funnel_daily f
       where f.day > public.pnlog_day(now()) - d
       group by f.day) x), '[]'::jsonb));
end $$;
revoke all on function public.owner_funnel(text, int) from public;
grant execute on function public.owner_funnel(text, int) to anon, authenticated;

select public.olnu_strip_cr();
