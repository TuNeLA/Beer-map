-- 0551 (lane fixJ, owner I-157, 17 Dec: "I need to see what kind of beer I drank. It's super important."):
-- each drink in Min kväll (my_night_log) shows which beer it was. COORDINATOR-RUN, staging first. Client: docs/js/nightlog.js.
-- Before: drink_log has kind 'beer' only. The style picked after the tap (set_beer_type, 0014) is kept in beer_types per
--   (user, night, n = beer number), but my_night_log did not read it. The library beer (set_beer_lib, 0533) is only on the
--   live pin row (beers.beer_lib): the next pick replaced it, so no drink kept its beer.
-- What it changes:
--   drink_log.beer_lib text      NEW column: the library beer id of that drink (null = none picked). Same check as 0533 (client).
--   olnu_dl_beers_tg()           REPLACED (source 0165, the only definition; md5 of the newest-def text a24abaf5ffc02adfd1184abb4ea5f3d1).
--       One change: a new 'beer' row takes beers.beer_lib when it is for this night (beer_lib_night = expires_at), so
--       "my beer now" (js/mybeer.js, kept until 06:00) goes on each next ÖL! too. Still inside the catch-all (never stops a beer).
--   set_beer_lib(text)           REPLACED (source 0533; md5 106b49b292660e64927fd5dbf29074cd). Same signature, checks and answer.
--       One more step: my newest beer row of tonight from the last 3 minutes gets the same beer (the strip pick comes after
--       the tap). null = that row loses it. Own rows only (auth.uid()). In its own block: a log error never stops the pick.
--   my_night_log(timestamptz)    REPLACED (source 0165; md5 13ad37f6b79440b7637978e104b8d80a). Same signature, grants, keys.
--       Each item has 2 more keys: 'type' (beer_types.type of that beer number: old nights since 0014 get it too) and
--       'beer' (drink_log.beer_lib). Both null = plain "Öl". Only the caller's own rows (olnu_uid()), as before.
-- Old client: ignores the new keys. New client + server without 0551: no 'type' / 'beer' keys = each row shows "Öl" (as before).
-- Information only: a name and a style, no count, no goal, no push (no-drinking-push rule).
-- Additive. Safe to run twice. CR LF safe. Needs: 0165 (drink_log), 0014 (beer_types), 0533 (beers.beer_lib), olnu_bl_id_ok
--   (0526), olnu_uid, olnu_strip_cr (0436).
-- Check after the run (expect t, t, t, t, t):
--   select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'drink_log' and column_name = 'beer_lib'),
--     position('beer_types' in pg_get_functiondef('public.my_night_log(timestamptz)'::regprocedure)) > 0,
--     position('drink_log' in pg_get_functiondef('public.set_beer_lib(text)'::regprocedure)) > 0,
--     not has_function_privilege('anon', 'public.set_beer_lib(text)', 'execute'),
--     not has_function_privilege('anon', 'public.my_night_log(timestamptz)', 'execute');

alter table public.drink_log add column if not exists beer_lib text null;

create or replace function public.olnu_dl_beers_tg()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_ob int := 0; v_oo int := 0; v_db int; v_do int;
  v_same boolean := true;
  v_lat float8 := new.lat; v_lng float8 := new.lng;
  v_wp text := coalesce(current_setting('olnu.world_pos', true), '');
  v_ghost boolean := coalesce(current_setting('olnu.ghost', true), '') = '1' or coalesce(new.ghost, false);
  v_night timestamptz := coalesce(new.expires_at, public.olnu_night_of(now()));
  v_bar text; v_name text; v_area text; i int;
  v_lib text := case when new.beer_lib_night is not distinct from new.expires_at then new.beer_lib end;   -- 0551: "my beer now"
begin
  begin
    if tg_op = 'UPDATE' then
      v_same := old.expires_at is not distinct from new.expires_at;
      if v_same then v_ob := coalesce(old.beer_count, 0); v_oo := coalesce(old.other_count, 0); end if;
    end if;
    v_db := coalesce(new.beer_count, 0) - v_ob;
    v_do := coalesce(new.other_count, 0) - v_oo;
    if v_wp ~ '^-?[0-9.]+,-?[0-9.]+$' then
      v_lat := split_part(v_wp, ',', 1)::float8; v_lng := split_part(v_wp, ',', 2)::float8;
    end if;
    if v_db > 0 or v_do > 0 then
      v_bar := case when v_wp = '' then new.snap_bar end;
      v_name := case when v_bar is not null then public.olnu_dl_bar_name(v_bar) end;
      begin v_area := left(public.olnu_town_of(v_lat, v_lng), 40); exception when others then v_area := null; end;
    end if;
    for i in 1 .. least(greatest(v_db, 0), 5) loop
      insert into public.drink_log (user_id, night, kind, lat, lng, bar_id, bar_name, area, ghost, beer_lib)
      values (new.user_id, v_night, 'beer', round(v_lat::numeric, 3), round(v_lng::numeric, 3), v_bar, v_name, v_area, v_ghost, v_lib);
    end loop;
    for i in 1 .. least(greatest(v_do, 0), 5) loop
      insert into public.drink_log (user_id, night, kind, lat, lng, bar_id, bar_name, area, ghost)
      values (new.user_id, v_night,
              case when new.other_kind in ('cider', 'drink', 'shot', 'vin', 'rom', 'whisky', 'grogg', 'bubbel') then new.other_kind else 'annat' end,
              round(v_lat::numeric, 3), round(v_lng::numeric, 3), v_bar, v_name, v_area, v_ghost);
    end loop;
    if tg_op = 'UPDATE' and v_same and v_db < 0 then
      update public.drink_log d set undone = true
       where d.id in (select x.id from public.drink_log x
                       where x.user_id = new.user_id and x.night = v_night and x.kind = 'beer' and not x.undone
                       order by x.at desc, x.id desc limit least(-v_db, 5));
    end if;
    if tg_op = 'UPDATE' and v_same and v_do = 0 and new.other_kind is distinct from old.other_kind
       and new.other_kind in ('cider', 'drink', 'shot', 'vin', 'rom', 'whisky', 'grogg', 'bubbel', 'annat') then
      update public.drink_log d set kind = new.other_kind
       where d.id = (select x.id from public.drink_log x
                      where x.user_id = new.user_id and x.night = v_night and x.kind not in ('beer', 'checkin')
                        and x.at > now() - interval '2 minutes' and not x.undone
                      order by x.at desc, x.id desc limit 1);
    end if;
  exception when others then
    null;   -- the log must never stop a beer
  end;
  return new;
end; $$;

create or replace function public.set_beer_lib(p_beer text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_beer text := nullif(btrim(coalesce(p_beer, '')), '');
  v_n int;
  v_night timestamptz;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if v_beer is not null and not public.olnu_bl_id_ok(v_beer) then raise exception 'invalid_beer'; end if;
  update public.beers b
     set beer_lib = v_beer, beer_lib_night = case when v_beer is null then null else b.expires_at end
   where b.user_id = v_uid and b.expires_at > now() and b.beer_count >= 1;
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'no_beer'; end if;
  -- 0551: the drink this pick is for = my newest beer of tonight from the last 3 minutes (the strip comes after the tap).
  -- An older drink keeps its beer. null = that drink has no library beer (a plain kind of another sort was picked).
  begin
    select max(b.expires_at) into v_night from public.beers b
     where b.user_id = v_uid and b.expires_at > now() and b.beer_count >= 1;
    update public.drink_log d set beer_lib = v_beer
     where d.id = (select x.id from public.drink_log x
                    where x.user_id = v_uid and x.night = v_night and x.kind = 'beer' and not x.undone
                      and x.at > now() - interval '3 minutes'
                    order by x.at desc, x.id desc limit 1);
  exception when others then
    null;   -- the log must never stop the pick
  end;
  return jsonb_build_object('ok', true, 'beer', v_beer);
end;
$$;

create or replace function public.my_night_log(p_night timestamptz default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := public.olnu_uid();
  v_cur timestamptz := public.olnu_night_of(now());
  v_night timestamptz;
  v_from timestamptz;
  v_nights jsonb;
  v_items jsonb;
  v_src text;
  v_mn record;
  v_n int; v_first timestamptz; v_last timestamptz; v_bars int; v_kinds jsonb; v_hours jsonb; v_ci int;
begin
  -- nights with something (last 90 days, max 40)
  select coalesce(jsonb_agg(jsonb_build_object('night', x.night, 'evening', public.olnu_evening(x.night), 'drinks', x.drinks, 'log', x.log)
                            order by x.night desc), '[]'::jsonb)
    into v_nights
    from (select n.night, max(n.drinks)::int as drinks, bool_or(n.log) as log from (
            select d.night, count(*) filter (where d.kind <> 'checkin')::int as drinks, true as log
              from public.drink_log d where d.user_id = v_uid and not d.undone and d.night > now() - interval '90 days' group by d.night
            union all
            select m.night, (m.beers + m.others)::int, false from public.medal_nights m
             where m.user_id = v_uid and m.night > now() - interval '90 days' and (m.beers + m.others) > 0
            union all
            select t.night, 0, false from public.crew_tracks t
             where t.user_id = v_uid and t.kind = 'ci' and t.night > now() - interval '90 days' group by t.night
          ) n group by n.night order by n.night desc limit 40) x;

  if p_night is not null then
    v_night := public.olnu_night_of(p_night - interval '1 second');
    if v_night > v_cur then v_night := v_cur; end if;
  elsif exists (select 1 from jsonb_array_elements(v_nights) e where (e.value ->> 'night')::timestamptz = v_cur) then
    v_night := v_cur;
  else
    v_night := coalesce((v_nights -> 0 ->> 'night')::timestamptz, v_cur);
  end if;
  v_from := v_night - interval '24 hours';

  if exists (select 1 from public.drink_log d where d.user_id = v_uid and d.night = v_night) then
    v_src := 'log';
    -- 0551: 'type' = the style picked for that beer (beer_types: beer number n of the night = the n-th beer row that is not
    -- undone), 'beer' = the library beer of that drink (drink_log.beer_lib). Both null = a plain "Öl".
    select coalesce(jsonb_agg(jsonb_build_object('at', d.at, 'kind', d.kind, 'bar', d.bar_name, 'bar_id', d.bar_id, 'area', d.area,
                              'ghost', d.ghost, 'type', bt.type, 'beer', d.beer_lib) order by d.at, d.id), '[]'::jsonb)
      into v_items
      from (select x.*, row_number() over (partition by x.kind order by x.at, x.id) as kn
              from public.drink_log x where x.user_id = v_uid and x.night = v_night and not x.undone order by x.at, x.id limit 200) d
      left join public.beer_types bt on d.kind = 'beer' and bt.user_id = v_uid and bt.night = v_night and bt.n = d.kn;
  else
    select coalesce(jsonb_agg(z.j order by z.at), '[]'::jsonb) into v_items from (
      select l.at, jsonb_build_object('at', l.at, 'kind', 'unknown', 'bar', null, 'area', null, 'ghost', false) as j
        from public.duel_log l, generate_series(1, least(greatest(l.n, 0), 5))
       where l.user_id = v_uid and l.kind = 'drink' and l.n > 0 and l.at >= v_from and l.at < v_night
      union all
      select t.at, jsonb_build_object('at', t.at, 'kind', 'checkin', 'bar', t.bar_name, 'bar_id', t.bar_id, 'area', null, 'ghost', false)
        from public.crew_tracks t where t.user_id = v_uid and t.kind = 'ci' and t.night = v_night
      order by 1 limit 200) z;
    v_src := case when jsonb_array_length(v_items) > 0 then 'legacy' else 'none' end;
  end if;

  select m.beers, m.others, m.first_at into v_mn from public.medal_nights m where m.user_id = v_uid and m.night = v_night;
  select count(*) filter (where e.value ->> 'kind' <> 'checkin')::int,
         min((e.value ->> 'at')::timestamptz) filter (where e.value ->> 'kind' <> 'checkin'),
         max((e.value ->> 'at')::timestamptz) filter (where e.value ->> 'kind' <> 'checkin'),
         count(distinct coalesce(e.value ->> 'bar_id', e.value ->> 'bar')) filter (where coalesce(e.value ->> 'bar', '') <> '')::int,
         count(*) filter (where e.value ->> 'kind' = 'checkin')::int
    into v_n, v_first, v_last, v_bars, v_ci
    from jsonb_array_elements(v_items) e;
  select coalesce(jsonb_object_agg(k.kind, k.n), '{}'::jsonb) into v_kinds
    from (select e.value ->> 'kind' as kind, count(*)::int as n from jsonb_array_elements(v_items) e
           where e.value ->> 'kind' not in ('checkin', 'unknown') group by 1) k;
  select coalesce(jsonb_agg(jsonb_build_object('h', h.h, 'n', h.n) order by h.o), '[]'::jsonb) into v_hours
    from (select to_char((e.value ->> 'at')::timestamptz at time zone 'Europe/Stockholm', 'HH24') as h,
                 min((e.value ->> 'at')::timestamptz) as o, count(*)::int as n
            from jsonb_array_elements(v_items) e where e.value ->> 'kind' <> 'checkin' group by 1) h;

  return jsonb_build_object('v', 1, 'now', now(), 'night', v_night, 'evening', public.olnu_evening(v_night),
    'tonight', v_night = v_cur, 'source', v_src, 'items', v_items, 'nights', v_nights,
    'stats', jsonb_build_object(
      'drinks', greatest(coalesce(v_n, 0), coalesce(v_mn.beers + v_mn.others, 0)),
      'logged', coalesce(v_n, 0),
      'beers', coalesce(v_mn.beers, (v_kinds ->> 'beer')::int, 0), 'others', coalesce(v_mn.others, 0),
      'kinds', v_kinds,
      'first_at', coalesce(v_first, v_mn.first_at), 'last_at', v_last,
      'per_hour', case when coalesce(v_n, 0) >= 2 and v_last > v_first
                       then round((v_n / greatest(0.5, extract(epoch from (v_last - v_first)) / 3600.0))::numeric, 1)::float8 end,
      'bars', coalesce(v_bars, 0), 'checkins', coalesce(v_ci, 0), 'hours', v_hours));
end; $$;

revoke all on function public.olnu_dl_beers_tg() from public, anon, authenticated;
revoke all on function public.set_beer_lib(text) from public;
revoke all on function public.set_beer_lib(text) from anon;
grant execute on function public.set_beer_lib(text) to authenticated;
revoke all on function public.my_night_log(timestamptz) from public, anon;
grant execute on function public.my_night_log(timestamptz) to authenticated;

select public.olnu_strip_cr();
