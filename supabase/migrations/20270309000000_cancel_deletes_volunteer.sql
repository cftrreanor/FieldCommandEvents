-- =============================================================================
-- Cancelling deletes the person, and the email queues are cleaned up (owner decision 2026-12-18: a volunteer's
-- details are "deleted right away if you cancel"; trust signals, docs/design-decisions/2026-12-17-trust-signals.md).
--
--   1. forget_volunteer_if_done(): a volunteer row with no shifts, no items, and no one it signed up (contact_id) is
--      deleted. When it was signed up by someone else (a parent, a group's booker), that booker is checked the same
--      way and deleted too once nothing is left. The row is locked first, so a sign-up adding to it at the same time
--      waits (or is refused) rather than being cascaded away.
--      Called by a volunteer's own cancels: cancel_with_pass, cancel_item_with_pass, cancel_my_item, and
--      cancel_assignment when the signed-in volunteer cancels their own shift (an organizer taking someone off, or
--      releasing a no-show, keeps the record until the usual clean-up). Not after the event has ended: then the
--      usual clean-up decides, and copies volunteer history first.
--      What stays: the daily summary's line (volunteer_dropped_shifts / volunteer_changes copy the name, and their
--      triggers run in the cancel's own delete, before the person goes), and guardians' permission records
--      (minor_consents has no foreign key to volunteers and can't be deleted).
--   2. The two email send lists (signup_change_emails for volunteers, room_schedule_emails for directors) go with the
--      people: purge_volunteers clears an event's list when its volunteers go, purge_band_directors clears a group's
--      when its details go, and both clear sent emails older than 7 days.
--   3. forget_email_log_unless_held(): the admin email log for addresses no sign-up, registration, or booking holds
--      any more. The cancel flows call it after their cancel email is sent (that email is logged after the cancel).
--   4. volunteer_signup_record() (from 20270212000000, its only earlier version): a teen's record is locked when it's
--      found, so a cancel deleting it at the same moment waits, or the sign-up makes a new one, rather than failing.
-- Safe to run twice.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Delete a volunteer who has nothing left, then their booker if they have nothing left either.
-- ---------------------------------------------------------------------------
create or replace function public.forget_volunteer_if_done(p_volunteer uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  booker uuid;
  person uuid := p_volunteer;
begin
  -- At most two rounds: the person, then whoever signed them up.
  for i in 1..2 loop
    exit when person is null;
    -- Lock first: a sign-up adding a shift or a person to this row waits for us (and the checks below see it).
    select v.contact_id into booker from volunteers v where v.id = person for update;
    exit when not found;
    -- After the event, the usual clean-up decides (it copies volunteer history first).
    exit when exists (select 1 from volunteers v join events e on e.id = v.event_id
                       where v.id = person and e.ends_on < (now() at time zone e.timezone)::date);
    delete from volunteers v
     where v.id = person
       and not exists (select 1 from volunteer_assignments a where a.volunteer_id = v.id)
       and not exists (select 1 from item_signups s where s.volunteer_id = v.id)
       -- contact_id cascades: never delete someone others were signed up by.
       and not exists (select 1 from volunteers o where o.contact_id = v.id);
    exit when not found;
    person := nullif(booker, person);
  end loop;
end;
$$;
revoke execute on function public.forget_volunteer_if_done(uuid) from public, anon, authenticated, service_role;

-- Latest version: 20270212000000_privacy_live_fixes.sql. Now also deletes the person once nothing is left.
create or replace function public.cancel_with_pass(
  p_assignment_id uuid, p_volunteer_tokens uuid[], p_assignment_tokens uuid[]
)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  a record;
begin
  select va.id, va.shift_id, va.volunteer_id into a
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
  perform public.forget_volunteer_if_done(a.volunteer_id);
  return true;
end;
$$;
revoke execute on function public.cancel_with_pass(uuid, uuid[], uuid[]) from public, anon, authenticated;
grant execute on function public.cancel_with_pass(uuid, uuid[], uuid[]) to service_role;

-- Latest version: 20261004000000_core_schema.sql. The volunteer cancelling their own shift is deleted once nothing is
-- left; an organizer taking someone off isn't a cancel by them, so the record stays until the usual clean-up.
create or replace function public.cancel_assignment(p_assignment_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  a   record;
begin
  select va.id, va.shift_id, va.volunteer_id, s.event_id, v.email
    into a
    from volunteer_assignments va
    join shifts s on s.id = va.shift_id
    join volunteers v on v.id = va.volunteer_id
   where va.id = p_assignment_id;

  if a.id is null then
    raise exception 'Assignment not found' using errcode = 'P0001';
  end if;
  if not (public.can_manage_volunteers(a.event_id) or a.email = public.current_email()) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  perform 1 from shifts where id = a.shift_id for update;
  delete from volunteer_assignments where id = a.id;
  update shifts set registered_count = registered_count - 1 where id = a.shift_id;
  if a.email = public.current_email() then
    perform public.forget_volunteer_if_done(a.volunteer_id);
  end if;
end;
$$;

-- Latest version: 20261231000000_items_to_bring.sql. Now also deletes the person once nothing is left.
create or replace function public.cancel_item_with_pass(p_signup_id uuid, p_volunteer_tokens uuid[], p_item_tokens uuid[])
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  found_id uuid;
  vol uuid;
begin
  select s.id, s.volunteer_id into found_id, vol
    from item_signups s join volunteers v on v.id = s.volunteer_id
   where s.id = p_signup_id
     and (v.access_token = any (coalesce(p_volunteer_tokens, '{}'))
          or s.manage_token = any (coalesce(p_item_tokens, '{}')));
  if found_id is null then
    return false;
  end if;
  delete from item_signups where id = found_id;
  perform public.forget_volunteer_if_done(vol);
  return true;
end;
$$;
revoke execute on function public.cancel_item_with_pass(uuid, uuid[], uuid[]) from public, anon, authenticated;
grant execute on function public.cancel_item_with_pass(uuid, uuid[], uuid[]) to service_role;

-- Latest version: 20261231000000_items_to_bring.sql. Now also deletes the person once nothing is left.
create or replace function public.cancel_my_item(p_signup_id uuid)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  vol uuid;
begin
  delete from item_signups s
   using volunteers v
   where s.id = p_signup_id and v.id = s.volunteer_id and v.email = public.current_email()
  returning s.volunteer_id into vol;
  if vol is null then
    return false;
  end if;
  perform public.forget_volunteer_if_done(vol);
  return true;
end;
$$;
revoke execute on function public.cancel_my_item(uuid) from public, anon;
grant execute on function public.cancel_my_item(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. The email send lists go with the people on them.
-- ---------------------------------------------------------------------------
-- Latest version: 20270308000000_trust_signals.sql. Also clears the event's signup_change_emails with its volunteers,
-- and sent ones older than 7 days.
create or replace function public.purge_volunteers()
returns integer
language plpgsql security definer set search_path = public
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
     where (now() at time zone e.timezone)::date > e.ends_on + 10
       and t.volunteer_history
  loop
    insert into volunteer_history (organization_id, email, event_id, event_name, event_on, full_name, signed_up, checked_in)
    select ev.organization_id, c.email, c.event_id, c.event_name, c.event_on, c.full_name, c.signed_up, c.checked_in
      from public.volunteer_event_counts(ev.organization_id, 'infinity') c
      join events e on e.id = c.event_id
     where (now() at time zone e.timezone)::date > e.ends_on + 10
       and c.signed_up > 0
       and exists (select 1 from volunteers v where v.event_id = c.event_id and v.email = c.email and v.history_ok)
       and not exists (select 1 from volunteer_history_removed r
                        where r.organization_id = ev.organization_id and r.email = c.email and r.removed_at >= c.event_on)
    on conflict (organization_id, email, event_id) do nothing;
  end loop;

  perform public.forget_email_log(array(
    select v.email::text from volunteers v join events e on e.id = v.event_id
     where (now() at time zone e.timezone)::date > e.ends_on + 10 and v.email is not null));

  with gone as (
    delete from volunteers v using events e
     where e.id = v.event_id and (now() at time zone e.timezone)::date > e.ends_on + 10
    returning 1
  )
  select count(*)::int into n from gone;

  -- The send list for canceled sign-ups holds volunteers' names and emails: it goes when they do.
  delete from signup_change_emails x using events e
   where e.id = x.event_id and (now() at time zone e.timezone)::date > e.ends_on + 10;
  delete from signup_change_emails where status = 'sent' and sent_at < now() - interval '7 days';

  delete from volunteer_history h
   where not exists (select 1 from volunteer_history recent
                      where recent.organization_id = h.organization_id and recent.email = h.email
                        and recent.event_on >= current_date - interval '2 years');
  return n;
end;
$$;
revoke execute on function public.purge_volunteers() from public, anon, authenticated;
grant execute on function public.purge_volunteers() to service_role;

-- Latest version: 20270308000000_trust_signals.sql. Also clears room_schedule_emails for groups whose details are
-- gone, and sent ones older than 7 days.
create or replace function public.purge_band_directors()
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  n int;
  people uuid[];
  emails text[];
begin
  delete from band_invitations i using events e
   where e.id = i.event_id and (now() at time zone e.timezone)::date > (e.ends_on + interval '2 years')::date;

  select coalesce(array_agg(distinct x), '{}') into emails
    from bands b
    join events e on e.id = b.event_id
    cross join lateral unnest(array[b.contact_email, b.head_director_email]) x
   where b.details_removed_at is null and x <> ''
     and ((now() at time zone e.timezone)::date > (e.ends_on + interval '2 years')::date
          or (b.forget_after_event and (now() at time zone e.timezone)::date > e.ends_on + 30));

  with due as (
    select b.id, b.director_user_id
      from bands b
      join events e on e.id = b.event_id
     where ((now() at time zone e.timezone)::date > (e.ends_on + interval '2 years')::date
            or (b.forget_after_event and (now() at time zone e.timezone)::date > e.ends_on + 30))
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
revoke execute on function public.purge_band_directors() from public, anon, authenticated;
grant execute on function public.purge_band_directors() to service_role;

-- ---------------------------------------------------------------------------
-- 3. After a cancel email: forget the email log for addresses nothing holds any more.
-- ---------------------------------------------------------------------------
-- Like forget_email_log (an account's log follows its own rule), but an address still on another sign-up,
-- registration, or booking keeps its log until that one's own clean-up: someone cancelling one of two shifts, a
-- parent and a teen sharing an address, a family with a second registration.
create or replace function public.forget_email_log_unless_held(p_emails text[])
returns void
language sql security definer set search_path = public
as $$
  with asked as (
    select distinct lower(trim(x)) as email from unnest(p_emails) x where x is not null and trim(x) <> ''
  ),
  free as (
    select a.email from asked a
     where not exists (select 1 from volunteers v where lower(v.email::text) = a.email or lower(v.contact_email::text) = a.email)
       and not exists (select 1 from parent_registrations r where lower(r.email::text) = a.email)
       and not exists (select 1 from conference_bookings b, jsonb_array_elements(b.parents) p
                        where lower(p ->> 'email') = a.email)
       and not exists (select 1 from bands b
                        where b.details_removed_at is null
                          and (lower(b.contact_email::text) = a.email or lower(b.head_director_email::text) = a.email))
  )
  delete from email_log l
   where lower(l.to_email::text) in (select email from free)
     and not exists (select 1 from profiles p where lower(p.email::text) = lower(l.to_email::text));
$$;
revoke execute on function public.forget_email_log_unless_held(text[]) from public, anon, authenticated;
grant execute on function public.forget_email_log_unless_held(text[]) to service_role;

-- ---------------------------------------------------------------------------
-- 4. A teen's own record is locked when found (a last-shift cancel can now delete it).
-- ---------------------------------------------------------------------------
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
     order by created_at limit 1
     for update;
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
