-- =============================================================================
-- Volunteer event day: the Coordinator page (issue 394; spec docs/design-specs/2026-12-11-volunteer-event-day.md,
-- "What to build", owner decisions EV1-EV28 in docs/design-decisions/2026-12-11-volunteer-event-day.md).
--
--   * volunteer_assignments.no_show_at / no_show_by (EV4): a no-show on one shift. Never set together with
--     checked_in_at (a check). Nothing is sent and the volunteer can't read it (EV21): no column grant to
--     authenticated; the roster function returns it to the people who may see it.
--   * volunteer_assignments.status_changed_at / status_changed_by: when and by whom the here / no-show / not here yet
--     status last changed, so Undo and "Change to …" can say "someone changed it since", and who (EV26).
--   * set_volunteer_status(): the one way to mark here, no-show, or not here yet from the event-day page. Hosts,
--     co-hosts and Volunteer Leads (can_manage_volunteers) for any volunteer at the event; a Coordinator only for the
--     jobs they lead, and only inside the event-day window (EV1). Here from 30 minutes before the shift starts (EV21);
--     no-show only once it has started. The caller sends the status (and its time) they saw; a change made since by
--     someone else is refused and named. A retry of a change that already landed is a no-op.
--   * check_in_volunteer() (the volunteer desk): checking in clears a no-show, and both record who changed it.
--     Otherwise as 20261004000000_core_schema.sql.
--   * Direct updates of checked_in_at / checked_in_by are no longer granted (E8): every change goes through the two
--     functions above.
--   * event_day_window() / is_event_day_at() / is_event_day() (F11): event day runs from 3 hours before the first
--     shift to 2 hours after the last shift ends, so a shift running past midnight keeps its phone numbers. An event
--     with no shifts keeps its calendar days. Was the calendar date only (20261004000000_core_schema.sql).
--   * can_check_in_parents(): keeps the calendar days for the parent door (is_event_calendar_day, the old rule), so
--     school visits don't change. Otherwise as 20261105000000_security_fixes.sql.
--   * station_roster(): new columns no_show_at and status_changed_at; a Coordinator gets contact details only inside
--     the window and only for shifts that haven't ended (EV21). Hosts, co-hosts and Volunteer Leads unchanged.
--     Otherwise as 20270226000000_volunteer_more_options.sql.
--   * lead_job_status(): counts only (no names, no numbers) for each job the caller leads, for the job bar and the
--     job switch ("2 not here", "Next 8:00 PM", "23 of 25 came").
-- Safe to run twice.
-- =============================================================================

-- ---------------------------------------------------------------------------------------------------------------
-- 1. No-show and the last change
-- ---------------------------------------------------------------------------------------------------------------
alter table public.volunteer_assignments add column if not exists no_show_at timestamptz;
alter table public.volunteer_assignments add column if not exists no_show_by uuid references public.profiles (id) on delete set null;
alter table public.volunteer_assignments add column if not exists status_changed_at timestamptz;
alter table public.volunteer_assignments add column if not exists status_changed_by uuid references public.profiles (id) on delete set null;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'volunteer_assignments_here_or_no_show') then
    alter table public.volunteer_assignments
      add constraint volunteer_assignments_here_or_no_show check (checked_in_at is null or no_show_at is null);
  end if;
end $$;

-- Read through station_roster() only (a volunteer reads their own rows directly, and mustn't see a no-show, EV21).
revoke select (no_show_at, no_show_by, status_changed_at, status_changed_by) on public.volunteer_assignments from anon, authenticated;
grant select, insert, update, delete on public.volunteer_assignments to service_role;
-- Every change goes through check_in_volunteer() or set_volunteer_status() (E8).
revoke update (checked_in_at, checked_in_by) on public.volunteer_assignments from anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 2. The event-day window (F11)
-- ---------------------------------------------------------------------------------------------------------------
-- The old rule, by calendar date in the event's time zone. Still used for the parent door.
create or replace function public.is_event_calendar_day(ev uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from events
    where id = ev
      and (now() at time zone timezone)::date between starts_on and ends_on
  );
$$;

-- From 3 hours before the first shift starts to 2 hours after the last shift ends. No shifts: the calendar days.
create or replace function public.event_day_window(ev uuid)
returns table (opens timestamptz, closes timestamptz)
language sql stable security definer set search_path = public
as $$
  select coalesce(min(s.starts_at) - interval '3 hours', (e.starts_on::timestamp) at time zone e.timezone),
         coalesce(max(s.ends_at) + interval '2 hours', ((e.ends_on + 1)::timestamp) at time zone e.timezone)
    from events e
    left join shifts s on s.event_id = e.id
   where e.id = ev
   group by e.id, e.starts_on, e.ends_on, e.timezone;
$$;

create or replace function public.is_event_day_at(ev uuid, at timestamptz)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.event_day_window(ev) w where at >= w.opens and at < w.closes);
$$;

create or replace function public.is_event_day(ev uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.is_event_day_at(ev, now());
$$;

-- The parent door keeps the calendar days (Section Leads on the event's own dates).
create or replace function public.can_check_in_parents(ev uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.can_manage_volunteers(ev) or (public.is_event_staff(ev) and public.is_event_calendar_day(ev));
$$;

revoke execute on function public.is_event_calendar_day(uuid), public.event_day_window(uuid),
                           public.is_event_day_at(uuid, timestamptz), public.is_event_day(uuid),
                           public.can_check_in_parents(uuid) from public, anon;
grant execute on function public.is_event_calendar_day(uuid), public.event_day_window(uuid),
                          public.is_event_day_at(uuid, timestamptz), public.is_event_day(uuid),
                          public.can_check_in_parents(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 3. The desk's check-in clears a no-show
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.check_in_volunteer(p_assignment_id uuid, p_checked_in boolean default true)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  ev_id uuid;
begin
  select s.event_id into ev_id
    from volunteer_assignments va join shifts s on s.id = va.shift_id
   where va.id = p_assignment_id;
  if ev_id is null or not public.can_manage_volunteers(ev_id) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  update volunteer_assignments
     set checked_in_at = case when p_checked_in then now() end,
         checked_in_by = case when p_checked_in then auth.uid() end,
         no_show_at = case when p_checked_in then null else no_show_at end,
         no_show_by = case when p_checked_in then null else no_show_by end,
         status_changed_at = now(),
         status_changed_by = auth.uid()
   where id = p_assignment_id;
end;
$$;
revoke execute on function public.check_in_volunteer(uuid, boolean) from public, anon;
grant execute on function public.check_in_volunteer(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 4. Mark here, no-show, or not here yet (EV1, EV4, EV21, EV26)
-- ---------------------------------------------------------------------------------------------------------------
-- p_to and p_expect: 'here', 'no_show', or 'waiting' (not here yet). p_expect_at: the time of that status the caller
-- saw (status_changed_at), or null when it had never changed. Returns { status, at }.
create or replace function public.set_volunteer_status(p_assignment uuid, p_to text, p_expect text, p_expect_at timestamptz default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  a        record;
  cur      text;
  who      text;
  stamp    timestamptz := now();
begin
  if p_to not in ('here', 'no_show', 'waiting') or p_expect not in ('here', 'no_show', 'waiting') then
    raise exception 'Something went wrong. Reload the page and try again.' using errcode = 'P0001';
  end if;
  select va.id, va.checked_in_at, va.no_show_at, va.status_changed_at, va.status_changed_by,
         s.event_id, s.station_id, s.starts_at
    into a
    from volunteer_assignments va join shifts s on s.id = va.shift_id
   where va.id = p_assignment
     for update of va;
  if not found then
    raise exception 'They''re no longer on this shift. Reload the page.' using errcode = 'P0001', hint = 'gone';
  end if;
  -- Hosts, co-hosts and Volunteer Leads: any volunteer at their event. A Coordinator: their own jobs, on event day.
  if not (public.can_manage_volunteers(a.event_id)
          or (public.leads_station(a.station_id) and public.is_event_day(a.event_id))) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;

  cur := case when a.checked_in_at is not null then 'here' when a.no_show_at is not null then 'no_show' else 'waiting' end;
  -- Already so (a retry after a slow answer, or two people marking the same person): nothing changes.
  if cur = p_to then
    return jsonb_build_object('status', cur, 'at', a.status_changed_at);
  end if;
  -- Someone changed it since the page showed it: refuse, and say who.
  if cur <> p_expect or a.status_changed_at is distinct from p_expect_at then
    select nullif(full_name, '') into who from profiles where id = a.status_changed_by;
    raise exception '% changed this a moment ago. The list now shows their change.',
                    case when a.status_changed_by = auth.uid() then 'You'
                         else coalesce(who, 'Someone else') end
          using errcode = 'P0001', hint = 'changed';
  end if;
  if p_to = 'here' and now() < a.starts_at - interval '30 minutes' then
    raise exception 'Mark as here opens 30 minutes before the shift starts.' using errcode = 'P0001';
  end if;
  if p_to = 'no_show' and now() < a.starts_at then
    raise exception 'A no-show can be marked once the shift has started.' using errcode = 'P0001';
  end if;

  update volunteer_assignments
     set checked_in_at = case when p_to = 'here' then stamp end,
         checked_in_by = case when p_to = 'here' then auth.uid() end,
         no_show_at = case when p_to = 'no_show' then stamp end,
         no_show_by = case when p_to = 'no_show' then auth.uid() end,
         status_changed_at = stamp,
         status_changed_by = auth.uid()
   where id = a.id;
  return jsonb_build_object('status', p_to, 'at', stamp);
end;
$$;
revoke execute on function public.set_volunteer_status(uuid, text, text, timestamptz) from public, anon;
grant execute on function public.set_volunteer_status(uuid, text, text, timestamptz) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 5. station_roster: no-shows, the last change, and numbers only from the current shift on (EV21)
-- ---------------------------------------------------------------------------------------------------------------
-- Latest version: 20270226000000_volunteer_more_options.sql. Changes: new columns `no_show_at` and
-- `status_changed_at`; a Coordinator's contact details (email, phone, adult_phone) only for shifts that haven't
-- ended, inside the event-day window. New columns, so it's made again.
drop function if exists public.station_roster(uuid);
create function public.station_roster(p_station_id uuid)
returns table (
  assignment_id       uuid,
  shift_id            uuid,
  shift_title         text,
  starts_at           timestamptz,
  ends_at             timestamptz,
  volunteer_name      text,
  email               text,
  phone               text,
  checked_in_at       timestamptz,
  contact_locked      boolean,
  minor               boolean,
  signed_up_by        text,
  guardian_confirmed  boolean,
  adult_name          text,
  adult_phone         text,
  imported            boolean,
  walk_up             boolean,
  release_to          text[],
  no_show_at          timestamptz,
  status_changed_at   timestamptz
)
language plpgsql stable security definer set search_path = public
as $$
declare
  ev_id       uuid;
  manager     boolean;
  show_pii    boolean;
begin
  select event_id into ev_id from stations where id = p_station_id;
  if ev_id is null then
    raise exception 'Station not found' using errcode = 'P0001';
  end if;

  manager := public.can_manage_volunteers(ev_id);
  if manager then
    show_pii := true;
  elsif public.leads_station(p_station_id) then
    show_pii := public.is_event_day(ev_id);
  else
    raise exception 'Access denied' using errcode = '42501';
  end if;

  return query
    with r as (
      select va.id as aid, s.id as sid, s.title, s.starts_at as s_start, s.ends_at as s_end, v.full_name as vname,
             v.email as v_email, v.contact_email, v.phone as v_phone, va.checked_in_at as cin, v.minor as vminor,
             c.full_name as c_name, c.phone as c_phone, v.guardian_name, v.guardian_phone, v.imported as vimported,
             v.walk_up as vwalk_up, v.id as vid, va.no_show_at as nsa, va.status_changed_at as sca,
             -- A Coordinator: only shifts that haven't ended (EV21).
             show_pii and (manager or s.ends_at > now()) as pii
        from shifts s
        join volunteer_assignments va on va.shift_id = s.id
        join volunteers v on v.id = va.volunteer_id
        left join volunteers c on c.id = v.contact_id
       where s.station_id = p_station_id
    )
    select r.aid, r.sid, r.title, r.s_start, r.s_end, r.vname,
           case when r.pii then coalesce(r.v_email, r.contact_email)::text end,
           case when r.pii and not r.vminor then r.v_phone end,
           r.cin,
           not r.pii,
           r.vminor,
           r.c_name,
           r.vminor and exists (select 1 from minor_consents mc where mc.volunteer_id = r.vid),
           case when r.vminor then coalesce(r.c_name, r.guardian_name) end,
           case when r.pii and r.vminor then coalesce(r.c_phone, r.guardian_phone) end,
           r.vimported,
           r.vwalk_up,
           -- Who Release spot would email (its confirm names them, L11): managers only, under-18s only. A null name is
           -- an address with no one in particular.
           case when r.pii and r.vminor and manager
                then array(select coalesce(x.to_name, '') from public.release_recipients(r.vid) x) end,
           r.nsa,
           r.sca
      from r
     order by r.s_start, r.vname;
end;
$$;
revoke execute on function public.station_roster(uuid) from public, anon;
grant execute on function public.station_roster(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 6. Each job's status, for the job bar and the job switch (counts only)
-- ---------------------------------------------------------------------------------------------------------------
-- For each job the caller leads at the event: whether a shift is on now and how many on it aren't here yet (a
-- no-show counts in neither), when the next shift starts, and how many came out of everyone signed up.
create or replace function public.lead_job_status(ev uuid)
returns table (station_id uuid, on_now boolean, not_here int, next_starts_at timestamptz, came int, signed_up int)
language sql stable security definer set search_path = public
as $$
  select st.id,
         exists (select 1 from shifts s where s.station_id = st.id and s.starts_at <= now() and now() < s.ends_at),
         (select count(*)::int from shifts s join volunteer_assignments va on va.shift_id = s.id
           where s.station_id = st.id and s.starts_at <= now() and now() < s.ends_at
             and va.checked_in_at is null and va.no_show_at is null),
         (select min(s.starts_at) from shifts s where s.station_id = st.id and s.starts_at > now()),
         (select count(*)::int from shifts s join volunteer_assignments va on va.shift_id = s.id
           where s.station_id = st.id and va.checked_in_at is not null),
         (select count(*)::int from shifts s join volunteer_assignments va on va.shift_id = s.id where s.station_id = st.id)
    from stations st
   where st.event_id = ev
     and public.is_event_staff(ev)
     and exists (select 1 from station_leads l where l.station_id = st.id and l.user_id = auth.uid());
$$;
revoke execute on function public.lead_job_status(uuid) from public, anon;
grant execute on function public.lead_job_status(uuid) to authenticated, service_role;
