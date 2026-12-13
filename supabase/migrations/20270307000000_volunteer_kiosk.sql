-- =============================================================================
-- Volunteer sign-up kiosk (issue 491; docs/design-specs/2026-12-13-volunteer-kiosk.md).
--
--   * kiosk_runs: one row per kiosk an organizer starts on a device: the event, who started it, when, a hash of the
--     device's secret (its httpOnly cookie, never in the address), a salted slow hash of the 4-digit PIN (made on the
--     server), wrong tries, lock-until, and when and how it ended. No time limit (owner, 2026-12-13): it ends only from
--     the PIN on the device or End kiosk on the organizer's Volunteering page (or a fresh sign-in on the device).
--     One running kiosk per event. Only the server (service_role) reads or writes it directly.
--   * volunteers.kiosk_run_id: the run a person first signed up on, for the "Kiosk" tag and count. People added on a
--     kiosk sign-up get it too.
--   * sign_up_group gains p_kiosk_run (the old signature is dropped): the run has to be active and for this event, it's
--     paced (one sign-up per 20 seconds, 60 an hour), and the run is stored on new sign-ups. Otherwise as its latest
--     version (20270212000000_privacy_live_fixes.sql, with the event lock from 20270221000000_volunteer_needs_fixes.sql).
--   * start_kiosk / end_kiosk / kiosk_status: the organizer's side (Account Host, Hosts, Co-hosts, and Volunteer
--     Leads: can_manage_volunteers; Coordinators can't).
--   * kiosk_device / kiosk_pin_try / kiosk_end_on_device / kiosk_claim_pin_email / kiosk_pin_email_done: the device's
--     side, through the server only. A PIN try is counted before it's checked (so two at once can't slip past the
--     lock): 5 wrong locks it 1 minute, longer after each lock, and after 10 in all the PIN stops working and the
--     organizer is emailed (claimed in one statement, retried by the daily job).
-- Safe to run twice.
-- =============================================================================

create table if not exists public.kiosk_runs (
  id               uuid primary key default gen_random_uuid(),
  event_id         uuid not null references public.events (id) on delete cascade,
  started_by       uuid references auth.users (id) on delete set null,
  started_at       timestamptz not null default now(),
  token_hash       text not null,
  pin_hash         text not null,
  show_brand       boolean not null default true,
  wrong_tries      int not null default 0,
  tries_total      int not null default 0,
  locks            int not null default 0,
  locked_until     timestamptz,
  pin_off          boolean not null default false,
  pin_email_claimed_at timestamptz,
  pin_email_tries  int not null default 0,
  pin_email_sent_at timestamptz,
  signup_times     timestamptz[] not null default '{}',
  ended_at         timestamptz,
  ended_how        text check (ended_how in ('pin', 'organizer', 'sign_in')),
  ended_by         uuid references auth.users (id) on delete set null
);
create unique index if not exists kiosk_runs_one_running on public.kiosk_runs (event_id) where ended_at is null;
create index if not exists kiosk_runs_event_idx on public.kiosk_runs (event_id, started_at desc);
alter table public.kiosk_runs enable row level security;
-- No policies: people never read it directly. The organizer's page uses kiosk_status(); the device goes through the
-- server.
revoke all on public.kiosk_runs from public, anon, authenticated;
grant select, insert, update, delete on public.kiosk_runs to service_role;

alter table public.volunteers add column if not exists kiosk_run_id uuid references public.kiosk_runs (id) on delete set null;
create index if not exists volunteers_kiosk_run_idx on public.volunteers (kiosk_run_id) where kiosk_run_id is not null;
-- The organizer's volunteer list shows the "Kiosk" tag and filters by run; the public never reads it.
grant select (kiosk_run_id) on public.volunteers to authenticated, service_role;
-- (Hosts keep the table-wide update they already have on their own event's volunteers, under its row rules.)

-- ---------------------------------------------------------------------------------------------------------------
-- sign_up_group with the kiosk run
-- ---------------------------------------------------------------------------------------------------------------
drop function if exists public.sign_up_group(uuid, text, text, text, uuid[], boolean, int, jsonb, jsonb, text);
drop function if exists public.sign_up_group(uuid, text, text, text, uuid[], boolean, int, jsonb, jsonb, text, uuid);
create function public.sign_up_group(
  p_event_id   uuid,
  p_full_name  text,
  p_email      text,
  p_phone      text,
  p_shift_ids  uuid[],
  p_minor      boolean default false,
  p_age        int default null,
  p_items      jsonb default '[]',
  p_people     jsonb default '[]',
  p_consent    text default null,
  p_kiosk_run  uuid default null
)
returns jsonb
language plpgsql security definer set search_path = public
as $function$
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
  run        public.kiosk_runs;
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

  -- Anyone added takes shifts: the shift part has to be open (the event is locked for share, as in sign_up_volunteer).
  -- The event is locked first (as in sign_up_volunteer and set_volunteer_needs). Anyone added takes shifts.
  select * into ev from events where id = p_event_id for share;
  if ev.id is not null and jsonb_array_length(coalesce(p_people, '[]')) > 0 then
    perform public.volunteer_part_open(ev, 'shifts');
  end if;

  -- A sign-up kiosk (issue 491): the run has to be active and for this event, and it's paced (one sign-up per 20
  -- seconds, 60 an hour). The run row is locked, so two sign-ups from one device are counted one after the other.
  if p_kiosk_run is not null then
    select * into run from kiosk_runs where id = p_kiosk_run for update;
    if run.id is null or run.event_id <> p_event_id or run.ended_at is not null then
      raise exception 'This kiosk has ended. Please hand this device back to an organizer.' using errcode = 'P0007';
    end if;
    if exists (select 1 from unnest(run.signup_times) t where t > now() - interval '20 seconds')
       or (select count(*) from unnest(run.signup_times) t where t > now() - interval '1 hour') >= 60 then
      raise exception 'That''s a lot of sign-ups in a few minutes. Please wait a little, then try again.' using errcode = 'P0008';
    end if;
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

  -- A kiosk sign-up keeps its run on everyone it saved (the organizer's "Kiosk" tag and count); someone already on the
  -- list keeps the run they first came from.
  if p_kiosk_run is not null then
    update volunteers set kiosk_run_id = p_kiosk_run where id = any (array[booker.id] || ids) and kiosk_run_id is null;
    update kiosk_runs
       set signup_times = array(select t from unnest(signup_times) t where t > now() - interval '1 hour') || now()
     where id = p_kiosk_run;
  end if;

  return jsonb_build_object('booker', booker.id, 'people', to_jsonb(ids), 'assignments', to_jsonb(fresh));
end;
$function$;
revoke execute on function public.sign_up_group(uuid, text, text, text, uuid[], boolean, int, jsonb, jsonb, text, uuid) from public, anon, authenticated;
grant execute on function public.sign_up_group(uuid, text, text, text, uuid[], boolean, int, jsonb, jsonb, text, uuid) to service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- The organizer's side
-- ---------------------------------------------------------------------------------------------------------------
-- Starts a kiosk on this device for a published volunteer event whose sign-up is open and has shifts. The PIN and
-- device secret arrive already hashed (the server hashes them). One running kiosk per event.
create or replace function public.start_kiosk(p_event uuid, p_token_hash text, p_pin_hash text, p_show_brand boolean)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  ev  public.events;
  rid uuid;
begin
  if not public.can_manage_volunteers(p_event) then
    raise exception 'Only the event''s Hosts, Co-hosts, and Volunteer Leads can start a sign-up kiosk.' using errcode = '42501';
  end if;
  select * into ev from events where id = p_event for share;
  if ev.event_type <> 'volunteer' or ev.status <> 'published' or not public.volunteer_signup_is_open(ev)
     or ev.shifts_signup_closed or not exists (select 1 from shifts where event_id = p_event and ends_at > now()) then
    raise exception 'A kiosk can start only while sign-up is open on a published event with shifts.' using errcode = 'P0001';
  end if;
  if char_length(coalesce(p_token_hash, '')) < 40 or char_length(coalesce(p_pin_hash, '')) < 40 then
    raise exception 'Something went wrong. Please try again.' using errcode = 'P0001';
  end if;
  if exists (select 1 from kiosk_runs where event_id = p_event and ended_at is null) then
    raise exception 'A kiosk is already running for this event. End it first.' using errcode = 'P0001';
  end if;
  insert into kiosk_runs (event_id, started_by, token_hash, pin_hash, show_brand)
  values (p_event, auth.uid(), p_token_hash, p_pin_hash, coalesce(p_show_brand, true))
  returning id into rid;
  return rid;
end;
$$;
revoke execute on function public.start_kiosk(uuid, text, text, boolean) from public, anon;
grant execute on function public.start_kiosk(uuid, text, text, boolean) to authenticated;

-- End kiosk from the Volunteering page (a lost or forgotten device). Returns how many people signed up on it.
create or replace function public.end_kiosk(p_event uuid)
returns int
language plpgsql security definer set search_path = public
as $$
declare
  rid uuid;
begin
  if not public.can_manage_volunteers(p_event) then
    raise exception 'Only the event''s Hosts, Co-hosts, and Volunteer Leads can end a sign-up kiosk.' using errcode = '42501';
  end if;
  update kiosk_runs set ended_at = now(), ended_how = 'organizer', ended_by = auth.uid()
   where event_id = p_event and ended_at is null
  returning id into rid;
  if rid is null then
    return null;
  end if;
  return (select count(*) from volunteers where kiosk_run_id = rid)::int;
end;
$$;
revoke execute on function public.end_kiosk(uuid) from public, anon;
grant execute on function public.end_kiosk(uuid) to authenticated;

-- The Sign-up link card: the running kiosk (started when, how many people), or the latest ended one. People are
-- counted once each, added people included.
create or replace function public.kiosk_status(p_event uuid)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  r public.kiosk_runs;
begin
  if not public.can_manage_volunteers(p_event) then
    return null;
  end if;
  select * into r from kiosk_runs where event_id = p_event order by (ended_at is null) desc, started_at desc limit 1;
  if r.id is null then
    return null;
  end if;
  return jsonb_build_object(
    'id', r.id,
    'started_at', r.started_at,
    'ended_at', r.ended_at,
    'people', (select count(*) from volunteers where kiosk_run_id = r.id)
  );
end;
$$;
revoke execute on function public.kiosk_status(uuid) from public, anon;
grant execute on function public.kiosk_status(uuid) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- The device's side (the server, with the device's cookie)
-- ---------------------------------------------------------------------------------------------------------------
-- The run this device's cookie proves, active or not (an ended one shows "This kiosk has ended").
create or replace function public.kiosk_device(p_run uuid, p_token_hash text)
returns table (id uuid, event_id uuid, show_brand boolean, ended boolean, pin_off boolean, locked_until timestamptz)
language sql stable security definer set search_path = public
as $$
  select r.id, r.event_id, r.show_brand, r.ended_at is not null, r.pin_off, r.locked_until
    from kiosk_runs r
   where r.id = p_run and r.token_hash = p_token_hash;
$$;
revoke execute on function public.kiosk_device(uuid, text) from public, anon, authenticated;
grant execute on function public.kiosk_device(uuid, text) to service_role;

-- One PIN try, counted before the server compares it. Returns the PIN's hash to compare against, and the tries so far.
-- Refused while locked (P0009, with the lock's end), once the PIN is off (P0010), or once the run has ended.
create or replace function public.kiosk_pin_try(p_run uuid, p_token_hash text)
returns table (pin_hash text, tries_total int, locked_until timestamptz, pin_off boolean)
language plpgsql security definer set search_path = public
as $$
declare
  r public.kiosk_runs;
begin
  select * into r from kiosk_runs where id = p_run and token_hash = p_token_hash for update;
  if r.id is null or r.ended_at is not null then
    raise exception 'This kiosk has ended.' using errcode = 'P0007';
  end if;
  if r.pin_off then
    raise exception 'The PIN no longer works.' using errcode = 'P0010';
  end if;
  if r.locked_until is not null and r.locked_until > now() then
    raise exception '%', r.locked_until using errcode = 'P0009';
  end if;
  r.wrong_tries := r.wrong_tries + 1;
  r.tries_total := r.tries_total + 1;
  if r.tries_total >= 10 then
    r.pin_off := true;
  elsif r.wrong_tries >= 5 then
    -- 1 minute after the first lock, then 2, 4, … after each later one.
    r.locked_until := now() + interval '1 minute' * power(2, r.locks);
    r.locks := r.locks + 1;
    r.wrong_tries := 0;
  end if;
  update kiosk_runs k
     set wrong_tries = r.wrong_tries, tries_total = r.tries_total, locks = r.locks,
         locked_until = r.locked_until, pin_off = r.pin_off
   where k.id = r.id;
  return query select r.pin_hash, r.tries_total, r.locked_until, r.pin_off;
end;
$$;
revoke execute on function public.kiosk_pin_try(uuid, text) from public, anon, authenticated;
grant execute on function public.kiosk_pin_try(uuid, text) to service_role;

-- The right PIN, or a fresh sign-in on the device: the run ends. Returns the event, so the device opens its page.
create or replace function public.kiosk_end_on_device(p_run uuid, p_token_hash text, p_how text, p_user uuid default null)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  ev uuid;
begin
  if p_how not in ('pin', 'sign_in') then
    raise exception 'Something went wrong.' using errcode = 'P0001';
  end if;
  update kiosk_runs set ended_at = coalesce(ended_at, now()), ended_how = coalesce(ended_how, p_how),
                        ended_by = coalesce(ended_by, p_user)
   where id = p_run and token_hash = p_token_hash
  returning event_id into ev;
  return ev;
end;
$$;
revoke execute on function public.kiosk_end_on_device(uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.kiosk_end_on_device(uuid, text, text, uuid) to service_role;

-- The "PIN stopped working" email to whoever started the kiosk, claimed in one statement (E2): returned only to the
-- sender that claimed it, and only while the kiosk is still running and the email hasn't gone, isn't being sent (30 seconds), and has tries left. With no
-- p_run, the daily job's sweep: every one still waiting.
create or replace function public.kiosk_claim_pin_email(p_run uuid default null)
returns table (run_id uuid, event_id uuid, event_name text, email text, started_at timestamptz, timezone text)
language sql security definer set search_path = public
as $$
  update kiosk_runs k
     set pin_email_claimed_at = now(), pin_email_tries = k.pin_email_tries + 1
    from events e, auth.users u
   where e.id = k.event_id and u.id = k.started_by
     and (p_run is null or k.id = p_run)
     and k.pin_off and k.ended_at is null and k.pin_email_sent_at is null and k.pin_email_tries < 5
     and (k.pin_email_claimed_at is null or k.pin_email_claimed_at < now() - interval '30 seconds')
  returning k.id, k.event_id, e.name, u.email::text, k.started_at, e.timezone;
$$;
revoke execute on function public.kiosk_claim_pin_email(uuid) from public, anon, authenticated;
grant execute on function public.kiosk_claim_pin_email(uuid) to service_role;

create or replace function public.kiosk_pin_email_done(p_run uuid, p_sent boolean)
returns void
language sql security definer set search_path = public
as $$
  update kiosk_runs set pin_email_sent_at = case when p_sent then now() end, pin_email_claimed_at = case when p_sent then pin_email_claimed_at end
   where id = p_run and pin_email_sent_at is null;
$$;
revoke execute on function public.kiosk_pin_email_done(uuid, boolean) from public, anon, authenticated;
grant execute on function public.kiosk_pin_email_done(uuid, boolean) to service_role;
