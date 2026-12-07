-- Volunteer event setup, part 2: Things to bring, Coordinators, and Publish as their own steps
-- (docs/design-specs/2026-12-06-volunteer-setup.md, build notes B7, B8, B9, B13; owner decisions 3, 11, 12, 15,
-- 17, and 18 in docs/design-decisions/2026-12-06-volunteer-event.md). Safe to run twice.
--
--   B13 A thing to bring can have a note for volunteers (station_items.host_note, up to 300 characters). Everyone
--       who can already change the list writes it (can_manage_volunteers: hosts, co-hosts, and Volunteer Leads;
--       owner row 15). The public reads it on a published event's showing jobs only, as with the rest of the item.
--   B7  Sign-up opens on a day and a time (events.volunteer_signup_opens_at; blank is the start of the day). The
--       time stays inside the event's limits: on the first day, before the event starts.
--   Coordinators step: a new Coordinator is invited for one or more jobs at once ("Also coordinates"), with their
--       name, and every extra job must be one of this event's.
--   Copies: a volunteer event's copy also says "Copied: check it" on Things to bring and Coordinators.

-- ---------------------------------------------------------------------------------------------------------------
-- B13. A note on each thing to bring
-- ---------------------------------------------------------------------------------------------------------------
alter table public.station_items add column if not exists host_note text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'station_items_host_note_length' and conrelid = 'public.station_items'::regclass) then
    alter table public.station_items add constraint station_items_host_note_length check (host_note is null or char_length(host_note) <= 300);
  end if;
end $$;
-- The same column grants 20261231000000_items_to_bring.sql gives the rest of the item. Reads need nothing new.
grant insert (host_note) on public.station_items to authenticated;
grant update (host_note) on public.station_items to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- B7. Sign-up opens at a time on its day
-- ---------------------------------------------------------------------------------------------------------------
alter table public.events add column if not exists volunteer_signup_opens_at time;

-- The day and time in a sentence: "Mon, Apr 19" or "Mon, Apr 19 at 7:00 PM".
create or replace function public.volunteer_signup_when(d date, t time)
returns text
language sql immutable set search_path = public
as $$
  select to_char(d, 'Dy, Mon FMDD') || case when t is null or t = '00:00' then '' else ' at ' || to_char(t, 'FMHH12:MI AM') end;
$$;
revoke execute on function public.volunteer_signup_when(date, time) from public;
grant execute on function public.volunteer_signup_when(date, time) to anon, authenticated, service_role;

-- Latest versions: 20270209000000_volunteer_signup_opens_on.sql. The opening day now waits for its time too.
create or replace function public.volunteer_signup_is_open(ev public.events)
returns boolean
language sql stable set search_path = public
as $$
  select ev.id is not null
     and ev.status = 'published'
     and ev.volunteer_signup_open
     and (ev.volunteer_signup_opens_on is null
          or (now() at time zone ev.timezone) >= ev.volunteer_signup_opens_on + coalesce(ev.volunteer_signup_opens_at, '00:00'::time));
$$;

create or replace function public.volunteer_signup_opens_later(ev public.events)
returns boolean
language sql stable set search_path = public
as $$
  select ev.id is not null
     and ev.status = 'published'
     and ev.volunteer_signup_open
     and ev.volunteer_signup_opens_on is not null
     and (now() at time zone ev.timezone) < ev.volunteer_signup_opens_on + coalesce(ev.volunteer_signup_opens_at, '00:00'::time);
$$;

create or replace function public.volunteer_signup_not_open(ev public.events)
returns void
language plpgsql stable set search_path = public
as $$
begin
  if public.volunteer_signup_opens_later(ev) then
    raise exception 'Volunteer sign-up opens %. Please come back then.', public.volunteer_signup_when(ev.volunteer_signup_opens_on, ev.volunteer_signup_opens_at)
      using errcode = 'P0001';
  end if;
  raise exception 'Volunteer signup is not open for this event' using errcode = 'P0001';
end;
$$;

-- No day, no time. On the event's first day, the time comes before the event starts.
create or replace function public.events_signup_time_check()
returns trigger
language plpgsql set search_path = public
as $$
begin
  if new.volunteer_signup_opens_on is null then
    new.volunteer_signup_opens_at := null;
  elsif new.volunteer_signup_opens_at is not null
        and (tg_op = 'INSERT' or (new.volunteer_signup_opens_on, new.volunteer_signup_opens_at, new.window_start)
                                  is distinct from (old.volunteer_signup_opens_on, old.volunteer_signup_opens_at, old.window_start))
        and new.window_start is not null
        and new.volunteer_signup_opens_on + new.volunteer_signup_opens_at >= (new.window_start at time zone new.timezone) then
    raise exception 'Pick a time before the event starts (%).', to_char(new.window_start at time zone new.timezone, 'Mon FMDD at FMHH12:MI AM')
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function public.events_signup_time_check() from public, anon, authenticated;
drop trigger if exists events_signup_time_check on public.events;
-- After events_signup_day_needs_switch (alphabetical), which clears the day when sign-up is switched off.
create trigger events_signup_time_check
  before insert or update of volunteer_signup_opens_on, volunteer_signup_opens_at, volunteer_signup_open, window_start on public.events
  for each row execute function public.events_signup_time_check();

-- ---------------------------------------------------------------------------------------------------------------
-- Coordinators: one invitation for several jobs, with the person's name
-- ---------------------------------------------------------------------------------------------------------------
alter table public.invitations add column if not exists invitee_name text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'invitations_invitee_name_length' and conrelid = 'public.invitations'::regclass) then
    alter table public.invitations add constraint invitations_invitee_name_length check (invitee_name is null or char_length(invitee_name) <= 80);
  end if;
end $$;
grant insert (invitee_name, extra_station_ids) on public.invitations to authenticated;

-- Every job an invitation covers is one of its event's jobs, never another event's.
create or replace function public.invitations_jobs_same_event()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if cardinality(new.extra_station_ids) > 0 then
    if new.station_id is null or exists (
         select 1 from unnest(new.extra_station_ids) x
          where not exists (select 1 from stations s where s.id = x and s.event_id = new.event_id)) then
      raise exception 'Those jobs aren''t all in this event.' using errcode = '42501';
    end if;
    new.extra_station_ids := array(select distinct x from unnest(new.extra_station_ids) x where x <> new.station_id);
  end if;
  return new;
end;
$$;
revoke execute on function public.invitations_jobs_same_event() from public, anon, authenticated;
drop trigger if exists invitations_jobs_same_event on public.invitations;
create trigger invitations_jobs_same_event
  before insert or update of extra_station_ids, station_id, event_id on public.invitations
  for each row execute function public.invitations_jobs_same_event();

-- ---------------------------------------------------------------------------------------------------------------
-- Copies: Things to bring and Coordinators are copied steps too
-- ---------------------------------------------------------------------------------------------------------------
alter table public.event_copy_steps drop constraint if exists event_copy_steps_step_check;
alter table public.event_copy_steps add constraint event_copy_steps_step_check
  check (step in ('details', 'jobs', 'registration', 'volunteers', 'rooms', 'things', 'coords'));

create or replace function public.event_copy_steps_volunteer_extra()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.step = 'jobs' and exists (select 1 from events e where e.id = new.event_id and e.event_type::text = 'volunteer') then
    insert into event_copy_steps (event_id, step) values (new.event_id, 'things'), (new.event_id, 'coords') on conflict do nothing;
  end if;
  return null;
end;
$$;
revoke execute on function public.event_copy_steps_volunteer_extra() from public, anon, authenticated;
drop trigger if exists event_copy_steps_volunteer_extra on public.event_copy_steps;
create trigger event_copy_steps_volunteer_extra
  after insert on public.event_copy_steps
  for each row execute function public.event_copy_steps_volunteer_extra();

-- ---------------------------------------------------------------------------------------------------------------
-- Coordinators: change which jobs an open Coordinator invitation covers (add one from "Also coordinates" for someone
-- already invited, or take one job off). Clients have no update on invitations, so this is the one way; the caller
-- must manage the event's volunteers, as for sending it. An empty list cancels the invitation.
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.invitation_set_jobs(p_invitation uuid, p_stations uuid[])
returns void
language plpgsql security definer set search_path = public
as $$
declare
  inv invitations;
  jobs uuid[] := array(select distinct x from unnest(coalesce(p_stations, '{}')) x where x is not null);
begin
  select * into inv from invitations where id = p_invitation;
  if inv.id is null or inv.accepted_at is not null or inv.role is distinct from 'section_lead'
     or not public.can_manage_volunteers(inv.event_id) then
    raise exception 'Only the event''s hosts can change Coordinators.' using errcode = '42501';
  end if;
  if cardinality(jobs) > 50 then
    raise exception 'Up to 50 jobs at a time.' using errcode = '22023';
  end if;
  if cardinality(jobs) = 0 then
    delete from invitations where id = inv.id;
    return;
  end if;
  -- invitations_jobs_same_event checks every job is this event's.
  if exists (select 1 from unnest(jobs) x where not exists (select 1 from stations s where s.id = x and s.event_id = inv.event_id)) then
    raise exception 'Those jobs aren''t all in this event.' using errcode = '42501';
  end if;
  update invitations set station_id = jobs[1], extra_station_ids = jobs[2:] where id = inv.id;
end;
$$;
revoke execute on function public.invitation_set_jobs(uuid, uuid[]) from public, anon;
grant execute on function public.invitation_set_jobs(uuid, uuid[]) to authenticated, service_role;
