-- Volunteer event: "What do you need help with?" (two checkboxes on Details) and the Jobs and Items cards.
-- Spec: docs/design-specs/2026-12-07-volunteer-needs.md (round 3, build notes R3-B1 to R3-B12). Owner rows 21-32 in
-- docs/design-decisions/2026-12-06-volunteer-event.md. Safe to run twice.
--
-- BEFORE RUNNING: the backfill (part 1) can be read first, changing nothing. Paste this into the SQL Editor:
--
--   select e.id, e.name, e.status,
--          exists (select 1 from stations s join shifts sh on sh.station_id = s.id
--                   where s.event_id = e.id and s.signup_kind = 'shifts' and (s.showing or e.status = 'draft')) as shifts,
--          exists (select 1 from stations s join station_items i on i.station_id = s.id
--                   where s.event_id = e.id and s.signup_kind = 'items' and (s.showing or e.status = 'draft')) as items
--     from events e where e.event_type = 'volunteer' order by e.status, e.starts_on;
--
-- A published event with neither gets People to work jobs and shifts (it shows nothing either way). Running the
-- file prints the same list (as notices) before it changes anything, and the update uses exactly that list.
--
--   1. events.uses_shifts and events.uses_items, the backfill, and the "at least one" check (volunteer events only).
--   2. Insert-only: every change to an existing event goes through set_volunteer_needs (a trigger refuses the rest).
--   3. create_volunteer_draft takes both (one signature).
--   4. Publishing needs what the checks say: a job with a shift, or (items only) an item.
--   5. signup_change_emails: the send list for canceled sign-ups, built like room_schedule_emails, with a sweep.
--   6. set_volunteer_needs: lock, no-op, delete ... returning, the id compare, the emails, then the new values.
--   7. set_part_signup_closed: close or reopen item (or shift) sign-up. Nobody is emailed.
--   8. The public sign-up takes a share lock on the event and refuses a hidden or closed part.
--   9. station_in_use(): public and aggregate reads leave hidden parts out (sign-up page, org page, item board, the
--      "last job volunteers can see" rule). Hosts still read and edit hidden jobs; a hidden job's Coordinator reads.
--  10. The daily summary leaves out sign-ups canceled by a hidden part (canceled_reason = 'part_hidden').
--  11. Copies carry both checks (and every job and item, hidden ones included, as before).

-- ---------------------------------------------------------------------------------------------------------------
-- 1. The columns, the backfill, and the check
-- ---------------------------------------------------------------------------------------------------------------
alter table public.events add column if not exists uses_shifts boolean not null default false;
alter table public.events add column if not exists uses_items boolean not null default false;
-- Per-part close (owner rows 26 and 29): the part stays on the sign-up page, but nobody new can pick from it.
alter table public.events add column if not exists shifts_signup_closed boolean not null default false;
alter table public.events add column if not exists items_signup_closed boolean not null default false;

-- Whether a job (station) is in use: always for other kinds of event; for a volunteer event, when its part is checked.
-- Immutable SQL, so the planner inlines it into the policies and queries below (R3-B7).
create or replace function public.station_in_use(p_type text, p_uses_shifts boolean, p_uses_items boolean, p_kind text)
returns boolean
language sql immutable parallel safe set search_path = public
as $$
  select p_type is distinct from 'volunteer'
      or (p_kind = 'shifts' and coalesce(p_uses_shifts, false))
      or (p_kind = 'items' and coalesce(p_uses_items, false));
$$;
grant execute on function public.station_in_use(text, boolean, boolean, text) to anon, authenticated, service_role;

-- What an event's checks would be from what it has: a published event what its sign-up page shows today (jobs that
-- show, with a shift; lists that show, with an item; neither: jobs and shifts), a draft what it has.
create or replace function public.volunteer_needs_from_work(p_event uuid)
returns table (uses_shifts boolean, uses_items boolean)
language sql stable security definer set search_path = public
as $$
  with e as (select * from events where id = p_event),
  w as (
    select exists (select 1 from stations s join shifts sh on sh.station_id = s.id, e
                    where s.event_id = e.id and s.signup_kind = 'shifts' and (s.showing or e.status = 'draft')) as sh,
           exists (select 1 from stations s join station_items i on i.station_id = s.id, e
                    where s.event_id = e.id and s.signup_kind = 'items' and (s.showing or e.status = 'draft')) as it,
           (select status from e) as status
  )
  select w.sh or (w.status <> 'draft' and not w.it), w.it from w;
$$;
revoke execute on function public.volunteer_needs_from_work(uuid) from public, anon, authenticated;

-- The backfill's list: volunteer events not answered yet that would get an answer. Read by the report and the update.
create or replace function public.volunteer_needs_backfill()
returns table (event_id uuid, name text, status text, uses_shifts boolean, uses_items boolean)
language sql stable security definer set search_path = public
as $$
  select e.id, e.name, e.status::text, w.uses_shifts, w.uses_items
    from events e cross join lateral public.volunteer_needs_from_work(e.id) w
   where e.event_type::text = 'volunteer' and not e.uses_shifts and not e.uses_items
     and (w.uses_shifts or w.uses_items)
   order by e.status, e.starts_on, e.id;
$$;
revoke execute on function public.volunteer_needs_backfill() from public, anon, authenticated;

-- Changes to an existing event's checks and per-part close go through set_volunteer_needs and set_part_signup_closed
-- only (R3-B2): the app's roles get a refusal, so a second tab or a direct API call can't skip the confirm. A new
-- event can be made with its checks. A volunteer event leaving draft with neither checked: refused for the app's
-- roles (Publish says so first), and given what it has otherwise (a seed or a direct database session).
create or replace function public.events_volunteer_needs()
returns trigger
language plpgsql set search_path = public
as $$
declare
  app boolean := coalesce(current_setting('role', true), '') in ('authenticated', 'anon');
  w   record;
begin
  if tg_op = 'UPDATE' and app and coalesce(current_setting('app.needs_change', true), '') <> 'on'
     and (new.uses_shifts, new.uses_items, new.shifts_signup_closed, new.items_signup_closed)
         is distinct from (old.uses_shifts, old.uses_items, old.shifts_signup_closed, old.items_signup_closed) then
    raise exception 'Change what you need help with on Details.' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' and app then
    new.shifts_signup_closed := false;
    new.items_signup_closed := false;
  end if;
  if new.event_type::text = 'volunteer' and new.status::text <> 'draft' and not new.uses_shifts and not new.uses_items then
    if tg_op = 'UPDATE' and app then
      raise exception 'Check what you need help with before you publish.' using errcode = 'P0001';
    end if;
    select * into w from public.volunteer_needs_from_work(new.id);
    new.uses_shifts := coalesce(w.uses_shifts, true);
    new.uses_items := coalesce(w.uses_items, false);
    if not new.uses_shifts and not new.uses_items then
      new.uses_shifts := true;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists events_volunteer_needs on public.events;
create trigger events_volunteer_needs
  before insert or update on public.events
  for each row execute function public.events_volunteer_needs();

-- The report, then the update from the same list (only events not answered yet, so running it again changes nothing).
do $$
declare
  r record;
  n integer := 0;
begin
  for r in select * from public.volunteer_needs_backfill() loop
    raise notice 'Backfill: % "%" (%): shifts %, items %', r.event_id, r.name, r.status, r.uses_shifts, r.uses_items;
    n := n + 1;
  end loop;
  raise notice 'Backfill: % volunteer events get an answer', n;
  perform set_config('app.needs_change', 'on', true);
  update events e set uses_shifts = b.uses_shifts, uses_items = b.uses_items
    from public.volunteer_needs_backfill() b where b.event_id = e.id;
  perform set_config('app.needs_change', '', true);
end $$;

alter table public.events drop constraint if exists events_volunteer_needs_check;
alter table public.events add constraint events_volunteer_needs_check
  check (event_type <> 'volunteer' or status = 'draft' or uses_shifts or uses_items);

-- ---------------------------------------------------------------------------------------------------------------
-- 2. Grants: insert only (no update grant; the table-wide update grant is held back by the trigger above)
-- ---------------------------------------------------------------------------------------------------------------
grant insert (uses_shifts, uses_items) on public.events to authenticated;
grant all on public.events to service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 3. One create_volunteer_draft (R3-B8). Latest version: 20270217000000_volunteer_setup_part1.sql
-- ---------------------------------------------------------------------------------------------------------------
drop function if exists public.create_volunteer_draft(uuid, uuid, text, date, date, text, timestamptz, timestamptz, text, text, text, double precision, double precision, text);
create or replace function public.create_volunteer_draft(
  p_org            uuid,
  p_request_id     uuid,
  p_name           text,
  p_starts_on      date,
  p_ends_on        date,
  p_timezone       text,
  p_window_start   timestamptz default null,
  p_window_end     timestamptz default null,
  p_venue_name     text default null,
  p_venue_address  text default null,
  p_venue_place_id text default null,
  p_venue_lat      double precision default null,
  p_venue_lng      double precision default null,
  p_public_notes   text default null,
  p_uses_shifts    boolean default false,
  p_uses_items     boolean default false
)
returns uuid
language plpgsql security invoker set search_path = public
as $$
declare
  v_id uuid;
begin
  if p_request_id is null then
    raise exception 'Something went wrong. Reload the page and try again.' using errcode = 'P0001';
  end if;
  if coalesce(btrim(p_name), '') = '' or p_starts_on is null then
    raise exception 'Add a name and date to save.' using errcode = 'P0001';
  end if;
  -- The second tap waits here for the first one's row, then finds its event.
  insert into setup_requests (created_by, request_id) values (auth.uid(), p_request_id)
  on conflict do nothing;
  if not found then
    select event_id into v_id from setup_requests where created_by = auth.uid() and request_id = p_request_id;
    if v_id is not null then
      return v_id;
    end if;
  end if;
  insert into events (organization_id, name, slug, status, event_type, timezone, starts_on, ends_on, window_start, window_end,
                      venue_name, venue_address, venue_place_id, venue_lat, venue_lng, public_notes, created_by,
                      uses_shifts, uses_items)
  values (p_org, btrim(p_name), 'draft-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12), 'draft', 'volunteer',
          p_timezone, p_starts_on, coalesce(p_ends_on, p_starts_on), p_window_start, p_window_end,
          nullif(btrim(p_venue_name), ''), nullif(btrim(p_venue_address), ''), p_venue_place_id, p_venue_lat, p_venue_lng,
          nullif(btrim(p_public_notes), ''), auth.uid(), coalesce(p_uses_shifts, false), coalesce(p_uses_items, false))
  returning id into v_id;
  update setup_requests set event_id = v_id where created_by = auth.uid() and request_id = p_request_id;
  return v_id;
end;
$$;
revoke execute on function public.create_volunteer_draft(uuid, uuid, text, date, date, text, timestamptz, timestamptz, text, text, text, double precision, double precision, text, boolean, boolean) from public, anon;
grant execute on function public.create_volunteer_draft(uuid, uuid, text, date, date, text, timestamptz, timestamptz, text, text, text, double precision, double precision, text, boolean, boolean) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 4. Publishing needs what the checks say (B4, renamed in round 3)
-- ---------------------------------------------------------------------------------------------------------------
-- What a volunteer event still needs from its checks before it can publish, in words (null: nothing). Nothing
-- checked: refused. Items only: an item on a list volunteers can see. People (or both): the Publish page asks for a
-- job with a shift, as it does today (the plan check names a missing plan first, as before).
create or replace function public.volunteer_not_ready(ev public.events)
returns text
language sql stable security definer set search_path = public
as $$
  select case
    when ev.event_type::text <> 'volunteer' then null
    when not ev.uses_shifts and not ev.uses_items then 'Check what you need help with before you publish.'
    when not ev.uses_shifts and not exists (select 1 from stations s join station_items i on i.station_id = s.id
                                             where s.event_id = ev.id and s.signup_kind = 'items' and s.showing)
      then 'Add one item to bring before you publish.'
  end;
$$;
revoke execute on function public.volunteer_not_ready(public.events) from public, anon;
grant execute on function public.volunteer_not_ready(public.events) to authenticated, service_role;

-- Latest version: 20270217000000_volunteer_setup_part1.sql. Adds the volunteer check after the times and the place.
create or replace function public.events_publish_needs_plan()
returns trigger
language plpgsql
as $$
declare
  missing_step text;
  reason text;
begin
  if current_user in ('authenticated', 'anon')
     and new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    missing_step := public.event_details_missing(new.event_type::text, new.window_start, new.window_end, new.venue_address);
    if missing_step is not null then
      raise exception '%', missing_step using errcode = 'P0001';
    end if;
    missing_step := public.volunteer_not_ready(new);
    if missing_step is not null then
      raise exception '%', missing_step using errcode = 'P0001';
    end if;
    if new.event_type::text in ('conference', 'meeting') then
      missing_step := public.conference_not_ready(new.id);
      if missing_step is not null then
        raise exception '%', missing_step using errcode = 'P0001';
      end if;
    end if;
    -- One at a time, even if two are published at once.
    perform pg_advisory_xact_lock(hashtext('publish:' || new.organization_id::text || ':' || new.event_type::text));
    reason := public.publish_gate(new.organization_id, new.event_type::text, new.id);
    if reason is not null then
      raise exception '%', reason using errcode = case when reason like '%at a time%' then 'P0001' else '42501' end;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists events_publish_needs_plan on public.events;
create trigger events_publish_needs_plan
  before insert or update of status on public.events
  for each row execute function public.events_publish_needs_plan();

-- ---------------------------------------------------------------------------------------------------------------
-- 5. signup_change_emails (R3-B5): the whole room_schedule_emails pattern
-- ---------------------------------------------------------------------------------------------------------------
create table if not exists public.signup_change_emails (
  id           uuid primary key default gen_random_uuid(),
  event_id     uuid not null references public.events (id) on delete cascade,
  -- One switch: every email it sends.
  batch        uuid not null,
  kind         text not null check (kind in ('items_hidden', 'shifts_hidden', 'job_hidden')),
  to_email     citext not null,
  greet_name   text,
  -- The items or shifts they picked (or, for a Coordinator, the jobs hidden), copied at the time.
  what_changed text check (what_changed is null or length(what_changed) <= 2000),
  status       text not null default 'waiting' check (status in ('waiting', 'sending', 'sent', 'failed')),
  tries        integer not null default 0,
  error        text check (error is null or length(error) <= 500),
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  claimed_at   timestamptz,
  sent_at      timestamptz,
  unique (batch, to_email, kind)
);
create index if not exists signup_change_emails_event on public.signup_change_emails (event_id, created_at desc);
create index if not exists signup_change_emails_batch on public.signup_change_emails (batch, status);
alter table public.signup_change_emails enable row level security;
revoke all on public.signup_change_emails from anon, authenticated;
grant all on public.signup_change_emails to service_role;

-- The sender's claim (service role only). With a batch: that switch's waiting emails. With none (the daily sweep,
-- rooms' rule unchanged): failed emails, emails claimed more than 10 minutes ago with no answer, and emails waiting
-- more than 2 minutes, while they've been tried fewer than 3 times. Each row is claimed once (skip locked), so two
-- senders never send the same email.
create or replace function public.claim_signup_change_emails(p_batch uuid default null, p_limit integer default 200)
returns setof public.signup_change_emails
language sql security definer set search_path = public
as $$
  update signup_change_emails e
     set status = 'sending', claimed_at = now(), tries = e.tries + 1, error = null
   where e.id in (
     select x.id from signup_change_emails x
      where case when p_batch is not null then x.batch = p_batch and x.status = 'waiting'
                 else x.tries < 3
                      and (x.status = 'failed'
                           or (x.status = 'sending' and x.claimed_at < now() - interval '10 minutes')
                           or (x.status = 'waiting' and x.created_at < now() - interval '2 minutes')) end
      order by x.created_at
      limit greatest(1, least(coalesce(p_limit, 200), 500))
      for update skip locked)
  returning e.*;
$$;
revoke execute on function public.claim_signup_change_emails(uuid, integer) from public, anon, authenticated;
grant execute on function public.claim_signup_change_emails(uuid, integer) to service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 10. The daily summary stays quiet about a hidden part's canceled sign-ups (R3-B6)
-- ---------------------------------------------------------------------------------------------------------------
alter table public.volunteer_dropped_shifts add column if not exists canceled_reason text
  check (canceled_reason is null or canceled_reason in ('part_hidden'));

-- Latest version: 20261230000000_notification_recipients.sql. Notes why, when set_volunteer_needs canceled it.
create or replace function public.note_dropped_shift()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  ev uuid;
  who text;
begin
  select s.event_id into ev from shifts s where s.id = old.shift_id;
  select v.full_name into who from volunteers v where v.id = old.volunteer_id;
  if ev is not null and who is not null then
    insert into volunteer_dropped_shifts (event_id, shift_id, full_name, canceled_reason)
    values (ev, old.shift_id, who, nullif(current_setting('app.part_hidden', true), ''));
  end if;
  return old;
end;
$$;
revoke execute on function public.note_dropped_shift() from public, anon, authenticated;

-- Latest version: 20261231000000_items_to_bring.sql. The same, for items.
create or replace function public.item_signups_count()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  who text;
begin
  if tg_op = 'INSERT' then
    update station_items set claimed_count = claimed_count + 1 where id = new.item_id;
    return new;
  end if;
  update station_items set claimed_count = greatest(claimed_count - 1, 0) where id = old.item_id;
  select v.full_name into who from volunteers v where v.id = old.volunteer_id;
  if who is not null and exists (select 1 from station_items i where i.id = old.item_id) then
    insert into volunteer_dropped_shifts (event_id, item_id, full_name, canceled_reason)
    values (old.event_id, old.item_id, who, nullif(current_setting('app.part_hidden', true), ''));
  end if;
  return old;
end;
$$;
revoke execute on function public.item_signups_count() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 9. station_in_use() in public and aggregate reads (R3-B7)
-- ---------------------------------------------------------------------------------------------------------------
-- Latest version: 20270105000000_volunteer_jobs_showing.sql. A hidden part isn't a job volunteers can see.
create or replace function public.event_has_showing_job(p_event uuid, p_except uuid default null)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from stations s join events e on e.id = s.event_id
     where s.event_id = p_event and s.showing and s.id is distinct from p_except
       and public.station_in_use(e.event_type::text, e.uses_shifts, e.uses_items, s.signup_kind)
       and (exists (select 1 from shifts sh where sh.station_id = s.id)
            or exists (select 1 from station_items i where i.station_id = s.id))
  );
$$;

create or replace function public.keep_a_showing_job(p_event uuid, p_except_station uuid, p_except_shift uuid default null, p_except_item uuid default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  ev events;
begin
  select * into ev from events where id = p_event for update;
  if ev.status <> 'published' or ev.event_type::text <> 'volunteer' then
    return;
  end if;
  if not exists (
    select 1 from stations s
     where s.event_id = p_event and s.showing and s.id is distinct from p_except_station
       and public.station_in_use(ev.event_type::text, ev.uses_shifts, ev.uses_items, s.signup_kind)
       and (exists (select 1 from shifts sh where sh.station_id = s.id and sh.id is distinct from p_except_shift)
            or exists (select 1 from station_items i where i.station_id = s.id and i.id is distinct from p_except_item))
  ) then
    raise exception 'Volunteers need at least one job they can sign up for while the event is published. Add another job first, or unpublish.' using errcode = 'P0001';
  end if;
end;
$$;
revoke execute on function public.keep_a_showing_job(uuid, uuid, uuid, uuid) from public, anon, authenticated;

-- The public reads: a hidden part's jobs, shifts, and items aren't on any public page. Staff who don't manage
-- volunteers see them only while in use; a job's Coordinator still reads their own job (read-only: they have no write
-- policy); the event's volunteer managers read everything (they edit hidden jobs).
drop policy if exists "stations: public read" on public.stations;
create policy "stations: public read" on public.stations
  for select to anon, authenticated
  using (showing and exists (
    select 1 from events e
     where e.id = stations.event_id and e.status = 'published'
       and public.station_in_use(e.event_type::text, e.uses_shifts, e.uses_items, stations.signup_kind)));
drop policy if exists "stations: staff read" on public.stations;
create policy "stations: staff read" on public.stations
  for select to authenticated
  using (public.is_event_staff(event_id) and (
    public.can_manage_volunteers(event_id) or public.leads_station(id)
    or (showing and exists (select 1 from events e where e.id = stations.event_id
                             and public.station_in_use(e.event_type::text, e.uses_shifts, e.uses_items, stations.signup_kind)))));

drop policy if exists "shifts: public read" on public.shifts;
create policy "shifts: public read" on public.shifts
  for select to anon, authenticated
  using (exists (
    select 1 from events e join stations s on s.event_id = e.id
     where s.id = shifts.station_id and e.status = 'published' and s.showing
       and public.station_in_use(e.event_type::text, e.uses_shifts, e.uses_items, s.signup_kind)));
drop policy if exists "shifts: staff read" on public.shifts;
create policy "shifts: staff read" on public.shifts
  for select to authenticated
  using (public.is_event_staff(event_id) and (
    public.can_manage_volunteers(event_id) or public.leads_station(station_id)
    or exists (select 1 from stations s join events e on e.id = s.event_id
                where s.id = shifts.station_id and s.showing
                  and public.station_in_use(e.event_type::text, e.uses_shifts, e.uses_items, s.signup_kind))));

drop policy if exists "station items: public read" on public.station_items;
create policy "station items: public read" on public.station_items
  for select to anon, authenticated
  using (exists (
    select 1 from events e join stations s on s.event_id = e.id
     where s.id = station_items.station_id and e.status = 'published' and s.showing
       and public.station_in_use(e.event_type::text, e.uses_shifts, e.uses_items, s.signup_kind)));
drop policy if exists "station items: staff read" on public.station_items;
create policy "station items: staff read" on public.station_items
  for select to authenticated
  using (public.is_event_staff(event_id) and (
    public.can_manage_volunteers(event_id) or public.leads_station(station_id)
    or exists (select 1 from stations s join events e on e.id = s.event_id
                where s.id = station_items.station_id and s.showing
                  and public.station_in_use(e.event_type::text, e.uses_shifts, e.uses_items, s.signup_kind))));

-- Latest version: 20270126000000_item_board_hides_minors.sql. Only items in use.
create or replace function public.public_item_board(p_event_id uuid)
returns table (item_id uuid, first_name text, note text)
language sql stable security definer set search_path = public
as $$
  select s.item_id,
         case when v.minor then null else split_part(trim(v.full_name), ' ', 1) end,
         s.note
    from item_signups s
    join volunteers v on v.id = s.volunteer_id
    join events e on e.id = s.event_id
    join station_items i on i.id = s.item_id
    join stations st on st.id = i.station_id
   where s.event_id = p_event_id and e.status = 'published' and st.showing
     and public.station_in_use(e.event_type::text, e.uses_shifts, e.uses_items, st.signup_kind)
   order by s.created_at;
$$;

-- Latest version: 20270210000000_org_page.sql. Open spots and items still needed count only parts in use and open.
create or replace function public.org_page_rows(p_org uuid, p_only uuid default null, p_except uuid default null, p_skip uuid[] default '{}'::uuid[])
returns table (event_id uuid, slug text, name text, kind text, starts_on date, ends_on date, timezone text, venue_name text,
               open_spots integer, items_needed integer, opens_on date, shift_id uuid, shift_starts_at timestamptz,
               shift_ends_at timestamptz, shift_job text, on_org_page boolean, needs_review boolean, reason text,
               happening_now boolean)
language sql stable security definer set search_path = public
as $$
  with o as (select x as org from organizations x where x.id = p_org),
  skip as (select s.id, s.starts_at, s.ends_at from shifts s where s.id = any (coalesce(p_skip, '{}'::uuid[]))),
  ev as (
    select e, (now() at time zone e.timezone)::date as today
      from events e
     where e.organization_id = p_org
       and (p_except is null or e.id <> p_except)
       and (case when p_only is not null then e.id = p_only
                 else e.status = 'published' and e.on_org_page and e.ends_on >= current_date - 1 end)
  ),
  sh as (
    select s.event_id, s.id, s.starts_at, s.ends_at, st.name as job, greatest(s.max_capacity - s.registered_count, 0) as room,
           s.starts_at <= now() as started
      from shifts s
      join stations st on st.id = s.station_id
      join ev on (ev.e).id = s.event_id
     where st.showing
       and public.station_in_use((ev.e).event_type::text, (ev.e).uses_shifts, (ev.e).uses_items, st.signup_kind)
       and not (ev.e).shifts_signup_closed
       and s.ends_at > now()
       and not exists (select 1 from skip k where k.id = s.id or (s.starts_at < k.ends_at and s.ends_at > k.starts_at))
  ),
  counts as (
    select (ev.e).id as event_id,
           coalesce((select sum(sh.room) from sh where sh.event_id = (ev.e).id and not sh.started), 0)::int as spots,
           exists (select 1 from sh where sh.event_id = (ev.e).id and sh.started) as now_on,
           exists (select 1 from sh where sh.event_id = (ev.e).id and sh.started and sh.room > 0) as now_open,
           case when (ev.e).items_signup_closed then 0 else
           coalesce((select sum(greatest(i.needed - i.claimed_count, 0))
                       from station_items i join stations st on st.id = i.station_id
                      where i.event_id = (ev.e).id and st.showing
                        and public.station_in_use((ev.e).event_type::text, (ev.e).uses_shifts, (ev.e).uses_items, st.signup_kind)), 0)::int
           end as items
      from ev
  )
  select (ev.e).id, (ev.e).slug::text, (ev.e).name, (ev.e).event_type::text, (ev.e).starts_on, (ev.e).ends_on,
         (ev.e).timezone, (ev.e).venue_name, c.spots, c.items,
         case when public.volunteer_signup_opens_later(ev.e) then (ev.e).volunteer_signup_opens_on end,
         first.id, first.starts_at, first.ends_at, first.job,
         (ev.e).on_org_page, (ev.e).org_page_needs_review,
         case
           when public.org_page_blocked(o.org) is not null then public.org_page_blocked(o.org)
           when (ev.e).event_type::text not in ('volunteer', 'fair') then 'kind'
           when not (o.org).org_page_on then 'page_off'
           when not (ev.e).on_org_page then 'switched_off'
           when (ev.e).status <> 'published' then 'draft'
           when ev.today > (ev.e).ends_on then 'over'
           when (ev.e).event_type::text = 'fair' and ev.today >= (ev.e).starts_on then 'fair_day'
           when (ev.e).starts_on > (ev.today + interval '12 months')::date then 'later'
           when public.volunteer_signup_opens_later(ev.e) then null
           when not public.volunteer_signup_is_open(ev.e) then 'signup_closed'
           when c.spots = 0 and c.items = 0 and not c.now_open then 'full'
         end,
         c.now_on
    from ev
    cross join o
    join counts c on c.event_id = (ev.e).id
    left join lateral (
      select sh.id, sh.starts_at, sh.ends_at, sh.job from sh
       where sh.event_id = (ev.e).id and sh.room > 0 and not sh.started
       order by sh.starts_at, sh.ends_at, sh.id
       limit 1
    ) first on true;
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- 8. The public sign-up path (R3-B4, R3-B12)
-- ---------------------------------------------------------------------------------------------------------------
-- Refuses a part that's hidden or closed, in words. Called with the event row already locked for share.
create or replace function public.volunteer_part_open(ev public.events, p_part text)
returns void
language plpgsql stable set search_path = public
as $$
begin
  if ev.event_type::text <> 'volunteer' then
    return;
  end if;
  if p_part = 'items' and (not ev.uses_items or ev.items_signup_closed) then
    raise exception 'Item sign-up is closed' using errcode = 'P0001';
  end if;
  if p_part = 'shifts' and (not ev.uses_shifts or ev.shifts_signup_closed) then
    raise exception 'Shift sign-up is closed' using errcode = 'P0001';
  end if;
end;
$$;
revoke execute on function public.volunteer_part_open(public.events, text) from public, anon, authenticated;

-- Latest version: 20270212000000_privacy_live_fixes.sql. The event row is locked for share first, so a sign-up made
-- while the organizer hides a part waits for that change and is then refused (or, if it came first, is in the list
-- the change cancels and emails). A hidden or closed part is refused. (The sign-up page asks for a cell phone only
-- when shifts are picked: volunteers.phone was already optional here.)
create or replace function public.sign_up_volunteer(
  p_event_id    uuid,
  p_full_name   text,
  p_email       text,
  p_phone       text,
  p_shift_ids   uuid[],
  p_minor       boolean default false,
  p_companions  jsonb default '[]',
  p_items       jsonb default '[]',
  p_age         int default null
)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  ev        public.events;
  vol       public.volunteers;
  pick      jsonb;
  it        public.station_items;
  v_note    text;
begin
  select * into ev from events where id = p_event_id for share;
  if ev.id is null or not public.volunteer_signup_is_open(ev) then
    perform public.volunteer_signup_not_open(ev);
  end if;
  if coalesce(cardinality(p_shift_ids), 0) = 0 and coalesce(jsonb_array_length(p_items), 0) = 0 then
    raise exception 'Pick at least one shift or item' using errcode = 'P0001';
  end if;
  if coalesce(cardinality(p_shift_ids), 0) > 0 then
    perform public.volunteer_part_open(ev, 'shifts');
  end if;
  -- People bring as many things as they like; this only stops a script sending thousands.
  if coalesce(jsonb_array_length(p_items), 0) > 200 then
    raise exception 'Too many items in one sign-up' using errcode = 'P0001';
  end if;
  -- The person filling in the form is under 18: they give their age, and only an adult can sign up anyone under 13.
  if coalesce(p_minor, false) and p_age is null then
    raise exception 'Please enter your age.' using errcode = 'P0001';
  end if;
  if coalesce(p_minor, false) and p_age < 13 then
    raise exception 'A parent or guardian needs to sign you up. Ask them to open this sign-up page''s link and choose “Only my child or children.”' using errcode = 'P0001';
  end if;
  if coalesce(p_minor, false) and p_age is not null and p_age not between 5 and 17 then
    raise exception 'Please enter an age from 5 to 17 for anyone under 18.' using errcode = 'P0001';
  end if;

  vol := public.volunteer_signup_record(p_event_id, p_full_name, p_email, p_phone, p_minor, p_age);

  if coalesce(cardinality(p_shift_ids), 0) > 0 then
    perform public.book_group(
      p_event_id,
      array[vol.id] || public.signup_companions(p_event_id, vol.id, vol.phone, p_companions, false),
      p_shift_ids, false, false);
  end if;

  for pick in select * from jsonb_array_elements(coalesce(p_items, '[]')) loop
    select i.* into it from station_items i
      where i.id = (pick->>'item')::uuid and i.event_id = p_event_id
      for update;
    if it.id is null then
      raise exception 'One of the selected items does not exist' using errcode = 'P0001';
    end if;
    v_note := nullif(left(trim(coalesce(pick->>'note', '')), 200), '');
    if exists (select 1 from item_signups s where s.item_id = it.id and s.volunteer_id = vol.id) then
      -- Already on the list (closed or not): a changed note is kept.
      if not ev.uses_items then
        perform public.volunteer_part_open(ev, 'items');
      end if;
      update item_signups set note = coalesce(v_note, note) where item_id = it.id and volunteer_id = vol.id;
    else
      perform public.volunteer_part_open(ev, 'items');
      if it.claimed_count >= it.needed then
        raise exception 'Sorry, "%" is already covered. Please pick something else.', it.name using errcode = 'P0002';
      end if;
      insert into item_signups (item_id, event_id, volunteer_id, note) values (it.id, p_event_id, vol.id, v_note);
    end if;
  end loop;
  return vol.id;
end;
$$;
revoke execute on function public.sign_up_volunteer(uuid, text, text, text, uuid[], boolean, jsonb, jsonb, int) from public, anon, authenticated;
grant execute on function public.sign_up_volunteer(uuid, text, text, text, uuid[], boolean, jsonb, jsonb, int) to service_role;

-- Latest version: 20270212000000_privacy_live_fixes.sql. People added on the form always take shifts: the shift part
-- is checked (with the event locked for share) before anyone is added. Nothing else changes.
do $$
declare
  def text;
  was text;
begin
  -- Gone once the kiosk update (20270307000000) replaced it with p_kiosk_run: nothing to change then.
  if to_regprocedure('public.sign_up_group(uuid, text, text, text, uuid[], boolean, int, jsonb, jsonb, text)') is null then
    return;
  end if;
  def := pg_get_functiondef('public.sign_up_group(uuid, text, text, text, uuid[], boolean, int, jsonb, jsonb, text)'::regprocedure);
  if position('volunteer_part_open' in def) = 0 then
    was := def;
    def := replace(def, '  -- Sign-ups with this email wait for each other',
      E'  -- Anyone added takes shifts: the shift part has to be open (the event is locked for share, as in sign_up_volunteer).\n'
      || E'  if jsonb_array_length(coalesce(p_people, ''[]'')) > 0 then\n'
      || E'    select * into ev from events where id = p_event_id for share;\n'
      || E'    if ev.id is not null then\n'
      || E'      perform public.volunteer_part_open(ev, ''shifts'');\n'
      || E'    end if;\n'
      || E'  end if;\n\n'
      || '  -- Sign-ups with this email wait for each other');
    if def = was then
      raise exception 'sign_up_group: the place for the shift check was not found';
    end if;
    execute def;
  end if;
end $$;

-- Latest version: 20270201000000 or earlier (swap_shift_with_pass). Switching to another shift is picking a shift:
-- refused while the shift part is hidden or closed. Nothing else changes.
do $$
declare
  def text;
  was text;
begin
  def := pg_get_functiondef('public.swap_shift_with_pass(uuid, uuid, uuid[], uuid[])'::regprocedure);
  if position('volunteer_part_open' in def) = 0 then
    was := def;
    def := replace(def, E'  select * into ev from events where id = a.event_id;\n',
      E'  select * into ev from events where id = a.event_id for share;\n  perform public.volunteer_part_open(ev, ''shifts'');\n');
    if def = was then
      raise exception 'swap_shift_with_pass: the place for the shift check was not found';
    end if;
    execute def;
  end if;
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 6. set_volunteer_needs (R3-B3, R3-B11)
-- ---------------------------------------------------------------------------------------------------------------
-- The only way an existing event's checks change. Hosts and co-hosts only (as Details is).
--   1. The event row is locked (a sign-up in flight finishes first; a new one waits, then is refused).
--   2. The same values: nothing happens.
--   3. No sign-ups in the part being dropped (a draft, or a published event nobody signed up for yet): the values
--      change and nothing else. The jobs and items stay, hidden.
--   4. Otherwise the part's sign-ups are deleted, returning who and what;
--   5. the ids are compared with the ones the organizer saw (p_seen_ids). Different: everything rolls back with
--      "Someone just signed up ..." and the page shows the list again;
--   6. one email per person is queued from that returned list (one batch per call), each Coordinator of a hidden
--      job gets one too, the values change, and it all commits together.
-- Returns {changed, batch, people, coordinators, signups}.
create or replace function public.set_volunteer_needs(p_event uuid, p_shifts boolean, p_items boolean, p_seen_ids uuid[] default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  ev       events;
  want_s   boolean := coalesce(p_shifts, false);
  want_i   boolean := coalesce(p_items, false);
  gone_i   jsonb := '[]';
  gone_s   jsonb := '[]';
  got      uuid[];
  seen     uuid[];
  bid      uuid := gen_random_uuid();
  n_people integer := 0;
  n_coords integer := 0;
begin
  if p_event is null or not public.is_event_admin(p_event) then
    raise exception 'Only the event''s hosts can change what you need help with.' using errcode = '42501';
  end if;
  select * into ev from events where id = p_event for update;
  if ev.id is null or ev.event_type::text <> 'volunteer' then
    raise exception 'This is only for volunteer events.' using errcode = 'P0001';
  end if;
  if ev.uses_shifts = want_s and ev.uses_items = want_i then
    return jsonb_build_object('changed', false, 'batch', null, 'people', 0, 'signups', 0);
  end if;
  if ev.status::text <> 'draft' and not want_s and not want_i then
    raise exception 'Keep at least one checked while the event is published.' using errcode = 'P0001';
  end if;

  perform set_config('app.part_hidden', 'part_hidden', true);
  if ev.uses_items and not want_i then
    with gone as (
      delete from item_signups s
       using station_items i, stations st
       where s.item_id = i.id and i.station_id = st.id and st.event_id = p_event and st.signup_kind = 'items'
      returning s.id, s.volunteer_id, i.name as line
    )
    select coalesce(jsonb_agg(jsonb_build_object('id', id, 'v', volunteer_id, 'line', line)), '[]') into gone_i from gone;
  end if;
  if ev.uses_shifts and not want_s then
    with gone as (
      delete from volunteer_assignments va
       using shifts sh, stations st
       where va.shift_id = sh.id and sh.station_id = st.id and st.event_id = p_event and st.signup_kind = 'shifts'
      returning va.id, va.volunteer_id, va.shift_id,
                st.name || ', ' || to_char(sh.starts_at at time zone ev.timezone, 'Dy, Mon FMDD, FMHH12:MI AM') as line
    )
    select coalesce(jsonb_agg(jsonb_build_object('id', id, 'v', volunteer_id, 'shift', shift_id, 'line', line)), '[]') into gone_s from gone;
    update shifts sh set registered_count = greatest(sh.registered_count - g.n, 0)
      from (select (x ->> 'shift')::uuid as shift_id, count(*)::int as n from jsonb_array_elements(gone_s) x group by 1) g
     where sh.id = g.shift_id;
  end if;
  perform set_config('app.part_hidden', '', true);

  -- The list the organizer saw must be the list canceled.
  select coalesce(array_agg(x order by x), '{}') into got
    from (select (j ->> 'id')::uuid as x from jsonb_array_elements(gone_i || gone_s) j) q;
  select coalesce(array_agg(distinct x order by x), '{}') into seen from unnest(coalesce(p_seen_ids, '{}')) x;
  if got is distinct from seen then
    raise exception 'Someone just signed up. The list below is updated. Check it before you continue' using errcode = 'FC409';
  end if;

  if jsonb_array_length(gone_i || gone_s) > 0 then
    -- One email per address and part: each person's own address, or (someone added on another's form, with none) the
    -- address of whoever signed them up. Their picks are copied now, so the email says exactly what was canceled.
    insert into signup_change_emails (event_id, batch, kind, to_email, greet_name, what_changed, created_by)
    select p_event, bid, k.kind, k.to_email, min(k.greet), left(string_agg(distinct k.line, '; '), 2000), auth.uid()
      from (
        select g.kind, coalesce(v.email, v.contact_email, b.email, b.contact_email) as to_email,
               split_part(btrim(case when v.email is null and v.contact_email is null and b.id is not null then b.full_name else v.full_name end), ' ', 1) as greet,
               case when v.email is null and v.contact_email is null and b.id is not null then v.full_name || ': ' else '' end || g.line as line
          from (select 'items_hidden' as kind, (x ->> 'v')::uuid as v, x ->> 'line' as line from jsonb_array_elements(gone_i) x
                union all
                select 'shifts_hidden', (x ->> 'v')::uuid, x ->> 'line' from jsonb_array_elements(gone_s) x) g
          join volunteers v on v.id = g.v
          left join volunteers b on b.id = v.contact_id
      ) k
     where coalesce(btrim(k.to_email::text), '') <> ''
     group by k.kind, k.to_email
    on conflict (batch, to_email, kind) do nothing;
    get diagnostics n_people = row_count;
  end if;

  -- Each Coordinator of a hidden job, when the event had shift sign-ups (R3-B11): one email, read-only from now on.
  if jsonb_array_length(gone_s) > 0 then
    insert into signup_change_emails (event_id, batch, kind, to_email, greet_name, what_changed, created_by)
    select p_event, bid, 'job_hidden', p.email, min(split_part(btrim(coalesce(p.full_name, '')), ' ', 1)),
           left(string_agg(distinct st.name, ', '), 2000), auth.uid()
      from station_leads l
      join stations st on st.id = l.station_id
      join profiles p on p.id = l.user_id
     where st.event_id = p_event and st.signup_kind = 'shifts'
     group by p.email
    on conflict (batch, to_email, kind) do nothing;
    get diagnostics n_coords = row_count;
  end if;

  perform set_config('app.needs_change', 'on', true);
  update events set uses_shifts = want_s, uses_items = want_i,
                    shifts_signup_closed = case when want_s and not ev.uses_shifts then false else shifts_signup_closed end,
                    items_signup_closed = case when want_i and not ev.uses_items then false else items_signup_closed end
   where id = p_event;
  perform set_config('app.needs_change', '', true);
  -- A published event keeps something volunteers can sign up for.
  perform public.keep_a_showing_job(p_event, null);

  return jsonb_build_object('changed', true,
                            'batch', case when n_people + n_coords > 0 then bid end,
                            'people', n_people,
                            'coordinators', n_coords,
                            'signups', jsonb_array_length(gone_i || gone_s));
end;
$$;
revoke execute on function public.set_volunteer_needs(uuid, boolean, boolean, uuid[]) from public, anon;
grant execute on function public.set_volunteer_needs(uuid, boolean, boolean, uuid[]) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 7. Close and reopen a part (R3-B10)
-- ---------------------------------------------------------------------------------------------------------------
-- Hosts and co-hosts only. Everyone signed up keeps their sign-up, nobody is emailed, and nobody new can pick from
-- that part (sign_up_volunteer refuses). Returns whether anything changed.
create or replace function public.set_part_signup_closed(p_event uuid, p_part text, p_closed boolean)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  ev events;
begin
  if p_event is null or not public.is_event_admin(p_event) then
    raise exception 'Only the event''s hosts can close or reopen sign-up.' using errcode = '42501';
  end if;
  if p_part not in ('items', 'shifts') then
    raise exception 'Something went wrong. Reload the page and try again.' using errcode = 'P0001';
  end if;
  select * into ev from events where id = p_event for update;
  if ev.event_type::text <> 'volunteer' then
    raise exception 'This is only for volunteer events.' using errcode = 'P0001';
  end if;
  if (p_part = 'items' and ev.items_signup_closed = coalesce(p_closed, false))
     or (p_part = 'shifts' and ev.shifts_signup_closed = coalesce(p_closed, false)) then
    return false;
  end if;
  perform set_config('app.needs_change', 'on', true);
  if p_part = 'items' then
    update events set items_signup_closed = coalesce(p_closed, false) where id = p_event;
  else
    update events set shifts_signup_closed = coalesce(p_closed, false) where id = p_event;
  end if;
  perform set_config('app.needs_change', '', true);
  return true;
end;
$$;
revoke execute on function public.set_part_signup_closed(uuid, text, boolean) from public, anon;
grant execute on function public.set_part_signup_closed(uuid, text, boolean) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 11. Copies carry both checks (R3-B9)
-- ---------------------------------------------------------------------------------------------------------------
-- Latest version: 20270219000000_volunteer_setup_fixes.sql. Adds the checks; per-part close starts open in a copy.
create or replace function public.event_copies_keep_extras()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  src public.events;
  dst public.events;
begin
  select * into src from events where id = new.source_event_id;
  select * into dst from events where id = new.event_id;
  if src.id is null or dst.id is null then
    return null;
  end if;
  if src.event_type::text = 'volunteer' and dst.event_type::text = 'volunteer' then
    perform set_config('app.needs_change', 'on', true);
    update events set uses_shifts = src.uses_shifts, uses_items = src.uses_items,
                      shifts_signup_closed = false, items_signup_closed = false
     where id = dst.id;
    perform set_config('app.needs_change', '', true);
  end if;
  if src.volunteer_signup_opens_at is not null and dst.volunteer_signup_opens_on is not null
     and dst.volunteer_signup_opens_on = src.volunteer_signup_opens_on + new.days_moved then
    begin
      update events set volunteer_signup_opens_at = src.volunteer_signup_opens_at where id = dst.id;
    exception when sqlstate 'P0001' then
      update events set volunteer_signup_open = false, volunteer_signup_opens_on = null, volunteer_signup_opens_at = null where id = dst.id;
    end;
  end if;
  -- Item notes: the same list (by its place and kind) and the same item (by its place and name).
  update station_items di
     set host_note = si.host_note
    from station_items si
    join stations ss on ss.id = si.station_id
    join stations ds on ds.event_id = dst.id and ds.sort_order = ss.sort_order and ds.signup_kind is not distinct from ss.signup_kind
   where ss.event_id = src.id and si.host_note is not null
     and di.station_id = ds.id and di.sort_order = si.sort_order and di.name = si.name and di.host_note is null;
  return null;
end;
$$;
revoke execute on function public.event_copies_keep_extras() from public, anon, authenticated;
drop trigger if exists event_copies_keep_extras on public.event_copies;
create trigger event_copies_keep_extras
  after insert on public.event_copies
  for each row execute function public.event_copies_keep_extras();
