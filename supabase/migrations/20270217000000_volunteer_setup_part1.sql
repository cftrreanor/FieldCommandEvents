-- Volunteer event setup, part 1: steps 1 and 2 and the Add a job flow
-- (docs/design-specs/2026-12-06-volunteer-setup.md, build notes B1–B5; owner decisions 6, 7, 9, 10, and 16 in
-- docs/design-decisions/2026-12-06-volunteer-event.md). Safe to run twice.
--
--   B1  A draft saves once it has a name and a date. Its times and place can wait (window_start, window_end, and
--       venue_address may be empty while it's a draft), and publishing says which is missing. Step 1 makes the
--       draft once, from one call with a request id (a double tap makes one event), with a stand-in link
--       ("draft-…"); the public link is made from the name when it's published.
--   B2  Shift versions: shifts.version, kept by a trigger (sign-ups don't count), and who changed it and when in
--       shift_changes, which only the event's volunteer managers read.
--       save_shift() refuses a save made from an older version; shift_last_change() says who changed it and how.
--   B3  add_shifts(): adds shifts to one or more jobs without replacing any. 1–500 spots on a shift, everywhere.
--   B4  add_jobs(): up to 50 jobs from a pasted list. add_job_with_shifts(): a job and its shifts, all or nothing.
--       Each add takes a request id (setup_requests), so a retry or a second tap adds nothing twice.
--   B5  reorder_stations(): the whole job order in one call, for the event's volunteer managers only.

-- ---------------------------------------------------------------------------------------------------------------
-- B1. Name-and-date drafts
-- ---------------------------------------------------------------------------------------------------------------
alter table public.events alter column window_start drop not null;
alter table public.events alter column window_end drop not null;
alter table public.events alter column venue_address drop not null;

-- Which save made what, by request id, so a double tap or a retried save never makes a second draft, job, or set
-- of shifts: step 1's first save (event_id), and Jobs and shifts' adds (result). Its own table: anon reads every
-- events column of a published event, so nothing about who made it or how goes on events.
create table if not exists public.setup_requests (
  created_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  request_id uuid not null,
  event_id   uuid references public.events (id) on delete cascade,
  result     jsonb,
  created_at timestamptz not null default now(),
  primary key (created_by, request_id)
);
alter table public.setup_requests enable row level security;
drop policy if exists setup_requests_own on public.setup_requests;
create policy setup_requests_own on public.setup_requests
  for all to authenticated using (created_by = auth.uid()) with check (created_by = auth.uid());
revoke all on public.setup_requests from public, anon, authenticated;
grant select, insert, update on public.setup_requests to authenticated;
grant all on public.setup_requests to service_role;

-- Claims a request id for this person. Null: it's new, go ahead (and record the result with setup_request_done).
-- Otherwise the result the first call recorded. A second call while the first is still running waits for it here.
create or replace function public.setup_request_claim(p_request_id uuid)
returns jsonb
language plpgsql security invoker set search_path = public
as $$
declare
  v jsonb;
begin
  if p_request_id is null then
    return null;
  end if;
  insert into setup_requests (created_by, request_id) values (auth.uid(), p_request_id) on conflict do nothing;
  if found then
    return null;
  end if;
  select coalesce(result, to_jsonb(event_id), 'null'::jsonb) into v from setup_requests where created_by = auth.uid() and request_id = p_request_id;
  return coalesce(v, 'null'::jsonb);
end;
$$;
revoke execute on function public.setup_request_claim(uuid) from public, anon;
grant execute on function public.setup_request_claim(uuid) to authenticated;

create or replace function public.setup_request_done(p_request_id uuid, p_result jsonb)
returns void
language sql security invoker set search_path = public
as $$
  update setup_requests set result = p_result where created_by = auth.uid() and request_id = p_request_id;
$$;
revoke execute on function public.setup_request_done(uuid, jsonb) from public, anon;
grant execute on function public.setup_request_done(uuid, jsonb) to authenticated;

-- Only a draft may be without its times or place.
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'events_live_has_times_and_place' and conrelid = 'public.events'::regclass) then
    alter table public.events add constraint events_live_has_times_and_place
      check (status = 'draft' or (window_start is not null and window_end is not null and venue_address is not null));
  end if;
end $$;

-- What a volunteer event still needs from Details before it can publish, in words (null: nothing).
create or replace function public.event_details_missing(p_type text, p_window_start timestamptz, p_window_end timestamptz, p_venue_address text)
returns text
language sql immutable set search_path = public
as $$
  select case
    when p_window_start is null or p_window_end is null then 'Add the event''s start and end times before you publish.'
    when p_type = 'volunteer' and coalesce(btrim(p_venue_address), '') = '' then 'Add where the event happens before you publish.'
  end;
$$;
revoke execute on function public.event_details_missing(text, timestamptz, timestamptz, text) from public, anon;
grant execute on function public.event_details_missing(text, timestamptz, timestamptz, text) to authenticated, service_role;

-- Latest version: 20261223000000_packages.sql. The missing times or place are named first, before the package check
-- (publish_gate uses up an event pass when it allows publishing, so it only runs once the event is ready).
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

-- A draft made by step 1 has a stand-in link ("draft-" and 12 letters and digits). Publishing gives it its real one,
-- from the name as it is then: never from a half-typed name. Runs as the owner so it can see every event's link.
create or replace function public.events_slug_at_publish()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  base text;
  candidate text;
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published')
     and new.slug::text ~ '^draft-[0-9a-f]{12}$' then
    base := left(btrim(regexp_replace(lower(coalesce(new.name, '')), '[^a-z0-9]+', '-', 'g'), '-'), 48);
    base := btrim(base, '-');
    if base = '' then base := 'event'; end if;
    loop
      candidate := base || '-' || substr(md5(random()::text), 1, 4);
      exit when not exists (select 1 from events where slug = candidate);
    end loop;
    new.slug := candidate;
  end if;
  return new;
end;
$$;
revoke execute on function public.events_slug_at_publish() from public, anon, authenticated;
drop trigger if exists events_slug_at_publish on public.events;
create trigger events_slug_at_publish
  before insert or update of status on public.events
  for each row execute function public.events_slug_at_publish();

-- Step 1's first save: makes the draft, once per request id, and returns its id. Runs as the caller, so the usual
-- rules apply (only the account's hosts make events; the kind has to be in the package or tried as a draft).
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
  p_public_notes   text default null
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
                      venue_name, venue_address, venue_place_id, venue_lat, venue_lng, public_notes, created_by)
  values (p_org, btrim(p_name), 'draft-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12), 'draft', 'volunteer',
          p_timezone, p_starts_on, coalesce(p_ends_on, p_starts_on), p_window_start, p_window_end,
          nullif(btrim(p_venue_name), ''), nullif(btrim(p_venue_address), ''), p_venue_place_id, p_venue_lat, p_venue_lng,
          nullif(btrim(p_public_notes), ''), auth.uid())
  returning id into v_id;
  update setup_requests set event_id = v_id where created_by = auth.uid() and request_id = p_request_id;
  return v_id;
end;
$$;
revoke execute on function public.create_volunteer_draft(uuid, uuid, text, date, date, text, timestamptz, timestamptz, text, text, text, double precision, double precision, text) from public, anon;
grant execute on function public.create_volunteer_draft(uuid, uuid, text, date, date, text, timestamptz, timestamptz, text, text, text, double precision, double precision, text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- B2. Shift versions
-- ---------------------------------------------------------------------------------------------------------------
-- The version is on the shift (no column grant: only the trigger below writes it). Who changed it and when are in
-- their own table that only the event's volunteer managers read: anon reads every shifts column of a published
-- event, and a name is nobody else's business.
alter table public.shifts add column if not exists version int not null default 1;
create table if not exists public.shift_changes (
  shift_id   uuid primary key references public.shifts (id) on delete cascade,
  event_id   uuid not null references public.events (id) on delete cascade,
  changed_at timestamptz not null default now(),
  changed_by uuid references public.profiles (id) on delete set null
);
create index if not exists shift_changes_event_id_idx on public.shift_changes (event_id);
alter table public.shift_changes enable row level security;
drop policy if exists shift_changes_managers_read on public.shift_changes;
create policy shift_changes_managers_read on public.shift_changes
  for select to authenticated using (public.can_manage_volunteers(event_id));
revoke all on public.shift_changes from public, anon, authenticated;
grant select on public.shift_changes to authenticated;
grant all on public.shift_changes to service_role;

-- A change to a shift's time, spots, name, or duties is a new version. Sign-ups (registered_count) and anything
-- else leave the version as it was, and nobody can set it by hand.
create or replace function public.shifts_track_changes()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    new.version := 1;
  elsif (new.starts_at, new.ends_at, new.max_capacity, new.title, coalesce(new.description, ''))
        is distinct from (old.starts_at, old.ends_at, old.max_capacity, old.title, coalesce(old.description, '')) then
    new.version := old.version + 1;
  else
    new.version := old.version;
  end if;
  return new;
end;
$$;
revoke execute on function public.shifts_track_changes() from public, anon, authenticated;
drop trigger if exists shifts_track_changes on public.shifts;
create trigger shifts_track_changes
  before insert or update on public.shifts
  for each row execute function public.shifts_track_changes();

-- Who made each new version, and when (runs as the owner: nobody writes shift_changes directly).
create or replace function public.shifts_record_change()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if tg_op = 'INSERT' or new.version is distinct from old.version then
    insert into shift_changes (shift_id, event_id, changed_at, changed_by)
    values (new.id, new.event_id, now(), auth.uid())
    on conflict (shift_id) do update set event_id = excluded.event_id, changed_at = excluded.changed_at, changed_by = excluded.changed_by;
  end if;
  return null;
end;
$$;
revoke execute on function public.shifts_record_change() from public, anon, authenticated;
drop trigger if exists shifts_record_change on public.shifts;
create trigger shifts_record_change
  after insert or update on public.shifts
  for each row execute function public.shifts_record_change();

-- One limit for spots on a shift, everywhere: 1 to 500.
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'shifts_spots_at_most_500' and conrelid = 'public.shifts'::regclass) then
    alter table public.shifts add constraint shifts_spots_at_most_500 check (max_capacity <= 500) not valid;
  end if;
  -- Checked against every shift already there too. A shift over 500 (none are expected) keeps the check for new
  -- saves only, and says so, rather than changing anyone's shift.
  if exists (select 1 from public.shifts where max_capacity > 500) then
    raise notice 'Some shifts have more than 500 spots: the 500 limit applies to new saves only.';
  else
    alter table public.shifts validate constraint shifts_spots_at_most_500;
  end if;
end $$;

-- Saving a shift from the version that was read. A newer version (someone else saved first) is refused with
-- 40001, and the page asks shift_last_change() what changed. Runs as the caller (volunteer managers only).
create or replace function public.save_shift(
  p_shift       uuid,
  p_version     int,
  p_starts_at   timestamptz,
  p_ends_at     timestamptz,
  p_capacity    int,
  p_description text
)
returns int
language plpgsql security invoker set search_path = public
as $$
declare
  v_new int;
begin
  if p_capacity is null or p_capacity < 1 or p_capacity > 500 then
    raise exception 'Volunteers per shift: 1 to 500.' using errcode = 'P0001';
  end if;
  if p_ends_at <= p_starts_at then
    raise exception 'End time must be after the start time.' using errcode = 'P0001';
  end if;
  update shifts
     set starts_at = p_starts_at, ends_at = p_ends_at, max_capacity = p_capacity, description = nullif(btrim(p_description), '')
   where id = p_shift and version = p_version
  returning version into v_new;
  if v_new is null then
    if not exists (select 1 from shifts sh where sh.id = p_shift and public.can_manage_volunteers(sh.event_id)) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    if exists (select 1 from shifts where id = p_shift) then
      raise exception 'Someone else changed this shift first.' using errcode = '40001';
    end if;
    raise exception 'That shift isn''t there anymore, or you can''t change it.' using errcode = 'P0002';
  end if;
  return v_new;
end;
$$;
revoke execute on function public.save_shift(uuid, int, timestamptz, timestamptz, int, text) from public, anon;
grant execute on function public.save_shift(uuid, int, timestamptz, timestamptz, int, text) to authenticated;

-- A shift as it is now, with who last changed it (by name, and whether it was you: a second tap of Save shift
-- counts as saved), for the event's volunteer managers only.
drop function if exists public.shift_last_change(uuid);
create or replace function public.shift_last_change(p_shift uuid)
returns table (version int, changed_at timestamptz, changed_by_name text, mine boolean, starts_at timestamptz, ends_at timestamptz,
               max_capacity int, description text, registered_count int)
language sql stable security definer set search_path = public
as $$
  select sh.version, c.changed_at, coalesce(nullif(btrim(p.full_name), ''), 'Someone on your team'), coalesce(c.changed_by = auth.uid(), false),
         sh.starts_at, sh.ends_at, sh.max_capacity, sh.description, sh.registered_count
    from shifts sh
    left join shift_changes c on c.shift_id = sh.id
    left join profiles p on p.id = c.changed_by
   where sh.id = p_shift and auth.uid() is not null and public.can_manage_volunteers(sh.event_id);
$$;
revoke execute on function public.shift_last_change(uuid) from public, anon;
grant execute on function public.shift_last_change(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- B3. Adding shifts (never replacing)
-- ---------------------------------------------------------------------------------------------------------------
-- p_shifts: [{"starts_at": "...", "ends_at": "...", "max_capacity": 2, "title": null, "description": null}, …].
-- Each shift goes onto every job in p_stations ("Use these shifts for other jobs too"); all the jobs must be one
-- event's. A shift may run past midnight (it has its own start and end). Up to 200 shifts in all (shifts × jobs).
-- With a request id, a retry (or a second tap) adds nothing more and returns the first call's count. Runs as the
-- caller; returns how many.
drop function if exists public.add_shifts(uuid[], jsonb);
create or replace function public.add_shifts(p_stations uuid[], p_shifts jsonb, p_request_id uuid default null)
returns int
language plpgsql security invoker set search_path = public
as $$
declare
  v_event uuid;
  v_tz text;
  v_jobs int;
  v_seen int;
  s jsonb;
  st uuid;
  v_start timestamptz;
  v_end timestamptz;
  v_cap int;
  v_hour int;
  v_done jsonb;
  n int := 0;
begin
  v_jobs := (select count(distinct x) from unnest(coalesce(p_stations, '{}'::uuid[])) x);
  if v_jobs = 0 or jsonb_typeof(p_shifts) is distinct from 'array' or jsonb_array_length(p_shifts) = 0 then
    raise exception 'Add at least one shift.' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p_shifts) * v_jobs > 200 then
    raise exception 'Add up to 200 shifts at a time. That''s %.', jsonb_array_length(p_shifts) * v_jobs using errcode = 'P0001';
  end if;
  v_done := public.setup_request_claim(p_request_id);
  if v_done is not null then
    return coalesce((v_done ->> 'added')::int, 0);
  end if;
  select count(*), min(event_id::text)::uuid into v_seen, v_event from stations where id = any(p_stations);
  if v_seen <> v_jobs then
    raise exception 'One of those jobs isn''t there anymore, or you can''t change it.' using errcode = '42501';
  end if;
  if (select count(distinct event_id) from stations where id = any(p_stations)) <> 1 then
    raise exception 'Those jobs belong to different events.' using errcode = '42501';
  end if;
  if not public.can_manage_volunteers(v_event) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select timezone into v_tz from events where id = v_event;
  for s in select value from jsonb_array_elements(p_shifts) loop
    v_start := (s->>'starts_at')::timestamptz;
    v_end := (s->>'ends_at')::timestamptz;
    v_cap := (s->>'max_capacity')::int;
    if v_start is null or v_end is null or v_end <= v_start then
      raise exception 'Each shift needs a start time and a later end time.' using errcode = 'P0001';
    end if;
    if v_cap is null or v_cap < 1 or v_cap > 500 then
      raise exception 'Volunteers per shift: 1 to 500.' using errcode = 'P0001';
    end if;
    v_hour := extract(hour from v_start at time zone v_tz)::int;
    foreach st in array (select array_agg(distinct x) from unnest(p_stations) x) loop
      insert into shifts (station_id, title, description, starts_at, ends_at, max_capacity)
      values (st,
              coalesce(nullif(btrim(s->>'title'), ''), case when v_hour < 12 then 'Morning shift' when v_hour < 17 then 'Afternoon shift' else 'Evening shift' end),
              nullif(btrim(s->>'description'), ''), v_start, v_end, v_cap);
      n := n + 1;
    end loop;
  end loop;
  perform public.setup_request_done(p_request_id, jsonb_build_object('added', n));
  return n;
end;
$$;
revoke execute on function public.add_shifts(uuid[], jsonb, uuid) from public, anon;
grant execute on function public.add_shifts(uuid[], jsonb, uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- B4. Several jobs at once, and one job with its shifts
-- ---------------------------------------------------------------------------------------------------------------
-- A pasted list: each line trimmed, blank lines dropped, up to 50 jobs, added at the end of the list in order.
-- With a request id, a retry returns the jobs the first call added (and adds none).
drop function if exists public.add_jobs(uuid, text[]);
create or replace function public.add_jobs(p_event uuid, p_names text[], p_request_id uuid default null)
returns table (job_id uuid, job_name text)
language plpgsql security invoker set search_path = public
as $$
declare
  clean text[];
  base int;
  v_done jsonb;
begin
  select coalesce(array_agg(t order by ord), '{}') into clean
    from (select btrim(x) as t, ord from unnest(coalesce(p_names, '{}'::text[])) with ordinality u(x, ord)) z
   where t <> '';
  if cardinality(clean) = 0 then
    raise exception 'Add at least one job name.' using errcode = 'P0001';
  end if;
  if cardinality(clean) > 50 then
    raise exception 'Add up to 50 jobs at a time. This list has %.', cardinality(clean) using errcode = 'P0001';
  end if;
  if exists (select 1 from unnest(clean) n where char_length(n) > 120) then
    raise exception 'Keep each job name to 120 characters.' using errcode = 'P0001';
  end if;
  if not public.can_manage_volunteers(p_event) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  v_done := public.setup_request_claim(p_request_id);
  if v_done is not null then
    return query select (x ->> 'id')::uuid, x ->> 'name' from jsonb_array_elements(coalesce(v_done -> 'jobs', '[]'::jsonb)) x;
    return;
  end if;
  select coalesce(max(sort_order), -1) into base from stations where event_id = p_event;
  with ins as (
    insert into stations (event_id, name, sort_order)
    select p_event, n, base + ord::int from unnest(clean) with ordinality u(n, ord)
    returning id, name, sort_order
  )
  select jsonb_agg(jsonb_build_object('id', ins.id, 'name', ins.name) order by ins.sort_order) into v_done from ins;
  perform public.setup_request_done(p_request_id, jsonb_build_object('jobs', v_done));
  return query select (x ->> 'id')::uuid, x ->> 'name' from jsonb_array_elements(coalesce(v_done, '[]'::jsonb)) x;
end;
$$;
revoke execute on function public.add_jobs(uuid, text[], uuid) from public, anon;
grant execute on function public.add_jobs(uuid, text[], uuid) to authenticated;

-- The Add a job flow's Save job: the job (with what volunteers will do, as its instructions) and its shifts, in one
-- call. If anything is refused, neither is saved. With a request id, a retry returns the job the first call made.
drop function if exists public.add_job_with_shifts(uuid, text, text, jsonb);
create or replace function public.add_job_with_shifts(p_event uuid, p_name text, p_instructions text, p_shifts jsonb, p_request_id uuid default null)
returns uuid
language plpgsql security invoker set search_path = public
as $$
declare
  v_id uuid;
  base int;
  v_done jsonb;
begin
  if coalesce(btrim(p_name), '') = '' then
    raise exception 'Add the job''s name.' using errcode = 'P0001';
  end if;
  if char_length(btrim(p_name)) > 120 then
    raise exception 'Keep the job''s name to 120 characters.' using errcode = 'P0001';
  end if;
  if not public.can_manage_volunteers(p_event) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  v_done := public.setup_request_claim(p_request_id);
  if v_done is not null then
    return (v_done ->> 'job')::uuid;
  end if;
  select coalesce(max(sort_order), -1) + 1 into base from stations where event_id = p_event;
  insert into stations (event_id, name, instructions, sort_order)
  values (p_event, btrim(p_name), nullif(btrim(left(coalesce(p_instructions, ''), 2000)), ''), base)
  returning id into v_id;
  perform public.add_shifts(array[v_id], p_shifts);
  perform public.setup_request_done(p_request_id, jsonb_build_object('job', v_id));
  return v_id;
end;
$$;
revoke execute on function public.add_job_with_shifts(uuid, text, text, jsonb, uuid) from public, anon;
grant execute on function public.add_job_with_shifts(uuid, text, text, jsonb, uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- B5. The job order, in one call
-- ---------------------------------------------------------------------------------------------------------------
-- p_ids is the list in its new order (Move to top, earlier, later, or Undo). Every id must be one of this event's
-- jobs; any job left out keeps its place after them. Only the event's volunteer managers (hosts, Co-hosts, and
-- Volunteer Leads: the people who can already change its jobs).
create or replace function public.reorder_stations(p_event uuid, p_ids uuid[])
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null or not public.can_manage_volunteers(p_event) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_ids), 0) = 0 then
    return;
  end if;
  if exists (select 1 from unnest(p_ids) i where not exists (select 1 from stations s where s.id = i and s.event_id = p_event)) then
    raise exception 'Those jobs aren''t all in this event.' using errcode = '42501';
  end if;
  with wanted as (
    select id, min(ord) as ord from unnest(p_ids) with ordinality u(id, ord) group by id
  ),
  rest as (
    select s.id, (select count(*) from wanted) + row_number() over (order by s.sort_order, s.created_at) as ord
      from stations s
     where s.event_id = p_event and not exists (select 1 from wanted w where w.id = s.id)
  ),
  ranked as (
    select id, row_number() over (order by ord) - 1 as pos from (select id, ord from wanted union all select id, ord from rest) a
  )
  update stations s set sort_order = r.pos::int from ranked r where s.id = r.id and s.sort_order is distinct from r.pos::int;
end;
$$;
revoke execute on function public.reorder_stations(uuid, uuid[]) from public, anon;
grant execute on function public.reorder_stations(uuid, uuid[]) to authenticated;
