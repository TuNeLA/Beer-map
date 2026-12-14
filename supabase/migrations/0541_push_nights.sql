-- 0541 nights2 (logs2 item 4, 13 Dec 2026): pushes — fewer, and none lost. ADDITIVE ONLY. Safe to run again.
-- Evidence (logs2): digest 164 sent / 8 opened (5 %), "ute" 247 / 23 (9 %); ntf_feed 117 rows (why = cap), 0 seen.
-- Coordinator default (owner can change): the digest goes out WEEKLY. Max 1 "ute" push per user per night.
--
-- New (service role only, called by notify-group; nothing here sends a push):
--   push_kind_night         user + kind → night + n. One row per user and kind (reset when the night changes).
--   push_kind_take(p_uids, p_kind, p_max)  counts one more push of that kind tonight per user; ok = still <= p_max.
--   push_digest_week        user → last digest time.
--   push_digest_take(p_uids, p_days)       ok = no digest in the last p_days (and the week starts now for that user).
-- Changed (same signature, grants kept): my_ntf_feed() shows the last 7 days (was 48 h), max 20 rows (was 10);
--   ntf_feed_seen() marks the same 7 days. Why: the in-app list (Grupper → Inkorg) now shows what push did not deliver.
-- Old notify-group (before nights2) never calls the new functions: same behaviour as before until notify-group is deployed.
-- New notify-group on a database without 0541: the RPC errors are caught = the old rules (nothing held back, nothing lost).
-- Additive. Safe to run twice. CR LF safe. Needs: olnu_uid, olnu_night_of, ntf_feed (0390), olnu_strip_cr (0436).
-- Check after the run (expect t, t, t, t, t, t, t):
--   select to_regclass('public.push_kind_night') is not null,
--     to_regclass('public.push_digest_week') is not null,
--     not has_function_privilege('authenticated', 'public.push_kind_take(uuid[], text, integer)', 'execute'),
--     not has_function_privilege('anon', 'public.push_digest_take(uuid[], integer)', 'execute'),
--     has_function_privilege('authenticated', 'public.my_ntf_feed()', 'execute'),
--     position('7 days' in pg_get_functiondef('public.my_ntf_feed()'::regprocedure)) > 0,
--     not has_table_privilege('authenticated', 'public.push_kind_night', 'select');

create table if not exists public.push_kind_night (
  user_id    uuid not null,
  kind       text not null,
  night      timestamptz not null,
  n          int not null default 0,              -- pushes of this kind asked for tonight (ok ones + held back ones)
  updated_at timestamptz not null default now(),
  primary key (user_id, kind)
);
alter table public.push_kind_night enable row level security;
revoke all on table public.push_kind_night from public, anon, authenticated;

create table if not exists public.push_digest_week (
  user_id    uuid primary key,
  last_at    timestamptz not null,                -- the last digest that went out
  held       int not null default 0,              -- digests that went to the in-app list instead (count only)
  updated_at timestamptz not null default now()
);
alter table public.push_digest_week enable row level security;
revoke all on table public.push_digest_week from public, anon, authenticated;

-- One more push of kind p_kind tonight for each user (duplicates in p_uids count once). ok = n <= p_max after the count.
-- Service role only (no auth.uid(): the edge function calls it for the recipients; execute is revoked from everybody else).
create or replace function public.push_kind_take(p_uids uuid[], p_kind text, p_max int default 1)
returns table (uid uuid, ok boolean)
language plpgsql volatile security definer set search_path to 'public' as $$
#variable_conflict use_column
declare v_night timestamptz := public.olnu_night_of(now()); v_k text := left(coalesce(p_kind, ''), 16);
  v_max int := greatest(1, least(99, coalesce(p_max, 1)));
begin
  if v_k !~ '^[a-z_]{2,16}$' then raise exception 'invalid_kind'; end if;
  return query
  insert into public.push_kind_night as k (user_id, kind, night, n, updated_at)
  select distinct x.u, v_k, v_night, 1, now() from unnest(p_uids[1:2000]) as x(u) where x.u is not null
  on conflict (user_id, kind) do update
    set n = case when k.night = excluded.night then k.n + 1 else 1 end, night = excluded.night, updated_at = now()
  returning k.user_id, k.n <= v_max;
end $$;

-- ok = this user may get a digest now (no digest in the last p_days); the week then starts now. Not ok = held += 1.
create or replace function public.push_digest_take(p_uids uuid[], p_days int default 7)
returns table (uid uuid, ok boolean)
language plpgsql volatile security definer set search_path to 'public' as $$
#variable_conflict use_column
declare v_win interval := make_interval(days => greatest(1, least(30, coalesce(p_days, 7))));
begin
  return query
  insert into public.push_digest_week as w (user_id, last_at, held, updated_at)
  select distinct x.u, now(), 0, now() from unnest(p_uids[1:2000]) as x(u) where x.u is not null
  on conflict (user_id) do update
    set last_at = case when w.last_at <= now() - v_win then now() else w.last_at end,
        held = case when w.last_at <= now() - v_win then w.held else w.held + 1 end,
        updated_at = now()
  returning w.user_id, w.last_at = now();
end $$;

-- In-app list: last 7 days, max 20, newest first (0390: 48 h, max 10). Same output keys.
create or replace function public.my_ntf_feed()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_uid uuid := public.olnu_uid();
begin
  return jsonb_build_object('v', 1, 'items', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'kind', f.kind, 'title', f.title,
      'body', f.body, 'url', f.url, 'why', f.why, 'at', f.created_at, 'seen', f.seen_at is not null) order by f.created_at desc)
    from (select * from public.ntf_feed x where x.user_id = v_uid and x.created_at > now() - interval '7 days'
          order by x.created_at desc limit 20) f), '[]'::jsonb));
end $$;

create or replace function public.ntf_feed_seen()
returns jsonb language plpgsql volatile security definer set search_path to 'public' as $$
declare v_uid uuid := public.olnu_uid(); v_n int;
begin
  update public.ntf_feed f set seen_at = now() where f.user_id = v_uid and f.seen_at is null and f.created_at > now() - interval '7 days';
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'n', v_n);
end $$;

revoke all on function public.push_kind_take(uuid[], text, int) from public, anon, authenticated;
revoke all on function public.push_digest_take(uuid[], int) from public, anon, authenticated;
grant execute on function public.push_kind_take(uuid[], text, int) to service_role;
grant execute on function public.push_digest_take(uuid[], int) to service_role;
revoke all on function public.my_ntf_feed() from public, anon;
revoke all on function public.ntf_feed_seen() from public, anon;
grant execute on function public.my_ntf_feed() to authenticated;
grant execute on function public.ntf_feed_seen() to authenticated;

select public.olnu_strip_cr();
