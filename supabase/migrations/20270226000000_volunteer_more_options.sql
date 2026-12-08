-- A volunteer job's More options, and new homes for what only the old job page had
-- (docs/design-specs/2026-12-08-volunteer-more-options.md, build notes B1–B31; owner decisions MO1–MO4, N1–N8, P1–P6,
-- C1–C10 in docs/design-decisions/2026-12-06-volunteer-event.md).
--
--   1. Columns: stations.location_checked_at (P3: an old report-to place shows to volunteers only once an organizer
--      saves it on More options); volunteers.guardian_name, guardian_phone, imported (C1: an imported under-18's adult).
--   2. shown_location(): the one rule for where volunteers see a job's place, used by the confirmation email
--      (calendar_entries), My sign-ups (pass_agenda, my_agenda), and matched by the sign-up page (src/lib/report-to.ts).
--   3. signup_change_emails: new kinds for "what changed" (P1) and a released spot (N8), with the job's name and the
--      changed fields.
--   4. save_job_options() / save_job_option(): the only way a volunteer job's or list's place, instructions, Adults
--      only, and adults needed change (S1, E12): one column per field, checks the screen makes (place 200, instructions
--      2,000, adults needed 1–50 and no more than the biggest shift), and the email to people signed up when asked (P1).
--      A plain update of those columns on a volunteer event is refused (E8).
--   5. job_age_counts(): under-18 counts for the published notes (B6), counts only.
--   6. release_minor_spot(): Release spot for an under-18 who signed up before an age rule, always emailing whoever
--      they're reached at (N8, C2), safe to tap twice (E2).
--   7. station_roster(): an under-18's own number is never returned; the adult who signed them up (or, imported, the
--      parent or guardian on the sheet) is (P2, B25).
--   8. Age rules for every way in (E6, B21, B24): book_group holds adults' spots for imports and walk-ups too;
--      sign_up_volunteer refuses an under-18 on an adults-only list; import_volunteer keeps no teen's own number (C1),
--      and never merges someone else with the same email (E15, BC5).
--   9. A copy keeps a checked place unless it holds "[new date]" (BC2).
--  10. volunteer_part_signups (the "couldn't email" list) never returns an under-18's own number (E14).
--  11. calendar_entries returns the event's kind, for "Coordinator:" or "Lead:" in shift emails (BC3).
-- Built check fixes: job_change_recipients / job_email_reach (the email count is the send's), release_recipients (the
-- confirm names who's emailed), Release spot only on a published event, and the database's age messages.
-- Safe to run twice.

-- ---------------------------------------------------------------------------------------------------------------
-- 1. Columns
-- ---------------------------------------------------------------------------------------------------------------
alter table public.stations add column if not exists location_checked_at timestamptz;
-- Everyone who reads a job reads whether its place is checked (the sign-up page is anon). Nobody writes it directly:
-- save_job_options sets it.
grant select (location_checked_at) on public.stations to anon, authenticated;
grant select, insert, update on public.stations to service_role;

-- An under-18 from a spreadsheet: the parent or guardian on the sheet (C1). Deleted with the volunteer's row 10 days
-- after the event (purge_volunteers deletes the whole row). Read only through station_roster.
alter table public.volunteers add column if not exists guardian_name text;
alter table public.volunteers add column if not exists guardian_phone text;
alter table public.volunteers add column if not exists imported boolean not null default false;
alter table public.volunteers drop constraint if exists volunteers_guardian_name_len;
alter table public.volunteers add constraint volunteers_guardian_name_len check (guardian_name is null or char_length(guardian_name) <= 200);
alter table public.volunteers drop constraint if exists volunteers_guardian_phone_len;
alter table public.volunteers add constraint volunteers_guardian_phone_len check (guardian_phone is null or char_length(guardian_phone) <= 40);
revoke select (guardian_name, guardian_phone) on public.volunteers from anon, authenticated;
grant select (imported) on public.volunteers to authenticated;
grant select, insert, update, delete on public.volunteers to service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 2. Where volunteers see a job's place: one rule
-- ---------------------------------------------------------------------------------------------------------------
-- Other kinds of event and items lists (their drop-off place always showed): the saved place. A volunteer event's job:
-- only once it was saved on More options (P3); before that, an old place stays hidden from volunteers.
create or replace function public.shown_location(p_station uuid)
returns text
language sql stable security definer set search_path = public
as $$
  select case
           when e.event_type::text <> 'volunteer' or s.signup_kind = 'items' or s.location_checked_at is not null
             then nullif(btrim(s.location), '')
         end
    from stations s join events e on e.id = s.event_id
   where s.id = p_station;
$$;
revoke execute on function public.shown_location(uuid) from public;
grant execute on function public.shown_location(uuid) to anon, authenticated, service_role;

-- Latest versions: calendar_entries and pass_agenda 20270212000000_privacy_live_fixes.sql, my_agenda
-- 20261004050000_volunteer_passes_and_calendar.sql. Only the place changes: st.location becomes shown_location(st.id).
do $$
declare
  fn  text;
  def text;
  was text;
begin
  foreach fn in array array['public.calendar_entries(uuid[], boolean)', 'public.pass_agenda(uuid[], uuid[])', 'public.my_agenda()'] loop
    if to_regprocedure(fn) is null then
      continue;
    end if;
    def := pg_get_functiondef(fn::regprocedure);
    if position('shown_location' in def) = 0 then
      was := def;
      def := replace(def, 'st.name, st.location, st.instructions', 'st.name, public.shown_location(st.id), st.instructions');
      if def = was then
        raise exception '%: the place column was not found', fn;
      end if;
      execute def;
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 3. signup_change_emails: what changed, and a released spot
-- ---------------------------------------------------------------------------------------------------------------
alter table public.signup_change_emails add column if not exists job_name text;
alter table public.signup_change_emails add column if not exists changes jsonb;
alter table public.signup_change_emails drop constraint if exists signup_change_emails_job_name_check;
alter table public.signup_change_emails add constraint signup_change_emails_job_name_check
  check (job_name is null or char_length(job_name) <= 200);
alter table public.signup_change_emails drop constraint if exists signup_change_emails_kind_check;
alter table public.signup_change_emails add constraint signup_change_emails_kind_check
  check (kind in ('items_hidden', 'shifts_hidden', 'job_hidden', 'details_changed', 'spot_released'));
-- Still the sender's table only: nobody signed in reads or writes it.
revoke all on public.signup_change_emails from anon, authenticated;
grant all on public.signup_change_emails to service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 3b. Who a "what changed" email reaches (L11, built check): one rule for the count the page offers and the send
-- ---------------------------------------------------------------------------------------------------------------
-- One row per person signed up for the job (or bringing from the list): the address they're reached at (their own,
-- or whoever signed them up) and who it greets. to_email is blank for someone with no address at all.
create or replace function public.job_change_recipients(p_job uuid)
returns table (volunteer_id uuid, to_email citext, greet text)
language sql stable security definer set search_path = public
as $$
  with kind as (
    select signup_kind = 'items' as items from stations where id = p_job
  ), people as (
    select distinct va.volunteer_id as id from volunteer_assignments va join shifts s on s.id = va.shift_id
     where s.station_id = p_job and not coalesce((select items from kind), false)
    union
    select distinct x.volunteer_id from item_signups x join station_items i on i.id = x.item_id
     where i.station_id = p_job and coalesce((select items from kind), false)
  )
  select v.id,
         coalesce(v.email, v.contact_email, b.email, b.contact_email),
         split_part(btrim(case when v.email is null and v.contact_email is null and b.id is not null then b.full_name else v.full_name end), ' ', 1)
    from people p join volunteers v on v.id = p.id left join volunteers b on b.id = v.contact_id;
$$;
revoke execute on function public.job_change_recipients(uuid) from public, anon, authenticated;
grant execute on function public.job_change_recipients(uuid) to service_role;

-- "Email the N volunteers": per job of the event, how many addresses the send would reach (one email per address, as
-- save_job_options sends) and how many people have none. Hosts, co-hosts, and Volunteer Leads.
create or replace function public.job_email_reach(p_event uuid)
returns table (job uuid, emails int, no_email int)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.can_manage_volunteers(p_event) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return query
    select s.id,
           (count(distinct lower(btrim(r.to_email::text))) filter (where coalesce(btrim(r.to_email::text), '') <> ''))::int,
           (count(r.volunteer_id) filter (where coalesce(btrim(r.to_email::text), '') = ''))::int
      from stations s
      left join lateral public.job_change_recipients(s.id) r on true
     where s.event_id = p_event
     group by s.id;
end;
$$;
revoke execute on function public.job_email_reach(uuid) from public, anon;
grant execute on function public.job_email_reach(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 4. Saving a job's or list's options, one field at a time
-- ---------------------------------------------------------------------------------------------------------------
-- p_changes: {"location": "Craft tent", "instructions": "...", "adults_only": true, "min_adults": 2}; any of them.
-- Each field present is written with its own `update … set <column>`, so a save of the place never touches the
-- instructions or the age rules (S1, E12). p_notify: when the event is published and the place or instructions
-- changed, one email per person signed up for the job or list (their own address, or whoever signed them up), saying
-- only what changed (P1). p_request: the email batch, so a retry or a second tap sends nothing new (E2).
-- Returns {changed: [fields], minors, shifts_over, batch, emailed, no_email}.
create or replace function public.save_job_options(p_event uuid, p_job uuid, p_changes jsonb, p_notify boolean default false, p_request uuid default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  j         record;
  ev        events;
  k         text;
  v_text    text;
  v_bool    boolean;
  v_int     int;
  biggest   int;
  changed   text[] := '{}';
  told      jsonb := '[]';
  bid       uuid := coalesce(p_request, gen_random_uuid());
  n_mail    int := 0;
  n_none    int := 0;
  n_minors  int := 0;
  n_over    int := 0;
  items     boolean;
begin
  if p_job is null or p_changes is null or jsonb_typeof(p_changes) <> 'object' then
    raise exception 'Something went wrong. Reload the page and try again.' using errcode = 'P0001';
  end if;
  select s.id, s.event_id, s.name, s.signup_kind, s.checkpoint_kind into j from stations s where s.id = p_job;
  if not found then
    raise exception 'It was removed a moment ago. Reload the page' using errcode = 'P0001', hint = 'gone';
  end if;
  if not public.can_manage_volunteers(j.event_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- The job the page holds belongs to the event the page is for (a stale or edited link is refused).
  if p_event is distinct from j.event_id then
    raise exception 'Something went wrong. Reload the page and try again.' using errcode = 'P0001';
  end if;
  select * into ev from events where id = j.event_id;
  if ev.event_type::text <> 'volunteer' or j.checkpoint_kind is not null then
    raise exception 'This is only for volunteer events.' using errcode = 'P0001';
  end if;
  items := j.signup_kind = 'items';
  for k in select jsonb_object_keys(p_changes) loop
    if k not in ('location', 'instructions', 'adults_only', 'min_adults') or (items and k = 'min_adults') then
      raise exception 'Something went wrong. Reload the page and try again.' using errcode = 'P0001';
    end if;
  end loop;

  -- One save of this job at a time (another organizer's save waits, then sees this one's values).
  perform 1 from stations where id = p_job for no key update;
  if not found then
    raise exception 'It was removed a moment ago. Reload the page' using errcode = 'P0001', hint = 'gone';
  end if;

  if p_changes ? 'location' then
    -- One paragraph: line breaks become spaces (the box moves on with Enter).
    v_text := nullif(btrim(regexp_replace(coalesce(p_changes ->> 'location', ''), '\s*[\r\n]+\s*', ' ', 'g')), '');
    if char_length(coalesce(v_text, '')) > 200 then
      raise exception '% characters. Keep it to 200 or fewer', char_length(v_text) using errcode = 'P0001', hint = 'location';
    end if;
    if (select location is distinct from v_text from stations where id = p_job) then
      update stations set location = v_text, location_checked_at = now() where id = p_job;
      changed := changed || 'location'::text;
      if v_text is not null then
        told := told || jsonb_build_array(jsonb_build_object('label', case when items then 'Drop-off' else 'Report to' end, 'text', v_text));
      end if;
    elsif (select location_checked_at is null from stations where id = p_job) then
      -- The same place, saved on More options: it's checked now (P3), and shows to volunteers from here on.
      update stations set location_checked_at = now() where id = p_job;
      changed := changed || 'location_checked'::text;
    end if;
  end if;

  if p_changes ? 'instructions' then
    v_text := nullif(btrim(coalesce(p_changes ->> 'instructions', '')), '');
    if char_length(coalesce(v_text, '')) > 2000 then
      raise exception '% characters. Keep it to 2,000 or fewer', to_char(char_length(v_text), 'FM9,999,999') using errcode = 'P0001', hint = 'instructions';
    end if;
    if (select instructions is distinct from v_text from stations where id = p_job) then
      update stations set instructions = v_text where id = p_job;
      changed := changed || 'instructions'::text;
      if v_text is not null then
        told := told || jsonb_build_array(jsonb_build_object('label', case when items then 'Instructions' else 'What they do' end, 'text', v_text));
      end if;
    end if;
  end if;

  if p_changes ? 'adults_only' then
    if jsonb_typeof(p_changes -> 'adults_only') <> 'boolean' then
      raise exception 'Something went wrong. Reload the page and try again.' using errcode = 'P0001';
    end if;
    v_bool := (p_changes ->> 'adults_only')::boolean;
    if (select adults_only is distinct from v_bool from stations where id = p_job) then
      update stations set adults_only = v_bool where id = p_job;
      changed := changed || 'adults_only'::text;
    end if;
  end if;

  if p_changes ? 'min_adults' then
    if jsonb_typeof(p_changes -> 'min_adults') = 'null' or coalesce(p_changes ->> 'min_adults', '') in ('', '0') then
      v_int := null;
    elsif (p_changes ->> 'min_adults') !~ '^\d{1,2}$' then
      raise exception 'Use a number from 1 to 50' using errcode = 'P0001', hint = 'min_adults';
    else
      v_int := (p_changes ->> 'min_adults')::int;
      if v_int = 0 then
        v_int := null;
      end if;
    end if;
    if v_int is not null then
      if v_int > 50 then
        raise exception 'Use a number from 1 to 50' using errcode = 'P0001', hint = 'min_adults';
      end if;
      select max(max_capacity) into biggest from shifts where station_id = p_job;
      if biggest is not null and v_int > biggest then
        raise exception '%''s biggest shift has % %. Use % or fewer', j.name, biggest, case when biggest = 1 then 'spot' else 'spots' end, biggest
          using errcode = 'P0001', hint = 'min_adults';
      end if;
    end if;
    if (select min_adults is distinct from v_int from stations where id = p_job) then
      update stations set min_adults = v_int where id = p_job;
      changed := changed || 'min_adults'::text;
    end if;
  end if;

  -- Under-18s already on the job that the age rules now leave out (the notes after saving).
  select (c ->> 'minors')::int, (c ->> 'shifts_over')::int into n_minors, n_over from public.job_age_counts(p_job) c;

  -- P1: tell the people signed up what changed. Only on a published event, only when asked, only the place and the
  -- instructions (name fixes and age rules never email).
  if coalesce(p_notify, false) and ev.status::text = 'published' and jsonb_array_length(told) > 0 then
    -- The same people and addresses job_email_reach counted for the page (3b).
    with addr as (
      select r.to_email, r.greet from public.job_change_recipients(p_job) r
    ), counted as (
      select count(*) filter (where coalesce(btrim(to_email::text), '') = '') as none from addr
    ), ins as (
      insert into signup_change_emails (event_id, batch, kind, to_email, greet_name, job_name, changes, created_by)
      select j.event_id, bid, 'details_changed', a.to_email, min(a.greet), left(j.name, 200), told, auth.uid()
        from addr a
       where coalesce(btrim(a.to_email::text), '') <> ''
       group by a.to_email
      on conflict (batch, to_email, kind) do nothing
      returning 1
    )
    select (select count(*) from ins), (select none from counted) into n_mail, n_none;
  end if;

  return jsonb_build_object('changed', to_jsonb(changed), 'minors', coalesce(n_minors, 0), 'shifts_over', coalesce(n_over, 0),
                            'batch', case when n_mail > 0 then bid end, 'emailed', n_mail, 'no_email', coalesce(n_none, 0));
end;
$$;

-- One field (B3, B18): the same checks and the same single-column update.
create or replace function public.save_job_option(p_event uuid, p_job uuid, p_field text, p_value jsonb, p_notify boolean default false, p_request uuid default null)
returns jsonb
language sql security definer set search_path = public
as $$
  select public.save_job_options(p_event, p_job, jsonb_build_object(coalesce(p_field, ''), p_value), p_notify, p_request);
$$;

-- Under-18s on a job and its shifts, as counts (B6): how many are signed up when the job is adults only (or would be),
-- and how many shifts hold more under-18s than adults needed leaves room for. Hosts, co-hosts, Volunteer Leads, and the
-- job's Coordinators.
create or replace function public.job_age_counts(p_job uuid)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  st      stations;
  minors  int := 0;
  over    int := 0;
begin
  select * into st from stations where id = p_job;
  if st.id is null then
    return jsonb_build_object('minors', 0, 'shifts_over', 0, 'signed_up', 0);
  end if;
  if not (public.can_manage_volunteers(st.event_id) or public.leads_station(p_job)) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if st.signup_kind = 'items' then
    select count(distinct v.id) into minors
      from item_signups x join station_items i on i.id = x.item_id join volunteers v on v.id = x.volunteer_id
     where i.station_id = p_job and v.minor;
  else
    select count(*) into minors
      from volunteer_assignments va join shifts s on s.id = va.shift_id join volunteers v on v.id = va.volunteer_id
     where s.station_id = p_job and v.minor;
    if st.min_adults is not null and not st.adults_only then
      select count(*) into over from (
        select s.id from shifts s
          left join volunteer_assignments va on va.shift_id = s.id
          left join volunteers v on v.id = va.volunteer_id and v.minor
         where s.station_id = p_job and not s.adults_only
         group by s.id, s.max_capacity
        having count(v.id) > greatest(s.max_capacity - st.min_adults, 0)) q;
    end if;
  end if;
  return jsonb_build_object('minors', minors, 'shifts_over', over,
                            'signed_up', (select coalesce(sum(registered_count), 0) from shifts where station_id = p_job)
                                         + (select coalesce(sum(claimed_count), 0) from station_items where station_id = p_job));
end;
$$;

revoke execute on function public.save_job_options(uuid, uuid, jsonb, boolean, uuid) from public, anon;
grant execute on function public.save_job_options(uuid, uuid, jsonb, boolean, uuid) to authenticated, service_role;
revoke execute on function public.save_job_option(uuid, uuid, text, jsonb, boolean, uuid) from public, anon;
grant execute on function public.save_job_option(uuid, uuid, text, jsonb, boolean, uuid) to authenticated, service_role;
revoke execute on function public.job_age_counts(uuid) from public, anon;
grant execute on function public.job_age_counts(uuid) to authenticated, service_role;

-- A volunteer event's place, instructions, and age rules change only through save_job_options (E8): a plain update from
-- an old page or a second tab would skip the checks and the email. Other kinds of event keep their editor's update.
-- Runs as the person updating (not security definer), so current_user is who they are; the functions above run as
-- their owner and pass.
create or replace function public.stations_volunteer_options_guard()
returns trigger
language plpgsql set search_path = public
as $$
begin
  if current_user in ('authenticated', 'anon')
     and (new.location is distinct from old.location or new.instructions is distinct from old.instructions
          or new.adults_only is distinct from old.adults_only or new.min_adults is distinct from old.min_adults)
     and exists (select 1 from events e where e.id = new.event_id and e.event_type::text = 'volunteer') then
    raise exception 'Something went wrong. Reload the page and try again.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function public.stations_volunteer_options_guard() from public, anon, authenticated;
drop trigger if exists stations_volunteer_options_guard on public.stations;
create trigger stations_volunteer_options_guard before update of location, instructions, adults_only, min_adults on public.stations
  for each row execute function public.stations_volunteer_options_guard();

-- ---------------------------------------------------------------------------------------------------------------
-- 6. Release spot for an under-18 who signed up before an age rule (S3, N8, C2)
-- ---------------------------------------------------------------------------------------------------------------
-- Who a released spot is told (L11, built check): the under-18 at their own address (email, or the address they share
-- with a parent: contact_email), and the adult who signed them up, if any. One email per address; when both are the
-- same address, it greets the adult. to_name is null for no one in particular. The roster shows these names in the
-- confirm, and release_minor_spot sends to exactly these rows.
create or replace function public.release_recipients(p_volunteer uuid)
returns table (to_email citext, to_name text, greet text)
language sql stable security definer set search_path = public
as $$
  select distinct on (lower(x.e::text)) x.e, x.nm, nullif(split_part(btrim(coalesce(x.nm, '')), ' ', 1), '')
    from volunteers v
    left join volunteers b on b.id = v.contact_id
    cross join lateral (values (coalesce(b.email, b.contact_email), b.full_name, 1),
                               (coalesce(v.email, v.contact_email), v.full_name, 2)) x(e, nm, ord)
   where v.id = p_volunteer and coalesce(btrim(x.e::text), '') <> ''
   order by lower(x.e::text), x.ord;
$$;
revoke execute on function public.release_recipients(uuid) from public, anon, authenticated;
grant execute on function public.release_recipients(uuid) to service_role;

-- Takes them off the shift and queues one email to each release_recipients row (N8: always told, when there's an
-- address). Only an under-18 on a published event's job that's now adults only, or on a shift with more under-18s than
-- adults needed leaves room for. A second tap (the same request) finds them gone and sends nothing new. Returns
-- {released, batch, emailed, to_names: [names queued], who}.
create or replace function public.release_minor_spot(p_assignment uuid, p_request uuid default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  a       record;
  ev      events;
  bid     uuid := coalesce(p_request, gen_random_uuid());
  n_mail  int := 0;
  names   jsonb := '[]';
  line    text;
begin
  select va.id, va.shift_id, va.volunteer_id, s.station_id, s.event_id, s.starts_at, s.max_capacity, s.adults_only as shift_adults,
         st.name as job, st.adults_only, st.min_adults, v.full_name, v.minor
    into a
    from volunteer_assignments va
    join shifts s on s.id = va.shift_id
    join stations st on st.id = s.station_id
    join volunteers v on v.id = va.volunteer_id
   where va.id = p_assignment;
  if not found then
    -- Already released (a second tap or another organizer): nothing new happens; the first answer's emails stand.
    if exists (select 1 from signup_change_emails where batch = bid) then
      return jsonb_build_object('released', true, 'batch', null, 'emailed', 0, 'already', true,
                                'to_names', coalesce((select jsonb_agg(coalesce(nullif(greet_name, ''), to_email::text)) from signup_change_emails where batch = bid), '[]'));
    end if;
    raise exception 'It was removed a moment ago. Reload the page' using errcode = 'P0001', hint = 'gone';
  end if;
  if not public.can_manage_volunteers(a.event_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select * into ev from events where id = a.event_id;
  if ev.event_type::text <> 'volunteer' or not a.minor then
    raise exception 'Something went wrong. Reload the page and try again.' using errcode = 'P0001';
  end if;
  -- A draft has nobody to release: Release spot is for a published event (built check).
  if ev.status::text <> 'published' then
    raise exception 'Release spot is for a published event.' using errcode = 'P0001';
  end if;
  if not (a.adults_only or a.shift_adults
          or (a.min_adults is not null and (select count(*) from volunteer_assignments x join volunteers y on y.id = x.volunteer_id
                                              where x.shift_id = a.shift_id and y.minor) > greatest(a.max_capacity - a.min_adults, 0))) then
    raise exception 'This spot isn''t affected by an age rule.' using errcode = 'P0001';
  end if;

  perform 1 from shifts where id = a.shift_id for update;
  delete from volunteer_assignments where id = a.id and shift_id = a.shift_id;
  if not found then
    raise exception 'It was removed a moment ago. Reload the page' using errcode = 'P0001', hint = 'gone';
  end if;
  update shifts set registered_count = greatest(registered_count - 1, 0) where id = a.shift_id;

  line := a.job || ', ' || to_char(a.starts_at at time zone ev.timezone, 'Dy, Mon FMDD, FMHH12:MI AM');
  with ins as (
    insert into signup_change_emails (event_id, batch, kind, to_email, greet_name, what_changed, job_name, changes, created_by)
    select a.event_id, bid, 'spot_released', r.to_email, r.greet, left(line, 2000), left(a.job, 200),
           jsonb_build_array(jsonb_build_object('label', 'who', 'text', a.full_name),
                             jsonb_build_object('label', 'why', 'text', case when a.adults_only or a.shift_adults then 'adults_only' else 'adults_needed' end)),
           auth.uid()
      from public.release_recipients(a.volunteer_id) r
    on conflict (batch, to_email, kind) do nothing
    returning to_email
  )
  select count(*), coalesce(jsonb_agg(coalesce(r.to_name, '')), '[]')
    into n_mail, names
    from ins join public.release_recipients(a.volunteer_id) r on r.to_email = ins.to_email;
  return jsonb_build_object('released', true, 'batch', case when n_mail > 0 then bid end, 'emailed', n_mail,
                            'to_names', names, 'who', a.full_name);
end;
$$;
revoke execute on function public.release_minor_spot(uuid, uuid) from public, anon;
grant execute on function public.release_minor_spot(uuid, uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 7. station_roster: never a teen's own number (P2, B25)
-- ---------------------------------------------------------------------------------------------------------------
-- Latest version: 20270212000000_privacy_live_fixes.sql. Changes: `phone` is null for every under-18; new columns
-- `adult_name` and `adult_phone` (whoever signed them up on the form, or the parent or guardian from a spreadsheet),
-- `imported`, `walk_up`, and `release_to` (who Release spot would email). Who sees numbers and when is
-- unchanged (hosts, co-hosts, and Volunteer Leads any day; a job's Coordinator on event day). New columns, so it's
-- made again.
drop function if exists public.station_roster(uuid);
create function public.station_roster(p_station_id uuid)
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
  guardian_confirmed  boolean,
  adult_name          text,
  adult_phone         text,
  imported            boolean,
  walk_up             boolean,
  release_to          text[]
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
           case when show_pii and not v.minor then v.phone end,
           va.checked_in_at,
           not show_pii,
           v.minor,
           c.full_name,
           v.minor and exists (select 1 from minor_consents mc where mc.volunteer_id = v.id),
           case when v.minor then coalesce(c.full_name, v.guardian_name) end,
           case when show_pii and v.minor then coalesce(c.phone, v.guardian_phone) end,
           v.imported,
           v.walk_up,
           -- Who Release spot would email (its confirm names them, L11): managers only, under-18s only. A null name is
           -- an address with no one in particular.
           case when show_pii and v.minor and public.can_manage_volunteers(ev_id)
                then array(select coalesce(r.to_name, '') from public.release_recipients(v.id) r) end
      from shifts s
      join volunteer_assignments va on va.shift_id = s.id
      join volunteers v on v.id = va.volunteer_id
      left join volunteers c on c.id = v.contact_id
     where s.station_id = p_station_id
     order by s.starts_at, v.full_name;
end;
$$;
revoke execute on function public.station_roster(uuid) from public, anon;
grant execute on function public.station_roster(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 8. Age rules for every way in
-- ---------------------------------------------------------------------------------------------------------------
-- Latest version: 20270110000000_held_adult_spots.sql. Changes: the spots held for adults are held for imports and
-- walk-ups too (p_over_capacity no longer skips the check), so a spreadsheet or the desk can't put an under-18 into a
-- spot kept for an adult (E6, B21); its message names the job and the hours and says what to do next.
-- "12:00 – 2:00 PM", "10:00 AM – 12:00 PM": a shift's hours in the event's time zone, as the app writes them
-- (formatTimeRange), for the database's own messages.
create or replace function public.shift_hours(p_starts timestamptz, p_ends timestamptz, p_tz text)
returns text
language sql stable set search_path = public
as $$
  select case when to_char(p_starts at time zone p_tz, 'AM') = to_char(p_ends at time zone p_tz, 'AM')
              then to_char(p_starts at time zone p_tz, 'FMHH12:MI')
              else to_char(p_starts at time zone p_tz, 'FMHH12:MI AM') end
         || ' – ' || to_char(p_ends at time zone p_tz, 'FMHH12:MI AM');
$$;
grant execute on function public.shift_hours(timestamptz, timestamptz, text) to anon, authenticated, service_role;

create or replace function public.book_group(p_event_id uuid, p_people uuid[], p_shift_ids uuid[], p_check_in boolean, p_over_capacity boolean)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  sh       public.shifts;
  person   uuid;
  needed   int;
  who      text;
  why      text;
  is_minor boolean;
  taken    int;
  ordered  uuid[];
begin
  select coalesce(array_agg(v.id order by v.minor, array_position(p_people, v.id)), '{}') into ordered
    from volunteers v where v.id = any (p_people);
  for sh in
    select * from shifts
    where id = any (p_shift_ids) and event_id = p_event_id
    order by id
    for update
  loop
    select count(*) into needed from unnest(p_people) p
     where not exists (select 1 from volunteer_assignments where shift_id = sh.id and volunteer_id = p);
    continue when needed = 0; -- already booked; signing up twice is harmless
    if sh.registered_count + needed > sh.max_capacity then
      if p_over_capacity then
        update shifts set max_capacity = registered_count + needed where id = sh.id;
        -- Kept in step, now that the held-spot check below runs for these too.
        sh.max_capacity := sh.registered_count + needed;
      elsif sh.registered_count >= sh.max_capacity then
        raise exception 'Sorry, "%" just filled up. Please pick another shift.', sh.title using errcode = 'P0002';
      else
        raise exception 'Only % left in "%" for your group of %. Please pick another shift.',
          case when sh.max_capacity - sh.registered_count = 1 then '1 spot' else (sh.max_capacity - sh.registered_count) || ' spots' end,
          sh.title, needed
          using errcode = 'P0002';
      end if;
    end if;
    foreach person in array ordered loop
      continue when exists (select 1 from volunteer_assignments where shift_id = sh.id and volunteer_id = person);
      select public.shift_ineligible(sh.id, v.minor, v.age), case when v.contact_id is null then 'You' else v.full_name end, v.minor
        into why, who, is_minor
        from volunteers v where v.id = person;
      if why = 'Adults only' then
        raise exception '"%" is for adults only (18+). % can''t sign up for it.', sh.title, who using errcode = 'P0005';
      elsif why is not null then
        raise exception '"%" is for ages % and up. % can''t sign up for it.', sh.title, sh.min_age, who using errcode = 'P0005';
      end if;
      -- Spots held for adults: an under-18 needs an open spot beyond the adults the shift still needs, however they
      -- come in (the sign-up page, a group, a spreadsheet, or the desk).
      if is_minor then
        select count(*) into taken from volunteer_assignments where shift_id = sh.id;
        if sh.max_capacity - taken <= public.adults_still_needed(sh.id) then
          -- The job and the shift's hours, and what to do next (built check, Content).
          raise exception 'The spots left in %, %, are kept for adults (18+). Pick another shift.',
            (select st.name from stations st where st.id = sh.station_id),
            public.shift_hours(sh.starts_at, sh.ends_at, (select e.timezone from events e where e.id = sh.event_id))
            using errcode = 'P0005';
        end if;
      end if;
      if exists (
        select 1 from volunteer_assignments a
        join shifts s2 on s2.id = a.shift_id
        where a.volunteer_id = person
          and tstzrange(s2.starts_at, s2.ends_at) && tstzrange(sh.starts_at, sh.ends_at)
      ) then
        select case when v.contact_id is null then 'you' else v.full_name end into who from volunteers v where v.id = person;
        raise exception '"%" overlaps with another shift % signed up for.', sh.title, who using errcode = 'P0003';
      end if;
      insert into volunteer_assignments (shift_id, volunteer_id, checked_in_at, checked_in_by)
      values (sh.id, person, case when p_check_in then now() end, case when p_check_in then auth.uid() end);
    end loop;
    update shifts set registered_count = registered_count + needed where id = sh.id;
  end loop;

  if (select count(*) from shifts where id = any (p_shift_ids) and event_id = p_event_id)
     <> cardinality(array(select distinct unnest(p_shift_ids))) then
    raise exception 'One of the selected shifts does not exist' using errcode = 'P0001';
  end if;
end;
$$;
revoke execute on function public.book_group(uuid, uuid[], uuid[], boolean, boolean) from public, anon, authenticated;
grant execute on function public.book_group(uuid, uuid[], uuid[], boolean, boolean) to service_role;

-- Latest version: 20270220000000_volunteer_needs.sql. One change: an under-18 can't pick from an items list that's
-- adults only (N5 changed, B24). The group sign-up (sign_up_group) books its items through this function too.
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
  v_list    text;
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
      -- A list that's adults only (18+): nobody under 18 picks from it (N5 changed).
      if vol.minor then
        select st.name into v_list from stations st where st.id = it.station_id and st.adults_only;
        if v_list is not null then
          raise exception '"%" is for adults (18+) only. Ask a parent or guardian to sign up to bring it.', v_list using errcode = 'P0005';
        end if;
      end if;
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

-- Latest version: 20261118000000_spreadsheet_imports.sql. Changes (C1, B21): an under-18's own phone number is never
-- kept; the sheet's parent or guardian name and phone are, on their row; the row is marked imported; the age rules
-- are checked by book_group as for every other way in; and someone else already on the event with the same email is
-- never merged with the row (E15, BC5). New arguments, so the old one is dropped.
drop function if exists public.import_volunteer(uuid, text, text, text, boolean, jsonb, uuid[]);
create or replace function public.import_volunteer(
  p_event           uuid,
  p_full_name       text,
  p_email           text,
  p_phone           text,
  p_minor           boolean,
  p_companions      jsonb,
  p_shift_ids       uuid[],
  p_guardian_name   text default null,
  p_guardian_phone  text default null
)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  nm      text;
  vol_id  uuid;
  ph      text;
  other   text;
  g_nm    text := nullif(left(regexp_replace(btrim(coalesce(p_guardian_name, '')), '\s+', ' ', 'g'), 200), '');
  g_ph    text := nullif(left(btrim(coalesce(p_guardian_phone, '')), 40), '');
begin
  if not public.can_manage_volunteers(p_event) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_shift_ids), 0) = 0 then
    raise exception 'No shift picked.' using errcode = 'P0001';
  end if;
  nm := case when p_minor then public.minor_name(p_full_name) else regexp_replace(trim(coalesce(p_full_name, '')), '\s+', ' ', 'g') end;
  if length(nm) not between 1 and 200 then
    raise exception 'Name is missing.' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_email), '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Email isn''t valid.' using errcode = 'P0001';
  end if;
  -- An email address isn't a person (E15, owner BC5's stopgap until the import cleanup): someone else already on the
  -- event with this address (their own, or one they share with a parent) is never merged with this row, or booked on
  -- its shifts. The same person (the same name) can still be added to more shifts.
  select v.full_name into other
    from volunteers v
   where v.event_id = p_event and (v.email = lower(trim(p_email)) or v.contact_email = lower(trim(p_email)))
     and lower(v.full_name) <> lower(nm)
   order by v.created_at
   limit 1;
  if other is not null then
    raise exception '% uses the same email as %. Add them one at a time for now', nm, other using errcode = 'P0001', hint = 'same_email';
  end if;

  insert into volunteers (event_id, full_name, email, phone, minor, imported, guardian_name, guardian_phone)
  values (p_event, nm, lower(trim(p_email)),
          case when coalesce(p_minor, false) then null else nullif(trim(coalesce(p_phone, '')), '') end,
          coalesce(p_minor, false), true,
          case when coalesce(p_minor, false) then g_nm end,
          case when coalesce(p_minor, false) then g_ph end)
  on conflict (event_id, email) do update set email = volunteers.email
  returning id, phone into vol_id, ph;

  perform public.book_group(
    p_event,
    array[vol_id] || public.signup_companions(p_event, vol_id, ph, coalesce(p_companions, '[]'), false),
    p_shift_ids, false, true);
  return vol_id;
end;
$$;
revoke execute on function public.import_volunteer(uuid, text, text, text, boolean, jsonb, uuid[], text, text) from public, anon;
grant execute on function public.import_volunteer(uuid, text, text, text, boolean, jsonb, uuid[], text, text) to authenticated, service_role;

-- The importer's check before importing (B21): whether one person can take one shift under its age rules, in the
-- same words book_group uses. Read-only.
create or replace function public.import_age_problem(p_shift uuid, p_minor boolean)
returns text
language plpgsql stable security definer set search_path = public
as $$
declare
  sh   shifts;
  st   stations;
  why  text;
begin
  select * into sh from shifts where id = p_shift;
  if sh.id is null or not public.can_manage_volunteers(sh.event_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select * into st from stations where id = sh.station_id;
  why := public.shift_ineligible(sh.id, p_minor, null);
  if why = 'Adults only' then
    return st.name || ' is adults only';
  elsif why is not null then
    return st.name || ' is for ages ' || sh.min_age || ' and up';
  end if;
  if coalesce(p_minor, false) and greatest(sh.max_capacity, sh.registered_count + 1) - sh.registered_count <= public.adults_still_needed(sh.id) then
    return 'the spots left in ' || st.name || ' are kept for adults (18+)';
  end if;
  return null;
end;
$$;
revoke execute on function public.import_age_problem(uuid, boolean) from public, anon;
grant execute on function public.import_age_problem(uuid, boolean) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 9. A copy keeps a checked place (owner BC2)
-- ---------------------------------------------------------------------------------------------------------------
-- Latest version: 20270220000000_volunteer_needs.sql. One addition: a volunteer job's place that was checked on the
-- event copied, and came over unchanged (no "[new date]" in it), is checked on the copy too, so volunteers see it
-- without saving it again. A place holding "[new date]" still asks to be checked (and publishing waits for it).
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
    -- BC2: the same job (by its place and kind), the same words, no "[new date]".
    update stations ds
       set location_checked_at = now()
      from stations ss
     where ss.event_id = src.id and ds.event_id = dst.id
       and ds.sort_order = ss.sort_order and ds.signup_kind is not distinct from ss.signup_kind
       and ss.location_checked_at is not null and ds.location_checked_at is null
       and ds.location is not null and ds.location = ss.location
       and position('[new date]' in ds.location) = 0;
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

-- ---------------------------------------------------------------------------------------------------------------
-- 10. The "couldn't email" list never shows an under-18's own number (E14, built check B1)
-- ---------------------------------------------------------------------------------------------------------------
-- Latest version: 20270223000000_volunteer_needs_recheck_fixes.sql. One change: `phone` is null for an under-18.
create or replace function public.volunteer_part_signups(p_event uuid, p_part text)
returns table (signup_id uuid, volunteer_id uuid, to_email text, greet text, for_name text, stays boolean,
               full_name text, phone text, shift_id uuid)
language plpgsql stable security definer set search_path = public
as $$
begin
  if p_event is null or not public.is_event_admin(p_event) then
    raise exception 'Only the event''s hosts can change what you need help with.' using errcode = '42501';
  end if;
  return query
  with s as (
    select si.id, si.volunteer_id, false as stays, null::uuid as shift_id
      from item_signups si
      join station_items i on i.id = si.item_id
      join stations st on st.id = i.station_id
     where p_part = 'items' and st.event_id = p_event and st.signup_kind = 'items'
    union all
    select va.id, va.volunteer_id, (sh.starts_at <= now() or va.checked_in_at is not null), sh.id
      from volunteer_assignments va
      join shifts sh on sh.id = va.shift_id
      join stations st on st.id = sh.station_id
     where p_part = 'shifts' and st.event_id = p_event and st.signup_kind = 'shifts'
  )
  select s.id, s.volunteer_id,
         nullif(btrim(coalesce(v.email, v.contact_email, b.email, b.contact_email)::text), ''),
         split_part(btrim(case when v.email is null and v.contact_email is null and b.id is not null then b.full_name else v.full_name end), ' ', 1),
         case when v.email is null and v.contact_email is null and b.id is not null then v.full_name end,
         s.stays,
         v.full_name,
         -- Never an under-18's own number (E14): only someone with no address at all is listed with a phone, and an
         -- under-18 with no address has no adult on file, so none is shown.
         case when v.minor then null else coalesce(nullif(btrim(v.phone), ''), nullif(btrim(b.phone), '')) end,
         s.shift_id
    from s
    join volunteers v on v.id = s.volunteer_id
    left join volunteers b on b.id = v.contact_id;
end;
$$;
revoke execute on function public.volunteer_part_signups(uuid, text) from public, anon;
grant execute on function public.volunteer_part_signups(uuid, text) to authenticated, service_role;

-- 11. "Coordinator:" on volunteer events only, "Lead:" on every other kind (owner BC3, E4): a volunteer's shift emails
-- and invites read the event's kind from calendar_entries. Redefined from 20270212000000 (with section 2's shown_location) and one more column; the
-- return type changes, so it's dropped first (nothing else depends on it). Service role only, as before.
drop function if exists public.calendar_entries(uuid[], boolean);
create function public.calendar_entries(p_assignment_ids uuid[], p_bump boolean default false)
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
  event_id          uuid,
  event_type        text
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
           e.name, e.timezone, e.venue_name, e.venue_address, st.name, public.shown_location(st.id), st.instructions,
           s.title, s.description, s.starts_at, s.ends_at, p.full_name, p.phone, e.id, e.event_type::text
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

