-- 0569 LAGRINGSTID, rides · the 30-day job (0210) also covers "Hämta mig" / "Skjuts?" (lane storefinalrev, 23 Dec 2026).
-- Before: pickup_reqs kept the pickup point, the destination ("Hem" = the exact home), the driver's positions, the typed place names
--   and the note with no end date. The privacy text says: exact places go after 30 days.
-- Now: olnu_retention_run (same signature, same job, same flag app_store_flags.retention) clears them for rides older than 30 days.
--   The row stays (who, when, status): medals (0347, 0508) count answers only. dest_kind, dest_area and pk_area (area names) stay.
-- The function body = 0210 + one UPDATE. UPDATE only, additive, idempotent. Needs 0210, 0420, 0495, 0506.
-- Nothing changes at the run of this file: the nightly job does it, when the flag is on.
-- Test: supabase/tests/ride-retention-0569.test.sql

create or replace function public.olnu_retention_run(p_force boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_cut timestamptz := now() - interval '30 days';
  v jsonb := '{}'::jsonb;
  n int;
begin
  if not coalesce(p_force, false)
     and coalesce((select f.value from public.app_store_flags f where f.key = 'retention'), 'off') <> 'on' then
    return jsonb_build_object('ok', true, 'skipped', 'retention flag off');
  end if;

  update public.drink_log x set lat = null, lng = null where x.at < v_cut and x.lat is not null;
  get diagnostics n = row_count; v := v || jsonb_build_object('drink_log', n);
  update public.crew_tracks x set lat = round(x.lat::numeric / 0.05) * 0.05, lng = round(x.lng::numeric / 0.1) * 0.1
   where x.at < v_cut and (x.lat <> round(x.lat::numeric / 0.05) * 0.05 or x.lng <> round(x.lng::numeric / 0.1) * 0.1);
  get diagnostics n = row_count; v := v || jsonb_build_object('crew_tracks', n);
  update public.checkins x set lat = round(x.lat::numeric / 0.05) * 0.05, lng = round(x.lng::numeric / 0.1) * 0.1
   where x.created_at < v_cut and (x.lat <> round(x.lat::numeric / 0.05) * 0.05 or x.lng <> round(x.lng::numeric / 0.1) * 0.1);
  get diagnostics n = row_count; v := v || jsonb_build_object('checkins', n);
  update public.game_guesses x set lat = round(x.lat::numeric / 0.05) * 0.05, lng = round(x.lng::numeric / 0.1) * 0.1
   where x.created_at < v_cut and (x.lat <> round(x.lat::numeric / 0.05) * 0.05 or x.lng <> round(x.lng::numeric / 0.1) * 0.1);
  get diagnostics n = row_count; v := v || jsonb_build_object('game_guesses', n);
  -- beers: one row per user; an old (expired) row keeps no exact position
  update public.beers x set lat = round(x.lat::numeric / 0.05) * 0.05, lng = round(x.lng::numeric / 0.1) * 0.1,
         prev_lat = null, prev_lng = null, snap_lat = null, snap_lng = null, precise = false
   where x.expires_at < v_cut and (x.lat <> round(x.lat::numeric / 0.05) * 0.05 or x.lng <> round(x.lng::numeric / 0.1) * 0.1
                                   or x.prev_lat is not null or x.snap_lat is not null);
  get diagnostics n = row_count; v := v || jsonb_build_object('beers', n);
  update public.bar_reports x set user_lat = null, user_lng = null where x.created_at < v_cut and x.user_lat is not null;
  get diagnostics n = row_count; v := v || jsonb_build_object('bar_reports', n);
  update public.beer_types x set lat = null, lng = null where x.created_at < v_cut and x.lat is not null;
  get diagnostics n = row_count; v := v || jsonb_build_object('beer_types', n);
  update public.bar_taps x set lat = null, lng = null where x.last_at < v_cut and x.lat is not null;
  get diagnostics n = row_count; v := v || jsonb_build_object('bar_taps', n);
  update public.crew_deps x set lat = null, lng = null where x.created_at < v_cut and x.lat is not null;
  get diagnostics n = row_count; v := v || jsonb_build_object('crew_deps', n);
  update public.etas x set lat = null, lng = null where x.created_at < v_cut and x.lat is not null;
  get diagnostics n = row_count; v := v || jsonb_build_object('etas', n);
  update public.rallies x set lat = null, lng = null where x.created_at < v_cut and x.lat is not null;
  get diagnostics n = row_count; v := v || jsonb_build_object('rallies', n);
  update public.gang_brunches x set lat = null, lng = null where x.created_at < v_cut and x.lat is not null;
  get diagnostics n = row_count; v := v || jsonb_build_object('gang_brunches', n);
  update public.find_pos x set lat = null, lng = null where x.updated_at < v_cut and x.lat is not null;
  get diagnostics n = row_count; v := v || jsonb_build_object('find_pos', n);
  update public.walks x set lat = null, lng = null, home_lat = null, home_lng = null
   where x.started_at < v_cut and (x.lat is not null or x.home_lat is not null);
  get diagnostics n = row_count; v := v || jsonb_build_object('walks', n);
  update public.push_subscriptions x set lat = null, lng = null where coalesce(x.loc_at, x.created_at) < v_cut and x.lat is not null;
  get diagnostics n = row_count; v := v || jsonb_build_object('push_subscriptions', n);
  -- device model / browser in client_vitals are not location, but they are linked to a user: 30 days too
  update public.client_vitals x set model = null, browser = null, detail = null where x.created_at < v_cut and (x.model is not null or x.detail is not null);
  get diagnostics n = row_count; v := v || jsonb_build_object('client_vitals', n);

  -- 0569: rides ("Hämta mig" / "Skjuts?"): pickup point, destination, driver positions and the typed place names / note
  update public.pickup_reqs x set lat = null, lng = null, acc = null, pk_lat = null, pk_lng = null, pk_place = null,
         dest_lat = null, dest_lng = null, dest_name = null, drv_lat = null, drv_lng = null, drv_lat0 = null, drv_lng0 = null, note = null
   where x.created_at < v_cut and x.ends_at < now()
     and (coalesce(x.lat, x.pk_lat, x.dest_lat, x.drv_lat, x.drv_lat0) is not null or coalesce(x.pk_place, x.dest_name, x.note) is not null);
  get diagnostics n = row_count; v := v || jsonb_build_object('pickup_reqs', n);

  return jsonb_build_object('ok', true, 'cut', v_cut, 'rows', v);
end; $$;
revoke all on function public.olnu_retention_run(boolean) from public, anon, authenticated;

select public.olnu_strip_cr();
