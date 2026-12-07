-- Volunteer event setup: fixes from the part 2 built-page check (docs/design-reviews/2026-12-06-volunteer-setup-built-2.md;
-- owner rows 21 and 23 in docs/design-decisions/2026-12-06-volunteer-event.md). Safe to run twice.
--
--   1. Invited Coordinators' names can be read (invitations.invitee_name): the setup pages showed nobody invited.
--   2. The sign-up opening time is checked on the event's first day only, and moving the event's dates moves the day
--      and its time together (they no longer refuse each other). A copy keeps the time with its moved day.
--   3. A copy marks Items to bring and Coordinators as copied only when something was copied there, and keeps each
--      item's note.
--   4. Items to bring: a new list and a new item each take a request id, so a double tap or a retry adds one.
--   5. The organization page says the opening time, as every other page does.
--   6. "Also coordinates" keeps the order of the jobs it's given (the first stays the invitation's main job).

-- ---------------------------------------------------------------------------------------------------------------
-- 1. Invited Coordinators' names
-- ---------------------------------------------------------------------------------------------------------------
-- Part 2 granted insert on the column but not select, so every read of it was refused. Rows stay behind the
-- invitations policies (an event's hosts see its own invitations).
grant select (invitee_name) on public.invitations to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 2. The opening time, and moving the event's dates
-- ---------------------------------------------------------------------------------------------------------------
-- Latest version: 20270218000000_volunteer_setup_part2.sql. Only a day that is the event's first day has a time to
-- check (before the event starts); on any later day sign-up already opened before it.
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
        and new.volunteer_signup_opens_on = (new.window_start at time zone new.timezone)::date
        and new.volunteer_signup_opens_on + new.volunteer_signup_opens_at >= (new.window_start at time zone new.timezone) then
    raise exception 'Pick a time before the event starts (%).', to_char(new.window_start at time zone new.timezone, 'Mon FMDD at FMHH12:MI AM')
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function public.events_signup_time_check() from public, anon, authenticated;

-- Latest version: 20270209000000_volunteer_signup_opens_on.sql. The dates and the opening day (with its time) now
-- change in one update, so the time check sees them together. A day still to come moves by the same days and keeps
-- its time; one that no longer fits (today or past, after the last day, a fair's day on or after fair day, or a time
-- that would now be at or after the event starts) is cleared and sign-up stays closed: it never opens sooner than
-- planned. A day that has come already is left alone.
create or replace function public.reschedule_event(
  p_event_id      uuid,
  p_starts_on     date,
  p_ends_on       date,
  p_window_start  timestamptz,
  p_window_end    timestamptz,
  p_timezone      text
)
returns void
language plpgsql security invoker set search_path = public
as $$
declare
  old_ev    public.events;
  day_shift int;
  moved     date;
  v_open    boolean;
  v_day     date;
  v_time    time;
begin
  select * into old_ev from events where id = p_event_id;
  if old_ev.starts_on is null then
    raise exception 'Event not found' using errcode = 'P0001';
  end if;
  day_shift := p_starts_on - old_ev.starts_on;
  v_open := old_ev.volunteer_signup_open;
  v_day := old_ev.volunteer_signup_opens_on;
  v_time := old_ev.volunteer_signup_opens_at;

  if old_ev.volunteer_signup_open and old_ev.volunteer_signup_opens_on > (now() at time zone old_ev.timezone)::date then
    moved := old_ev.volunteer_signup_opens_on + day_shift;
    if moved <= (now() at time zone p_timezone)::date or moved > p_ends_on
       or (old_ev.event_type::text = 'fair' and moved >= p_starts_on)
       or (v_time is not null and p_window_start is not null and moved = (p_window_start at time zone p_timezone)::date
           and moved + v_time >= (p_window_start at time zone p_timezone)) then
      v_open := false;
      v_day := null;
      v_time := null;
    else
      v_day := moved;
    end if;
  end if;

  update events
     set starts_on = p_starts_on, ends_on = p_ends_on,
         window_start = p_window_start, window_end = p_window_end, timezone = p_timezone,
         volunteer_signup_open = v_open, volunteer_signup_opens_on = v_day, volunteer_signup_opens_at = v_time
   where id = p_event_id;
  if not found then
    raise exception 'You don''t have permission to change this event' using errcode = '42501';
  end if;

  if day_shift <> 0 or old_ev.timezone <> p_timezone then
    update shifts
       set starts_at = ((starts_at at time zone old_ev.timezone) + make_interval(days => day_shift)) at time zone p_timezone,
           ends_at   = ((ends_at   at time zone old_ev.timezone) + make_interval(days => day_shift)) at time zone p_timezone
     where event_id = p_event_id;
  end if;
end;
$$;
revoke execute on function public.reschedule_event(uuid, date, date, timestamptz, timestamptz, text) from public, anon;
grant execute on function public.reschedule_event(uuid, date, date, timestamptz, timestamptz, text) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 2 and 3. A copy keeps the opening time with its day, and each item's note
-- ---------------------------------------------------------------------------------------------------------------
-- Runs when duplicate_event records the copy (after everything is copied). The time comes over only when the day
-- moved with the copy. If it would now be at or after the event starts, the day is cleared with it and sign-up stays
-- closed until it's opened (it never opens sooner than planned).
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

-- Latest version: 20270218000000_volunteer_setup_part2.sql. Items to bring and Coordinators say "Copied: check it"
-- only when the copy has a list of items, or a Coordinator (on the team or invited).
create or replace function public.event_copy_steps_volunteer_extra()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.step = 'jobs' and exists (select 1 from events e where e.id = new.event_id and e.event_type::text = 'volunteer') then
    if exists (select 1 from stations s where s.event_id = new.event_id and s.signup_kind = 'items') then
      insert into event_copy_steps (event_id, step) values (new.event_id, 'things') on conflict do nothing;
    end if;
    if exists (select 1 from station_leads l where l.event_id = new.event_id)
       or exists (select 1 from invitations i where i.event_id = new.event_id and i.role = 'section_lead' and i.accepted_at is null) then
      insert into event_copy_steps (event_id, step) values (new.event_id, 'coords') on conflict do nothing;
    end if;
  end if;
  return null;
end;
$$;
revoke execute on function public.event_copy_steps_volunteer_extra() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 4. Items to bring: a list and an item, once per request id
-- ---------------------------------------------------------------------------------------------------------------
-- A new list of items (a job whose sign-up is items, not shifts), last in the event's order.
create or replace function public.add_item_list(p_event uuid, p_name text, p_request_id uuid default null)
returns uuid
language plpgsql security invoker set search_path = public
as $$
declare
  nm   text := btrim(coalesce(p_name, ''));
  v    jsonb;
  v_id uuid;
begin
  if nm = '' then
    raise exception 'Add the list''s name.' using errcode = 'P0001';
  end if;
  if char_length(nm) > 80 then
    raise exception 'Keep the list''s name to 80 characters.' using errcode = 'P0001';
  end if;
  if not public.can_manage_volunteers(p_event) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  v := public.setup_request_claim(p_request_id);
  if v is not null then
    return (v ->> 'list')::uuid;
  end if;
  insert into stations (event_id, name, signup_kind, sort_order)
  values (p_event, nm, 'items', (select coalesce(max(sort_order), -1) + 1 from stations where event_id = p_event))
  returning id into v_id;
  perform public.setup_request_done(p_request_id, jsonb_build_object('list', v_id));
  return v_id;
end;
$$;
revoke execute on function public.add_item_list(uuid, text, uuid) from public, anon;
grant execute on function public.add_item_list(uuid, text, uuid) to authenticated;

-- An item on a list (the event's first list when none is given, made as "Items to bring" if there's none yet). The
-- same name on the same list gives back the item already there.
create or replace function public.add_item(p_event uuid, p_list uuid, p_name text, p_needed int default 1, p_request_id uuid default null)
returns table (item_id uuid, list_id uuid)
language plpgsql security invoker set search_path = public
as $$
declare
  nm     text := btrim(coalesce(p_name, ''));
  v      jsonb;
  v_list uuid := p_list;
  v_item uuid;
begin
  if nm = '' then
    raise exception 'Add the item''s name.' using errcode = 'P0001';
  end if;
  if char_length(nm) > 100 then
    raise exception 'Keep the item''s name to 100 characters.' using errcode = 'P0001';
  end if;
  if p_needed is null or p_needed < 1 or p_needed > 500 then
    raise exception 'Enter a number from 1 to 500.' using errcode = 'P0001';
  end if;
  if not public.can_manage_volunteers(p_event) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  v := public.setup_request_claim(p_request_id);
  if v is not null then
    return query select (v ->> 'item')::uuid, (v ->> 'list')::uuid;
    return;
  end if;
  if v_list is null then
    select s.id into v_list from stations s where s.event_id = p_event and s.signup_kind = 'items' order by s.sort_order, s.created_at limit 1;
    if v_list is null then
      insert into stations (event_id, name, signup_kind, sort_order)
      values (p_event, 'Items to bring', 'items', (select coalesce(max(sort_order), -1) + 1 from stations where event_id = p_event))
      returning id into v_list;
    end if;
  elsif not exists (select 1 from stations s where s.id = v_list and s.event_id = p_event and s.signup_kind = 'items') then
    raise exception 'That list isn''t in this event.' using errcode = '42501';
  end if;
  select i.id into v_item from station_items i where i.station_id = v_list and lower(btrim(i.name)) = lower(nm) limit 1;
  if v_item is null then
    insert into station_items (station_id, event_id, name, needed, sort_order)
    values (v_list, p_event, nm, p_needed, (select count(*) from station_items where station_id = v_list))
    returning id into v_item;
  end if;
  perform public.setup_request_done(p_request_id, jsonb_build_object('item', v_item, 'list', v_list));
  return query select v_item, v_list;
end;
$$;
revoke execute on function public.add_item(uuid, uuid, text, int, uuid) from public, anon;
grant execute on function public.add_item(uuid, uuid, text, int, uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 5. The organization page says the opening time
-- ---------------------------------------------------------------------------------------------------------------
-- Latest version: 20270216000000_my_events.sql (or earlier). Adds 'opens_at' ("19:00", or null for the start of the
-- day) beside 'opens_on'. Nothing else changes.
do $$
declare
  def text;
begin
  def := pg_get_functiondef('public.org_page_listing(text, uuid, uuid[], integer)'::regprocedure);
  if position('''opens_at''' in def) = 0 then
    def := replace(def, '''opens_on'', r.opens_on,',
                   '''opens_on'', r.opens_on, ''opens_at'', case when r.opens_on is not null then (select to_char(e.volunteer_signup_opens_at, ''HH24:MI'') from public.events e where e.id = r.event_id) end,');
    execute def;
  end if;
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 6. "Also coordinates" keeps the jobs in the order given
-- ---------------------------------------------------------------------------------------------------------------
-- Latest version: 20270218000000_volunteer_setup_part2.sql. "select distinct" could reorder the jobs, so the main
-- job (station_id) changed at random; now repeats are dropped and the first job stays first.
create or replace function public.invitation_set_jobs(p_invitation uuid, p_stations uuid[])
returns void
language plpgsql security definer set search_path = public
as $$
declare
  inv invitations;
  jobs uuid[] := array(select u.x from unnest(coalesce(p_stations, '{}')) with ordinality u(x, n)
                        where u.x is not null group by u.x order by min(u.n));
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
  if exists (select 1 from unnest(jobs) x where not exists (select 1 from stations s where s.id = x and s.event_id = inv.event_id)) then
    raise exception 'Those jobs aren''t all in this event.' using errcode = '42501';
  end if;
  update invitations set station_id = jobs[1], extra_station_ids = jobs[2:] where id = inv.id;
end;
$$;
revoke execute on function public.invitation_set_jobs(uuid, uuid[]) from public, anon;
grant execute on function public.invitation_set_jobs(uuid, uuid[]) to authenticated, service_role;
