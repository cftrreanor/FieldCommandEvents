-- Canceling an event, and "Cancel or get a refund" (docs/design-decisions/2026-12-31-refund-list.md). Run after
-- 20270322000000_event_canceled_status.sql. Safe to run twice.
--   1. An event's canceled status: only cancel_event() sets it, and it's final
--   2. Nobody signs up for, or is checked in to, a canceled event
--   3. Who hears about it, and the emails that wait to go out
--   4. Canceling an event
--   5. What comes back now: a canceled event doesn't count as using a month, a year, or a pass
--   6. Several refunds in one step, and the reminder to finish one
--   7. People's details, deleted on the usual schedule from the day it's canceled

-- 1. The status -------------------------------------------------------------------------------------------------------
alter table public.events add column if not exists canceled_at timestamptz;
alter table public.events add column if not exists canceled_by uuid references public.profiles (id) on delete set null;
-- A draft that was published before can be canceled as it is.
alter table public.events drop constraint if exists events_live_has_times_and_place;
alter table public.events add constraint events_live_has_times_and_place
  check (status in ('draft', 'canceled') or (window_start is not null and window_end is not null and venue_address is not null));
alter table public.events drop constraint if exists events_volunteer_needs_check;
alter table public.events add constraint events_volunteer_needs_check
  check (event_type <> 'volunteer' or status in ('draft', 'canceled') or uses_shifts or uses_items);
alter table public.events drop constraint if exists events_canceled_has_day;
alter table public.events add constraint events_canceled_has_day check ((status = 'canceled') = (canceled_at is not null));

-- The last day an event's people are kept from: the day it was canceled, or its last day.
create or replace function public.event_last_day(e public.events)
returns date
language sql stable set search_path = public
as $$
  select case when e.status = 'canceled' then least(e.ends_on, (e.canceled_at at time zone e.timezone)::date) else e.ends_on end;
$$;
revoke execute on function public.event_last_day(public.events) from public, anon, authenticated;
grant execute on function public.event_last_day(public.events) to service_role;

-- When an event was canceled: kept after the event is deleted, so its month, year, or pass can still be refunded (RL2).
alter table public.event_publishes add column if not exists canceled_at timestamptz;

-- Canceled is final, for everyone. Named to run before the events' other rules.
create or replace function public.events_cancel_guard()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  ours boolean := coalesce(current_setting('app.cancel_event', true), '') = 'on';
  -- Filled in or emptied by the database itself (someone's account is deleted), or a page that lists events.
  loose constant text[] := array['created_by', 'canceled_by', 'room_schedule_saved_by', 'schedule_updated_at', 'on_org_page', 'org_page_needs_review'];
begin
  if tg_op = 'DELETE' then
    -- The emails need the event's name and day.
    if auth.uid() is not null and exists (select 1 from event_cancel_emails m where m.event_id = old.id and m.status in ('waiting', 'sending') and m.created_at > now() - interval '1 hour') then
      raise exception 'We''re still emailing people that this event is canceled. Try again in a few minutes.' using errcode = 'P0001';
    end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    if new.status = 'canceled' or new.canceled_at is not null then
      raise exception 'A new event can''t start out canceled.' using errcode = 'P0001';
    end if;
    return new;
  end if;
  if old.status = 'canceled' then
    if new.status is distinct from old.status or new.canceled_at is distinct from old.canceled_at
       or (coalesce(current_setting('role', true), '') in ('anon', 'authenticated', 'service_role') and to_jsonb(new) - loose is distinct from to_jsonb(old) - loose) then
      raise exception 'This event is canceled, so it can''t be changed. Duplicate it to run it again.' using errcode = 'P0001';
    end if;
    return new;
  end if;
  if not ours and (new.status = 'canceled' or new.canceled_at is not null or new.canceled_by is not null) then
    raise exception 'Use Cancel event to cancel an event.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function public.events_cancel_guard() from public, anon, authenticated;
drop trigger if exists a_events_cancel_guard on public.events;
create trigger a_events_cancel_guard before insert or update or delete on public.events
  for each row execute function public.events_cancel_guard();

-- 2. Sign-ups and check-in stop ----------------------------------------------------------------------------------------
-- Removing people stays possible (the daily clean-up does). The event is read with a lock, so a sign-up being saved
-- while it's canceled waits, then hears that it's canceled.
create or replace function public.refuse_canceled_event()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  ev uuid;
  st text;
begin
  if tg_table_name = 'volunteer_assignments' then
    select event_id into ev from volunteers where id = new.volunteer_id;
  else
    ev := new.event_id;
  end if;
  select status::text into st from events where id = ev for key share;
  if st = 'canceled' then
    raise exception 'This event was canceled.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function public.refuse_canceled_event() from public, anon, authenticated;
do $$
declare t text;
begin
  foreach t in array array['volunteers', 'volunteer_assignments', 'item_signups', 'bands', 'pending_band_registrations', 'parent_registrations',
                           'parent_registration_adults', 'conference_bookings', 'fair_booths', 'event_staff', 'station_leads', 'invitations',
                           'announcements', 'kiosk_runs'] loop
    execute format('drop trigger if exists a_refuse_canceled_event on public.%I', t);
    execute format('create trigger a_refuse_canceled_event before insert on public.%I for each row execute function public.refuse_canceled_event()', t);
  end loop;
end $$;
drop trigger if exists a_refuse_canceled_event_change on public.volunteer_assignments;
create trigger a_refuse_canceled_event_change before update of checked_in_at, no_show_at, shift_id on public.volunteer_assignments
  for each row execute function public.refuse_canceled_event();
drop trigger if exists a_refuse_canceled_event_change on public.parent_registration_adults;
create trigger a_refuse_canceled_event_change before update of checked_in_at, sent_to_office_at on public.parent_registration_adults
  for each row execute function public.refuse_canceled_event();
drop trigger if exists a_refuse_canceled_event_change on public.conference_bookings;
create trigger a_refuse_canceled_event_change before update of starts_at, meeting_mode, outcome on public.conference_bookings
  for each row execute function public.refuse_canceled_event();

-- 3. Who hears about it --------------------------------------------------------------------------------------------------
-- Each cancel: who asked for it (a repeat of the same request changes nothing), and what they chose.
create table if not exists public.event_cancellations (
  event_id     uuid primary key references public.events (id) on delete cascade,
  request      uuid not null,
  emailed      boolean not null,
  note         text check (note is null or char_length(note) <= 1000),
  created_at   timestamptz not null default now()
);

-- One row per email, made with the cancel. worded: says it's canceled (kind decides the words). calendar: the short one
-- that only takes an invite off. Everything needed is copied here, since people's details may be deleted before a retry.
create table if not exists public.event_cancel_emails (
  id           uuid primary key default gen_random_uuid(),
  event_id     uuid not null references public.events (id) on delete cascade,
  kind         text not null check (kind in ('volunteer', 'director', 'family', 'booking', 'team', 'calendar')),
  to_email     text not null,
  greet_name   text,
  -- What they had: shifts, items, bands, or meetings.
  details      jsonb not null default '[]'::jsonb,
  -- The calendar event this email takes off: uid, sequence, name, and starts and ends, or day.
  invite       jsonb,
  status       text not null default 'waiting' check (status in ('waiting', 'sending', 'sent', 'failed', 'gave_up')),
  tries        integer not null default 0,
  error        text,
  created_at   timestamptz not null default now(),
  claimed_at   timestamptz,
  sent_at      timestamptz
);
create index if not exists event_cancel_emails_event on public.event_cancel_emails (event_id);
create index if not exists event_cancel_emails_waiting on public.event_cancel_emails (created_at) where status in ('waiting', 'sending', 'failed');

-- "Your refund isn't done yet" (RL5): an event was canceled to get a refund, and the refund is still to come.
create table if not exists public.billing_refund_starts (
  organization_id  uuid primary key references public.organizations (id) on delete cascade,
  target           text not null check (target in ('package', 'pass')),
  event_pass_id    uuid references public.event_passes (id) on delete cascade,
  event_name       text not null,
  created_at       timestamptz not null default now()
);

-- Refunds asked for in one step: the same request again gets the first answer.
create table if not exists public.billing_cancel_requests (
  request          uuid primary key,
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  result           jsonb not null,
  created_at       timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['event_cancellations', 'event_cancel_emails', 'billing_refund_starts', 'billing_cancel_requests'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;

-- Everyone who signed up, and how they're reached: their own email, the one they were signed up with, or the person who
-- signed them up. invite_to: where their calendar invites went (never to the person who signed them up).
create or replace function public.event_cancel_volunteers(p_event uuid)
returns table (id uuid, full_name text, to_email text, greet_name text, invite_to text)
language sql stable security definer set search_path = public
as $$
  select v.id, v.full_name, lower(coalesce(v.email, v.contact_email, c.email, c.contact_email)::text),
         case when v.email is not null then v.full_name when v.contact_email is not null then v.guardian_name else c.full_name end,
         lower(coalesce(v.email, v.contact_email)::text)
    from volunteers v left join volunteers c on c.id = v.contact_id
   where v.event_id = p_event
     and (exists (select 1 from volunteer_assignments a where a.volunteer_id = v.id) or exists (select 1 from item_signups i where i.volunteer_id = v.id));
$$;
revoke execute on function public.event_cancel_volunteers(uuid) from public, anon, authenticated;

-- The people who run it with you. They're always told (RL7).
create or replace function public.event_cancel_team(p_event uuid, p_user uuid)
returns table (user_id uuid, full_name text, email text, role text)
language sql stable security definer set search_path = public
as $$
  select distinct on (x.user_id) x.user_id, p.full_name, lower(p.email::text), x.role
    from (select m.user_id, case m.role::text when 'owner' then 'host' else 'co_host' end as role, case m.role::text when 'owner' then 0 else 1 end as n
            from organization_members m join events e on e.organization_id = m.organization_id where e.id = p_event
          union all
          select s.user_id, case s.role::text when 'co_host' then 'co_host' when 'volunteer_director' then 'lead' else 'coordinator' end,
                 case s.role::text when 'co_host' then 1 when 'volunteer_director' then 2 else 3 end
            from event_staff s where s.event_id = p_event
          union all
          select l.user_id, 'coordinator', 3 from station_leads l where l.event_id = p_event) x
    join profiles p on p.id = x.user_id
   where x.user_id is distinct from p_user and p.email is not null
   order by x.user_id, x.n;
$$;
revoke execute on function public.event_cancel_team(uuid, uuid) from public, anon, authenticated;

-- Hosts and Co-hosts of the event.
create or replace function public.can_cancel_event(p_event uuid, p_user uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from events e join organization_members m on m.organization_id = e.organization_id where e.id = p_event and m.user_id = p_user)
      or exists (select 1 from event_staff s where s.event_id = p_event and s.user_id = p_user and s.role = 'co_host');
$$;
revoke execute on function public.can_cancel_event(uuid, uuid) from public, anon, authenticated;

-- What the window says before anyone agrees: who signed up, who can't be emailed, and who's always told.
--   no  why it can't be canceled: draft (never published: delete it), started, or canceled
create or replace function public.event_cancel_preview(p_event uuid, p_user uuid)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  ev events;
  v_no text;
begin
  select * into ev from events where id = p_event;
  if ev.id is null or not public.can_cancel_event(p_event, p_user) then
    return null;
  end if;
  v_no := case when ev.status = 'canceled' then 'canceled'
               when ev.status <> 'published' and not exists (select 1 from event_publishes where event_id = ev.id) then 'draft'
               when ev.starts_on <= (public.billing_now(ev.organization_id) at time zone ev.timezone)::date then 'started' end;
  return jsonb_build_object('id', ev.id, 'name', ev.name, 'type', ev.event_type, 'starts_on', ev.starts_on, 'ends_on', ev.ends_on, 'live', ev.status = 'published', 'no', v_no,
    'volunteers', (select jsonb_build_object('people', count(*), 'reached', count(to_email),
        'invited', count(invite_to), 'no_email', coalesce(jsonb_agg(full_name order by full_name) filter (where to_email is null), '[]'::jsonb)) from event_cancel_volunteers(p_event)),
    'bands', (select jsonb_build_object('people', count(*), 'reached', count(distinct lower(nullif(head_director_email::text, '')))) from bands where event_id = p_event and scratched_at is null),
    'families', (select jsonb_build_object('people', count(*), 'reached', count(nullif(email::text, ''))) from parent_registrations where event_id = p_event),
    'bookings', (select jsonb_build_object('people', count(*), 'reached', (select count(distinct lower(p ->> 'email')) from conference_bookings b, jsonb_array_elements(b.parents) p where b.event_id = p_event and coalesce(p ->> 'email', '') <> ''))
                   from conference_bookings where event_id = p_event),
    'booths', (select count(*) from fair_booths where event_id = p_event),
    'team', (select coalesce(jsonb_agg(jsonb_build_object('name', t.full_name, 'role', t.role) order by array_position(array['host', 'co_host', 'lead', 'coordinator'], t.role), t.full_name), '[]'::jsonb) from event_cancel_team(p_event, p_user) t));
end;
$$;
revoke execute on function public.event_cancel_preview(uuid, uuid) from public, anon, authenticated;
grant execute on function public.event_cancel_preview(uuid, uuid) to service_role;

-- 4. Canceling an event ------------------------------------------------------------------------------------------------------
-- One worded email for each address, which takes the first calendar invite off; any others get a short calendar email.
create or replace function public.event_cancel_queue(p_event uuid, p_kind text, p_to text, p_greet text, p_details jsonb, p_invites jsonb, p_worded boolean)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  i jsonb;
  first_one boolean := p_worded;
begin
  if p_worded then
    insert into event_cancel_emails (event_id, kind, to_email, greet_name, details, invite)
    values (p_event, p_kind, p_to, nullif(split_part(btrim(coalesce(p_greet, '')), ' ', 1), ''), coalesce(p_details, '[]'::jsonb), p_invites -> 0);
  end if;
  for i in select x from jsonb_array_elements(coalesce(p_invites, '[]'::jsonb)) x loop
    if first_one then
      first_one := false;
      continue;
    end if;
    insert into event_cancel_emails (event_id, kind, to_email, greet_name, invite)
    values (p_event, 'calendar', p_to, nullif(split_part(btrim(coalesce(p_greet, '')), ' ', 1), ''), i);
  end loop;
end;
$$;
revoke execute on function public.event_cancel_queue(uuid, text, text, text, jsonb, jsonb, boolean) from public, anon, authenticated;

-- The only way an event is canceled. Hosts and Co-hosts, after it was published, before its first day.
--   p_host_emails  who has the bookings on their own calendar (Notifications decides, so the server works it out)
--   p_refund       {"target": "package"} or {"target": "pass", "pass": id} when it's canceled from the refund list
create or replace function public.cancel_event(p_event uuid, p_user uuid, p_email boolean, p_note text, p_request uuid, p_host_emails text[] default '{}', p_refund jsonb default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  ev events;
  c event_cancellations;
  r record;
  v_seq integer := greatest(0, floor(extract(epoch from now() - timestamptz '2026-12-01 00:00+00')))::int;
  v_minutes integer;
  v_google boolean;
begin
  if not public.can_cancel_event(p_event, p_user) then
    raise exception 'Only the event''s hosts can cancel it' using errcode = '42501';
  end if;
  select * into ev from events where id = p_event for update;
  if ev.status = 'canceled' then
    select * into c from event_cancellations where event_id = p_event;
    return jsonb_build_object('event', ev.id, 'name', ev.name, 'again', true, 'emailed', coalesce(c.emailed, false));
  end if;
  if ev.status <> 'published' and not exists (select 1 from event_publishes where event_id = ev.id) then
    raise exception 'This event was never published, so there''s nothing to cancel. You can delete it instead' using errcode = 'P0001';
  end if;
  if ev.starts_on <= (public.billing_now(ev.organization_id) at time zone ev.timezone)::date then
    raise exception 'This event has started, so it can''t be canceled' using errcode = 'P0001';
  end if;

  insert into event_cancellations (event_id, request, emailed, note)
  values (p_event, coalesce(p_request, gen_random_uuid()), coalesce(p_email, false), case when p_email then nullif(left(btrim(coalesce(p_note, '')), 1000), '') end);

  -- Volunteers: their shifts, and one all-day invite for everything they're bringing.
  for r in
    with who as (select * from public.event_cancel_volunteers(p_event) where to_email is not null),
    sh as (
      select w.id, a.id as a_id, a.calendar_sequence, s.starts_at, s.ends_at, st.name as job,
             case when lower(btrim(s.title)) = lower(btrim(st.name)) or btrim(coalesce(s.title, '')) = '' then st.name else st.name || ': ' || s.title end as shift
        from who w join volunteer_assignments a on a.volunteer_id = w.id join shifts s on s.id = a.shift_id join stations st on st.id = s.station_id),
    it as (select w.id, jsonb_agg(si.name order by i.created_at) as names from who w join item_signups i on i.volunteer_id = w.id join station_items si on si.id = i.item_id group by w.id)
    select w.to_email, (array_agg(w.greet_name order by (w.invite_to is not null) desc, w.full_name))[1] as greet,
           jsonb_agg(jsonb_build_object('who', w.full_name,
             'shifts', (select coalesce(jsonb_agg(jsonb_build_object('name', sh.shift, 'starts', sh.starts_at, 'ends', sh.ends_at) order by sh.starts_at), '[]'::jsonb) from sh where sh.id = w.id),
             'items', coalesce((select it.names from it where it.id = w.id), '[]'::jsonb)) order by w.full_name) as details,
           (select jsonb_agg(x.inv) from (
              select jsonb_build_object('uid', sh.a_id || '@fieldcommandevents.com', 'sequence', sh.calendar_sequence + 1, 'title', 'Volunteer: ' || sh.job || ' (' || ev.name || ')',
                       'name', w2.full_name, 'starts', sh.starts_at, 'ends', sh.ends_at) as inv
                from who w2 join sh on sh.id = w2.id where w2.to_email = w.to_email and w2.invite_to is not null
              union all
              select jsonb_build_object('uid', 'items-' || w2.id || '-' || p_event || '@fieldcommandevents.com', 'sequence', v_seq, 'title', null, 'items', it.names, 'name', w2.full_name, 'day', ev.starts_on)
                from who w2 join it on it.id = w2.id where w2.to_email = w.to_email and w2.invite_to is not null) x) as invites
      from who w group by w.to_email
  loop
    perform public.event_cancel_queue(p_event, 'volunteer', r.to_email, r.greet, r.details, r.invites, p_email);
  end loop;

  -- Directors: both addresses on a registration. We never emailed them an invite.
  if p_email then
    for r in
      select lower(x.email) as email, (array_agg(x.name) filter (where x.name is not null))[1] as greet,
             jsonb_agg(distinct jsonb_build_object('who', coalesce(nullif(b.band_name, ''), b.school_name))) as details
        from bands b cross join lateral (values (b.head_director_email::text, b.head_director_name), (b.contact_email::text, null)) x (email, name)
       where b.event_id = p_event and b.scratched_at is null and coalesce(x.email, '') <> ''
       group by lower(x.email)
    loop
      perform public.event_cancel_queue(p_event, 'director', r.email, r.greet, r.details, null, true);
    end loop;
  end if;

  -- Families coming to visit.
  for r in select * from parent_registrations where event_id = p_event and coalesce(email::text, '') <> '' loop
    perform public.event_cancel_queue(p_event, 'family', lower(r.email::text), r.parent_name, '[]'::jsonb,
      jsonb_build_array(jsonb_build_object('uid', 'parent-' || r.id || '@fieldcommandevents.com', 'sequence', r.calendar_sequence + 1, 'title', ev.name, 'name', r.parent_name,
        'starts', ev.window_start, 'ends', ev.window_end)), p_email);
  end loop;

  -- Booked meetings: each parent, and the meeting on the hosts' own calendars (a Google Meet one is Google's to remove).
  select s.meeting_minutes, s.video_join = 'google' into v_minutes, v_google from conference_settings s where s.event_id = p_event;
  for r in
    select lower(p ->> 'email') as email, (array_agg(p ->> 'name'))[1] as greet,
           jsonb_agg(jsonb_build_object('who', b.child_name, 'starts', b.starts_at, 'ends', b.starts_at + make_interval(mins => coalesce(v_minutes, 15))) order by b.starts_at) as details,
           jsonb_agg(jsonb_build_object('uid', 'conference-' || b.id || '@fieldcommandevents.com', 'sequence', b.calendar_sequence + 1, 'title', ev.name, 'name', p ->> 'name',
             'starts', b.starts_at, 'ends', b.starts_at + make_interval(mins => coalesce(v_minutes, 15))) order by b.starts_at) as invites
      from conference_bookings b cross join lateral jsonb_array_elements(b.parents) p
     where b.event_id = p_event and coalesce(p ->> 'email', '') <> ''
     group by lower(p ->> 'email')
  loop
    perform public.event_cancel_queue(p_event, 'booking', r.email, r.greet, r.details, r.invites, p_email);
  end loop;
  for r in
    select lower(h.email) as email,
           jsonb_agg(jsonb_build_object('uid', 'conference-' || b.id || '-teacher@fieldcommandevents.com', 'sequence', b.calendar_sequence + 1, 'title', ev.name, 'name', lower(h.email),
             'starts', b.starts_at, 'ends', b.starts_at + make_interval(mins => coalesce(v_minutes, 15))) order by b.starts_at) as invites
      from conference_bookings b cross join (select distinct lower(x) as email from unnest(coalesce(p_host_emails, '{}')) x where x <> '') h
     where b.event_id = p_event and not (coalesce(v_google, false) and b.meeting_mode = 'video')
     group by lower(h.email)
  loop
    perform public.event_cancel_queue(p_event, 'calendar', r.email, null, null, r.invites, false);
  end loop;

  -- The team, always.
  for r in select * from public.event_cancel_team(p_event, p_user) loop
    perform public.event_cancel_queue(p_event, 'team', r.email, r.full_name, jsonb_build_array(jsonb_build_object('role', r.role)), null, true);
  end loop;

  -- A kiosk that's running stops, and the Zoom and Meet meetings we made are removed.
  update kiosk_runs set ended_at = now(), ended_how = 'organizer', ended_by = p_user where event_id = p_event and ended_at is null;
  delete from video_meetings where event_id = p_event and meeting_id is null;
  update video_meetings set state = 'remove', booking_id = null, tries = 0, next_try_at = now(), updated_at = now()
   where event_id = p_event and state not in ('remove', 'removing');

  perform set_config('app.cancel_event', 'on', true);
  update events
     set status = 'canceled', canceled_at = now(), canceled_by = p_user, volunteer_signup_open = false, volunteer_signup_opens_on = null,
         band_registration_open = false, parent_registration_open = false, parent_walk_ins_allowed = false
   where id = p_event;
  perform set_config('app.cancel_event', 'off', true);
  update event_publishes set canceled_at = public.billing_now(ev.organization_id) where event_id = p_event;

  -- Only the Account Host gets a refund, so only they're reminded to finish one.
  if p_refund ->> 'target' in ('package', 'pass') and exists (select 1 from organization_members where organization_id = ev.organization_id and user_id = p_user and role = 'owner') then
    insert into billing_refund_starts (organization_id, target, event_pass_id, event_name)
    values (ev.organization_id, p_refund ->> 'target',
            case when p_refund ->> 'target' = 'pass' then (select id from event_passes where id = (p_refund ->> 'pass')::uuid and organization_id = ev.organization_id) end, ev.name)
    on conflict (organization_id) do update set target = excluded.target, event_pass_id = excluded.event_pass_id, event_name = excluded.event_name, created_at = now();
  end if;
  insert into admin_log (admin_id, action, organization_id, details)
  values (null, 'event_canceled', ev.organization_id, jsonb_build_object('event_id', ev.id, 'name', ev.name, 'starts_on', ev.starts_on, 'emailed', coalesce(p_email, false)));
  return jsonb_build_object('event', ev.id, 'name', ev.name, 'again', false, 'emailed', coalesce(p_email, false));
end;
$$;
revoke execute on function public.cancel_event(uuid, uuid, boolean, text, uuid, text[], jsonb) from public, anon, authenticated;
grant execute on function public.cancel_event(uuid, uuid, boolean, text, uuid, text[], jsonb) to service_role;

-- The sender's claim: one event's waiting emails, or (no event) the regular run's: failed ones, ones that stopped partway,
-- and ones left waiting, up to 3 tries each. Every row is claimed once.
create or replace function public.claim_event_cancel_emails(p_event uuid default null, p_limit integer default 50, p_before timestamptz default null)
returns setof public.event_cancel_emails
language sql security definer set search_path = public
as $$
  update event_cancel_emails e
     set status = 'sending', claimed_at = now(), tries = e.tries + 1, error = null
   where e.id in (
     select x.id from event_cancel_emails x
      where case when p_event is not null then x.event_id = p_event and x.status = 'waiting'
                 else x.tries < 3
                      and (p_before is null or x.claimed_at is null or x.claimed_at < p_before)
                      and ((x.status = 'failed' and x.claimed_at < now() - interval '10 minutes')
                           or (x.status = 'sending' and x.claimed_at < now() - interval '10 minutes')
                           or (x.status = 'waiting' and x.created_at < now() - interval '2 minutes')) end
      -- What tells people first, then calendars.
      order by (x.kind = 'calendar'), x.created_at
      limit greatest(1, least(coalesce(p_limit, 50), 500))
      for update skip locked)
  returning e.*;
$$;
revoke execute on function public.claim_event_cancel_emails(uuid, integer, timestamptz) from public, anon, authenticated;
grant execute on function public.claim_event_cancel_emails(uuid, integer, timestamptz) to service_role;

create or replace function public.give_up_event_cancel_emails()
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  n integer;
begin
  with g as (
    update event_cancel_emails e set status = 'gave_up'
     where e.tries >= 3 and (e.status = 'failed' or (e.status = 'sending' and e.claimed_at < now() - interval '10 minutes'))
    returning e.event_id
  ), per as (select g.event_id, count(*)::int as n from g group by g.event_id
  ), logged as (
    insert into admin_log (admin_id, action, organization_id, details)
    select null, 'event_cancel_emails_gave_up', ev.organization_id, jsonb_build_object('event_id', ev.id, 'name', ev.name, 'count', per.n)
      from per join events ev on ev.id = per.event_id
    returning 1
  )
  select coalesce(sum(per.n), 0)::int into n from per;
  return n;
end;
$$;
revoke execute on function public.give_up_event_cancel_emails() from public, anon, authenticated;
grant execute on function public.give_up_event_cancel_emails() to service_role;

-- 5. What comes back ---------------------------------------------------------------------------------------------------------
-- billing_refund_offer's rules (20270321000000), with an event that was canceled left out: it used nothing (RL2).
--   p_without    also leave these events out, as if they were canceled
--   p_next_too   the year paid ahead comes off in the same step
create or replace function public.billing_refund_without(p_org uuid, p_target text, p_pass uuid, p_without uuid[], p_next_too boolean)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  s billing_subscriptions;
  n billing_next;
  ep event_passes;
  free plan_tiers;
  today date := public.billing_today(p_org);
  tz text := coalesce((select default_timezone from organizations where id = p_org), 'America/Chicago');
  pays uuid[];
  v_kind text;
  v_rule text;
  v_months integer;
  v_want integer := 0;
  v_cents integer := 0;
  v_tax integer := 0;
  v_ends date;
  v_from date;
  v_published jsonb;
  v_to_come jsonb;
  v_last billing_payments;
begin
  if p_target = 'pass' then
    v_kind := 'pass';
    select * into ep from event_passes where id = p_pass and organization_id = p_org;
    if ep.id is null or exists (select 1 from event_publishes u where u.event_pass_id = ep.id and u.canceled_at is null and not u.event_id = any (p_without))
       or exists (select 1 from events where id = ep.event_id and status = 'published' and not id = any (p_without)) then
      return null;
    end if;
    select array_agg(id) into pays from billing_payments where event_pass_id = ep.id;
    v_rule := 'full';
  elsif p_target = 'next' then
    v_kind := 'next';
    select array_agg(o.payment_id) into pays from billing_next x join billing_orders o on o.id = x.order_id
     where x.organization_id = p_org and x.how = 'paid' and x.starts_on > today and o.payment_id is not null;
    v_rule := 'full';
  elsif p_target = 'package' then
    select * into s from billing_subscriptions where organization_id = p_org and status in ('active', 'past_due');
    select * into n from billing_next where organization_id = p_org;
    -- What follows it comes off first (a year paid ahead can come off in the same step: p_next_too).
    if s.id is null or n.how = 'saved_card' or (n.how = 'paid' and not p_next_too) then
      return null;
    end if;
    if s.status = 'past_due' then
      -- Canceled already: it's on its way out.
      if s.unpaid_canceled_at is not null then
        return null;
      end if;
      -- The rest of the 14 days stays (owner, 2026-12-30).
      return jsonb_build_object('kind', 'unpaid', 'subscription', s.id, 'rule', null, 'cents', 0, 'tax', 0, 'ends_on', case when s.grace_until >= today then s.grace_until end);
    end if;
    v_kind := s.billing;
    if s.billing = 'monthly' then
      select covers_from into v_from from billing_payments
       where subscription_id = s.id and item = 'monthly' and status in ('paid', 'partly_refunded') and covers_from is not null
       order by covers_from desc limit 1;
      v_from := coalesce(v_from, (coalesce(s.paid_through, today) + 1 - interval '1 month')::date);
    else
      v_from := s.starts_on;
    end if;
    -- Used: published without a pass since it started (this month, or this year).
    select jsonb_build_object('id', u.event_id, 'name', e.name, 'day', (u.published_at at time zone tz)::date, 'starts_on', e.starts_on) into v_published
      from event_publishes u left join events e on e.id = u.event_id
     where u.organization_id = p_org and u.event_pass_id is null and u.canceled_at is null and not u.event_id = any (p_without)
       and (u.published_at at time zone tz)::date >= v_from
     order by u.published_at limit 1;
    -- Still to come. A year counts only what Free couldn't publish on its own (B10a); a month counts all of them (#18).
    select * into free from plan_tiers where code = 'free';
    with ahead as (
      select e.id, e.name, e.event_type::text as type, e.starts_on, e.ends_on, count(*) over (partition by e.event_type) as same
        from events e
       where e.organization_id = p_org and e.status = 'published' and e.ends_on >= today and not e.id = any (p_without)
         and not exists (select 1 from event_passes p where p.event_id = e.id))
    select jsonb_build_object('id', a.id, 'name', a.name, 'day', a.ends_on, 'starts_on', a.starts_on) into v_to_come from ahead a
     where s.billing = 'monthly' or not a.type = any (free.event_types) or (a.type = any (free.one_at_a_time) and a.same > 1)
     order by a.ends_on desc, a.id limit 1;
    if s.billing = 'monthly' then
      v_ends := s.paid_through;
      if v_published is null and v_to_come is null then
        select array_agg(id) into pays from billing_payments where subscription_id = s.id and covers_from >= v_from;
        v_rule := 'monthly_unused';
      end if;
    else
      select array_agg(id) into pays from billing_payments where subscription_id = s.id;
      if s.starts_on > today or (today <= s.starts_on + 29 and v_published is null) then
        v_rule := 'full';
      else
        v_rule := 'prorated';
        v_months := public.billing_months_left(greatest(today, coalesce((v_to_come ->> 'day')::date + 1, today)), s.paid_through);
        v_want := round(s.price_cents * v_months / 12.0)::int;
        -- With an event still to come it stays on for every month that isn't refunded.
        v_ends := case when v_to_come is not null then (s.paid_through + 1 - make_interval(months => v_months))::date - 1 end;
      end if;
    end if;
  else
    return null;
  end if;
  if v_rule in ('full', 'monthly_unused') then
    select coalesce(sum(p.amount_cents), 0) into v_want from billing_payments p where p.id = any (pays);
  end if;
  select coalesce(sum(x.amount_cents), 0), coalesce(sum(x.tax_cents), 0) into v_cents, v_tax from billing_refund_split(pays, v_want) x;
  if v_cents <= 0 then
    -- Nothing to give back. Monthly still cancels; a year has no more charges to stop, and a pass or next year isn't theirs to return.
    if v_kind <> 'monthly' then
      return null;
    end if;
    v_rule := null;
    v_ends := s.paid_through;
  elsif v_rule = 'monthly_unused' then
    v_ends := null;
  end if;
  select * into v_last from billing_payments p where p.id = any (pays) and p.status in ('paid', 'partly_refunded') order by p.charged_at desc, p.created_at desc limit 1;
  return jsonb_build_object('kind', v_kind, 'subscription', s.id, 'rule', v_rule, 'cents', v_cents, 'tax', v_tax, 'months', v_months,
    'ends_on', v_ends, 'published', v_published, 'to_come', v_to_come, 'month_from', case when v_kind = 'monthly' then v_from end,
    'not_started', v_kind = 'next' or coalesce(s.starts_on > today, false),
    'full_through', case when v_kind = 'yearly' and v_rule = 'full' and s.starts_on <= today then s.starts_on + 29 end,
    'method', v_last.method, 'card_brand', v_last.card_brand, 'card_last4', v_last.card_last4,
    'cards', (select count(distinct (p.method, p.card_last4)) from billing_refund_split(pays, v_want) x join billing_payments p on p.id = x.payment_id));
end;
$$;revoke execute on function public.billing_refund_without(uuid, text, uuid, uuid[], boolean) from public, anon, authenticated;

create or replace function public.billing_refund_offer(p_org uuid, p_target text, p_pass uuid default null)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select public.billing_refund_without(p_org, p_target, p_pass, '{}', false);
$$;
revoke execute on function public.billing_refund_offer(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.billing_refund_offer(uuid, text, uuid) to service_role;

-- One line of "Cancel or get a refund": what comes back today (offer), the most that could (best) if the events in
-- cancel_first are canceled, and what's in the way when nothing can be done about it (blocked: started, or deleted).
create or replace function public.billing_refund_item(p_org uuid, p_target text, p_pass uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  can uuid[];
  need uuid[];
  c uuid;
  o jsonb := public.billing_refund_without(p_org, p_target, p_pass, '{}', true);
  best jsonb;
  b jsonb;
  cents integer;
begin
  select coalesce(array_agg(e.id order by e.starts_on, e.id), '{}') into can
    from events e
   where e.organization_id = p_org and e.status <> 'canceled' and e.starts_on > (public.billing_now(p_org) at time zone e.timezone)::date
     and (e.status = 'published' or exists (select 1 from event_publishes u where u.event_id = e.id))
     and (p_target <> 'pass' or exists (select 1 from event_passes p where p.id = p_pass and p.event_id = e.id)
          or exists (select 1 from event_publishes u where u.event_id = e.id and u.event_pass_id = p_pass));
  best := case when p_target = 'next' or cardinality(can) = 0 then o else public.billing_refund_without(p_org, p_target, p_pass, can, true) end;
  cents := coalesce((best ->> 'cents')::int, 0);
  if cents > coalesce((o ->> 'cents')::int, 0) then
    need := can;
    foreach c in array can loop
      if coalesce((public.billing_refund_without(p_org, p_target, p_pass, array_remove(need, c), true) ->> 'cents')::int, 0) >= cents then
        need := array_remove(need, c);
      end if;
    end loop;
    return jsonb_build_object('offer', o, 'best', best, 'blocked', null,
      'cancel_first', (select jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name, 'starts_on', e.starts_on) order by e.starts_on, e.name) from events e where e.id = any (need)));
  end if;
  if p_target = 'pass' and o is null then
    select jsonb_build_object('name', e.name, 'starts_on', e.starts_on, 'day', (u.published_at at time zone coalesce(e.timezone, 'America/Chicago'))::date, 'why', case when e.id is null then 'deleted' else 'started' end) into b
      from event_publishes u left join events e on e.id = u.event_id where u.event_pass_id = p_pass and u.canceled_at is null order by u.published_at limit 1;
  elsif o ->> 'kind' = 'monthly' and cents = 0 then
    b := coalesce(nullif(best -> 'published', 'null'::jsonb), nullif(best -> 'to_come', 'null'::jsonb));
    b := case when b is not null then b || jsonb_build_object('why', case when b ->> 'name' is null then 'deleted' else 'started' end) end;
  end if;
  return jsonb_build_object('offer', o, 'best', null, 'cancel_first', '[]'::jsonb, 'blocked', b);
end;
$$;
revoke execute on function public.billing_refund_item(uuid, text, uuid) from public, anon, authenticated;

-- Everything the window lists, in one read.
--   next   how what starts next is paid (a year paid ahead comes off with the package)
--   live   published events still to come, which stay live whatever happens to the package
--   started  a refund someone began by canceling an event, and didn't finish
create or replace function public.billing_refund_list(p_org uuid)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'today', public.billing_today(p_org),
    'next_how', (select how from billing_next where organization_id = p_org),
    'package', public.billing_refund_item(p_org, 'package'),
    'next', public.billing_refund_item(p_org, 'next'),
    'passes', (select coalesce(jsonb_agg(public.billing_refund_item(p_org, 'pass', p.id) || jsonb_build_object('pass', p.id, 'type', p.event_type, 'event', e.name, 'starts_on', e.starts_on, 'status', e.status)
                 order by p.purchased_at, p.id), '[]'::jsonb)
               from event_passes p left join events e on e.id = p.event_id
              where p.organization_id = p_org and exists (select 1 from billing_payments b where b.event_pass_id = p.id)),
    'live', (select coalesce(jsonb_agg(jsonb_build_object('name', e.name, 'starts_on', e.starts_on, 'ends_on', e.ends_on) order by e.starts_on, e.name), '[]'::jsonb)
               from events e where e.organization_id = p_org and e.status = 'published' and e.ends_on >= public.billing_today(p_org)),
    'started', (select jsonb_build_object('target', s.target, 'pass', s.event_pass_id, 'event', s.event_name) from billing_refund_starts s where s.organization_id = p_org));
$$;
revoke execute on function public.billing_refund_list(uuid) from public, anon, authenticated;
grant execute on function public.billing_refund_list(uuid) to service_role;

-- 6. Several in one step -------------------------------------------------------------------------------------------------------
-- Everything they checked, or nothing: if any amount changed since the page, all of it is refused. The year paid ahead
-- comes off first, then the package, then passes.
--   p_items  [{"target": "package" | "next" | "pass", "pass": id, "cents": n, "tax": n, "ends_on": day or null}]
create or replace function public.billing_cancel_many(p_org uuid, p_user uuid, p_items jsonb, p_reason text, p_request uuid)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  i jsonb;
  o jsonb;
  done jsonb := '[]'::jsonb;
  v jsonb;
  what jsonb;
begin
  perform 1 from organizations where id = p_org for update;
  if not exists (select 1 from organization_members where organization_id = p_org and user_id = p_user and role = 'owner') then
    raise exception 'Only the Account Host can change the payment' using errcode = '42501';
  end if;
  select result into v from billing_cancel_requests where request = p_request and organization_id = p_org;
  if v is not null then
    return v;
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 50 then
    raise exception 'Check what to cancel, then try again' using errcode = 'P0001';
  end if;
  for i in select x from jsonb_array_elements(p_items) x order by array_position(array['next', 'package', 'pass'], x ->> 'target'), x ->> 'pass' loop
    -- What it was called, for the message after: a refunded pass is gone by then.
    what := case i ->> 'target' when 'pass' then (select jsonb_build_object('type', event_type) from event_passes where id = (i ->> 'pass')::uuid and organization_id = p_org)
                                when 'next' then (select jsonb_build_object('package', package_code) from billing_next where organization_id = p_org)
                                else (select jsonb_build_object('package', package_code, 'billing', billing) from billing_subscriptions where organization_id = p_org and status in ('active', 'past_due', 'canceled') order by created_at desc limit 1) end;
    o := public.billing_cancel(p_org, p_user, i ->> 'target', (i ->> 'pass')::uuid, (i ->> 'cents')::int, (i ->> 'tax')::int, (i ->> 'ends_on')::date, p_reason);
    done := done || jsonb_build_array(jsonb_build_object('target', i ->> 'target', 'pass', i ->> 'pass', 'kind', o ->> 'kind', 'cents', o -> 'cents', 'tax', o -> 'tax', 'ends_on', o -> 'ends_on',
      'method', o -> 'method', 'card_brand', o -> 'card_brand', 'card_last4', o -> 'card_last4', 'cards', o -> 'cards') || coalesce(what, '{}'::jsonb));
  end loop;
  v := jsonb_build_object('items', done);
  insert into billing_cancel_requests (request, organization_id, result) values (coalesce(p_request, gen_random_uuid()), p_org, v);
  delete from billing_refund_starts where organization_id = p_org;
  return v;
end;
$$;
revoke execute on function public.billing_cancel_many(uuid, uuid, jsonb, text, uuid) from public, anon, authenticated;
grant execute on function public.billing_cancel_many(uuid, uuid, jsonb, text, uuid) to service_role;

-- "Cancel your refund" (RL5): the reminder goes, and nothing else changes. The list still offers the refund.
create or replace function public.billing_refund_dismiss(p_org uuid, p_user uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not exists (select 1 from organization_members where organization_id = p_org and user_id = p_user and role = 'owner') then
    raise exception 'Only the Account Host can change the payment' using errcode = '42501';
  end if;
  delete from billing_refund_starts where organization_id = p_org;
end;
$$;
revoke execute on function public.billing_refund_dismiss(uuid, uuid) from public, anon, authenticated;
grant execute on function public.billing_refund_dismiss(uuid, uuid) to service_role;

-- 7. People's details (RL9) ------------------------------------------------------------------------------------------------------
-- Latest version: 20270309000000_cancel_deletes_volunteer.sql. Counted from the cancel day, and the email lists of a
-- canceled event go with its people.
create or replace function public.purge_volunteers()
returns integer
language plpgsql
security definer set search_path = public
as $$
declare
  n int;
  ev record;
begin
  for ev in
    select distinct e.organization_id
      from volunteers v
      join events e on e.id = v.event_id
      join organizations o on o.id = e.organization_id
      join plan_tiers t on t.code = o.package
     where (now() at time zone e.timezone)::date > public.event_last_day(e) + 10
       and t.volunteer_history
  loop
    insert into volunteer_history (organization_id, email, event_id, event_name, event_on, full_name, signed_up, checked_in)
    select ev.organization_id, c.email, c.event_id, c.event_name, c.event_on, c.full_name, c.signed_up, c.checked_in
      from public.volunteer_event_counts(ev.organization_id, 'infinity') c
      join events e on e.id = c.event_id
     where (now() at time zone e.timezone)::date > public.event_last_day(e) + 10
       and c.signed_up > 0
       and exists (select 1 from volunteers v where v.event_id = c.event_id and v.email = c.email and v.history_ok)
       and not exists (select 1 from volunteer_history_removed r
                        where r.organization_id = ev.organization_id and r.email = c.email and r.removed_at >= c.event_on)
    on conflict (organization_id, email, event_id) do nothing;
  end loop;

  perform public.forget_email_log(array(
    select v.email::text from volunteers v join events e on e.id = v.event_id
     where (now() at time zone e.timezone)::date > public.event_last_day(e) + 10 and v.email is not null));

  with gone as (
    delete from volunteers v using events e
     where e.id = v.event_id and (now() at time zone e.timezone)::date > public.event_last_day(e) + 10
    returning 1
  )
  select count(*)::int into n from gone;

  -- The send list for canceled sign-ups holds volunteers' names and emails: it goes when they do.
  delete from signup_change_emails x using events e
   where e.id = x.event_id and (now() at time zone e.timezone)::date > public.event_last_day(e) + 10;
  delete from event_cancel_emails x using events e
   where e.id = x.event_id and (now() at time zone e.timezone)::date > public.event_last_day(e) + 10;
  delete from event_cancel_emails where status = 'sent' and sent_at < now() - interval '7 days';
  delete from signup_change_emails where status = 'sent' and sent_at < now() - interval '7 days';

  delete from volunteer_history h
   where not exists (select 1 from volunteer_history recent
                      where recent.organization_id = h.organization_id and recent.email = h.email
                        and recent.event_on >= current_date - interval '2 years');
  return n;
end;
$$;

-- Latest version: 20270308000000_trust_signals.sql. A canceled visit has no totals to keep.
create or replace function public.purge_parent_registrations()
returns integer
language plpgsql
security definer set search_path = public
as $$
declare
  n int;
begin
  insert into parent_event_totals (event_id, families, adults, children, checked_in, sent_to_office, deleted_at)
  select e.id,
         (select count(*) from parent_registrations r where r.event_id = e.id),
         (select count(*) from parent_registration_adults a where a.event_id = e.id),
         (select coalesce(sum(jsonb_array_length(r.children)), 0) from parent_registrations r where r.event_id = e.id),
         (select count(*) from parent_registration_adults a where a.event_id = e.id and a.sent_to_office_at is null
             and public.parent_check_in_counts(a.checked_in_at, e.timezone, e.starts_on)),
         (select count(*) from parent_registration_adults a where a.event_id = e.id and a.sent_to_office_at is not null),
         now()
    from events e
   where e.event_type::text = 'school_visit' and e.status <> 'canceled'
     and (now() at time zone e.timezone)::date > public.event_last_day(e) + 30
     -- Events whose details went before totals were kept get none (rather than a misleading zero).
     and ((now() at time zone e.timezone)::date <= e.ends_on + 45
          or exists (select 1 from parent_registrations r where r.event_id = e.id))
  on conflict (event_id) do nothing;

  perform public.forget_email_log(array(
    select r.email::text from parent_registrations r join events e on e.id = r.event_id
     where (now() at time zone e.timezone)::date > public.event_last_day(e) + 30));

  with gone as (
    delete from parent_registrations r using events e
     where e.id = r.event_id and (now() at time zone e.timezone)::date > public.event_last_day(e) + 30
    returning 1
  )
  select count(*)::int into n from gone;
  delete from parent_removed_adults x using events e
   where e.id = x.event_id and (now() at time zone e.timezone)::date > public.event_last_day(e) + 30;
  return n;
end;
$$;

-- Latest version: 20270308000000_trust_signals.sql.
create or replace function public.purge_conference_bookings()
returns integer
language plpgsql
security definer set search_path = public
as $$
declare
  due uuid[];
  n int;
begin
  select coalesce(array_agg(b.id), '{}') into due
    from conference_bookings b join events e on e.id = b.event_id
   where (now() at time zone e.timezone)::date > public.event_last_day(e) + 30
      or (exists (select 1 from conference_settings s where s.event_id = e.id and s.schedule = 'weekly')
          and (now() at time zone e.timezone)::date > (b.starts_at at time zone e.timezone)::date + 30);

  perform public.forget_email_log(array(
    select p ->> 'email' from conference_bookings b
      cross join lateral jsonb_array_elements(b.parents) p
     where b.id = any (due)));

  with gone as (
    delete from conference_bookings b where b.id = any (due)
    returning 1
  )
  select count(*)::int into n from gone;
  return n;
end;
$$;

-- The same, from the cancel day.
create or replace function public.purge_band_directors()
returns integer
language plpgsql
security definer set search_path = public
as $$
declare
  n int;
  people uuid[];
  emails text[];
begin
  delete from band_invitations i using events e
   where e.id = i.event_id and (now() at time zone e.timezone)::date > (public.event_last_day(e) + interval '2 years')::date;

  select coalesce(array_agg(distinct x), '{}') into emails
    from bands b
    join events e on e.id = b.event_id
    cross join lateral unnest(array[b.contact_email, b.head_director_email]) x
   where b.details_removed_at is null and x <> ''
     and ((now() at time zone e.timezone)::date > (public.event_last_day(e) + interval '2 years')::date
          or (b.forget_after_event and (now() at time zone e.timezone)::date > public.event_last_day(e) + 30));

  with due as (
    select b.id, b.director_user_id
      from bands b
      join events e on e.id = b.event_id
     where ((now() at time zone e.timezone)::date > (public.event_last_day(e) + interval '2 years')::date
            or (b.forget_after_event and (now() at time zone e.timezone)::date > public.event_last_day(e) + 30))
       and (b.details_removed_at is null or b.meal_note is not null or b.director_user_id is not null)
  ),
  cleared as (
    update bands b
       set school_address = '', contact_email = '', head_director_name = '', head_director_email = '',
           head_director_phone = '', assistant_directors = '{}', contest_day_conflicts = null,
           special_needs = null, meal_note = null, director_user_id = null,
           details_removed_at = coalesce(b.details_removed_at, now())
      from due
     where b.id = due.id
    returning due.director_user_id as uid
  )
  select count(*)::int, coalesce(array_agg(distinct uid) filter (where uid is not null), '{}')
    into n, people
    from cleared;

  -- The schedule send list holds directors' names and emails: it goes with the group's details (including groups
  -- cleared before this list was cleaned up).
  delete from room_schedule_emails r using bands b
   where b.id = r.band_id and b.details_removed_at is not null;
  delete from room_schedule_emails where status = 'sent' and sent_at < now() - interval '7 days';

  perform public.forget_email_log(emails);

  insert into user_deletion_queue (user_id)
  select u from unnest(people) u
   where exists (select 1 from auth.users a where a.id = u) and not public.has_any_role(u)
  on conflict do nothing;
  return n;
end;
$$;

-- The same, from the cancel day.
create or replace function public.purge_band_prefills()
returns integer
language sql
security definer set search_path = public
as $$
  with gone as (
    delete from band_prefills p using events e
     where e.id = p.event_id and (now() at time zone e.timezone)::date > public.event_last_day(e)
    returning 1
  )
  select count(*)::int from gone;
$$;

-- Latest version: 20261221000000_volunteer_history.sql. Nobody helped at an event that was canceled.
create or replace function public.volunteer_event_counts(p_org uuid, p_ended_by timestamp with time zone)
returns table(email citext, event_id uuid, event_name text, event_on date, full_name text, signed_up integer, checked_in integer)
language sql
stable security definer set search_path = public
as $$
  select v.email, e.id, e.name, e.ends_on, max(v.full_name),
         count(va.id)::int, count(va.checked_in_at)::int
    from volunteers v
    join events e on e.id = v.event_id
    join volunteer_assignments va on va.volunteer_id = v.id
    join shifts s on s.id = va.shift_id and s.ends_at <= p_ended_by
   where e.organization_id = p_org and e.status <> 'canceled'
     and not v.minor
     and v.email::text not like '%@demo.fieldcommandevents.com'
   group by v.email, e.id, e.name, e.ends_on;
$$;

-- Latest version: 20270321000000_stripe_self_serve.sql. Also a refund that was started, and the requests already done.
create or replace function public.qa_clear_payments(p_org uuid, p_reviewer uuid)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  c billing_clocks;
  b jsonb;
  other uuid;
begin
  if not exists (select 1 from organization_members where organization_id = p_org and user_id = p_reviewer) then
    raise exception 'That isn''t your test account' using errcode = '42501';
  end if;
  select * into c from billing_clocks where organization_id = p_org for update;
  delete from billing_next where organization_id = p_org;
  delete from billing_emails where organization_id = p_org;
  delete from billing_card_links where organization_id = p_org;
  delete from billing_card_saves where organization_id = p_org;
  delete from billing_alerts where organization_id = p_org;
  delete from billing_voided_invoices where organization_id = p_org;
  update event_publishes set published_at = now() where organization_id = p_org and published_at > now();
  delete from billing_refund_starts where organization_id = p_org;
  delete from billing_cancel_requests where organization_id = p_org;
  delete from billing_orders where organization_id = p_org;
  delete from billing_profiles where organization_id = p_org;
  delete from billing_refunds where organization_id = p_org;
  delete from billing_payments where organization_id = p_org;
  delete from billing_subscriptions where organization_id = p_org;
  delete from billing_invoices where organization_id = p_org;
  delete from pay_links where organization_id = p_org;
  delete from teacher_rate_requests where organization_id = p_org;
  delete from tax_certificates where organization_id = p_org;
  -- Only passes a situation added; one used on an event is kept with it.
  delete from event_passes where organization_id = p_org and note = 'QA situation' and event_id is null;
  b := c.situation -> 'before';
  other := nullif(c.situation ->> 'other_host', '')::uuid;
  -- The reviewer is the Account Host again; the made-up one leaves.
  update organization_members set role = 'owner' where organization_id = p_org and user_id = p_reviewer;
  if other is not null and other <> p_reviewer then
    delete from organization_members where organization_id = p_org and user_id = other;
  end if;
  if b is not null then
    perform public.set_account_package(p_org, b ->> 'package', b ->> 'rate', 'QA tools: payments cleared', 'payment');
    update organizations
       set subscription_status = (b ->> 'subscription_status')::public.subscription_status,
           free_until = nullif(b ->> 'free_until', '')::date,
           subscription_period_end = nullif(b ->> 'subscription_period_end', '')::timestamptz,
           account_kind = b ->> 'account_kind',
           campaign = nullif(b ->> 'campaign', ''),
           stripe_customer_id = null
     where id = p_org;
  else
    update organizations set stripe_customer_id = null where id = p_org;
  end if;
  delete from billing_clocks where organization_id = p_org;
end;
$$;
do $$
declare f text;
begin
  foreach f in array array['purge_volunteers()', 'purge_parent_registrations()', 'purge_conference_bookings()', 'purge_band_directors()', 'purge_band_prefills()',
                           'volunteer_event_counts(uuid, timestamptz)', 'qa_clear_payments(uuid, uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
