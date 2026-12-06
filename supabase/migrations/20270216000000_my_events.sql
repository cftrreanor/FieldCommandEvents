-- =============================================================================
-- My events, redesigned phone first (docs/design-specs/2026-12-06-my-events.md, section 4a).
-- Narrow lookups for the page. Each returns only numbers, or only the caller's own saves, for events the caller can
-- already see those numbers for elsewhere. Every count is made here in the database: the page never fetches rows to
-- count them (the API hands back at most 1,000 rows and quietly drops the rest, which made big accounts' numbers
-- wrong; built check finding 1, owner decision 22).
-- Safe to run twice (create or replace, if not exists). The 10-day access rule for people on an event's team
-- (is_event_staff, can_manage_volunteers, is_event_admin: 2026-11-05) is unchanged: these functions call it, they
-- don't loosen it. Not yet released, so this file holds each function's latest version.
-- =============================================================================

-- 1. A Coordinator's live counts on event day ("Parking lot: 3 of 4 checked in").
-- For each job the caller leads at this event: every shift under way right now added together (shifts can overlap,
-- and an overnight shift that started yesterday still counts), or else the next one today in the event's own time
-- zone, or else today's last one. How many signed up and how many are checked in. Numbers only: no names, emails, or
-- phone numbers. Nothing for jobs they don't lead, for other events, on other days, or once their access has ended
-- (10 days after the event, is_event_staff).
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
    select sh.id, sh.station_id, sh.starts_at, sh.ends_at, (sh.starts_at <= now() and now() < sh.ends_at) as live
      from shifts sh
      join mine m on m.station_id = sh.station_id
      cross join ev
     where sh.event_id = ev.id
       and ((sh.starts_at at time zone ev.timezone)::date = ev.today or (sh.starts_at <= now() and now() < sh.ends_at))
  ),
  picked as (
    select d.id, d.station_id
      from day_shifts d
     where d.live
        or (not exists (select 1 from day_shifts x where x.station_id = d.station_id and x.live)
            and d.id = (select x.id from day_shifts x
                         where x.station_id = d.station_id
                         order by (x.starts_at > now()) desc,
                                  case when x.starts_at > now() then x.starts_at end asc,
                                  x.ends_at desc
                         limit 1))
  )
  select p.station_id,
         count(a.checked_in_at)::int,
         count(a.shift_id)::int
    from picked p
    left join volunteer_assignments a on a.shift_id = p.id
   group by p.station_id;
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
-- It reads one person's newest saves: an index keeps that quick as saves pile up.
create index if not exists event_saves_saved_by_idx on public.event_saves (saved_by, saved_at desc);

-- 3. The numbers on hosts' cards ("12 of 40 shift spots filled", "3 things to bring still needed", "8 bands
-- registered"), for every event asked about at once. Counted the same way as every page (src/lib/volunteer-totals.ts):
-- only jobs volunteers can see, and shift spots from each shift's own count. `signups` is the kind's own count:
-- groups still in (not scratched), families, meetings booked, or booths; null for kinds that run on shifts only.
-- Numbers only, and only for events the caller hosts or co-hosts (is_event_admin, with its 10-day rule for a Co-host
-- of one event); any other id in the list is left out.
create or replace function public.my_event_counts(p_events uuid[])
returns table (event_id uuid, shift_filled integer, shift_cap integer, shifts integer, items integer, items_left integer, signups integer)
language sql stable security definer set search_path = public
as $$
  select e.id,
         coalesce(sh.filled, 0)::int,
         coalesce(sh.cap, 0)::int,
         coalesce(sh.n, 0)::int,
         coalesce(it.n, 0)::int,
         coalesce(it.left_over, 0)::int,
         (case
            when e.event_type is null or e.event_type::text in ('band_contest', 'group_event')
              then (select count(*) from bands b where b.event_id = e.id and b.scratched_at is null)
            when e.event_type::text = 'school_visit'
              then (select count(*) from parent_registrations r where r.event_id = e.id)
            when e.event_type::text in ('conference', 'meeting')
              then (select count(*) from conference_bookings c where c.event_id = e.id)
            when e.event_type::text = 'fair'
              then (select count(*) from fair_booths f where f.event_id = e.id)
          end)::int
    from events e
    left join lateral (
      select sum(s.registered_count) as filled, sum(s.max_capacity) as cap, count(*) as n
        from shifts s join stations st on st.id = s.station_id
       where s.event_id = e.id and st.showing is not false
    ) sh on true
    left join lateral (
      select count(*) as n, sum(greatest(0, i.needed - i.claimed_count)) as left_over
        from station_items i join stations st on st.id = i.station_id
       where i.event_id = e.id and st.showing is not false
    ) it on true
   where e.id = any(p_events) and auth.uid() is not null and public.is_event_admin(e.id);
$$;
revoke all on function public.my_event_counts(uuid[]) from public, anon;
grant execute on function public.my_event_counts(uuid[]) to authenticated;

-- 4. Today's check-in numbers on a Today card ("38 of 52 checked in", "◆ 2 shifts short of people right now", "Ended
-- 5:00 PM"), for every event asked about at once. Today's shifts are the ones that start today in the event's own time
-- zone, plus any still under way (an overnight shift), on jobs volunteers can see. `short`: shifts under way with
-- fewer people than spots. `ends_at`: when the day's last shift ends, or the event's window when it has no shifts.
-- Numbers only, and only for events where the caller runs check-in (can_manage_volunteers: hosts, Co-hosts, and
-- Volunteer Leads within their 10 days); any other id in the list is left out.
create or replace function public.my_events_today(p_events uuid[])
returns table (event_id uuid, checked_in integer, signed_up integer, short integer, ends_at timestamptz, has_shifts boolean)
language sql stable security definer set search_path = public
as $$
  with ev as (
    select e.id, e.timezone, e.window_end, (now() at time zone e.timezone)::date as today
      from events e
     where e.id = any(p_events) and auth.uid() is not null and public.can_manage_volunteers(e.id)
  ),
  day_shifts as (
    select sh.id, sh.event_id, sh.starts_at, sh.ends_at, sh.max_capacity,
           (select count(*) from volunteer_assignments a where a.shift_id = sh.id) as n,
           (select count(*) from volunteer_assignments a where a.shift_id = sh.id and a.checked_in_at is not null) as here
      from shifts sh
      join ev on ev.id = sh.event_id
      join stations st on st.id = sh.station_id and st.showing is not false
     where (sh.starts_at at time zone ev.timezone)::date = ev.today
        or (sh.starts_at <= now() and now() < sh.ends_at)
  )
  select ev.id,
         coalesce(sum(d.here), 0)::int,
         coalesce(sum(d.n), 0)::int,
         (count(d.id) filter (where d.starts_at <= now() and now() < d.ends_at and d.n < d.max_capacity))::int,
         coalesce(max(d.ends_at), ev.window_end),
         count(d.id) > 0
    from ev
    left join day_shifts d on d.event_id = ev.id
   group by ev.id, ev.window_end;
$$;
revoke all on function public.my_events_today(uuid[]) from public, anon;
grant execute on function public.my_events_today(uuid[]) to authenticated;

-- 5. Why the plan won't let each draft publish, for every draft asked about at once (one trip, not one per draft).
-- Each answer is org_can_publish's own, with its own check of who may ask; drafts that can publish are left out.
create or replace function public.my_drafts_publish_blocks(p_events uuid[])
returns table (event_id uuid, reason text)
language sql stable security definer set search_path = public
as $$
  select x.id, x.reason
    from (select id, public.org_can_publish(id) as reason from unnest(p_events) as id) x
   where auth.uid() is not null and x.reason is not null;
$$;
revoke all on function public.my_drafts_publish_blocks(uuid[]) from public, anon;
grant execute on function public.my_drafts_publish_blocks(uuid[]) to authenticated;
