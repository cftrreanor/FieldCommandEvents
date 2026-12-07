-- =============================================================================
-- Sign-up offers: the /tmea page for TMEA 2027 (brief docs/design-briefs/2026-12-04-tmea-page.md, owner decisions
-- docs/design-decisions/2026-12-04-tmea-page.md, mock-up review docs/design-reviews/2026-12-04-tmea-mockups.md).
--
--   * campaigns: one row per sign-up offer (tmea-2027 to start). Its short name, page address, the offer's last day
--     (requests count through 11:59 PM Central that day, from the day the page goes live: there's no start date,
--     decision 11), the free-through date (can only move later), the booth, the convention's dates and city, a call
--     link (https only), the booster club overview PDF (private storage, served from a fixed address that redirects
--     to a short-lived link), and the packages in the offer (each one shown on the website). Only platform admins
--     read it; it changes only through admin_save_campaign() and admin_set_campaign_pdf(), logged in admin_log.
--   * campaign_page(): the page's one public read. The campaign's public fields, and only the packages in the offer
--     that are shown on the website, with yearly and monthly prices and licenses, working while /pricing is hidden.
--     Free's contents come along, so the page can say what Free includes (decision 12).
--   * Requests from the page are pipeline cards (pilot_requests), tagged with the campaign, the chosen package (or
--     none for "Not sure yet"), program(s), and role, stamped "in time" by the server's received time, with the
--     free-through date the page showed. Written only through submit_campaign_request() (the server's key), with its
--     own limits: 200 an hour from everyone, and one per email an hour (a second is the same request).
--   * The admin decides the offer on each request (admin_set_campaign_offer), gives an existing account the offer
--     (admin_give_campaign_offer, decision 9), or invites the person as a co-host on another account
--     (admin_invite_campaign_cohost). Invitations may start someone on Free with no free period (decision 12).
--   * The campaign goes request -> invitation -> account (host_invitations.campaign, organizations.campaign), only
--     for requests that get the offer.
--   * The owner gets a digest, not one email per request (claim_campaign_digest, then finish_campaign_digest once it's
--     sent): hourly while the offer is open, only when there are new requests, and daily after that (built check,
--     decision 14). Each request is marked when a digest that covered it went out, so none is skipped.
--   * Accounts still free on a paid package get one reminder a month before their free period ends
--     (campaign_reminders_due, through the daily job).
--   * pricing_page() now returns monthly prices (decision 3 reverses 2026-11-22 decision 1).
--   * "Licenses" replaces "team spots" in the database's messages (decision 3).
--   * Ready-made notes for TMEA requests, as email templates the owner can edit.
--
-- Safe to run twice.
-- =============================================================================

-- 1. The campaign record ---------------------------------------------------------------------------------------
create table if not exists public.campaigns (
  key                   text primary key check (key ~ '^[a-z0-9-]{2,40}$'),
  -- "TMEA 2027": the label on requests, accounts, and the page.
  short_name            text not null check (char_length(short_name) between 2 and 40 and short_name !~ '[\r\n]'),
  -- The page's address without the slash ("tmea").
  page_path             text not null unique check (page_path ~ '^[a-z0-9-]{2,40}$'),
  -- Requests count through 11:59 PM Central on this day.
  offer_ends_on         date not null,
  -- Accounts set up from requests that count are free through this day. Only ever moves later.
  free_through          date not null,
  convention_starts_on  date not null,
  convention_ends_on    date not null,
  city                  text not null check (char_length(city) between 2 and 60 and city !~ '[\r\n]'),
  booth                 text check (booth is null or (char_length(booth) between 1 and 10 and booth !~ '[\r\n]')),
  call_link             text check (call_link is null or (char_length(call_link) <= 500 and call_link ~ '^https://[^\s/]+\.[^\s]+$')),
  -- The booster club overview: a private file (campaign-files bucket), served through /<page>/booster-club-overview.pdf.
  pdf_path              text check (pdf_path is null or char_length(pdf_path) <= 300),
  pdf_file_name         text check (pdf_file_name is null or char_length(pdf_file_name) between 1 and 200),
  pdf_pages             int check (pdf_pages is null or pdf_pages between 1 and 500),
  pdf_bytes             int check (pdf_bytes is null or pdf_bytes between 1 and 10485760),
  pdf_uploaded_at       timestamptz,
  -- The packages in the offer (codes of packages shown on the website when saved).
  packages              text[] not null default '{}' check (cardinality(packages) <= 12),
  -- The owner's digest of new requests has covered requests up to this moment.
  digest_sent_through   timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  updated_by            uuid references auth.users (id) on delete set null,
  constraint campaigns_dates_check check (convention_ends_on >= convention_starts_on and free_through >= offer_ends_on),
  constraint campaigns_pdf_check check ((pdf_path is null) = (pdf_file_name is null) and (pdf_path is null) = (pdf_bytes is null))
);
alter table public.campaigns enable row level security;
revoke all on public.campaigns from public, anon, authenticated;
grant select on public.campaigns to authenticated;
grant select, insert, update, delete on public.campaigns to service_role;
drop policy if exists "campaigns: admins read" on public.campaigns;
create policy "campaigns: admins read" on public.campaigns for select to authenticated using (public.is_platform_admin());

-- TMEA 2027, as the owner asked (decisions 1, 2, 11). The packages start as the paid packages the website shows
-- among Volunteer Command, Event Command, and Competition Command (stored as district). A re-run keeps the owner's
-- changes.
insert into public.campaigns (key, short_name, page_path, offer_ends_on, free_through, convention_starts_on, convention_ends_on, city, packages)
values ('tmea-2027', 'TMEA 2027', 'tmea', date '2027-02-20', date '2027-07-31', date '2027-02-11', date '2027-02-13', 'San Antonio',
        coalesce((select array_agg(code order by sort, code) from public.plan_tiers
                   where code in ('volunteer', 'event', 'district') and kind = 'package' and retired_at is null and show_on_website), '{}'))
on conflict (key) do nothing;

-- The overview PDF: private, PDFs only, up to 10 MB. Uploaded straight from the admin's browser with a one-time
-- link the server makes; read only through the server's short-lived links.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('campaign-files', 'campaign-files', false, 10485760, array['application/pdf'])
on conflict (id) do nothing;

-- 2. Requests, invitations, and accounts carry the campaign ----------------------------------------------------
alter table public.pilot_requests
  add column if not exists campaign text references public.campaigns (key) on update cascade on delete set null,
  -- The package picked on the form; null with a campaign is "Not sure yet".
  add column if not exists plan_code text references public.plan_tiers (code) on update cascade on delete set null,
  add column if not exists programs text[] not null default '{}',
  add column if not exists program_role text,
  -- Received by 11:59 PM Central on the offer's last day (the server's clock).
  add column if not exists in_time boolean,
  -- The free-through date the page showed when it was sent (kept even if the campaign's date moves later).
  add column if not exists offer_free_through date,
  -- "I already have an account" on the form.
  add column if not exists says_has_account boolean not null default false,
  -- Where the visit came from ("Booth QR code", "Direct or bookmark").
  add column if not exists source text,
  -- The owner's call: 'gives' the offer, 'not' part of it, or 'cohost' (invited onto another account instead).
  add column if not exists offer_decision text,
  add column if not exists offer_decided_at timestamptz,
  add column if not exists offer_decided_by uuid references auth.users (id) on delete set null,
  add column if not exists cohost_organization_id uuid references public.organizations (id) on delete set null,
  -- The same email sent the form again within the hour: one card, counted here.
  add column if not exists times_sent int not null default 1,
  -- When an owner's digest that covered this request went out (null: not in a digest yet).
  add column if not exists campaign_digested_at timestamptz;
-- Roles: program director, booster lead, or other school staff (owner, built check, decision 13). Dropped and added
-- again so a re-run picks up a changed list.
alter table public.pilot_requests drop constraint if exists pilot_requests_campaign_fields_check;
alter table public.pilot_requests add constraint pilot_requests_campaign_fields_check
  check (programs <@ array['band', 'choir', 'orchestra', 'other']
         and cardinality(programs) <= 4
         and (program_role is null or program_role in ('director', 'booster', 'staff'))
         and (offer_decision is null or offer_decision in ('gives', 'not', 'cohost'))
         and (source is null or char_length(source) <= 60)
         and times_sent between 1 and 1000);
create index if not exists pilot_requests_campaign_idx on public.pilot_requests (campaign, created_at desc) where campaign is not null;
create index if not exists pilot_requests_campaign_digest_idx on public.pilot_requests (campaign) where campaign is not null and campaign_digested_at is null;

alter table public.host_invitations add column if not exists campaign text references public.campaigns (key) on update cascade on delete set null;
alter table public.organizations
  add column if not exists campaign text references public.campaigns (key) on update cascade on delete set null,
  -- The one reminder before a campaign account's free period ends (the daily job).
  add column if not exists campaign_reminder_sent_at timestamptz;

-- Invitations (and saved leads) may start someone on Free with no free period at all: status 'none', no date.
alter table public.host_invitations drop constraint if exists host_invitations_plan_check;
alter table public.host_invitations add constraint host_invitations_plan_check
  check ((plan_status is null and free_until is null)
         or (plan_status in ('comped', 'trialing') and free_until is not null)
         or (plan_status = 'none' and free_until is null));
alter table public.pilot_requests drop constraint if exists pilot_requests_planned_status_check;
alter table public.pilot_requests add constraint pilot_requests_planned_status_check
  check (planned_status is null or planned_status in ('comped', 'trialing', 'none'));

-- 3. The public read -------------------------------------------------------------------------------------------
-- The campaign's public fields and the packages in the offer that the website shows, for anyone (the page is built
-- once a minute for everyone). Null when there's no campaign at that address. Never the PDF's storage path, the
-- digest, or who changed what.
create or replace function public.campaign_page(p_path text)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  c campaigns;
begin
  select * into c from campaigns where page_path = lower(btrim(coalesce(p_path, '')));
  if c.key is null then
    return null;
  end if;
  return jsonb_build_object(
    'key', c.key,
    'short_name', c.short_name,
    'page_path', c.page_path,
    'offer_ends_on', c.offer_ends_on,
    'free_through', c.free_through,
    'convention_starts_on', c.convention_starts_on,
    'convention_ends_on', c.convention_ends_on,
    'city', c.city,
    'booth', c.booth,
    'call_link', c.call_link,
    'pdf', case when c.pdf_path is not null then jsonb_build_object('pages', c.pdf_pages, 'bytes', c.pdf_bytes) end,
    'pricing_live', coalesce((select pricing_page_live from site_settings where id), false),
    -- Today in Central time, so the page and the server agree on which day it is.
    'today', (now() at time zone 'America/Chicago')::date,
    'packages', coalesce((
      select jsonb_agg(jsonb_build_object(
               'code', t.code, 'name', t.name,
               'event_types', to_jsonb(t.event_types), 'one_at_a_time', to_jsonb(t.one_at_a_time),
               'weekly_hours', t.weekly_hours, 'max_team', t.max_team, 'event_staff', t.event_staff,
               'volunteer_history', t.volunteer_history,
               -- A price of 0 isn't a real price: it shows as "Ask us".
               'price_year_cents', nullif(t.price_year_cents, 0),
               'price_month_cents', nullif(t.price_month_cents, 0),
               'best_for', t.best_for, 'recommended', t.recommended, 'sort', t.sort)
             order by t.sort, t.code)
        from plan_tiers t
       where t.code = any (c.packages)
         and t.kind = 'package' and t.show_on_website and t.retired_at is null
         and t.code not in ('free', 'free_teacher') and cardinality(t.event_types) > 0), '[]'::jsonb),
    'free', (
      select jsonb_build_object(
               'code', t.code, 'name', t.name,
               'event_types', to_jsonb(t.event_types), 'one_at_a_time', to_jsonb(t.one_at_a_time),
               'weekly_hours', t.weekly_hours, 'max_team', t.max_team, 'event_staff', t.event_staff,
               'volunteer_history', t.volunteer_history)
        from plan_tiers t where t.code = 'free')
  );
end;
$$;
revoke execute on function public.campaign_page(text) from public;
grant execute on function public.campaign_page(text) to anon, authenticated, service_role;

-- pricing_page() (from 20270211000000_pricing_page.sql), now with monthly prices (decision 3). Still nothing until
-- the page is switched on, except an admin's preview; never the teacher monthly price, retired or hidden rows.
create or replace function public.pricing_page()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  live boolean := coalesce((select pricing_page_live from site_settings where id), false);
begin
  if not live and not public.is_platform_admin() then
    return null;
  end if;
  return jsonb_build_object(
    'live', live,
    'packages', coalesce((
      select jsonb_agg(jsonb_build_object(
               'code', t.code, 'name', t.name, 'kind', t.kind,
               'event_types', to_jsonb(t.event_types), 'one_at_a_time', to_jsonb(t.one_at_a_time),
               'weekly_hours', t.weekly_hours, 'max_team', t.max_team, 'event_staff', t.event_staff,
               'volunteer_history', t.volunteer_history,
               'price_year_cents', nullif(t.price_year_cents, 0),
               'price_month_cents', nullif(t.price_month_cents, 0),
               'teacher_rate', t.teacher_rate,
               'teacher_year_cents', case when t.teacher_rate then nullif(t.teacher_year_cents, 0) end,
               'best_for', t.best_for, 'recommended', t.recommended, 'sort', t.sort)
             order by t.sort, t.code)
        from plan_tiers t
       where t.kind = 'package' and t.show_on_website and t.retired_at is null
         and t.code not in ('free', 'free_teacher') and cardinality(t.event_types) > 0), '[]'::jsonb),
    'passes', coalesce((
      select jsonb_agg(jsonb_build_object(
               'code', t.code, 'name', t.name, 'kind', t.kind, 'event_type', t.event_types[1],
               'price_cents', nullif(t.price_cents, 0), 'sort', t.sort)
             order by t.sort, t.code)
        from plan_tiers t
       where t.kind = 'pass' and t.show_on_website), '[]'::jsonb),
    'free', coalesce((
      select jsonb_agg(jsonb_build_object(
               'code', t.code, 'name', t.name, 'kind', t.kind,
               'event_types', to_jsonb(t.event_types), 'one_at_a_time', to_jsonb(t.one_at_a_time),
               'weekly_hours', t.weekly_hours, 'max_team', t.max_team, 'event_staff', t.event_staff,
               'volunteer_history', t.volunteer_history, 'sort', t.sort)
             order by t.sort, t.code)
        from plan_tiers t
       where t.code in ('free', 'free_teacher') and t.retired_at is null), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.pricing_page() from public;
grant execute on function public.pricing_page() to anon, authenticated, service_role;

-- 4. Admin: the campaign's settings and its PDF ----------------------------------------------------------------
-- Saved together and logged with what changed. The free-through date can only move later ("so no one gets less
-- than they were told"); every package in the offer must be one the website shows.
create or replace function public.admin_save_campaign(
  p_key text,
  p_short_name text,
  p_offer_ends_on date,
  p_free_through date,
  p_convention_starts_on date,
  p_convention_ends_on date,
  p_city text,
  p_booth text,
  p_call_link text,
  p_packages text[],
  p_note text default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  before campaigns;
  v_name text := btrim(regexp_replace(coalesce(p_short_name, ''), '\s+', ' ', 'g'));
  v_city text := btrim(regexp_replace(coalesce(p_city, ''), '\s+', ' ', 'g'));
  v_booth text := nullif(btrim(coalesce(p_booth, '')), '');
  v_link text := nullif(btrim(coalesce(p_call_link, '')), '');
  v_packages text[];
  changes jsonb := '{}';
  after campaigns;
begin
  if not public.is_platform_admin() then
    raise exception 'Only Field Command Events admins can change sign-up offers' using errcode = '42501';
  end if;
  select * into before from campaigns where key = p_key for update;
  if before.key is null then
    raise exception 'That sign-up offer doesn''t exist' using errcode = 'P0001';
  end if;
  if char_length(v_name) not between 2 and 40 then
    raise exception 'Keep the short name to 2 to 40 characters' using errcode = 'P0001';
  end if;
  if p_offer_ends_on is null or p_free_through is null or p_convention_starts_on is null or p_convention_ends_on is null then
    raise exception 'Fill in every date' using errcode = 'P0001';
  end if;
  if p_convention_ends_on < p_convention_starts_on then
    raise exception 'The convention can''t end before it starts' using errcode = 'P0001';
  end if;
  if p_free_through < before.free_through then
    raise exception 'Free through can only move later, so no one gets less than they were told. It''s % now.',
      to_char(before.free_through, 'FMMonth FMDD, YYYY') using errcode = 'P0001';
  end if;
  if p_free_through < p_offer_ends_on then
    raise exception 'Free through can''t be before the offer''s last day' using errcode = 'P0001';
  end if;
  if char_length(v_city) not between 2 and 60 then
    raise exception 'Enter the convention''s city' using errcode = 'P0001';
  end if;
  if v_booth is not null and (char_length(v_booth) > 10 or v_booth ~ '[\r\n]') then
    raise exception 'Keep the booth number to 10 characters' using errcode = 'P0001';
  end if;
  if v_link is not null and (char_length(v_link) > 500 or v_link !~ '^https://[^\s/]+\.[^\s]+$') then
    raise exception 'The call link has to be a web address starting with https://' using errcode = 'P0001';
  end if;
  select coalesce(array_agg(distinct x), '{}') into v_packages from unnest(coalesce(p_packages, '{}')) x;
  if cardinality(v_packages) = 0 then
    raise exception 'Choose at least one package for the offer' using errcode = 'P0001';
  end if;
  if (select count(*) from plan_tiers
       where code = any (v_packages) and kind = 'package' and show_on_website and retired_at is null
         and code not in ('free', 'free_teacher') and cardinality(event_types) > 0) <> cardinality(v_packages) then
    raise exception 'Only packages shown on the website can be in the offer. Show it on the Packages page first.' using errcode = 'P0001';
  end if;
  -- In the website's order.
  select array_agg(code order by sort, code) into v_packages from plan_tiers where code = any (v_packages);

  update campaigns
     set short_name = v_name, offer_ends_on = p_offer_ends_on, free_through = p_free_through,
         convention_starts_on = p_convention_starts_on, convention_ends_on = p_convention_ends_on,
         city = v_city, booth = v_booth, call_link = v_link, packages = v_packages,
         updated_at = now(), updated_by = auth.uid()
   where key = p_key
  returning * into after;

  select coalesce(jsonb_object_agg(k, jsonb_build_object('from', b, 'to', a)), '{}') into changes
    from (values
      ('short_name', to_jsonb(before.short_name), to_jsonb(after.short_name)),
      ('offer_ends_on', to_jsonb(before.offer_ends_on), to_jsonb(after.offer_ends_on)),
      ('free_through', to_jsonb(before.free_through), to_jsonb(after.free_through)),
      ('convention_starts_on', to_jsonb(before.convention_starts_on), to_jsonb(after.convention_starts_on)),
      ('convention_ends_on', to_jsonb(before.convention_ends_on), to_jsonb(after.convention_ends_on)),
      ('city', to_jsonb(before.city), to_jsonb(after.city)),
      ('booth', to_jsonb(before.booth), to_jsonb(after.booth)),
      ('call_link', to_jsonb(before.call_link), to_jsonb(after.call_link)),
      ('packages', to_jsonb(before.packages), to_jsonb(after.packages))
    ) v(k, b, a)
   where b is distinct from a;
  if changes <> '{}' then
    insert into admin_log (admin_id, action, details)
    values (auth.uid(), 'campaign_changed', jsonb_build_object(
      'key', p_key, 'name', after.short_name, 'changes', changes, 'note', nullif(btrim(coalesce(p_note, '')), '')));
  end if;
end;
$$;
revoke execute on function public.admin_save_campaign(text, text, date, date, date, date, text, text, text, text[], text) from public, anon;
grant execute on function public.admin_save_campaign(text, text, date, date, date, date, text, text, text, text[], text) to authenticated;

-- The overview PDF, after the browser uploaded it (or null to remove it). Returns the old file's path, so the
-- server deletes it from storage. The path must be in the campaign's own folder.
create or replace function public.admin_set_campaign_pdf(p_key text, p_path text, p_file_name text, p_pages int, p_bytes int)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  before campaigns;
  v_name text := nullif(btrim(coalesce(p_file_name, '')), '');
begin
  if not public.is_platform_admin() then
    raise exception 'Only Field Command Events admins can change sign-up offers' using errcode = '42501';
  end if;
  select * into before from campaigns where key = p_key for update;
  if before.key is null then
    raise exception 'That sign-up offer doesn''t exist' using errcode = 'P0001';
  end if;
  if p_path is not null then
    if p_path !~ ('^' || p_key || '/[0-9a-f-]{36}\.pdf$') then
      raise exception 'That file isn''t in this offer''s folder' using errcode = 'P0001';
    end if;
    if v_name is null or char_length(v_name) > 200 then
      raise exception 'The file needs a name' using errcode = 'P0001';
    end if;
    if p_bytes is null or p_bytes not between 1 and 10485760 then
      raise exception 'The PDF has to be 10 MB or smaller' using errcode = 'P0001';
    end if;
    if p_pages is not null and p_pages not between 1 and 500 then
      raise exception 'That page count doesn''t look right' using errcode = 'P0001';
    end if;
  end if;
  update campaigns
     set pdf_path = p_path,
         pdf_file_name = case when p_path is not null then v_name end,
         pdf_pages = case when p_path is not null then p_pages end,
         pdf_bytes = case when p_path is not null then p_bytes end,
         pdf_uploaded_at = case when p_path is not null then now() end,
         updated_at = now(), updated_by = auth.uid()
   where key = p_key;
  if p_path is distinct from before.pdf_path then
    insert into admin_log (admin_id, action, details)
    values (auth.uid(), case when p_path is null then 'campaign_pdf_removed' else 'campaign_pdf_uploaded' end,
            jsonb_build_object('key', p_key, 'name', before.short_name, 'file', coalesce(v_name, before.pdf_file_name)));
  end if;
  return case when before.pdf_path is distinct from p_path then before.pdf_path end;
end;
$$;
revoke execute on function public.admin_set_campaign_pdf(text, text, text, int, int) from public, anon;
grant execute on function public.admin_set_campaign_pdf(text, text, text, int, int) to authenticated;

-- 5. Requests from the page ------------------------------------------------------------------------------------
-- The only way in (the server action checks the bot traps first, and calls this with the server's key). Returns
-- {"id", "status", "in_time", "received_on", "free_through", "digest"}:
--   'saved'      a new card.
--   'duplicate'  the same email sent it in the last hour (a double tap, a retry after a dropped connection, or a fix):
--                the same card, counted (times_sent), with the newest package, programs, role, phone, and "I already
--                have an account" (never "in time": that stays as first received). Nothing new is emailed.
--   'busy'       200 came in from everyone in the last hour: nothing saved; the person is asked to email us.
-- "in_time": received by 11:59 PM Central on the offer's last day, by the server's clock (decision 2). "free_through":
-- the date the page showed (saved with the card; never later than the campaign's own date).
create or replace function public.submit_campaign_request(
  p_campaign text,
  p_name text,
  p_email text,
  p_school text,
  p_phone text,
  p_programs text[],
  p_role text,
  p_plan_code text,
  p_says_has_account boolean,
  p_free_through_shown date,
  p_source text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  c campaigns;
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_school text := btrim(regexp_replace(coalesce(p_school, ''), '\s+', ' ', 'g'));
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
  v_programs text[];
  v_plan text := nullif(btrim(coalesce(p_plan_code, '')), '');
  v_source text := nullif(left(btrim(coalesce(p_source, '')), 60), '');
  today date := (now() at time zone 'America/Chicago')::date;
  v_in_time boolean;
  v_free date;
  existing pilot_requests;
  new_id uuid;
begin
  select * into c from campaigns where key = p_campaign;
  if c.key is null then
    raise exception 'That sign-up offer doesn''t exist' using errcode = 'P0001';
  end if;
  if char_length(v_name) not between 2 and 200 then
    raise exception 'Enter your name' using errcode = 'P0001';
  end if;
  if char_length(v_email) > 254 or v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    raise exception 'Enter an email like name@school.org' using errcode = 'P0001';
  end if;
  if char_length(v_school) not between 2 and 200 then
    raise exception 'Enter your school' using errcode = 'P0001';
  end if;
  if v_phone is not null and char_length(v_phone) > 30 then
    raise exception 'That phone number is too long' using errcode = 'P0001';
  end if;
  select coalesce(array_agg(distinct x order by x), '{}') into v_programs from unnest(coalesce(p_programs, '{}')) x;
  if cardinality(v_programs) = 0 or not v_programs <@ array['band', 'choir', 'orchestra', 'other'] then
    raise exception 'Choose a program' using errcode = 'P0001';
  end if;
  if coalesce(p_role, '') not in ('director', 'booster', 'staff') then
    raise exception 'Choose your role' using errcode = 'P0001';
  end if;
  if v_plan is not null and not exists (
       select 1 from plan_tiers
        where code = v_plan and code = any (c.packages) and kind = 'package' and show_on_website and retired_at is null) then
    raise exception 'That package isn''t in the offer. Choose another, or "Not sure yet".' using errcode = 'P0001';
  end if;
  v_in_time := today <= c.offer_ends_on;
  -- The date the page showed; the campaign's own date when it wasn't sent or doesn't fit.
  v_free := case when p_free_through_shown between c.offer_ends_on and c.free_through then p_free_through_shown else c.free_through end;

  -- One at a time, so two sends at once can't both slip under the limits or make two cards.
  perform pg_advisory_xact_lock(hashtext('campaign_requests:' || c.key));
  select * into existing from pilot_requests
   where campaign = c.key and lower(email) = v_email and created_at > now() - interval '1 hour'
   order by created_at desc limit 1;
  if existing.id is not null then
    update pilot_requests
       set times_sent = least(times_sent + 1, 1000),
           plan_code = v_plan, programs = v_programs, program_role = p_role, phone = coalesce(v_phone, phone),
           says_has_account = coalesce(p_says_has_account, false)
     where id = existing.id;
    return jsonb_build_object('id', existing.id, 'status', 'duplicate', 'in_time', existing.in_time,
                              'received_on', (existing.created_at at time zone 'America/Chicago')::date,
                              'free_through', existing.offer_free_through);
  end if;
  if (select count(*) from pilot_requests where campaign = c.key and created_at > now() - interval '1 hour') >= 200 then
    return jsonb_build_object('id', null, 'status', 'busy');
  end if;

  insert into pilot_requests (name, email, phone, organization, notes, status, campaign, plan_code, programs, program_role,
                              in_time, offer_free_through, says_has_account, source)
  values (v_name, v_email, v_phone, v_school, null, 'new', c.key, v_plan, v_programs, p_role,
          v_in_time, v_free, coalesce(p_says_has_account, false), v_source)
  returning id into new_id;
  return jsonb_build_object('id', new_id, 'status', 'saved', 'in_time', v_in_time, 'received_on', today, 'free_through', v_free);
end;
$$;
revoke execute on function public.submit_campaign_request(text, text, text, text, text, text[], text, text, boolean, date, text) from public, anon, authenticated;
grant execute on function public.submit_campaign_request(text, text, text, text, text, text[], text, text, boolean, date, text) to service_role;

-- The owner's digest (decision 14, built check): the campaign's requests that no digest has covered yet. While the
-- offer is open (through its last day, Central), at most once an hour; after that, once a day; `p_force` skips the
-- wait. Nothing is returned when there's nothing new. It holds the same lock as submit_campaign_request(), so a
-- request being saved is either in this digest or the next, and it marks the moment it sent (digest_sent_through) so
-- two senders at once can't both send. Requests are marked covered only once the email went out
-- (finish_campaign_digest); a failed send frees the wait, so the next try sends them.
drop function if exists public.claim_campaign_digest(text, boolean);
create or replace function public.claim_campaign_digest(p_key text, p_force boolean default false)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  c campaigns;
  rows jsonb;
  wait interval;
begin
  perform pg_advisory_xact_lock(hashtext('campaign_requests:' || p_key));
  select * into c from campaigns where key = p_key for update;
  if c.key is null then
    return '[]'::jsonb;
  end if;
  wait := case when (now() at time zone 'America/Chicago')::date <= c.offer_ends_on then interval '1 hour' else interval '23 hours' end;
  if not coalesce(p_force, false) and c.digest_sent_through is not null and c.digest_sent_through > now() - wait then
    return '[]'::jsonb;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', r.id, 'name', r.name, 'email', r.email, 'school', r.organization, 'programs', to_jsonb(r.programs),
           'role', r.program_role, 'plan_code', r.plan_code, 'in_time', r.in_time, 'says_has_account', r.says_has_account,
           'source', r.source, 'created_at', r.created_at) order by r.created_at), '[]')
    into rows
    from pilot_requests r
   where r.campaign = c.key and r.campaign_digested_at is null;
  if jsonb_array_length(rows) > 0 then
    update campaigns set digest_sent_through = now() where key = c.key;
  end if;
  return rows;
end;
$$;
revoke execute on function public.claim_campaign_digest(text, boolean) from public, anon, authenticated;
grant execute on function public.claim_campaign_digest(text, boolean) to service_role;

-- After the digest: marks the requests it covered when it went out, or frees the wait when it didn't.
create or replace function public.finish_campaign_digest(p_key text, p_ids uuid[], p_sent boolean)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if coalesce(p_sent, false) then
    update pilot_requests set campaign_digested_at = now()
     where campaign = p_key and id = any (coalesce(p_ids, '{}')) and campaign_digested_at is null;
  else
    update campaigns set digest_sent_through = null where key = p_key;
  end if;
end;
$$;
revoke execute on function public.finish_campaign_digest(text, uuid[], boolean) from public, anon, authenticated;
grant execute on function public.finish_campaign_digest(text, uuid[], boolean) to service_role;


-- 6. Admin actions on a request --------------------------------------------------------------------------------
-- "Gives the offer" / "Doesn't get the offer" (decision 12). Logged.
create or replace function public.admin_set_campaign_offer(p_request uuid, p_gives boolean, p_note text default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  r pilot_requests;
  v text := case when p_gives then 'gives' else 'not' end;
begin
  if not public.is_platform_admin() then
    raise exception 'Only Field Command Events admins can decide the offer' using errcode = '42501';
  end if;
  select * into r from pilot_requests where id = p_request for update;
  if r.id is null or r.campaign is null then
    raise exception 'That request isn''t from a sign-up offer' using errcode = 'P0001';
  end if;
  if r.offer_decision is not distinct from v then
    return;
  end if;
  update pilot_requests set offer_decision = v, offer_decided_at = now(), offer_decided_by = auth.uid(),
                            cohost_organization_id = null
   where id = p_request;
  -- An invitation waiting to be used follows the decision (Engineer 9, built check): "Don't give the offer" takes the
  -- campaign off it, so the account isn't labeled or reminded as part of the offer.
  if not p_gives then
    update host_invitations set campaign = null where pilot_request_id = p_request and used_at is null and campaign is not null;
  end if;
  insert into admin_log (admin_id, action, details)
  values (auth.uid(), case when p_gives then 'campaign_offer_given' else 'campaign_offer_not_given' end, jsonb_build_object(
    'request', p_request, 'email', r.email, 'campaign', r.campaign, 'note', nullif(btrim(coalesce(p_note, '')), '')));
end;
$$;
revoke execute on function public.admin_set_campaign_offer(uuid, boolean, text) from public, anon;
grant execute on function public.admin_set_campaign_offer(uuid, boolean, text) to authenticated;

-- People who already have an account also get the offer (decision 9): the account goes free through the date the
-- request was shown, on the package they picked (built check, Engineer 2), labeled with the campaign. The picked
-- package replaces Free, Free Teacher, or a smaller package; a bigger one stays. "Not sure yet" needs the admin to
-- choose (p_package). Never shortens a later free period; a paid account is changed on its account page instead.
drop function if exists public.admin_give_campaign_offer(uuid, uuid);
create or replace function public.admin_give_campaign_offer(p_request uuid, p_org uuid, p_package text default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  r pilot_requests;
  o organizations;
  v_until date;
  v_pkg plan_tiers;
  v_now plan_tiers;
begin
  if not public.is_platform_admin() then
    raise exception 'Only Field Command Events admins can decide the offer' using errcode = '42501';
  end if;
  select * into r from pilot_requests where id = p_request for update;
  if r.id is null or r.campaign is null then
    raise exception 'That request isn''t from a sign-up offer' using errcode = 'P0001';
  end if;
  select * into o from organizations where id = p_org for update;
  if o.id is null then
    raise exception 'That account wasn''t found' using errcode = 'P0001';
  end if;
  if o.subscription_status in ('active', 'past_due') then
    raise exception '% pays for its package. Change its plan on its account page.', o.name using errcode = 'P0001';
  end if;
  -- The package: what they picked, or the admin's choice for "Not sure yet". Only a package in the offer.
  select * into v_pkg from plan_tiers
   where code = coalesce(nullif(btrim(coalesce(p_package, '')), ''), r.plan_code)
     and kind = 'package' and code not in ('free', 'free_teacher');
  if v_pkg.code is null then
    raise exception 'Choose a package to give' using errcode = 'P0001';
  end if;
  select * into v_now from plan_tiers where code = o.package;
  v_until := coalesce(r.offer_free_through, (select free_through from campaigns where key = r.campaign));
  if o.subscription_status in ('comped', 'trialing') and o.free_until >= v_until then
    v_until := o.free_until;
  end if;
  perform public.apply_plan(p_org, 'comped', v_until, 'From the ' || (select short_name from campaigns where key = r.campaign) || ' offer', auth.uid());
  if v_now.code is null or v_now.code in ('free', 'free_teacher') or v_now.sort < v_pkg.sort then
    perform public.apply_package(p_org, v_pkg.code, coalesce(o.rate, 'standard'),
                                 'From the ' || (select short_name from campaigns where key = r.campaign) || ' offer', 'admin', auth.uid());
  end if;
  update organizations set campaign = r.campaign, campaign_reminder_sent_at = null where id = p_org;
  update pilot_requests
     set offer_decision = 'gives', offer_decided_at = now(), offer_decided_by = auth.uid(), cohost_organization_id = null,
         organization_id = p_org,
         status = case when status in ('new', 'contacted', 'invited', 'declined') then 'set_up' else status end
   where id = p_request;
  insert into admin_log (admin_id, action, organization_id, details)
  values (auth.uid(), 'campaign_offer_given', p_org, jsonb_build_object(
    'request', p_request, 'email', r.email, 'campaign', r.campaign, 'free_until', v_until, 'existing_account', true,
    'package', (select package from organizations where id = p_org)));
end;
$$;
revoke execute on function public.admin_give_campaign_offer(uuid, uuid, text) from public, anon;
grant execute on function public.admin_give_campaign_offer(uuid, uuid, text) to authenticated;

-- "Add as a co-host on [account]" (decision 12): a co-host invitation to that account for the person who asked
-- (it uses one of the account's licenses, as any invitation does). Returns the invitation's id; the server emails
-- it. The request is marked and moves to Invited.
create or replace function public.admin_invite_campaign_cohost(p_request uuid, p_org uuid)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  r pilot_requests;
  o organizations;
  inv_id uuid;
begin
  if not public.is_platform_admin() then
    raise exception 'Only Field Command Events admins can add co-hosts this way' using errcode = '42501';
  end if;
  select * into r from pilot_requests where id = p_request for update;
  if r.id is null or r.campaign is null then
    raise exception 'That request isn''t from a sign-up offer' using errcode = 'P0001';
  end if;
  select * into o from organizations where id = p_org;
  if o.id is null or o.closed_at is not null or o.suspended_at is not null then
    raise exception 'That account can''t take co-hosts right now' using errcode = 'P0001';
  end if;
  if exists (select 1 from organization_members m join profiles p on p.id = m.user_id
              where m.organization_id = p_org and lower(p.email::text) = lower(r.email)) then
    raise exception '% is already on that account''s team', r.email using errcode = 'P0001';
  end if;
  begin
    insert into invitations (organization_id, event_id, email, role, as_host, invited_by)
    values (p_org, null, lower(r.email), null, true, auth.uid())
    returning id into inv_id;
  exception when unique_violation then
    raise exception '% already has an invitation to that account waiting', r.email using errcode = 'P0001';
  end;
  update pilot_requests
     set offer_decision = 'cohost', offer_decided_at = now(), offer_decided_by = auth.uid(), cohost_organization_id = p_org,
         status = case when status in ('new', 'contacted', 'declined') then 'invited' else status end
   where id = p_request;
  insert into admin_log (admin_id, action, organization_id, details)
  values (auth.uid(), 'campaign_cohost_invited', p_org, jsonb_build_object(
    'request', p_request, 'email', r.email, 'campaign', r.campaign, 'invitation', inv_id));
  return inv_id;
end;
$$;
revoke execute on function public.admin_invite_campaign_cohost(uuid, uuid) from public, anon;
grant execute on function public.admin_invite_campaign_cohost(uuid, uuid) to authenticated;

-- 7. Invitations: Free with no free period, and the campaign carried along -------------------------------------
-- admin_invite_host (from 20261224000000_invitation_plan.sql): status 'none' (Free, no free period) is allowed, and
-- the request's campaign goes on the invitation when the request gets the offer.
create or replace function public.admin_invite_host(
  p_email text,
  p_pilot_request uuid default null,
  p_package text default null,
  p_plan_status public.subscription_status default null,
  p_free_until date default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  addr citext := lower(trim(coalesce(p_email, '')));
  v_campaign text;
begin
  if not public.is_platform_admin() then
    raise exception 'Only FieldCommand admins can invite hosts.' using errcode = '42501';
  end if;
  if addr !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Please enter a valid email address.' using errcode = 'P0001';
  end if;
  if p_plan_status is not null and not (p_plan_status in ('comped', 'trialing') and p_free_until is not null)
     and p_plan_status <> 'none' then
    raise exception 'Pick a free period or trial, and its last free day.' using errcode = 'P0001';
  end if;
  -- No free period at all is only for the Free packages (Engineer 9, built check).
  if p_plan_status = 'none' and coalesce(p_package, '') not in ('free', 'free_teacher') then
    raise exception 'With no free period, pick Free or Free Teacher. A paid package needs a free period or trial.' using errcode = 'P0001';
  end if;
  -- The campaign goes on only when the request gets the offer: decided "gives", or not decided and sent in time
  -- (Engineer 1); never a co-host or "doesn't get it" request. Only a free period (comped) carries it: a trial is
  -- a different deal (Engineer 9).
  if p_pilot_request is not null then
    select campaign into v_campaign from pilot_requests
     where id = p_pilot_request and campaign is not null
       and (offer_decision = 'gives' or (offer_decision is null and in_time))
       and p_plan_status = 'comped';
  end if;
  insert into host_invitations (email, pilot_request_id, invited_by, package, plan_status, free_until, campaign)
  values (addr, p_pilot_request, auth.uid(), p_package, p_plan_status,
          case when p_plan_status in ('comped', 'trialing') then p_free_until end, v_campaign)
  on conflict (email) do update
    set pilot_request_id = coalesce(excluded.pilot_request_id, host_invitations.pilot_request_id),
        invited_by = excluded.invited_by,
        invited_at = now(),
        expires_at = now() + interval '30 days',
        used_at = null,
        organization_id = null,
        package = coalesce(excluded.package, host_invitations.package),
        plan_status = coalesce(excluded.plan_status, host_invitations.plan_status),
        free_until = case when excluded.plan_status is not null then excluded.free_until else host_invitations.free_until end,
        campaign = case when excluded.plan_status is not null then excluded.campaign else host_invitations.campaign end;
  if p_pilot_request is not null then
    update pilot_requests set status = 'invited'
     where id = p_pilot_request and status in ('new', 'contacted', 'declined');
  end if;
  insert into admin_log (admin_id, action, details)
  values (auth.uid(), 'invite_host', jsonb_build_object(
    'email', addr::text, 'pilot_request', p_pilot_request,
    'package', p_package, 'plan_status', p_plan_status, 'free_until', p_free_until, 'campaign', v_campaign));
end;
$$;
revoke execute on function public.admin_invite_host(text, uuid, text, public.subscription_status, date) from public, anon;
grant execute on function public.admin_invite_host(text, uuid, text, public.subscription_status, date) to authenticated;

-- admin_send_host_invitation (from 20261225000000_invite_host_panel.sql): the same, with 'none' allowed.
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
  if p_package is null or p_plan_status is null or (p_plan_status <> 'none' and p_free_until is null) then
    raise exception 'Pick a package, a free period or trial, and its last free day.' using errcode = 'P0001';
  end if;
  if p_plan_status = 'none' and p_package not in ('free', 'free_teacher') then
    raise exception 'With no free period, pick Free or Free Teacher. A paid package needs a free period or trial.' using errcode = 'P0001';
  end if;

  if req is not null then
    if not exists (select 1 from pilot_requests where id = req) then
      raise exception 'That pilot request wasn''t found.' using errcode = 'P0001';
    end if;
  else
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
  return req;
end;
$$;
revoke execute on function public.admin_send_host_invitation(text, text, text, text, text, public.subscription_status, date, uuid) from public, anon;
grant execute on function public.admin_send_host_invitation(text, text, text, text, text, public.subscription_status, date, uuid) to authenticated;

-- admin_save_host_lead (from 20261226000000_host_leads.sql): 'none' allowed (Free, no free period).
create or replace function public.admin_save_host_lead(
  p_email text,
  p_name text,
  p_organization text,
  p_phone text,
  p_package text,
  p_plan_status public.subscription_status,
  p_free_until date,
  p_template uuid,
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
  v_until date := case when p_plan_status in ('comped', 'trialing') then p_free_until end;
begin
  if not public.is_platform_admin() then
    raise exception 'Only FieldCommand admins can add leads.' using errcode = '42501';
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
  if p_package is not null and not exists (select 1 from plan_tiers where code = p_package and kind = 'package') then
    raise exception 'Pick a package.' using errcode = 'P0001';
  end if;
  if p_plan_status is not null and p_plan_status <> 'none'
     and (p_plan_status not in ('comped', 'trialing') or p_free_until is null) then
    raise exception 'Pick a free period or trial, and its last free day.' using errcode = 'P0001';
  end if;
  if p_plan_status = 'none' and coalesce(p_package, '') not in ('free', 'free_teacher') then
    raise exception 'With no free period, pick Free or Free Teacher. A paid package needs a free period or trial.' using errcode = 'P0001';
  end if;

  if req is not null then
    if not exists (select 1 from pilot_requests where id = req) then
      raise exception 'That pilot request wasn''t found.' using errcode = 'P0001';
    end if;
  else
    select id into req from pilot_requests
     where lower(email) = addr::text and status in ('new', 'contacted', 'invited', 'declined')
     order by created_at desc limit 1;
  end if;

  if req is null then
    insert into pilot_requests (name, email, organization, phone, notes, status,
                                planned_package, planned_status, planned_free_until, planned_template)
    values (v_name, addr::text, coalesce(v_org, v_name), v_phone, 'Added by an admin.', 'new',
            p_package, p_plan_status, v_until, p_template)
    returning id into req;
  else
    update pilot_requests
       set name = v_name,
           organization = coalesce(v_org, organization),
           phone = coalesce(v_phone, phone),
           planned_package = p_package,
           planned_status = p_plan_status,
           planned_free_until = v_until,
           planned_template = p_template
     where id = req;
  end if;

  insert into admin_log (admin_id, action, details)
  values (auth.uid(), 'lead_saved', jsonb_build_object('email', addr::text, 'pilot_request', req,
          'package', p_package, 'plan_status', p_plan_status, 'free_until', p_free_until));
  return req;
end;
$$;
revoke execute on function public.admin_save_host_lead(text, text, text, text, text, public.subscription_status, date, uuid, uuid) from public, anon;
grant execute on function public.admin_save_host_lead(text, text, text, text, text, public.subscription_status, date, uuid, uuid) to authenticated;

-- apply_invitation_plan (from 20270127000000_package_create_retire.sql): the invitation's campaign goes on the new
-- account (the TMEA label in admin, the package screen's words, and the reminder).
create or replace function public.apply_invitation_plan(p_org uuid, inv public.host_invitations)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if inv.plan_status is not null then
    perform public.apply_plan(p_org, inv.plan_status, inv.free_until, 'Set from host invitation', inv.invited_by);
  end if;
  if inv.package is not null then
    perform set_config('app.invitation_package', 'on', true);
    perform public.apply_package(p_org, inv.package, (select rate from organizations where id = p_org),
                                 'Set from host invitation', 'admin', inv.invited_by);
    perform set_config('app.invitation_package', 'off', true);
  end if;
  if inv.campaign is not null then
    update organizations set campaign = inv.campaign where id = p_org;
  end if;
  update pilot_requests r
     set organization = left(coalesce(nullif(trim(o.school), ''), o.name), 200)
    from organizations o
   where o.id = p_org and r.id = inv.pilot_request_id and r.organization = r.name;
end;
$$;
revoke execute on function public.apply_invitation_plan(uuid, public.host_invitations) from public, anon, authenticated;

-- 8. The reminder before a campaign account's free period ends ------------------------------------------------
-- Accounts from a campaign, still free on a paid package, whose reminder hasn't gone out, from the first day of the month before
-- their last free day (June 1 for July 31). One per account: the daily job marks each one sent
-- (mark_campaign_reminder_sent). Other free-period reminders skip accounts with a campaign, so nobody gets two.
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
     and (now() at time zone o.default_timezone)::date between (date_trunc('month', o.free_until) - interval '1 month')::date and o.free_until;
$$;
revoke execute on function public.campaign_reminders_due() from public, anon, authenticated;
grant execute on function public.campaign_reminders_due() to service_role;

create or replace function public.mark_campaign_reminder_sent(p_org uuid)
returns void
language sql security definer set search_path = public
as $$
  update organizations set campaign_reminder_sent_at = now() where id = p_org and campaign_reminder_sent_at is null;
$$;
revoke execute on function public.mark_campaign_reminder_sent(uuid) from public, anon, authenticated;
grant execute on function public.mark_campaign_reminder_sent(uuid) to service_role;

-- 9. "Licenses" replaces "team spots" in the database's messages (decision 3) ----------------------------------
-- team_add_reason (from 20270211000000_pricing_page.sql). The message still starts "Your team is full" (the app
-- and undo_team_removals look for it).
create or replace function public.team_add_reason(p_org uuid, p_user uuid, p_email text, p_staff boolean)
returns text
language plpgsql stable security definer set search_path = public
as $$
declare
  tier plan_tiers := public.package_tier(p_org);
  addr text := lower(coalesce(p_email, (select email::text from profiles where id = p_user), ''));
  bigger text;
  staff_plan text;
begin
  if tier.code is null or addr like '%@demo.fieldcommandevents.com' then
    return null;
  end if;
  if p_staff and not tier.event_staff then
    staff_plan := public.upgrade_for(null, 'event_staff');
    return format('Your %s package doesn''t include Volunteer Leads and Coordinators. %s', tier.name,
                  coalesce(staff_plan || ' includes them. See your package on the Account page.', 'Write to us about a package that does.'));
  end if;
  -- Already using a license (on the team, or invited): adding them again doesn't use another.
  if addr <> '' and addr in (select public.org_team(p_org)) then
    return null;
  end if;
  if tier.max_team is not null and (select count(*) from public.org_team(p_org)) >= tier.max_team then
    select name into bigger from plan_tiers
     where kind = 'package' and show_on_website and retired_at is null and code not in ('free', 'free_teacher')
       and (max_team is null or max_team > tier.max_team)
     order by sort, code limit 1;
    return format('Your team is full: your %s package includes %s %s, and an invitation uses one as soon as it''s sent. Remove someone or cancel an invitation to free a license%s',
                  tier.name, tier.max_team, case when tier.max_team = 1 then 'license' else 'licenses' end,
                  coalesce(', or move to ' || bigger || ' for more licenses.', ', or write to us about a package with more licenses.'));
  end if;
  return null;
end;
$$;

-- admin_update_package (from 20270211000000_pricing_page.sql), with "Licenses" in its message.
create or replace function public.admin_update_package(
  p_code text,
  p_event_types text[],
  p_one_at_a_time text[],
  p_max_team integer,
  p_event_staff boolean,
  p_volunteer_history boolean,
  p_note text default null,
  p_weekly_hours boolean default null
)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  before plan_tiers;
  known text[] := (select array_agg(t::text) from unnest(enum_range(null::public.event_type)) t);
begin
  if not public.is_platform_admin() then
    raise exception 'Only Field Command Events admins can change packages' using errcode = '42501';
  end if;
  select * into before from plan_tiers where code = p_code and kind = 'package' for update;
  if before.code is null then
    raise exception 'That package doesn''t exist' using errcode = 'P0001';
  end if;
  if not (coalesce(p_event_types, '{}') <@ known) or not (coalesce(p_one_at_a_time, '{}') <@ coalesce(p_event_types, '{}')) then
    raise exception 'Those event types don''t add up' using errcode = 'P0001';
  end if;
  if p_max_team is not null and (p_max_team < 1 or p_max_team > 10000) then
    raise exception 'Licenses must be at least 1, or unlimited' using errcode = 'P0001';
  end if;
  if cardinality(coalesce(p_event_types, '{}')) = 0 and cardinality(before.event_types) > 0 and before.show_on_website
     and before.retired_at is null and before.code not in ('free', 'free_teacher')
     and coalesce((select pricing_page_live from site_settings where id), false)
     and public.pricing_card_count() <= 1 then
    raise exception '% is the last package on the live pricing page, so it needs at least one kind of event. Show another package first, or switch the page off',
      before.name using errcode = 'P0001';
  end if;

  update plan_tiers
     set event_types = (select coalesce(array_agg(t order by array_position(known, t)), '{}') from unnest(p_event_types) t),
         one_at_a_time = (select coalesce(array_agg(t order by array_position(known, t)), '{}') from unnest(p_one_at_a_time) t),
         weekly_hours = coalesce(p_weekly_hours, before.weekly_hours),
         max_team = p_max_team,
         event_staff = p_event_staff,
         volunteer_history = p_volunteer_history
   where code = p_code;

  if p_volunteer_history and not before.volunteer_history then
    perform set_config('app.package_change', 'on', true);
    update organizations set had_volunteer_tracking = true where package = p_code and not had_volunteer_tracking;
    perform set_config('app.package_change', 'off', true);
  end if;

  insert into admin_log (admin_id, action, details)
  values (auth.uid(), 'package_edited', jsonb_build_object(
    'code', p_code,
    'from', jsonb_build_object('event_types', before.event_types, 'one_at_a_time', before.one_at_a_time, 'weekly_hours', before.weekly_hours,
                               'max_team', before.max_team, 'event_staff', before.event_staff, 'volunteer_history', before.volunteer_history),
    'to', (select jsonb_build_object('event_types', event_types, 'one_at_a_time', one_at_a_time, 'weekly_hours', weekly_hours,
                                     'max_team', max_team, 'event_staff', event_staff, 'volunteer_history', volunteer_history)
             from plan_tiers where code = p_code),
    'note', nullif(trim(coalesce(p_note, '')), '')));
end;
$$;
revoke execute on function public.admin_update_package(text, text[], text[], integer, boolean, boolean, text, boolean) from public, anon;
grant execute on function public.admin_update_package(text, text[], text[], integer, boolean, boolean, text, boolean) to authenticated;

-- undo_team_removals (from 20270128000100_event_cohosts.sql), with "license" in its message.
CREATE OR REPLACE FUNCTION public.undo_team_removals(p_ids uuid[])
 RETURNS TABLE(removal_id uuid, user_id uuid, full_name text, role text, event_id uuid, event_name text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  r team_removals;
  n int;
  who uuid;
  reason text;
  jobs uuid[];
  senders uuid[];
begin
  if auth.uid() is null then
    raise exception 'Please sign in first' using errcode = '42501';
  end if;
  -- Locked, so a second Undo (another tab, a double tap) finds nothing.
  perform 1 from team_removals t where t.id = any (p_ids) for update;
  select count(*) into n from team_removals t where t.id = any (p_ids);
  if n = 0 or n <> (select count(distinct x) from unnest(p_ids) x) then
    raise exception 'That can''t be undone anymore. They may be back already: refresh My team to see.' using errcode = 'P0001';
  end if;

  -- One Undo puts back one person (its emails name them).
  if (select count(distinct t.user_id) from team_removals t where t.id = any (p_ids)) > 1 then
    raise exception 'Undo one person at a time.' using errcode = 'P0001';
  end if;

  -- Every rule, for every removal, before anything changes (all or nothing).
  for r in select * from team_removals t where t.id = any (p_ids) loop
    if r.removed_by is distinct from auth.uid() or r.removed_by = r.user_id then
      raise exception 'Only the person who removed them can undo it.' using errcode = '42501';
    end if;
    if r.removed_at < now() - interval '10 minutes' then
      raise exception 'The 10 minutes to undo are up. To bring % back, use Invite again under Removed or left recently.', r.full_name
        using errcode = 'P0001';
    end if;
    if not coalesce(case r.role when 'co_host' then public.is_org_owner(r.organization_id)
                                when 'section_lead' then public.can_manage_volunteers(r.event_id)
                                else public.is_event_admin(r.event_id) end, false) then
      raise exception 'You can''t undo that anymore: your own role has changed.' using errcode = '42501';
    end if;
    if not exists (select 1 from profiles p where p.id = r.user_id) then
      raise exception '% can''t be put back: their account was deleted.', r.full_name using errcode = 'P0001';
    end if;
    if exists (select 1 from invitations i
                where i.organization_id = r.organization_id and lower(i.email::text) = lower(r.email)
                  and i.accepted_at is null and i.expires_at > now()
                  and ((r.role = 'co_host' and (r.event_id is null or r.was_every) and i.as_host) or ((r.role <> 'co_host' or (r.event_id is not null and not r.was_every)) and i.event_id = r.event_id and i.role::text = r.role))) then
      raise exception '% has been invited again. Cancel that invitation to undo, or let them accept it.', r.full_name using errcode = 'P0001';
    end if;
  end loop;

  -- The license limit, once per person (holding another role means no new license).
  for who in select distinct t.user_id from team_removals t where t.id = any (p_ids) loop
    select public.team_add_reason(t.organization_id, who, null, bool_or(t.role <> 'co_host')) into reason
      from team_removals t where t.id = any (p_ids) and t.user_id = who group by t.organization_id;
    if reason is not null then
      raise exception '%', case when reason like 'Your team is full%'
        then 'Your team filled up after you removed them, so Undo can''t put them back. Cancel an invitation to free a license first.'
        else reason end using errcode = 'P0001';
    end if;
  end loop;

  -- Put them back. Adding them clears the removal (and what it noted), so the jobs and
  -- senders are read first.
  for r in select * from team_removals t where t.id = any (p_ids) order by (t.role = 'co_host') desc loop
    select coalesce(array_agg(j.station_id), '{}') into jobs from team_removal_jobs j where j.removal_id = r.id;
    select coalesce(array_agg(s.event_id), '{}') into senders from team_removal_senders s where s.removal_id = r.id;
    if r.role = 'co_host' and (r.event_id is null or r.was_every) then
      insert into organization_members (organization_id, user_id, role) values (r.organization_id, r.user_id, 'admin')
      on conflict do nothing;
      update event_email_settings s set sender_id = r.user_id where s.event_id = any (senders) and s.sender_id is null;
    else
      insert into event_staff (event_id, user_id, role) values (r.event_id, r.user_id, r.role::public.event_staff_role)
      on conflict do nothing;
    end if;
    insert into station_leads (station_id, user_id, event_id)
    select st.id, r.user_id, st.event_id from stations st where st.id = any (jobs)
    on conflict do nothing;
    removal_id := r.id;
    user_id := r.user_id;
    full_name := coalesce(nullif(r.full_name, ''), r.email);
    role := r.role;
    event_id := r.event_id;
    event_name := (select e.name from events e where e.id = r.event_id);
    return next;
  end loop;
end;
$function$;

-- 10. Ready-made notes for requests from a sign-up offer ----------------------------------------------------------
-- Email templates the owner can edit (Admin, Email templates), named so the request page offers them. Added once:
-- a template already there under the same name is left as the owner wrote it.
insert into public.email_templates (name, subject, body)
select v.name, v.subject, v.body
  from (values
    ('TMEA 2027 welcome',
     'Your account is ready',
     E'Hi {{first_name}},\n\nThanks for stopping by our booth at TMEA 2027. Your account is ready on {{plan}}, free through {{free_until}}.\n\nTap the button to set up your account and create your first event. There''s no password to remember: the button signs you in.\n\n[[Set up my account|{{login_url}}]]\n\nAfter {{free_until}}, your account moves to the Free package unless you choose a package. Your published events stay live, and you''re never charged unless you choose one.\n\nQuestions? Reply to this email, and a real person replies within a day.\n\n{{my_name}}'),
    ('TMEA 2027: not part of the offer',
     'About your request from TMEA 2027',
     E'Hi {{first_name}},\n\nThanks for your request. The TMEA 2027 offer is for one account per school program, and we found that your program already has one, so this request isn''t part of the offer.\n\nWe''d still like to help. Reply to this email, and we''ll set you up on the account your program already has, or help you choose a package.\n\n{{my_name}}'),
    ('TMEA 2027: added as a co-host',
     'You''re invited to your program''s account',
     E'Hi {{first_name}},\n\nThanks for stopping by at TMEA 2027. Your program already had a request, so instead of a second account, we''ve invited you as a co-host on the account it already has. Look for the invitation email and tap its button to join.\n\nThe offer applies to that account, so nothing changes for you.\n\nQuestions? Reply to this email, and a real person replies within a day.\n\n{{my_name}}'),
    ('TMEA 2027: you already have an account',
     'Your account and the TMEA 2027 offer',
     E'Hi {{first_name}},\n\nThanks for asking at TMEA 2027. You already have an account with us, so there''s nothing new to set up. We''ve moved your free period to {{free_until}}, the same as the TMEA 2027 offer.\n\n[[See your package|{{account_url}}]]\n\nQuestions? Reply to this email, and a real person replies within a day.\n\n{{my_name}}')
  ) v(name, subject, body)
 where not exists (select 1 from public.email_templates t where t.name = v.name);
