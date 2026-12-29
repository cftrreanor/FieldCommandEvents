-- Stripe payments: a monthly payment that ended here stays on a list until Stripe confirms it's canceled there too
-- (docs/design-decisions/2026-12-04-stripe-payments.md #19). Before this, the site asked Stripe once; if that failed,
-- Stripe could go on charging an account already moved to Free. Safe to run twice.

-- When Stripe confirmed the subscription is over. No grant to authenticated: nothing on a page reads it.
alter table public.billing_subscriptions add column if not exists stripe_stopped_at timestamptz;

create index if not exists billing_subscriptions_to_stop on public.billing_subscriptions (organization_id)
  where status = 'ended' and stripe_subscription_id is not null and stripe_stopped_at is null;

-- Subscriptions still to cancel in Stripe: ended here for any reason (a failed card, replaced by a year), and not
-- confirmed there. One account's, or everyone's with null (for the daily job, build plan part 3).
create or replace function public.billing_stops_due(p_org uuid default null)
returns setof text
language sql stable security definer set search_path = public
as $$
  select stripe_subscription_id from billing_subscriptions
   where status = 'ended' and stripe_subscription_id is not null and stripe_stopped_at is null
     and (p_org is null or organization_id = p_org)
   order by ended_at, id;
$$;
revoke execute on function public.billing_stops_due(uuid) from public, anon, authenticated;
grant execute on function public.billing_stops_due(uuid) to service_role;

-- Stripe confirmed it's over. Only for one that ended here; a second call changes nothing.
create or replace function public.billing_stop_confirmed(p_stripe_subscription text)
returns void
language sql security definer set search_path = public
as $$
  update billing_subscriptions set stripe_stopped_at = now(), updated_at = now()
   where stripe_subscription_id = p_stripe_subscription and status = 'ended' and stripe_stopped_at is null;
$$;
revoke execute on function public.billing_stop_confirmed(text) from public, anon, authenticated;
grant execute on function public.billing_stop_confirmed(text) to service_role;
