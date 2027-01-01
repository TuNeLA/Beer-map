-- 0628 r-clean (I-167 R-74): four features are gone from the app; their server switches are set to OFF for good.
--   pn_bump, pn_bump_test   a phone shake that logs a beer (0509)
--   game_push               the old game start push (0452; the invite push of 0556 replaced it)
--   gang_streak             the Sunday push that praised weekends in a row (0390)
--   send_time               the guess of the best hour for a push (0390)
-- The SQL functions stay (nothing is removed); each one asks its switch first and does nothing while it is off.
-- bold_bump (SKAL! when two friends press at the same time) is ANOTHER feature: not touched here.
-- Additive + idempotent. Rollback: none needed (all four were off).
-- Check (all t):
--   select not exists (select 1 from public.bold_flags where key in ('pn_bump', 'pn_bump_test') and on_);
--   select not exists (select 1 from public.after_flags where key = 'game_push' and on_);
--   select not exists (select 1 from public.push_v2_flags where key in ('gang_streak', 'send_time') and on_);
update public.bold_flags    set on_ = false, updated_at = now() where key in ('pn_bump', 'pn_bump_test') and on_;
update public.after_flags   set on_ = false, updated_at = now() where key = 'game_push' and on_;
update public.push_v2_flags set on_ = false, updated_at = now() where key in ('gang_streak', 'send_time') and on_;
select public.olnu_strip_cr();
