-- =============================================================================
-- Spin to win at the TMEA booth, part 2 (brief docs/design-briefs/2026-12-24-tmea-spin-and-prize-page.md): the booth
-- laptop, claim codes, the Event Day Kit drawing, and the booth screen. Needs 20270312000000_tmea_spin.sql.
--
--   * booth_devices: a pass for the laptop on the wheel, and one for each monitor. The device's httpOnly cookie holds a
--     secret; only its hash is here. A new laptop pass turns the old laptop off. The laptop's PIN is kept as a slow
--     hash. The monitor's pass only reads: first names and last initials.
--   * Laptop spins go through booth_spin() and booth_student_spin(), which gain p_laptop: the prize counts as handed
--     out at the spin. A laptop that's offline picks from the stock it last saw and sends the spin later with its prize
--     and time, so nobody is lost. The old, shorter calls still work.
--   * booth_draws: every name drawn, which kind ("now": must be at the booth; "timed": 10 minutes to get there), and
--     what came of it. A name is drawn only by admin_booth_draw(), weighted by entries, never a past winner, and never
--     someone already drawn that day. campaigns.drawing_kits is how many kits are left: marking someone as won takes
--     one, and anyone we're waiting for holds one.
--   * Claim codes: admins look one up, or find a person, and mark the prize as picked up (or undo it).
--   * booth_prize_page() says when their name was drawn. purge_booth() deletes the new rows too.
--
-- Safe to run twice.
-- =============================================================================

-- 1. Tables ----------------------------------------------------------------------------------------------------
create table if not exists public.booth_devices (
  id            uuid primary key default gen_random_uuid(),
  campaign      text not null references public.campaigns (key) on update cascade on delete cascade,
  kind          text not null check (kind in ('laptop', 'screen')),
  token_hash    text not null check (char_length(token_hash) = 64),
  pin_hash      text check (kind = 'laptop' or pin_hash is null),
  started_by    uuid references auth.users (id) on delete set null,
  started_at    timestamptz not null default now(),
  last_seen_at  timestamptz not null default now(),
  -- People saved on the laptop who aren't here yet, as it last said.
  waiting       int not null default 0 check (waiting >= 0),
  wrong_tries   int not null default 0,
  locks         int not null default 0,
  locked_until  timestamptz,
  ended_at      timestamptz
);
create unique index if not exists booth_devices_one_laptop on public.booth_devices (campaign) where kind = 'laptop' and ended_at is null;

-- The email they're owed is about an empty wheel, not a prize. A saved spin can arrive a day later, so the day can't say.
alter table public.booth_entrants add column if not exists email_out boolean not null default false;

-- Spins an offline laptop did for someone who had already spun that day, so sending one twice counts once.
create table if not exists public.booth_laptop_repeats (
  id        uuid primary key,
  campaign  text not null references public.campaigns (key) on update cascade on delete cascade
);

create table if not exists public.booth_draws (
  -- Made by the admin's page, so sending again never draws a second name.
  id               uuid primary key,
  campaign         text not null references public.campaigns (key) on update cascade on delete cascade,
  day              date not null,
  entrant_id       uuid not null references public.booth_entrants (id) on delete cascade,
  kind             text not null check (kind in ('now', 'timed')),
  status           text not null default 'waiting' check (status in ('waiting', 'won', 'not_here')),
  drawn_at         timestamptz not null default now(),
  -- When a timed winner has to be at the booth. Past it, they're too late (booth_draw_state).
  until            timestamptz,
  decided_at       timestamptz,
  drawn_by         uuid references auth.users (id) on delete set null,
  -- The names that roll past before it lands, as the screen shows them ("Dana W.").
  reel             text[] not null default '{}',
  email_tried_at   timestamptz,
  email_tries      int not null default 0,
  email_sent_at    timestamptz,
  email_failed     boolean not null default false,
  unique (entrant_id, day)
);
create index if not exists booth_draws_campaign_idx on public.booth_draws (campaign, day);

do $$
declare t text;
begin
  foreach t in array array['booth_devices', 'booth_laptop_repeats', 'booth_draws'] loop
    -- No policies: nobody signed in or out reads these directly. The functions below and the server's key do.
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;

-- The kind of winner picked for the next draw: the booth screen says it before a name comes up.
alter table public.campaigns add column if not exists booth_armed text, add column if not exists booth_armed_at timestamptz;
alter table public.campaigns drop constraint if exists campaigns_booth_armed_check;
alter table public.campaigns add constraint campaigns_booth_armed_check check (booth_armed is null or booth_armed in ('now', 'timed'));

-- 2. Small pieces ----------------------------------------------------------------------------------------------
-- waiting, won, not_here, or late: a timed winner whose time ran out.
create or replace function public.booth_draw_state(p_status text, p_until timestamptz)
returns text
language sql stable set search_path = public
as $$ select case when p_status = 'waiting' and p_until is not null and now() >= p_until then 'late' else p_status end; $$;
revoke execute on function public.booth_draw_state(text, timestamptz) from public, anon, authenticated;
grant execute on function public.booth_draw_state(text, timestamptz) to service_role;

-- "Dana W." for the booth screen.
create or replace function public.booth_short_name(p_name text)
returns text
language sql immutable set search_path = public
as $$
  select left(w[1], 16) || case when cardinality(w) > 1 then ' ' || upper(left(w[cardinality(w)], 1)) || '.' else '' end
    from (select regexp_split_to_array(btrim(p_name), '\s+') as w) x;
$$;
revoke execute on function public.booth_short_name(text) from public, anon, authenticated;
grant execute on function public.booth_short_name(text) to service_role;

-- The booth day a laptop's saved spin belongs to: its own day, or the nearest one before it, so nobody is ever lost.
create or replace function public.booth_laptop_day(p_campaign text, p_at timestamptz)
returns date
language sql stable security definer set search_path = public
as $$
  select coalesce((select max(day) from booth_days where campaign = p_campaign and day <= (p_at at time zone 'America/Chicago')::date),
                  (select min(day) from booth_days where campaign = p_campaign));
$$;
revoke execute on function public.booth_laptop_day(text, timestamptz) from public, anon, authenticated;
grant execute on function public.booth_laptop_day(text, timestamptz) to service_role;

-- Who can be drawn on a day, and their entries: nobody who has won, and nobody already drawn that day.
create or replace function public.booth_in_drawing(p_campaign text, p_day date)
returns table (entrant uuid, entries int)
language sql stable security definer set search_path = public
as $$
  select e.id, sum(n.amount)::int
    from booth_entrants e join booth_entries n on n.entrant_id = e.id
   where e.campaign = p_campaign
     and not exists (select 1 from booth_draws d where d.entrant_id = e.id and (d.status = 'won' or d.day = p_day))
   group by e.id;
$$;
revoke execute on function public.booth_in_drawing(text, date) from public, anon, authenticated;
grant execute on function public.booth_in_drawing(text, date) to service_role;

-- Kits held for people we're waiting for.
create or replace function public.booth_kits_held(p_campaign text)
returns int
language sql stable security definer set search_path = public
as $$
  select count(*)::int from booth_draws
   where campaign = p_campaign and day = (now() at time zone 'America/Chicago')::date and public.booth_draw_state(status, until) = 'waiting';
$$;
revoke execute on function public.booth_kits_held(text) from public, anon, authenticated;
grant execute on function public.booth_kits_held(text) to service_role;

-- 3. A spin, now from the laptop too ---------------------------------------------------------------------------
-- booth_spin() and booth_student_spin() from 20270312000000_tmea_spin.sql, with the laptop's own arguments: p_laptop
-- (handed out at the spin), and for a spin it did offline, p_at (when) and p_prize (which; none if it had run out).
-- p_new_token is the prize page link the laptop already showed as a QR code. Only booth_laptop_spin() sends them.
drop function if exists public.booth_spin(text, uuid, text, text, text, text, text, boolean, text, text, text);
drop function if exists public.booth_spin(text, uuid, text, text, text, text, text, boolean, text, text, text, boolean, uuid, timestamptz, text);
create function public.booth_spin(
  p_campaign text, p_spin uuid, p_name text, p_email text, p_school text, p_role text, p_role_other text,
  p_news boolean, p_poll text, p_source text default null, p_token text default null,
  p_laptop boolean default false, p_prize uuid default null, p_at timestamptz default null, p_new_token text default null)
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
    -- The laptop gave up waiting for that answer and handed out another prize: what it handed out is what counts.
    if p_laptop and p_prize is not null then
      update booth_spins set prize_id = p_prize where id = p_spin and prize_id <> p_prize
         and exists (select 1 from booth_prizes where id = p_prize and campaign = c.key);
      if found then
        -- Their email named the other prize.
        update booth_entrants set email_owed_at = now(), email_tries = 0, email_failed = false, email_out = false where id = who.id;
      end if;
    end if;
    return public.booth_spin_done(c.key, p_spin);
  end if;
  if p_laptop and exists (select 1 from booth_laptop_repeats where id = p_spin) then
    return jsonb_build_object('status', 'again', 'resent', false, 'own', false);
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

  v_day := case when p_laptop and p_at is not null then public.booth_laptop_day(c.key, p_at) else public.booth_spin_day(c.key) end;
  if v_day is null then
    return jsonb_build_object('status', 'closed');
  end if;

  select * into who from booth_entrants where campaign = c.key and email = v_email for update;
  if who.id is not null and exists (select 1 from booth_spins where entrant_id = who.id and day = v_day) then
    -- An offline laptop couldn't know, and handed out a second prize: it still comes off that day's stock, once.
    if p_laptop and p_prize is not null then
      insert into booth_laptop_repeats (id, campaign) values (p_spin, c.key);
      insert into booth_prize_days as x (prize_id, day, amount)
      select id, v_day, -1 from booth_prizes where id = p_prize and campaign = c.key
      on conflict (prize_id, day) do update set amount = greatest(-999, x.amount - 1);
    end if;
    -- Their link goes to that email again, at most three times a day and 10 minutes apart.
    if (who.email_sent_at is null or who.email_sent_at < now() - interval '10 minutes')
       and (who.resends_day is distinct from v_day or who.resends < 3) then
      update booth_entrants
         set email_owed_at = now(), email_tries = 0, email_failed = false, email_out = false,
             resends = case when resends_day = v_day then resends + 1 else 1 end, resends_day = v_day
       where id = who.id;
      return jsonb_build_object('status', 'again', 'resent', true, 'own', who.token is not distinct from p_token, 'entrant', who.id);
    end if;
    return jsonb_build_object('status', 'again', 'resent', false, 'own', who.token is not distinct from p_token, 'entrant', who.id);
  end if;

  -- The booth's own cap, far above a busy hour: past it something is wrong, and the server's alert says so.
  if not p_laptop and who.id is null and (select count(*) from booth_entrants where campaign = c.key and created_at > now() - interval '1 hour') >= 600 then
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
    insert into booth_entrants (campaign, email, name, school, role, role_other, poll, poll_day, request_id, token)
    values (c.key, v_email, v_name, v_school, p_role, v_other, v_poll, case when v_poll is not null then v_day end, card,
            case when p_laptop and p_new_token ~ '^[0-9a-f]{64}$' and not exists (select 1 from booth_entrants where token = p_new_token)
                 then p_new_token else replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') end)
    returning * into who;
  elsif who.poll is null and v_poll is not null then
    update booth_entrants set poll = v_poll, poll_day = v_day where id = who.id;
  end if;
  insert into booth_entries (entrant_id, kind, amount) values (who.id, 'form', 1) on conflict do nothing;
  if p_news then
    insert into booth_entries (entrant_id, kind, amount) values (who.id, 'news', 1) on conflict do nothing;
  end if;

  -- A spin the laptop did offline already has its prize (or found none left).
  if p_laptop and p_at is not null then
    prize := (select id from booth_prizes where id = p_prize and campaign = c.key);
  else
    prize := public.booth_pick(c.key, v_day, false);
  end if;
  if prize is null then
    -- Nothing left to win: no spin is used, so they can spin if more prizes come out today. The email goes once.
    if who.email_owed_at is null or (who.email_owed_at at time zone 'America/Chicago')::date < v_day then
      update booth_entrants set email_owed_at = now(), email_tries = 0, email_failed = false, email_out = true where id = who.id;
    end if;
    return jsonb_build_object('status', 'out', 'token', case when own then who.token end, 'entrant', who.id);
  end if;

  loop
    bytes := uuid_send(gen_random_uuid());
    select string_agg(substr(letters, get_byte(bytes, i) % 32 + 1, 1), '' order by i) into v_code from generate_series(0, 5) i;
    exit when not exists (select 1 from booth_spins where code = v_code);
  end loop;
  insert into booth_spins (id, entrant_id, campaign, day, prize_id, code, own_page, picked_up_at)
  values (p_spin, who.id, c.key, v_day, prize, v_code, coalesce(own, false), case when p_laptop then coalesce(p_at, now()) end);
  update booth_entrants set email_owed_at = now(), email_tries = 0, email_failed = false, email_out = false where id = who.id;
  return public.booth_spin_done(c.key, p_spin);
end;
$$;
revoke execute on function public.booth_spin(text, uuid, text, text, text, text, text, boolean, text, text, text, boolean, uuid, timestamptz, text) from public, anon, authenticated;
grant execute on function public.booth_spin(text, uuid, text, text, text, text, text, boolean, text, text, text, boolean, uuid, timestamptz, text) to service_role;

drop function if exists public.booth_student_spin(text, uuid, text, text, text);
drop function if exists public.booth_student_spin(text, uuid, text, text, text, boolean, uuid, timestamptz);
create function public.booth_student_spin(p_campaign text, p_spin uuid, p_level text, p_part text, p_poll text,
  p_laptop boolean default false, p_prize uuid default null, p_at timestamptz default null)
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
    v_day := case when p_laptop and p_at is not null then public.booth_laptop_day(c.key, p_at) else public.booth_spin_day(c.key) end;
    if v_day is null then
      return jsonb_build_object('status', 'closed');
    end if;
    if (select count(*) from booth_student_spins where campaign = c.key and day = v_day) >= 4000 and not p_laptop then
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
    if p_laptop and p_at is not null then
      prize := (select id from booth_prizes where id = p_prize and campaign = c.key);
    else
      prize := public.booth_pick(c.key, v_day, true);
    end if;
    insert into booth_student_spins (id, campaign, day, prize_id) values (p_spin, c.key, v_day, prize);
  else
    if p_laptop and p_prize is not null then
      update booth_student_spins set prize_id = p_prize where id = p_spin and exists (select 1 from booth_prizes where id = p_prize and campaign = c.key)
      returning * into had;
    end if;
    prize := had.prize_id;
  end if;
  if prize is null then
    return jsonb_build_object('status', 'out');
  end if;
  return jsonb_build_object('status', 'won', 'prize', (select name from booth_prizes where id = prize));
end;
$$;
revoke execute on function public.booth_student_spin(text, uuid, text, text, text, boolean, uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.booth_student_spin(text, uuid, text, text, text, boolean, uuid, timestamptz) to service_role;

-- 4. The laptop and the monitor --------------------------------------------------------------------------------
-- An admin turns this computer into the booth laptop, or opens the booth screen on it. The secret and the PIN arrive
-- already hashed. A new laptop turns the old one off (what's saved on it can still be sent). Logged.
create or replace function public.admin_start_booth_device(p_campaign text, p_kind text, p_token_hash text, p_pin_hash text default null)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_id uuid;
begin
  if not public.is_platform_admin() then
    raise exception 'Only Field Command Events admins can run the booth' using errcode = '42501';
  end if;
  if not exists (select 1 from campaigns where key = p_campaign) or coalesce(p_kind, '') not in ('laptop', 'screen')
     or char_length(coalesce(p_token_hash, '')) <> 64 or (p_kind = 'laptop') <> (char_length(coalesce(p_pin_hash, '')) >= 40) then
    raise exception 'Something went wrong. Reload the page and try again' using errcode = 'P0001';
  end if;
  if p_kind = 'laptop' then
    perform pg_advisory_xact_lock(hashtext('booth-laptop:' || p_campaign));
    update booth_devices set ended_at = now() where campaign = p_campaign and kind = 'laptop' and ended_at is null;
  end if;
  insert into booth_devices (campaign, kind, token_hash, pin_hash, started_by) values (p_campaign, p_kind, p_token_hash, p_pin_hash, auth.uid())
  returning id into v_id;
  insert into admin_log (admin_id, action, details)
  values (auth.uid(), case p_kind when 'laptop' then 'booth_laptop_started' else 'booth_screen_opened' end, '{}');
  return v_id;
end;
$$;
revoke execute on function public.admin_start_booth_device(text, text, text, text) from public, anon;
grant execute on function public.admin_start_booth_device(text, text, text, text) to authenticated;

-- A new PIN for the laptop that's running (forgotten, or locked).
create or replace function public.admin_set_booth_pin(p_campaign text, p_pin_hash text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Only Field Command Events admins can run the booth' using errcode = '42501';
  end if;
  if char_length(coalesce(p_pin_hash, '')) < 40 then
    raise exception 'Something went wrong. Reload the page and try again' using errcode = 'P0001';
  end if;
  update booth_devices set pin_hash = p_pin_hash, wrong_tries = 0, locks = 0, locked_until = null
   where campaign = p_campaign and kind = 'laptop' and ended_at is null;
  if not found then
    raise exception 'Booth mode isn''t running on a laptop right now' using errcode = 'P0001';
  end if;
end;
$$;
revoke execute on function public.admin_set_booth_pin(text, text) from public, anon;
grant execute on function public.admin_set_booth_pin(text, text) to authenticated;

-- The laptop says it's here, how many people it still has to send, and gets the hours and stock to work from. Null: this
-- device has no pass.
create or replace function public.booth_laptop_ping(p_device uuid, p_token_hash text, p_waiting int)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  d booth_devices;
  c campaigns;
  v_day date;
begin
  update booth_devices set last_seen_at = now(), waiting = least(greatest(coalesce(p_waiting, 0), 0), 9999)
   where id = p_device and token_hash = p_token_hash and kind = 'laptop' returning * into d;
  if d.id is null then
    return null;
  end if;
  select * into c from campaigns where key = d.campaign;
  v_day := (public.booth_moment(c.key) ->> 'day')::date;
  return jsonb_build_object(
    'on', d.ended_at is null, 'locked_until', d.locked_until, 'page', public.booth_page(c.page_path),
    'stock', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'audience', p.audience, 'left', public.booth_left(p.id, v_day)) order by p.created_at, p.id)
                         from booth_prizes p where p.campaign = c.key and p.removed_at is null), '[]'));
end;
$$;
revoke execute on function public.booth_laptop_ping(uuid, text, int) from public, anon, authenticated;
grant execute on function public.booth_laptop_ping(uuid, text, int) to service_role;

-- The pass a laptop spin needs, and when it happened: a saved spin's time is kept between the first time
-- any laptop started (a laptop started again can still hold yesterday's spins) and now. A
-- laptop that was turned off can still send what it saved before that, for two days.
create or replace function public.booth_laptop_pass(p_device uuid, p_token_hash text, p_at timestamptz, out campaign text, out at timestamptz)
language plpgsql stable security definer set search_path = public
as $$
declare
  d booth_devices;
begin
  select * into d from booth_devices where id = p_device and token_hash = p_token_hash and kind = 'laptop';
  if d.id is null or (d.ended_at is not null and (p_at is null or d.ended_at < now() - interval '2 days')) then
    return;
  end if;
  campaign := d.campaign;
  at := greatest((select min(started_at) from booth_devices x where x.campaign = d.campaign and x.kind = 'laptop'), least(p_at, coalesce(d.ended_at, now())));
  if p_at is null then
    at := null;
  end if;
end;
$$;
revoke execute on function public.booth_laptop_pass(uuid, text, timestamptz) from public, anon, authenticated;
grant execute on function public.booth_laptop_pass(uuid, text, timestamptz) to service_role;

create or replace function public.booth_laptop_spin(
  p_device uuid, p_token_hash text, p_spin uuid, p_name text, p_email text, p_school text, p_role text, p_role_other text,
  p_news boolean, p_poll text, p_at timestamptz default null, p_prize uuid default null, p_new_token text default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  pass record;
  r jsonb;
begin
  select * into pass from public.booth_laptop_pass(p_device, p_token_hash, p_at);
  if pass.campaign is null then
    return jsonb_build_object('status', 'ended');
  end if;
  r := public.booth_spin(pass.campaign, p_spin, p_name, p_email, p_school, p_role, p_role_other, p_news, p_poll, 'booth laptop', null, true, p_prize, pass.at, p_new_token);
  return r || jsonb_build_object('entries', (select coalesce(sum(amount), 0) from booth_entries where entrant_id = (r ->> 'entrant')::uuid));
end;
$$;
revoke execute on function public.booth_laptop_spin(uuid, text, uuid, text, text, text, text, text, boolean, text, timestamptz, uuid, text) from public, anon, authenticated;
grant execute on function public.booth_laptop_spin(uuid, text, uuid, text, text, text, text, text, boolean, text, timestamptz, uuid, text) to service_role;

create or replace function public.booth_laptop_student_spin(p_device uuid, p_token_hash text, p_spin uuid, p_level text, p_part text, p_poll text, p_at timestamptz default null, p_prize uuid default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  pass record;
begin
  select * into pass from public.booth_laptop_pass(p_device, p_token_hash, p_at);
  if pass.campaign is null then
    return jsonb_build_object('status', 'ended');
  end if;
  return public.booth_student_spin(pass.campaign, p_spin, p_level, p_part, p_poll, true, p_prize, pass.at);
end;
$$;
revoke execute on function public.booth_laptop_student_spin(uuid, text, uuid, text, text, text, timestamptz, uuid) from public, anon, authenticated;
grant execute on function public.booth_laptop_student_spin(uuid, text, uuid, text, text, text, timestamptz, uuid) to service_role;

-- A PIN try is counted before the server checks it, so two at once can't slip past the lock. Five wrong lock it for a
-- minute, then longer each time, up to 15. Null: no running laptop with this pass.
create or replace function public.booth_pin_try(p_device uuid, p_token_hash text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  d booth_devices;
begin
  select * into d from booth_devices where id = p_device and token_hash = p_token_hash and kind = 'laptop' and ended_at is null for update;
  if d.id is null then
    return null;
  end if;
  if d.locked_until > now() then
    return jsonb_build_object('locked', true, 'locked_until', d.locked_until);
  end if;
  update booth_devices
     set wrong_tries = (d.wrong_tries + 1) % 5, locks = d.locks + case when d.wrong_tries >= 4 then 1 else 0 end,
         locked_until = case when d.wrong_tries >= 4 then now() + least(15, (2 ^ least(d.locks, 4))::int) * interval '1 minute' end
   where id = d.id returning * into d;
  return jsonb_build_object('locked', false, 'pin_hash', d.pin_hash, 'locked_until', d.locked_until);
end;
$$;
revoke execute on function public.booth_pin_try(uuid, text) from public, anon, authenticated;
grant execute on function public.booth_pin_try(uuid, text) to service_role;

create or replace function public.booth_laptop_end(p_device uuid, p_token_hash text)
returns void
language sql security definer set search_path = public
as $$ update booth_devices set ended_at = coalesce(ended_at, now()) where id = p_device and token_hash = p_token_hash and kind = 'laptop'; $$;
revoke execute on function public.booth_laptop_end(uuid, text) from public, anon, authenticated;
grant execute on function public.booth_laptop_end(uuid, text) to service_role;

-- What the monitor shows: the next drawing, the kind picked, and today's newest draw. First names and last initials only.
-- Null: this device has no pass, or the convention is over.
create or replace function public.booth_screen(p_device uuid, p_token_hash text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  d booth_devices;
  c campaigns;
  today date := (now() at time zone 'America/Chicago')::date;
begin
  select * into d from booth_devices where id = p_device and token_hash = p_token_hash and kind = 'screen' and ended_at is null;
  select * into c from campaigns where key = d.campaign;
  if d.id is null or today > c.convention_ends_on then
    return null;
  end if;
  update booth_devices set last_seen_at = now() where id = d.id and last_seen_at < now() - interval '30 seconds';
  return jsonb_build_object(
    'page', public.booth_page(c.page_path), 'people', (select count(*) from public.booth_in_drawing(c.key, today)),
    'armed', case when c.booth_armed_at > now() - interval '15 minutes' then c.booth_armed end, 'armed_at', c.booth_armed_at,
    'draws', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name', public.booth_short_name(e.name), 'kind', x.kind, 'until', x.until,
                                                           'status', public.booth_draw_state(x.status, x.until), 'drawn_at', x.drawn_at, 'decided_at', x.decided_at,
                                                           'reel', x.reel) order by x.drawn_at desc)
                         from booth_draws x join booth_entrants e on e.id = x.entrant_id where x.campaign = c.key and x.day = today), '[]'));
end;
$$;
revoke execute on function public.booth_screen(uuid, text) from public, anon, authenticated;
grant execute on function public.booth_screen(uuid, text) to service_role;

-- 5. The drawing -----------------------------------------------------------------------------------------------
-- What the drawing pages and the Booth page show: who's in it, the kits, every name drawn, and the laptop.
create or replace function public.admin_booth_floor(p_path text)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  c campaigns;
  today date := (now() at time zone 'America/Chicago')::date;
begin
  if not public.is_platform_admin() then
    raise exception 'Only Field Command Events admins can run the booth' using errcode = '42501';
  end if;
  select * into c from campaigns where page_path = p_path;
  if c.key is null then
    return null;
  end if;
  return jsonb_build_object(
    'now', now(), 'people', (select count(*) from public.booth_in_drawing(c.key, today)),
    'entries', (select coalesce(sum(entries), 0) from public.booth_in_drawing(c.key, today)),
    'held', public.booth_kits_held(c.key), 'kits_left', greatest(0, c.drawing_kits - public.booth_kits_held(c.key)),
    'armed', case when c.booth_armed_at > now() - interval '15 minutes' then c.booth_armed end,
    'laptop', (select jsonb_build_object('started_at', started_at, 'last_seen_at', last_seen_at, 'waiting', waiting)
                 from booth_devices where campaign = c.key and kind = 'laptop' and ended_at is null),
    'draws', coalesce((select jsonb_agg(jsonb_build_object(
                                'id', x.id, 'day', x.day, 'kind', x.kind, 'until', x.until, 'status', public.booth_draw_state(x.status, x.until),
                                'drawn_at', x.drawn_at, 'decided_at', x.decided_at, 'reel', x.reel, 'email_failed', x.email_failed, 'emailed', x.email_sent_at is not null,
                                'name', e.name, 'school', e.school, 'role', e.role, 'role_other', e.role_other,
                                'entries', (select coalesce(sum(amount), 0) from booth_entries where entrant_id = e.id)) order by x.drawn_at desc)
                         from booth_draws x join booth_entrants e on e.id = x.entrant_id where x.campaign = c.key), '[]'));
end;
$$;
revoke execute on function public.admin_booth_floor(text) from public, anon;
grant execute on function public.admin_booth_floor(text) to authenticated;

-- Picks the kind of winner: only changes what the booth screen says. Null clears it.
create or replace function public.admin_arm_booth(p_campaign text, p_kind text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Only Field Command Events admins can run the booth' using errcode = '42501';
  end if;
  if p_kind is not null and p_kind not in ('now', 'timed') then
    raise exception 'Pick a kind of winner first' using errcode = 'P0001';
  end if;
  update campaigns set booth_armed = p_kind, booth_armed_at = case when p_kind is not null then now() end where key = p_campaign;
end;
$$;
revoke execute on function public.admin_arm_booth(text, text) from public, anon;
grant execute on function public.admin_arm_booth(text, text) to authenticated;

-- Draws one name: each entry has the same chance. The page makes up the draw's id, so a second try after a dropped
-- connection returns the same draw.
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
          case when p_kind = 'timed' then date_trunc('minute', now() + interval '10 minutes 59 seconds') end, auth.uid(), coalesce(names, '{}'));
  update campaigns set booth_armed = null, booth_armed_at = null where key = c.key;
  return p_draw;
end;
$$;
revoke execute on function public.admin_booth_draw(text, uuid, text) from public, anon;
grant execute on function public.admin_booth_draw(text, uuid, text) to authenticated;

-- They're here (won), they're not (not_here), or undo either. Won takes a kit, and undo gives it back. A tap that lands
-- within a minute of a timed winner's time still counts. Doing the same thing twice changes nothing.
create or replace function public.admin_decide_booth_draw(p_draw uuid, p_what text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  x booth_draws;
  who text;
begin
  if not public.is_platform_admin() then
    raise exception 'Only Field Command Events admins can run the booth' using errcode = '42501';
  end if;
  select * into x from booth_draws where id = p_draw;
  perform pg_advisory_xact_lock(hashtext('booth:' || coalesce(x.campaign, '')));
  select * into x from booth_draws where id = p_draw for update;
  if x.id is null then
    raise exception 'We can''t find that draw' using errcode = 'P0001';
  end if;
  select public.booth_short_name(name) into who from booth_entrants where id = x.entrant_id;
  if coalesce(p_what, '') not in ('won', 'not_here', 'undo') then
    raise exception 'Something went wrong. Reload the page and try again' using errcode = 'P0001';
  end if;
  if p_what = x.status or (p_what = 'undo' and x.status = 'waiting') then
    return;
  end if;
  if x.day <> (now() at time zone 'America/Chicago')::date then
    raise exception 'That draw was on another day, so it can''t change now' using errcode = 'P0001';
  end if;
  if p_what = 'undo' then
    if x.status = 'won' then
      update campaigns set drawing_kits = least(100, drawing_kits + 1) where key = x.campaign;
    elsif (select drawing_kits from campaigns where key = x.campaign) - public.booth_kits_held(x.campaign) < 1
       or exists (select 1 from booth_draws where campaign = x.campaign and day = x.day and kind = 'now' and status = 'waiting') then
      raise exception 'You''ve drawn someone else since, so this can''t be undone' using errcode = 'P0001';
    end if;
    -- Back to asking if they're here; a time that has run out no longer counts.
    update booth_draws set status = 'waiting', decided_at = null, kind = case when until > now() then kind else 'now' end, until = case when until > now() then until end
     where id = x.id;
    return;
  end if;
  if x.status <> 'waiting' then
    raise exception '% is already marked. Undo that first', who using errcode = 'P0001';
  end if;
  if p_what = 'won' then
    if x.until is not null and now() >= x.until + interval '1 minute' then
      raise exception 'Their time ran out at %', to_char(x.until at time zone 'America/Chicago', 'FMHH12:MI AM') using errcode = 'P0001';
    end if;
    if (select drawing_kits from campaigns where key = x.campaign) - public.booth_kits_held(x.campaign)
       + (case when public.booth_draw_state(x.status, x.until) = 'waiting' then 1 else 0 end) < 1 then
      raise exception 'There are no kits left' using errcode = 'P0001';
    end if;
    update campaigns set drawing_kits = greatest(0, drawing_kits - 1) where key = x.campaign;
    insert into admin_log (admin_id, action, details) values (auth.uid(), 'booth_kit_won', jsonb_build_object('name', who));
  end if;
  update booth_draws set status = p_what, decided_at = now() where id = x.id;
end;
$$;
revoke execute on function public.admin_decide_booth_draw(uuid, text) from public, anon;
grant execute on function public.admin_decide_booth_draw(uuid, text) to authenticated;

-- The email to a timed winner, claimed so it's sent once: four tries, only while they still have time.
create or replace function public.booth_claim_draw_email(p_draw uuid)
returns jsonb
language sql volatile security definer set search_path = public
as $$
  with took as (
    update booth_draws set email_tried_at = now(), email_tries = email_tries + 1
     where id = p_draw and kind = 'timed' and status = 'waiting' and until > now() and email_sent_at is null and email_tries < 4
       and (email_tried_at is null or email_failed or email_tried_at < now() - interval '30 seconds')
    returning entrant_id, until, day)
  select jsonb_build_object('email', e.email, 'token', e.token, 'until', t.until, 'day', t.day) from took t join booth_entrants e on e.id = t.entrant_id;
$$;
revoke execute on function public.booth_claim_draw_email(uuid) from public, anon, authenticated;
grant execute on function public.booth_claim_draw_email(uuid) to service_role;

create or replace function public.booth_draw_email_done(p_draw uuid, p_sent boolean)
returns void
language sql volatile security definer set search_path = public
as $$ update booth_draws set email_sent_at = case when p_sent then now() end, email_failed = not coalesce(p_sent, false) where id = p_draw; $$;
revoke execute on function public.booth_draw_email_done(uuid, boolean) from public, anon, authenticated;
grant execute on function public.booth_draw_email_done(uuid, boolean) to service_role;

-- 6. Claim codes -----------------------------------------------------------------------------------------------
-- One spin as the counter sees it. good: hand it over. used: picked up. late: it went back on the wheel at closing
-- (with the 15 minutes the prize page allows).
create or replace function public.booth_spin_card(p_spin uuid)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object('spin', s.id, 'code', s.code, 'prize', p.name, 'name', e.name, 'school', e.school, 'day', s.day, 'picked_up_at', s.picked_up_at,
           'status', case when s.picked_up_at is not null then 'used'
                          when (now() at time zone 'America/Chicago') >= s.day + coalesce(d.closes_at, time '23:59') + interval '15 minutes' then 'late'
                          else 'good' end)
    from booth_spins s join booth_entrants e on e.id = s.entrant_id join booth_prizes p on p.id = s.prize_id
    left join booth_days d on d.campaign = s.campaign and d.day = s.day
   where s.id = p_spin;
$$;
revoke execute on function public.booth_spin_card(uuid) from public, anon, authenticated;
grant execute on function public.booth_spin_card(uuid) to service_role;

create or replace function public.admin_booth_code(p_campaign text, p_code text)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Only Field Command Events admins can run the booth' using errcode = '42501';
  end if;
  return (select public.booth_spin_card(id) from booth_spins
           where campaign = p_campaign and code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')));
end;
$$;
revoke execute on function public.admin_booth_code(text, text) from public, anon;
grant execute on function public.admin_booth_code(text, text) to authenticated;

-- People by part of their name or email, with their newest prize. Nobody until 2 letters are typed.
create or replace function public.admin_booth_find(p_campaign text, p_q text)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  q text := lower(btrim(regexp_replace(coalesce(p_q, ''), '\s+', ' ', 'g')));
begin
  if not public.is_platform_admin() then
    raise exception 'Only Field Command Events admins can run the booth' using errcode = '42501';
  end if;
  if char_length(q) < 2 then
    return '[]';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'school', t.school, 'card', (
                     select public.booth_spin_card(s.id) from booth_spins s where s.entrant_id = t.id order by s.day desc limit 1)) order by lower(t.name), t.id)
                     from (select * from booth_entrants e where e.campaign = p_campaign and (strpos(lower(e.name), q) > 0 or strpos(e.email, q) > 0)
                            order by lower(e.name), e.id limit 20) t), '[]');
end;
$$;
revoke execute on function public.admin_booth_find(text, text) from public, anon;
grant execute on function public.admin_booth_find(text, text) to authenticated;

-- Marks a prize as picked up, or undoes it. `done` says if this call changed it: false when someone else got there first.
create or replace function public.admin_booth_pick_up(p_spin uuid, p_undo boolean default false)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  card jsonb;
  n int := 0;
begin
  if not public.is_platform_admin() then
    raise exception 'Only Field Command Events admins can run the booth' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('booth:' || coalesce((select campaign from booth_spins where id = p_spin), '')));
  card := public.booth_spin_card(p_spin);
  if card is null then
    raise exception 'We can''t find that prize' using errcode = 'P0001';
  end if;
  if coalesce(p_undo, false) then
    update booth_spins set picked_up_at = null where id = p_spin and picked_up_at is not null;
    get diagnostics n = row_count;
  elsif card ->> 'status' = 'good' then
    update booth_spins set picked_up_at = now() where id = p_spin and picked_up_at is null;
    get diagnostics n = row_count;
  end if;
  return public.booth_spin_card(p_spin) || jsonb_build_object('done', n > 0);
end;
$$;
revoke execute on function public.admin_booth_pick_up(uuid, boolean) from public, anon;
grant execute on function public.admin_booth_pick_up(uuid, boolean) to authenticated;

-- 7. The prize page, and deleting ------------------------------------------------------------------------------
-- booth_prize_page() and purge_booth() from 20270312000000_tmea_spin.sql, with the drawing and the new tables.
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
               from booth_draws d where d.entrant_id = e.id order by d.drawn_at desc limit 1))
    from booth_entrants e join campaigns c on c.key = e.campaign
   where e.token = p_token;
$$;
revoke execute on function public.booth_prize_page(text) from public, anon, authenticated;
grant execute on function public.booth_prize_page(text) to service_role;

create or replace function public.purge_booth()
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  n int;
begin
  delete from booth_student_spins s using campaigns c
   where c.key = s.campaign and c.convention_ends_on + 90 < (now() at time zone 'America/Chicago')::date;
  delete from booth_laptop_repeats s using campaigns c
   where c.key = s.campaign and c.convention_ends_on + 90 < (now() at time zone 'America/Chicago')::date;
  delete from booth_devices s using campaigns c
   where c.key = s.campaign and c.convention_ends_on + 90 < (now() at time zone 'America/Chicago')::date;
  delete from booth_entrants e using campaigns c
   where c.key = e.campaign and c.convention_ends_on + 90 < (now() at time zone 'America/Chicago')::date;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.purge_booth() from public, anon, authenticated;
grant execute on function public.purge_booth() to service_role;
