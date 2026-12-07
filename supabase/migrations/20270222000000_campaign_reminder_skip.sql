-- =============================================================================
-- The two-week free period reminder skips accounts from a sign-up offer (TMEA 2027).
--
-- free_period_reminders_due() (20270213000000_pilot_dates.sql) lists accounts whose free pilot or trial ends within
-- 14 days, for the daily job's "Free period ends in two weeks" email. An account from a sign-up offer
-- (organizations.campaign, 20270214000000_tmea_campaign.sql) gets the offer's own reminder instead
-- (campaign_reminders_due, a month before), so it is left out here and nobody gets two.
--
-- Needs both of those updates first. Safe to run twice: the function is redefined from its latest version
-- (20270213000000_pilot_dates.sql) with one more condition, and its grants are kept (the server key only).
-- =============================================================================

-- Accounts whose free pilot or trial ends within 14 days (their own time zone), today included, not yet reminded
-- for that date: one row per Account Host. Not Free Teacher, sign-up offer, closed, or suspended accounts.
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
     -- A sign-up offer's account gets the offer's reminder (campaign_reminders_due) instead.
     and o.campaign is null
     and o.closed_at is null
     and o.suspended_at is null
     and (now() at time zone o.default_timezone)::date between o.free_until - 14 and o.free_until
     and not exists (select 1 from free_period_reminders r where r.organization_id = o.id and r.free_until = o.free_until);
$$;
revoke execute on function public.free_period_reminders_due() from public, anon, authenticated;
grant execute on function public.free_period_reminders_due() to service_role;
