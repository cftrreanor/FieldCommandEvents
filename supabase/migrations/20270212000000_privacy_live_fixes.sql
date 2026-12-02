-- =============================================================================
-- Privacy fixes for the live Student data privacy page (owner decisions 2026-11-29 and 2026-12-01,
-- docs/design-decisions/2026-11-29-privacy-page.md).
--
--   * Only an adult can sign up a volunteer under 13. When the person filling in the sign-up form says they're
--     under 18 (p_minor), they must give their age, and an age under 13 is refused with nothing saved. Someone
--     under 18 can still add other people, but not anyone under 13 (the check uses what the form said, not a
--     record that happens to share the email). An adult adding a child (any age from 5 to 17) is unchanged.
--   * A parent can sign up just their child: an adult can add people without a shift or item for themselves.
--     They still give their name, email, and phone as the contact, and confirm permission for anyone under 18.
--   * A teen who signs up with a parent's email gets their own record. Volunteers are keyed by (event, email), so
--     when the email already belongs to someone else on the event (usually the parent), the teen's record has no
--     email of its own and keeps the address in a new contact_email column instead: emails, reminders, and cancel
--     links reach that address, and shift ages, holds for adults, and the permission record use the teen's own
--     age. The other way round (teen first, then the parent signs up as an adult), the teen's address moves to
--     contact_email and the parent gets their own adult record. Everything stays on the volunteer's row, so the
--     10-day deletion removes it as before. A teen signing up again without ticking "I'm under 18" is refused
--     rather than made into an adult record, and two sign-ups with one email wait for each other.
--   * A parent who signs up only their child can see, switch, and cancel the child's shifts with their own link
--     (pass_reaches: someone they signed up on the sign-up page with no email of their own), and gets the child's
--     reminder. People the event's team adds with someone (walk-up desk, spreadsheet import) aren't reached that way
--     (volunteers.added_on_form). Someone under 18 who adds another person under 18 gives that person's own email.
--     sign_up_group returns the shifts it booked, so only those join the device's pass, and it doesn't say why a shift
--     doesn't fit someone already on the list (that would tell whoever typed their name about shifts they hold).
--   * Minors can't be added through the companions path without a parent's permission record: only the event's
--     team (the walk-up desk and spreadsheet imports) adds them that way.
--   * Feedback is deleted a year after it's sent. feedback_screenshots_due() lists year-old feedback that has a
--     screenshot, so the daily job removes the file from storage and then the row (src/lib/retention.ts);
--     purge_feedback() deletes the rest. A row whose file couldn't be removed waits for the next day.
--   * A band's meal note ("Anything else about meals") is cleared with the directors' other details, 2 years
--     after the event (purge_band_directors), including registrations cleared before this update.
--
-- Safe to run twice.
-- =============================================================================

-- 1. Volunteers: who signs up whom ------------------------------------------------------------------------------
-- Where emails go for a volunteer whose address belongs to someone else on the event (a teen who used a parent's
-- email). Null for everyone else.
alter table public.volunteers add column if not exists contact_email citext;
grant select (contact_email) on public.volunteers to authenticated;
create index if not exists volunteers_contact_email_idx on public.volunteers (event_id, contact_email) where contact_email is not null;

-- Someone added on the public sign-up form (sign_up_group). Only they can be reached through the link of whoever signed
-- them up (pass_reaches) and have their reminder sent there: people the event's team adds with someone (the walk-up
-- desk, a spreadsheet import) never reach that person's inbox. People added on the form before this update are found by
-- their permission record (only the form writes one).
alter table public.volunteers add column if not exists added_on_form boolean not null default false;
grant select (added_on_form) on public.volunteers to authenticated;
update public.volunteers v set added_on_form = true
 where not v.added_on_form and v.contact_id is not null
   and exists (select 1 from public.minor_consents mc where mc.volunteer_id = v.id and mc.booker_volunteer_id = v.contact_id);

-- The record for the person filling in the sign-up form, found or made. Someone under 18 whose email belongs to
-- another person on this event gets their own record, reached at that address; an adult whose email a teen used
-- first gets their own record too, and the teen keeps theirs, reached at the same address. Name and phone of an
-- existing record are kept: the public form can't prove who is typing.
create or replace function public.volunteer_signup_record(
  p_event_id  uuid,
  p_full_name text,
  p_email     text,
  p_phone     text,
  p_minor     boolean,
  p_age       int
)
returns public.volunteers
language plpgsql security definer set search_path = public
as $$
declare
  em    text := lower(trim(p_email));
  nm    text := case when coalesce(p_minor, false) then public.minor_name(p_full_name) else trim(p_full_name) end;
  owner public.volunteers;
  v     public.volunteers;
begin
  -- Two sign-ups with the same email at once would both see no record and both make one: one waits for the other.
  perform pg_advisory_xact_lock(hashtext(p_event_id::text || em));
  select * into owner from volunteers where event_id = p_event_id and email = em;

  if coalesce(p_minor, false) and owner.id is not null and not (owner.minor and lower(owner.full_name) = lower(nm)) then
    -- Under 18, with an address someone else here already uses: the teen's own record, reached at that address.
    select * into v from volunteers
     where event_id = p_event_id and email is null and contact_email = em and minor and lower(full_name) = lower(nm)
     order by created_at limit 1;
    if v.id is null then
      insert into volunteers (event_id, full_name, email, contact_email, phone, minor, age)
      values (p_event_id, nm, null, em, trim(p_phone), true, p_age)
      returning * into v;
    elsif v.age is null then
      update volunteers set age = p_age where id = v.id returning * into v;
    end if;
    return v;
  end if;

  -- A teen signing up again who forgot to tick "I'm under 18" isn't made into an adult record: the name they give
  -- matches the under-18 record already reached at this address.
  if not coalesce(p_minor, false) and owner.id is not null and (
       (owner.minor and lower(public.minor_name(p_full_name)) = lower(owner.full_name))
       or (not owner.minor and lower(trim(p_full_name)) <> lower(owner.full_name)
           and exists (select 1 from volunteers t
                        where t.event_id = p_event_id and t.email is null and t.contact_email = em and t.minor
                          and lower(t.full_name) = lower(public.minor_name(p_full_name))))) then
    raise exception 'Someone under 18 already signed up with this email and a name like yours. If that''s you, tap Change shifts or details, tick “I''m under 18”, and confirm again. If not, use a different email.' using errcode = 'P0001';
  end if;

  if not coalesce(p_minor, false) and owner.id is not null and owner.minor then
    -- An adult, with an address a teen used first: the teen keeps their record, reached at the same address.
    update volunteers set email = null, contact_email = em where id = owner.id;
  end if;

  insert into volunteers (event_id, full_name, email, phone, minor, age)
  values (p_event_id, nm, em, trim(p_phone), coalesce(p_minor, false), case when p_minor then p_age end)
  on conflict (event_id, email)
    do update set age = case when volunteers.minor then coalesce(volunteers.age, excluded.age) end
  returning * into v;
  return v;
end;
$$;
revoke execute on function public.volunteer_signup_record(uuid, text, text, text, boolean, int) from public, anon, authenticated;
grant execute on function public.volunteer_signup_record(uuid, text, text, text, boolean, int) to service_role;

-- Minors join someone else's sign-up this way only when the event's team adds them (the walk-up desk, a
-- spreadsheet import). The public form adds them through sign_up_group, which keeps a permission record.
create or replace function public.signup_companions(
  p_event_id    uuid,
  p_contact_id  uuid,
  p_phone       text,
  p_companions  jsonb,
  p_walk_up     boolean
)
returns uuid[]
language plpgsql security definer set search_path = public
as $$
declare
  c       jsonb;
  nm      text;
  is_min  boolean;
  c_id    uuid;
  ids     uuid[] := '{}';
begin
  if jsonb_typeof(coalesce(p_companions, '[]')) <> 'array' then
    raise exception 'Something went wrong. Please try again.' using errcode = 'P0001';
  end if;
  if jsonb_array_length(coalesce(p_companions, '[]')) > 4 then
    raise exception 'You can add up to 4 other people.' using errcode = 'P0001';
  end if;
  for c in select * from jsonb_array_elements(coalesce(p_companions, '[]'))
  loop
    is_min := coalesce((c ->> 'minor')::boolean, false);
    if is_min and not coalesce(p_walk_up, false) and not public.can_manage_volunteers(p_event_id) then
      raise exception 'Add anyone under 18 on the sign-up page, where a parent or guardian confirms permission.' using errcode = 'P0006';
    end if;
    nm := regexp_replace(trim(coalesce(c ->> 'name', '')), '\s+', ' ', 'g');
    if is_min then
      nm := public.minor_name(nm);
    end if;
    if length(nm) not between 1 and 200 then
      raise exception 'Please enter a name for everyone you''re adding.' using errcode = 'P0001';
    end if;
    -- Signing up again with the same people reuses them.
    select id into c_id from volunteers
     where contact_id = p_contact_id and lower(full_name) = lower(nm)
     limit 1;
    if c_id is null then
      insert into volunteers (event_id, full_name, email, phone, minor, contact_id, walk_up)
      values (p_event_id, nm, null, p_phone, is_min, p_contact_id, p_walk_up)
      returning id into c_id;
    end if;
    if c_id = any (ids) then
      raise exception 'You added % twice.', nm using errcode = 'P0001';
    end if;
    ids := ids || c_id;
  end loop;
  return ids;
end;
$$;
revoke execute on function public.signup_companions(uuid, uuid, text, jsonb, boolean) from public, anon, authenticated;

-- Under 13: an adult signs them up.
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
      update item_signups set note = coalesce(v_note, note) where item_id = it.id and volunteer_id = vol.id;
    elsif it.claimed_count >= it.needed then
      raise exception 'Sorry, "%" is already covered. Please pick something else.', it.name using errcode = 'P0002';
    else
      insert into item_signups (item_id, event_id, volunteer_id, note) values (it.id, p_event_id, vol.id, v_note);
    end if;
  end loop;
  return vol.id;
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
  b_email    text;
  p          jsonb;
  is_min     boolean;
  nm         text;
  em         text;
  ph         text;
  ag         int;
  shift_ids  uuid[];
  pid        uuid;
  existed    boolean;
  ids        uuid[] := '{}';
  minors     uuid[] := '{}';
  had        uuid[];
  fresh      uuid[];
  m          public.volunteers;
begin
  if jsonb_typeof(coalesce(p_people, '[]')) <> 'array' then
    raise exception 'Something went wrong. Please try again.' using errcode = 'P0001';
  end if;
  if jsonb_array_length(coalesce(p_people, '[]')) > 6 then
    raise exception 'You can sign up yourself and up to 6 other people.' using errcode = 'P0001';
  end if;
  if (coalesce(p_minor, false) or exists (select 1 from jsonb_array_elements(coalesce(p_people, '[]')) x
                                           where coalesce((x ->> 'minor')::boolean, false)))
     and char_length(trim(coalesce(p_consent, ''))) < 20 then
    raise exception 'Please confirm you''re the parent or legal guardian of everyone under 18, or have their permission.' using errcode = 'P0006';
  end if;

  -- Sign-ups with this email wait for each other (volunteer_signup_record takes the same lock), so the shifts this
  -- email's records already had are known before anything is booked: only the ones this sign-up adds are returned.
  perform pg_advisory_xact_lock(hashtext(p_event_id::text || lower(trim(p_email))));
  select coalesce(array_agg(va.id), '{}') into had
    from volunteer_assignments va
    join volunteers v on v.id = va.volunteer_id
   where v.event_id = p_event_id
     and (v.email = lower(trim(p_email)) or (v.email is null and v.contact_email = lower(trim(p_email))));

  if coalesce(cardinality(p_shift_ids), 0) = 0 and coalesce(jsonb_array_length(p_items), 0) = 0
     and jsonb_array_length(coalesce(p_people, '[]')) > 0 then
    -- An adult can sign up just the people they add (a parent signing up only their child). Someone under 18 takes
    -- a shift themselves.
    if coalesce(p_minor, false) then
      raise exception 'Pick a shift for yourself first.' using errcode = 'P0001';
    end if;
    select * into ev from events where id = p_event_id;
    if ev.id is null or not public.volunteer_signup_is_open(ev) then
      perform public.volunteer_signup_not_open(ev);
    end if;
    booker := public.volunteer_signup_record(p_event_id, p_full_name, p_email, p_phone, false, null);
  else
    pid := public.sign_up_volunteer(p_event_id, p_full_name, p_email, p_phone, p_shift_ids, p_minor, '[]', p_items, p_age);
    select * into booker from volunteers where id = pid;
    select * into ev from events where id = p_event_id;
  end if;
  b_email := coalesce(booker.email, booker.contact_email)::text;
  -- The form said under 18: the permission record is for this person's own record, whatever else shares the email.
  if coalesce(p_minor, false) then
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
    -- Someone under 18 can add others, but only an adult can sign up anyone under 13 (what the form said about the
    -- person filling it in decides, not a record that shares their email).
    if is_min and coalesce(p_minor, false) and ag is null then
      raise exception 'Please enter %''s age.', nm using errcode = 'P0001';
    end if;
    if is_min and coalesce(p_minor, false) and ag < 13 then
      raise exception 'A parent or guardian needs to sign up %. Ask them to open this sign-up page''s link and choose “Only my child or children.”', nm using errcode = 'P0001';
    end if;
    -- Someone under 18 who adds another person under 18 gives that person's own email: with none, the friend's shifts
    -- and reminders would reach whoever reads the first teen's inbox (often a parent).
    if is_min and coalesce(p_minor, false) and em is null then
      raise exception 'Please enter %''s own email. Anyone under 18 you add needs one.', nm using errcode = 'P0001';
    end if;
    if em is not null and em = b_email then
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
    existed := pid is not null;
    if pid is null then
      insert into volunteers (event_id, full_name, email, phone, minor, age, contact_id, added_on_form)
      values (p_event_id, nm, em, ph, is_min, ag, booker.id, true)
      returning id into pid;
    end if;
    if pid = booker.id or pid = any (ids) then
      raise exception 'You added % twice.', nm using errcode = 'P0001';
    end if;
    ids := ids || pid;
    had := had || array(select id from volunteer_assignments where volunteer_id = pid);
    begin
      perform public.book_group(p_event_id, array[pid], shift_ids, false, false);
    exception when sqlstate 'P0003' or sqlstate 'P0005' then
      -- Someone already on the list: why a shift doesn't fit them would tell whoever typed the name about shifts they
      -- hold. A shift they already hold is left as it is, with no message (book_group).
      if not existed then
        raise;
      end if;
      raise exception 'We couldn''t add % to one of those shifts. Please pick a different shift for them.', nm using errcode = 'P0001';
    end;
    if is_min then
      minors := minors || pid;
    end if;
  end loop;

  for m in select * from volunteers where id = any (minors) loop
    insert into minor_consents (event_id, event_name, volunteer_id, minor_name, booker_volunteer_id,
                                booker_name, booker_email, wording, timezone)
    values (p_event_id, ev.name, m.id, m.full_name, booker.id, booker.full_name, b_email, trim(p_consent), ev.timezone);
  end loop;

  -- The shifts this sign-up booked, and nothing anyone held before (only these join the device's pass).
  select coalesce(array_agg(va.id), '{}') into fresh
    from volunteer_assignments va
   where va.volunteer_id = any (array[booker.id] || ids) and va.id <> all (had);

  return jsonb_build_object('booker', booker.id, 'people', to_jsonb(ids), 'assignments', to_jsonb(fresh));
end;
$$;
revoke execute on function public.sign_up_group(uuid, text, text, text, uuid[], boolean, int, jsonb, jsonb, text) from public, anon, authenticated;
grant execute on function public.sign_up_group(uuid, text, text, text, uuid[], boolean, int, jsonb, jsonb, text) to service_role;

-- Emails, reminders, and cancel links for a teen's own record go to the address they signed up with.
create or replace function public.calendar_entries(p_assignment_ids uuid[], p_bump boolean default false)
returns table (
  assignment_id     uuid,
  manage_token      uuid,
  access_token      uuid,
  calendar_sequence int,
  volunteer_name    text,
  volunteer_email   text,
  event_name        text,
  timezone          text,
  venue_name        text,
  venue_address     text,
  station_name      text,
  station_location  text,
  instructions      text,
  shift_title       text,
  shift_description text,
  starts_at         timestamptz,
  ends_at           timestamptz,
  lead_name         text,
  lead_phone        text,
  event_id          uuid
)
language plpgsql security definer set search_path = public
as $$
begin
  if p_bump then
    update volunteer_assignments va set calendar_sequence = va.calendar_sequence + 1
     where va.id = any (p_assignment_ids);
  end if;
  return query
    select va.id, va.manage_token, v.access_token, va.calendar_sequence, v.full_name, coalesce(v.email, v.contact_email)::text,
           e.name, e.timezone, e.venue_name, e.venue_address, st.name, st.location, st.instructions,
           s.title, s.description, s.starts_at, s.ends_at, p.full_name, p.phone, e.id
      from volunteer_assignments va
      join volunteers v on v.id = va.volunteer_id
      join shifts s on s.id = va.shift_id
      join stations st on st.id = s.station_id
      join events e on e.id = v.event_id
      left join profiles p on p.id = st.lead_user_id
     where va.id = any (p_assignment_ids)
     order by s.starts_at;
end;
$$;
revoke execute on function public.calendar_entries(uuid[], boolean) from public, anon, authenticated;
grant execute on function public.calendar_entries(uuid[], boolean) to service_role;

-- The roster shows the address a teen's own record is reached at.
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
  guardian_confirmed  boolean
)
language plpgsql stable security definer set search_path = public
as $$
declare
  ev_id       uuid;
  show_pii    boolean;
begin
  select event_id into ev_id from stations where id = p_station_id;
  if ev_id is null then
    raise exception 'Station not found' using errcode = 'P0001';
  end if;

  if public.can_manage_volunteers(ev_id) then
    show_pii := true;
  elsif public.leads_station(p_station_id) then
    show_pii := public.is_event_day(ev_id);
  else
    raise exception 'Access denied' using errcode = '42501';
  end if;

  return query
    select va.id, s.id, s.title, s.starts_at, s.ends_at, v.full_name,
           case when show_pii then coalesce(v.email, v.contact_email)::text end,
           case when show_pii then v.phone end,
           va.checked_in_at,
           not show_pii,
           v.minor,
           c.full_name,
           v.minor and exists (select 1 from minor_consents mc where mc.volunteer_id = v.id)
      from shifts s
      join volunteer_assignments va on va.shift_id = s.id
      join volunteers v on v.id = va.volunteer_id
      left join volunteers c on c.id = v.contact_id
     where s.station_id = p_station_id
     order by s.starts_at, v.full_name;
end;
$$;
revoke execute on function public.station_roster(uuid) from public, anon;
grant execute on function public.station_roster(uuid) to authenticated;

-- A parent who signs up only their child (or anyone they add on the sign-up page with no email of their own) sees,
-- switches, and cancels that person's shifts with their own link: the volunteer's own link, or the link of whoever
-- signed them up on the form when they have no email of their own. People the event's team adds with someone (the
-- walk-up desk, a spreadsheet import) are never reached through that person's link.
create or replace function public.pass_reaches(p_volunteer_id uuid, p_volunteer_tokens uuid[])
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from volunteers v
      left join volunteers c on c.id = v.contact_id
     where v.id = p_volunteer_id
       and (v.access_token = any (coalesce(p_volunteer_tokens, '{}'))
            or (v.email is null and v.contact_email is null and v.added_on_form
                and c.access_token = any (coalesce(p_volunteer_tokens, '{}'))))
  );
$$;
revoke execute on function public.pass_reaches(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.pass_reaches(uuid, uuid[]) to service_role;

-- The shifts a link or device holds, each with whose it is (for_someone: a person the link's owner signed up on the
-- form, who has no email of their own) and the address it's reached at. New columns, so the function is made again.
drop function if exists public.pass_agenda(uuid[], uuid[]);
create function public.pass_agenda(p_volunteer_tokens uuid[], p_assignment_tokens uuid[])
returns table (
  assignment_id     uuid,
  manage_token      uuid,
  event_id          uuid,
  event_name        text,
  timezone          text,
  venue_name        text,
  venue_address     text,
  station_name      text,
  station_location  text,
  instructions      text,
  shift_title       text,
  shift_description text,
  starts_at         timestamptz,
  ends_at           timestamptz,
  lead_name         text,
  lead_phone        text,
  lead_email        text,
  checked_in_at     timestamptz,
  volunteer_email   text,
  volunteer_name    text,
  for_someone       boolean
)
language sql stable security definer set search_path = public
as $$
  select va.id, va.manage_token, e.id, e.name, e.timezone, e.venue_name, e.venue_address,
         st.name, st.location, st.instructions, s.title, s.description, s.starts_at, s.ends_at,
         p.full_name, p.phone, p.email::text, va.checked_in_at,
         coalesce(v.email, v.contact_email, c.email, c.contact_email)::text,
         v.full_name,
         v.email is null and v.contact_email is null and v.contact_id is not null and v.added_on_form
    from volunteer_assignments va
    join volunteers v on v.id = va.volunteer_id
    left join volunteers c on c.id = v.contact_id
    join shifts s on s.id = va.shift_id
    join stations st on st.id = s.station_id
    join events e on e.id = v.event_id
    left join profiles p on p.id = st.lead_user_id
   where (public.pass_reaches(v.id, p_volunteer_tokens)
          or va.manage_token = any (coalesce(p_assignment_tokens, '{}')))
     and s.ends_at > now() - interval '7 days'
   order by s.starts_at;
$$;
revoke execute on function public.pass_agenda(uuid[], uuid[]) from public, anon, authenticated;
grant execute on function public.pass_agenda(uuid[], uuid[]) to service_role;

create or replace function public.cancel_with_pass(
  p_assignment_id uuid, p_volunteer_tokens uuid[], p_assignment_tokens uuid[]
)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  a record;
begin
  select va.id, va.shift_id into a
    from volunteer_assignments va
    join volunteers v on v.id = va.volunteer_id
   where va.id = p_assignment_id
     and (public.pass_reaches(v.id, p_volunteer_tokens)
          or va.manage_token = any (coalesce(p_assignment_tokens, '{}')));
  if a.id is null then
    return false;
  end if;
  perform 1 from shifts where id = a.shift_id for update;
  delete from volunteer_assignments where id = a.id;
  update shifts set registered_count = registered_count - 1 where id = a.shift_id;
  return true;
end;
$$;
revoke execute on function public.cancel_with_pass(uuid, uuid[], uuid[]) from public, anon, authenticated;
grant execute on function public.cancel_with_pass(uuid, uuid[], uuid[]) to service_role;

create or replace function public.swap_shift_with_pass(
  p_assignment_id uuid, p_new_shift_id uuid, p_volunteer_tokens uuid[], p_assignment_tokens uuid[]
)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  a       record;
  ev      public.events;
  sh      public.shifts;
  why     text;
  who     text;
begin
  select va.id, va.shift_id, va.volunteer_id, v.full_name, v.minor, v.age, s.event_id,
         v.email is null and v.contact_email is null and v.contact_id is not null as for_someone into a
    from volunteer_assignments va
    join volunteers v on v.id = va.volunteer_id
    join shifts s on s.id = va.shift_id
   where va.id = p_assignment_id
     and (public.pass_reaches(v.id, p_volunteer_tokens)
          or va.manage_token = any (coalesce(p_assignment_tokens, '{}')));
  if a.id is null then
    return false;
  end if;
  if a.shift_id = p_new_shift_id then
    return true;
  end if;
  select * into ev from events where id = a.event_id;
  if not public.volunteer_signup_is_open(ev) then
    if public.volunteer_signup_opens_later(ev) then
      raise exception 'Volunteer sign-up opens %, so shifts can''t be switched until then.', public.volunteer_signup_day(ev.volunteer_signup_opens_on)
        using errcode = 'P0001';
    end if;
    raise exception 'Volunteer sign-up is closed, so shifts can''t be switched. Contact the organizers.' using errcode = 'P0001';
  end if;

  -- Lock both shifts in a fixed order, like book_group.
  perform 1 from shifts where id in (a.shift_id, p_new_shift_id) order by id for update;
  select * into sh from shifts where id = p_new_shift_id and event_id = a.event_id;
  if sh.id is null then
    raise exception 'That shift isn''t part of this event.' using errcode = 'P0001';
  end if;
  -- Switching for someone they signed up (a parent for their child): the messages name that person.
  who := case when a.for_someone then a.full_name end;
  if exists (select 1 from volunteer_assignments where shift_id = sh.id and volunteer_id = a.volunteer_id) then
    if who is not null then
      raise exception '% is already signed up for "%".', who, sh.title using errcode = 'P0001';
    end if;
    raise exception 'You''re already signed up for "%".', sh.title using errcode = 'P0001';
  end if;
  if sh.registered_count >= sh.max_capacity then
    raise exception 'Sorry, "%" just filled up. Please pick another shift.', sh.title using errcode = 'P0002';
  end if;
  why := public.shift_ineligible(sh.id, a.minor, a.age);
  if why is not null then
    raise exception '"%" is %.', sh.title, lower(why) using errcode = 'P0005';
  end if;
  if a.minor and sh.max_capacity - sh.registered_count <= public.adults_still_needed(sh.id) then
    raise exception 'The spots left in "%" are for adults (18+).', sh.title using errcode = 'P0005';
  end if;
  if exists (
    select 1 from volunteer_assignments x
    join shifts s2 on s2.id = x.shift_id
    where x.volunteer_id = a.volunteer_id and x.id <> a.id
      and tstzrange(s2.starts_at, s2.ends_at) && tstzrange(sh.starts_at, sh.ends_at)
  ) then
    if who is not null then
      raise exception '"%" overlaps with another shift % signed up for.', sh.title, who using errcode = 'P0003';
    end if;
    raise exception '"%" overlaps with another shift you signed up for.', sh.title using errcode = 'P0003';
  end if;

  update volunteer_assignments set shift_id = sh.id, checked_in_at = null, checked_in_by = null where id = a.id;
  update shifts set registered_count = registered_count - 1 where id = a.shift_id;
  update shifts set registered_count = registered_count + 1 where id = sh.id;
  insert into volunteer_changes (event_id, volunteer_id, full_name, from_shift_id, to_shift_id)
  values (a.event_id, a.volunteer_id, a.full_name, a.shift_id, sh.id);
  return true;
end;
$$;
revoke execute on function public.swap_shift_with_pass(uuid, uuid, uuid[], uuid[]) from public, anon, authenticated;
grant execute on function public.swap_shift_with_pass(uuid, uuid, uuid[], uuid[]) to service_role;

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
