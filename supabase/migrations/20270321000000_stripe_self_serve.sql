-- =============================================================================
-- Stripe payments, part 3 (docs/design-specs/2026-12-16-stripe-build-plan.md): the Account card and self-serve.
--
--   1. When an event was last published, so "nothing published this month" is a fact (event_publishes)
--   2. Tables: payment emails to send, private update-card links, things for our team to look at, voided invoices
--   3. What someone gets back, worked out in one place (billing_refund_offer), and doing it (billing_cancel)
--   4. Restarting monthly, and a new card
--   5. Reminders and emails: made once each, sent by the server
--   6. What Stripe tells us later: refunds given there, disputes, fraud warnings, a charge after monthly ended
--   7. What the server's regular run has to do, and what Admin shows
--
-- Everything here is the server's (service role) except closing an account, which stays with admins. Safe to run twice.
-- =============================================================================

-- 1. When an event was last published -------------------------------------------------------------------------------
-- By the account's payment clock, like every payment rule. Kept after the event is deleted, without its name.
create table if not exists public.event_publishes (
  event_id         uuid primary key,
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  published_at     timestamptz not null,
  -- The pass that covered it: that pass is used, and the event wasn't published under the package.
  event_pass_id    uuid
);
create index if not exists event_publishes_org on public.event_publishes (organization_id, published_at desc);
create index if not exists event_publishes_pass on public.event_publishes (event_pass_id) where event_pass_id is not null;
alter table public.event_publishes enable row level security;
revoke all on public.event_publishes from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.event_publishes to service_role;

create or replace function public.event_publishes_note()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    insert into event_publishes (event_id, organization_id, published_at, event_pass_id)
    values (new.id, new.organization_id, public.billing_now(new.organization_id), (select id from event_passes where event_id = new.id))
    on conflict (event_id) do update set published_at = excluded.published_at, organization_id = excluded.organization_id,
      event_pass_id = coalesce(excluded.event_pass_id, event_publishes.event_pass_id);
  end if;
  return null;
end;
$$;
revoke execute on function public.event_publishes_note() from public, anon, authenticated;
drop trigger if exists event_publishes_note on public.events;
create trigger event_publishes_note after insert or update of status on public.events
  for each row execute function public.event_publishes_note();

-- Events published before we kept the date: the closest day we have.
insert into public.event_publishes (event_id, organization_id, published_at, event_pass_id)
select e.id, e.organization_id, coalesce((select c.first_published_at from event_copies c where c.event_id = e.id limit 1), e.created_at),
       (select p.id from event_passes p where p.event_id = e.id)
  from public.events e where e.status = 'published'
on conflict (event_id) do nothing;

-- 2. Tables ---------------------------------------------------------------------------------------------------------
-- Payment emails: one row each, made in the same step as what it tells about, then sent and marked by the server.
--   charge_reminder   7 days before a saved card's first charge (B11a)
--   card_failed / card_reminder   day 1 and day 7 of the 14 days (#19)
--   moved_to_free     the 14 days ran out, or a year ended      renewal   a month before a year ends (B11d+)
--   canceled          monthly canceled (#17)                    refunded  a refund went back to the card
--   host_card         a new Account Host: the old one's card still pays (B11b)
create table if not exists public.billing_emails (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  kind             text not null check (kind in ('charge_reminder', 'card_failed', 'card_reminder', 'moved_to_free', 'renewal', 'canceled', 'refunded', 'host_card')),
  -- What makes it this one: the same reminder is never made twice.
  key              text not null,
  subscription_id  uuid references public.billing_subscriptions (id) on delete cascade,
  refund_id        uuid references public.billing_refunds (id) on delete cascade,
  to_user          uuid references public.profiles (id) on delete cascade,
  created_at       timestamptz not null default now(),
  -- Set before it's sent, so two runs can't both send it. skipped: it wasn't true anymore by then.
  sent_at          timestamptz,
  skipped          boolean not null default false,
  unique (organization_id, kind, key)
);
create index if not exists billing_emails_waiting on public.billing_emails (organization_id) where sent_at is null;
create index if not exists billing_emails_sub on public.billing_emails (subscription_id);
create index if not exists billing_emails_refund on public.billing_emails (refund_id);

-- "Update card" in an email: a private link that works without signing in (#26). Only its SHA-256 is kept.
create table if not exists public.billing_card_links (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  token_hash       text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at       timestamptz not null default now(),
  expires_at       timestamptz not null
);
create index if not exists billing_card_links_org on public.billing_card_links (organization_id);

-- For our team: a payment someone disputes with their bank, a fraud warning, a refund the bank sent back.
create table if not exists public.billing_alerts (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid references public.organizations (id) on delete cascade,
  payment_id       uuid references public.billing_payments (id) on delete cascade,
  kind             text not null check (kind in ('dispute', 'fraud_warning', 'refund_failed')),
  stripe_id        text not null unique,
  amount_cents     integer,
  -- Stripe's deadline to answer a dispute.
  answer_by        timestamptz,
  created_at       timestamptz not null default now(),
  resolved_at      timestamptz,
  resolved_by      uuid references public.profiles (id) on delete set null
);
create index if not exists billing_alerts_open on public.billing_alerts (created_at) where resolved_at is null;
create index if not exists billing_alerts_org on public.billing_alerts (organization_id);

-- Stripe pages where a new card was saved, each recorded once: opening an old one again can't bring an old card back.
create table if not exists public.billing_card_saves (
  stripe_session_id  text primary key,
  organization_id    uuid not null references public.organizations (id) on delete cascade,
  saved_at           timestamptz not null default now()
);

-- Unpaid Stripe invoices for something that ended here, closed in Stripe so nobody can pay them.
create table if not exists public.billing_voided_invoices (
  stripe_invoice_id  text primary key,
  organization_id    uuid not null references public.organizations (id) on delete cascade,
  voided_at          timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['billing_emails', 'billing_card_links', 'billing_alerts', 'billing_card_saves', 'billing_voided_invoices'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;

-- Whose card it is (B11b), and why they canceled. Neither is granted to the browser.
-- unpaid_canceled_at: canceled in a failed card's 14 days. It stays past_due, and on, through grace_until (owner,
-- 2026-12-30), but nothing more is charged: its invoice is closed, no reminder goes out, and a new card pays nothing.
alter table public.billing_subscriptions add column if not exists unpaid_canceled_at timestamptz;
alter table public.billing_subscriptions add column if not exists card_user uuid references public.profiles (id) on delete set null;
alter table public.billing_subscriptions add column if not exists cancel_reason text;
do $$ begin
  alter table public.billing_subscriptions add constraint billing_subscriptions_cancel_reason_check check (cancel_reason is null or char_length(cancel_reason) <= 1000);
exception when duplicate_object then null;
end $$;

-- Only the Account Host pays, so a new card is theirs (the one who placed the order, when it waited for its day).
create or replace function public.billing_card_owner()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.card_user is null and new.card_holder = 'account_host' then
    new.card_user := coalesce((select created_by from billing_orders where id = new.order_id),
                              (select user_id from organization_members where organization_id = new.organization_id and role = 'owner' limit 1));
  end if;
  return new;
end;
$$;
revoke execute on function public.billing_card_owner() from public, anon, authenticated;
drop trigger if exists billing_card_owner on public.billing_subscriptions;
create trigger billing_card_owner before insert on public.billing_subscriptions
  for each row execute function public.billing_card_owner();
update public.billing_subscriptions s
   set card_user = coalesce((select created_by from billing_orders where id = s.order_id),
                            (select user_id from organization_members where organization_id = s.organization_id and role = 'owner' limit 1))
 where card_user is null and card_holder = 'account_host' and status <> 'ended';

-- 3. What someone gets back ------------------------------------------------------------------------------------------
-- An amount before tax, spread over payments newest first, with each one's tax in proportion. What a page shows and
-- what's refunded both come from here.
create or replace function public.billing_refund_split(p_payments uuid[], p_cents integer)
returns table (payment_id uuid, amount_cents integer, tax_cents integer)
language plpgsql stable security definer set search_path = public
as $$
declare
  p billing_payments;
  left_cents integer := p_cents;
  v_open integer;
  v_open_tax integer;
begin
  for p in select * from billing_payments b where b.id = any (p_payments) and b.status in ('paid', 'partly_refunded')
           order by b.charged_at desc, b.created_at desc loop
    exit when left_cents <= 0;
    select p.amount_cents - coalesce(sum(r.amount_cents), 0), p.tax_cents - coalesce(sum(r.tax_cents), 0) into v_open, v_open_tax
      from billing_refunds r where r.payment_id = p.id;
    amount_cents := least(left_cents, v_open);
    continue when amount_cents <= 0;
    payment_id := p.id;
    tax_cents := greatest(0, least(v_open_tax, round(p.tax_cents::numeric * amount_cents / nullif(p.amount_cents, 0))::int));
    left_cents := left_cents - amount_cents;
    return next;
  end loop;
end;
$$;
revoke execute on function public.billing_refund_split(uuid[], integer) from public, anon, authenticated;
grant execute on function public.billing_refund_split(uuid[], integer) to service_role;

create or replace function public.billing_refund_due(p_org uuid, p_subscription uuid, p_cents integer, p_rule text, p_months integer, p_reason text, p_given_by text, p_by uuid)
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  pays uuid[];
  v integer;
begin
  perform 1 from billing_payments where organization_id = p_org and subscription_id = p_subscription for update;
  select array_agg(id) into pays from billing_payments where organization_id = p_org and subscription_id = p_subscription;
  with made as (
    insert into billing_refunds (organization_id, payment_id, amount_cents, tax_cents, rule, months_left, reason, given_by, refunded_at, created_by, status)
    select p_org, s.payment_id, s.amount_cents, s.tax_cents, p_rule, p_months, nullif(btrim(coalesce(p_reason, '')), ''), p_given_by, public.billing_now(p_org), p_by, 'due'
      from billing_refund_split(pays, p_cents) s
    returning amount_cents)
  select coalesce(sum(amount_cents), 0) into v from made;
  return v;
end;
$$;
revoke execute on function public.billing_refund_due(uuid, uuid, integer, text, integer, text, text, uuid) from public, anon, authenticated;
grant execute on function public.billing_refund_due(uuid, uuid, integer, text, integer, text, text, uuid) to service_role;

-- What canceling gives back today, or null when there's nothing to cancel (#13, #16, #18, B10a).
--   p_target  package  what the account pays for now     next  a year already paid that hasn't started     pass  one event pass
-- Returns:
--   kind        monthly, yearly, next, pass, or unpaid (a charge that hasn't gone through: nothing owed)
--   rule        full, monthly_unused, prorated, or null for no refund;  cents and tax: the refund
--   ends_on     the last day it stays on; null when it ends now
--   published   the event that counts as using it, and the day      to_come  the last published event still to come
create or replace function public.billing_refund_offer(p_org uuid, p_target text, p_pass uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  s billing_subscriptions;
  n billing_next;
  ep event_passes;
  free plan_tiers;
  today date := public.billing_today(p_org);
  tz text := coalesce((select default_timezone from organizations where id = p_org), 'America/Chicago');
  pays uuid[];
  v_kind text;
  v_rule text;
  v_months integer;
  v_want integer := 0;
  v_cents integer := 0;
  v_tax integer := 0;
  v_ends date;
  v_from date;
  v_published jsonb;
  v_to_come jsonb;
  v_last billing_payments;
begin
  if p_target = 'pass' then
    v_kind := 'pass';
    select * into ep from event_passes where id = p_pass and organization_id = p_org;
    if ep.id is null or exists (select 1 from event_publishes where event_pass_id = ep.id)
       or exists (select 1 from events where id = ep.event_id and status = 'published') then
      return null;
    end if;
    select array_agg(id) into pays from billing_payments where event_pass_id = ep.id;
    v_rule := 'full';
  elsif p_target = 'next' then
    v_kind := 'next';
    select array_agg(o.payment_id) into pays from billing_next x join billing_orders o on o.id = x.order_id
     where x.organization_id = p_org and x.how = 'paid' and x.starts_on > today and o.payment_id is not null;
    v_rule := 'full';
  elsif p_target = 'package' then
    select * into s from billing_subscriptions where organization_id = p_org and status in ('active', 'past_due');
    select * into n from billing_next where organization_id = p_org;
    -- What follows it comes off first.
    if s.id is null or n.how in ('saved_card', 'paid') then
      return null;
    end if;
    if s.status = 'past_due' then
      -- Canceled already: it's on its way out.
      if s.unpaid_canceled_at is not null then
        return null;
      end if;
      -- The rest of the 14 days stays (owner, 2026-12-30).
      return jsonb_build_object('kind', 'unpaid', 'subscription', s.id, 'rule', null, 'cents', 0, 'tax', 0, 'ends_on', case when s.grace_until >= today then s.grace_until end);
    end if;
    v_kind := s.billing;
    if s.billing = 'monthly' then
      select covers_from into v_from from billing_payments
       where subscription_id = s.id and item = 'monthly' and status in ('paid', 'partly_refunded') and covers_from is not null
       order by covers_from desc limit 1;
      v_from := coalesce(v_from, (coalesce(s.paid_through, today) + 1 - interval '1 month')::date);
    else
      v_from := s.starts_on;
    end if;
    -- Used: published without a pass since it started (this month, or this year).
    select jsonb_build_object('name', e.name, 'day', (u.published_at at time zone tz)::date) into v_published
      from event_publishes u left join events e on e.id = u.event_id
     where u.organization_id = p_org and u.event_pass_id is null and (u.published_at at time zone tz)::date >= v_from
     order by u.published_at limit 1;
    -- Still to come. A year counts only what Free couldn't publish on its own (B10a); a month counts all of them (#18).
    select * into free from plan_tiers where code = 'free';
    with ahead as (
      select e.id, e.name, e.event_type::text as type, e.ends_on, count(*) over (partition by e.event_type) as same
        from events e
       where e.organization_id = p_org and e.status = 'published' and e.ends_on >= today
         and not exists (select 1 from event_passes p where p.event_id = e.id))
    select jsonb_build_object('name', a.name, 'day', a.ends_on) into v_to_come from ahead a
     where s.billing = 'monthly' or not a.type = any (free.event_types) or (a.type = any (free.one_at_a_time) and a.same > 1)
     order by a.ends_on desc, a.id limit 1;
    if s.billing = 'monthly' then
      v_ends := s.paid_through;
      if v_published is null and v_to_come is null then
        select array_agg(id) into pays from billing_payments where subscription_id = s.id and covers_from >= v_from;
        v_rule := 'monthly_unused';
      end if;
    else
      select array_agg(id) into pays from billing_payments where subscription_id = s.id;
      if s.starts_on > today or (today <= s.starts_on + 29 and v_published is null) then
        v_rule := 'full';
      else
        v_rule := 'prorated';
        v_months := public.billing_months_left(greatest(today, coalesce((v_to_come ->> 'day')::date + 1, today)), s.paid_through);
        v_want := round(s.price_cents * v_months / 12.0)::int;
        -- With an event still to come it stays on for every month that isn't refunded.
        v_ends := case when v_to_come is not null then (s.paid_through + 1 - make_interval(months => v_months))::date - 1 end;
      end if;
    end if;
  else
    return null;
  end if;
  if v_rule in ('full', 'monthly_unused') then
    select coalesce(sum(p.amount_cents), 0) into v_want from billing_payments p where p.id = any (pays);
  end if;
  select coalesce(sum(x.amount_cents), 0), coalesce(sum(x.tax_cents), 0) into v_cents, v_tax from billing_refund_split(pays, v_want) x;
  if v_cents <= 0 then
    -- Nothing to give back. Monthly still cancels; a year has no more charges to stop, and a pass or next year isn't theirs to return.
    if v_kind <> 'monthly' then
      return null;
    end if;
    v_rule := null;
    v_ends := s.paid_through;
  elsif v_rule = 'monthly_unused' then
    v_ends := null;
  end if;
  select * into v_last from billing_payments p where p.id = any (pays) and p.status in ('paid', 'partly_refunded') order by p.charged_at desc, p.created_at desc limit 1;
  return jsonb_build_object('kind', v_kind, 'subscription', s.id, 'rule', v_rule, 'cents', v_cents, 'tax', v_tax, 'months', v_months,
    'ends_on', v_ends, 'published', v_published, 'to_come', v_to_come, 'month_from', case when v_kind = 'monthly' then v_from end,
    'not_started', v_kind = 'next' or coalesce(s.starts_on > today, false),
    'full_through', case when v_kind = 'yearly' and v_rule = 'full' and s.starts_on <= today then s.starts_on + 29 end,
    'method', v_last.method, 'card_brand', v_last.card_brand, 'card_last4', v_last.card_last4,
    'cards', (select count(distinct (p.method, p.card_last4)) from billing_refund_split(pays, v_want) x join billing_payments p on p.id = x.payment_id));
end;
$$;
revoke execute on function public.billing_refund_offer(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.billing_refund_offer(uuid, text, uuid) to service_role;

-- Monthly was canceled with no refund: its email, and a line in the account's timeline.
create or replace function public.billing_canceled(s public.billing_subscriptions, p_reason text)
returns void
language sql security definer set search_path = public
as $$
  insert into billing_emails (organization_id, kind, key, subscription_id)
  values (s.organization_id, 'canceled', s.id || ' ' || coalesce(s.canceled_at, now()), s.id)
  on conflict (organization_id, kind, key) do nothing;
  insert into admin_log (admin_id, action, organization_id, details)
  values (null, 'payment_canceled', s.organization_id, jsonb_build_object('what', s.billing, 'refund_cents', 0, 'ends_on', s.ends_on, 'reason', p_reason));
$$;
revoke execute on function public.billing_canceled(public.billing_subscriptions, text) from public, anon, authenticated;

-- Cancel, and give back what the page showed: refused when that changed in the meantime (an event was published, a month
-- went by), so nobody gets less than they agreed to. Works it out again under the account's lock. Returns the offer.
create or replace function public.billing_cancel(p_org uuid, p_user uuid, p_target text, p_pass uuid, p_cents integer, p_tax integer, p_ends_on date, p_reason text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  o jsonb;
  s billing_subscriptions;
  ep event_passes;
  v_pay uuid;
  v_now timestamptz := public.billing_now(p_org);
  v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 1000), '');
begin
  perform 1 from organizations where id = p_org for update;
  if not exists (select 1 from organization_members where organization_id = p_org and user_id = p_user and role = 'owner') then
    raise exception 'Only the Account Host can change the payment' using errcode = '42501';
  end if;
  if p_target = 'pass' then
    -- Publishing takes the event first, then the pass: the same order here.
    perform 1 from events where id = (select event_id from event_passes where id = p_pass and organization_id = p_org) for update;
    select * into ep from event_passes where id = p_pass and organization_id = p_org for update;
  end if;
  -- Stripe is told first when monthly stays on through its month, and its own word can be recorded a moment before this.
  if p_target = 'package' and p_cents = 0 then
    update billing_subscriptions set cancel_reason = v_reason
     where organization_id = p_org and billing = 'monthly' and status = 'canceled' and ends_on = p_ends_on returning * into s;
    if s.id is not null then
      perform public.billing_canceled(s, v_reason);
      return jsonb_build_object('kind', 'monthly', 'subscription', s.id, 'rule', null, 'cents', 0, 'tax', 0, 'ends_on', p_ends_on);
    end if;
  end if;
  o := public.billing_refund_offer(p_org, p_target, p_pass);
  if o is null or ((o ->> 'cents')::int, (o ->> 'tax')::int, (o ->> 'ends_on')::date) is distinct from (p_cents, p_tax, p_ends_on) then
    raise exception 'What you''d get back changed. Check it, then try again' using errcode = 'P0001';
  end if;

  if p_target = 'pass' then
    insert into billing_refunds (organization_id, payment_id, amount_cents, tax_cents, rule, reason, given_by, refunded_at, created_by, status)
    select p_org, x.payment_id, x.amount_cents, x.tax_cents, 'full', v_reason, 'self_serve', v_now, p_user, 'due'
      from billing_refund_split((select array_agg(id) from billing_payments where event_pass_id = ep.id), (o ->> 'cents')::int) x;
    delete from event_passes where id = ep.id;
    perform set_config('app.package_change', 'on', true);
    update organizations set pass_total_cents = greatest(0, pass_total_cents - ep.price_cents) where id = p_org;
    perform set_config('app.package_change', 'off', true);
  elsif p_target = 'next' then
    select r.payment_id into v_pay from billing_next x join billing_orders r on r.id = x.order_id where x.organization_id = p_org;
    insert into billing_refunds (organization_id, payment_id, amount_cents, tax_cents, rule, reason, given_by, refunded_at, created_by, status)
    select p_org, x.payment_id, x.amount_cents, x.tax_cents, 'full', v_reason, 'self_serve', v_now, p_user, 'due'
      from billing_refund_split(array[v_pay], (o ->> 'cents')::int) x;
    perform public.billing_next_drop(p_org);
  else
    select * into s from billing_subscriptions where id = (o ->> 'subscription')::uuid for update;
    if (o ->> 'cents')::int > 0 then
      perform public.billing_refund_due(p_org, s.id, (o ->> 'cents')::int, o ->> 'rule', (o ->> 'months')::int, v_reason, 'self_serve', p_user);
    end if;
    perform public.billing_next_drop(p_org);
    if p_ends_on is null or p_ends_on < public.billing_today(p_org) then
      update billing_subscriptions
         set status = 'ended', ended_at = v_now, end_reason = case when p_cents > 0 then 'refunded' else 'canceled' end, canceled_at = v_now,
             next_charge_on = null, cancel_reason = v_reason, updated_at = now()
       where id = s.id;
    elsif s.status = 'past_due' then
      update billing_subscriptions set unpaid_canceled_at = v_now, cancel_reason = v_reason, updated_at = now() where id = s.id;
    else
      update billing_subscriptions
         set status = 'canceled', canceled_at = v_now, ends_on = p_ends_on, next_charge_on = null, cancel_reason = v_reason, updated_at = now()
       where id = s.id;
    end if;
    -- A refund has its own email.
    if s.billing = 'monthly' and p_cents = 0 then
      select * into s from billing_subscriptions where id = s.id;
      s.canceled_at := coalesce(s.unpaid_canceled_at, s.canceled_at);
      s.ends_on := coalesce(p_ends_on, s.ends_on);
      perform public.billing_canceled(s, v_reason);
      perform public.billing_sync_org(p_org);
      return o;
    end if;
  end if;
  insert into admin_log (admin_id, action, organization_id, details)
  values (null, 'payment_canceled', p_org, jsonb_build_object('what', o ->> 'kind', 'refund_cents', p_cents + p_tax, 'ends_on', p_ends_on, 'reason', v_reason,
    'event_type', ep.event_type));
  perform public.billing_sync_org(p_org);
  return o;
end;
$$;
revoke execute on function public.billing_cancel(uuid, uuid, text, uuid, integer, integer, date, text) from public, anon, authenticated;
grant execute on function public.billing_cancel(uuid, uuid, text, uuid, integer, integer, date, text) to service_role;

-- 4. Restarting monthly, and a new card --------------------------------------------------------------------------------
-- Canceled monthly that's still on: it carries on, with the next charge on its usual day. Stripe is told first.
create or replace function public.billing_restart(p_org uuid, p_user uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  perform 1 from organizations where id = p_org for update;
  if not exists (select 1 from organization_members where organization_id = p_org and user_id = p_user and role = 'owner') then
    raise exception 'Only the Account Host can change the payment' using errcode = '42501';
  end if;
  update billing_subscriptions
     set status = 'active', next_charge_on = coalesce(ends_on, paid_through) + 1, canceled_at = null, ends_on = null, cancel_reason = null, updated_at = now()
   where organization_id = p_org and billing = 'monthly' and status = 'canceled' and coalesce(ends_on, paid_through) >= public.billing_today(p_org)
     and not exists (select 1 from billing_next where organization_id = p_org and how in ('saved_card', 'paid'));
  -- Stripe's own word may have been recorded a moment before.
  if not found and not exists (select 1 from billing_subscriptions where organization_id = p_org and billing = 'monthly' and status = 'active') then
    raise exception 'Your package changed. Check it on the Account page, then try again' using errcode = 'P0001';
  end if;
  perform public.billing_sync_org(p_org);
end;
$$;
revoke execute on function public.billing_restart(uuid, uuid) from public, anon, authenticated;
grant execute on function public.billing_restart(uuid, uuid) to service_role;

-- A new card is saved on Stripe's page: every charge still to come uses it. Returns what to tell Stripe, and the charge
-- that didn't go through, to try again now (#26). p_user: who saved it, when they were signed in.
create or replace function public.billing_card_updated(p_org uuid, p_session text, p_payment_method text, p_card_brand text, p_card_last4 text, p_user uuid default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  s billing_subscriptions;
  n billing_next;
begin
  perform 1 from organizations where id = p_org for update;
  insert into billing_card_saves (stripe_session_id, organization_id) values (p_session, p_org) on conflict do nothing;
  if found then
    update billing_subscriptions
       set card_brand = p_card_brand, card_last4 = p_card_last4, stripe_payment_method_id = p_payment_method, updated_at = now(),
           card_user = coalesce(p_user, (select user_id from organization_members where organization_id = p_org and role = 'owner' limit 1))
     where organization_id = p_org and unpaid_canceled_at is null and (status in ('scheduled', 'past_due') or (billing = 'monthly' and status in ('active', 'canceled')));
    update billing_next set card_brand = p_card_brand, card_last4 = p_card_last4, stripe_payment_method_id = p_payment_method
     where organization_id = p_org and how = 'saved_card';
  end if;
  select * into s from billing_subscriptions
   where organization_id = p_org and unpaid_canceled_at is null and (status in ('scheduled', 'past_due') or (billing = 'monthly' and status in ('active', 'canceled')));
  select * into n from billing_next where organization_id = p_org and how = 'saved_card';
  return jsonb_build_object(
    'wanted', s.id is not null or n.organization_id is not null,
    'payment_method', coalesce(s.stripe_payment_method_id, n.stripe_payment_method_id),
    'subscriptions', to_jsonb(array_remove(array[s.stripe_subscription_id, n.stripe_subscription_id], null)),
    'unpaid', case when s.status = 'past_due' then s.billing end,
    'subscription', s.stripe_subscription_id,
    'order', case when s.status = 'past_due' and s.billing = 'yearly' then
      (select id from billing_orders where subscription_id = s.id and mode = 'saved_card' and payment_id is null order by created_at desc limit 1) end,
    'invoice', case when s.status = 'past_due' and s.billing = 'yearly' then
      (select stripe_invoice_id from billing_orders where subscription_id = s.id and mode = 'saved_card' and payment_id is null order by created_at desc limit 1) end);
end;
$$;
revoke execute on function public.billing_card_updated(uuid, text, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.billing_card_updated(uuid, text, text, text, text, uuid) to service_role;

-- 5. Reminders and emails ----------------------------------------------------------------------------------------------
-- Reminders whose day is here and that aren't made yet. One account's, or everyone's with null.
create or replace function public.billing_reminders_due(p_org uuid default null)
returns table (organization_id uuid, kind text, key text, subscription_id uuid)
language sql stable security definer set search_path = public
as $$
  select r.organization_id, r.kind, r.key, r.subscription_id from (
    select s.organization_id, 'charge_reminder' as kind, s.id || ' ' || s.starts_on as key, s.id as subscription_id
      from billing_subscriptions s
     where s.status = 'scheduled' and s.starts_on > public.billing_today(s.organization_id) and s.starts_on - 7 <= public.billing_today(s.organization_id)
    union all
    select n.organization_id, 'charge_reminder', 'next ' || n.starts_on || ' ' || n.package_code || ' ' || n.billing, null
      from billing_next n
     where n.how = 'saved_card' and n.starts_on > public.billing_today(n.organization_id) and n.starts_on - 7 <= public.billing_today(n.organization_id)
    union all
    -- Day 7 of the 14: the charge failed on day 1.
    select s.organization_id, 'card_reminder', s.id || ' ' || s.failed_at, s.id
      from billing_subscriptions s
     where s.status = 'past_due' and s.unpaid_canceled_at is null and s.grace_until - 7 <= public.billing_today(s.organization_id) and s.grace_until >= public.billing_today(s.organization_id)
    union all
    select s.organization_id, 'renewal', s.id || ' ' || s.paid_through, s.id
      from billing_subscriptions s
     where s.status = 'active' and s.billing = 'yearly' and s.paid_through >= public.billing_today(s.organization_id)
       and (s.paid_through + 1 - interval '1 month')::date <= public.billing_today(s.organization_id)
       and not exists (select 1 from billing_next n where n.organization_id = s.organization_id and n.how in ('saved_card', 'paid'))
  ) r join organizations o on o.id = r.organization_id
   where (p_org is null or r.organization_id = p_org) and o.closed_at is null
     and not exists (select 1 from billing_emails e where e.organization_id = r.organization_id and e.kind = r.kind and e.key = r.key);
$$;
revoke execute on function public.billing_reminders_due(uuid) from public, anon, authenticated;
grant execute on function public.billing_reminders_due(uuid) to service_role;

create or replace function public.billing_reminders_make(p_org uuid)
returns void
language sql security definer set search_path = public
as $$
  insert into billing_emails (organization_id, kind, key, subscription_id)
  select organization_id, kind, key, subscription_id from billing_reminders_due(p_org)
  on conflict (organization_id, kind, key) do nothing;
$$;
revoke execute on function public.billing_reminders_make(uuid) from public, anon, authenticated;
grant execute on function public.billing_reminders_make(uuid) to service_role;

-- The days ahead a reminder goes out, up to a day: the QA date stops at each one on the way.
create or replace function public.billing_reminder_days(p_org uuid, p_to date)
returns setof date
language sql stable security definer set search_path = public
as $$
  select distinct d from (
    select starts_on - 7 as d from billing_subscriptions where organization_id = p_org and status = 'scheduled'
    union all select starts_on - 7 from billing_next where organization_id = p_org and how = 'saved_card'
    union all select grace_until - 7 from billing_subscriptions where organization_id = p_org and status = 'past_due' and unpaid_canceled_at is null
    union all select (paid_through + 1 - interval '1 month')::date from billing_subscriptions where organization_id = p_org and status = 'active' and billing = 'yearly'
  ) x where d > public.billing_today(p_org) and d < p_to order by d;
$$;
revoke execute on function public.billing_reminder_days(uuid, date) from public, anon, authenticated;
grant execute on function public.billing_reminder_days(uuid, date) to service_role;

-- What just happened makes its email in the same step.
create or replace function public.billing_subscription_emails()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  k text;
begin
  if new.status = old.status then
    return null;
  end if;
  k := case
    when new.status = 'past_due' then 'card_failed'
    when new.status = 'ended' and new.end_reason in ('card_failed', 'year_ended') then 'moved_to_free' end;
  if k is not null then
    insert into billing_emails (organization_id, kind, key, subscription_id)
    values (new.organization_id, k, new.id || ' ' || coalesce(case k when 'card_failed' then new.failed_at end, new.ended_at, now()), new.id)
    on conflict (organization_id, kind, key) do nothing;
  end if;
  return null;
end;
$$;
revoke execute on function public.billing_subscription_emails() from public, anon, authenticated;
drop trigger if exists billing_subscription_emails on public.billing_subscriptions;
create trigger billing_subscription_emails after update of status on public.billing_subscriptions
  for each row execute function public.billing_subscription_emails();

-- One email for everything refunded together, once Stripe has given all of it.
create or replace function public.billing_refund_emails()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  -- A row that starts out done is a refund given in Stripe (or one the QA tools made up, which nobody is told about).
  if new.status = 'done' and (case when tg_op = 'INSERT' then new.stripe_refund_id is not null else old.status <> 'done' end)
     and not exists (select 1 from billing_refunds r where r.organization_id = new.organization_id and r.created_at = new.created_at and r.status = 'due') then
    insert into billing_emails (organization_id, kind, key, refund_id)
    values (new.organization_id, 'refunded', new.created_at::text, new.id)
    on conflict (organization_id, kind, key) do nothing;
  end if;
  return null;
end;
$$;
revoke execute on function public.billing_refund_emails() from public, anon, authenticated;
drop trigger if exists billing_refund_emails on public.billing_refunds;
create trigger billing_refund_emails after insert or update of status on public.billing_refunds
  for each row execute function public.billing_refund_emails();

-- The Account Host role changed hands while the old one's card still pays (B11b).
create or replace function public.billing_host_changed()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  s billing_subscriptions;
begin
  if new.accepted_at is null or old.accepted_at is not null then
    return null;
  end if;
  select * into s from billing_subscriptions
   where organization_id = new.organization_id and card_user = new.offered_by and unpaid_canceled_at is null and (status in ('scheduled', 'past_due') or (billing = 'monthly' and status = 'active'));
  if s.id is not null then
    insert into billing_emails (organization_id, kind, key, subscription_id, to_user)
    values (new.organization_id, 'host_card', new.id::text, s.id, new.offered_by)
    on conflict (organization_id, kind, key) do nothing;
  end if;
  return null;
end;
$$;
revoke execute on function public.billing_host_changed() from public, anon, authenticated;
drop trigger if exists billing_host_changed on public.account_host_handoffs;
create trigger billing_host_changed after update of accepted_at on public.account_host_handoffs
  for each row execute function public.billing_host_changed();

-- How many licenses the team uses, for "When it ends" in an email (the pages read account_plan as the person asking).
create or replace function public.billing_team(p_org uuid)
returns integer
language sql stable security definer set search_path = public
as $$
  select count(*)::int from public.org_team(p_org);
$$;
revoke execute on function public.billing_team(uuid) from public, anon, authenticated;
grant execute on function public.billing_team(uuid) to service_role;

-- 6. What Stripe tells us later ------------------------------------------------------------------------------------------
-- A refund in Stripe: ours (its id was in what we sent), or one given in Stripe's own pages, recorded once. Returns the
-- account, or null when the payment isn't one of ours.
create or replace function public.billing_refund_seen(p_payment_intent text, p_stripe_refund text, p_cents integer, p_refund uuid)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  p billing_payments;
  v_org uuid;
  v_amount integer;
  v_tax integer;
begin
  select organization_id into v_org from billing_payments where stripe_payment_intent_id = p_payment_intent;
  if v_org is null then
    return null;
  end if;
  perform 1 from organizations where id = v_org for update;
  if p_refund is not null and exists (select 1 from billing_refunds where id = p_refund) then
    perform public.billing_refund_done(p_refund, p_stripe_refund);
    return v_org;
  end if;
  if exists (select 1 from billing_refunds where stripe_refund_id = p_stripe_refund) or coalesce(p_cents, 0) <= 0 then
    return v_org;
  end if;
  select * into p from billing_payments where stripe_payment_intent_id = p_payment_intent for update;
  v_tax := round(p_cents::numeric * p.tax_cents / nullif(p.amount_cents + p.tax_cents, 0))::int;
  v_amount := greatest(1, p_cents - coalesce(v_tax, 0));
  insert into billing_refunds (organization_id, payment_id, amount_cents, tax_cents, rule, given_by, stripe_refund_id, refunded_at, status)
  values (v_org, p.id, v_amount, greatest(0, p_cents - v_amount), 'goodwill', 'owner', p_stripe_refund, public.billing_now(v_org), 'done');
  update billing_payments
     set refunded_cents = least(amount_cents + tax_cents, refunded_cents + p_cents),
         status = case when refunded_cents + p_cents >= amount_cents + tax_cents then 'refunded' else 'partly_refunded' end
   where id = p.id;
  return v_org;
end;
$$;
revoke execute on function public.billing_refund_seen(text, text, integer, uuid) from public, anon, authenticated;
grant execute on function public.billing_refund_seen(text, text, integer, uuid) to service_role;

-- Something for our team to look at, once per Stripe id. Returns the account, when the payment is one of ours.
create or replace function public.billing_alert(p_payment_intent text, p_kind text, p_stripe_id text, p_cents integer, p_answer_by timestamptz)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  p billing_payments;
begin
  select * into p from billing_payments where stripe_payment_intent_id = p_payment_intent;
  insert into billing_alerts (organization_id, payment_id, kind, stripe_id, amount_cents, answer_by)
  values (p.organization_id, p.id, p_kind, p_stripe_id, p_cents, p_answer_by)
  on conflict (stripe_id) do update set answer_by = coalesce(excluded.answer_by, billing_alerts.answer_by);
  return p.organization_id;
end;
$$;
revoke execute on function public.billing_alert(text, text, text, integer, timestamptz) from public, anon, authenticated;
grant execute on function public.billing_alert(text, text, text, integer, timestamptz) to service_role;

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
  -- Monthly ended here (a failed card's 14 days ran out, say) and Stripe charged anyway: all of it goes back (#19).
  if (s.status = 'ended' or s.unpaid_canceled_at is not null) and p_paid and pay.amount_cents > 0
     and coalesce(pay.covers_through, today) >= (coalesce(s.unpaid_canceled_at, s.ended_at) at time zone coalesce((select default_timezone from organizations where id = p_org), 'America/Chicago'))::date
     and not exists (select 1 from billing_refunds where payment_id = pay.id) then
    insert into billing_refunds (organization_id, payment_id, amount_cents, tax_cents, rule, given_by, refunded_at, status)
    values (p_org, pay.id, pay.amount_cents, pay.tax_cents, 'duplicate', 'automatic', v_now, 'due');
    update billing_payments set receipt_sent_at = coalesce(receipt_sent_at, v_now) where id = pay.id;
  end if;
  if s.status <> 'ended' and s.unpaid_canceled_at is null then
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

-- A saved card's year, paid after they canceled it in its 14 days: given back in full, the same as one that's over.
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
     or (o.subscription_id is not null and not exists (select 1 from billing_subscriptions where id = o.subscription_id and status <> 'ended' and unpaid_canceled_at is null))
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

-- Day 14, when they canceled in the meantime: it ends as canceled, so nobody hears that their card failed again.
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
             end_reason = case when s.unpaid_canceled_at is null then 'card_failed' else 'canceled' end,
             canceled_at = coalesce(s.unpaid_canceled_at, canceled_at), next_charge_on = null, updated_at = now()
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
revoke execute on function public.billing_monthly_charge(uuid, text, text, boolean, integer, integer, date, date, text, text, text, text) from public, anon, authenticated;
grant execute on function public.billing_monthly_charge(uuid, text, text, boolean, integer, integer, date, date, text, text, text, text) to service_role;

-- Unpaid invoices of something that ended here, or was canceled in its 14 days: nothing is owed for those days, so they're closed in Stripe.
create or replace function public.billing_voids_due(p_org uuid default null)
returns table (organization_id uuid, stripe_invoice_id text, since timestamptz)
language sql stable security definer set search_path = public
as $$
  select x.organization_id, x.stripe_invoice_id, x.since from (
    select p.organization_id, p.stripe_invoice_id, coalesce(s.unpaid_canceled_at, s.ended_at) as since from billing_payments p join billing_subscriptions s on s.id = p.subscription_id
     where p.status = 'failed' and (s.status = 'ended' or s.unpaid_canceled_at is not null)
    union
    select o.organization_id, o.stripe_invoice_id, coalesce(s.unpaid_canceled_at, s.ended_at) from billing_orders o join billing_subscriptions s on s.id = o.subscription_id
     where o.payment_id is null and (s.status = 'ended' or s.unpaid_canceled_at is not null)
  ) x where x.stripe_invoice_id is not null and (p_org is null or x.organization_id = p_org)
       and not exists (select 1 from billing_voided_invoices v where v.stripe_invoice_id = x.stripe_invoice_id);
$$;
revoke execute on function public.billing_voids_due(uuid) from public, anon, authenticated;
grant execute on function public.billing_voids_due(uuid) to service_role;

create or replace function public.billing_void_done(p_org uuid, p_stripe_invoice text)
returns void
language sql security definer set search_path = public
as $$
  insert into billing_voided_invoices (stripe_invoice_id, organization_id) values (p_stripe_invoice, p_org) on conflict do nothing;
  update billing_orders set status = 'failed', finished_at = now() where stripe_invoice_id = p_stripe_invoice and payment_id is null and status in ('open', 'processing');
$$;
revoke execute on function public.billing_void_done(uuid, text) from public, anon, authenticated;
grant execute on function public.billing_void_done(uuid, text) to service_role;

-- 7. The server's regular run, closing an account, and Admin -------------------------------------------------------------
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
  union select organization_id from billing_payments where receipt_sent_at is null and status = 'paid' and not qa_simulated
  -- Emails waiting to go, and reminders whose day is here.
  union select organization_id from billing_emails where sent_at is null
  union select r.organization_id from billing_reminders_due(null) r
  union select v.organization_id from billing_voids_due(null) v;
$$;
revoke execute on function public.billing_orgs_due() from public, anon, authenticated;
grant execute on function public.billing_orgs_due() to service_role;

-- Closing an account ends monthly at once (B11b). (From 20261218000000_account_activation.sql.)
create or replace function public.admin_close_account(p_org uuid, p_note text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  n integer;
begin
  if not public.is_platform_admin() then
    raise exception 'Only Field Command Events admins can close accounts.' using errcode = '42501';
  end if;
  update organizations set closed_at = now() where id = p_org and closed_at is null;
  if not found then
    raise exception 'That account is already closed, or doesn''t exist.' using errcode = 'P0001';
  end if;
  update events set status = 'draft' where organization_id = p_org and status = 'published';
  get diagnostics n = row_count;
  -- Nothing more is ever charged: what's set up next comes off, and monthly (or a first payment still to come) ends now.
  -- The server cancels it in Stripe, and keeps trying until Stripe confirms (billing_stops_due).
  perform public.billing_next_drop(p_org) where exists (select 1 from billing_next where organization_id = p_org and how <> 'paid');
  update billing_subscriptions
     set status = 'ended', ended_at = public.billing_now(p_org), end_reason = 'closed', next_charge_on = null, updated_at = now()
   where organization_id = p_org and (status in ('scheduled', 'past_due') or (billing = 'monthly' and status <> 'ended'));
  if found then
    perform public.billing_sync_org(p_org);
  end if;
  insert into admin_log (admin_id, action, organization_id, details)
  values (auth.uid(), 'account_closed', p_org,
          jsonb_build_object('note', nullif(trim(coalesce(p_note, '')), ''), 'unpublished', n));
end;
$$;
revoke execute on function public.admin_close_account(uuid, text) from public, anon;
grant execute on function public.admin_close_account(uuid, text) to authenticated;

-- The free period reminders say nothing is charged on its own: not for an account whose card is saved.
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
     -- A payment is set up: they get "Your charge is on" instead (billing_reminders_due).
     and not exists (select 1 from billing_subscriptions s where s.organization_id = o.id and s.status <> 'ended')
     and o.closed_at is null
     and o.suspended_at is null
     and (now() at time zone o.default_timezone)::date between o.free_until - 14 and o.free_until
     and not exists (select 1 from free_period_reminders r where r.organization_id = o.id and r.free_until = o.free_until);
$$;
revoke execute on function public.free_period_reminders_due() from public, anon, authenticated;
grant execute on function public.free_period_reminders_due() to service_role;

create or replace function public.campaign_reminders_due()
returns table (organization_id uuid, organization text, free_until date, campaign text, package_name text,
               host_email text, host_name text)
language sql stable security definer set search_path = public
as $$
  select o.id, o.name, o.free_until, c.short_name, t.name, p.email::text, coalesce(nullif(p.full_name, ''), p.email::text)
    from organizations o
    join campaigns c on c.key = o.campaign
    join plan_tiers t on t.code = o.package
    join organization_members m on m.organization_id = o.id and m.role = 'owner'
    join profiles p on p.id = m.user_id
   where o.subscription_status = 'comped' and o.free_until is not null
     -- On Free or Free Teacher there's nothing to lose when the free period ends (Engineer 2, built check).
     and o.package not in ('free', 'free_teacher')
     and o.campaign_reminder_sent_at is null and o.closed_at is null and o.suspended_at is null
     -- A payment is set up: they get "Your charge is on" instead (billing_reminders_due).
     and not exists (select 1 from billing_subscriptions s where s.organization_id = o.id and s.status <> 'ended')
     and (now() at time zone o.default_timezone)::date between (date_trunc('month', o.free_until) - interval '1 month')::date and o.free_until;
$$;
revoke execute on function public.campaign_reminders_due() from public, anon, authenticated;
grant execute on function public.campaign_reminders_due() to service_role;

-- Clearing a QA account's payments clears these too, and brings back publish dates its QA date had put ahead.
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
  delete from billing_emails where organization_id = p_org;
  delete from billing_card_links where organization_id = p_org;
  delete from billing_card_saves where organization_id = p_org;
  delete from billing_alerts where organization_id = p_org;
  delete from billing_voided_invoices where organization_id = p_org;
  update event_publishes set published_at = now() where organization_id = p_org and published_at > now();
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

-- What Admin's home shows about payments: what's still not done in Stripe after a day, what Stripe wants us to look at,
-- and accounts that stopped paying within 2 months, or after a failed card, with events still to come (#12, #19).
create or replace function public.billing_to_check()
returns table (kind text, organization_id uuid, organization text, since timestamptz, alert_id uuid, cents integer, answer_by timestamptz, events integer, last_event date)
language sql stable security definer set search_path = public
as $$
  select 'stop', o.id, o.name, s.ended_at, null::uuid, null::int, null::timestamptz, null::int, null::date
    from billing_subscriptions s join organizations o on o.id = s.organization_id
   where s.status = 'ended' and s.stripe_subscription_id is not null and s.stripe_stopped_at is null and s.updated_at < now() - interval '1 day'
  union all
  select 'refund', o.id, o.name, r.created_at, null, r.amount_cents + r.tax_cents, null, null, null
    from billing_refunds r join organizations o on o.id = r.organization_id where r.status = 'due' and r.created_at < now() - interval '1 day'
  union all
  select 'invoice', o.id, o.name, v.since, null, null, null, null, null
    from billing_voids_due(null) v join organizations o on o.id = v.organization_id where v.since < public.billing_now(o.id) - interval '1 day'
  union all
  select 'email', o.id, o.name, min(e.created_at), null, null, null, count(*)::int, null
    from billing_emails e join organizations o on o.id = e.organization_id where e.sent_at is null and e.created_at < now() - interval '1 day' group by o.id, o.name
  union all
  -- In a failed card's 14 days: the day they end.
  select 'card', o.id, o.name, s.failed_at, null, null, null, null, s.grace_until
    from billing_subscriptions s join organizations o on o.id = s.organization_id where s.status = 'past_due' and s.unpaid_canceled_at is null
  union all
  select a.kind, a.organization_id, o.name, a.created_at, a.id, a.amount_cents, a.answer_by, null, null
    from billing_alerts a left join organizations o on o.id = a.organization_id where a.resolved_at is null
  union all
  select case when s.end_reason = 'card_failed' then 'watch_card' else 'watch_canceled' end, o.id, o.name, coalesce(s.canceled_at, s.ended_at), null, null, null, ev.n, ev.last
    from billing_subscriptions s join organizations o on o.id = s.organization_id
    cross join lateral (select count(*)::int as n, max(e.ends_on) as last from events e
                         where e.organization_id = o.id and e.status = 'published' and e.ends_on >= public.billing_today(o.id)) ev
   where s.billing = 'monthly' and ev.n > 0 and o.closed_at is null
     and (s.end_reason = 'card_failed' or (s.canceled_at is not null and (s.canceled_at at time zone o.default_timezone)::date < (s.starts_on + interval '2 months')::date))
     -- Not when they came back.
     and not exists (select 1 from billing_subscriptions x where x.organization_id = o.id and x.status in ('scheduled', 'active', 'past_due'));
$$;
revoke execute on function public.billing_to_check() from public, anon, authenticated;
grant execute on function public.billing_to_check() to service_role;
