-- =============================================================================
-- Spin to win at the TMEA booth, part 3 (brief docs/design-briefs/2026-12-24-tmea-spin-and-prize-page.md): book a
-- 15-minute call for 2 more entries, and an email to the admins after each day closes. Needs 20270313000000_tmea_booth.sql.
--
--   * The call is booked on our own booking page, the one in the offer's call link (campaigns.call_link). booth_call()
--     ties a booking to the person whose prize page it came from: 2 entries, once, and their Pipeline card says a call
--     is booked. Only the server can call it, with the prize page's private link and the new booking's.
--   * A trigger on conference_bookings keeps it in step: a new time moves it, and a call canceled before it starts
--     takes the 2 entries back. Bookings nobody tagged are left alone.
--   * booth_page() says if a call can be booked, and booth_prize_page() when theirs is. Both are their latest versions
--     with one line added.
--
--   * booth_claim_day_email() hands the server one day's results to email, from 30 minutes to a day after it closes.
--
--   * admin_booth_draw(): a timed winner gets 10 whole minutes, even when drawn in the first second of a minute.
--
-- Safe to run twice.
-- =============================================================================

-- 1. Columns ---------------------------------------------------------------------------------------------------
-- No one but the server reads booth_entrants, and pilot_requests is read by admins only (their rules are unchanged).
alter table public.booth_entrants
  add column if not exists call_booking uuid references public.conference_bookings (id) on delete set null,
  add column if not exists call_at timestamptz;
create unique index if not exists booth_entrants_call_idx on public.booth_entrants (call_booking) where call_booking is not null;
alter table public.pilot_requests add column if not exists booth_call_at timestamptz;

-- 2. The booking page the calls are on --------------------------------------------------------------------------
-- Null when the call link is empty, or isn't a published booking page of ours, or its last day has passed: then no entries can be promised.
create or replace function public.booth_call_event(p_campaign text)
returns uuid
language sql stable security definer set search_path = public
as $$
  select e.id from campaigns c
    join events e on e.slug = substring(c.call_link from '^https://(?:www\.)?fieldcommandevents\.com/e/([a-z0-9-]+)/book/?$')
   where c.key = p_campaign and e.status = 'published' and e.event_type::text in ('meeting', 'conference')
     and e.ends_on >= (now() at time zone e.timezone)::date;
$$;
revoke execute on function public.booth_call_event(text) from public, anon, authenticated;
grant execute on function public.booth_call_event(text) to service_role;

-- 3. A call booked from a prize page -----------------------------------------------------------------------------
create or replace function public.booth_call(p_token text, p_booking uuid)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  who booth_entrants;
  b   conference_bookings;
begin
  select * into b from conference_bookings where access_token = p_booking for update;
  select * into who from booth_entrants where token = p_token for update;
  if who.id is null or b.id is null or b.event_id is distinct from public.booth_call_event(who.campaign) then
    return false;
  end if;
  -- One call to come counts for each person, and one person for each call.
  if who.call_booking = b.id then
    return true;
  end if;
  if b.starts_at <= now() or who.call_booking is not null or exists (select 1 from booth_entrants where call_booking = b.id) then
    return false;
  end if;
  update booth_entrants set call_booking = b.id, call_at = b.starts_at where id = who.id;
  insert into booth_entries (entrant_id, kind, amount) values (who.id, 'call', 2) on conflict do nothing;
  update pilot_requests set booth_call_at = b.starts_at where id = who.request_id;
  return true;
end;
$$;
revoke execute on function public.booth_call(text, uuid) from public, anon, authenticated;
grant execute on function public.booth_call(text, uuid) to service_role;

-- A tagged booking moved or went away. One that's deleted after it started is only being cleaned up.
create or replace function public.booth_call_follow()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  who booth_entrants;
begin
  select * into who from booth_entrants where call_booking = old.id for update;
  if who.id is not null then
    if tg_op = 'UPDATE' then
      update booth_entrants set call_at = new.starts_at where id = who.id;
      update pilot_requests set booth_call_at = new.starts_at where id = who.request_id;
    elsif old.starts_at > now() then
      update booth_entrants set call_booking = null, call_at = null where id = who.id;
      delete from booth_entries where entrant_id = who.id and kind = 'call';
      update pilot_requests set booth_call_at = null where id = who.request_id;
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
revoke execute on function public.booth_call_follow() from public, anon, authenticated;
drop trigger if exists booth_call_moved on public.conference_bookings;
create trigger booth_call_moved after update of starts_at on public.conference_bookings
  for each row when (old.starts_at is distinct from new.starts_at) execute function public.booth_call_follow();
drop trigger if exists booth_call_canceled on public.conference_bookings;
create trigger booth_call_canceled before delete on public.conference_bookings
  for each row execute function public.booth_call_follow();

-- 4. What the pages read -----------------------------------------------------------------------------------------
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
    'offer_ends_on', c.offer_ends_on, 'now', now(), 'calls', public.booth_call_event(c.key) is not null,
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

create or replace function public.booth_prize_page(p_token text)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'campaign', e.campaign, 'path', c.page_path, 'entrant', e.id, 'name', e.name, 'email', e.email,
    'email_failed', e.email_failed, 'email_out', e.email_out,
    'entries', (select coalesce(sum(amount), 0) from booth_entries where entrant_id = e.id),
    'spin', (select jsonb_build_object('day', s.day, 'prize', p.name, 'code', s.code, 'picked_up_at', s.picked_up_at)
               from booth_spins s join booth_prizes p on p.id = s.prize_id where s.entrant_id = e.id order by s.day desc limit 1),
    -- Their name was drawn: the newest time.
    'draw', (select jsonb_build_object('day', d.day, 'kind', d.kind, 'until', d.until, 'drawn_at', d.drawn_at, 'status', public.booth_draw_state(d.status, d.until))
               from booth_draws d where d.entrant_id = e.id order by d.drawn_at desc limit 1),
    -- The call they booked for more entries.
    'call_at', e.call_at)
    from booth_entrants e join campaigns c on c.key = e.campaign
   where e.token = p_token;
$$;
revoke execute on function public.booth_prize_page(text) from public, anon, authenticated;
grant execute on function public.booth_prize_page(text) to service_role;

-- 5. The email after each day closes -------------------------------------------------------------------------------
create table if not exists public.booth_day_emails (
  campaign  text not null references public.campaigns (key) on update cascade on delete cascade,
  day       date not null,
  tried_at  timestamptz not null default now(),
  tries     int not null default 1,
  sent_at   timestamptz,
  primary key (campaign, day)
);
alter table public.booth_day_emails enable row level security;
revoke all on public.booth_day_emails from public, anon, authenticated;
grant select, insert, update, delete on public.booth_day_emails to service_role;

-- One day's results. Leads are the adults who spun that day, or tried when the wheel was empty.
create or replace function public.booth_day_results(p_campaign text, p_day date)
returns jsonb
language sql stable security definer set search_path = public
as $$
  with days as (select * from booth_days where campaign = p_campaign),
  next as (select day, to_char(drawing_at, 'HH24:MI') as drawing from days where day > p_day order by day limit 1),
  leads as (
    select e.* from booth_entrants e
     where e.campaign = p_campaign
       and (exists (select 1 from booth_spins s where s.entrant_id = e.id and s.day = p_day)
            or ((e.created_at at time zone 'America/Chicago')::date = p_day and not exists (select 1 from booth_spins s where s.entrant_id = e.id)))),
  spins as (select * from booth_spins where campaign = p_campaign and day = p_day),
  kids as (select * from booth_student_spins where campaign = p_campaign and day = p_day),
  drawn as (
    select d.*, public.booth_draw_state(d.status, d.until) as state, e.name, e.school
      from booth_draws d join booth_entrants e on e.id = d.entrant_id where d.campaign = p_campaign and d.day = p_day)
  select jsonb_build_object(
    'campaign', c.key, 'short_name', c.short_name, 'booth', c.booth, 'drawing_on', c.drawing_on, 'day', p_day,
    'next', (select jsonb_build_object('day', day, 'drawing', drawing) from next),
    'leads', (select count(*) from leads),
    'new', (select count(*) from leads l where not exists (select 1 from booth_spins s where s.entrant_id = l.id and s.day < p_day)),
    'news', (select count(*) from leads l join booth_entries n on n.entrant_id = l.id and n.kind = 'news'),
    'calls', (select count(*) from leads l join booth_entries n on n.entrant_id = l.id and n.kind = 'call'),
    'students', (select count(*) from kids),
    'in_next', (select count(*) from leads l join public.booth_in_drawing(p_campaign, (select day from next)) i on i.entrant = l.id),
    'handed_out', (select count(*) from spins where picked_up_at is not null) + (select count(*) from kids where prize_id is not null),
    'returned', (select count(*) from spins where picked_up_at is null),
    'winners', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'school', school) order by drawn_at) from drawn where state = 'won'), '[]'),
    'poll', coalesce((select jsonb_object_agg(poll, n) from (
        select poll, sum(n) as n from (
          select poll, answers::bigint as n from booth_student_poll where campaign = p_campaign and poll <> ''
          union all select poll, count(*) from booth_entrants where campaign = p_campaign and poll is not null group by poll) a
         group by poll having sum(n) > 0) p), '{}'),
    'no_email', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'school', school) order by name) from leads where email_failed and email_sent_at is null), '[]'),
    'missed', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'school', school, 'undecided', state = 'waiting') order by drawn_at) from drawn where state <> 'won'), '[]'),
    'laptop_waiting', coalesce((select sum(waiting) from booth_devices where campaign = p_campaign and kind = 'laptop' and ended_at is null), 0),
    'total', jsonb_build_object(
      'leads', (select count(*) from booth_entrants where campaign = p_campaign),
      'students', (select count(*) from booth_student_spins where campaign = p_campaign),
      'winners', (select count(*) from booth_draws where campaign = p_campaign and status = 'won')))
    from campaigns c where c.key = p_campaign;
$$;
revoke execute on function public.booth_day_results(text, date) from public, anon, authenticated;
grant execute on function public.booth_day_results(text, date) to service_role;

-- The next day owed an email, or null. A day nobody stopped by gets none. A failed one is tried again 10 minutes later.
create or replace function public.booth_claim_day_email()
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  d record;
  r jsonb;
begin
  for d in
    select b.campaign, b.day from booth_days b
     where now() >= ((b.day + b.closes_at) at time zone 'America/Chicago') + interval '30 minutes'
       and now() < ((b.day + b.closes_at) at time zone 'America/Chicago') + interval '1 day'
     order by b.day
  loop
    r := public.booth_day_results(d.campaign, d.day);
    continue when (r ->> 'leads')::int + (r ->> 'students')::int = 0;
    insert into booth_day_emails as m (campaign, day) values (d.campaign, d.day)
      on conflict (campaign, day) do update set tried_at = now(), tries = m.tries + 1
      where m.sent_at is null and m.tries < 5 and m.tried_at < now() - interval '10 minutes';
    if found then
      return r;
    end if;
  end loop;
  return null;
end;
$$;
revoke execute on function public.booth_claim_day_email() from public, anon, authenticated;
grant execute on function public.booth_claim_day_email() to service_role;

create or replace function public.booth_day_email_done(p_campaign text, p_day date)
returns void
language sql security definer set search_path = public
as $$ update booth_day_emails set sent_at = now() where campaign = p_campaign and day = p_day; $$;
revoke execute on function public.booth_day_email_done(text, date) from public, anon, authenticated;
grant execute on function public.booth_day_email_done(text, date) to service_role;

-- 6. A timed winner's 10 minutes ---------------------------------------------------------------------------------
-- The latest version, with the time rounded up to the next whole minute: rounding with seconds came up short by less
-- than a second right after a minute turned.
create or replace function public.admin_booth_draw(p_campaign text, p_draw uuid, p_kind text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  c campaigns;
  x booth_draws;
  today date := (now() at time zone 'America/Chicago')::date;
  opens time;
  who uuid;
  names text[];
begin
  if not public.is_platform_admin() then
    raise exception 'Only Field Command Events admins can run the booth' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('booth:' || coalesce(p_campaign, '')));
  select * into c from campaigns where key = p_campaign;
  if c.key is null or p_draw is null then
    raise exception 'That booth doesn''t exist' using errcode = 'P0001';
  end if;
  select * into x from booth_draws where id = p_draw and campaign = c.key;
  if x.id is not null then
    -- Whatever was picked since is over: the screen shows this name.
    update campaigns set booth_armed = null, booth_armed_at = null where key = c.key;
    return x.id;
  end if;
  if coalesce(p_kind, '') not in ('now', 'timed') then
    raise exception 'Pick a kind of winner first' using errcode = 'P0001';
  end if;
  if not c.drawing_on then
    raise exception 'The daily drawing is off. Turn it on under Hours and drawing times' using errcode = 'P0001';
  end if;
  select opens_at into opens from booth_days where campaign = c.key and day = today;
  if opens is null or (now() at time zone 'America/Chicago')::time < opens then
    raise exception 'You can draw once the booth is open' using errcode = 'P0001';
  end if;
  if exists (select 1 from booth_draws where campaign = c.key and day = today and kind = 'now' and status = 'waiting') then
    raise exception 'Say if the last person drawn is here first' using errcode = 'P0001';
  end if;
  if c.drawing_kits - public.booth_kits_held(c.key) < 1 then
    raise exception 'There are no kits left to draw' using errcode = 'P0001';
  end if;
  with line as (select entrant, sum(entries) over (order by entrant) as upto from public.booth_in_drawing(c.key, today)),
  -- One roll for the whole pick.
  roll as materialized (select random() * coalesce((select max(upto) from line), 0) as r)
  select l.entrant into who from line l, roll where l.upto > roll.r order by l.upto limit 1;
  if who is null then
    raise exception 'Nobody is left to draw today' using errcode = 'P0001';
  end if;
  select array_agg(n) into names from (
    select public.booth_short_name(e.name) as n from public.booth_in_drawing(c.key, today) i join booth_entrants e on e.id = i.entrant
     where e.id <> who order by random() limit 12) t;
  insert into booth_draws (id, campaign, day, entrant_id, kind, until, drawn_by, reel)
  values (p_draw, c.key, today, who, p_kind,
          -- At least 10 whole minutes, ending on the minute everyone is told.
          case when p_kind = 'timed' then date_trunc('minute', now() + interval '11 minutes' - interval '1 microsecond') end, auth.uid(), coalesce(names, '{}'));
  update campaigns set booth_armed = null, booth_armed_at = null where key = c.key;
  return p_draw;
end;
$$;
revoke execute on function public.admin_booth_draw(text, uuid, text) from public, anon;
grant execute on function public.admin_booth_draw(text, uuid, text) to authenticated;
