-- A video meeting for each booking (docs/design-specs/2026-12-20-video-links.md, slice 2). An organizer who connected
-- Zoom or Google (20270310000000) can choose, on Where you'll meet, to have one made for every family that books by
-- video. A trigger on conference_bookings keeps one video_meetings row per booking in step with it (book, a new
-- time, a switch to or from video, cancel, the 30-day purge); one worker on the server makes, moves, and removes the
-- outside meetings from those rows. Only the server reads video_meetings and the stored keys. Safe to run twice.

-- ---------------------------------------------------------------------------------------------------------------
-- The setting: how families join by video, and whose account makes the meetings
-- ---------------------------------------------------------------------------------------------------------------
alter table public.conference_settings
  add column if not exists video_join text not null default 'one_link',
  add column if not exists video_owner uuid references auth.users (id) on delete set null;
alter table public.conference_settings drop constraint if exists conference_settings_video_join_check;
alter table public.conference_settings add constraint conference_settings_video_join_check
  check (video_join in ('one_link', 'zoom', 'google'));
-- The table's select is already granted to authenticated (20261122000000). The owner is set only by
-- use_my_video_account(), so nobody can point an event at someone else's account.
grant insert (video_join), update (video_join) on public.conference_settings to authenticated;

-- The event's meetings are made in the caller's own account: only a Host or Co-host who has connected that provider.
create or replace function public.use_my_video_account(ev uuid, p_provider text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_provider not in ('zoom', 'google') then
    raise exception 'Not a video account we connect' using errcode = '22023';
  end if;
  if not public.is_event_admin(ev) then
    raise exception 'Only the event''s Hosts and Co-hosts can change it' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.video_connections c
    where c.user_id = auth.uid() and c.provider = p_provider and c.status = 'connected'
  ) then
    raise exception 'Connect your account first' using errcode = 'P0001';
  end if;
  update public.conference_settings set video_owner = auth.uid(), video_join = p_provider where event_id = ev;
end;
$$;
revoke all on function public.use_my_video_account(uuid, text) from public, anon;
grant execute on function public.use_my_video_account(uuid, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- The stored keys: a short-lived access key, and a lock so two refreshes never race (Zoom's refresh key works once)
-- ---------------------------------------------------------------------------------------------------------------
alter table public.video_connections
  add column if not exists access_token_enc text,
  add column if not exists access_expires_at timestamptz,
  add column if not exists refreshing_until timestamptz;

create or replace function public.begin_video_token_refresh(p_user uuid, p_provider text)
returns boolean
language sql
security definer
set search_path = public
as $$
  with won as (
    update public.video_connections
    set refreshing_until = now() + interval '30 seconds'
    where user_id = p_user and provider = p_provider
      and (refreshing_until is null or refreshing_until < now())
    returning 1
  )
  select exists (select 1 from won);
$$;
revoke all on function public.begin_video_token_refresh(uuid, text) from public, anon, authenticated;
grant execute on function public.begin_video_token_refresh(uuid, text) to service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- One row per booking's outside meeting
-- ---------------------------------------------------------------------------------------------------------------
create table if not exists public.video_meetings (
  id uuid primary key default gen_random_uuid(),
  -- No foreign keys: when a booking (or its event) is deleted, the row stays until its meeting is removed.
  booking_id uuid,
  event_id uuid not null,
  provider text not null check (provider in ('zoom', 'google')),
  owner_user uuid not null,
  -- needed → making → made; remove → removing → (row deleted); failed after too many tries.
  state text not null default 'needed' check (state in ('needed', 'making', 'made', 'failed', 'remove', 'removing')),
  target_start timestamptz not null,
  made_start timestamptz,
  meeting_id text,
  join_url text,
  passcode text,
  tries integer not null default 0,
  next_try_at timestamptz not null default now(),
  claimed_at timestamptz,
  last_error text,
  -- The confirmation went out without the link, so the family is owed a "Your meeting link" email.
  link_owed boolean not null default false,
  link_emailed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists video_meetings_one_per_booking on public.video_meetings (booking_id) where booking_id is not null;
create index if not exists video_meetings_due on public.video_meetings (next_try_at) where state in ('needed', 'remove');

alter table public.video_meetings enable row level security;
revoke all on public.video_meetings from anon, authenticated;
grant select, insert, update, delete on public.video_meetings to service_role;

-- Keeps the booking's row in step. Sample (demo) families never get an outside meeting.
create or replace function public.video_meetings_follow_booking()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  s record;
  wants boolean := false;
  bid uuid;
  ev uuid;
begin
  if tg_op = 'DELETE' then
    bid := old.id; ev := old.event_id;
  else
    bid := new.id; ev := new.event_id;
    if tg_op = 'UPDATE' and old.starts_at is not distinct from new.starts_at
       and old.meeting_mode is not distinct from new.meeting_mode then
      return new;
    end if;
    select video_join, video_owner into s from public.conference_settings where event_id = ev;
    wants := new.meeting_mode = 'video'
      and coalesce(s.video_join, 'one_link') in ('zoom', 'google')
      and s.video_owner is not null
      and coalesce(new.parents -> 0 ->> 'email', '') not like '%@demo.fieldcommandevents.com';
  end if;

  if wants then
    update public.video_meetings
    set target_start = new.starts_at,
        state = case when state in ('remove', 'removing') then state else 'needed' end,
        tries = 0, next_try_at = now(), updated_at = now()
    where booking_id = new.id and state not in ('remove', 'removing');
    if not found then
      insert into public.video_meetings (booking_id, event_id, provider, owner_user, target_start)
      values (new.id, new.event_id, s.video_join, s.video_owner, new.starts_at)
      on conflict (booking_id) where booking_id is not null do nothing;
    end if;
  else
    -- No longer a video booking with its own meeting (or gone): remove what was made, forget the rest.
    update public.video_meetings
    set state = 'remove', booking_id = null, tries = 0, next_try_at = now(), updated_at = now()
    where booking_id = bid and meeting_id is not null;
    delete from public.video_meetings where booking_id = bid and meeting_id is null;
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;
revoke all on function public.video_meetings_follow_booking() from public, anon, authenticated;

drop trigger if exists video_meetings_follow_booking on public.conference_bookings;
create trigger video_meetings_follow_booking
  after insert or update of starts_at, meeting_mode or delete on public.conference_bookings
  for each row execute function public.video_meetings_follow_booking();

-- The worker takes due rows one batch at a time (or one booking's row right after it's booked). A row stuck
-- mid-call for five minutes is taken again.
create or replace function public.claim_video_meetings(p_limit integer default 20, p_booking uuid default null)
returns setof public.video_meetings
language sql
security definer
set search_path = public
as $$
  update public.video_meetings v
  set state = case when v.state in ('remove', 'removing') then 'removing' else 'making' end,
      claimed_at = now(), tries = v.tries + 1, updated_at = now()
  where v.id in (
    select id from public.video_meetings
    where (p_booking is null or booking_id = p_booking)
      and ((state in ('needed', 'remove') and next_try_at <= now())
        or (state in ('making', 'removing') and claimed_at < now() - interval '5 minutes'))
    order by next_try_at
    limit p_limit
    for update skip locked
  )
  returning v.*;
$$;
revoke all on function public.claim_video_meetings(integer, uuid) from public, anon, authenticated;
grant execute on function public.claim_video_meetings(integer, uuid) to service_role;

-- A meeting was made or moved. Its details are kept either way; it counts as done only if the booking's time didn't
-- change while the call was out (then it's due again, and the next pass moves it).
create or replace function public.finish_video_meeting(p_id uuid, p_for_start timestamptz, p_meeting_id text, p_join_url text, p_passcode text)
returns text
language sql
security definer
set search_path = public
as $$
  update public.video_meetings
  set meeting_id = p_meeting_id, join_url = p_join_url, passcode = p_passcode, made_start = p_for_start,
      state = case when state = 'making' and target_start = p_for_start then 'made'
                   when state = 'making' then 'needed' else state end,
      last_error = null, next_try_at = now(), updated_at = now()
  where id = p_id
  returning state;
$$;
revoke all on function public.finish_video_meeting(uuid, timestamptz, text, text, text) from public, anon, authenticated;
grant execute on function public.finish_video_meeting(uuid, timestamptz, text, text, text) to service_role;

-- A call failed: try again later, waiting longer each time; after 8 tries a meeting to make is marked failed (the
-- organizer sees "No link yet"), and a meeting to remove keeps trying once a day.
create or replace function public.retry_video_meeting(p_id uuid, p_error text)
returns void
language sql
security definer
set search_path = public
as $$
  update public.video_meetings
  set state = case when state = 'removing' then 'remove'
                   when state = 'making' and tries >= 8 then 'failed'
                   when state = 'making' then 'needed' else state end,
      next_try_at = now() + least(interval '1 day', interval '1 minute' * power(2, least(tries, 11))),
      last_error = left(p_error, 300), updated_at = now()
  where id = p_id;
$$;
revoke all on function public.retry_video_meeting(uuid, text) from public, anon, authenticated;
grant execute on function public.retry_video_meeting(uuid, text) to service_role;

-- ---------------------------------------------------------------------------------------------------------------
-- Ready to publish: a link for each family needs the chosen account connected (redefined from 20270123000000)
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.conference_not_ready(ev uuid)
returns text
language sql stable security definer set search_path = public
as $$
  select case
    when not public.is_event_admin(ev) then 'Only the event''s hosts can publish it.'
    when s.event_id is null or s.times_saved_at is null then 'Save your meeting times first.'
    when s.schedule = 'weekly' and jsonb_array_length(s.weekly_hours) = 0 then 'Add your weekly hours first.'
    when s.meeting_modes is null then 'Choose where you''ll meet first.'
    when 'in_person' = any (s.meeting_modes) and coalesce(trim(e.venue_address), '') = ''
      then case when e.event_type::text = 'meeting' then 'Add the address first.' else 'Add your school''s address first.' end
    when 'in_person' = any (s.meeting_modes) and coalesce(trim(s.room), '') = '' then 'Add your room and directions first.'
    when 'video' = any (s.meeting_modes) and s.video_join in ('zoom', 'google') and not exists (
        select 1 from public.video_connections c
        where c.user_id = s.video_owner and c.provider = s.video_join and c.status = 'connected')
      then case when s.video_join = 'zoom' then 'Connect Zoom first.' else 'Connect Google first.' end
    when 'video' = any (s.meeting_modes) and s.video_join = 'one_link' and s.video_link is null then 'Add your meeting link first.'
    when 'video' = any (s.meeting_modes) and s.video_join = 'one_link' and not s.waiting_room_confirmed
      then 'Tick that your meeting has a waiting room and runs the whole time.'
  end
  from events e
  left join conference_settings s on s.event_id = e.id
  where e.id = ev;
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- Switching how families join, with people already booked (code review): to a meeting for each booking, every upcoming
-- video booking gets one and is owed a "Your meeting link" email; back to one link, the meetings we made are removed.
-- ---------------------------------------------------------------------------------------------------------------
create or replace function public.video_meetings_follow_settings()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.video_join in ('zoom', 'google') and new.video_owner is not null then
    insert into public.video_meetings (booking_id, event_id, provider, owner_user, target_start, link_owed)
    select b.id, b.event_id, new.video_join, new.video_owner, b.starts_at, true
    from public.conference_bookings b
    where b.event_id = new.event_id and b.meeting_mode = 'video' and b.starts_at > now()
      and coalesce(b.parents -> 0 ->> 'email', '') not like '%@demo.fieldcommandevents.com'
    on conflict (booking_id) where booking_id is not null do nothing;
  elsif new.video_join = 'one_link' then
    update public.video_meetings
    set state = 'remove', booking_id = null, tries = 0, next_try_at = now(), updated_at = now()
    where event_id = new.event_id and booking_id is not null and meeting_id is not null;
    delete from public.video_meetings where event_id = new.event_id and booking_id is not null and meeting_id is null;
  end if;
  return new;
end;
$$;
revoke all on function public.video_meetings_follow_settings() from public, anon, authenticated;

drop trigger if exists video_meetings_follow_settings on public.conference_settings;
create trigger video_meetings_follow_settings
  after update of video_join, video_owner on public.conference_settings
  for each row
  when (old.video_join is distinct from new.video_join or old.video_owner is distinct from new.video_owner)
  execute function public.video_meetings_follow_settings();
