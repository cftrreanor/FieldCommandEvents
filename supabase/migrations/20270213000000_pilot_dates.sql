-- =============================================================================
-- Two pilot end dates (owner, docs/design-decisions/2026-12-02-pilot-dates.md).
--
-- Schools, PTOs, and booster clubs are free through June 30, 2027, on every
-- package except Schedule Command. Schedule Command on its own, and other groups
-- (congregations, clubs, and the like), end January 1, 2027, as before. Free
-- Teacher is always free. There's no organization-type field: the admin decides
-- per account, and the invitation's free-until date says it.
--
-- 1. A new account's fallback plan (an invitation with no plan chosen, or an
--    admin setting one up) follows its package, as the admin's forms suggest
--    (src/lib/pilot.ts suggestedFreeUntil): Schedule Command through January 1,
--    2027; Free Teacher with no plan (it's free on its own, with no end date);
--    every other package, Event Command included when none was chosen, through
--    June 30, 2027. Before, every new account got January 1, 2027.
-- 2. Inviting someone on Free Teacher can leave the free period out: the
--    invitation then carries no plan, and an earlier plan on it is cleared.
-- 3. A reminder email to each account's Account Host two weeks before its
--    free period ends (owner decision 6, wording check 2026-12-04: the website
--    says "we'll email you before your free period ends"). The daily job asks
--    free_period_reminders_due() and records each one in
--    free_period_reminders, once per account per last free day (a new date set
--    in Admin gets its own reminder). Not for Free Teacher (no end date), nor
--    closed or suspended accounts. Only the server key reads or writes them.
--
-- Existing accounts and invitations are not changed: the owner updates them in
-- Admin. Safe to run twice: each function is redefined from its latest version
-- (create_organization from 20261224000000_invitation_plan.sql,
-- admin_send_host_invitation from 20261225000000_invite_host_panel.sql), with
-- its grants kept, and the reminder table is created only if it's missing.
-- =============================================================================

-- 1. New accounts: the fallback plan follows the package ---------------------------
create or replace function public.create_organization(org_name text, org_slug text, tz text default 'America/Chicago')
returns public.organizations
language plpgsql security definer set search_path = public
as $$
declare
  org public.organizations;
  inv host_invitations;
  pkg text;
begin
  if auth.uid() is null then
    raise exception 'Sign in required' using errcode = '42501';
  end if;
  select * into inv from host_invitations
   where email = public.current_email() and used_at is null and expires_at > now()
   for update;
  if inv.id is null and not public.is_platform_admin() then
    raise exception 'Hosting on Field Command Events is by invitation. Request a pilot spot and we''ll set you up.' using errcode = '42501';
  end if;
  -- The package it will be on (organizations.package defaults to Event Command).
  pkg := coalesce(inv.package, 'event');
  insert into organizations (name, slug, default_timezone, subscription_status, free_until)
  values (org_name, org_slug, tz,
          case when pkg = 'free_teacher' then 'none' else 'comped' end::public.subscription_status,
          case pkg when 'free_teacher' then null when 'schedule' then date '2027-01-01' else date '2027-06-30' end)
  returning * into org;
  insert into organization_members (organization_id, user_id, role)
  values (org.id, auth.uid(), 'owner');
  if inv.id is not null then
    update host_invitations set used_at = now(), organization_id = org.id where id = inv.id;
    update pilot_requests set status = 'set_up', organization_id = org.id
     where id = inv.pilot_request_id and status in ('new', 'contacted', 'invited', 'declined');
    -- The invitation's own plan, when one was chosen, replaces the fallback.
    perform public.apply_invitation_plan(org.id, inv);
    select * into org from organizations where id = org.id;
  end if;
  return org;
end;
$$;
revoke execute on function public.create_organization(text, text, text) from public, anon;
grant execute on function public.create_organization(text, text, text) to authenticated, service_role;

-- 2. Free Teacher invitations can have no end date -----------------------------------
create or replace function public.admin_send_host_invitation(
  p_email text,
  p_name text,
  p_organization text,
  p_phone text,
  p_package text,
  p_plan_status public.subscription_status,
  p_free_until date,
  p_request uuid default null)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  addr citext := lower(trim(coalesce(p_email, '')));
  v_name text := trim(coalesce(p_name, ''));
  v_org text := nullif(trim(coalesce(p_organization, '')), '');
  v_phone text := nullif(trim(coalesce(p_phone, '')), '');
  req uuid := p_request;
  no_plan boolean := p_package = 'free_teacher' and p_plan_status is null and p_free_until is null;
begin
  if not public.is_platform_admin() then
    raise exception 'Only FieldCommand admins can invite hosts.' using errcode = '42501';
  end if;
  if addr !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Please enter a valid email address.' using errcode = 'P0001';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 200 then
    raise exception 'Please enter the host''s name.' using errcode = 'P0001';
  end if;
  if v_org is not null and char_length(v_org) > 200 then
    raise exception 'That organization name is too long.' using errcode = 'P0001';
  end if;
  if v_phone is not null and char_length(v_phone) > 30 then
    raise exception 'That phone number is too long.' using errcode = 'P0001';
  end if;
  -- Free Teacher alone may leave the free period out (it's free with no end date).
  if p_package is null or (not no_plan and (p_plan_status is null or p_free_until is null)) then
    raise exception 'Pick a package, a free pilot or trial, and its last free day.' using errcode = 'P0001';
  end if;

  if req is not null then
    if not exists (select 1 from pilot_requests where id = req) then
      raise exception 'That pilot request wasn''t found.' using errcode = 'P0001';
    end if;
  else
    -- Their open card, if they already asked to join.
    select id into req from pilot_requests
     where lower(email) = addr::text and status in ('new', 'contacted', 'invited', 'declined')
     order by created_at desc limit 1;
  end if;

  if req is null then
    insert into pilot_requests (name, email, organization, phone, notes)
    values (v_name, addr::text, coalesce(v_org, v_name), v_phone, 'Invited by an admin.')
    returning id into req;
  else
    update pilot_requests
       set name = v_name,
           organization = coalesce(v_org, organization),
           phone = coalesce(v_phone, phone)
     where id = req;
  end if;

  perform public.admin_invite_host(addr::text, req, p_package, p_plan_status, p_free_until);
  if no_plan then
    -- Inviting again keeps earlier choices (admin_invite_host); "no end date" is a choice, so clear the old plan.
    update host_invitations set plan_status = null, free_until = null where email = addr and used_at is null;
  end if;
  return req;
end;
$$;
revoke execute on function public.admin_send_host_invitation(text, text, text, text, text, public.subscription_status, date, uuid) from public, anon;
grant execute on function public.admin_send_host_invitation(text, text, text, text, text, public.subscription_status, date, uuid) to authenticated;

-- 3. A reminder two weeks before an account's free period ends ----------------------
create table if not exists public.free_period_reminders (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  free_until      date not null,
  sent_at         timestamptz not null default now(),
  primary key (organization_id, free_until)
);
alter table public.free_period_reminders enable row level security;
revoke all on public.free_period_reminders from public, anon, authenticated;
grant select, insert, update, delete on public.free_period_reminders to service_role;

-- Accounts whose free pilot or trial ends within 14 days (their own time zone), today included, not yet reminded
-- for that date: one row per Account Host. Not Free Teacher, closed, or suspended accounts.
create or replace function public.free_period_reminders_due()
returns table (organization_id uuid, organization text, free_until date, status public.subscription_status, email text, full_name text)
language sql stable security definer set search_path = public
as $$
  select o.id, o.name, o.free_until, o.subscription_status, p.email::text, p.full_name
    from organizations o
    join organization_members m on m.organization_id = o.id and m.role = 'owner'
    join profiles p on p.id = m.user_id
   where o.subscription_status in ('comped', 'trialing')
     and o.free_until is not null
     and coalesce(o.package, '') <> 'free_teacher'
     and o.closed_at is null
     and o.suspended_at is null
     and (now() at time zone o.default_timezone)::date between o.free_until - 14 and o.free_until
     and not exists (select 1 from free_period_reminders r where r.organization_id = o.id and r.free_until = o.free_until);
$$;
revoke execute on function public.free_period_reminders_due() from public, anon, authenticated;
grant execute on function public.free_period_reminders_due() to service_role;
