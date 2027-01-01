-- R-48: hide the wrong recurring quiz rows that are already stored. The Pitchers Ludvika quiz is on odd ISO weeks
-- (2026 has 53 weeks, so the old 14-day step gave even weeks from January). No quiz on New Year's Eve without a check.
-- UPDATE only; idempotent. The import never resets status, so a hidden row stays hidden.
update public.bar_events
   set status = 'hidden', status_at = now(), updated_at = now()
 where source = 'recurring' and status <> 'hidden'
   and ((source_id like 'pitchers-ludvika-quiz:%'
         and starts_at >= timestamptz '2027-01-01 00:00+01'
         and extract(week from starts_at at time zone 'Europe/Stockholm')::int % 2 = 0)
     or source_id in ('pitchers-ludvika-quiz:2026-12-31', 'bishops-mora-quiz:2026-12-31'));

select public.olnu_strip_cr();
