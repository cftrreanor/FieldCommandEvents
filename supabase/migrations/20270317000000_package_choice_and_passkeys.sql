-- Self sign-up, Part 2 (docs/design-briefs/2026-12-24-self-sign-up.md): an Account Host changes their own package during
-- a pilot, or asks for one after it; and passkeys, behind their own switch (off to start). Safe to run twice.

-- 1. Changing your own package ----------------------------------------------------------------------------------
-- What the signed-in person can do about an account's package: 'switch' (its Account Host, during a pilot), 'ask' (its
-- Account Host, on the free package or after the pilot), or null (anyone else, a paid package, a free teacher account,
-- or an account that's closed or suspended).
create or replace function public.package_choice(p_org uuid)
returns text
language sql stable security definer set search_path = public
as $$
  select case
    when o.closed_at is not null or o.suspended_at is not null or o.account_kind = 'teacher' or o.package = 'free_teacher' then null
    when o.package = 'free' or not public.org_has_active_plan(o.id) then 'ask'
    when o.subscription_status in ('comped', 'trialing') and o.free_until is not null then 'switch' end
    from organizations o
    join organization_members m on m.organization_id = o.id and m.user_id = auth.uid() and m.role = 'owner'
   where o.id = p_org;
$$;
revoke execute on function public.package_choice(uuid) from public, anon, authenticated;

-- The last free day the pilot has on another package. It stays the same, except for an account that opened itself on the
-- website: Schedule Command's day is February 1, 2027 (signup_free_until). A day an admin set by hand stays.
create or replace function public.pilot_day_on(p_org uuid, p_package text)
returns date
language sql stable security definer set search_path = public
as $$
  select case
    when o.self_signup_at is null or o.campaign is not null
      or o.free_until is distinct from public.signup_free_until(null, o.package, r.role, date '2026-01-01') then o.free_until
    else public.signup_free_until(null, p_package, r.role, date '2026-01-01') end
    from organizations o
    left join lateral (select program_role as role from pilot_requests where organization_id = o.id and self_signup_at is not null order by created_at desc limit 1) r on true
   where o.id = p_org;
$$;
revoke execute on function public.pilot_day_on(uuid, text) from public, anon, authenticated;

-- The packages the signed-in Account Host can pick, with the pilot's last free day on each: the website's, or only the
-- offer's during a pilot from one. Nothing whose free day has passed.
create or replace function public.my_package_choices(p_org uuid)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object('mode', c.mode, 'packages', coalesce((
      select jsonb_agg(jsonb_build_object('code', t.code, 'free_until', case when c.mode = 'switch' then d.day end) order by t.sort, t.code)
        from plan_tiers t cross join lateral (select public.pilot_day_on(p_org, t.code) as day) d
       where t.kind = 'package' and t.show_on_website and t.retired_at is null and t.code not in ('free', 'free_teacher') and cardinality(t.event_types) > 0
         and (c.mode = 'ask' or (d.day >= (now() at time zone o.default_timezone)::date
              and (k.packages is null or cardinality(k.packages) = 0 or t.code = any (k.packages))))), '[]'))
    from (select public.package_choice(p_org) as mode) c
    join organizations o on o.id = p_org
    left join campaigns k on k.key = o.campaign
   where c.mode is not null;
$$;
revoke execute on function public.my_package_choices(uuid) from public, anon;
grant execute on function public.my_package_choices(uuid) to authenticated;

-- Changes the package at once during a pilot ('switched'). On the free package it only records what they asked for
-- ('asked', or 'already' within a day), and the server emails us. Both are logged.
create or replace function public.choose_my_package(p_org uuid, p_package text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  o organizations;
  v_mode text;
  v_day date;
begin
  select * into o from organizations where id = p_org for update;
  v_mode := public.package_choice(p_org);
  if v_mode is null then
    raise exception 'Only the Account Host can change the package, during a pilot or on the free package' using errcode = '42501';
  end if;
  if v_mode = 'switch' and o.package = p_package then
    return jsonb_build_object('status', 'same');
  end if;
  if not exists (select 1 from jsonb_array_elements(public.my_package_choices(p_org) -> 'packages') c where c ->> 'code' = p_package) then
    raise exception 'That package isn''t offered now. Choose another.' using errcode = 'P0001';
  end if;
  if v_mode = 'ask' then
    if exists (select 1 from admin_log where organization_id = p_org and action = 'package_asked' and details ->> 'package' = p_package and created_at > now() - interval '1 day') then
      return jsonb_build_object('status', 'already');
    end if;
    if (select count(*) from admin_log where organization_id = p_org and action = 'package_asked' and created_at > now() - interval '1 day') >= 5 then
      raise exception 'We have your requests, and a real person replies within a day.' using errcode = 'P0001';
    end if;
    insert into admin_log (admin_id, action, organization_id, details) values (auth.uid(), 'package_asked', p_org, jsonb_build_object('package', p_package));
    return jsonb_build_object('status', 'asked');
  end if;
  if (select count(*) from admin_log where organization_id = p_org and action = 'package_changed' and details ->> 'source' = 'host' and created_at > now() - interval '1 day') >= 10 then
    raise exception 'You''ve changed your package several times today. Try again tomorrow.' using errcode = 'P0001';
  end if;
  v_day := public.pilot_day_on(p_org, p_package);
  perform public.apply_package(p_org, p_package, o.rate, null, 'host', auth.uid());
  if v_day is distinct from o.free_until then
    update organizations set free_until = v_day where id = p_org;
    insert into admin_log (admin_id, action, organization_id, details)
    values (auth.uid(), 'plan_changed', p_org, jsonb_build_object('from', jsonb_build_object('status', o.subscription_status, 'free_until', o.free_until),
                                                                  'to', jsonb_build_object('status', o.subscription_status, 'free_until', v_day)));
  end if;
  update pilot_requests set plan_code = p_package where organization_id = p_org and self_signup_at is not null;
  return jsonb_build_object('status', 'switched', 'free_until', v_day);
end;
$$;
revoke execute on function public.choose_my_package(uuid, text) from public, anon;
grant execute on function public.choose_my_package(uuid, text) to authenticated;

-- 2. The passkey switch -----------------------------------------------------------------------------------------
-- The web address passkeys belong to ("fieldcommandevents.com"), or null while they're off. A passkey only works on the
-- address it was made on, so the app shows them there and nowhere else.
alter table public.site_settings add column if not exists passkey_site text;
create or replace function public.admin_set_passkey_site(p_site text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  was text;
begin
  if not public.is_platform_admin() then
    raise exception 'Only Field Command Events admins can change passkeys' using errcode = '42501';
  end if;
  if p_site is not null and p_site !~ '^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$' then
    raise exception 'That isn''t a web address' using errcode = 'P0001';
  end if;
  insert into site_settings (id) values (true) on conflict (id) do nothing;
  select passkey_site into was from site_settings where id for update;
  if was is not distinct from p_site then
    return;
  end if;
  update site_settings set passkey_site = p_site, updated_at = now(), updated_by = auth.uid() where id;
  insert into admin_log (admin_id, action, details) values (auth.uid(), case when p_site is null then 'passkeys_off' else 'passkeys_on' end, '{}');
end;
$$;
revoke execute on function public.admin_set_passkey_site(text) from public, anon;
grant execute on function public.admin_set_passkey_site(text) to authenticated;

-- 3. Signing up with a passkey ----------------------------------------------------------------------------------
-- No password is kept, and the passkey is set up once the email is proven. From 20270316000000_self_sign_up.sql, with
-- only that added.
alter table public.signups add column if not exists passkey boolean not null default false;
drop function if exists public.start_signup(uuid, text, text, text, text, text, text, text, text, text, text);
create or replace function public.start_signup(
  p_id uuid, p_email text, p_name text, p_school text, p_role text, p_package text, p_campaign text,
  p_password_hash text, p_device_hash text, p_token_hash text, p_source text, p_passkey boolean default false)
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
                       password_hash = case when public.signup_kind(v_email) = 'new' and not coalesce(p_passkey, false) then p_password_hash end,
                       passkey = coalesce(p_passkey, false),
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
  insert into signups (id, email, name, school, role, package, campaign, free_until, password_hash, passkey, device_hash, token_hash, source)
  values (p_id, v_email, v_name, v_school, p_role, p_package, p_campaign, v_free,
          case when v_kind = 'new' and not coalesce(p_passkey, false) then p_password_hash end, coalesce(p_passkey, false), p_device_hash, p_token_hash,
          nullif(left(btrim(coalesce(p_source, '')), 60), ''));
  return jsonb_build_object('status', 'saved', 'kind', v_kind);
end;
$$;
revoke execute on function public.start_signup(uuid, text, text, text, text, text, text, text, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.start_signup(uuid, text, text, text, text, text, text, text, text, text, text, boolean) to service_role;

-- Another browser opens a passkey sign-up with a button ('confirm'): the email's link is the proof, and there's no
-- password to ask for.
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
    'tries_left', greatest(0, 10 - s.password_tries), 'same_browser', s.device_hash = p_device_hash, 'passkey', s.passkey, 'kind', kind,
    -- A sign-in started for this email but never proven: its password is set from the one they type, never guessed at.
    'user_id', (select u.id from auth.users u where lower(u.email) = s.email),
    'state', case
      when kind = 'finish' or s.passkey then case when s.device_hash = p_device_hash then 'open' else 'confirm' end
      when s.device_hash = p_device_hash and s.password_hash is not null and not exists (select 1 from auth.users u where lower(u.email) = s.email) then 'open'
      else 'password' end);
end;
$$;
revoke execute on function public.signup_link(text, text) from public, anon, authenticated;
grant execute on function public.signup_link(text, text) to service_role;
