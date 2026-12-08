-- Volunteer fixes: "Edit" beside an item's name and a job's name (spec docs/design-specs/2026-12-08-volunteer-fixes.md,
-- build notes B1 and B2; panel finding S3; design lesson L4; engineering lessons E1, E7, E8). Safe to run twice. Run
-- after 20270223000000.
--
--   1. rename_thing(p_thing, p_name): an item's name, and nothing else (its count, note, and sign-ups stay as they are).
--      Trimmed; 1 to 100 characters; refused when another item on the same list has it (any letter case, ignoring
--      spaces at the ends); nothing happens when it's unchanged. Nobody is emailed (owner VF1). Whoever can change the
--      event's items today (can_manage_volunteers: the event's hosts and co-hosts, and Volunteer Leads) can rename one.
--   2. rename_job(p_job, p_name): a job's name, the same way: 1 to 120 characters (as when adding one, owner VB5), one name per event among jobs of the
--      same kind (a list of items called "Teacher lunch" doesn't block a job called that), the same permission.
--   3. Grants: an item's name now changes only through rename_thing (the direct column grant is taken back; the older
--      items editor, updateItem, calls the function too). A job's name keeps its direct grant: band contests' check-in
--      stations, fairs, the older job editor (updateStation), and lists of items (renameThingList) still save it
--      directly. A volunteer event's job pages go through rename_job.
--   4. Either one, when the item or job isn't there (removed earlier, or while it waited its turn), says so (hint
--      'gone') rather than "no permission" or a rename that didn't happen (built check B10, re-check R4). The
--      permission error is only for something that exists and the person can't manage. Nothing private is told: an id
--      that isn't there says only that.
--
-- Both are new (no earlier version to redefine).

-- ---------------------------------------------------------------------------------------------------------------
-- 1. rename_thing
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.rename_thing(p_thing uuid, p_name text)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  nm  text := btrim(coalesce(p_name, ''));
  it  record;
  cur text;
begin
  select i.id, i.event_id, i.station_id, i.name into it from station_items i where i.id = p_thing;
  if not found then
    raise exception 'It was removed a moment ago. Reload the page' using errcode = 'P0001', hint = 'gone';
  end if;
  if not public.can_manage_volunteers(it.event_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if nm = '' then
    raise exception 'Add the item''s name' using errcode = 'P0001', hint = 'empty';
  end if;
  if char_length(nm) > 100 then
    raise exception 'Keep it to 100 characters' using errcode = 'P0001', hint = 'long';
  end if;
  -- One rename on a list at a time, so two people can't give two items the same name at once (E7).
  perform 1 from stations where id = it.station_id for no key update;
  select i.name into cur from station_items i where i.id = p_thing for no key update;
  if not found then
    raise exception 'It was removed a moment ago. Reload the page' using errcode = 'P0001', hint = 'gone';
  end if;
  if cur = nm then
    return nm;
  end if;
  if exists (select 1 from station_items i
              where i.station_id = it.station_id and i.id <> p_thing and lower(btrim(i.name)) = lower(nm)) then
    raise exception '% is already on this list. Use a different name', nm using errcode = 'P0001', hint = 'duplicate';
  end if;
  update station_items set name = nm where id = p_thing;
  return nm;
end;
$$;
revoke execute on function public.rename_thing(uuid, text) from public, anon;
grant execute on function public.rename_thing(uuid, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 2. rename_job
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.rename_job(p_job uuid, p_name text)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  nm  text := btrim(coalesce(p_name, ''));
  j   record;
  cur text;
begin
  select s.id, s.event_id, s.name, s.signup_kind into j from stations s where s.id = p_job;
  if not found then
    raise exception 'It was removed a moment ago. Reload the page' using errcode = 'P0001', hint = 'gone';
  end if;
  if not public.can_manage_volunteers(j.event_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if nm = '' then
    raise exception 'Add the job''s name' using errcode = 'P0001', hint = 'empty';
  end if;
  if char_length(nm) > 120 then
    raise exception 'Keep it to 120 characters' using errcode = 'P0001', hint = 'long';
  end if;
  -- One rename in an event at a time (the event's row), so two jobs can't take the same name at once (E7).
  perform 1 from events where id = j.event_id for no key update;
  select s.name into cur from stations s where s.id = p_job for no key update;
  if not found then
    raise exception 'It was removed a moment ago. Reload the page' using errcode = 'P0001', hint = 'gone';
  end if;
  if cur = nm then
    return nm;
  end if;
  if exists (select 1 from stations s
              where s.event_id = j.event_id and s.id <> p_job and s.signup_kind is not distinct from j.signup_kind
                and lower(btrim(s.name)) = lower(nm)) then
    raise exception '% is already a job here. Use a different name', nm using errcode = 'P0001', hint = 'duplicate';
  end if;
  update stations set name = nm where id = p_job;
  return nm;
end;
$$;
revoke execute on function public.rename_job(uuid, text) from public, anon;
grant execute on function public.rename_job(uuid, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 3. An item's name changes only through rename_thing (its count and order keep their grants)
-- ---------------------------------------------------------------------------------------------------------------
revoke update (name) on public.station_items from authenticated, anon;
grant update (needed, sort_order) on public.station_items to authenticated;
