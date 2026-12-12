-- =============================================================================
-- Volunteer event day: fixes from the built-page check (owner decision EV36, 2026-12-12;
-- docs/design-reviews/2026-12-12-volunteer-event-day-built-check.md; issue 394).
--
--   * shift_phones_open() (M1): one shift's numbers, from the start of that shift's calendar day in the event's time
--     zone (or 3 hours before it starts, if that's earlier) until 2 hours after it ends. EV29, applied shift by shift,
--     so Saturday's numbers stay hidden on Friday and an early setup shift opens only its own day.
--   * event_phone_window(): opens with the first shift's numbers (the same rule), closes 2 hours after the last shift.
--     The page's before / day / after. Otherwise as 20270305000000_volunteer_phone_window.sql.
--   * station_roster(): a Coordinator's numbers shift by shift (M1), still only for shifts that haven't ended; an
--     under-18's email is only an adult's, never their own (B1). Hosts, co-hosts and Volunteer Leads unchanged.
--     Otherwise as 20270305000000_volunteer_phone_window.sql.
--   * set_volunteer_status(): when the person is already so, it says whether the caller made that change ("mine") or
--     who did ("by"), so a retry keeps its Undo and two people marking the same person don't (B2). Otherwise as
--     20270304000000_volunteer_event_day.sql.
-- Safe to run twice.
-- =============================================================================

-- ---------------------------------------------------------------------------------------------------------------
-- 1. Phone numbers shift by shift (M1)
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.shift_phones_open(p_starts timestamptz, p_ends timestamptz, p_tz text, p_at timestamptz)
returns boolean
language sql stable set search_path = public
as $$
  select p_at >= least(((p_starts at time zone p_tz)::date::timestamp) at time zone p_tz, p_starts - interval '3 hours')
     and p_at < p_ends + interval '2 hours';
$$;

create or replace function public.event_phone_window(ev uuid)
returns table (opens timestamptz, closes timestamptz)
language sql stable security definer set search_path = public
as $$
  select coalesce(min(least(((s.starts_at at time zone e.timezone)::date::timestamp) at time zone e.timezone,
                            s.starts_at - interval '3 hours')),
                  (e.starts_on::timestamp) at time zone e.timezone),
         coalesce(max(s.ends_at) + interval '2 hours', ((e.ends_on + 1)::timestamp) at time zone e.timezone)
    from events e
    left join shifts s on s.event_id = e.id
   where e.id = ev
   group by e.id, e.starts_on, e.ends_on, e.timezone;
$$;

revoke execute on function public.shift_phones_open(timestamptz, timestamptz, text, timestamptz), public.event_phone_window(uuid) from public, anon;
grant execute on function public.shift_phones_open(timestamptz, timestamptz, text, timestamptz), public.event_phone_window(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 2. station_roster: numbers shift by shift (M1), and an under-18's email only an adult's (B1). Same columns, so it's
-- replaced in place.
-- ---------------------------------------------------------------------------------------------------------------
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
  ev_tz       text;
  manager     boolean;
  show_pii    boolean;
begin
  select st.event_id, e.timezone into ev_id, ev_tz from stations st join events e on e.id = st.event_id where st.id = p_station_id;
  if ev_id is null then
    raise exception 'Station not found' using errcode = 'P0001';
  end if;

  manager := public.can_manage_volunteers(ev_id);
  if manager then
    show_pii := true;
  elsif public.leads_station(p_station_id) then
    -- Shift by shift, below (M1).
    show_pii := true;
  else
    raise exception 'Access denied' using errcode = '42501';
  end if;

  return query
    with r as (
      select va.id as aid, s.id as sid, s.title, s.starts_at as s_start, s.ends_at as s_end, v.full_name as vname,
             v.email as v_email, v.contact_email, v.phone as v_phone, va.checked_in_at as cin, v.minor as vminor,
             c.full_name as c_name, c.phone as c_phone, c.email as c_email, v.guardian_name, v.guardian_phone, v.imported as vimported,
             v.walk_up as vwalk_up, v.id as vid, va.no_show_at as nsa, va.status_changed_at as sca,
             -- A Coordinator: each shift from the start of its own day (or 3 hours before it, if earlier) until it
             -- ends (EV21, EV29 applied shift by shift, M1).
             show_pii and (manager or (s.ends_at > now() and public.shift_phones_open(s.starts_at, s.ends_at, ev_tz, now()))) as pii
        from shifts s
        join volunteer_assignments va on va.shift_id = s.id
        join volunteers v on v.id = va.volunteer_id
        left join volunteers c on c.id = v.contact_id
       where s.station_id = p_station_id
    )
    select r.aid, r.sid, r.title, r.s_start, r.s_end, r.vname,
           -- An under-18: only an adult's address (whoever signed them up, or where their emails go), never their own
           -- (B1). Null when there's none.
           case when r.pii and not r.vminor then coalesce(r.v_email, r.contact_email)::text
                when r.pii and r.vminor then coalesce(r.c_email, r.contact_email)::text end,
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
-- 3. set_volunteer_status: already so, by whom (B2). p_to and p_expect: 'here', 'no_show', or 'waiting'. Returns
-- { status, at, mine } and, when someone else made the change, { by }: their name.
-- ---------------------------------------------------------------------------------------------------------------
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
  -- Already so: nothing changes. Say whether the caller made that change (a retry after a slow answer keeps its Undo)
  -- or someone else did (two people marking the same person: the page says who, with no Undo).
  if cur = p_to then
    if a.status_changed_by is null or a.status_changed_by = auth.uid() then
      return jsonb_build_object('status', cur, 'at', a.status_changed_at, 'mine', true);
    end if;
    select nullif(full_name, '') into who from profiles where id = a.status_changed_by;
    return jsonb_build_object('status', cur, 'at', a.status_changed_at, 'mine', false, 'by', coalesce(who, 'Someone else'));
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
