-- Volunteer needs: fixes from the re-check (docs/design-reviews/2026-12-07-volunteer-needs-recheck.md, owner row 53 in
-- docs/design-decisions/2026-12-06-volunteer-event.md). Safe to run twice. Run after 20270221000000.
--
--   1. volunteer_part_signups() also returns each person's name, cell phone, and shift (findings 1 and 2): the confirm,
--      the message after it, and the "stay on the record" count all read the cancel's own rule.
--   2. set_volunteer_needs:
--      - the delete's own `where` re-checks "not checked in, and the shift hasn't started" (finding 6), so a check-in
--        landing between the read and the delete is never canceled (the list then differs, and the organizer sees it);
--      - returns the people who couldn't be emailed, by name and phone (finding 1), and how many people and shifts
--        stay (finding 2);
--      - marks a shifts email `some_kept` when some of that person's shifts stay (finding 9);
--      - a Coordinator's email names only jobs that were showing (finding 8), one per line (finding 7);
--      - each canceled shift is said with its start and end and the zone's abbreviation, in the event's time zone
--        (finding 14: the time was already in the event's zone, but nothing said which).
--   3. claim_signup_change_emails takes `p_before`: the daily sweep claims page after page, never an email it already
--      tried in the same run (finding 4).
--   4. give_up_signup_change_emails(): an email that has had its 3 tries is marked 'gave_up' and logged in the admin
--      activity log (per event, with a count; no addresses), so it's never dropped silently (finding 4).

-- ---------------------------------------------------------------------------------------------------------------
-- 0. signup_change_emails: "some of your shifts" and "gave up"
-- ---------------------------------------------------------------------------------------------------------------
alter table public.signup_change_emails add column if not exists some_kept boolean not null default false;
alter table public.signup_change_emails drop constraint if exists signup_change_emails_status_check;
alter table public.signup_change_emails add constraint signup_change_emails_status_check
  check (status in ('waiting', 'sending', 'sent', 'failed', 'gave_up'));
-- Still the sender's table only (20270220000000): nobody signed in reads or writes it.
revoke all on public.signup_change_emails from anon, authenticated;
grant all on public.signup_change_emails to service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 1. Which sign-ups a change cancels, where each email goes, and who to call
-- ---------------------------------------------------------------------------------------------------------------
-- Latest version: 20270221000000_volunteer_needs_fixes.sql. New columns: full_name, phone (the person's own cell, or
-- for someone added on another's form, the cell of whoever signed them up), and shift_id (null for items). The
-- returned columns change, so it's dropped and made again.
drop function if exists public.volunteer_part_signups(uuid, text);
create function public.volunteer_part_signups(p_event uuid, p_part text)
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
         coalesce(nullif(btrim(v.phone), ''), nullif(btrim(b.phone), '')),
         s.shift_id
    from s
    join volunteers v on v.id = s.volunteer_id
    left join volunteers b on b.id = v.contact_id;
end;
$$;
revoke execute on function public.volunteer_part_signups(uuid, text) from public, anon;
grant execute on function public.volunteer_part_signups(uuid, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 2. set_volunteer_needs
-- ---------------------------------------------------------------------------------------------------------------
-- Latest version: 20270221000000_volunteer_needs_fixes.sql. Returns `kept` (people whose sign-ups stay), `kept_shifts`,
-- `no_email` (a count) and `no_email_people` ([{name, phone}]), all from volunteer_part_signups.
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
  n_kept   integer := 0;
  n_kshift integer := 0;
  n_none   integer := 0;
  none_ppl jsonb := '[]';
  drop_all jsonb := '[]';
  was_tz   text := current_setting('timezone');
begin
  if p_event is null or not public.is_event_admin(p_event) then
    raise exception 'Only the event''s hosts can change what you need help with.' using errcode = '42501';
  end if;
  select * into ev from events where id = p_event for update;
  if ev.id is null or ev.event_type::text <> 'volunteer' then
    raise exception 'This is only for volunteer events.' using errcode = 'P0001';
  end if;
  if ev.uses_shifts = want_s and ev.uses_items = want_i then
    return jsonb_build_object('changed', false, 'batch', null, 'people', 0, 'signups', 0, 'kept', 0, 'kept_shifts', 0,
                              'no_email', 0, 'no_email_people', '[]'::jsonb);
  end if;
  if ev.status::text <> 'draft' and not want_s and not want_i then
    raise exception 'Keep at least one checked while the event is published.' using errcode = 'P0001';
  end if;

  -- Who's canceled, and where their email goes, decided once (the confirm read the same rule).
  select coalesce(jsonb_agg(to_jsonb(x)), '[]') into drop_all
    from (select y.*, 'items' as part from public.volunteer_part_signups(p_event, 'items') y where ev.uses_items and not want_i
          union all
          select y.*, 'shifts' from public.volunteer_part_signups(p_event, 'shifts') y where ev.uses_shifts and not want_s) x;
  select count(distinct d.volunteer_id)::int, count(distinct d.shift_id)::int into n_kept, n_kshift
    from jsonb_to_recordset(drop_all) as d(volunteer_id uuid, shift_id uuid, stays boolean)
   where d.stays;

  perform set_config('app.part_hidden', 'part_hidden', true);
  if ev.uses_items and not want_i then
    with gone as (
      delete from item_signups s
       using station_items i, jsonb_to_recordset(drop_all) as d(signup_id uuid, part text, stays boolean)
       where s.item_id = i.id and d.signup_id = s.id and d.part = 'items' and not d.stays
      returning s.id, s.volunteer_id, i.name as line
    )
    select coalesce(jsonb_agg(jsonb_build_object('id', id, 'v', volunteer_id, 'line', line)), '[]') into gone_i from gone;
  end if;
  if ev.uses_shifts and not want_s then
    -- The delete checks again for itself (finding 6): a check-in or a start since the read above is never canceled.
    -- Each line says the shift's times in the event's own time zone, with its abbreviation, as the other volunteer
    -- emails do ("Ticket booth, Fri, May 14, 8:00 AM – 10:00 AM CDT"; finding 14): the zone is set for these lines only.
    perform set_config('timezone', ev.timezone, true);
    with gone as (
      delete from volunteer_assignments va
       using shifts sh, stations st, jsonb_to_recordset(drop_all) as d(signup_id uuid, part text, stays boolean)
       where va.shift_id = sh.id and sh.station_id = st.id and d.signup_id = va.id and d.part = 'shifts' and not d.stays
         and va.checked_in_at is null and sh.starts_at > now()
      returning va.id, va.volunteer_id, va.shift_id,
                st.name || ', ' || to_char(sh.starts_at, 'Dy, Mon FMDD, FMHH12:MI AM') || ' – ' || to_char(sh.ends_at, 'FMHH12:MI AM TZ') as line
    )
    select coalesce(jsonb_agg(jsonb_build_object('id', id, 'v', volunteer_id, 'shift', shift_id, 'line', line)), '[]') into gone_s from gone;
    perform set_config('timezone', was_tz, true);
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
    raise exception 'The sign-up list changed. Check it before you continue' using errcode = 'FC409';
  end if;

  if jsonb_array_length(gone_i || gone_s) > 0 then
    -- Everyone canceled who can't be emailed, by name and cell phone, so the organizer can tell them (finding 1).
    select count(*)::int, coalesce(jsonb_agg(jsonb_build_object('name', p.name, 'phone', p.phone) order by p.name), '[]')
      into n_none, none_ppl
      from (select d.volunteer_id, min(coalesce(nullif(btrim(d.full_name), ''), 'A volunteer')) as name, min(d.phone) as phone
              from (select (x ->> 'id')::uuid as id from jsonb_array_elements(gone_i || gone_s) x) g
              join jsonb_to_recordset(drop_all) as d(signup_id uuid, volunteer_id uuid, to_email text, full_name text, phone text)
                on d.signup_id = g.id
             where d.to_email is null
             group by d.volunteer_id) p;
    -- One email per address and part. Their picks are copied now, so the email says exactly what was canceled; a
    -- shifts email whose address still has a shift on the record says "Some of your shifts" (finding 9).
    insert into signup_change_emails (event_id, batch, kind, to_email, greet_name, what_changed, created_by, some_kept)
    select p_event, bid, k.kind, k.to_email, min(k.greet), left(string_agg(distinct k.line, '; '), 2000), auth.uid(),
           k.kind = 'shifts_hidden' and exists (
             select 1 from jsonb_to_recordset(drop_all) as s(part text, to_email text, stays boolean)
              where s.part = 'shifts' and s.stays and lower(s.to_email) = lower(k.to_email::text))
      from (
        select g.kind, d.to_email::citext as to_email, d.greet,
               case when d.for_name is not null then d.for_name || ': ' else '' end || g.line as line
          from (select 'items_hidden' as kind, (x ->> 'id')::uuid as id, x ->> 'line' as line from jsonb_array_elements(gone_i) x
                union all
                select 'shifts_hidden', (x ->> 'id')::uuid, x ->> 'line' from jsonb_array_elements(gone_s) x) g
          join jsonb_to_recordset(drop_all) as d(signup_id uuid, to_email text, greet text, for_name text) on d.signup_id = g.id
         where d.to_email is not null
      ) k
     group by k.kind, k.to_email
    on conflict (batch, to_email, kind) do nothing;
    get diagnostics n_people = row_count;
  end if;

  -- Each Coordinator of a job that was showing (R3-B11, finding 8): one email naming those jobs, one per line (finding
  -- 7: a job's own name can hold a comma). Sent whenever the event had shift sign-ups to cancel.
  if jsonb_array_length(gone_s) > 0 then
    insert into signup_change_emails (event_id, batch, kind, to_email, greet_name, what_changed, created_by)
    select p_event, bid, 'job_hidden', p.email, min(split_part(btrim(coalesce(p.full_name, '')), ' ', 1)),
           left(string_agg(distinct st.name, E'\n'), 2000), auth.uid()
      from station_leads l
      join stations st on st.id = l.station_id
      join profiles p on p.id = l.user_id
     where st.event_id = p_event and st.signup_kind = 'shifts' and st.showing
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
                            'signups', jsonb_array_length(gone_i || gone_s),
                            'kept', n_kept,
                            'kept_shifts', n_kshift,
                            'no_email', n_none,
                            'no_email_people', none_ppl);
end;
$$;
revoke execute on function public.set_volunteer_needs(uuid, boolean, boolean, uuid[]) from public, anon;
grant execute on function public.set_volunteer_needs(uuid, boolean, boolean, uuid[]) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 3. The sender's claim
-- ---------------------------------------------------------------------------------------------------------------
-- Latest version: 20270221000000_volunteer_needs_fixes.sql. New `p_before`: the sweep passes its own start time and
-- loops, so an email it tried (and that failed) in this run isn't claimed again until the next day. The arguments
-- change, so the old one is dropped.
drop function if exists public.claim_signup_change_emails(uuid, integer);
create or replace function public.claim_signup_change_emails(p_batch uuid default null, p_limit integer default 50, p_before timestamptz default null)
returns setof public.signup_change_emails
language sql security definer set search_path = public
as $$
  update signup_change_emails e
     set status = 'sending', claimed_at = now(), tries = e.tries + 1, error = null
   where e.id in (
     select x.id from signup_change_emails x
      where case when p_batch is not null then x.batch = p_batch and x.status = 'waiting'
                 else x.tries < 3
                      and (p_before is null or x.claimed_at is null or x.claimed_at < p_before)
                      and (x.status = 'failed'
                           or (x.status = 'sending' and x.claimed_at < now() - interval '10 minutes')
                           or (x.status = 'waiting' and x.created_at < now() - interval '2 minutes')) end
      order by x.created_at
      limit greatest(1, least(coalesce(p_limit, 50), 500))
      for update skip locked)
  returning e.*;
$$;
revoke execute on function public.claim_signup_change_emails(uuid, integer, timestamptz) from public, anon, authenticated;
grant execute on function public.claim_signup_change_emails(uuid, integer, timestamptz) to service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 4. Emails that ran out of tries
-- ---------------------------------------------------------------------------------------------------------------
-- Run by the daily sweep after it sends. Each email tried 3 times that still failed (or stopped partway) is marked
-- 'gave_up', and each event's count goes into the admin activity log ("Couldn't email 2 people about canceled
-- sign-ups for Field Day 2027"). No addresses in the log: the volunteer's details are deleted on their own schedule.
create or replace function public.give_up_signup_change_emails()
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  n integer := 0;
begin
  with g as (
    update signup_change_emails e set status = 'gave_up'
     where e.tries >= 3
       and (e.status = 'failed' or (e.status = 'sending' and e.claimed_at < now() - interval '10 minutes'))
    returning e.event_id
  ), per as (
    select g.event_id, count(*)::int as n from g group by g.event_id
  ), logged as (
    insert into admin_log (admin_id, action, organization_id, details)
    select null, 'signup_change_emails_gave_up', ev.organization_id,
           jsonb_build_object('event_id', ev.id, 'name', ev.name, 'count', per.n)
      from per join events ev on ev.id = per.event_id
    returning 1
  )
  select coalesce(sum(per.n), 0)::int into n from per;
  return n;
end;
$$;
revoke execute on function public.give_up_signup_change_emails() from public, anon, authenticated;
grant execute on function public.give_up_signup_change_emails() to service_role;
