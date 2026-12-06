-- =============================================================================
-- My events, redesigned phone first (docs/design-specs/2026-12-06-my-events.md, section 4a).
-- Two narrow lookups for the page. Both return only what the person can already see elsewhere, and only for
-- themselves. Safe to run twice (create or replace). The 10-day access rule for people on an event's team
-- (is_event_staff, 2026-11-05) is unchanged: these functions call it, they don't loosen it.
-- =============================================================================

-- 1. A Coordinator's live counts on event day ("Parking lot: 3 of 4 checked in").
-- For each job the caller leads at this event, today's shift in the event's own time zone (the one under way, or
-- else the next one today, or else today's last one): how many signed up and how many are checked in. Numbers
-- only: no names, emails, or phone numbers. Nothing for jobs they don't lead, for other events, on other days, or
-- once their access has ended (10 days after the event, is_event_staff).
create or replace function public.my_job_checkins(p_event uuid)
returns table (station_id uuid, checked_in integer, signed_up integer)
language sql stable security definer set search_path = public
as $$
  with ev as (
    select e.id, e.timezone, (now() at time zone e.timezone)::date as today
      from events e
     where e.id = p_event and auth.uid() is not null and public.is_event_staff(e.id)
  ),
  mine as (
    select l.station_id from station_leads l join ev on ev.id = l.event_id where l.user_id = auth.uid()
  ),
  day_shifts as (
    select sh.id, sh.station_id,
           row_number() over (
             partition by sh.station_id
             order by case when sh.starts_at <= now() and now() < sh.ends_at then 0
                           when sh.starts_at > now() then 1
                           else 2 end,
                      case when sh.starts_at > now() then sh.starts_at end asc,
                      sh.ends_at desc
           ) as pick
      from shifts sh
      join mine m on m.station_id = sh.station_id
      cross join ev
     where (sh.starts_at at time zone ev.timezone)::date = ev.today
  )
  select d.station_id,
         (select count(*)::int from volunteer_assignments a where a.shift_id = d.id and a.checked_in_at is not null),
         (select count(*)::int from volunteer_assignments a where a.shift_id = d.id)
    from day_shifts d
   where d.pick = 1;
$$;
revoke all on function public.my_job_checkins(uuid) from public, anon;
grant execute on function public.my_job_checkins(uuid) to authenticated;

-- 2. "Where you left off": the draft *you* saved last, within 14 days (owner decision 9), and which part you saved.
-- Only the caller's own saves (event_saves.saved_by), never a teammate's, and only drafts the caller still manages
-- (can_manage_volunteers: the event's hosts and Co-hosts, and Volunteer Leads within their 10 days) whose last day
-- hasn't gone by.
create or replace function public.my_last_draft_save()
returns table (event_id uuid, area text, saved_at timestamptz)
language sql stable security definer set search_path = public
as $$
  select s.event_id, s.area, s.saved_at
    from event_saves s
    join events e on e.id = s.event_id
   where auth.uid() is not null
     and s.saved_by = auth.uid()
     and e.status = 'draft'
     and s.saved_at > now() - interval '14 days'
     and e.ends_on >= (now() at time zone e.timezone)::date
     and public.can_manage_volunteers(e.id)
   order by s.saved_at desc
   limit 1;
$$;
revoke all on function public.my_last_draft_save() from public, anon;
grant execute on function public.my_last_draft_save() to authenticated;
