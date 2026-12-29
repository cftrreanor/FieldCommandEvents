-- =============================================================================
-- Self sign-up: people create their own account, once they've proven their email.
--
--   * signups: the waiting list. A sign-up waits here, with its password scrambled one way (bcrypt), until its emailed link is
--     tapped. Only then is a sign-in and an account made, so a typed password never works on an email nobody proved.
--   * site_settings.self_signup_on: the on switch, checked here too. It starts off.
--   * open_signup(): opens the account on the package they chose, as a free pilot, and moves (or makes) their Pipeline card.
--   * A convention sign-up's first event adds 3 drawing entries.
--   * An account that opened itself sends fewer invitations for its first 14 days.
--
-- Everything here is for the server's key only, except the admin's switch and "my entries". Safe to run twice.
-- =============================================================================

-- 1. The switch -----------------------------------------------------------------------------------------------
alter table public.site_settings add column if not exists self_signup_on boolean not null default false;

create or replace function public.admin_set_self_signup(p_on boolean)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  was boolean;
begin
  if not public.is_platform_admin() then
    raise exception 'Only Field Command Events admins can change self sign-up' using errcode = '42501';
  end if;
  insert into site_settings (id) values (true) on conflict (id) do nothing;
  select self_signup_on into was from site_settings where id for update;
  if was = coalesce(p_on, false) then
    return;
  end if;
  if p_on and public.pricing_card_count() = 0 then
    raise exception 'Show at least one package on the website before turning on self sign-up' using errcode = 'P0001';
  end if;
  update site_settings set self_signup_on = coalesce(p_on, false), updated_at = now(), updated_by = auth.uid() where id;
  insert into admin_log (admin_id, action, details)
  values (auth.uid(), case when p_on then 'self_signup_on' else 'self_signup_off' end, '{}');
end;
$$;
revoke execute on function public.admin_set_self_signup(boolean) from public, anon;
grant execute on function public.admin_set_self_signup(boolean) to authenticated;

-- 2. The waiting list ------------------------------------------------------------------------------------------
create table if not exists public.signups (
  -- Made by the form, so sending again is the same sign-up.
  id               uuid primary key,
  email            text not null check (char_length(email) between 3 and 254 and email = lower(email) and email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  name             text not null check (char_length(name) between 2 and 120),
  school           text not null check (char_length(school) between 2 and 120),
  role             text not null check (role in ('teacher', 'director', 'booster', 'staff', 'other')),
  package          text not null references public.plan_tiers (code) on update cascade on delete cascade,
  campaign         text references public.campaigns (key) on update cascade on delete set null,
  -- The last free day the form showed.
  free_until       date not null,
  -- bcrypt; gone as soon as the account opens.
  password_hash    text check (password_hash is null or password_hash like '$2_$%'),
  -- SHA-256 of the browser's cookie and of the emailed link's key: neither can be read back from here.
  device_hash      text not null check (device_hash ~ '^[0-9a-f]{64}$'),
  token_hash       text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  source           text check (source is null or char_length(source) <= 60),
  created_at       timestamptz not null default now(),
  link_sent_at     timestamptz not null default now(),
  sends            int not null default 1,
  email_changes    int not null default 0,
  password_tries   int not null default 0,
  opened_at        timestamptz,
  organization_id  uuid references public.organizations (id) on delete set null
);
create index if not exists signups_email_idx on public.signups (email, link_sent_at desc);
create index if not exists signups_sent_idx on public.signups (link_sent_at);
alter table public.signups enable row level security;
revoke all on public.signups from public, anon, authenticated;
grant select, insert, update, delete on public.signups to service_role;

-- One row per email sent, for the limits: a changed address or a new sign-up doesn't reset them.
create table if not exists public.signup_sends (
  email    text not null,
  sent_at  timestamptz not null default now()
);
create index if not exists signup_sends_idx on public.signup_sends (sent_at, email);
alter table public.signup_sends enable row level security;
revoke all on public.signup_sends from public, anon, authenticated;
grant select, insert, delete on public.signup_sends to service_role;

alter table public.organizations add column if not exists self_signup_at timestamptz;

-- The Pipeline: a card from a self sign-up, and the two roles only its form has.
alter table public.pilot_requests add column if not exists self_signup_at timestamptz;
alter table public.pilot_requests drop constraint if exists pilot_requests_campaign_fields_check;
alter table public.pilot_requests add constraint pilot_requests_campaign_fields_check
  check (programs <@ array['band', 'choir', 'orchestra', 'other']
         and cardinality(programs) <= 4
         and (program_role is null or program_role in ('director', 'booster', 'staff', 'teacher', 'other'))
         and (offer_decision is null or offer_decision in ('gives', 'not', 'cohost'))
         and (source is null or char_length(source) <= 60)
         and times_sent between 1 and 1000);

-- 3. The last free day (src/lib/sign-up.ts says the same on the form) --------------------------------------------
-- An open offer's own date; else February 1, 2027 for groups that aren't schools and for Schedule Command, and June 30,
-- 2027 for schools, PTOs, and booster clubs. Null once that day has passed: they send a request instead.
create or replace function public.signup_free_until(p_campaign text, p_package text, p_role text, p_day date default (now() at time zone 'America/Chicago')::date)
returns date
language sql stable security definer set search_path = public
as $$
  select case when d >= p_day then d end from (
    select coalesce((select c.free_through from campaigns c where c.key = p_campaign and p_day <= c.offer_ends_on),
                    case when p_role = 'other' or p_package = 'schedule' then date '2027-02-01' else date '2027-06-30' end) as d) x;
$$;
revoke execute on function public.signup_free_until(text, text, text, date) from public, anon, authenticated;
grant execute on function public.signup_free_until(text, text, text, date) to service_role;

-- What an email already is: 'existing' (hosts an account of their own), 'finish' (signs in, as a volunteer or a
-- co-host, with no account of their own), or 'new' (never proven, even if a sign-in was started for it).
create or replace function public.signup_kind(p_email text)
returns text
language sql stable security definer set search_path = public
as $$
  select case
    when exists (select 1 from auth.users u join organization_members m on m.user_id = u.id and m.role = 'owner'
                   join organizations o on o.id = m.organization_id and o.closed_at is null
                  where lower(u.email) = lower(p_email)) then 'existing'
    when exists (select 1 from auth.users u where lower(u.email) = lower(p_email) and u.email_confirmed_at is not null) then 'finish'
    else 'new' end;
$$;
revoke execute on function public.signup_kind(text) from public, anon, authenticated;
grant execute on function public.signup_kind(text) to service_role;

-- Takes one email from the limits: 4 an hour and 8 a day to one address, 400 an hour altogether. False when used up.
create or replace function public.take_signup_send(p_email text)
returns text
language plpgsql security definer set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(hashtext('signup_sends'));
  if (select count(*) from signup_sends where email = p_email and sent_at > now() - interval '1 hour') >= 4
     or (select count(*) from signup_sends where email = p_email and sent_at > now() - interval '1 day') >= 8 then
    return 'often';
  end if;
  if (select count(*) from signup_sends where sent_at > now() - interval '1 hour') >= 400 then
    return 'busy';
  end if;
  insert into signup_sends (email) values (p_email);
  return 'ok';
end;
$$;
revoke execute on function public.take_signup_send(text) from public, anon, authenticated, service_role;

-- 4. Creating one -----------------------------------------------------------------------------------------------
create or replace function public.start_signup(
  p_id uuid, p_email text, p_name text, p_school text, p_role text, p_package text, p_campaign text,
  p_password_hash text, p_device_hash text, p_token_hash text, p_source text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_school text := btrim(regexp_replace(coalesce(p_school, ''), '\s+', ' ', 'g'));
  v_free date;
  had signups;
  took text;
  v_kind text;
begin
  if not coalesce((select self_signup_on from site_settings where id), false) then
    return jsonb_build_object('status', 'off');
  end if;
  -- An offer that has ended is a sign-up like any other.
  p_campaign := (select c.key from campaigns c where c.key = p_campaign and (now() at time zone 'America/Chicago')::date <= c.offer_ends_on);
  if not exists (select 1 from plan_tiers t where t.code = p_package and t.kind = 'package' and t.show_on_website and t.retired_at is null
                    and t.code not in ('free', 'free_teacher')
                    and (p_campaign is null or t.code = any (select unnest(c.packages) from campaigns c where c.key = p_campaign))) then
    return jsonb_build_object('status', 'package');
  end if;
  v_free := public.signup_free_until(p_campaign, p_package, p_role);
  if v_free is null then
    return jsonb_build_object('status', 'request');
  end if;
  -- The same send again (a double tap, or a dropped answer): one sign-up, and one email.
  select * into had from signups where id = p_id for update;
  if had.id is not null then
    if had.opened_at is not null or had.email <> v_email then
      return jsonb_build_object('status', 'again');
    end if;
    update signups set name = v_name, school = v_school, role = p_role, package = p_package, free_until = v_free,
                       password_hash = case when public.signup_kind(v_email) = 'new' then p_password_hash end,
                       password_tries = 0, device_hash = p_device_hash
     where id = p_id;
    return jsonb_build_object('status', 'duplicate');
  end if;
  took := public.take_signup_send(v_email);
  if took <> 'ok' then
    return jsonb_build_object('status', took);
  end if;
  -- Someone who already signs in keeps the way they do: the password typed here is never used, so it isn't kept.
  v_kind := public.signup_kind(v_email);
  insert into signups (id, email, name, school, role, package, campaign, free_until, password_hash, device_hash, token_hash, source)
  values (p_id, v_email, v_name, v_school, p_role, p_package, p_campaign, v_free, case when v_kind = 'new' then p_password_hash end, p_device_hash, p_token_hash,
          nullif(left(btrim(coalesce(p_source, '')), 60), ''));
  return jsonb_build_object('status', 'saved', 'kind', v_kind);
end;
$$;
revoke execute on function public.start_signup(uuid, text, text, text, text, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.start_signup(uuid, text, text, text, text, text, text, text, text, text, text) to service_role;

-- Sends the link again, with a new key, so only the newest email works. Asked for by the browser that signed up (its
-- cookie; it may change the email too, 3 times) or by someone holding an expired link. Once a minute to one address, and
-- never while self sign-up is off.
create or replace function public.renew_signup(p_id uuid, p_device_hash text, p_old_token_hash text, p_new_token_hash text, p_email text default null)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  s signups;
  v_email text;
  took text;
begin
  if not coalesce((select self_signup_on from site_settings where id), false) then
    return jsonb_build_object('status', 'off');
  end if;
  if p_old_token_hash is not null then
    select * into s from signups where token_hash = p_old_token_hash for update;
  else
    select * into s from signups where id = p_id and device_hash = p_device_hash for update;
  end if;
  if s.id is null or s.opened_at is not null then
    return jsonb_build_object('status', 'none');
  end if;
  v_email := case when p_old_token_hash is null then coalesce(nullif(lower(btrim(p_email)), ''), s.email) else s.email end;
  if v_email = s.email and s.link_sent_at > now() - interval '1 minute' then
    return jsonb_build_object('status', 'wait', 'email', s.email);
  end if;
  if s.sends >= 10 or (v_email <> s.email and s.email_changes >= 3) then
    return jsonb_build_object('status', 'often', 'email', s.email);
  end if;
  took := public.take_signup_send(v_email);
  if took <> 'ok' then
    return jsonb_build_object('status', took, 'email', s.email);
  end if;
  update signups set email = v_email, token_hash = p_new_token_hash, link_sent_at = now(), sends = sends + 1, password_tries = 0,
                     email_changes = email_changes + (v_email <> s.email)::int
   where id = s.id;
  return jsonb_build_object('status', 'saved', 'email', v_email, 'name', s.name, 'kind', public.signup_kind(v_email));
end;
$$;
revoke execute on function public.renew_signup(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.renew_signup(uuid, text, text, text, text) to service_role;

-- 5. The emailed link --------------------------------------------------------------------------------------------
-- What a link's page shows. Reading it changes nothing: school mail filters open links by themselves.
--   'open'     the browser that signed up: it opens by itself
--   'confirm'  another browser, for someone who already signs in: a button
--   'password' another browser: the password they chose
create or replace function public.signup_link(p_token_hash text, p_device_hash text)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  s signups;
  kind text;
begin
  select * into s from signups where token_hash = p_token_hash;
  if s.id is null then
    return jsonb_build_object('state', 'none');
  end if;
  kind := public.signup_kind(s.email);
  if s.opened_at is not null or kind = 'existing' then
    return jsonb_build_object('state', 'used', 'email', s.email);
  end if;
  if s.link_sent_at < now() - interval '24 hours' then
    return jsonb_build_object('state', 'expired', 'email', s.email);
  end if;
  return jsonb_build_object('id', s.id, 'email', s.email, 'name', s.name, 'school', s.school, 'package', s.package, 'password_hash', s.password_hash,
    'tries_left', greatest(0, 10 - s.password_tries), 'same_browser', s.device_hash = p_device_hash,
    -- A sign-in started for this email but never proven: its password is set from the one they type, never guessed at.
    'user_id', (select u.id from auth.users u where lower(u.email) = s.email),
    'state', case
      when kind = 'finish' then case when s.device_hash = p_device_hash then 'open' else 'confirm' end
      when s.device_hash = p_device_hash and s.password_hash is not null and not exists (select 1 from auth.users u where lower(u.email) = s.email) then 'open'
      else 'password' end);
end;
$$;
revoke execute on function public.signup_link(text, text) from public, anon, authenticated;
grant execute on function public.signup_link(text, text) to service_role;

-- Counts a password try before it's checked: 10 for each link, then they choose a new password. True when it may be tried.
create or replace function public.signup_password_try(p_token_hash text)
returns boolean
language sql security definer set search_path = public
as $$
  with t as (update signups set password_tries = password_tries + 1 where token_hash = p_token_hash and opened_at is null and password_tries < 10 returning 1)
  select exists (select 1 from t);
$$;
revoke execute on function public.signup_password_try(text) from public, anon, authenticated;
grant execute on function public.signup_password_try(text) to service_role;

-- Opens the account, once the email is proven and has a sign-in. Asking twice gives the same account.
create or replace function public.open_signup(p_token_hash text, p_user uuid, p_slug text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  s signups;
  org uuid;
  card uuid;
begin
  select * into s from signups where token_hash = p_token_hash for update;
  if s.id is null then
    raise exception 'That link doesn''t work' using errcode = 'P0001';
  end if;
  if not exists (select 1 from auth.users u where u.id = p_user and lower(u.email) = s.email and u.email_confirmed_at is not null) then
    raise exception 'That email isn''t verified' using errcode = '42501';
  end if;
  if s.opened_at is not null then
    return s.organization_id;
  end if;
  if s.link_sent_at < now() - interval '24 hours' then
    raise exception 'That link has expired' using errcode = 'P0001';
  end if;
  -- One account of their own: two sign-ups for one email, opened together, make one.
  perform pg_advisory_xact_lock(hashtext('open_signup:' || p_user::text));
  if public.signup_kind(s.email) = 'existing' then
    raise exception 'You already have an account' using errcode = 'P0001';
  end if;
  insert into organizations (name, slug, subscription_status, free_until, campaign, self_signup_at)
  values (s.school, p_slug, 'comped', s.free_until, s.campaign, now())
  returning id into org;
  perform set_config('app.invitation_package', 'on', true);
  perform public.apply_package(org, s.package, (select rate from organizations where id = org), 'Chosen at self sign-up', 'signup', null);
  perform set_config('app.invitation_package', 'off', true);
  insert into organization_members (organization_id, user_id, role) values (org, p_user, 'owner');
  update profiles set full_name = s.name where id = p_user and coalesce(btrim(full_name), '') = '';
  update signups set opened_at = now(), organization_id = org, password_hash = null where id = s.id;
  -- Any other sign-up waiting on this email opens nothing now (signup_link), so its password goes. The row stays until
  -- purge_signups: gone, it would tell whoever started it that this email has opened an account.
  update signups set password_hash = null where email = s.email and id <> s.id;
  -- An invitation to host is used up too.
  update host_invitations set used_at = now(), organization_id = org where lower(email::text) = s.email and used_at is null;
  -- Their Pipeline card, or a new one. A card already on another account stays with it.
  select id into card from pilot_requests where lower(email) = s.email and organization_id is null order by created_at desc limit 1 for update;
  if card is null then
    insert into pilot_requests (name, email, organization, status) values (s.name, s.email, s.school, 'new') returning id into card;
  end if;
  update pilot_requests
     set name = s.name, organization = s.school, status = 'set_up', organization_id = org, plan_code = s.package, program_role = s.role,
         campaign = s.campaign, booth_only = false, self_signup_at = now(), source = coalesce(s.source, source),
         in_time = case when s.campaign is null then in_time else true end,
         offer_free_through = case when s.campaign is null then offer_free_through else s.free_until end
   where id = card;
  return org;
end;
$$;
revoke execute on function public.open_signup(text, uuid, text) from public, anon, authenticated;
grant execute on function public.open_signup(text, uuid, text) to service_role;

-- A password typed before the email was proven never works once it is: someone else may have typed it. The app only ever
-- sets one in the same step that makes the sign-in (allowed here), or after the email is proven.
create or replace function public.drop_unproven_password()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if old.created_at < now() - interval '5 seconds' then
    new.encrypted_password := '';
  end if;
  return new;
end;
$$;
revoke execute on function public.drop_unproven_password() from public, anon, authenticated;
drop trigger if exists drop_unproven_password on auth.users;
create trigger drop_unproven_password
  before update of email_confirmed_at on auth.users
  for each row when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function public.drop_unproven_password();

-- Unfinished sign-ups go after 7 days, finished ones after 30, and the send counts after 2.
create or replace function public.purge_signups()
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  n int;
begin
  delete from signup_sends where sent_at < now() - interval '2 days';
  delete from signups where (opened_at is null and link_sent_at < now() - interval '7 days') or opened_at < now() - interval '30 days';
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.purge_signups() from public, anon, authenticated;
grant execute on function public.purge_signups() to service_role;

-- 6. Three more drawing entries for a convention sign-up's first event ---------------------------------------------
-- Not for other school staff. Matched to the person who spun by the account's proven email.
create or replace function public.booth_first_event()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into booth_entries (entrant_id, kind, amount)
  select e.id, 'event', 3
    from organizations o
    join pilot_requests r on r.organization_id = o.id and r.self_signup_at is not null and r.program_role is distinct from 'staff'
    join organization_members m on m.organization_id = o.id and m.role = 'owner'
    join auth.users u on u.id = m.user_id and u.email_confirmed_at is not null
    join booth_entrants e on e.campaign = o.campaign and e.email = lower(u.email)
   where o.id = new.organization_id and o.self_signup_at is not null
  on conflict do nothing;
  return null;
end;
$$;
revoke execute on function public.booth_first_event() from public, anon, authenticated;
drop trigger if exists events_booth_first_event on public.events;
create trigger events_booth_first_event after insert on public.events
  for each row execute function public.booth_first_event();

-- The signed-in person's own place in the drawing, for the first-event page and My events. Null when they never spun,
-- they're other school staff, or the drawings are over.
create or replace function public.my_drawing_entries()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object('token', e.token, 'path', c.page_path,
                            'entries', (select coalesce(sum(b.amount), 0) from booth_entries b where b.entrant_id = e.id),
                            'earned', exists (select 1 from booth_entries b where b.entrant_id = e.id and b.kind = 'event'))
    from organization_members m
    join organizations o on o.id = m.organization_id and o.self_signup_at is not null and o.campaign is not null
    join pilot_requests r on r.organization_id = o.id and r.self_signup_at is not null and r.program_role is distinct from 'staff'
    join auth.users u on u.id = m.user_id and u.email_confirmed_at is not null
    join booth_entrants e on e.campaign = o.campaign and e.email = lower(u.email)
    join campaigns c on c.key = o.campaign and c.drawing_on
   where m.user_id = auth.uid() and m.role = 'owner'
     and exists (select 1 from booth_days d where d.campaign = c.key and (now() at time zone 'America/Chicago') < d.day + d.drawing_at)
   limit 1;
$$;
revoke execute on function public.my_drawing_entries() from public, anon;
grant execute on function public.my_drawing_entries() to authenticated;

-- 7. Fewer invitations from an account that opened itself, for its first 14 days ------------------------------------
-- 15 team invitations an hour and 40 a day (other accounts: 40 an hour), and 100 band or group invitations a day.
create or replace function public.new_account_invitation_limit()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  org uuid;
begin
  if tg_table_name = 'invitation_sends' then
    org := new.organization_id;
  else
    select organization_id into org from events where id = new.event_id;
  end if;
  if not exists (select 1 from organizations where id = org and self_signup_at > now() - interval '14 days' and subscription_status <> 'active') then
    return new;
  end if;
  if tg_table_name = 'invitation_sends' then
    if (select count(*) from invitation_sends where organization_id = org and sent_at > now() - interval '1 hour') >= 15
       or (select count(*) from invitation_sends where organization_id = org and sent_at > now() - interval '1 day') >= 40 then
      raise exception 'New accounts can send 15 invitations an hour, and 40 a day. Please try again later, or email us for help.' using errcode = 'P0001';
    end if;
  elsif (select count(*) from band_invitations b join events e on e.id = b.event_id where e.organization_id = org and b.sent_at > now() - interval '1 day') >= 100 then
    raise exception 'New accounts can invite 100 groups a day. Please try again tomorrow, or email us for help.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function public.new_account_invitation_limit() from public, anon, authenticated;
drop trigger if exists invitation_sends_new_account on public.invitation_sends;
create trigger invitation_sends_new_account before insert on public.invitation_sends
  for each row execute function public.new_account_invitation_limit();
drop trigger if exists band_invitations_new_account on public.band_invitations;
create trigger band_invitations_new_account before insert on public.band_invitations
  for each row execute function public.new_account_invitation_limit();
