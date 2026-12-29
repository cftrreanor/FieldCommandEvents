-- =============================================================================
-- Stripe payments, part 1: the foundation (docs/design-specs/2026-12-16-stripe-build-plan.md, PR 1;
-- decisions docs/design-decisions/2026-12-04-stripe-payments.md).
--
--   * site_settings gets the two admin switches, both off (B2): card payment, and monthly payment (monthly needs
--     card payment on). admin_set_payment_switch() changes them and logs it. Nothing customer-facing reads them
--     yet; later updates show payment pages only while they're on.
--   * The payment tables. Only the service role (our server: the Stripe webhook, the QA tools, and later the
--     order pages) writes them. Who reads:
--       - billing_subscriptions (yearly or monthly for a package): the Account Host and Co-hosts (the account's
--         status card shows Co-hosts who to ask), and admins.
--       - billing_payments, billing_refunds, billing_invoices, pay_links, teacher_rate_requests, and
--         tax_certificates: the Account Host and admins only. Payers' emails, receipts, school emails, and
--         certificates aren't shown to Co-hosts (B9, #19). A teacher-rate code's hash is never readable.
--       - stripe_events and billing_clocks: the server only.
--   * Packages and passes still change only through set_account_package() and add_event_pass() (source
--     'payment'), which the webhook's functions call; each is in the activity log.
--   * The webhook handles each Stripe event exactly once: stripe_event_claim() records the event id and hands it
--     to one caller; stripe_event_done() marks it handled, or lets Stripe's retry claim it again after an error.
--   * One clock for payment rules: billing_now(org). It's the real time, unless the QA tools moved this account's
--     QA date ahead (billing_clocks, written only by the QA site's server). It never moves back
--     (qa_move_billing_clock); setting up a situation again resets it. billing_run_due() does what came due by
--     then: starting a saved card's paid time, monthly charges (simulated only when there's no Stripe), the end of
--     a failed card's 14 days, the end of a canceled month or a year. Later updates add reminders and emails.
--   * qa_set_payment_situation() and qa_clear_payments(): the QA tools' Payments section (decision #35). They
--     replace the payment details on a reviewer's test account; its events stay.
--
-- Safe to run twice.
-- =============================================================================

-- 1. The admin switches (B2) ----------------------------------------------------------------------------------
alter table public.site_settings
  add column if not exists card_payments_on boolean not null default false,
  add column if not exists monthly_payments_on boolean not null default false;
do $$ begin
  alter table public.site_settings add constraint site_settings_monthly_needs_card
    check (not monthly_payments_on or card_payments_on);
exception when duplicate_object then null;
end $$;

-- p_switch: 'card' or 'monthly'. Turning card payment off turns monthly off too.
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
  if p_switch not in ('card', 'monthly') then
    raise exception 'Pick a payment switch' using errcode = 'P0001';
  end if;
  insert into site_settings (id) values (true) on conflict (id) do nothing;
  select * into s from site_settings where id for update;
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

-- 2. Pay links (#3, #15, B3): one order paid by someone else, without signing in -------------------------------
create table if not exists public.pay_links (
  id                          uuid primary key default gen_random_uuid(),
  organization_id             uuid not null references public.organizations (id) on delete cascade,
  -- The link's secret is only in the payer's email; we keep its SHA-256.
  token_hash                  text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  asked_by                    uuid references public.profiles (id) on delete set null,
  payer_name                  text not null check (char_length(payer_name) between 1 and 200),
  payer_email                 citext not null check (payer_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  note                        text check (note is null or char_length(note) <= 1000),
  item                        text not null check (item in ('yearly', 'monthly', 'pass')),
  package_code                text references public.plan_tiers (code) on update cascade,
  rate                        text not null default 'standard' check (rate in ('teacher', 'standard')),
  event_type                  public.event_type,
  event_id                    uuid references public.events (id) on delete set null,
  amount_cents                integer not null check (amount_cents >= 0),
  status                      text not null default 'open' check (status in ('open', 'paid', 'ended', 'canceled')),
  expires_at                  timestamptz not null,
  reminder_sent_at            timestamptz,
  paid_at                     timestamptz,
  ended_at                    timestamptz,
  stripe_checkout_session_id  text unique,
  created_at                  timestamptz not null default now(),
  constraint pay_links_order_check check ((item = 'pass') = (event_type is not null) and (item = 'pass' or package_code is not null))
);
create index if not exists pay_links_org on public.pay_links (organization_id);
-- One open link per order (B3).
create unique index if not exists pay_links_one_open on public.pay_links
  (organization_id, item, package_code, event_type) nulls not distinct where status = 'open';

-- 3. Invoices (#29, #36): Stripe Invoicing, net 30, at most one unpaid at a time ------------------------------
create table if not exists public.billing_invoices (
  id                 uuid primary key default gen_random_uuid(),
  organization_id    uuid not null references public.organizations (id) on delete cascade,
  item               text not null check (item in ('yearly', 'pass')),
  package_code       text references public.plan_tiers (code) on update cascade,
  rate               text not null default 'standard' check (rate in ('teacher', 'standard')),
  event_type         public.event_type,
  event_id           uuid references public.events (id) on delete set null,
  amount_cents       integer not null check (amount_cents >= 0),
  tax_cents          integer not null default 0 check (tax_cents >= 0),
  billing_email      citext not null check (billing_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  po_number          text check (po_number is null or char_length(po_number) <= 60),
  status             text not null default 'open' check (status in ('open', 'paid', 'void')),
  sent_at            timestamptz not null,
  due_on             date not null,
  paid_at            timestamptz,
  paid_by            text check (paid_by in ('card', 'bank', 'check')),
  check_number       text check (check_number is null or char_length(check_number) <= 40),
  -- Day 45: the warning, and for a pass, new registrations stop (#36).
  warned_at          timestamptz,
  stopped_at         timestamptz,
  stripe_invoice_id  text unique,
  hosted_url         text,
  created_by         uuid references public.profiles (id) on delete set null,
  created_at         timestamptz not null default now(),
  constraint billing_invoices_order_check check ((item = 'pass') = (event_type is not null) and (item = 'pass' or package_code is not null)),
  constraint billing_invoices_paid_check check ((status = 'paid') = (paid_at is not null and paid_by is not null))
);
create index if not exists billing_invoices_org on public.billing_invoices (organization_id);
create unique index if not exists billing_invoices_one_unpaid on public.billing_invoices (organization_id) where status = 'open';

-- 4. Yearly or monthly payment for a package ------------------------------------------------------------------
--   scheduled  card saved (or waiting for us to check a teacher), nothing charged yet; starts_on is the first charge
--   active     paid and running (yearly through paid_through; monthly charges on next_charge_on)
--   past_due   a monthly charge didn't go through: nothing switches off until grace_until (#19)
--   canceled   nothing more is charged; the package stays on through ends_on (#17)
--   ended      over: end_reason says why
create table if not exists public.billing_subscriptions (
  id                        uuid primary key default gen_random_uuid(),
  organization_id           uuid not null references public.organizations (id) on delete cascade,
  -- What's being paid for (a teacher waiting for us is on Free Teacher while this says Schedule Command).
  package_code              text not null references public.plan_tiers (code) on update cascade,
  rate                      text not null default 'standard' check (rate in ('teacher', 'standard')),
  billing                   text not null check (billing in ('yearly', 'monthly')),
  status                    text not null check (status in ('scheduled', 'active', 'past_due', 'canceled', 'ended')),
  price_cents               integer not null check (price_cents >= 0),
  -- B11d: charged when the free period ends, or paid today for the same coverage.
  start_choice              text check (start_choice in ('now', 'at_free_end', 'pay_today')),
  starts_on                 date,
  paid_through              date,
  next_charge_on            date,
  card_brand                text check (card_brand is null or char_length(card_brand) <= 30),
  card_last4                text check (card_last4 is null or card_last4 ~ '^[0-9]{4}$'),
  -- Whose card: the Account Host's, or a payer's from a pay link (#15).
  card_holder               text not null default 'account_host' check (card_holder in ('account_host', 'payer')),
  payer_name                text check (payer_name is null or char_length(payer_name) <= 200),
  payer_email               citext,
  pay_link_id               uuid references public.pay_links (id) on delete set null,
  invoice_id                uuid references public.billing_invoices (id) on delete set null,
  failed_at                 timestamptz,
  grace_until               date,
  canceled_at               timestamptz,
  ends_on                   date,
  ended_at                  timestamptz,
  end_reason                text check (end_reason in ('canceled', 'card_failed', 'year_ended', 'refunded', 'invoice_unpaid', 'replaced', 'closed')),
  stripe_subscription_id    text unique,
  stripe_payment_method_id  text,
  stripe_setup_intent_id    text unique,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  constraint billing_subscriptions_ended_check check ((status = 'ended') = (ended_at is not null)),
  constraint billing_subscriptions_past_due_check check (status <> 'past_due' or (failed_at is not null and grace_until is not null))
);
-- One that isn't over, per account.
create unique index if not exists billing_subscriptions_one_current on public.billing_subscriptions (organization_id) where status <> 'ended';
create index if not exists billing_subscriptions_org on public.billing_subscriptions (organization_id);

-- 5. Each charge: our receipt is the record (#21) ------------------------------------------------------------
create table if not exists public.billing_payments (
  id                          uuid primary key default gen_random_uuid(),
  organization_id             uuid not null references public.organizations (id) on delete cascade,
  item                        text not null check (item in ('yearly', 'monthly', 'pass', 'upgrade', 'switch')),
  subscription_id             uuid references public.billing_subscriptions (id) on delete set null,
  invoice_id                  uuid references public.billing_invoices (id) on delete set null,
  pay_link_id                 uuid references public.pay_links (id) on delete set null,
  event_pass_id               uuid references public.event_passes (id) on delete set null,
  package_code                text references public.plan_tiers (code) on update cascade,
  event_type                  public.event_type,
  amount_cents                integer not null check (amount_cents >= 0),
  tax_cents                   integer not null default 0 check (tax_cents >= 0),
  status                      text not null check (status in ('paid', 'failed', 'refunded', 'partly_refunded')),
  refunded_cents              integer not null default 0 check (refunded_cents >= 0),
  method                      text not null default 'card' check (method in ('card', 'bank', 'check')),
  covers_from                 date,
  covers_through              date,
  card_brand                  text,
  card_last4                  text check (card_last4 is null or card_last4 ~ '^[0-9]{4}$'),
  paid_by_name                text,
  paid_by_email               citext,
  charged_at                  timestamptz not null,
  -- The QA tools made it up, or the QA date ran it without Stripe.
  qa_simulated                boolean not null default false,
  stripe_checkout_session_id  text unique,
  stripe_payment_intent_id    text unique,
  stripe_invoice_id           text unique,
  receipt_sent_at             timestamptz,
  created_at                  timestamptz not null default now(),
  constraint billing_payments_refund_check check (refunded_cents <= amount_cents + tax_cents)
);
create index if not exists billing_payments_org on public.billing_payments (organization_id, charged_at desc);

-- 6. Refunds (#13, #16, #18, B3, B10a): given in Stripe exactly once; recorded here ------------------------------
create table if not exists public.billing_refunds (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references public.organizations (id) on delete cascade,
  payment_id        uuid not null references public.billing_payments (id) on delete cascade,
  amount_cents      integer not null check (amount_cents > 0),
  tax_cents         integer not null default 0 check (tax_cents >= 0),
  rule              text not null check (rule in ('full', 'prorated', 'monthly_unused', 'difference', 'duplicate', 'goodwill')),
  months_left       integer check (months_left is null or months_left between 0 and 12),
  -- Their optional "What made you change your mind?"
  reason            text check (reason is null or char_length(reason) <= 1000),
  given_by          text not null check (given_by in ('self_serve', 'owner', 'automatic')),
  stripe_refund_id  text unique,
  refunded_at       timestamptz not null,
  created_by        uuid references public.profiles (id) on delete set null,
  created_at        timestamptz not null default now()
);
create index if not exists billing_refunds_org on public.billing_refunds (organization_id);

-- 7. Teacher rate (B9, #27): by school email code, or asked by hand -------------------------------------------
create table if not exists public.teacher_rate_requests (
  id                     uuid primary key default gen_random_uuid(),
  organization_id        uuid not null references public.organizations (id) on delete cascade,
  requested_by           uuid references public.profiles (id) on delete set null,
  school_name            text not null check (char_length(school_name) between 2 and 160),
  district               text check (district is null or char_length(district) <= 160),
  -- Used only for this check, and shown only to admins and the teacher who typed it.
  school_email           citext check (school_email is null or school_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  how                    text not null check (how in ('school_email', 'by_hand')),
  proof_path             text,
  proof_file_name        text,
  -- The 6-digit code's hash (15 minutes). Never readable outside the server.
  code_hash              text,
  code_sent_at           timestamptz,
  code_tries             integer not null default 0 check (code_tries >= 0),
  verified_at            timestamptz,
  billing                text check (billing in ('yearly', 'monthly')),
  status                 text not null check (status in ('code_sent', 'verified', 'asked_by_hand', 'confirmed', 'not_a_teacher', 'approved', 'turned_down')),
  reason                 text check (reason is null or char_length(reason) <= 1000),
  decided_at             timestamptz,
  decided_by             uuid references public.profiles (id) on delete set null,
  -- "Start my package" works 30 days after approval (#27).
  start_link_expires_at  timestamptz,
  created_at             timestamptz not null default now()
);
create index if not exists teacher_rate_requests_org on public.teacher_rate_requests (organization_id);

-- 8. Tax-exemption certificates (#11, B12) ---------------------------------------------------------------------
create table if not exists public.tax_certificates (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  uploaded_by      uuid references public.profiles (id) on delete set null,
  file_path        text,
  file_name        text check (file_name is null or char_length(file_name) <= 200),
  status           text not null default 'to_check' check (status in ('to_check', 'accepted', 'not_accepted')),
  reason           text check (reason is null or char_length(reason) <= 1000),
  checked_at       timestamptz,
  checked_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now()
);
create index if not exists tax_certificates_org on public.tax_certificates (organization_id);

-- 9. Stripe's events, each handled once ---------------------------------------------------------------------
create table if not exists public.stripe_events (
  id               text primary key,
  type             text not null,
  livemode         boolean not null default false,
  organization_id  uuid references public.organizations (id) on delete set null,
  received_at      timestamptz not null default now(),
  claimed_at       timestamptz,
  tries            integer not null default 0,
  handled_at       timestamptz,
  error            text
);

-- 10. The QA date, per account (QA site only) -----------------------------------------------------------------
create table if not exists public.billing_clocks (
  organization_id       uuid primary key references public.organizations (id) on delete cascade,
  -- The QA date: payment rules read this as "now" for this account. Frozen, like Stripe's test clock.
  now_at                timestamptz not null,
  -- The real time it was set, for "(really Dec 16, 2026)".
  set_at                timestamptz not null default now(),
  stripe_test_clock_id  text unique,
  -- What the QA tools set: the picks, the situation's name, the made-up Account Host, and the account as it was.
  situation             jsonb not null default '{}'::jsonb,
  created_at            timestamptz not null default now()
);

-- 11. Who reads what ----------------------------------------------------------------------------------------------
alter table public.pay_links enable row level security;
alter table public.billing_invoices enable row level security;
alter table public.billing_subscriptions enable row level security;
alter table public.billing_payments enable row level security;
alter table public.billing_refunds enable row level security;
alter table public.teacher_rate_requests enable row level security;
alter table public.tax_certificates enable row level security;
alter table public.stripe_events enable row level security;
alter table public.billing_clocks enable row level security;

revoke all on public.pay_links, public.billing_invoices, public.billing_subscriptions, public.billing_payments,
  public.billing_refunds, public.teacher_rate_requests, public.tax_certificates, public.stripe_events,
  public.billing_clocks from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.pay_links, public.billing_invoices, public.billing_subscriptions,
  public.billing_payments, public.billing_refunds, public.teacher_rate_requests, public.tax_certificates,
  public.stripe_events, public.billing_clocks to service_role;
grant select on public.billing_payments, public.billing_refunds, public.billing_invoices, public.tax_certificates to authenticated;
-- Where the account's payment stands (Co-hosts read it too): not the payer's email or Stripe's ids.
grant select (id, organization_id, package_code, rate, billing, status, price_cents, start_choice, starts_on, paid_through,
  next_charge_on, card_brand, card_last4, card_holder, payer_name, pay_link_id, invoice_id, failed_at, grace_until, canceled_at,
  ends_on, ended_at, end_reason, created_at, updated_at) on public.billing_subscriptions to authenticated;
-- Every column but the link's secret's hash.
grant select (id, organization_id, asked_by, payer_name, payer_email, note, item, package_code, rate, event_type, event_id,
  amount_cents, status, expires_at, reminder_sent_at, paid_at, ended_at, stripe_checkout_session_id, created_at)
  on public.pay_links to authenticated;
-- Every column but the code's hash.
grant select (id, organization_id, requested_by, school_name, district, school_email, how, proof_path, proof_file_name,
  code_sent_at, code_tries, verified_at, billing, status, reason, decided_at, decided_by, start_link_expires_at, created_at)
  on public.teacher_rate_requests to authenticated;

drop policy if exists "billing subscriptions: hosts and admins read" on public.billing_subscriptions;
create policy "billing subscriptions: hosts and admins read" on public.billing_subscriptions
  for select to authenticated using (public.is_org_admin(organization_id) or public.is_platform_admin());
drop policy if exists "billing payments: account host and admins read" on public.billing_payments;
create policy "billing payments: account host and admins read" on public.billing_payments
  for select to authenticated using (public.is_org_owner(organization_id) or public.is_platform_admin());
drop policy if exists "billing refunds: account host and admins read" on public.billing_refunds;
create policy "billing refunds: account host and admins read" on public.billing_refunds
  for select to authenticated using (public.is_org_owner(organization_id) or public.is_platform_admin());
drop policy if exists "billing invoices: account host and admins read" on public.billing_invoices;
create policy "billing invoices: account host and admins read" on public.billing_invoices
  for select to authenticated using (public.is_org_owner(organization_id) or public.is_platform_admin());
drop policy if exists "pay links: account host and admins read" on public.pay_links;
create policy "pay links: account host and admins read" on public.pay_links
  for select to authenticated using (public.is_org_owner(organization_id) or public.is_platform_admin());
drop policy if exists "teacher rate requests: account host and admins read" on public.teacher_rate_requests;
create policy "teacher rate requests: account host and admins read" on public.teacher_rate_requests
  for select to authenticated using (public.is_org_owner(organization_id) or public.is_platform_admin());
drop policy if exists "tax certificates: account host and admins read" on public.tax_certificates;
create policy "tax certificates: account host and admins read" on public.tax_certificates
  for select to authenticated using (public.is_org_owner(organization_id) or public.is_platform_admin());
-- stripe_events and billing_clocks: no policies, so only the service role (which bypasses RLS) reads them.

-- 12. The clock --------------------------------------------------------------------------------------------------
/** "Now" for this account's payment rules: the QA date when the QA tools set one, otherwise the real time. */
create or replace function public.billing_now(p_org uuid)
returns timestamptz
language sql stable security definer set search_path = public
as $$
  select coalesce((select now_at from billing_clocks where organization_id = p_org), now());
$$;
revoke execute on function public.billing_now(uuid) from public, anon, authenticated;
grant execute on function public.billing_now(uuid) to service_role;

/** The account's calendar day by its payment clock, in its own time zone. */
create or replace function public.billing_today(p_org uuid)
returns date
language sql stable security definer set search_path = public
as $$
  select (public.billing_now(p_org) at time zone coalesce((select default_timezone from organizations where id = p_org), 'America/Chicago'))::date;
$$;
revoke execute on function public.billing_today(uuid) from public, anon, authenticated;
grant execute on function public.billing_today(uuid) to service_role;

/** QA only: move an account's QA date ahead. Never back: set the situation up again for that. */
create or replace function public.qa_move_billing_clock(p_org uuid, p_to timestamptz)
returns timestamptz
language plpgsql security definer set search_path = public
as $$
declare
  was timestamptz;
begin
  select now_at into was from billing_clocks where organization_id = p_org for update;
  if p_to is null or p_to <= coalesce(was, now()) then
    raise exception 'Time only moves ahead. To go back, set up the situation again.' using errcode = 'P0001';
  end if;
  insert into billing_clocks (organization_id, now_at) values (p_org, p_to)
  on conflict (organization_id) do update set now_at = excluded.now_at;
  return coalesce(was, now());
end;
$$;
revoke execute on function public.qa_move_billing_clock(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.qa_move_billing_clock(uuid, timestamptz) to service_role;

-- 13. Keeping the account's plan status in step -----------------------------------------------------------------
-- organizations.subscription_status is what publishing reads (org_has_active_plan): a free period is 'comped',
-- paid time 'active', a failed card's grace 'past_due' (still on, #19), and after it all ends, 'canceled'.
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
begin
  select * into o from organizations where id = p_org for update;
  if o.id is null then
    return;
  end if;
  select * into s from billing_subscriptions where organization_id = p_org and status <> 'ended';
  v_end := o.subscription_period_end;
  if s.id is not null and s.status = 'past_due' then
    v_status := 'past_due';
  elsif o.free_until is not null and o.free_until >= today then
    v_status := 'comped';
  elsif s.id is not null and s.status in ('active', 'canceled') then
    v_status := 'active';
    v_end := ((coalesce(s.ends_on, s.paid_through, today) + 1)::timestamp at time zone o.default_timezone);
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

-- 14. Stripe's events, exactly once -------------------------------------------------------------------------------
-- 'handle': this caller handles it. 'done': already handled. 'busy': another delivery is handling it right now.
create or replace function public.stripe_event_claim(p_id text, p_type text, p_livemode boolean)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  got text;
begin
  if coalesce(p_id, '') !~ '^evt_' then
    raise exception 'That isn''t a Stripe event' using errcode = 'P0001';
  end if;
  insert into stripe_events (id, type, livemode) values (p_id, p_type, coalesce(p_livemode, false))
  on conflict (id) do nothing;
  update stripe_events set claimed_at = now(), tries = tries + 1, error = null
   where id = p_id and handled_at is null and (claimed_at is null or claimed_at < now() - interval '2 minutes')
  returning id into got;
  if got is not null then
    return 'handle';
  end if;
  return case when exists (select 1 from stripe_events where id = p_id and handled_at is not null) then 'done' else 'busy' end;
end;
$$;
revoke execute on function public.stripe_event_claim(text, text, boolean) from public, anon, authenticated;
grant execute on function public.stripe_event_claim(text, text, boolean) to service_role;

-- Handled (p_error null), or failed: let Stripe's next try claim it again.
create or replace function public.stripe_event_done(p_id text, p_org uuid, p_error text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  update stripe_events
     set handled_at = case when p_error is null then now() end,
         claimed_at = case when p_error is null then claimed_at end,
         organization_id = coalesce(p_org, organization_id),
         error = left(p_error, 2000)
   where id = p_id;
end;
$$;
revoke execute on function public.stripe_event_done(text, uuid, text) from public, anon, authenticated;
grant execute on function public.stripe_event_done(text, uuid, text) to service_role;

-- 15. What the webhook records -----------------------------------------------------------------------------------
-- A one-time payment from Stripe Checkout: an event pass, or a year of a package. Once per Checkout session (a
-- second delivery returns the first one's payment). The package or pass changes through set_account_package()
-- and add_event_pass().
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
    perform public.set_account_package(p_org, p_package, coalesce(p_rate, 'standard'), 'Paid by card', 'payment');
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

-- Monthly through Stripe Subscriptions: what Stripe says about the subscription. Our database decides failed cards
-- (B11c), so Stripe's own past_due or unpaid doesn't change our state; a deleted subscription ends it.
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
  v_now timestamptz := public.billing_now(p_org);
begin
  perform 1 from organizations where id = p_org for update;
  if not found then
    raise exception 'Organization not found' using errcode = 'P0001';
  end if;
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
    update billing_subscriptions
       set package_code = coalesce(p_package, package_code),
           rate = coalesce(p_rate, rate),
           price_cents = coalesce(p_price_cents, price_cents),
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

-- A monthly charge, paid or not. One row per Stripe invoice: a retry that goes through turns its failed row paid.
-- A failure starts the 14 days once (#19: the failed charge is day 1, so the deadline is 13 days later); retries don't
-- move the deadline. A paid charge clears it.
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
  p_payment_intent text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  s billing_subscriptions;
  pay billing_payments;
  v_now timestamptz := public.billing_now(p_org);
  today date := public.billing_today(p_org);
begin
  perform 1 from organizations where id = p_org for update;
  if not found then
    raise exception 'Organization not found' using errcode = 'P0001';
  end if;
  select * into s from billing_subscriptions where stripe_subscription_id = p_stripe_subscription for update;
  if s.id is null then
    raise exception 'That monthly payment isn''t recorded yet' using errcode = 'P0002';
  end if;
  select * into pay from billing_payments where stripe_invoice_id = p_stripe_invoice for update;
  if pay.id is not null and pay.status <> 'failed' then
    return pay.id;
  end if;
  if pay.id is null then
    insert into billing_payments (organization_id, item, subscription_id, package_code, amount_cents, tax_cents, status,
                                  covers_from, covers_through, card_brand, card_last4, paid_by_name, paid_by_email,
                                  charged_at, stripe_invoice_id, stripe_payment_intent_id)
    values (p_org, 'monthly', s.id, s.package_code, coalesce(p_amount_cents, 0), coalesce(p_tax_cents, 0),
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
             next_charge_on = case when status = 'canceled' then null else p_covers_through + 1 end,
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
revoke execute on function public.billing_monthly_charge(uuid, text, text, boolean, integer, integer, date, date, text, text, text) from public, anon, authenticated;
grant execute on function public.billing_monthly_charge(uuid, text, text, boolean, integer, integer, date, date, text, text, text) to service_role;

-- 16. What came due by the account's clock --------------------------------------------------------------------
-- Run when the QA date moves ahead (and, in a later update, by the daily job). p_simulate_charges: with no Stripe
-- keys, make the charges Stripe would have made (they succeed); with Stripe, its test clock makes them and the
-- webhook records them. Returns what happened, and the Stripe subscriptions to stop (a failed card's 14 days ran
-- out). Later updates add the reminders and emails due on the way (B11a, #19's day-7 reminder, #29's invoice
-- reminders and day 45).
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
    select * into s from billing_subscriptions where organization_id = p_org and status <> 'ended' for update;
    exit when s.id is null;
    if s.status = 'scheduled' and s.starts_on is not null and s.starts_on <= today then
      exit when not p_simulate_charges;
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
  return jsonb_build_object('charged', charged, 'ended', ended, 'stop_stripe_subscriptions', to_jsonb(stop), 'now', v_now);
end;
$$;
revoke execute on function public.billing_run_due(uuid, boolean) from public, anon, authenticated;
grant execute on function public.billing_run_due(uuid, boolean) to service_role;

-- 17. The QA tools' payment situations (decision #35) -------------------------------------------------------------
-- The made-up Account Host's id (for the Co-host situation) comes from the server, which makes the account.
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

-- p_picks: one value per row of "Set each one" (src/lib/qa-payments.ts checks they go together first):
--   who      host | cohost | payer           group    pto | boosters | school | teacher | other
--   free     none | pilot | tmea             package  free | free_teacher | schedule | event | competition
--   paying   yearly | monthly | pass         where    not_set_up | saved | paid | failed | canceled | moved_to_free
--   invoice  none | sent | overdue | check   teacher  na | email | waiting | turned_down
--   tax      charged | on_file | not_accepted
-- p_now is the QA date to start from. Returns what the drawer's "Ready" note says.
create or replace function public.qa_set_payment_situation(p_org uuid, p_reviewer uuid, p_other_host uuid, p_picks jsonb, p_label text, p_now timestamptz)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  o organizations;
  c billing_clocks;
  before jsonb;
  pk text := p_picks ->> 'package';
  v_who text := p_picks ->> 'who';
  v_group text := p_picks ->> 'group';
  v_free text := p_picks ->> 'free';
  v_paying text := p_picks ->> 'paying';
  v_where text := p_picks ->> 'where';
  v_invoice text := p_picks ->> 'invoice';
  v_teacher text := p_picks ->> 'teacher';
  v_tax text := p_picks ->> 'tax';
  v_code text;
  v_pay_code text;
  v_rate text;
  t plan_tiers;
  today date;
  v_free_until date;
  v_price integer;
  v_tax_pct integer;
  v_pass_type text;
  v_pass_price integer;
  v_sub uuid;
  v_inv uuid;
  v_link uuid;
  v_pass uuid;
  c0 date;
  f date;
  v_card text := '4242';
  v_payer_name text := 'Priya Natarajan';
  v_payer_email text := 'priya.natarajan@example.com';
  v_event uuid;
  v_other uuid;
begin
  if p_picks is null
     or v_who not in ('host', 'cohost', 'payer')
     or v_group not in ('pto', 'boosters', 'school', 'teacher', 'other')
     or v_free not in ('none', 'pilot', 'tmea')
     or pk not in ('free', 'free_teacher', 'schedule', 'event', 'competition')
     or v_paying not in ('yearly', 'monthly', 'pass')
     or v_where not in ('not_set_up', 'saved', 'paid', 'failed', 'canceled', 'moved_to_free')
     or v_invoice not in ('none', 'sent', 'overdue', 'check')
     or v_teacher not in ('na', 'email', 'waiting', 'turned_down')
     or v_tax not in ('charged', 'on_file', 'not_accepted') then
    raise exception 'Pick one in each row' using errcode = 'P0001';
  end if;
  if v_who = 'cohost' and (p_other_host is null or p_other_host = p_reviewer) then
    raise exception 'A Co-host situation needs a made-up Account Host' using errcode = 'P0001';
  end if;
  select * into o from organizations where id = p_org for update;
  if o.id is null or not exists (select 1 from organization_members where organization_id = p_org and user_id = p_reviewer) then
    raise exception 'That isn''t your test account' using errcode = '42501';
  end if;

  -- Keep the account as it was before the first situation, for "Clear payments".
  select * into c from billing_clocks where organization_id = p_org;
  before := coalesce(c.situation -> 'before', jsonb_build_object(
    'package', o.package, 'rate', o.rate, 'subscription_status', o.subscription_status, 'free_until', o.free_until,
    'subscription_period_end', o.subscription_period_end, 'account_kind', o.account_kind, 'campaign', o.campaign));
  v_other := nullif(c.situation ->> 'other_host', '')::uuid;
  if c.organization_id is not null and c.situation ? 'before' then
    perform public.qa_clear_payments(p_org, p_reviewer);
  else
    delete from billing_clocks where organization_id = p_org;
  end if;
  insert into billing_clocks (organization_id, now_at, set_at, situation)
  values (p_org, p_now, now(), jsonb_build_object('before', before, 'picks', p_picks, 'label', p_label, 'other_host', p_other_host));
  today := public.billing_today(p_org);

  -- Who you are.
  if v_who = 'cohost' then
    insert into organization_members (organization_id, user_id, role) values (p_org, p_other_host, 'owner')
    on conflict (organization_id, user_id) do update set role = 'owner';
    update organization_members set role = 'admin' where organization_id = p_org and user_id = p_reviewer;
  else
    update organization_members set role = 'owner' where organization_id = p_org and user_id = p_reviewer;
  end if;
  if v_other is not null and v_other is distinct from p_other_host and v_other <> p_reviewer then
    delete from organization_members where organization_id = p_org and user_id = v_other;
  end if;

  -- Group and free period.
  v_free_until := case v_free
    when 'pilot' then greatest(date '2027-06-30', today + 60)
    when 'tmea' then greatest(coalesce((select free_through from campaigns where key = 'tmea-2027'), date '2027-07-31'), today + 60)
  end;
  update organizations
     set account_kind = case when v_group = 'teacher' then 'teacher' else 'standard' end,
         campaign = case when v_free = 'tmea' and exists (select 1 from campaigns where key = 'tmea-2027') then 'tmea-2027' end,
         free_until = v_free_until,
         subscription_status = case when v_free_until is not null then 'comped' else 'none' end::public.subscription_status,
         subscription_period_end = null
   where id = p_org;

  -- The package: Competition Command is stored as district.
  v_code := case pk when 'competition' then 'district' else pk end;
  v_rate := case when pk = 'free_teacher' or v_teacher = 'email' then 'teacher' else 'standard' end;
  perform public.set_account_package(p_org, v_code, v_rate, 'QA situation', 'payment');
  -- What a teacher waiting for us pays for, once approved.
  v_pay_code := case when pk in ('free', 'free_teacher') then 'schedule' else v_code end;
  select * into t from plan_tiers where code = v_pay_code;
  v_price := case
    when v_paying = 'monthly' then coalesce(case when v_rate = 'teacher' or pk = 'free_teacher' then t.teacher_month_cents end, t.price_month_cents,
                                            case v_pay_code when 'schedule' then 700 when 'volunteer' then 3000 when 'district' then 31500 else 12500 end)
    else coalesce(case when v_rate = 'teacher' or pk = 'free_teacher' then t.teacher_year_cents end, t.price_year_cents,
                  case v_pay_code when 'schedule' then 6000 when 'volunteer' then 24000 when 'district' then 250000 else 100000 end)
  end;
  v_tax_pct := case when v_tax = 'on_file' then 0 else 825 end;

  -- Sales tax (B12): a certificate on file, or one not accepted.
  if v_tax in ('on_file', 'not_accepted') then
    insert into tax_certificates (organization_id, uploaded_by, file_name, status, reason, checked_at)
    values (p_org, p_reviewer, 'Form 01-339 (test).pdf', case when v_tax = 'on_file' then 'accepted' else 'not_accepted' end,
            case when v_tax = 'not_accepted' then 'The certificate isn''t signed.' end, p_now - interval '2 days');
  end if;

  -- Teacher rate (B9, #27).
  if v_teacher <> 'na' then
    insert into teacher_rate_requests (organization_id, requested_by, school_name, district, school_email, how, verified_at,
                                       billing, status, reason, decided_at)
    values (p_org, p_reviewer, 'Cedar Ridge Elementary', 'Cedar Ridge ISD',
            case when v_teacher = 'email' then 'elena.alvarez@cedarridge.example.org' end,
            case when v_teacher = 'email' then 'school_email' else 'by_hand' end,
            case when v_teacher = 'email' then p_now - interval '1 day' end,
            case when v_paying in ('yearly', 'monthly') then v_paying end,
            case v_teacher when 'email' then 'verified' when 'waiting' then 'asked_by_hand' else 'turned_down' end,
            case when v_teacher = 'turned_down' then 'We couldn''t confirm a classroom teaching job at that school.' end,
            case when v_teacher = 'turned_down' then p_now - interval '1 day' end);
  end if;

  -- An event pass (passes are for kinds the package doesn't include).
  if v_paying = 'pass' then
    v_pass_type := case when v_group = 'boosters' then 'band_contest' else 'fair' end;
    v_pass_price := coalesce((select price_cents from plan_tiers where kind = 'pass' and v_pass_type = any (event_types) order by sort limit 1),
                             case v_pass_type when 'band_contest' then 15000 else 10000 end);
    if v_where = 'paid' or v_invoice <> 'none' then
      v_pass := public.add_event_pass(p_org, v_pass_type, 'QA situation', 'payment', v_pass_price);
    end if;
    if v_where = 'not_set_up' and v_invoice = 'none' then
      -- "One event ready to publish": a draft of that kind, unless there's one already.
      select id into v_event from events where organization_id = p_org and event_type::text = v_pass_type and status = 'draft' limit 1;
      if v_event is null then
        insert into events (organization_id, event_type, name, slug, timezone, starts_on, ends_on, window_start, window_end,
                            venue_name, venue_address, created_by)
        values (p_org, v_pass_type::public.event_type,
                case when v_pass_type = 'band_contest' then 'Cedar Ridge Marching Invitational' else 'Fall Family Fair' end,
                'qa-pass-' || substr(md5(random()::text), 1, 8), o.default_timezone, today + 30, today + 30,
                ((today + 30) + time '10:00') at time zone o.default_timezone, ((today + 30) + time '15:00') at time zone o.default_timezone,
                'Cedar Ridge Elementary', '400 Oak St, Austin, TX 78702', p_reviewer)
        returning id into v_event;
      end if;
    end if;
  end if;

  -- An invoice (#29).
  if v_invoice <> 'none' then
    insert into billing_invoices (organization_id, item, package_code, rate, event_type, amount_cents, tax_cents, billing_email,
                                  po_number, status, sent_at, due_on, paid_at, paid_by, check_number, warned_at)
    values (p_org, case when v_paying = 'pass' then 'pass' else 'yearly' end,
            case when v_paying <> 'pass' then v_pay_code end, v_rate,
            case when v_paying = 'pass' then v_pass_type::public.event_type end,
            case when v_paying = 'pass' then v_pass_price else v_price end,
            round(case when v_paying = 'pass' then v_pass_price else v_price end * v_tax_pct / 10000.0)::int,
            'treasurer@example.com', 'PO-2027-114',
            case when v_invoice = 'check' then 'paid' else 'open' end,
            p_now - case v_invoice when 'sent' then interval '5 days' when 'overdue' then interval '45 days' else interval '20 days' end,
            (p_now at time zone o.default_timezone)::date - case v_invoice when 'sent' then 5 when 'overdue' then 45 else 20 end + 30,
            case when v_invoice = 'check' then p_now - interval '3 days' end,
            case when v_invoice = 'check' then 'check' end,
            case when v_invoice = 'check' then '2041' end,
            case when v_invoice = 'overdue' then p_now end)
    returning id into v_inv;
    if v_paying = 'yearly' then
      insert into billing_subscriptions (organization_id, package_code, rate, billing, status, price_cents, start_choice, starts_on, paid_through, invoice_id)
      values (p_org, v_pay_code, v_rate, 'yearly', 'active', v_price, 'now',
              today - case v_invoice when 'sent' then 5 when 'overdue' then 45 else 20 end,
              (today - case v_invoice when 'sent' then 5 when 'overdue' then 45 else 20 end + interval '1 year')::date - 1, v_inv)
      returning id into v_sub;
    end if;
    if v_invoice = 'check' then
      insert into billing_payments (organization_id, item, subscription_id, invoice_id, event_pass_id, package_code, event_type,
                                    amount_cents, tax_cents, status, method, charged_at, qa_simulated)
      select p_org, i.item, v_sub, i.id, v_pass, i.package_code, i.event_type, i.amount_cents, i.tax_cents, 'paid', 'check', i.paid_at, true
        from billing_invoices i where i.id = v_inv;
    end if;
  end if;

  -- Paying by card: yearly or monthly.
  if v_paying in ('yearly', 'monthly') and v_invoice = 'none' and v_where <> 'not_set_up' then
    if v_where = 'saved' then
      -- Card saved, nothing charged: the first charge is the day after the free period (B1, B11d), or, for a
      -- teacher waiting for us, when we approve (#27).
      insert into billing_subscriptions (organization_id, package_code, rate, billing, status, price_cents, start_choice, starts_on,
                                         next_charge_on, card_brand, card_last4)
      values (p_org, v_pay_code, case when v_teacher = 'waiting' then 'teacher' else v_rate end, v_paying, 'scheduled', v_price,
              case when v_free_until is not null then 'at_free_end' end,
              case when v_free_until is not null then v_free_until + 1 end,
              case when v_free_until is not null then v_free_until + 1 end, 'Visa', v_card)
      returning id into v_sub;
    elsif v_paying = 'yearly' then
      if v_where in ('paid', 'canceled') and v_free_until is not null then
        -- Paid today for the same coverage: the year starts after the free period (B11d+).
        c0 := today - 2;
        insert into billing_subscriptions (organization_id, package_code, rate, billing, status, price_cents, start_choice, starts_on,
                                           paid_through, card_brand, card_last4)
        values (p_org, v_pay_code, v_rate, 'yearly', 'active', v_price, 'pay_today', v_free_until + 1,
                (v_free_until + 1 + interval '1 year')::date - 1, 'Visa', v_card)
        returning id into v_sub;
      else
        c0 := case when v_where = 'moved_to_free' then (today - interval '1 year')::date - 5 else today - 12 end;
        insert into billing_subscriptions (organization_id, package_code, rate, billing, status, price_cents, start_choice, starts_on,
                                           paid_through, card_brand, card_last4)
        values (p_org, v_pay_code, v_rate, 'yearly', 'active', v_price, 'now', c0, (c0 + interval '1 year')::date - 1, 'Visa', v_card)
        returning id into v_sub;
      end if;
      insert into billing_payments (organization_id, item, subscription_id, package_code, amount_cents, tax_cents, status, refunded_cents,
                                    covers_from, covers_through, card_brand, card_last4, charged_at, qa_simulated)
      select p_org, 'yearly', s.id, s.package_code, v_price, round(v_price * v_tax_pct / 10000.0)::int,
             case when v_where = 'canceled' then 'refunded' else 'paid' end,
             case when v_where = 'canceled' then v_price + round(v_price * v_tax_pct / 10000.0)::int else 0 end,
             s.starts_on, s.paid_through, 'Visa', v_card, (c0 + time '09:00') at time zone o.default_timezone, true
        from billing_subscriptions s where s.id = v_sub;
      if v_where = 'canceled' then
        -- Canceled in its first 30 days: a full refund, and the package ends that day (#13).
        insert into billing_refunds (organization_id, payment_id, amount_cents, tax_cents, rule, given_by, refunded_at)
        select p_org, id, amount_cents, tax_cents, 'full', 'self_serve', p_now - interval '1 day' from billing_payments where subscription_id = v_sub;
        update billing_subscriptions set status = 'ended', ended_at = p_now - interval '1 day', end_reason = 'refunded',
               canceled_at = p_now - interval '1 day' where id = v_sub;
      elsif v_where = 'moved_to_free' then
        update billing_subscriptions set status = 'ended', end_reason = 'year_ended',
               ended_at = (paid_through + 1 + time '00:00') at time zone o.default_timezone where id = v_sub;
      end if;
    else
      -- Monthly. Any free period ended before the first charge (monthly starts when it ends).
      if v_where = 'paid' or v_where = 'canceled' then
        c0 := today - 9;
        f := null;
      elsif v_where = 'failed' then
        f := today - 7;             -- the charge that didn't go through
        c0 := (f - interval '1 month')::date;
      else -- moved_to_free: failed 15 days ago; the 14 days ran out, so it ended yesterday
        f := today - 15;
        c0 := (f - interval '1 month')::date;
      end if;
      if v_free_until is not null then
        v_free_until := c0 - 1;
        update organizations set free_until = v_free_until where id = p_org;
      end if;
      insert into billing_subscriptions (organization_id, package_code, rate, billing, status, price_cents, start_choice, starts_on,
                                         paid_through, next_charge_on, card_brand, card_last4, failed_at, grace_until)
      values (p_org, v_pay_code, v_rate, 'monthly', case when f is null then 'active' else 'past_due' end, v_price,
              case when v_free_until is not null then 'at_free_end' else 'now' end, c0,
              coalesce(f, (c0 + interval '1 month')::date) - 1, coalesce(f, (c0 + interval '1 month')::date),
              'Visa', v_card, (f + time '09:00') at time zone o.default_timezone, f + 13)
      returning id into v_sub;
      insert into billing_payments (organization_id, item, subscription_id, package_code, amount_cents, tax_cents, status,
                                    covers_from, covers_through, card_brand, card_last4, charged_at, qa_simulated)
      values (p_org, 'monthly', v_sub, v_pay_code, v_price, round(v_price * v_tax_pct / 10000.0)::int, 'paid',
              c0, (c0 + interval '1 month')::date - 1, 'Visa', v_card, (c0 + time '09:00') at time zone o.default_timezone, true);
      if f is not null then
        insert into billing_payments (organization_id, item, subscription_id, package_code, amount_cents, tax_cents, status,
                                      covers_from, covers_through, card_brand, card_last4, charged_at, qa_simulated)
        values (p_org, 'monthly', v_sub, v_pay_code, v_price, round(v_price * v_tax_pct / 10000.0)::int, 'failed',
                f, (f + interval '1 month')::date - 1, 'Visa', v_card, (f + time '09:00') at time zone o.default_timezone, true);
      end if;
      if v_where = 'canceled' then
        update billing_subscriptions set status = 'canceled', canceled_at = p_now - interval '2 days', ends_on = paid_through,
               next_charge_on = null where id = v_sub;
      elsif v_where = 'moved_to_free' then
        update billing_subscriptions set status = 'ended', end_reason = 'card_failed', next_charge_on = null,
               ended_at = (grace_until + 1 + time '00:00') at time zone o.default_timezone where id = v_sub;
      end if;
    end if;
  end if;

  -- A pass paid by card.
  if v_paying = 'pass' and v_where = 'paid' and v_invoice = 'none' then
    insert into billing_payments (organization_id, item, event_pass_id, event_type, amount_cents, tax_cents, status,
                                  card_brand, card_last4, charged_at, qa_simulated)
    values (p_org, 'pass', v_pass, v_pass_type::public.event_type, v_pass_price, round(v_pass_price * v_tax_pct / 10000.0)::int,
            'paid', 'Visa', v_card, p_now - interval '1 day', true);
  end if;

  -- Someone else pays with a pay link (#15): open, or paid by them.
  if v_who = 'payer' then
    insert into pay_links (organization_id, token_hash, asked_by, payer_name, payer_email, note, item, package_code, rate, event_type,
                           event_id, amount_cents, status, expires_at, paid_at)
    values (p_org, encode(sha256(convert_to(gen_random_uuid()::text || clock_timestamp()::text, 'UTF8')), 'hex'), p_reviewer,
            v_payer_name, v_payer_email, 'Here''s the link for this year. Thank you.',
            v_paying, case when v_paying <> 'pass' then v_pay_code end, v_rate,
            case when v_paying = 'pass' then coalesce(v_pass_type, 'fair')::public.event_type end, v_event,
            case when v_paying = 'pass' then coalesce(v_pass_price, 10000) else v_price end,
            case when v_where = 'paid' then 'paid' else 'open' end, p_now + interval '27 days',
            case when v_where = 'paid' then p_now - interval '1 day' end)
    returning id into v_link;
    if v_where in ('paid', 'saved', 'failed', 'canceled') then
      update billing_subscriptions set card_holder = 'payer', payer_name = v_payer_name, payer_email = v_payer_email, pay_link_id = v_link
       where id = v_sub;
      update billing_payments set paid_by_name = v_payer_name, paid_by_email = v_payer_email, pay_link_id = v_link
       where organization_id = p_org and method = 'card';
    end if;
  end if;

  perform public.billing_sync_org(p_org);
  return jsonb_build_object(
    'organization', o.name,
    'package', (select name from plan_tiers where code = v_pay_code),
    'event_id', v_event);
end;
$$;
revoke execute on function public.qa_set_payment_situation(uuid, uuid, uuid, jsonb, text, timestamptz) from public, anon, authenticated;
grant execute on function public.qa_set_payment_situation(uuid, uuid, uuid, jsonb, text, timestamptz) to service_role;

-- What the QA tools show for an account: its QA date, the situation, and the dates to move ahead to.
create or replace function public.qa_payment_state(p_org uuid)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  c billing_clocks;
  s billing_subscriptions;
  i billing_invoices;
  o organizations;
  f billing_payments;
begin
  select * into c from billing_clocks where organization_id = p_org;
  if c.organization_id is null then
    return null;
  end if;
  select * into o from organizations where id = p_org;
  select * into s from billing_subscriptions where organization_id = p_org order by (status <> 'ended') desc, created_at desc limit 1;
  select * into i from billing_invoices where organization_id = p_org order by created_at desc limit 1;
  select * into f from billing_payments where organization_id = p_org and status = 'failed' order by charged_at desc limit 1;
  return jsonb_build_object(
    'now', c.now_at,
    'set_at', c.set_at,
    'today', public.billing_today(p_org),
    'timezone', o.default_timezone,
    'label', c.situation ->> 'label',
    'picks', c.situation -> 'picks',
    'stripe_test_clock', c.stripe_test_clock_id,
    'stripe_customer', o.stripe_customer_id,
    'organization', o.name,
    'free_until', o.free_until,
    'subscription', case when s.id is null then null else jsonb_build_object(
      'status', s.status, 'billing', s.billing, 'package', (select name from plan_tiers where code = s.package_code),
      'price_cents', s.price_cents, 'starts_on', s.starts_on, 'paid_through', s.paid_through, 'next_charge_on', s.next_charge_on,
      'grace_until', s.grace_until, 'ends_on', s.ends_on, 'end_reason', s.end_reason, 'card_last4', s.card_last4,
      'stripe_subscription', s.stripe_subscription_id) end,
    'failed_charge', case when f.id is null then null else jsonb_build_object(
      'total_cents', f.amount_cents + f.tax_cents, 'on', (f.charged_at at time zone o.default_timezone)::date) end,
    'invoice', case when i.id is null then null else jsonb_build_object(
      'status', i.status, 'sent_on', (i.sent_at at time zone o.default_timezone)::date, 'due_on', i.due_on,
      'total_cents', i.amount_cents + i.tax_cents) end);
end;
$$;
revoke execute on function public.qa_payment_state(uuid) from public, anon, authenticated;
grant execute on function public.qa_payment_state(uuid) to service_role;
