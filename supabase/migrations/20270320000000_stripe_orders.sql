-- =============================================================================
-- Stripe payments, part 2: ordering and paying (docs/design-specs/2026-12-16-stripe-build-plan.md;
-- decisions docs/design-decisions/2026-12-04-stripe-payments.md).
--
--   * billing_orders: each order we start with Stripe, stored before the call. Its id is the idempotency key, so a
--     retry can't charge twice, and there's one open order at a time for a package, and one per event for a pass (B3).
--   * billing_next: what an account set up to come after the paid time it has now: a year or monthly to charge or
--     already paid, a smaller package at the next charge, after an event, or offered at renewal. One per account.
--   * billing_profiles: the billing ZIP, and "Remind me later" for payment setup.
--   * Refunds get a status: due (we still have to give it in Stripe) or done.
--   * billing_sync_org turns the package on when its paid time starts, never during a free period before it (B11d).
--   * site_settings.sales_tax_on: Stripe Tax and the tax-exempt box, off until the accountant answers (#11).
--   * campaigns.ask_payment_setup: ask for payment setup at first sign-in (on for TMEA 2027, B11d).
-- Functions changed here are the newest versions from 20270318000000 with these rules added. Only the server
-- (service_role) runs them. Safe to run twice.
-- =============================================================================

alter table public.site_settings add column if not exists sales_tax_on boolean not null default false;

create or replace function public.admin_set_payment_switch(p_switch text, p_on boolean, p_note text default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  s site_settings;
  v_on boolean := coalesce(p_on, false);
begin
  if not public.is_platform_admin() then
    raise exception 'Only Field Command Events admins can change payment settings' using errcode = '42501';
  end if;
  if p_switch not in ('card', 'monthly', 'tax') then
    raise exception 'Pick a payment switch' using errcode = 'P0001';
  end if;
  insert into site_settings (id) values (true) on conflict (id) do nothing;
  select * into s from site_settings where id for update;
  if p_switch = 'tax' then
    if s.sales_tax_on = v_on then
      return;
    end if;
    update site_settings set sales_tax_on = v_on, updated_at = now(), updated_by = auth.uid() where id;
    insert into admin_log (admin_id, action, details)
    values (auth.uid(), 'sales_tax_' || case when v_on then 'on' else 'off' end, jsonb_build_object('note', nullif(btrim(coalesce(p_note, '')), '')));
    return;
  end if;
  if p_switch = 'card' then
    if s.card_payments_on = v_on then
      return;
    end if;
    update site_settings
       set card_payments_on = v_on,
           monthly_payments_on = monthly_payments_on and v_on,
           updated_at = now(), updated_by = auth.uid()
     where id;
  else
    if s.monthly_payments_on = v_on then
      return;
    end if;
    if v_on and not s.card_payments_on then
      raise exception 'Switch card payment on first' using errcode = 'P0001';
    end if;
    update site_settings set monthly_payments_on = v_on, updated_at = now(), updated_by = auth.uid() where id;
  end if;
  insert into admin_log (admin_id, action, details)
  values (auth.uid(), p_switch || '_payments_' || case when v_on then 'on' else 'off' end, jsonb_build_object(
    'note', nullif(btrim(coalesce(p_note, '')), ''),
    'monthly_too', p_switch = 'card' and not v_on and s.monthly_payments_on));
end;
$$;
revoke execute on function public.admin_set_payment_switch(text, boolean, text) from public, anon;
grant execute on function public.admin_set_payment_switch(text, boolean, text) to authenticated;

do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'campaigns' and column_name = 'ask_payment_setup') then
    alter table public.campaigns add column ask_payment_setup boolean not null default false;
    update public.campaigns set ask_payment_setup = true where key = 'tmea-2027';
  end if;
end $$;

create or replace function public.admin_set_campaign_payment_setup(p_key text, p_on boolean)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Only Field Command Events admins can change a sign-up offer' using errcode = '42501';
  end if;
  update campaigns set ask_payment_setup = coalesce(p_on, false), updated_at = now(), updated_by = auth.uid()
   where key = p_key and ask_payment_setup is distinct from coalesce(p_on, false);
  if found then
    insert into admin_log (admin_id, action, details)
    values (auth.uid(), 'campaign_payment_setup', jsonb_build_object('key', p_key, 'name', (select short_name from campaigns where key = p_key), 'on', coalesce(p_on, false)));
  end if;
end;
$$;
revoke execute on function public.admin_set_campaign_payment_setup(text, boolean) from public, anon;
grant execute on function public.admin_set_campaign_payment_setup(text, boolean) to authenticated;

-- An account that pays, or saved a card for later, changes its package on the order page: the pilot's free switch
-- would leave it on a package it isn't paying for.
create or replace function public.package_choice(p_org uuid)
returns text
language sql stable security definer set search_path = public
as $$
  select case
    when o.closed_at is not null or o.suspended_at is not null or o.account_kind = 'teacher' or o.package = 'free_teacher' then null
    when exists (select 1 from billing_subscriptions s where s.organization_id = o.id and s.status <> 'ended') then null
    when o.package = 'free' or not public.org_has_active_plan(o.id) then 'ask'
    when o.subscription_status in ('comped', 'trialing') and o.free_until is not null then 'switch' end
    from organizations o
    join organization_members m on m.organization_id = o.id and m.user_id = auth.uid() and m.role = 'owner'
   where o.id = p_org;
$$;
revoke execute on function public.package_choice(uuid) from public, anon, authenticated;

-- 1. Tables ------------------------------------------------------------------------------------------------------
create table if not exists public.billing_profiles (
  organization_id  uuid primary key references public.organizations (id) on delete cascade,
  billing_zip      text check (billing_zip is null or billing_zip ~ '^[0-9]{5}$'),
  -- "Remind me later" at first sign-in.
  setup_later_at   timestamptz,
  updated_at       timestamptz not null default now()
);

create table if not exists public.billing_orders (
  id                          uuid primary key default gen_random_uuid(),
  organization_id             uuid not null references public.organizations (id) on delete cascade,
  created_by                  uuid references public.profiles (id) on delete set null,
  --   pass, yearly, monthly
  --   upgrade  a bigger yearly package: the difference for the months left (B10a)
  --   switch   monthly to yearly inside the window: the month just charged counts (B11e)
  kind                        text not null check (kind in ('pass', 'yearly', 'monthly', 'upgrade', 'switch')),
  --   checkout    pay on Stripe's page      save_card  save it there, charged on starts_on
  --   saved_card  charge the card we have
  mode                        text not null check (mode in ('checkout', 'save_card', 'saved_card')),
  package_code                text references public.plan_tiers (code) on update cascade,
  rate                        text not null default 'standard' check (rate in ('teacher', 'standard')),
  event_type                  public.event_type,
  event_id                    uuid references public.events (id) on delete set null,
  -- The price of the pass, or of a year or month; and what this order charges, before tax.
  price_cents                 integer not null check (price_cents >= 0),
  due_cents                   integer not null check (due_cents >= 0),
  starts_on                   date,
  paid_through                date,
  -- The card's year being charged, or the month's payment that counts toward a switch.
  subscription_id             uuid references public.billing_subscriptions (id) on delete set null,
  counts_payment_id           uuid references public.billing_payments (id) on delete set null,
  status                      text not null default 'open' check (status in ('open', 'processing', 'done', 'expired', 'failed')),
  stripe_checkout_session_id  text unique,
  checkout_url                text,
  checkout_expires_at         timestamptz,
  stripe_invoice_id           text unique,
  payment_id                  uuid references public.billing_payments (id) on delete set null,
  created_at                  timestamptz not null default now(),
  finished_at                 timestamptz,
  constraint billing_orders_what check ((kind = 'pass') = (event_type is not null) and (kind = 'pass' or package_code is not null))
);
create index if not exists billing_orders_org on public.billing_orders (organization_id, created_at desc);
create unique index if not exists billing_orders_one_open on public.billing_orders
  (organization_id, (case when kind = 'pass' then event_id end)) nulls not distinct where status = 'open';
-- A saved card's year is charged by one order.
create unique index if not exists billing_orders_one_charge on public.billing_orders (subscription_id) where mode = 'saved_card' and kind = 'yearly' and subscription_id is not null;

create table if not exists public.billing_next (
  organization_id           uuid primary key references public.organizations (id) on delete cascade,
  package_code              text not null references public.plan_tiers (code) on update cascade,
  rate                      text not null default 'standard' check (rate in ('teacher', 'standard')),
  billing                   text not null check (billing in ('yearly', 'monthly')),
  price_cents               integer not null check (price_cents >= 0),
  starts_on                 date not null,
  --   saved_card      charged on starts_on       paid         paid already
  --   monthly_change  a smaller package from the next monthly charge (04d)
  --   after_event     a smaller package the day after an event, with a refund (04f)
  --   offer           what the renewal offers; nothing happens on its own (04f)
  how                       text not null check (how in ('saved_card', 'paid', 'monthly_change', 'after_event', 'offer')),
  event_id                  uuid references public.events (id) on delete set null,
  reason                    text check (reason is null or char_length(reason) <= 1000),
  card_brand                text,
  card_last4                text check (card_last4 is null or card_last4 ~ '^[0-9]{4}$'),
  stripe_payment_method_id  text,
  stripe_subscription_id    text unique,
  order_id                  uuid references public.billing_orders (id) on delete set null,
  created_at                timestamptz not null default now()
);

alter table public.billing_subscriptions add column if not exists order_id uuid references public.billing_orders (id) on delete set null;
alter table public.billing_refunds add column if not exists status text not null default 'done';
do $$ begin
  alter table public.billing_refunds add constraint billing_refunds_status_check check (status in ('due', 'done'));
exception when duplicate_object then null;
end $$;
create index if not exists billing_refunds_due on public.billing_refunds (organization_id) where status = 'due';
create index if not exists billing_payments_no_receipt on public.billing_payments (organization_id) where receipt_sent_at is null;
-- Charges from before our receipts existed don't get one now.
update public.billing_payments set receipt_sent_at = charged_at where receipt_sent_at is null and created_at < timestamptz '2026-12-30 00:00+00';

alter table public.billing_profiles enable row level security;
alter table public.billing_orders enable row level security;
alter table public.billing_next enable row level security;
revoke all on public.billing_profiles, public.billing_orders, public.billing_next from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.billing_profiles, public.billing_orders, public.billing_next to service_role;
-- What comes next shows on the Account page, to Co-hosts too; never Stripe's ids. Orders and profiles: the server only.
grant select (organization_id, package_code, rate, billing, price_cents, starts_on, how, event_id, card_brand, card_last4, created_at)
  on public.billing_next to authenticated;
drop policy if exists "billing next: hosts and admins read" on public.billing_next;
create policy "billing next: hosts and admins read" on public.billing_next
  for select to authenticated using (public.is_org_admin(organization_id) or public.is_platform_admin());

-- Tax-exemption certificates: private files, uploaded with a one-time link the server makes.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tax-certificates', 'tax-certificates', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

-- Certificate files nothing points to any more (a closed account's, a replaced one, an upload never finished), once
-- they're a day old: the daily job takes them out of storage (src/lib/retention.ts).
create or replace function public.tax_certificate_orphans(p_limit integer default 1000)
returns setof text
language sql stable security definer set search_path = public
as $$
  select o.name from storage.objects o
   where o.bucket_id = 'tax-certificates' and o.created_at < now() - interval '1 day'
     and not exists (select 1 from tax_certificates c where c.file_path = o.name)
   order by o.created_at limit greatest(coalesce(p_limit, 1000), 1);
$$;
revoke execute on function public.tax_certificate_orphans(integer) from public, anon, authenticated;
grant execute on function public.tax_certificate_orphans(integer) to service_role;

-- 2. The clockwork -----------------------------------------------------------------------------------------------
create or replace function public.billing_sync_org(p_org uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  o organizations;
  s billing_subscriptions;
  today date := public.billing_today(p_org);
  v_status public.subscription_status;
  v_end timestamptz;
  v_starting boolean;
begin
  select * into o from organizations where id = p_org for update;
  if o.id is null then
    return;
  end if;
  select * into s from billing_subscriptions where organization_id = p_org and status <> 'ended';
  v_end := o.subscription_period_end;
  -- A saved card's paid time started and its charge is on its way: nothing switches off for that hour or two.
  v_starting := s.id is not null and s.status = 'scheduled' and s.starts_on <= today and s.starts_on > today - 3;
  -- The package they pay for goes on when its paid time starts, never during a free period before it (B11d).
  if s.id is not null and (v_starting or (s.status in ('active', 'past_due', 'canceled') and coalesce(s.starts_on, today) <= today))
     and (o.package, o.rate) is distinct from (s.package_code, s.rate) then
    perform public.set_account_package(p_org, s.package_code, s.rate, 'Paid by card', 'payment');
  end if;
  if s.id is not null and s.status = 'past_due' then
    v_status := 'past_due';
  elsif o.free_until is not null and o.free_until >= today then
    v_status := 'comped';
  elsif s.id is not null and s.status in ('active', 'canceled') then
    v_status := 'active';
    v_end := ((coalesce(s.ends_on, s.paid_through, today) + 1)::timestamp at time zone o.default_timezone);
  elsif v_starting then
    v_status := 'active';
    v_end := null;
  elsif exists (select 1 from billing_subscriptions where organization_id = p_org and status = 'ended') then
    v_status := 'canceled';
  else
    v_status := case when o.package in ('free', 'free_teacher') then 'none'
                     when o.subscription_status in ('active', 'past_due') then 'canceled'
                     else o.subscription_status end;
  end if;
  if (v_status, v_end) is distinct from (o.subscription_status, o.subscription_period_end) then
    update organizations set subscription_status = v_status, subscription_period_end = v_end where id = p_org;
  end if;
end;
$$;
revoke execute on function public.billing_sync_org(uuid) from public, anon, authenticated;
grant execute on function public.billing_sync_org(uuid) to service_role;

-- A refund to give in Stripe: spread over the package's payments, newest first, with each one's tax in proportion.
create or replace function public.billing_refund_due(p_org uuid, p_subscription uuid, p_cents integer, p_rule text, p_months integer, p_reason text, p_given_by text, p_by uuid)
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  p billing_payments;
  left_cents integer := p_cents;
  v_part integer;
  v_open integer;
  v_open_tax integer;
begin
  for p in select * from billing_payments where organization_id = p_org and subscription_id = p_subscription and status in ('paid', 'partly_refunded')
           order by charged_at desc, created_at desc for update loop
    exit when left_cents <= 0;
    select p.amount_cents - coalesce(sum(amount_cents), 0), p.tax_cents - coalesce(sum(tax_cents), 0) into v_open, v_open_tax
      from billing_refunds where payment_id = p.id;
    v_part := least(left_cents, v_open);
    continue when v_part <= 0;
    insert into billing_refunds (organization_id, payment_id, amount_cents, tax_cents, rule, months_left, reason, given_by, refunded_at, created_by, status)
    values (p_org, p.id, v_part, least(v_open_tax, round(p.tax_cents::numeric * v_part / nullif(p.amount_cents, 0))::int), p_rule, p_months,
            nullif(btrim(coalesce(p_reason, '')), ''), p_given_by, public.billing_now(p_org), p_by, 'due');
    left_cents := left_cents - v_part;
  end loop;
  return p_cents - left_cents;
end;
$$;
revoke execute on function public.billing_refund_due(uuid, uuid, integer, text, integer, text, text, uuid) from public, anon, authenticated;
grant execute on function public.billing_refund_due(uuid, uuid, integer, text, integer, text, text, uuid) to service_role;

-- Stripe gave it (or there was nothing in Stripe to give back: a made-up QA charge).
create or replace function public.billing_refund_done(p_refund uuid, p_stripe_refund text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  r billing_refunds;
begin
  update billing_refunds set status = 'done', stripe_refund_id = p_stripe_refund, refunded_at = public.billing_now(organization_id)
   where id = p_refund and status = 'due' returning * into r;
  if r.id is null then
    return;
  end if;
  update billing_payments
     set refunded_cents = least(amount_cents + tax_cents, refunded_cents + r.amount_cents + r.tax_cents),
         status = case when refunded_cents + r.amount_cents + r.tax_cents >= amount_cents + tax_cents then 'refunded' else 'partly_refunded' end
   where id = r.payment_id;
end;
$$;
revoke execute on function public.billing_refund_done(uuid, text) from public, anon, authenticated;
grant execute on function public.billing_refund_done(uuid, text) to service_role;

-- Whole months left of a paid year, rounded down (#13); all 12 before it starts.
create or replace function public.billing_months_left(p_from date, p_through date)
returns integer
language sql immutable set search_path = public
as $$
  select case when p_through < p_from then 0
              else least(12, (extract(year from age(p_through + 1, p_from)) * 12 + extract(month from age(p_through + 1, p_from)))::int) end;
$$;
revoke execute on function public.billing_months_left(date, date) from public, anon, authenticated;
grant execute on function public.billing_months_left(date, date) to service_role;

-- The last published event still to come that a package doesn't include and no pass covers (B10a).
create or replace function public.billing_blocking_event(p_org uuid, p_package text)
returns table (id uuid, name text, event_type text, ends_on date)
language sql stable security definer set search_path = public
as $$
  select e.id, e.name, e.event_type::text, e.ends_on
    from events e, plan_tiers t
   where t.code = p_package and e.organization_id = p_org and e.status = 'published' and e.ends_on >= public.billing_today(p_org)
     and not e.event_type::text = any (t.event_types)
     and not exists (select 1 from event_passes p where p.event_id = e.id)
   order by e.ends_on desc, e.id limit 1;
$$;
revoke execute on function public.billing_blocking_event(uuid, text) from public, anon, authenticated;
grant execute on function public.billing_blocking_event(uuid, text) to service_role;

-- Take off what was set up to come next. One Stripe already has as monthly goes on the list to cancel there.
create or replace function public.billing_next_drop(p_org uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  n billing_next;
begin
  delete from billing_next where organization_id = p_org returning * into n;
  if n.stripe_subscription_id is not null then
    insert into billing_subscriptions (organization_id, package_code, rate, billing, status, price_cents, starts_on, ended_at, end_reason, stripe_subscription_id)
    values (p_org, n.package_code, n.rate, n.billing, 'ended', n.price_cents, n.starts_on, public.billing_now(p_org), 'replaced', n.stripe_subscription_id);
  end if;
end;
$$;
revoke execute on function public.billing_next_drop(uuid) from public, anon, authenticated;
grant execute on function public.billing_next_drop(uuid) to service_role;

-- What was set up to come next starts, once its day is here. Does nothing otherwise.
create or replace function public.billing_next_start(p_org uuid)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  n billing_next;
  s billing_subscriptions;
  ev events;
  sub uuid;
  today date := public.billing_today(p_org);
  v_months integer;
  v_refund integer;
begin
  select * into n from billing_next where organization_id = p_org for update;
  if n.organization_id is null or n.how in ('monthly_change', 'offer') then
    return false;
  end if;
  select * into s from billing_subscriptions where organization_id = p_org and status <> 'ended' for update;
  if n.how = 'after_event' then
    if s.id is null or s.billing <> 'yearly' then
      delete from billing_next where organization_id = p_org;
      return false;
    end if;
    -- If the event moved, the switch moves with it; if it's gone, there's nothing to wait for.
    select * into ev from events where id = n.event_id and status = 'published';
    n.starts_on := case when ev.id is null then today else ev.ends_on + 1 end;
    update billing_next set starts_on = n.starts_on where organization_id = p_org and starts_on is distinct from n.starts_on;
    if n.starts_on > today then
      return false;
    end if;
    v_months := public.billing_months_left(greatest(n.starts_on, s.starts_on), s.paid_through);
    v_refund := round((s.price_cents - n.price_cents) * v_months / 12.0)::int;
    if v_refund > 0 then
      perform public.billing_refund_due(p_org, s.id, v_refund, 'difference', v_months, n.reason, 'self_serve', null);
    end if;
    update billing_subscriptions set package_code = n.package_code, rate = n.rate, price_cents = n.price_cents, updated_at = now() where id = s.id;
    delete from billing_next where organization_id = p_org;
    return true;
  end if;
  if n.starts_on > today then
    return false;
  end if;
  update billing_subscriptions
     set status = 'ended', ended_at = public.billing_now(p_org), next_charge_on = null, updated_at = now(),
         end_reason = case when billing = 'yearly' then 'year_ended' else 'replaced' end
   where id = s.id;
  insert into billing_subscriptions (organization_id, package_code, rate, billing, status, price_cents, start_choice, starts_on, paid_through,
                                     next_charge_on, card_brand, card_last4, stripe_payment_method_id, stripe_subscription_id, order_id)
  values (p_org, n.package_code, n.rate, n.billing, case when n.how = 'paid' then 'active' else 'scheduled' end, n.price_cents, 'now', n.starts_on,
          case when n.how = 'paid' then (n.starts_on + interval '1 year')::date - 1 end,
          case when n.how = 'saved_card' then n.starts_on end, n.card_brand, n.card_last4, n.stripe_payment_method_id, n.stripe_subscription_id, n.order_id)
  returning id into sub;
  update billing_payments set subscription_id = sub where n.how = 'paid' and id = (select payment_id from billing_orders where id = n.order_id);
  delete from billing_next where organization_id = p_org;
  return true;
end;
$$;
revoke execute on function public.billing_next_start(uuid) from public, anon, authenticated;
grant execute on function public.billing_next_start(uuid) to service_role;

create or replace function public.billing_checkout_paid(
  p_org uuid,
  p_item text,
  p_package text,
  p_rate text,
  p_event_type text,
  p_amount_cents integer,
  p_tax_cents integer,
  p_session text,
  p_payment_intent text,
  p_card_brand text,
  p_card_last4 text,
  p_paid_by_name text,
  p_paid_by_email text,
  p_starts_on date default null,
  p_paid_through date default null,
  p_pay_link uuid default null)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  pay uuid;
  pass uuid;
  sub uuid;
  v_now timestamptz := public.billing_now(p_org);
  today date := public.billing_today(p_org);
  v_start date;
  v_through date;
begin
  if p_session is null then
    raise exception 'A Checkout session is needed' using errcode = 'P0001';
  end if;
  -- One at a time per account, so two deliveries can't both add it.
  perform 1 from organizations where id = p_org for update;
  if not found then
    raise exception 'Organization not found' using errcode = 'P0001';
  end if;
  select id into pay from billing_payments where stripe_checkout_session_id = p_session;
  if pay is not null then
    return pay;
  end if;
  if p_item = 'pass' then
    pass := public.add_event_pass(p_org, p_event_type, 'Paid by card', 'payment', p_amount_cents);
  elsif p_item = 'yearly' then
    v_start := coalesce(p_starts_on, today);
    v_through := coalesce(p_paid_through, (v_start + interval '1 year')::date - 1);
    -- Money that came in anyway is recorded; one replaced by it ends here (B10's checks stop this before paying).
    update billing_subscriptions set status = 'ended', ended_at = v_now, end_reason = 'replaced', updated_at = now()
     where organization_id = p_org and status <> 'ended';
    insert into billing_subscriptions (organization_id, package_code, rate, billing, status, price_cents, start_choice,
                                       starts_on, paid_through, card_brand, card_last4, card_holder, payer_name, payer_email, pay_link_id)
    values (p_org, p_package, coalesce(p_rate, 'standard'), 'yearly', 'active', p_amount_cents,
            case when v_start > today then 'pay_today' else 'now' end, v_start, v_through, p_card_brand, p_card_last4,
            case when p_pay_link is null then 'account_host' else 'payer' end,
            case when p_pay_link is not null then p_paid_by_name end, case when p_pay_link is not null then p_paid_by_email end, p_pay_link)
    returning id into sub;
    -- The package goes on when the paid time starts: billing_sync_org, below.
  else
    raise exception 'That isn''t a one-time payment' using errcode = 'P0001';
  end if;
  insert into billing_payments (organization_id, item, subscription_id, pay_link_id, event_pass_id, package_code, event_type,
                                amount_cents, tax_cents, status, covers_from, covers_through, card_brand, card_last4,
                                paid_by_name, paid_by_email, charged_at, stripe_checkout_session_id, stripe_payment_intent_id)
  values (p_org, p_item, sub, p_pay_link, pass, case when p_item = 'yearly' then p_package end,
          case when p_item = 'pass' then p_event_type::public.event_type end,
          p_amount_cents, coalesce(p_tax_cents, 0), 'paid', v_start, v_through, p_card_brand, p_card_last4,
          p_paid_by_name, p_paid_by_email, v_now, p_session, p_payment_intent)
  returning id into pay;
  if p_pay_link is not null then
    update pay_links set status = 'paid', paid_at = v_now, stripe_checkout_session_id = p_session
     where id = p_pay_link and organization_id = p_org and status = 'open';
  end if;
  perform public.billing_sync_org(p_org);
  return pay;
end;
$$;
revoke execute on function public.billing_checkout_paid(uuid, text, text, text, text, integer, integer, text, text, text, text, text, text, date, date, uuid) from public, anon, authenticated;
grant execute on function public.billing_checkout_paid(uuid, text, text, text, text, integer, integer, text, text, text, text, text, text, date, date, uuid) to service_role;

create or replace function public.billing_subscription_seen(
  p_org uuid,
  p_stripe_subscription text,
  p_stripe_status text,
  p_package text,
  p_rate text,
  p_price_cents integer,
  p_period_end date,
  p_cancel_on date,
  p_card_brand text,
  p_card_last4 text,
  p_payment_method text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  s billing_subscriptions;
  n billing_next;
  v_wait boolean;
  v_now timestamptz := public.billing_now(p_org);
begin
  perform 1 from organizations where id = p_org for update;
  if not found then
    raise exception 'Organization not found' using errcode = 'P0001';
  end if;
  -- Its first payment hasn't gone through: it never turns a package on.
  if p_stripe_status = 'incomplete' then
    return null;
  end if;
  -- Monthly set up to follow the paid time they have now: it starts then (billing_next_start).
  update billing_next set stripe_subscription_id = p_stripe_subscription
   where organization_id = p_org and how = 'saved_card' and billing = 'monthly' and stripe_subscription_id is null and p_stripe_status = 'trialing'
     and not exists (select 1 from billing_subscriptions where stripe_subscription_id = p_stripe_subscription);
  if exists (select 1 from billing_next where organization_id = p_org and stripe_subscription_id = p_stripe_subscription) then
    return null;
  end if;
  select * into n from billing_next where organization_id = p_org and how = 'monthly_change';
  select * into s from billing_subscriptions where stripe_subscription_id = p_stripe_subscription for update;
  if s.id is null then
    if p_stripe_status in ('canceled', 'incomplete_expired') then
      return null;
    end if;
    -- The QA tools or the order page may have made the row first, without Stripe's id.
    select * into s from billing_subscriptions
     where organization_id = p_org and status <> 'ended' and billing = 'monthly' and stripe_subscription_id is null for update;
    if s.id is null then
      update billing_subscriptions set status = 'ended', ended_at = v_now, end_reason = 'replaced', updated_at = now()
       where organization_id = p_org and status <> 'ended';
      insert into billing_subscriptions (organization_id, package_code, rate, billing, status, price_cents, start_choice, starts_on,
                                         next_charge_on, stripe_subscription_id)
      values (p_org, p_package, coalesce(p_rate, 'standard'), 'monthly',
              case when p_stripe_status = 'trialing' then 'scheduled' else 'active' end,
              coalesce(p_price_cents, 0), 'now', public.billing_today(p_org), p_period_end, p_stripe_subscription)
      returning * into s;
    else
      update billing_subscriptions set stripe_subscription_id = p_stripe_subscription where id = s.id returning * into s;
    end if;
  end if;
  if p_stripe_status in ('canceled', 'incomplete_expired') then
    if s.status <> 'ended' then
      update billing_subscriptions
         set status = 'ended', ended_at = v_now, end_reason = coalesce(end_reason, 'canceled'), updated_at = now()
       where id = s.id;
    end if;
  else
    -- A smaller package waits for the next charge (04d): Stripe has its price already, the account doesn't have it yet.
    v_wait := n.organization_id is not null and p_package = n.package_code;
    update billing_subscriptions
       set package_code = case when v_wait then package_code else coalesce(p_package, package_code) end,
           rate = case when v_wait then rate else coalesce(p_rate, rate) end,
           price_cents = case when v_wait then price_cents else coalesce(p_price_cents, price_cents) end,
           next_charge_on = case when p_cancel_on is null and status <> 'past_due' then coalesce(p_period_end, next_charge_on) else next_charge_on end,
           status = case when p_cancel_on is not null and status in ('active', 'scheduled') then 'canceled'
                         when p_cancel_on is null and status = 'canceled' then 'active'
                         else status end,
           canceled_at = case when p_cancel_on is not null then coalesce(canceled_at, v_now) end,
           ends_on = case when p_cancel_on is not null then p_cancel_on - 1 end,
           card_brand = coalesce(p_card_brand, card_brand),
           card_last4 = coalesce(p_card_last4, card_last4),
           stripe_payment_method_id = coalesce(p_payment_method, stripe_payment_method_id),
           updated_at = now()
     where id = s.id;
  end if;
  perform public.billing_sync_org(p_org);
  return s.id;
end;
$$;
revoke execute on function public.billing_subscription_seen(uuid, text, text, text, text, integer, date, date, text, text, text) from public, anon, authenticated;
grant execute on function public.billing_subscription_seen(uuid, text, text, text, text, integer, date, date, text, text, text) to service_role;

-- One more argument (what the charge was for), so the old one goes first.
drop function if exists public.billing_monthly_charge(uuid, text, text, boolean, integer, integer, date, date, text, text, text);
create or replace function public.billing_monthly_charge(
  p_org uuid,
  p_stripe_subscription text,
  p_stripe_invoice text,
  p_paid boolean,
  p_amount_cents integer,
  p_tax_cents integer,
  p_covers_from date,
  p_covers_through date,
  p_card_brand text,
  p_card_last4 text,
  p_payment_intent text,
  p_item text default 'monthly')
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  s billing_subscriptions;
  n billing_next;
  pay billing_payments;
  v_now timestamptz := public.billing_now(p_org);
  today date := public.billing_today(p_org);
begin
  perform 1 from organizations where id = p_org for update;
  if not found then
    raise exception 'Organization not found' using errcode = 'P0001';
  end if;
  -- Monthly that follows a year (or a canceled month) starts with this charge.
  if exists (select 1 from billing_next where organization_id = p_org and stripe_subscription_id = p_stripe_subscription) then
    perform public.billing_next_start(p_org);
  end if;
  select * into s from billing_subscriptions where stripe_subscription_id = p_stripe_subscription for update;
  if s.id is null then
    raise exception 'That monthly payment isn''t recorded yet' using errcode = 'P0002';
  end if;
  -- The smaller package they picked starts with this charge (04d).
  select * into n from billing_next where organization_id = p_org and how = 'monthly_change' and starts_on <= p_covers_from;
  if n.organization_id is not null and s.status <> 'ended' then
    update billing_subscriptions set package_code = n.package_code, rate = n.rate, price_cents = n.price_cents, updated_at = now()
     where id = s.id returning * into s;
    delete from billing_next where organization_id = p_org;
  end if;
  select * into pay from billing_payments where stripe_invoice_id = p_stripe_invoice for update;
  if pay.id is not null and pay.status <> 'failed' then
    return pay.id;
  end if;
  if pay.id is null then
    insert into billing_payments (organization_id, item, subscription_id, package_code, amount_cents, tax_cents, status,
                                  covers_from, covers_through, card_brand, card_last4, paid_by_name, paid_by_email,
                                  charged_at, stripe_invoice_id, stripe_payment_intent_id)
    values (p_org, p_item, s.id, s.package_code, coalesce(p_amount_cents, 0), coalesce(p_tax_cents, 0),
            case when p_paid then 'paid' else 'failed' end, p_covers_from, p_covers_through,
            coalesce(p_card_brand, s.card_brand), coalesce(p_card_last4, s.card_last4), s.payer_name, s.payer_email,
            v_now, p_stripe_invoice, p_payment_intent)
    returning * into pay;
  elsif p_paid then
    update billing_payments set status = 'paid', charged_at = v_now, card_brand = coalesce(p_card_brand, card_brand),
           card_last4 = coalesce(p_card_last4, card_last4), stripe_payment_intent_id = coalesce(p_payment_intent, stripe_payment_intent_id)
     where id = pay.id;
  end if;
  if s.status <> 'ended' then
    if p_paid then
      update billing_subscriptions
         set status = case when status = 'canceled' then 'canceled' else 'active' end,
             starts_on = coalesce(starts_on, p_covers_from),
             paid_through = greatest(coalesce(paid_through, p_covers_through), p_covers_through),
             next_charge_on = case when status = 'canceled' then null else coalesce(p_covers_through + 1, next_charge_on) end,
             failed_at = null, grace_until = null, updated_at = now()
       where id = s.id;
    elsif s.status <> 'past_due' then
      update billing_subscriptions
         set status = 'past_due', failed_at = v_now, grace_until = today + 13, updated_at = now()
       where id = s.id;
    end if;
  end if;
  perform public.billing_sync_org(p_org);
  return pay.id;
end;
$$;
revoke execute on function public.billing_monthly_charge(uuid, text, text, boolean, integer, integer, date, date, text, text, text, text) from public, anon, authenticated;
grant execute on function public.billing_monthly_charge(uuid, text, text, boolean, integer, integer, date, date, text, text, text, text) to service_role;

create or replace function public.billing_run_due(p_org uuid, p_simulate_charges boolean)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  o organizations;
  s billing_subscriptions;
  today date := public.billing_today(p_org);
  v_now timestamptz := public.billing_now(p_org);
  v_on date;
  v_through date;
  v_tax integer;
  charged integer := 0;
  ended integer := 0;
  stop text[] := '{}';
  charge uuid[] := '{}';
  n billing_next;
  guard integer := 0;
begin
  select * into o from organizations where id = p_org for update;
  if o.id is null then
    raise exception 'Organization not found' using errcode = 'P0001';
  end if;
  -- Tax on simulated charges: none with a certificate accepted, otherwise the mock-ups' 8.25%.
  v_tax := case when exists (select 1 from tax_certificates where organization_id = p_org and status = 'accepted') then 0 else 825 end;
  loop
    guard := guard + 1;
    exit when guard > 400;
    -- What they set up to come next, once its day is here.
    perform public.billing_next_start(p_org);
    select * into s from billing_subscriptions where organization_id = p_org and status <> 'ended' for update;
    exit when s.id is null;
    if s.status = 'scheduled' and s.starts_on is not null and s.starts_on <= today then
      if not p_simulate_charges then
        -- Our server charges the saved card for a year; Stripe charges monthly itself.
        if s.billing = 'yearly' then
          charge := charge || s.id;
        end if;
        exit;
      end if;
      v_on := s.starts_on;
      v_through := (v_on + case when s.billing = 'yearly' then interval '1 year' else interval '1 month' end)::date - 1;
      insert into billing_payments (organization_id, item, subscription_id, package_code, amount_cents, tax_cents, status,
                                    covers_from, covers_through, card_brand, card_last4, paid_by_name, paid_by_email, charged_at, qa_simulated)
      values (p_org, s.billing, s.id, s.package_code, s.price_cents, round(s.price_cents * v_tax / 10000.0)::int, 'paid',
              v_on, v_through, s.card_brand, s.card_last4, s.payer_name, s.payer_email,
              (v_on + time '09:00') at time zone o.default_timezone, true);
      update billing_subscriptions
         set status = 'active', paid_through = v_through,
             next_charge_on = case when billing = 'monthly' then v_through + 1 end, updated_at = now()
       where id = s.id;
      charged := charged + 1;
    elsif s.status = 'active' and s.billing = 'monthly' and s.next_charge_on is not null and s.next_charge_on <= today then
      exit when not p_simulate_charges;
      v_on := s.next_charge_on;
      select * into n from billing_next where organization_id = p_org and how = 'monthly_change' and starts_on <= v_on;
      if n.organization_id is not null then
        update billing_subscriptions set package_code = n.package_code, rate = n.rate, price_cents = n.price_cents, updated_at = now()
         where id = s.id returning * into s;
        delete from billing_next where organization_id = p_org;
      end if;
      v_through := (v_on + interval '1 month')::date - 1;
      insert into billing_payments (organization_id, item, subscription_id, package_code, amount_cents, tax_cents, status,
                                    covers_from, covers_through, card_brand, card_last4, paid_by_name, paid_by_email, charged_at, qa_simulated)
      values (p_org, 'monthly', s.id, s.package_code, s.price_cents, round(s.price_cents * v_tax / 10000.0)::int, 'paid',
              v_on, v_through, s.card_brand, s.card_last4, s.payer_name, s.payer_email,
              (v_on + time '09:00') at time zone o.default_timezone, true);
      update billing_subscriptions set paid_through = v_through, next_charge_on = v_through + 1, updated_at = now() where id = s.id;
      charged := charged + 1;
    elsif s.status = 'past_due' and s.grace_until < today then
      -- Day 14 still unpaid: monthly stops and the account moves to Free (#19).
      update billing_subscriptions
         set status = 'ended', ended_at = (s.grace_until + 1 + time '00:00') at time zone o.default_timezone,
             end_reason = 'card_failed', next_charge_on = null, updated_at = now()
       where id = s.id;
      if s.stripe_subscription_id is not null then
        stop := stop || s.stripe_subscription_id;
      end if;
      ended := ended + 1;
    elsif s.status = 'canceled' and s.ends_on is not null and s.ends_on < today then
      update billing_subscriptions
         set status = 'ended', ended_at = (s.ends_on + 1 + time '00:00') at time zone o.default_timezone,
             end_reason = 'canceled', updated_at = now()
       where id = s.id;
      ended := ended + 1;
    elsif s.status = 'active' and s.billing = 'yearly' and s.paid_through is not null and s.paid_through < today then
      -- Yearly never renews on its own.
      update billing_subscriptions
         set status = 'ended', ended_at = (s.paid_through + 1 + time '00:00') at time zone o.default_timezone,
             end_reason = 'year_ended', updated_at = now()
       where id = s.id;
      ended := ended + 1;
    else
      exit;
    end if;
  end loop;
  perform public.billing_sync_org(p_org);
  return jsonb_build_object('charged', charged, 'ended', ended, 'stop_stripe_subscriptions', to_jsonb(stop), 'charge', to_jsonb(charge), 'now', v_now);
end;
$$;
revoke execute on function public.billing_run_due(uuid, boolean) from public, anon, authenticated;
grant execute on function public.billing_run_due(uuid, boolean) to service_role;

create or replace function public.qa_clear_payments(p_org uuid, p_reviewer uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  c billing_clocks;
  b jsonb;
  other uuid;
begin
  if not exists (select 1 from organization_members where organization_id = p_org and user_id = p_reviewer) then
    raise exception 'That isn''t your test account' using errcode = '42501';
  end if;
  select * into c from billing_clocks where organization_id = p_org for update;
  delete from billing_next where organization_id = p_org;
  delete from billing_orders where organization_id = p_org;
  delete from billing_profiles where organization_id = p_org;
  delete from billing_refunds where organization_id = p_org;
  delete from billing_payments where organization_id = p_org;
  delete from billing_subscriptions where organization_id = p_org;
  delete from billing_invoices where organization_id = p_org;
  delete from pay_links where organization_id = p_org;
  delete from teacher_rate_requests where organization_id = p_org;
  delete from tax_certificates where organization_id = p_org;
  -- Only passes a situation added; one used on an event is kept with it.
  delete from event_passes where organization_id = p_org and note = 'QA situation' and event_id is null;
  b := c.situation -> 'before';
  other := nullif(c.situation ->> 'other_host', '')::uuid;
  -- The reviewer is the Account Host again; the made-up one leaves.
  update organization_members set role = 'owner' where organization_id = p_org and user_id = p_reviewer;
  if other is not null and other <> p_reviewer then
    delete from organization_members where organization_id = p_org and user_id = other;
  end if;
  if b is not null then
    perform public.set_account_package(p_org, b ->> 'package', b ->> 'rate', 'QA tools: payments cleared', 'payment');
    update organizations
       set subscription_status = (b ->> 'subscription_status')::public.subscription_status,
           free_until = nullif(b ->> 'free_until', '')::date,
           subscription_period_end = nullif(b ->> 'subscription_period_end', '')::timestamptz,
           account_kind = b ->> 'account_kind',
           campaign = nullif(b ->> 'campaign', ''),
           stripe_customer_id = null
     where id = p_org;
  else
    update organizations set stripe_customer_id = null where id = p_org;
  end if;
  delete from billing_clocks where organization_id = p_org;
end;
$$;
revoke execute on function public.qa_clear_payments(uuid, uuid) from public, anon, authenticated;
grant execute on function public.qa_clear_payments(uuid, uuid) to service_role;

-- 3. Orders ------------------------------------------------------------------------------------------------------
-- Start an order, before Stripe is asked. 'new': made. 'reuse': the same order is open already (a second tap or tab
-- returns to the same Stripe page). 'other': a different one is open; the server closes it in Stripe, then tries again.
create or replace function public.billing_order_start(p_org uuid, p_user uuid, p_kind text, p_mode text, p_package text, p_rate text, p_event uuid,
  p_price integer, p_due integer, p_starts_on date, p_paid_through date, p_counts uuid default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  o billing_orders;
  v_type public.event_type;
begin
  perform 1 from organizations where id = p_org and suspended_at is null and closed_at is null for update;
  if not found then
    raise exception 'This account can''t pay right now' using errcode = 'P0001';
  end if;
  if not exists (select 1 from organization_members where organization_id = p_org and user_id = p_user and role = 'owner') then
    raise exception 'Only the Account Host can pay for the account' using errcode = '42501';
  end if;
  if p_kind = 'pass' then
    select event_type into v_type from events where id = p_event and organization_id = p_org;
    if v_type is null then
      raise exception 'That event wasn''t found' using errcode = 'P0001';
    end if;
    if exists (select 1 from event_passes where event_id = p_event) then
      raise exception 'This event has its pass already' using errcode = 'P0001';
    end if;
  elsif exists (select 1 from billing_next where organization_id = p_org and how = 'paid') then
    raise exception 'Your next year is paid already' using errcode = 'P0001';
  end if;
  -- A bank payment takes days: nobody pays twice while one is on its way.
  if exists (select 1 from billing_orders where organization_id = p_org and status = 'processing' and mode = 'checkout'
               and (case when kind = 'pass' then event_id end) is not distinct from (case when p_kind = 'pass' then p_event end)) then
    raise exception 'A payment for this is on its way already. We''ll email you when it goes through' using errcode = 'P0001';
  end if;
  select * into o from billing_orders
   where organization_id = p_org and status = 'open' and (case when kind = 'pass' then event_id end) is not distinct from (case when p_kind = 'pass' then p_event end)
     for update;
  if o.id is not null then
    if (o.kind, o.mode, o.package_code, o.rate, o.price_cents, o.due_cents, o.starts_on, o.counts_payment_id)
         is not distinct from (p_kind, p_mode, p_package, coalesce(p_rate, 'standard'), p_price, p_due, p_starts_on, p_counts)
       and (o.checkout_expires_at is null or o.checkout_expires_at > now() + interval '2 minutes') then
      return jsonb_build_object('status', 'reuse', 'order', to_jsonb(o));
    end if;
    return jsonb_build_object('status', 'other', 'order', to_jsonb(o));
  end if;
  insert into billing_orders (organization_id, created_by, kind, mode, package_code, rate, event_type, event_id, price_cents, due_cents, starts_on, paid_through, counts_payment_id)
  values (p_org, p_user, p_kind, p_mode, p_package, coalesce(p_rate, 'standard'), v_type, p_event, p_price, p_due, p_starts_on, p_paid_through, p_counts)
  returning * into o;
  return jsonb_build_object('status', 'new', 'order', to_jsonb(o));
end;
$$;
revoke execute on function public.billing_order_start(uuid, uuid, text, text, text, text, uuid, integer, integer, date, date, uuid) from public, anon, authenticated;
grant execute on function public.billing_order_start(uuid, uuid, text, text, text, text, uuid, integer, integer, date, date, uuid) to service_role;

-- The order that charges a saved card's year. Null when there's nothing to charge anymore.
create or replace function public.billing_order_for_year(p_subscription uuid)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  s billing_subscriptions;
  v uuid;
begin
  select * into s from billing_subscriptions where id = p_subscription for update;
  if s.id is null or s.status <> 'scheduled' or s.billing <> 'yearly' or s.stripe_payment_method_id is null
     or s.starts_on is null or s.starts_on > public.billing_today(s.organization_id) then
    return null;
  end if;
  select id into v from billing_orders where subscription_id = s.id and mode = 'saved_card' and kind = 'yearly';
  if v is null then
    -- 'processing', not 'open': it's ours, and a page they have open doesn't get in its way.
    insert into billing_orders (organization_id, kind, mode, package_code, rate, price_cents, due_cents, starts_on, paid_through, subscription_id, status)
    values (s.organization_id, 'yearly', 'saved_card', s.package_code, s.rate, s.price_cents, s.price_cents, s.starts_on,
            (s.starts_on + interval '1 year')::date - 1, s.id, 'processing')
    returning id into v;
  end if;
  return v;
end;
$$;
revoke execute on function public.billing_order_for_year(uuid) from public, anon, authenticated;
grant execute on function public.billing_order_for_year(uuid) to service_role;

-- Not going ahead: its Stripe page ran out or was replaced, or a payment didn't go through.
create or replace function public.billing_order_close(p_order uuid, p_status text)
returns void
language sql security definer set search_path = public
as $$
  update billing_orders set status = p_status, finished_at = now()
   where id = p_order and status in ('open', 'processing') and p_status in ('expired', 'failed');
$$;
revoke execute on function public.billing_order_close(uuid, text) from public, anon, authenticated;
grant execute on function public.billing_order_close(uuid, text) to service_role;

-- A bank payment is on its way: Stripe says in a few days whether it went through.
create or replace function public.billing_order_waiting(p_order uuid)
returns void
language sql security definer set search_path = public
as $$
  update billing_orders set status = 'processing' where id = p_order and status = 'open';
$$;
revoke execute on function public.billing_order_waiting(uuid) from public, anon, authenticated;
grant execute on function public.billing_order_waiting(uuid) to service_role;

-- Paid. Once per order, however often Stripe says so. p_amount_cents is before tax.
create or replace function public.billing_order_paid(p_order uuid, p_amount_cents integer, p_tax_cents integer, p_session text, p_invoice text,
  p_payment_intent text, p_card_brand text, p_card_last4 text, p_method text, p_name text, p_email text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  o billing_orders;
  s billing_subscriptions;
  pay uuid;
  pass uuid;
  sub uuid;
  v_org uuid := (select organization_id from billing_orders where id = p_order);
  v_now timestamptz;
  today date;
  v_keep boolean := true;
begin
  perform 1 from organizations where id = v_org for update;
  select * into o from billing_orders where id = p_order for update;
  if o.id is null then
    raise exception 'That order wasn''t found' using errcode = 'P0001';
  end if;
  if o.payment_id is not null then
    return o.payment_id;
  end if;
  v_now := public.billing_now(v_org);
  today := public.billing_today(v_org);
  select * into s from billing_subscriptions where organization_id = v_org and status <> 'ended' for update;
  -- Money for an order that was replaced, or for time that's over: given back in full (B3, #19).
  if o.status = 'expired'
     or (o.kind = 'pass' and exists (select 1 from event_passes where event_id = o.event_id))
     or (o.subscription_id is not null and not exists (select 1 from billing_subscriptions where id = o.subscription_id and status <> 'ended'))
     or (o.kind = 'upgrade' and (s.id is null or s.billing <> 'yearly' or s.paid_through is distinct from o.paid_through)) then
    v_keep := false;
  end if;
  insert into billing_payments (organization_id, item, package_code, event_type, amount_cents, tax_cents, status, method, covers_from, covers_through,
                                card_brand, card_last4, paid_by_name, paid_by_email, charged_at, stripe_checkout_session_id, stripe_invoice_id, stripe_payment_intent_id,
                                receipt_sent_at)
  values (v_org, o.kind, o.package_code, o.event_type, p_amount_cents, coalesce(p_tax_cents, 0), 'paid', coalesce(p_method, 'card'), o.starts_on, o.paid_through,
          p_card_brand, p_card_last4, p_name, p_email, v_now, p_session, p_invoice, p_payment_intent, case when not v_keep then v_now end)
  returning id into pay;
  update billing_orders set status = 'done', payment_id = pay, finished_at = now() where id = o.id;
  if not v_keep then
    insert into billing_refunds (organization_id, payment_id, amount_cents, tax_cents, rule, given_by, refunded_at, status)
    select v_org, pay, p_amount_cents, coalesce(p_tax_cents, 0), 'duplicate', 'automatic', v_now, 'due' where p_amount_cents > 0;
    return pay;
  end if;

  if o.kind = 'pass' then
    pass := public.add_event_pass(v_org, o.event_type::text, 'Paid by card', 'payment', o.price_cents);
    -- The pass is for this event.
    update event_passes set event_id = o.event_id, used_at = v_now where id = pass and o.event_id is not null;
    update billing_payments set event_pass_id = pass where id = pay;
  elsif o.kind = 'upgrade' then
    update billing_subscriptions set package_code = o.package_code, rate = o.rate, price_cents = o.price_cents, updated_at = now() where id = s.id;
    update billing_payments set subscription_id = s.id where id = pay;
    perform public.billing_next_drop(v_org);
  elsif o.subscription_id is not null then
    -- A saved card's year, charged on its day.
    update billing_subscriptions
       set status = 'active', paid_through = o.paid_through, next_charge_on = null, failed_at = null, grace_until = null,
           card_brand = coalesce(p_card_brand, card_brand), card_last4 = coalesce(p_card_last4, card_last4), updated_at = now()
     where id = o.subscription_id;
    update billing_payments set subscription_id = o.subscription_id where id = pay;
  elsif s.status in ('active', 'canceled') and o.kind = 'yearly' and o.starts_on > coalesce(s.ends_on, s.paid_through) then
    -- Paid early for the time after what they have.
    perform public.billing_next_drop(v_org);
    insert into billing_next (organization_id, package_code, rate, billing, price_cents, starts_on, how, card_brand, card_last4, order_id)
    values (v_org, o.package_code, o.rate, 'yearly', o.price_cents, o.starts_on, 'paid', p_card_brand, p_card_last4, o.id);
  else
    perform public.billing_next_drop(v_org);
    update billing_subscriptions set status = 'ended', ended_at = v_now, end_reason = 'replaced', next_charge_on = null, updated_at = now() where id = s.id;
    insert into billing_subscriptions (organization_id, package_code, rate, billing, status, price_cents, start_choice, starts_on, paid_through,
                                       card_brand, card_last4, order_id)
    values (v_org, o.package_code, o.rate, 'yearly', 'active', o.price_cents, case when o.starts_on > today then 'pay_today' else 'now' end,
            o.starts_on, o.paid_through, p_card_brand, p_card_last4, o.id)
    returning id into sub;
    -- The month that counted toward the year goes with it, so a later refund covers it too.
    update billing_payments set subscription_id = sub where id in (pay, o.counts_payment_id) and organization_id = v_org;
  end if;
  perform public.billing_sync_org(v_org);
  return pay;
end;
$$;
revoke execute on function public.billing_order_paid(uuid, integer, integer, text, text, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.billing_order_paid(uuid, integer, integer, text, text, text, text, text, text, text, text) to service_role;

-- The saved card's yearly charge didn't go through: the same 14 days as monthly (#19). Once per order.
create or replace function public.billing_year_failed(p_order uuid, p_tax_cents integer, p_invoice text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  o billing_orders;
  s billing_subscriptions;
begin
  select * into o from billing_orders where id = p_order;
  perform 1 from organizations where id = o.organization_id for update;
  select * into s from billing_subscriptions where id = o.subscription_id and status = 'scheduled' for update;
  if s.id is null then
    return;
  end if;
  update billing_subscriptions set status = 'past_due', failed_at = public.billing_now(s.organization_id), grace_until = public.billing_today(s.organization_id) + 13,
         updated_at = now() where id = s.id;
  update billing_orders set stripe_invoice_id = coalesce(stripe_invoice_id, p_invoice) where id = o.id;
  perform public.billing_sync_org(s.organization_id);
end;
$$;
revoke execute on function public.billing_year_failed(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.billing_year_failed(uuid, integer, text) to service_role;

-- The card is saved on Stripe's page: its charge is set for the day the paid time starts. Returns what the server
-- needs to start monthly in Stripe.
create or replace function public.billing_order_card_saved(p_order uuid, p_payment_method text, p_card_brand text, p_card_last4 text, p_setup_intent text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  o billing_orders;
  s billing_subscriptions;
  v_org uuid := (select organization_id from billing_orders where id = p_order);
begin
  perform 1 from organizations where id = v_org for update;
  select * into o from billing_orders where id = p_order for update;
  if o.id is null or o.mode <> 'save_card' then
    raise exception 'That order wasn''t found' using errcode = 'P0001';
  end if;
  -- Replaced by another order before they finished: nothing was charged, and nothing will be.
  if o.status = 'expired' then
    return null;
  end if;
  if o.status = 'open' then
    select * into s from billing_subscriptions where organization_id = v_org and status <> 'ended' for update;
    perform public.billing_next_drop(v_org);
    if s.status in ('active', 'canceled') and o.starts_on > coalesce(s.ends_on, s.paid_through) then
      insert into billing_next (organization_id, package_code, rate, billing, price_cents, starts_on, how, card_brand, card_last4, stripe_payment_method_id, order_id)
      values (v_org, o.package_code, o.rate, o.kind, o.price_cents, o.starts_on, 'saved_card', p_card_brand, p_card_last4, p_payment_method, o.id);
    elsif s.id is not null and s.status <> 'scheduled' then
      raise exception 'The account pays for a package already' using errcode = 'P0001';
    else
      update billing_subscriptions set status = 'ended', ended_at = public.billing_now(v_org), end_reason = 'replaced', next_charge_on = null, updated_at = now() where id = s.id;
      insert into billing_subscriptions (organization_id, package_code, rate, billing, status, price_cents, start_choice, starts_on, next_charge_on,
                                         card_brand, card_last4, stripe_payment_method_id, stripe_setup_intent_id, order_id)
      values (v_org, o.package_code, o.rate, o.kind, 'scheduled', o.price_cents, 'at_free_end', o.starts_on, o.starts_on, p_card_brand, p_card_last4,
              p_payment_method, p_setup_intent, o.id);
    end if;
    update billing_orders set status = 'done', finished_at = now() where id = o.id;
    perform public.billing_sync_org(v_org);
  end if;
  return jsonb_build_object('organization_id', v_org, 'billing', o.kind, 'package', o.package_code, 'rate', o.rate, 'price_cents', o.price_cents, 'starts_on', o.starts_on,
    'stripe_subscription_id', coalesce((select stripe_subscription_id from billing_subscriptions where order_id = o.id and status <> 'ended'),
                                       (select stripe_subscription_id from billing_next where order_id = o.id)),
    'still_wanted', exists (select 1 from billing_subscriptions where order_id = o.id and status <> 'ended') or exists (select 1 from billing_next where order_id = o.id));
end;
$$;
revoke execute on function public.billing_order_card_saved(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.billing_order_card_saved(uuid, text, text, text, text) to service_role;

-- What the server needs to name and time a monthly payment in Stripe.
create or replace function public.billing_order_place(p_order uuid)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object('name', t.name, 'timezone', g.default_timezone, 'now', public.billing_now(g.id))
    from billing_orders o join organizations g on g.id = o.organization_id left join plan_tiers t on t.code = o.package_code where o.id = p_order;
$$;
revoke execute on function public.billing_order_place(uuid) from public, anon, authenticated;
grant execute on function public.billing_order_place(uuid) to service_role;

-- Monthly from a saved card is set up in Stripe: remember which one.
create or replace function public.billing_order_linked(p_order uuid, p_stripe_subscription text)
returns boolean
language plpgsql security definer set search_path = public
as $$
begin
  -- Monthly paid on Stripe's page: Stripe made it there, and billing_subscription_seen recorded it.
  update billing_orders set status = 'done', finished_at = coalesce(finished_at, now()) where id = p_order and mode = 'checkout' and kind = 'monthly' and status <> 'done';
  update billing_subscriptions set order_id = p_order where stripe_subscription_id = p_stripe_subscription and order_id is null;
  update billing_subscriptions set stripe_subscription_id = p_stripe_subscription, updated_at = now() where order_id = p_order and status <> 'ended' and billing = 'monthly';
  if found then
    return true;
  end if;
  update billing_next set stripe_subscription_id = p_stripe_subscription where order_id = p_order and billing = 'monthly';
  return found;
end;
$$;
revoke execute on function public.billing_order_linked(uuid, text) from public, anon, authenticated;
grant execute on function public.billing_order_linked(uuid, text) to service_role;

-- Switches that charge nothing today: monthly to a year from the card on file, a smaller package at the next charge,
-- after an event, or at renewal. p_starts_on null for 'after_event' and 'offer' works it out here.
create or replace function public.billing_set_next(p_org uuid, p_user uuid, p_how text, p_package text, p_price integer, p_starts_on date, p_event uuid, p_reason text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  s billing_subscriptions;
begin
  perform 1 from organizations where id = p_org for update;
  if not exists (select 1 from organization_members where organization_id = p_org and user_id = p_user and role = 'owner') then
    raise exception 'Only the Account Host can switch the package' using errcode = '42501';
  end if;
  select * into s from billing_subscriptions where organization_id = p_org and status in ('active', 'canceled') for update;
  if s.id is null or exists (select 1 from billing_next where organization_id = p_org and how = 'paid')
     or (p_how in ('after_event', 'offer') and s.billing <> 'yearly') or (p_how in ('monthly_change', 'saved_card') and s.billing <> 'monthly') then
    raise exception 'Your package changed. Check it on the Account page, then try again' using errcode = 'P0001';
  end if;
  perform public.billing_next_drop(p_org);
  insert into billing_next (organization_id, package_code, rate, billing, price_cents, starts_on, how, event_id, reason, card_brand, card_last4, stripe_payment_method_id)
  values (p_org, p_package, s.rate, case when p_how = 'monthly_change' then 'monthly' else 'yearly' end, p_price,
          case p_how when 'offer' then s.paid_through + 1
                     when 'after_event' then (select ends_on + 1 from events where id = p_event and organization_id = p_org)
                     else p_starts_on end,
          p_how, p_event, nullif(btrim(coalesce(p_reason, '')), ''), s.card_brand, s.card_last4, s.stripe_payment_method_id);
end;
$$;
revoke execute on function public.billing_set_next(uuid, uuid, text, text, integer, date, uuid, text) from public, anon, authenticated;
grant execute on function public.billing_set_next(uuid, uuid, text, text, integer, date, uuid, text) to service_role;

-- They changed their mind before its day: take off what was set up to come next, or a first payment that hasn't started.
-- Nothing was charged for it. (One that's paid already is a refund, not this.)
create or replace function public.billing_next_cancel(p_org uuid, p_user uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  perform 1 from organizations where id = p_org for update;
  if not exists (select 1 from organization_members where organization_id = p_org and user_id = p_user and role = 'owner') then
    raise exception 'Only the Account Host can change the payment' using errcode = '42501';
  end if;
  if exists (select 1 from billing_next where organization_id = p_org and how <> 'paid') then
    perform public.billing_next_drop(p_org);
    return;
  end if;
  update billing_subscriptions
     set status = 'ended', ended_at = public.billing_now(p_org), end_reason = 'canceled', next_charge_on = null, updated_at = now()
   where organization_id = p_org and status = 'scheduled' and starts_on > public.billing_today(p_org);
  if not found then
    raise exception 'Your package changed. Check it on the Account page, then try again' using errcode = 'P0001';
  end if;
  perform public.billing_sync_org(p_org);
end;
$$;
revoke execute on function public.billing_next_cancel(uuid, uuid) from public, anon, authenticated;
grant execute on function public.billing_next_cancel(uuid, uuid) to service_role;

-- A smaller yearly package today, with the difference for the whole months left back. Refused while a published event
-- still to come needs the bigger one. Returns the refund before tax.
create or replace function public.billing_downgrade_now(p_org uuid, p_user uuid, p_package text, p_price integer, p_reason text)
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  s billing_subscriptions;
  today date := public.billing_today(p_org);
  v_months integer;
  v_refund integer;
begin
  perform 1 from organizations where id = p_org for update;
  if not exists (select 1 from organization_members where organization_id = p_org and user_id = p_user and role = 'owner') then
    raise exception 'Only the Account Host can switch the package' using errcode = '42501';
  end if;
  select * into s from billing_subscriptions where organization_id = p_org and status = 'active' and billing = 'yearly' for update;
  if s.id is null or s.price_cents <= p_price or exists (select 1 from billing_next where organization_id = p_org and how = 'paid') then
    raise exception 'Your package changed. Check it on the Account page, then try again' using errcode = 'P0001';
  end if;
  if exists (select 1 from billing_blocking_event(p_org, p_package)) then
    raise exception 'You have a published event that package doesn''t include' using errcode = 'P0001';
  end if;
  v_months := public.billing_months_left(greatest(today, s.starts_on), s.paid_through);
  v_refund := round((s.price_cents - p_price) * v_months / 12.0)::int;
  if v_refund > 0 then
    v_refund := public.billing_refund_due(p_org, s.id, v_refund, 'difference', v_months, p_reason, 'self_serve', p_user);
  end if;
  perform public.billing_next_drop(p_org);
  update billing_subscriptions set package_code = p_package, price_cents = p_price, updated_at = now() where id = s.id;
  perform public.billing_sync_org(p_org);
  return v_refund;
end;
$$;
revoke execute on function public.billing_downgrade_now(uuid, uuid, text, integer, text) from public, anon, authenticated;
grant execute on function public.billing_downgrade_now(uuid, uuid, text, integer, text) to service_role;

-- 4. What the server's regular run has to do -------------------------------------------------------------------------
create or replace function public.billing_orgs_due()
returns setof uuid
language sql stable security definer set search_path = public
as $$
  select s.organization_id from billing_subscriptions s join organizations o on o.id = s.organization_id
   where s.status <> 'ended'
     and ((s.status = 'scheduled' and s.starts_on <= billing_today(o.id))
       or (s.status = 'past_due' and s.grace_until < billing_today(o.id))
       or (s.status = 'canceled' and s.ends_on < billing_today(o.id))
       or (s.status = 'active' and s.billing = 'yearly' and s.paid_through < billing_today(o.id))
       or (o.subscription_status in ('comped', 'trialing') and o.free_until < billing_today(o.id)))
  union select organization_id from billing_next where how <> 'offer' and how <> 'monthly_change' and (starts_on <= billing_today(organization_id) or how = 'after_event')
  union select organization_id from billing_subscriptions where status = 'ended' and stripe_subscription_id is not null and stripe_stopped_at is null
  union select organization_id from billing_refunds where status = 'due'
  -- Monthly to turn off in Stripe, because something paid or set up follows it.
  union select n.organization_id from billing_next n join billing_subscriptions s on s.organization_id = n.organization_id
   where n.how in ('saved_card', 'paid') and s.status = 'active' and s.billing = 'monthly' and s.stripe_subscription_id is not null
  union select organization_id from billing_payments where receipt_sent_at is null and status = 'paid' and not qa_simulated;
$$;
revoke execute on function public.billing_orgs_due() from public, anon, authenticated;
grant execute on function public.billing_orgs_due() to service_role;

-- 5. Teacher rate by school email code (B9) --------------------------------------------------------------------------
create or replace function public.billing_teacher_code(p_org uuid, p_user uuid, p_school text, p_email text, p_code_hash text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  perform 1 from organizations where id = p_org for update;
  if not exists (select 1 from organization_members where organization_id = p_org and user_id = p_user and role = 'owner') then
    raise exception 'Only the Account Host can ask for the teacher rate' using errcode = '42501';
  end if;
  if (select count(*) from teacher_rate_requests where organization_id = p_org and how = 'school_email' and code_sent_at > now() - interval '1 day') >= 5 then
    raise exception 'We''ve sent 5 codes today. Try again tomorrow' using errcode = 'P0001';
  end if;
  -- Only the newest code works.
  update teacher_rate_requests set code_hash = null where organization_id = p_org and status = 'code_sent';
  insert into teacher_rate_requests (organization_id, requested_by, school_name, school_email, how, code_hash, code_sent_at, status)
  values (p_org, p_user, btrim(p_school), btrim(p_email), 'school_email', p_code_hash, now(), 'code_sent');
end;
$$;
revoke execute on function public.billing_teacher_code(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.billing_teacher_code(uuid, uuid, text, text, text) to service_role;

-- 'ok', 'wrong', or 'expired' (15 minutes, or 5 wrong tries).
create or replace function public.billing_teacher_check(p_org uuid, p_user uuid, p_code_hash text)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  r teacher_rate_requests;
begin
  if not exists (select 1 from organization_members where organization_id = p_org and user_id = p_user and role = 'owner') then
    raise exception 'Only the Account Host can ask for the teacher rate' using errcode = '42501';
  end if;
  select * into r from teacher_rate_requests where organization_id = p_org and status = 'code_sent' and code_hash is not null
   order by created_at desc limit 1 for update;
  if r.id is null or r.code_sent_at < now() - interval '15 minutes' or r.code_tries >= 5 then
    return 'expired';
  end if;
  if r.code_hash <> p_code_hash then
    update teacher_rate_requests set code_tries = code_tries + 1 where id = r.id;
    return 'wrong';
  end if;
  update teacher_rate_requests set status = 'verified', verified_at = now(), code_hash = null where id = r.id;
  return 'ok';
end;
$$;
revoke execute on function public.billing_teacher_check(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.billing_teacher_check(uuid, uuid, text) to service_role;
