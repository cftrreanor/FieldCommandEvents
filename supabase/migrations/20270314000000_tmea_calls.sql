-- =============================================================================
-- Spin to win at the TMEA booth, part 3 (brief docs/design-briefs/2026-12-24-tmea-spin-and-prize-page.md): book a
-- 15-minute call for 2 more entries. Needs 20270313000000_tmea_booth.sql.
--
--   * The call is booked on our own booking page, the one in the offer's call link (campaigns.call_link). booth_call()
--     ties a booking to the person whose prize page it came from: 2 entries, once, and their Pipeline card says a call
--     is booked. Only the server can call it, with the prize page's private link and the new booking's.
--   * A trigger on conference_bookings keeps it in step: a new time moves it, and a call canceled before it starts
--     takes the 2 entries back. Bookings nobody tagged are left alone.
--   * booth_page() says if a call can be booked, and booth_prize_page() when theirs is. Both are their latest versions
--     with one line added.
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
