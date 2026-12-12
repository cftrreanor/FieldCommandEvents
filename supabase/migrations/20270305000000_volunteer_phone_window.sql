-- =============================================================================
-- Volunteer event day: when Coordinators see phone numbers (owner decision EV29, 2026-12-12, in
-- docs/design-decisions/2026-12-11-volunteer-event-day.md; issue 394).
--
--   * event_phone_window() / is_phone_window_at() / is_phone_window(): numbers open at the start of the event's first
--     calendar day in its time zone, or 3 hours before the first shift if that's earlier (a 1 AM shift opens them at
--     10 PM the night before), and close 2 hours after the last shift ends. An event with no shifts keeps its
--     calendar days.
--   * station_roster(): a Coordinator's contact details follow that window (and still only for shifts that haven't
--     ended, EV21). Hosts, co-hosts and Volunteer Leads unchanged. Otherwise as 20270304000000_volunteer_event_day.sql.
--   * Marking stays on the event-day window (event_day_window / is_event_day: 3 hours before the first shift), as
--     before: set_volunteer_status() is unchanged.
-- Safe to run twice.
-- =============================================================================

create or replace function public.event_phone_window(ev uuid)
returns table (opens timestamptz, closes timestamptz)
language sql stable security definer set search_path = public
as $$
  select least((e.starts_on::timestamp) at time zone e.timezone,
               coalesce(min(s.starts_at) - interval '3 hours', (e.starts_on::timestamp) at time zone e.timezone)),
         coalesce(max(s.ends_at) + interval '2 hours', ((e.ends_on + 1)::timestamp) at time zone e.timezone)
    from events e
    left join shifts s on s.event_id = e.id
   where e.id = ev
   group by e.id, e.starts_on, e.ends_on, e.timezone;
$$;

create or replace function public.is_phone_window_at(ev uuid, at timestamptz)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.event_phone_window(ev) w where at >= w.opens and at < w.closes);
$$;

create or replace function public.is_phone_window(ev uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.is_phone_window_at(ev, now());
$$;

revoke execute on function public.event_phone_window(uuid), public.is_phone_window_at(uuid, timestamptz),
                           public.is_phone_window(uuid) from public, anon;
grant execute on function public.event_phone_window(uuid), public.is_phone_window_at(uuid, timestamptz),
                          public.is_phone_window(uuid) to authenticated, service_role;

-- station_roster: the Coordinator's numbers follow the phone window. Same columns as 20270304000000, so it's replaced
-- in place.
create or replace function public.station_roster(p_station_id uuid)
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
    show_pii := public.is_phone_window(ev_id);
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
