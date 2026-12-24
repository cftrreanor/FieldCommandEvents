-- =============================================================================
-- Spin to win at the TMEA booth, part 1 (brief docs/design-briefs/2026-12-24-tmea-spin-and-prize-page.md): the spin
-- page, the personal prize page, the official rules, and the prizes, hours, and poll download in admin.
--
--   * booth_days: when the wheel is open each day, and when that day's drawing is (Central Time). campaigns gets the
--     drawing's on/off switch and how many Event Day Kits there are.
--   * booth_prizes and booth_prize_days: what's on the wheels (adults, students, or both from one supply) and how many
--     each day. What's left is always worked out from the spins (booth_left), never stored, so it can't drift.
--   * booth_entrants, booth_spins, booth_entries: one row per adult (by email), one spin per email a day with a claim
--     code, and their drawing entries. A visitor's prize page opens only with its long random token. Only the server's
--     key reads or writes them.
--   * Students stay anonymous: booth_student_spins holds a random number the page made up, the day, and the prize, and
--     booth_student_poll only counts how often each mix of answers was given. Neither has a time, and nothing ties a
--     spin to its answers.
--   * booth_spin() and booth_student_spin() pick the prize, lower the stock, and save the person in one locked step.
--     The odds follow what's left. The page makes up the spin's id, so sending again after a dropped connection
--     returns the same prize.
--   * Booth leads are pipeline cards (pilot_requests) with booth_campaign set, not `campaign`: spinning isn't asking
--     for the sign-up offer, so they're never in the offer's counts, digest, or free period. When someone from the
--     booth does ask for the offer, their booth card becomes the request (submit_campaign_request).
--   * purge_booth(): spins, codes, entries, and prize pages go 90 days after the convention. The cards stay.
--
-- Safe to run twice.
-- =============================================================================

-- 1. Hours, the drawing, and the prizes ------------------------------------------------------------------------
alter table public.campaigns
  add column if not exists drawing_on boolean not null default true,
  add column if not exists drawing_kits int not null default 0;
alter table public.campaigns drop constraint if exists campaigns_drawing_kits_check;
alter table public.campaigns add constraint campaigns_drawing_kits_check check (drawing_kits between 0 and 100);

create table if not exists public.booth_days (
  campaign    text not null references public.campaigns (key) on update cascade on delete cascade,
  day         date not null,
  opens_at    time not null,
  closes_at   time not null,
  drawing_at  time not null,
  primary key (campaign, day),
  constraint booth_days_order_check check (opens_at < closes_at and drawing_at >= opens_at and drawing_at <= closes_at)
);
insert into public.booth_days (campaign, day, opens_at, closes_at, drawing_at)
select v.* from (values
  ('tmea-2027', date '2027-02-11', time '09:00', time '17:00', time '15:00'),
  ('tmea-2027', date '2027-02-12', time '09:00', time '18:00', time '15:00'),
  ('tmea-2027', date '2027-02-13', time '09:00', time '13:00', time '11:30')) v
 where exists (select 1 from public.campaigns where key = 'tmea-2027')
on conflict (campaign, day) do nothing;

create table if not exists public.booth_prizes (
  id          uuid primary key default gen_random_uuid(),
  campaign    text not null references public.campaigns (key) on update cascade on delete cascade,
  name        text not null check (char_length(name) between 2 and 24 and name !~ '[\r\n]'),
  audience    text not null check (audience in ('adults', 'students', 'both')),
  removed_at  timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists booth_prizes_campaign_idx on public.booth_prizes (campaign);

create table if not exists public.booth_prize_days (
  prize_id  uuid not null references public.booth_prizes (id) on delete cascade,
  day       date not null,
  -- Under 0 only when an admin takes away prizes that came back from the day before.
  amount    int not null check (amount between -999 and 999),
  primary key (prize_id, day)
);

-- 2. Adults: the person, their spins, and their entries --------------------------------------------------------
create table if not exists public.booth_entrants (
  id               uuid primary key default gen_random_uuid(),
  campaign         text not null references public.campaigns (key) on update cascade on delete cascade,
  email            text not null check (char_length(email) between 3 and 254 and email = lower(email)),
  name             text not null check (char_length(name) between 2 and 200),
  school           text not null check (char_length(school) between 2 and 200),
  role             text not null check (role in ('director', 'assistant', 'administrator', 'booster', 'other')),
  role_other       text check (role_other is null or char_length(role_other) between 1 and 80),
  poll             text check (poll is null or poll in ('waits', 'schedule', 'warmup', 'food')),
  poll_day         date,
  request_id       uuid references public.pilot_requests (id) on delete set null,
  -- Opens their prize page: 64 random characters.
  token            text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') check (char_length(token) = 64),
  created_at       timestamptz not null default now(),
  -- The email with their link: owed, then sent, with a few tries.
  email_owed_at    timestamptz,
  email_tried_at   timestamptz,
  email_sent_at    timestamptz,
  email_tries      int not null default 0,
  email_failed     boolean not null default false,
  resends          int not null default 0,
  resends_day      date,
  unique (campaign, email)
);

create table if not exists public.booth_spins (
  -- Made by the visitor's page, so sending again is the same spin.
  id            uuid primary key,
  entrant_id    uuid not null references public.booth_entrants (id) on delete cascade,
  campaign      text not null references public.campaigns (key) on update cascade on delete cascade,
  day           date not null,
  prize_id      uuid not null references public.booth_prizes (id),
  code          text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  created_at    timestamptz not null default now(),
  picked_up_at  timestamptz,
  -- The page that sent this spin may open the prize page: the email was new, or it held the page's token already.
  own_page      boolean not null default false,
  unique (entrant_id, day)
);
create index if not exists booth_spins_prize_idx on public.booth_spins (prize_id, day);

create table if not exists public.booth_entries (
  entrant_id  uuid not null references public.booth_entrants (id) on delete cascade,
  kind        text not null check (kind in ('form', 'news', 'event', 'call')),
  amount      int not null check (amount between 1 and 5),
  created_at  timestamptz not null default now(),
  primary key (entrant_id, kind)
);

-- 3. Students: counts only -------------------------------------------------------------------------------------
create table if not exists public.booth_student_spins (
  -- A random number their page made up, so sending again is the same spin. It says nothing about who they are.
  id        uuid primary key,
  campaign  text not null references public.campaigns (key) on update cascade on delete cascade,
  day       date not null,
  -- Null: the student wheel was empty.
  prize_id  uuid references public.booth_prizes (id)
);
create index if not exists booth_student_spins_prize_idx on public.booth_student_spins (prize_id, day);

create table if not exists public.booth_student_poll (
  campaign  text not null references public.campaigns (key) on update cascade on delete cascade,
  -- '' is "didn't answer".
  level     text not null default '' check (level in ('', 'high', 'undergrad', 'grad')),
  part      text not null default '' check (part in ('', 'flute', 'clarinet', 'saxophone', 'oboe', 'bassoon', 'trumpet', 'horn', 'trombone', 'euphonium', 'tuba', 'percussion', 'strings', 'voice', 'other')),
  poll      text not null default '' check (poll in ('', 'waits', 'schedule', 'warmup', 'food')),
  answers   int not null default 0 check (answers >= 0),
  primary key (campaign, level, part, poll)
);

do $$
declare t text;
begin
  foreach t in array array['booth_days', 'booth_prizes', 'booth_prize_days', 'booth_entrants', 'booth_spins', 'booth_entries',
                           'booth_student_spins', 'booth_student_poll'] loop
    -- No policies: nobody signed in or out reads these directly. The functions below and the server's key do.
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;

-- 4. Pipeline cards from the booth -----------------------------------------------------------------------------
alter table public.pilot_requests
  add column if not exists booth_campaign text references public.campaigns (key) on update cascade on delete set null,
  -- The booth made this card, and they haven't asked for an account or the offer.
  add column if not exists booth_only boolean not null default false,
  add column if not exists booth_at timestamptz,
  add column if not exists booth_role text,
  add column if not exists booth_role_other text,
  add column if not exists booth_poll text,
  -- They checked "Send me news and tips". The only people who may get marketing email.
  add column if not exists news_opt_in_at timestamptz;
alter table public.pilot_requests drop constraint if exists pilot_requests_booth_check;
alter table public.pilot_requests add constraint pilot_requests_booth_check
  check ((booth_role is null or booth_role in ('director', 'assistant', 'administrator', 'booster', 'other'))
         and (booth_role_other is null or char_length(booth_role_other) <= 80)
         and (booth_poll is null or booth_poll in ('waits', 'schedule', 'warmup', 'food')));
create index if not exists pilot_requests_booth_idx on public.pilot_requests (booth_campaign) where booth_campaign is not null;

-- 5. What day it is at the booth, and what's left --------------------------------------------------------------
-- open: the wheel is open. early: it opens later today, or the convention hasn't started. evening: closed, and it
-- opens again another day. over: no more days. off: no hours set. src/lib/booth.ts works it out the same way.
create or replace function public.booth_moment(p_campaign text, p_at timestamptz default now())
returns jsonb
language sql stable security definer set search_path = public
as $$
  with t as (select (p_at at time zone 'America/Chicago') as local),
  days as (
    select d.* from booth_days d join campaigns c on c.key = d.campaign
     where d.campaign = p_campaign and d.day between c.convention_starts_on and c.convention_ends_on),
  today as (select d.* from days d, t where d.day = t.local::date),
  nxt as (select d.* from days d, t where d.day + d.opens_at > t.local order by d.day limit 1),
  cur as (select x.* from today x, t where t.local::time >= x.opens_at and t.local::time < x.closes_at)
  select jsonb_build_object(
    'state', case
      when not exists (select 1 from days) then 'off'
      when exists (select 1 from cur) then 'open'
      when not exists (select 1 from nxt) then 'over'
      when (select day from nxt) = (select local::date from t) or (select local::date from t) < (select min(day) from days) then 'early'
      else 'evening' end,
    'today', (select local::date from t),
    -- The day the wheel is on now, or the next one it opens, or the last one there was.
    'day', coalesce((select day from cur), (select day from nxt), (select max(day) from days)));
$$;
revoke execute on function public.booth_moment(text, timestamptz) from public, anon, authenticated;
grant execute on function public.booth_moment(text, timestamptz) to service_role;

-- Prizes won the day before and never picked up go back on the wheel once that day has closed.
create or replace function public.booth_came_back(p_prize uuid, p_day date, p_at timestamptz default now())
returns int
language sql stable security definer set search_path = public
as $$
  select count(*)::int
    from booth_prizes p
    join lateral (select d.day, d.closes_at from booth_days d where d.campaign = p.campaign and d.day < p_day order by d.day desc limit 1) prev on true
    join booth_spins s on s.prize_id = p.id and s.day = prev.day and s.picked_up_at is null
   where p.id = p_prize and (p_at at time zone 'America/Chicago') >= prev.day + prev.closes_at;
$$;
-- How many of a prize are left on a day: that day's amount, plus what was won the day before and never picked up (once
-- that day has closed), less what's been won that day.
create or replace function public.booth_left(p_prize uuid, p_day date, p_at timestamptz default now())
returns int
language sql stable security definer set search_path = public
as $$
  select greatest(0,
    coalesce((select amount from booth_prize_days where prize_id = p_prize and day = p_day), 0)
    + public.booth_came_back(p_prize, p_day, p_at)
    - (select count(*) from booth_spins where prize_id = p_prize and day = p_day)
    - (select count(*) from booth_student_spins where prize_id = p_prize and day = p_day))::int;
$$;
revoke execute on function public.booth_left(uuid, date, timestamptz) from public, anon, authenticated;
revoke execute on function public.booth_came_back(uuid, date, timestamptz) from public, anon, authenticated;
grant execute on function public.booth_left(uuid, date, timestamptz) to service_role;
grant execute on function public.booth_came_back(uuid, date, timestamptz) to service_role;

-- Picks a prize for one spin: each one's chance is how many are left. Null when that wheel is empty. Only called with
-- the booth's lock held.
create or replace function public.booth_pick(p_campaign text, p_day date, p_students boolean)
returns uuid
language sql volatile security definer set search_path = public
as $$
  with stock as (
    select p.id, public.booth_left(p.id, p_day) as n
      from booth_prizes p
     where p.campaign = p_campaign and p.removed_at is null
       and p.audience in ('both', case when p_students then 'students' else 'adults' end)),
  line as (select id, sum(n) over (order by id) as upto from stock where n > 0),
  -- One roll for the whole pick (a roll inside the filter would be a new one for each prize).
  roll as materialized (select random() * coalesce((select max(upto) from line), 0) as r)
  select l.id from line l, roll where l.upto > roll.r order by l.upto limit 1;
$$;
revoke execute on function public.booth_pick(text, date, boolean) from public, anon, authenticated;
grant execute on function public.booth_pick(text, date, boolean) to service_role;

-- The day the wheel takes a spin for: today while it's open, and for 5 minutes after closing, so a spin sent just
-- before closing on slow Wi-Fi still counts. Null: closed.
create or replace function public.booth_spin_day(p_campaign text, p_at timestamptz default now())
returns date
language sql stable security definer set search_path = public
as $$
  select d.day from booth_days d join campaigns c on c.key = d.campaign,
         lateral (select p_at at time zone 'America/Chicago' as local) t
   where d.campaign = p_campaign and d.day between c.convention_starts_on and c.convention_ends_on
     and t.local >= d.day + d.opens_at and t.local < d.day + d.closes_at + interval '5 minutes'
   limit 1;
$$;
revoke execute on function public.booth_spin_day(text, timestamptz) from public, anon, authenticated;
grant execute on function public.booth_spin_day(text, timestamptz) to service_role;

-- 6. The public read -------------------------------------------------------------------------------------------
-- What the spin page and the rules need: hours, the booth, and the names on each wheel. No amounts, and no people.
create or replace function public.booth_page(p_path text)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  c campaigns;
  m jsonb;
  d date;
begin
  select * into c from campaigns where page_path = lower(btrim(coalesce(p_path, '')));
  if c.key is null then
    return null;
  end if;
  m := public.booth_moment(c.key);
  d := (m ->> 'day')::date;
  return jsonb_build_object(
    'key', c.key, 'short_name', c.short_name, 'city', c.city, 'booth', c.booth, 'drawing_on', c.drawing_on,
    'offer_ends_on', c.offer_ends_on, 'now', now(),
    'days', coalesce((select jsonb_agg(jsonb_build_object('day', x.day, 'opens', to_char(x.opens_at, 'HH24:MI'),
                                                          'closes', to_char(x.closes_at, 'HH24:MI'), 'drawing', to_char(x.drawing_at, 'HH24:MI')) order by x.day)
                        from booth_days x where x.campaign = c.key and x.day between c.convention_starts_on and c.convention_ends_on), '[]'),
    'adults', coalesce((select jsonb_agg(p.name order by p.created_at, p.id) from booth_prizes p
                         where p.campaign = c.key and p.removed_at is null and p.audience in ('adults', 'both') and public.booth_left(p.id, d) > 0), '[]'),
    'students', coalesce((select jsonb_agg(p.name order by p.created_at, p.id) from booth_prizes p
                           where p.campaign = c.key and p.removed_at is null and p.audience in ('students', 'both') and public.booth_left(p.id, d) > 0), '[]'));
end;
$$;
revoke execute on function public.booth_page(text) from public;
grant execute on function public.booth_page(text) to anon, authenticated, service_role;

-- 7. A spin ----------------------------------------------------------------------------------------------------
-- A spin that already went through, by the random id its page made: lets a retry skip the bot check.
create or replace function public.booth_spin_done(p_campaign text, p_spin uuid)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object('status', 'won', 'token', case when s.own_page then e.token end, 'code', s.code, 'day', s.day, 'prize', p.name, 'entrant', e.id)
    from booth_spins s join booth_entrants e on e.id = s.entrant_id join booth_prizes p on p.id = s.prize_id
   where s.id = p_spin and s.campaign = p_campaign;
$$;
revoke execute on function public.booth_spin_done(text, uuid) from public, anon, authenticated;
grant execute on function public.booth_spin_done(text, uuid) to service_role;

-- An adult's spin. Typing an email doesn't prove it's yours, so the prize page's token comes back only for an email that's
-- new here, or to a page that sends the token it already has (p_token); anyone else gets the prize and its code, and the
-- link goes to the email. Statuses: won, out (no prizes left; still a lead and in the drawing),
-- again (this email spun today), closed, busy.
create or replace function public.booth_spin(
  p_campaign text, p_spin uuid, p_name text, p_email text, p_school text, p_role text, p_role_other text,
  p_news boolean, p_poll text, p_source text default null, p_token text default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  c campaigns;
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_school text := btrim(regexp_replace(coalesce(p_school, ''), '\s+', ' ', 'g'));
  v_other text := nullif(left(btrim(regexp_replace(coalesce(p_role_other, ''), '\s+', ' ', 'g')), 80), '');
  v_poll text := nullif(btrim(coalesce(p_poll, '')), '');
  v_source text := nullif(left(btrim(coalesce(p_source, '')), 60), '');
  v_day date;
  who booth_entrants;
  card uuid;
  prize uuid;
  bytes bytea;
  letters constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  own boolean;
begin
  select * into c from campaigns where key = p_campaign;
  if c.key is null or p_spin is null then
    raise exception 'That page isn''t available' using errcode = 'P0001';
  end if;
  -- One at a time: the stock, the one spin a day, and the card can't be raced.
  perform pg_advisory_xact_lock(hashtext('booth:' || c.key));

  -- The same spin again (a retry after the connection dropped): the same answer.
  select e.* into who from booth_spins s join booth_entrants e on e.id = s.entrant_id where s.id = p_spin and s.campaign = c.key;
  if who.id is not null then
    return public.booth_spin_done(c.key, p_spin);
  end if;

  if char_length(v_name) not between 2 and 200 then
    raise exception 'Enter your name' using errcode = 'P0001';
  end if;
  if char_length(v_email) > 254 or v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    raise exception 'Check the email address' using errcode = 'P0001';
  end if;
  if char_length(v_school) not between 2 and 200 then
    raise exception 'Enter your school or program' using errcode = 'P0001';
  end if;
  if coalesce(p_role, '') not in ('director', 'assistant', 'administrator', 'booster', 'other') then
    raise exception 'Choose what you do' using errcode = 'P0001';
  end if;
  if p_role = 'other' and v_other is null then
    raise exception 'Tell us what you do' using errcode = 'P0001';
  end if;
  if p_role <> 'other' then
    v_other := null;
  end if;
  if v_poll is not null and v_poll not in ('waits', 'schedule', 'warmup', 'food') then
    v_poll := null;
  end if;

  v_day := public.booth_spin_day(c.key);
  if v_day is null then
    return jsonb_build_object('status', 'closed');
  end if;

  select * into who from booth_entrants where campaign = c.key and email = v_email for update;
  if who.id is not null and exists (select 1 from booth_spins where entrant_id = who.id and day = v_day) then
    -- Their link goes to that email again, at most three times a day and 10 minutes apart.
    if (who.email_sent_at is null or who.email_sent_at < now() - interval '10 minutes')
       and (who.resends_day is distinct from v_day or who.resends < 3) then
      update booth_entrants
         set email_owed_at = now(), email_tries = 0, email_failed = false,
             resends = case when resends_day = v_day then resends + 1 else 1 end, resends_day = v_day
       where id = who.id;
      return jsonb_build_object('status', 'again', 'resent', true, 'own', who.token is not distinct from p_token, 'entrant', who.id);
    end if;
    return jsonb_build_object('status', 'again', 'resent', false, 'own', who.token is not distinct from p_token, 'entrant', who.id);
  end if;

  -- The booth's own cap, far above a busy hour: past it something is wrong, and the server's alert says so.
  if who.id is null and (select count(*) from booth_entrants where campaign = c.key and created_at > now() - interval '1 hour') >= 600 then
    return jsonb_build_object('status', 'busy');
  end if;

  -- Their pipeline card: the newest one with this email, or a new one. What's on a card already stays: a typed email
  -- doesn't prove who's typing.
  select id into card from pilot_requests where lower(email) = v_email order by created_at desc limit 1;
  if card is null then
    insert into pilot_requests (name, email, organization, status, source, booth_campaign, booth_only, booth_at, booth_role, booth_role_other, booth_poll, news_opt_in_at)
    values (v_name, v_email, v_school, 'new', v_source, c.key, true, now(), p_role, v_other, v_poll, case when p_news then now() end)
    returning id into card;
  else
    update pilot_requests
       set booth_campaign = c.key, booth_at = coalesce(booth_at, now()), booth_role = coalesce(booth_role, p_role),
           booth_role_other = coalesce(booth_role_other, case when booth_role is null then v_other end), booth_poll = coalesce(booth_poll, v_poll),
           news_opt_in_at = coalesce(news_opt_in_at, case when p_news then now() end)
     where id = card;
  end if;

  own := who.id is null or who.token = p_token;
  if who.id is null then
    insert into booth_entrants (campaign, email, name, school, role, role_other, poll, poll_day, request_id)
    values (c.key, v_email, v_name, v_school, p_role, v_other, v_poll, case when v_poll is not null then v_day end, card)
    returning * into who;
  elsif who.poll is null and v_poll is not null then
    update booth_entrants set poll = v_poll, poll_day = v_day where id = who.id;
  end if;
  insert into booth_entries (entrant_id, kind, amount) values (who.id, 'form', 1) on conflict do nothing;
  if p_news then
    insert into booth_entries (entrant_id, kind, amount) values (who.id, 'news', 1) on conflict do nothing;
  end if;

  prize := public.booth_pick(c.key, v_day, false);
  if prize is null then
    -- Nothing left to win: no spin is used, so they can spin if more prizes come out today. The email goes once.
    if who.email_owed_at is null or (who.email_owed_at at time zone 'America/Chicago')::date < v_day then
      update booth_entrants set email_owed_at = now(), email_tries = 0, email_failed = false where id = who.id;
    end if;
    return jsonb_build_object('status', 'out', 'token', case when own then who.token end, 'entrant', who.id);
  end if;

  loop
    bytes := uuid_send(gen_random_uuid());
    select string_agg(substr(letters, get_byte(bytes, i) % 32 + 1, 1), '' order by i) into v_code from generate_series(0, 5) i;
    exit when not exists (select 1 from booth_spins where code = v_code);
  end loop;
  insert into booth_spins (id, entrant_id, campaign, day, prize_id, code, own_page) values (p_spin, who.id, c.key, v_day, prize, v_code, coalesce(own, false));
  update booth_entrants set email_owed_at = now(), email_tries = 0, email_failed = false where id = who.id;
  return public.booth_spin_done(c.key, p_spin);
end;
$$;
revoke execute on function public.booth_spin(text, uuid, text, text, text, text, text, boolean, text, text, text) from public, anon, authenticated;
grant execute on function public.booth_spin(text, uuid, text, text, text, text, text, boolean, text, text, text) to service_role;

-- A student's spin: the answers are counted, and only the day and the prize are kept. No name, email, school, device,
-- address, or time.
create or replace function public.booth_student_spin(p_campaign text, p_spin uuid, p_level text, p_part text, p_poll text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  c campaigns;
  v_day date;
  had booth_student_spins;
  prize uuid;
  v_level text := coalesce(p_level, '');
  v_part text := coalesce(p_part, '');
  v_poll text := coalesce(p_poll, '');
begin
  select * into c from campaigns where key = p_campaign;
  if c.key is null or p_spin is null then
    raise exception 'That page isn''t available' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtext('booth:' || c.key));
  select * into had from booth_student_spins where id = p_spin and campaign = c.key;
  if had.id is null then
    v_day := public.booth_spin_day(c.key);
    if v_day is null then
      return jsonb_build_object('status', 'closed');
    end if;
    if (select count(*) from booth_student_spins where campaign = c.key and day = v_day) >= 4000 then
      return jsonb_build_object('status', 'busy');
    end if;
    -- An answer that isn't on the list is left out, never saved as typed.
    if v_level not in ('high', 'undergrad', 'grad') then v_level := ''; end if;
    if v_part not in ('flute', 'clarinet', 'saxophone', 'oboe', 'bassoon', 'trumpet', 'horn', 'trombone', 'euphonium', 'tuba', 'percussion', 'strings', 'voice', 'other') then v_part := ''; end if;
    if v_poll not in ('waits', 'schedule', 'warmup', 'food') then v_poll := ''; end if;
    if v_level || v_part || v_poll <> '' then
      insert into booth_student_poll as t (campaign, level, part, poll, answers) values (c.key, v_level, v_part, v_poll, 1)
      on conflict (campaign, level, part, poll) do update set answers = t.answers + 1;
    end if;
    prize := public.booth_pick(c.key, v_day, true);
    insert into booth_student_spins (id, campaign, day, prize_id) values (p_spin, c.key, v_day, prize);
  else
    prize := had.prize_id;
  end if;
  if prize is null then
    return jsonb_build_object('status', 'out');
  end if;
  return jsonb_build_object('status', 'won', 'prize', (select name from booth_prizes where id = prize));
end;
$$;
revoke execute on function public.booth_student_spin(text, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.booth_student_spin(text, uuid, text, text, text) to service_role;

-- 8. The prize page and its email ------------------------------------------------------------------------------
-- Their own page, by its token: the newest prize, its code, and their entries. The server's key only.
create or replace function public.booth_prize_page(p_token text)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'campaign', e.campaign, 'path', c.page_path, 'entrant', e.id, 'name', e.name, 'email', e.email,
    'email_failed', e.email_failed,
    'entries', (select coalesce(sum(amount), 0) from booth_entries where entrant_id = e.id),
    'spin', (select jsonb_build_object('day', s.day, 'prize', p.name, 'code', s.code, 'picked_up_at', s.picked_up_at)
               from booth_spins s join booth_prizes p on p.id = s.prize_id where s.entrant_id = e.id order by s.day desc limit 1))
    from booth_entrants e join campaigns c on c.key = e.campaign
   where e.token = p_token;
$$;
revoke execute on function public.booth_prize_page(text) from public, anon, authenticated;
grant execute on function public.booth_prize_page(text) to service_role;

-- Prize page emails waiting to go: one person's, or any still waiting from today (a send that failed). Claiming one
-- holds it for 2 minutes, so two senders never both send it. Five tries, and only on the day it's for.
create or replace function public.booth_claim_emails(p_entrant uuid default null, p_limit int default 5)
returns jsonb
language sql volatile security definer set search_path = public
as $$
  with due as (
    select id from booth_entrants
     where (p_entrant is null or id = p_entrant)
       and email_owed_at is not null and (email_sent_at is null or email_sent_at < email_owed_at)
       and (email_owed_at at time zone 'America/Chicago')::date = (now() at time zone 'America/Chicago')::date
       and (email_tries = 0 or email_tried_at is null or email_tried_at < now() - interval '2 minutes') and email_tries < 5
     order by email_owed_at limit least(greatest(coalesce(p_limit, 5), 1), 20)
     for update skip locked),
  took as (
    update booth_entrants e set email_tried_at = now(), email_tries = e.email_tries + 1 from due where e.id = due.id
    returning e.id, e.email, e.token)
  select coalesce(jsonb_agg(jsonb_build_object('entrant', id, 'email', email, 'token', token)), '[]') from took;
$$;
revoke execute on function public.booth_claim_emails(uuid, int) from public, anon, authenticated;
grant execute on function public.booth_claim_emails(uuid, int) to service_role;

create or replace function public.booth_email_done(p_entrant uuid, p_sent boolean)
returns void
language sql volatile security definer set search_path = public
as $$
  update booth_entrants
     set email_sent_at = case when p_sent then now() else email_sent_at end, email_failed = not coalesce(p_sent, false)
   where id = p_entrant;
$$;
revoke execute on function public.booth_email_done(uuid, boolean) from public, anon, authenticated;
grant execute on function public.booth_email_done(uuid, boolean) to service_role;

-- 9. Admin ------------------------------------------------------------------------------------------------------
-- Everything the Booth pages show, worked out once.
create or replace function public.admin_booth(p_path text)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  c campaigns;
  m jsonb;
  d date;
begin
  if not public.is_platform_admin() then
    raise exception 'Only Field Command Events admins can open the booth pages' using errcode = '42501';
  end if;
  select * into c from campaigns where page_path = p_path;
  if c.key is null then
    return null;
  end if;
  m := public.booth_moment(c.key);
  d := (m ->> 'day')::date;
  return jsonb_build_object(
    'key', c.key, 'short_name', c.short_name, 'booth', c.booth, 'drawing_on', c.drawing_on, 'kits', c.drawing_kits,
    'moment', m, 'now', now(),
    -- Every convention day, with its hours when they're set.
    'days', (select jsonb_agg(jsonb_build_object('day', g::date, 'opens', to_char(x.opens_at, 'HH24:MI'), 'closes', to_char(x.closes_at, 'HH24:MI'),
                                                 'drawing', to_char(x.drawing_at, 'HH24:MI')) order by g)
               from generate_series(c.convention_starts_on::timestamp, least(c.convention_ends_on, c.convention_starts_on + 13)::timestamp, interval '1 day') g
               left join booth_days x on x.campaign = c.key and x.day = g::date),
    'adults', (select count(*) from booth_entrants e where e.campaign = c.key
                and (exists (select 1 from booth_spins s where s.entrant_id = e.id and s.day = d) or (e.created_at at time zone 'America/Chicago')::date = d)),
    'students', (select count(*) from booth_student_spins where campaign = c.key and day = d),
    'prizes_out', (select count(*) from booth_spins where campaign = c.key and day = d and picked_up_at is not null)
                + (select count(*) from booth_student_spins where campaign = c.key and day = d and prize_id is not null),
    'waiting', (select count(*) from booth_spins where campaign = c.key and day = d and picked_up_at is null),
    'in_drawing', (select count(*) from booth_entrants where campaign = c.key),
    'prizes', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id, 'name', p.name, 'audience', p.audience, 'left', public.booth_left(p.id, d),
               'days', (select coalesce(jsonb_object_agg(x.day, jsonb_build_object(
                                 'amount', greatest(0, x.amount), 'left', public.booth_left(p.id, x.day), 'back', public.booth_came_back(p.id, x.day),
                                 'won', (select count(*) from booth_spins s where s.prize_id = p.id and s.day = x.day)
                                      + (select count(*) from booth_student_spins s where s.prize_id = p.id and s.day = x.day))), '{}')
                          from booth_prize_days x where x.prize_id = p.id))
             order by p.created_at, p.id)
        from booth_prizes p where p.campaign = c.key and p.removed_at is null), '[]'));
end;
$$;
revoke execute on function public.admin_booth(text) from public, anon;
grant execute on function public.admin_booth(text) to authenticated;

-- Adds or changes a prize. `p_amounts` is {"2027-02-11": 100}: only the days sent change. A day's amount can't go under
-- what's been won that day.
create or replace function public.admin_save_booth_prize(p_campaign text, p_id uuid, p_name text, p_audience text, p_amounts jsonb)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  c campaigns;
  before booth_prizes;
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_id uuid := p_id;
  k text;
  n int;
  won int;
begin
  if not public.is_platform_admin() then
    raise exception 'Only Field Command Events admins can change prizes' using errcode = '42501';
  end if;
  select * into c from campaigns where key = p_campaign;
  if c.key is null then
    raise exception 'That booth doesn''t exist' using errcode = 'P0001';
  end if;
  if char_length(v_name) not between 2 and 24 then
    raise exception 'Keep the prize name to 2 to 24 characters, so it fits on the wheel' using errcode = 'P0001';
  end if;
  if coalesce(p_audience, '') not in ('adults', 'students', 'both') then
    raise exception 'Pick who can win it' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtext('booth:' || c.key));
  if v_id is not null then
    select * into before from booth_prizes where id = v_id and campaign = c.key and removed_at is null for update;
    if before.id is null then
      raise exception 'That prize was removed' using errcode = 'P0001';
    end if;
  end if;
  if exists (select 1 from booth_prizes where campaign = c.key and removed_at is null and lower(name) = lower(v_name) and id is distinct from v_id) then
    raise exception 'You already have a prize with that name' using errcode = 'P0001';
  end if;
  if v_id is null then
    if (select count(*) from booth_prizes where campaign = c.key and removed_at is null) >= 16 then
      raise exception 'That''s the most prizes the wheels can hold. Remove one first.' using errcode = 'P0001';
    end if;
    insert into booth_prizes (campaign, name, audience) values (c.key, v_name, p_audience) returning id into v_id;
  else
    update booth_prizes set name = v_name, audience = p_audience where id = v_id;
  end if;
  for k in select jsonb_object_keys(coalesce(p_amounts, '{}')) loop
    if k !~ '^\d{4}-\d{2}-\d{2}$' or k::date not between c.convention_starts_on and c.convention_ends_on
       or coalesce(p_amounts ->> k, '') !~ '^\d{1,4}$' or (p_amounts ->> k)::int > 999 then
      raise exception 'Enter an amount from 0 to 999 for each day' using errcode = 'P0001';
    end if;
    n := (p_amounts ->> k)::int;
    won := (select count(*) from booth_spins where prize_id = v_id and day = k::date)
         + (select count(*) from booth_student_spins where prize_id = v_id and day = k::date)
         - public.booth_came_back(v_id, k::date);
    if n < won then
      raise exception '% have already been won on %. Enter that or more.', won, to_char(k::date, 'Dy, Mon FMDD') using errcode = 'P0001';
    end if;
    insert into booth_prize_days (prize_id, day, amount) values (v_id, k::date, n)
    on conflict (prize_id, day) do update set amount = excluded.amount;
  end loop;
  insert into admin_log (admin_id, action, details)
  values (auth.uid(), case when p_id is null then 'booth_prize_added' else 'booth_prize_changed' end, jsonb_build_object('name', v_name));
  return v_id;
end;
$$;
revoke execute on function public.admin_save_booth_prize(text, uuid, text, text, jsonb) from public, anon;
grant execute on function public.admin_save_booth_prize(text, uuid, text, text, jsonb) to authenticated;

-- One day's stock, up or down by a number: two people (or a spin) changing it at once both count. Returns what's left,
-- and how much really changed (fewer may have been left), so Undo puts back exactly that.
drop function if exists public.admin_change_booth_stock(uuid, date, int);
create function public.admin_change_booth_stock(p_prize uuid, p_day date, p_by int)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  p booth_prizes;
  was int;
  by_now int;
begin
  if not public.is_platform_admin() then
    raise exception 'Only Field Command Events admins can change prizes' using errcode = '42501';
  end if;
  select * into p from booth_prizes where id = p_prize;
  perform pg_advisory_xact_lock(hashtext('booth:' || coalesce(p.campaign, '')));
  select * into p from booth_prizes where id = p_prize and removed_at is null;
  if p.id is null then
    raise exception 'That prize was removed' using errcode = 'P0001';
  end if;
  if p_by is null or abs(p_by) > 999 or not exists (select 1 from campaigns c where c.key = p.campaign and p_day between c.convention_starts_on and c.convention_ends_on) then
    raise exception 'Enter an amount from 0 to 999' using errcode = 'P0001';
  end if;
  was := public.booth_left(p.id, p_day);
  -- Never under none left: spins since the page loaded may have taken some.
  by_now := greatest(p_by, -was);
  insert into booth_prize_days (prize_id, day, amount) values (p.id, p_day, by_now)
  on conflict (prize_id, day) do update set amount = least(999, booth_prize_days.amount + by_now);
  return jsonb_build_object('left', public.booth_left(p.id, p_day), 'by', public.booth_left(p.id, p_day) - was);
end;
$$;
revoke execute on function public.admin_change_booth_stock(uuid, date, int) from public, anon;
grant execute on function public.admin_change_booth_stock(uuid, date, int) to authenticated;

-- Takes a prize off the wheels. Anyone who won it already keeps it.
create or replace function public.admin_remove_booth_prize(p_prize uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  p booth_prizes;
begin
  if not public.is_platform_admin() then
    raise exception 'Only Field Command Events admins can change prizes' using errcode = '42501';
  end if;
  update booth_prizes set removed_at = now() where id = p_prize and removed_at is null returning * into p;
  if p.id is not null then
    insert into admin_log (admin_id, action, details) values (auth.uid(), 'booth_prize_removed', jsonb_build_object('name', p.name));
  end if;
end;
$$;
revoke execute on function public.admin_remove_booth_prize(uuid) from public, anon;
grant execute on function public.admin_remove_booth_prize(uuid) to authenticated;

drop function if exists public.admin_change_booth_kits(text, int);
create function public.admin_change_booth_kits(p_campaign text, p_by int)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  was int;
  n int;
begin
  if not public.is_platform_admin() then
    raise exception 'Only Field Command Events admins can change prizes' using errcode = '42501';
  end if;
  select drawing_kits into was from campaigns where key = p_campaign for no key update;
  update campaigns set drawing_kits = least(100, greatest(0, drawing_kits + greatest(-100, least(100, coalesce(p_by, 0))))) where key = p_campaign
  returning drawing_kits into n;
  return jsonb_build_object('left', n, 'by', n - was);
end;
$$;
revoke execute on function public.admin_change_booth_kits(text, int) from public, anon;
grant execute on function public.admin_change_booth_kits(text, int) to authenticated;

-- Hours and drawing times: [{"day":"2027-02-11","opens":"09:00","closes":"17:00","drawing":"15:00"}], the booth
-- number, and whether the drawing runs. A day sent with no times is closed. Logged.
create or replace function public.admin_save_booth_hours(p_campaign text, p_drawing_on boolean, p_booth text, p_days jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  c campaigns;
  v_booth text := nullif(btrim(coalesce(p_booth, '')), '');
  x record;
begin
  if not public.is_platform_admin() then
    raise exception 'Only Field Command Events admins can change the booth''s hours' using errcode = '42501';
  end if;
  -- The booth's lock first, as a spin takes it, so the two never wait for each other.
  perform pg_advisory_xact_lock(hashtext('booth:' || coalesce(p_campaign, '')));
  select * into c from campaigns where key = p_campaign for update;
  if c.key is null then
    raise exception 'That booth doesn''t exist' using errcode = 'P0001';
  end if;
  if v_booth is not null and (char_length(v_booth) > 10 or v_booth ~ '[\r\n]') then
    raise exception 'Keep the booth number to 10 characters' using errcode = 'P0001';
  end if;
  for x in select * from jsonb_to_recordset(coalesce(p_days, '[]')) as t(day date, opens time, closes time, drawing time) loop
    if x.day is null or x.day not between c.convention_starts_on and c.convention_ends_on then
      raise exception 'That day isn''t part of the convention' using errcode = 'P0001';
    end if;
    if x.opens is null and x.closes is null and x.drawing is null then
      if exists (select 1 from booth_spins where campaign = c.key and day = x.day) or exists (select 1 from booth_student_spins where campaign = c.key and day = x.day) then
        raise exception 'People have already spun on %, so its times can''t be empty', to_char(x.day, 'Dy, Mon FMDD') using errcode = 'P0001';
      end if;
      delete from booth_days where campaign = c.key and day = x.day;
      continue;
    end if;
    if x.opens is null or x.closes is null or x.drawing is null then
      raise exception 'Fill in every time for %', to_char(x.day, 'Dy, Mon FMDD') using errcode = 'P0001';
    end if;
    if x.closes <= x.opens then
      raise exception 'Spins have to close after they open on %', to_char(x.day, 'Dy, Mon FMDD') using errcode = 'P0001';
    end if;
    if x.drawing not between x.opens and x.closes then
      raise exception 'The drawing has to be while the wheel is open on %', to_char(x.day, 'Dy, Mon FMDD') using errcode = 'P0001';
    end if;
    insert into booth_days (campaign, day, opens_at, closes_at, drawing_at) values (c.key, x.day, x.opens, x.closes, x.drawing)
    on conflict (campaign, day) do update set opens_at = excluded.opens_at, closes_at = excluded.closes_at, drawing_at = excluded.drawing_at;
  end loop;
  if not exists (select 1 from booth_days where campaign = c.key) then
    raise exception 'Set the times for at least one day' using errcode = 'P0001';
  end if;
  update campaigns set drawing_on = coalesce(p_drawing_on, drawing_on), booth = v_booth, updated_at = now(), updated_by = auth.uid() where key = c.key;
  insert into admin_log (admin_id, action, details)
  values (auth.uid(), 'booth_hours_changed', jsonb_build_object('name', c.short_name, 'booth', v_booth, 'drawing_on', p_drawing_on));
end;
$$;
revoke execute on function public.admin_save_booth_hours(text, boolean, text, jsonb) from public, anon;
grant execute on function public.admin_save_booth_hours(text, boolean, text, jsonb) to authenticated;

-- The poll download: one line per mix of answers, with how many gave it. No names, no emails, and nothing anyone typed.
-- Student lines have no day (a rare mix on one day could point to one student).
create or replace function public.admin_booth_poll(p_campaign text)
returns table (who text, day date, level text, part text, poll text, answers bigint)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Only Field Command Events admins can download poll answers' using errcode = '42501';
  end if;
  return query
    select 'student'::text, null::date, s.level, s.part, s.poll, s.answers::bigint from booth_student_poll s where s.campaign = p_campaign and s.answers > 0
    union all
    select e.role, e.poll_day, ''::text, ''::text, e.poll, count(*) from booth_entrants e
     where e.campaign = p_campaign and e.poll is not null group by e.role, e.poll_day, e.poll
    order by 1, 2 nulls first, 3, 4, 5;
end;
$$;
revoke execute on function public.admin_booth_poll(text) from public, anon;
grant execute on function public.admin_booth_poll(text) to authenticated;

-- 10. Deleting it, 90 days after the convention (the daily job) -------------------------------------------------
create or replace function public.purge_booth()
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  n int;
begin
  delete from booth_student_spins s using campaigns c
   where c.key = s.campaign and c.convention_ends_on + 90 < (now() at time zone 'America/Chicago')::date;
  delete from booth_entrants e using campaigns c
   where c.key = e.campaign and c.convention_ends_on + 90 < (now() at time zone 'America/Chicago')::date;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.purge_booth() from public, anon, authenticated;
grant execute on function public.purge_booth() to service_role;

-- 11. Asking for the offer after spinning ------------------------------------------------------------------------
-- submit_campaign_request() from 20270214000000_tmea_campaign.sql: a booth card with the same email becomes the
-- request, so one person has one card. Everything else is unchanged.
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
  from_booth uuid;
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
  -- Someone who only spun the wheel is asking now: their booth card becomes the request.
  select id into from_booth from pilot_requests
   where booth_only and campaign is null and lower(email) = v_email
   order by created_at desc limit 1;
  if from_booth is not null then
    update pilot_requests
       set booth_only = false, name = v_name, organization = v_school, phone = coalesce(v_phone, phone), campaign = c.key,
           -- A new ask, even from someone declined before.
           status = case when status = 'declined' then 'new' else status end,
           plan_code = v_plan, programs = v_programs, program_role = p_role, in_time = v_in_time, offer_free_through = v_free,
           says_has_account = coalesce(p_says_has_account, false), source = coalesce(v_source, source), created_at = now()
     where id = from_booth;
    return jsonb_build_object('id', from_booth, 'status', 'saved', 'in_time', v_in_time, 'received_on', today, 'free_through', v_free);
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
