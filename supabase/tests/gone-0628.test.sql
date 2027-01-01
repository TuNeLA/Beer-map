\pset format unaligned
\pset tuples_only on
-- 0628 (r-clean, I-167 R-74): the switches of the 4 removed features are off after the file, also when somebody had turned them on;
-- the other switches stay as they were; the functions are still there and do nothing.
-- psql -v ON_ERROR_STOP=1 -v mig=supabase/migrations/0628_features_gone_off.sql -f supabase/tests/gone-0628.test.sql   (local copy only; rolls back)
-- Prints "name|ok|"; any "|f|" = fail. Last line: "gone-0628 done|t|" (tests.yml looks for exactly these; the normal table print hid a fail).
\pset format unaligned
\pset tuples_only on
begin;
update public.bold_flags set on_ = true where key in ('pn_bump', 'pn_bump_test', 'bold_bump');
update public.after_flags set on_ = true where key in ('game_push', 'moments');
update public.push_v2_flags set on_ = true where key in ('gang_streak', 'send_time', 'winback');
\i :mig
select 'bump off' as t, not exists (select 1 from public.bold_flags where key in ('pn_bump', 'pn_bump_test') and on_), '';
select 'SKAL! (bold_bump) not touched' as t, public.olnu_bold_on('bold_bump'), '';
select 'game_push off, moments not touched' as t, not public.olnu_after_on('game_push') and public.olnu_after_on('moments'), '';
select 'streak + send time off, winback not touched' as t, not public.push_v2_on('gang_streak') and not public.push_v2_on('send_time') and public.push_v2_on('winback'), '';
select 'gang_streak_claim still there, gives nobody' as t, (select count(*) = 0 from public.gang_streak_claim(200, true)), '';
select 'gone-0628 done' as t, true, '';
rollback;
