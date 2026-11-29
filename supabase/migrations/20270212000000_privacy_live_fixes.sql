-- =============================================================================
-- Privacy fixes for the live Student data privacy page (owner decisions 2026-11-29,
-- docs/design-decisions/2026-11-29-privacy-page.md).
--
--   * Only an adult can sign up a volunteer under 13. When the person filling in the sign-up form says they're
--     under 18 (sign_up_volunteer's p_minor), they must give their age, and an age under 13 is refused with
--     nothing saved. Someone under 18 can still add other people, but not anyone under 13. An adult adding a
--     child (any age from 5 to 17) is unchanged.
--   * Feedback is deleted a year after it's sent. feedback_screenshots_due() lists year-old feedback that has a
--     screenshot, so the daily job removes the file from storage and then the row (src/lib/retention.ts);
--     purge_feedback() deletes the rest. A row whose file couldn't be removed waits for the next day.
--   * A band's meal note ("Anything else about meals") is cleared with the directors' other details, 2 years
--     after the event (purge_band_directors), including registrations cleared before this update.
--
-- Safe to run twice.
-- =============================================================================

-- 1. Under 13: an adult signs them up ---------------------------------------------------------------------------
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
  vol_id    uuid;
  vol_phone text;
  pick      jsonb;
  it        public.station_items;
  v_note    text;
begin
  select * into ev from events where id = p_event_id;
  if ev.id is null or not public.volunteer_signup_is_open(ev) then
    perform public.volunteer_signup_not_open(ev);
  end if;
  if coalesce(cardinality(p_shift_ids), 0) = 0 and coalesce(jsonb_array_length(p_items), 0) = 0 then
    raise exception 'Pick at least one shift or item' using errcode = 'P0001';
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
    raise exception 'A parent or guardian needs to sign you up. Ask them to use this sign-up page''s link.' using errcode = 'P0001';
  end if;
  if coalesce(p_minor, false) and p_age is not null and p_age not between 5 and 17 then
    raise exception 'Please enter an age from 5 to 17 for anyone under 18.' using errcode = 'P0001';
  end if;

  insert into volunteers (event_id, full_name, email, phone, minor, age)
  values (p_event_id,
          case when p_minor then public.minor_name(p_full_name) else trim(p_full_name) end,
          lower(trim(p_email)), trim(p_phone), coalesce(p_minor, false),
          case when p_minor then p_age end)
  -- An existing volunteer's name and phone are kept: the public form can't
  -- prove who is typing, so it mustn't overwrite someone else's details.
  on conflict (event_id, email)
    do update set age = case when volunteers.minor then coalesce(volunteers.age, excluded.age) end
  returning id, phone into vol_id, vol_phone;

  if coalesce(cardinality(p_shift_ids), 0) > 0 then
    perform public.book_group(
      p_event_id,
      array[vol_id] || public.signup_companions(p_event_id, vol_id, vol_phone, p_companions, false),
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
    if exists (select 1 from item_signups s where s.item_id = it.id and s.volunteer_id = vol_id) then
      update item_signups set note = coalesce(v_note, note) where item_id = it.id and volunteer_id = vol_id;
    elsif it.claimed_count >= it.needed then
      raise exception 'Sorry, "%" is already covered. Please pick something else.', it.name using errcode = 'P0002';
    else
      insert into item_signups (item_id, event_id, volunteer_id, note) values (it.id, p_event_id, vol_id, v_note);
    end if;
  end loop;
  return vol_id;
end;
$$;
revoke execute on function public.sign_up_volunteer(uuid, text, text, text, uuid[], boolean, jsonb, jsonb, int) from public, anon, authenticated;
grant execute on function public.sign_up_volunteer(uuid, text, text, text, uuid[], boolean, jsonb, jsonb, int) to service_role;

create or replace function public.sign_up_group(
  p_event_id   uuid,
  p_full_name  text,
  p_email      text,
  p_phone      text,
  p_shift_ids  uuid[],
  p_minor      boolean default false,
  p_age        int default null,
  p_items      jsonb default '[]',
  p_people     jsonb default '[]',
  p_consent    text default null
)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  ev         public.events;
  booker     public.volunteers;
  p          jsonb;
  is_min     boolean;
  nm         text;
  em         text;
  ph         text;
  ag         int;
  shift_ids  uuid[];
  pid        uuid;
  ids        uuid[] := '{}';
  minors     uuid[] := '{}';
  m          public.volunteers;
begin
  if jsonb_typeof(coalesce(p_people, '[]')) <> 'array' then
    raise exception 'Something went wrong. Please try again.' using errcode = 'P0001';
  end if;
  if jsonb_array_length(coalesce(p_people, '[]')) > 6 then
    raise exception 'You can sign up yourself and up to 6 other people.' using errcode = 'P0001';
  end if;
  if coalesce(cardinality(p_shift_ids), 0) = 0 and jsonb_array_length(coalesce(p_people, '[]')) > 0 then
    raise exception 'Pick a shift for yourself first.' using errcode = 'P0001';
  end if;
  if (coalesce(p_minor, false) or exists (select 1 from jsonb_array_elements(coalesce(p_people, '[]')) x
                                           where coalesce((x ->> 'minor')::boolean, false)))
     and char_length(trim(coalesce(p_consent, ''))) < 20 then
    raise exception 'Please confirm you''re the parent or legal guardian of everyone under 18, or have their permission.' using errcode = 'P0006';
  end if;

  pid := public.sign_up_volunteer(p_event_id, p_full_name, p_email, p_phone, p_shift_ids, p_minor, '[]', p_items, p_age);
  select * into booker from volunteers where id = pid;
  select * into ev from events where id = p_event_id;
  if booker.minor then
    minors := minors || booker.id;
  end if;

  for p in select * from jsonb_array_elements(coalesce(p_people, '[]')) loop
    is_min := coalesce((p ->> 'minor')::boolean, false);
    nm := regexp_replace(trim(coalesce(p ->> 'name', '')), '\s+', ' ', 'g');
    if is_min then
      nm := public.minor_name(nm);
    end if;
    if length(nm) not between 1 and 200 then
      raise exception 'Please enter a name for everyone you''re adding.' using errcode = 'P0001';
    end if;
    em := nullif(lower(trim(coalesce(p ->> 'email', ''))), '');
    ph := coalesce(nullif(trim(coalesce(p ->> 'phone', '')), ''), booker.phone);
    ag := case when is_min then nullif(p ->> 'age', '')::int end;
    if ag is not null and ag not between 5 and 17 then
      raise exception 'Please enter an age from 5 to 17 for %.', nm using errcode = 'P0001';
    end if;
    -- Someone under 18 can add others, but only an adult can sign up anyone under 13.
    if is_min and booker.minor and (ag is null or ag < 13) then
      raise exception 'A parent or guardian needs to sign up %. Ask them to use this sign-up page''s link.', nm using errcode = 'P0001';
    end if;
    if em is not null and em = booker.email::text then
      raise exception 'You''re already in this sign-up. Use a different email for %, or leave it blank.', nm using errcode = 'P0001';
    end if;
    select coalesce(array_agg(distinct x::uuid), '{}') into shift_ids from jsonb_array_elements_text(coalesce(p -> 'shift_ids', '[]')) x;
    if cardinality(shift_ids) = 0 then
      raise exception 'Pick at least one shift for %.', nm using errcode = 'P0001';
    end if;

    pid := null;
    if em is not null then
      -- Someone already on this event's list stays as they are; they're told by email.
      select id into pid from volunteers where event_id = p_event_id and email = em;
    else
      -- Signing up again with the same person reuses them.
      select id into pid from volunteers
       where contact_id = booker.id and email is null and lower(full_name) = lower(nm)
       limit 1;
    end if;
    if pid is null then
      insert into volunteers (event_id, full_name, email, phone, minor, age, contact_id)
      values (p_event_id, nm, em, ph, is_min, ag, booker.id)
      returning id into pid;
    end if;
    if pid = booker.id or pid = any (ids) then
      raise exception 'You added % twice.', nm using errcode = 'P0001';
    end if;
    ids := ids || pid;
    perform public.book_group(p_event_id, array[pid], shift_ids, false, false);
    if is_min then
      minors := minors || pid;
    end if;
  end loop;

  for m in select * from volunteers where id = any (minors) loop
    insert into minor_consents (event_id, event_name, volunteer_id, minor_name, booker_volunteer_id,
                                booker_name, booker_email, wording, timezone)
    values (p_event_id, ev.name, m.id, m.full_name, booker.id, booker.full_name, booker.email, trim(p_consent), ev.timezone);
  end loop;

  return jsonb_build_object('booker', booker.id, 'people', to_jsonb(ids));
end;
$$;
revoke execute on function public.sign_up_group(uuid, text, text, text, uuid[], boolean, int, jsonb, jsonb, text) from public, anon, authenticated;
grant execute on function public.sign_up_group(uuid, text, text, text, uuid[], boolean, int, jsonb, jsonb, text) to service_role;

-- 2. Feedback, deleted after a year -----------------------------------------------------------------------------
create or replace function public.feedback_screenshots_due(p_limit int default 1000)
returns table (id uuid, path text)
language sql stable security definer set search_path = public
as $$
  select f.id, f.screenshot_path
    from feedback f
   where f.created_at < now() - interval '1 year' and f.screenshot_path is not null
   order by f.created_at
   limit greatest(coalesce(p_limit, 1000), 1);
$$;
revoke execute on function public.feedback_screenshots_due(int) from public, anon, authenticated;
grant execute on function public.feedback_screenshots_due(int) to service_role;

-- Feedback a year old with no screenshot left to remove.
create or replace function public.purge_feedback()
returns integer
language sql security definer set search_path = public
as $$
  with gone as (
    delete from feedback where created_at < now() - interval '1 year' and screenshot_path is null returning 1
  )
  select count(*)::int from gone;
$$;
revoke execute on function public.purge_feedback() from public, anon, authenticated;
grant execute on function public.purge_feedback() to service_role;

-- 3. Band meal notes go with the directors' details ------------------------------------------------------------
create or replace function public.purge_band_directors()
returns integer
language sql security definer set search_path = public
as $$
  with old as (
    select e.id from events e
     where (now() at time zone e.timezone)::date > (e.ends_on + interval '2 years')::date
  ),
  invites as (
    delete from band_invitations where event_id in (select id from old)
  ),
  cleared as (
    update bands b
       set school_address = '', contact_email = '', head_director_name = '', head_director_email = '',
           head_director_phone = '', assistant_directors = '{}', contest_day_conflicts = null,
           special_needs = null, meal_note = null, details_removed_at = coalesce(b.details_removed_at, now())
     where b.event_id in (select id from old) and (b.details_removed_at is null or b.meal_note is not null)
    returning 1
  )
  select count(*)::int from cleared;
$$;
revoke execute on function public.purge_band_directors() from public, anon, authenticated;
grant execute on function public.purge_band_directors() to service_role;
