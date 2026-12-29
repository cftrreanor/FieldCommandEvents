-- =============================================================================
-- Other groups' pilot date moves to February 1, 2027 (owner, 2026-12-29).
--
-- Schedule Command on its own, and groups that aren't schools, PTOs, or booster
-- clubs, were free through January 1, 2027. Now it's February 1, 2027.
--
-- Only a new account's fallback changes: an invitation to Schedule Command with
-- no plan chosen is free through February 1, 2027. Accounts you already have
-- don't change: set their new date in Admin, on each account's page.
--
-- Safe to run twice: create_organization is redefined from its latest version
-- (20270213000000_pilot_dates.sql), with its grants kept.
-- =============================================================================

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
          case pkg when 'free_teacher' then null when 'schedule' then date '2027-02-01' else date '2027-06-30' end)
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
