-- =============================================================================
-- Trust signals on the public sign-up pages (docs/design-decisions/2026-12-17-trust-signals.md).
-- The pages and emails now print the real deletion date, so the clean-up has to keep those promises:
--
--   1. Directors can choose "Don't keep my details after this contest": their contact details go 30 days
--      after the contest (not 2 years), with their access to the registration. A private link in their
--      emails changes the choice (band_detail_tokens, never readable by browsers or organizers).
--   2. When a registration's details go (2 years, or 30 days for those who chose it), its link to the
--      director's account goes too, and an account left with no role anywhere is queued for deletion.
--   3. Accounts made for a registration code that was never used are queued for deletion once the held
--      registration expires (7 days), unless they have signed in or have a role.
--   4. Volunteer history only copies people who signed up while the account kept history, as the page told
--      them (volunteers.history_ok, set when they sign up).
--   5. Each clean-up also removes the admin email log rows for the people it deletes who have no account.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Helper: forget the email log for people who have no account (an account's log follows its own rule).
-- ---------------------------------------------------------------------------
create or replace function public.forget_email_log(p_emails text[])
returns void
language sql security definer set search_path = public
as $$
  delete from email_log l
   where lower(l.to_email::text) = any (select lower(trim(x)) from unnest(p_emails) x where x is not null)
     and not exists (select 1 from profiles p where lower(p.email::text) = lower(l.to_email::text));
$$;
revoke execute on function public.forget_email_log(text[]) from public, anon, authenticated;
grant execute on function public.forget_email_log(text[]) to service_role;

-- ---------------------------------------------------------------------------
-- 1. Directors' choice, and the private link that changes it.
-- ---------------------------------------------------------------------------
alter table public.bands add column if not exists forget_after_event boolean not null default false;
-- Directors register as themselves (src/lib/band-registration.ts), and bands has column-level insert grants.
grant insert (forget_after_event) on public.bands to authenticated;

-- The link only: organizers can read bands, so the token lives where only the server can read it.
create table if not exists public.band_detail_tokens (
  band_id    uuid primary key references public.bands (id) on delete cascade,
  token      uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now()
);
alter table public.band_detail_tokens enable row level security;
revoke all on public.band_detail_tokens from anon, authenticated;
grant select, insert, update, delete on public.band_detail_tokens to service_role;

insert into public.band_detail_tokens (band_id) select id from public.bands on conflict do nothing;

create or replace function public.bands_add_detail_token()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into band_detail_tokens (band_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;
revoke execute on function public.bands_add_detail_token() from public, anon, authenticated;
drop trigger if exists bands_add_detail_token on public.bands;
create trigger bands_add_detail_token after insert on public.bands
  for each row execute function public.bands_add_detail_token();

-- What the link's page shows. Nothing when the token is unknown.
create or replace function public.band_details_choice(p_token uuid)
returns table (band_name text, school_name text, event_name text, event_slug text, organizer text, ends_on date,
               forget_after_event boolean, details_removed boolean)
language sql stable security definer set search_path = public
as $$
  select b.band_name, b.school_name, e.name, e.slug, o.name, e.ends_on, b.forget_after_event, b.details_removed_at is not null
    from band_detail_tokens t
    join bands b on b.id = t.band_id
    join events e on e.id = b.event_id
    join organizations o on o.id = e.organization_id
   where t.token = p_token;
$$;
revoke execute on function public.band_details_choice(uuid) from public;
grant execute on function public.band_details_choice(uuid) to anon, authenticated, service_role;

-- Change the choice. False when the token is unknown or the details are already gone.
create or replace function public.set_band_details_choice(p_token uuid, p_forget boolean)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  n int;
begin
  update bands b set forget_after_event = coalesce(p_forget, false)
    from band_detail_tokens t
   where t.token = p_token and t.band_id = b.id and b.details_removed_at is null;
  get diagnostics n = row_count;
  return n > 0;
end;
$$;
revoke execute on function public.set_band_details_choice(uuid, boolean) from public;
grant execute on function public.set_band_details_choice(uuid, boolean) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. Removing a registration's details also removes its link to the director's account.
-- ---------------------------------------------------------------------------
alter table public.bands alter column director_user_id drop not null;

create or replace function public.purge_band_directors()
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  n int;
  people uuid[];
  emails text[];
begin
  delete from band_invitations i using events e
   where e.id = i.event_id and (now() at time zone e.timezone)::date > (e.ends_on + interval '2 years')::date;

  select coalesce(array_agg(distinct x), '{}') into emails
    from bands b
    join events e on e.id = b.event_id
    cross join lateral unnest(array[b.contact_email, b.head_director_email]) x
   where b.details_removed_at is null and x <> ''
     and ((now() at time zone e.timezone)::date > (e.ends_on + interval '2 years')::date
          or (b.forget_after_event and (now() at time zone e.timezone)::date > e.ends_on + 30));

  with due as (
    select b.id, b.director_user_id
      from bands b
      join events e on e.id = b.event_id
     where ((now() at time zone e.timezone)::date > (e.ends_on + interval '2 years')::date
            or (b.forget_after_event and (now() at time zone e.timezone)::date > e.ends_on + 30))
       and (b.details_removed_at is null or b.meal_note is not null or b.director_user_id is not null)
  ),
  cleared as (
    update bands b
       set school_address = '', contact_email = '', head_director_name = '', head_director_email = '',
           head_director_phone = '', assistant_directors = '{}', contest_day_conflicts = null,
           special_needs = null, meal_note = null, director_user_id = null,
           details_removed_at = coalesce(b.details_removed_at, now())
      from due
     where b.id = due.id
    returning due.director_user_id as uid
  )
  select count(*)::int, coalesce(array_agg(distinct uid) filter (where uid is not null), '{}')
    into n, people
    from cleared;

  perform public.forget_email_log(emails);

  insert into user_deletion_queue (user_id)
  select u from unnest(people) u
   where exists (select 1 from auth.users a where a.id = u) and not public.has_any_role(u)
  on conflict do nothing;
  return n;
end;
$$;
revoke execute on function public.purge_band_directors() from public, anon, authenticated;
grant execute on function public.purge_band_directors() to service_role;

-- Directors who asked not to be kept aren't offered for next year's invitations.
create or replace function public.past_band_directors(p_event uuid)
returns table (
  email         text,
  full_name     text,
  bands         text[],
  last_event    text,
  last_event_on date,
  registered    boolean,
  invited_at    timestamptz
)
language sql stable security definer set search_path = public
as $$
  with ev as (
    -- The account's other contests: its hosts only (not a co-host of one event).
    select e.organization_id from events e
     where e.id = p_event and public.is_event_admin(p_event) and public.is_org_admin(e.organization_id)
  ),
  past as (
    select b.director_user_id, b.band_name, b.school_name, e.name as event_name, e.starts_on
      from bands b
      join events e on e.id = b.event_id
     where e.organization_id = (select organization_id from ev)
       and e.id <> p_event
       and b.details_removed_at is null
       and not b.forget_after_event
  )
  select p.email::text,
         p.full_name,
         array_agg(distinct past.band_name || ' (' || past.school_name || ')'),
         (array_agg(past.event_name order by past.starts_on desc))[1],
         max(past.starts_on),
         exists (select 1 from bands b2 where b2.event_id = p_event and b2.director_user_id = p.id),
         (select i.sent_at from band_invitations i where i.event_id = p_event and i.email = p.email)
    from past
    join profiles p on p.id = past.director_user_id
   where p.email::text not like '%@demo.fieldcommandevents.com'
   group by p.id, p.email, p.full_name
   order by max(past.starts_on) desc, p.full_name;
$$;

-- ---------------------------------------------------------------------------
-- 3. Registration codes never used: the held answers go after 7 days, and so does an account made only for
--    the code (never signed in, no role anywhere, made after the answers were held).
-- ---------------------------------------------------------------------------
create or replace function public.purge_pending_band_registrations()
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  emails text[];
  firsts timestamptz[];
  n int;
begin
  select coalesce(array_agg(email order by email), '{}'), coalesce(array_agg(first_at order by email), '{}')
    into emails, firsts
    from (select p.email, min(p.created_at) as first_at from pending_band_registrations p
           where p.created_at < now() - interval '7 days' group by p.email) h;

  with gone as (
    delete from pending_band_registrations p where p.created_at < now() - interval '7 days' returning 1
  )
  select count(*)::int into n from gone;

  insert into user_deletion_queue (user_id)
  select a.id
    from unnest(emails, firsts) h(email, first_at)
    join auth.users a on lower(a.email) = h.email
   where a.last_sign_in_at is null
     -- A retry replaces the hold (guest-actions.ts hold()), so the account can be older than the oldest hold left.
     and a.created_at >= h.first_at - interval '7 days'
     and not exists (select 1 from pending_band_registrations p where p.email = h.email)
     and not public.has_any_role(a.id)
  on conflict do nothing;

  perform public.forget_email_log(emails);
  return n;
end;
$$;
revoke execute on function public.purge_pending_band_registrations() from public, anon, authenticated;
grant execute on function public.purge_pending_band_registrations() to service_role;

-- ---------------------------------------------------------------------------
-- 4. Volunteer history: only people who signed up while the account kept history.
-- ---------------------------------------------------------------------------
alter table public.volunteers add column if not exists history_ok boolean not null default false;

update public.volunteers v set history_ok = true
  from events e
  join organizations o on o.id = e.organization_id
  join plan_tiers t on t.code = o.package
 where e.id = v.event_id and t.volunteer_history and not v.history_ok;

create or replace function public.volunteers_set_history_ok()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  new.history_ok := coalesce((
    select t.volunteer_history
      from events e
      join organizations o on o.id = e.organization_id
      join plan_tiers t on t.code = o.package
     where e.id = new.event_id), false);
  return new;
end;
$$;
revoke execute on function public.volunteers_set_history_ok() from public, anon, authenticated;
drop trigger if exists volunteers_set_history_ok on public.volunteers;
create trigger volunteers_set_history_ok before insert on public.volunteers
  for each row execute function public.volunteers_set_history_ok();

create or replace function public.purge_volunteers()
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  n int;
  ev record;
begin
  for ev in
    select distinct e.organization_id
      from volunteers v
      join events e on e.id = v.event_id
      join organizations o on o.id = e.organization_id
      join plan_tiers t on t.code = o.package
     where (now() at time zone e.timezone)::date > e.ends_on + 10
       and t.volunteer_history
  loop
    insert into volunteer_history (organization_id, email, event_id, event_name, event_on, full_name, signed_up, checked_in)
    select ev.organization_id, c.email, c.event_id, c.event_name, c.event_on, c.full_name, c.signed_up, c.checked_in
      from public.volunteer_event_counts(ev.organization_id, 'infinity') c
      join events e on e.id = c.event_id
     where (now() at time zone e.timezone)::date > e.ends_on + 10
       and c.signed_up > 0
       and exists (select 1 from volunteers v where v.event_id = c.event_id and v.email = c.email and v.history_ok)
       and not exists (select 1 from volunteer_history_removed r
                        where r.organization_id = ev.organization_id and r.email = c.email and r.removed_at >= c.event_on)
    on conflict (organization_id, email, event_id) do nothing;
  end loop;

  perform public.forget_email_log(array(
    select v.email::text from volunteers v join events e on e.id = v.event_id
     where (now() at time zone e.timezone)::date > e.ends_on + 10 and v.email is not null));

  with gone as (
    delete from volunteers v using events e
     where e.id = v.event_id and (now() at time zone e.timezone)::date > e.ends_on + 10
    returning 1
  )
  select count(*)::int into n from gone;

  delete from volunteer_history h
   where not exists (select 1 from volunteer_history recent
                      where recent.organization_id = h.organization_id and recent.email = h.email
                        and recent.event_on >= current_date - interval '2 years');
  return n;
end;
$$;
revoke execute on function public.purge_volunteers() from public, anon, authenticated;
grant execute on function public.purge_volunteers() to service_role;

-- ---------------------------------------------------------------------------
-- 5. The email log goes with parents' and families' details (volunteers' and directors' above).
-- ---------------------------------------------------------------------------
create or replace function public.purge_parent_registrations()
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  n int;
begin
  insert into parent_event_totals (event_id, families, adults, children, checked_in, sent_to_office, deleted_at)
  select e.id,
         (select count(*) from parent_registrations r where r.event_id = e.id),
         (select count(*) from parent_registration_adults a where a.event_id = e.id),
         (select coalesce(sum(jsonb_array_length(r.children)), 0) from parent_registrations r where r.event_id = e.id),
         (select count(*) from parent_registration_adults a where a.event_id = e.id and a.sent_to_office_at is null
             and public.parent_check_in_counts(a.checked_in_at, e.timezone, e.starts_on)),
         (select count(*) from parent_registration_adults a where a.event_id = e.id and a.sent_to_office_at is not null),
         now()
    from events e
   where e.event_type::text = 'school_visit'
     and (now() at time zone e.timezone)::date > e.ends_on + 30
     -- Events whose details went before totals were kept get none (rather than a misleading zero).
     and ((now() at time zone e.timezone)::date <= e.ends_on + 45
          or exists (select 1 from parent_registrations r where r.event_id = e.id))
  on conflict (event_id) do nothing;

  perform public.forget_email_log(array(
    select r.email::text from parent_registrations r join events e on e.id = r.event_id
     where (now() at time zone e.timezone)::date > e.ends_on + 30));

  with gone as (
    delete from parent_registrations r using events e
     where e.id = r.event_id and (now() at time zone e.timezone)::date > e.ends_on + 30
    returning 1
  )
  select count(*)::int into n from gone;
  delete from parent_removed_adults x using events e
   where e.id = x.event_id and (now() at time zone e.timezone)::date > e.ends_on + 30;
  return n;
end;
$$;
revoke execute on function public.purge_parent_registrations() from public, anon, authenticated;
grant execute on function public.purge_parent_registrations() to service_role;

create or replace function public.purge_conference_bookings()
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  due uuid[];
  n int;
begin
  select coalesce(array_agg(b.id), '{}') into due
    from conference_bookings b join events e on e.id = b.event_id
   where (now() at time zone e.timezone)::date > e.ends_on + 30
      or (exists (select 1 from conference_settings s where s.event_id = e.id and s.schedule = 'weekly')
          and (now() at time zone e.timezone)::date > (b.starts_at at time zone e.timezone)::date + 30);

  perform public.forget_email_log(array(
    select p ->> 'email' from conference_bookings b
      cross join lateral jsonb_array_elements(b.parents) p
     where b.id = any (due)));

  with gone as (
    delete from conference_bookings b where b.id = any (due)
    returning 1
  )
  select count(*)::int into n from gone;
  return n;
end;
$$;
revoke execute on function public.purge_conference_bookings() from public, anon, authenticated;
grant execute on function public.purge_conference_bookings() to service_role;
