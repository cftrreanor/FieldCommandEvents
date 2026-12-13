-- Volunteer needs: fixes from the built-page check (docs/design-reviews/2026-12-07-volunteer-needs-built.md, owner rows
-- 44 and 45 in docs/design-decisions/2026-12-06-volunteer-event.md). Safe to run twice. Run after 20270220000000.
--
--   1. volunteer_part_signups(): one rule, used by the confirm and by set_volunteer_needs, for which sign-ups a change
--      cancels (row 44: not a shift that has started, and not anyone checked in) and where each one's email goes
--      (row 45: the confirm names anyone with no email, so the organizer tells them).
--   2. set_volunteer_needs: cancels and emails only those sign-ups; past shifts and check-ins stay on the record. A
--      changed list says "The sign-up list changed. Check it before you continue".
--   3. claim_signup_change_emails: a switch's batch is claimed in pages until none are left (the sender loops).
--   4. Lock order: sign_up_group always locks the event first, as sign_up_volunteer and set_volunteer_needs do.
--   5. The old register_volunteer (no longer called by the site) refuses a hidden or closed shift part too.
--   6. The organization page says "sign-up closed", not "full", when every part in use is closed on its own.

-- ---------------------------------------------------------------------------------------------------------------
-- 1. Which sign-ups a change cancels, and where each email goes
-- ---------------------------------------------------------------------------------------------------------------
-- One row per sign-up of the part (items: item_signups; shifts: volunteer_assignments). `stays` is true for a shift
-- that has started or a person checked in: those aren't canceled. `to_email` is the person's own address, or for
-- someone added on another's form with none, the address of whoever signed them up; null means nobody can be emailed.
-- Hosts and co-hosts only.
create or replace function public.volunteer_part_signups(p_event uuid, p_part text)
returns table (signup_id uuid, volunteer_id uuid, to_email text, greet text, for_name text, stays boolean)
language plpgsql stable security definer set search_path = public
as $$
begin
  if p_event is null or not public.is_event_admin(p_event) then
    raise exception 'Only the event''s hosts can change what you need help with.' using errcode = '42501';
  end if;
  return query
  with s as (
    select si.id, si.volunteer_id, false as stays
      from item_signups si
      join station_items i on i.id = si.item_id
      join stations st on st.id = i.station_id
     where p_part = 'items' and st.event_id = p_event and st.signup_kind = 'items'
    union all
    select va.id, va.volunteer_id, (sh.starts_at <= now() or va.checked_in_at is not null)
      from volunteer_assignments va
      join shifts sh on sh.id = va.shift_id
      join stations st on st.id = sh.station_id
     where p_part = 'shifts' and st.event_id = p_event and st.signup_kind = 'shifts'
  )
  select s.id, s.volunteer_id,
         nullif(btrim(coalesce(v.email, v.contact_email, b.email, b.contact_email)::text), ''),
         split_part(btrim(case when v.email is null and v.contact_email is null and b.id is not null then b.full_name else v.full_name end), ' ', 1),
         case when v.email is null and v.contact_email is null and b.id is not null then v.full_name end,
         s.stays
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
-- Latest version: 20270220000000_volunteer_needs.sql. Cancels only the sign-ups volunteer_part_signups says go;
-- returns how many stay (`kept`, sign-ups; `kept_shifts`, shifts) and how many couldn't be emailed (`no_email`).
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
  drop_all jsonb := '[]';
begin
  if p_event is null or not public.is_event_admin(p_event) then
    raise exception 'Only the event''s hosts can change what you need help with.' using errcode = '42501';
  end if;
  select * into ev from events where id = p_event for update;
  if ev.id is null or ev.event_type::text <> 'volunteer' then
    raise exception 'This is only for volunteer events.' using errcode = 'P0001';
  end if;
  if ev.uses_shifts = want_s and ev.uses_items = want_i then
    return jsonb_build_object('changed', false, 'batch', null, 'people', 0, 'signups', 0, 'kept', 0, 'kept_shifts', 0, 'no_email', 0);
  end if;
  if ev.status::text <> 'draft' and not want_s and not want_i then
    raise exception 'Keep at least one checked while the event is published.' using errcode = 'P0001';
  end if;

  -- Who's canceled, and where their email goes, decided once (the confirm read the same rule).
  select coalesce(jsonb_agg(to_jsonb(x)), '[]') into drop_all
    from (select y.*, 'items' as part from public.volunteer_part_signups(p_event, 'items') y where ev.uses_items and not want_i
          union all
          select y.*, 'shifts' from public.volunteer_part_signups(p_event, 'shifts') y where ev.uses_shifts and not want_s) x;
  select count(*)::int into n_kept from jsonb_to_recordset(drop_all) as d(signup_id uuid, part text, volunteer_id uuid, to_email text, greet text, for_name text, stays boolean) where d.stays;
  select count(distinct va.shift_id)::int into n_kshift from jsonb_to_recordset(drop_all) as d(signup_id uuid, part text, volunteer_id uuid, to_email text, greet text, for_name text, stays boolean) join volunteer_assignments va on va.id = d.signup_id where d.stays;

  perform set_config('app.part_hidden', 'part_hidden', true);
  if ev.uses_items and not want_i then
    with gone as (
      delete from item_signups s
       using station_items i, jsonb_to_recordset(drop_all) as d(signup_id uuid, part text, volunteer_id uuid, to_email text, greet text, for_name text, stays boolean)
       where s.item_id = i.id and d.signup_id = s.id and d.part = 'items' and not d.stays
      returning s.id, s.volunteer_id, i.name as line
    )
    select coalesce(jsonb_agg(jsonb_build_object('id', id, 'v', volunteer_id, 'line', line)), '[]') into gone_i from gone;
  end if;
  if ev.uses_shifts and not want_s then
    with gone as (
      delete from volunteer_assignments va
       using shifts sh, stations st, jsonb_to_recordset(drop_all) as d(signup_id uuid, part text, volunteer_id uuid, to_email text, greet text, for_name text, stays boolean)
       where va.shift_id = sh.id and sh.station_id = st.id and d.signup_id = va.id and d.part = 'shifts' and not d.stays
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
    raise exception 'The sign-up list changed. Check it before you continue' using errcode = 'FC409';
  end if;

  if jsonb_array_length(gone_i || gone_s) > 0 then
    select count(distinct g.v)::int into n_none
      from (select (x ->> 'id')::uuid as id, (x ->> 'v')::uuid as v from jsonb_array_elements(gone_i || gone_s) x) g
      join jsonb_to_recordset(drop_all) as d(signup_id uuid, part text, volunteer_id uuid, to_email text, greet text, for_name text, stays boolean) on d.signup_id = g.id
     where d.to_email is null;
    -- One email per address and part. Their picks are copied now, so the email says exactly what was canceled.
    insert into signup_change_emails (event_id, batch, kind, to_email, greet_name, what_changed, created_by)
    select p_event, bid, k.kind, k.to_email, min(k.greet), left(string_agg(distinct k.line, '; '), 2000), auth.uid()
      from (
        select g.kind, d.to_email, d.greet,
               case when d.for_name is not null then d.for_name || ': ' else '' end || g.line as line
          from (select 'items_hidden' as kind, (x ->> 'id')::uuid as id, x ->> 'line' as line from jsonb_array_elements(gone_i) x
                union all
                select 'shifts_hidden', (x ->> 'id')::uuid, x ->> 'line' from jsonb_array_elements(gone_s) x) g
          join jsonb_to_recordset(drop_all) as d(signup_id uuid, part text, volunteer_id uuid, to_email text, greet text, for_name text, stays boolean) on d.signup_id = g.id
         where d.to_email is not null
      ) k
     group by k.kind, k.to_email
    on conflict (batch, to_email, kind) do nothing;
    get diagnostics n_people = row_count;
  end if;

  -- Each Coordinator of a hidden job (R3-B11): one email, read-only from now on. Sent whenever the event had shift
  -- sign-ups to cancel.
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
                            'signups', jsonb_array_length(gone_i || gone_s),
                            'kept', n_kept,
                            'kept_shifts', n_kshift,
                            'no_email', n_none);
end;
$$;
revoke execute on function public.set_volunteer_needs(uuid, boolean, boolean, uuid[]) from public, anon;
grant execute on function public.set_volunteer_needs(uuid, boolean, boolean, uuid[]) to authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- 3. The sender's claim
-- ---------------------------------------------------------------------------------------------------------------
-- Latest version: 20270220000000_volunteer_needs.sql. Unchanged rule; a smaller default page, since the sender now
-- claims page after page until a batch is done.
create or replace function public.claim_signup_change_emails(p_batch uuid default null, p_limit integer default 50)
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
      limit greatest(1, least(coalesce(p_limit, 50), 500))
      for update skip locked)
  returning e.*;
$$;
revoke execute on function public.claim_signup_change_emails(uuid, integer) from public, anon, authenticated;
grant execute on function public.claim_signup_change_emails(uuid, integer) to service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- 4. Lock order: the event first
-- ---------------------------------------------------------------------------------------------------------------
-- Latest version: 20270220000000_volunteer_needs.sql (which locked the event only when people were added, after the
-- email lock in the other case). Now the event is always locked for share first, so a sign-up and a switch of the
-- checks always take their locks in the same order.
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
  if position('-- The event is locked first' in def) = 0 then
    was := def;
    def := replace(def,
      E'  if jsonb_array_length(coalesce(p_people, ''[]'')) > 0 then\n    select * into ev from events where id = p_event_id for share;\n    if ev.id is not null then\n      perform public.volunteer_part_open(ev, ''shifts'');\n    end if;\n  end if;\n',
      E'  -- The event is locked first (as in sign_up_volunteer and set_volunteer_needs). Anyone added takes shifts.\n'
      || E'  select * into ev from events where id = p_event_id for share;\n'
      || E'  if ev.id is not null and jsonb_array_length(coalesce(p_people, ''[]'')) > 0 then\n'
      || E'    perform public.volunteer_part_open(ev, ''shifts'');\n'
      || E'  end if;\n');
    if def = was then
      raise exception 'sign_up_group: the place for the lock was not found';
    end if;
    execute def;
  end if;
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 5. register_volunteer refuses a hidden or closed shift part
-- ---------------------------------------------------------------------------------------------------------------
-- Latest version: 20270209000000_volunteer_signup_opens_on.sql. Kept for old links' sake (service role only).
do $$
declare
  def text;
  was text;
begin
  def := pg_get_functiondef('public.register_volunteer(uuid, text, text, text, uuid[], boolean, jsonb)'::regprocedure);
  if position('volunteer_part_open' in def) = 0 then
    was := def;
    def := replace(def, E'  select * into ev from events where id = p_event_id;\n',
      E'  select * into ev from events where id = p_event_id for share;\n'
      || E'  if ev.id is not null then\n    perform public.volunteer_part_open(ev, ''shifts'');\n  end if;\n');
    if def = was then
      raise exception 'register_volunteer: the place for the shift check was not found';
    end if;
    execute def;
  end if;
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 6. The organization page says "sign-up closed", not "full", when every part in use is closed on its own
-- ---------------------------------------------------------------------------------------------------------------
-- Latest version: 20270220000000_volunteer_needs.sql. One new line before 'full'.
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
           when (ev.e).event_type::text = 'volunteer'
                and (not (ev.e).uses_shifts or (ev.e).shifts_signup_closed)
                and (not (ev.e).uses_items or (ev.e).items_signup_closed) then 'signup_closed'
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
