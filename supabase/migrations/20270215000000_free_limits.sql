-- =============================================================================
-- Free's limits once a package or free period has ended (owner decisions docs/design-decisions/2026-12-06-free-limits.md).
--
-- Each account has a stored package (package_tier) and the package it's on now (org_tier): Free when a paid
-- package, a pilot, a trial, or a sign-up offer such as TMEA 2027 has ended (org_has_active_plan). Publishing
-- already followed org_tier. Until now the team limits followed the stored package, so an account whose package
-- had ended kept the old package's licenses and could still add Volunteer Leads and Coordinators.
--
--   * Decision 1, keep them and block new adds: nobody is removed and no invitation is cancelled. Everyone on the
--     team keeps their access, and an invitation sent before still works when it's accepted. Nobody new can be
--     added (a host, a co-host, a Volunteer Lead, a Coordinator, an invitation, a resend of an expired or held
--     invitation, an Undo) until the team is within the limit of the package the account is on now.
--   * Decision 2, all of it: one rule for every account on Free now (TMEA, pilot, trial, ended paid package),
--     covering licenses (max_team) and Volunteer Leads and Coordinators (event_staff).
--   * Unchanged: someone already on the team (or invited) doesn't use another license; demo addresses never count;
--     accounts whose package is active, and accounts on Free or Free Teacher, follow the same rules as before.
--
-- Redefined from their latest versions, each switched from package_tier to org_tier:
--   team_add_reason (20270214000000_tmea_campaign.sql), team_is_full (20270116000000_team_full_for_leads.sql),
--   team_spots and copy_publish_check (20270207000000_duplicate_event.sql), account_plan
--   (20270128000100_event_cohosts.sql). The triggers (team_limits_on_members, team_limits_on_invitations), the
--   resend (prepare_invitation_email), Undo (undo_team_removals), and copy_coordinators all ask team_add_reason, so
--   they follow without changes.
--
-- Safe to run twice.
-- =============================================================================

-- 1. Counts the messages and screens share --------------------------------------------------------------------
-- Open invitations to people not on the team yet: each uses a license (the same count team_spots has always shown).
create or replace function public.team_invited_count(p_org uuid)
returns integer
language sql stable security definer set search_path = public
as $$
  select count(distinct lower(i.email::text))::int
    from invitations i left join events e on e.id = i.event_id
   where i.organization_id = p_org and i.accepted_at is null and i.expires_at > now()
     and not i.held_for_publish
     and (e.id is null or e.ends_on >= (now() at time zone e.timezone)::date)
     and lower(i.email::text) not like '%@demo.fieldcommandevents.com'
     and lower(i.email::text) not in (select lower(p.email::text) from profiles p
                                       where p.id in (select m.user_id from organization_members m where m.organization_id = p_org)
                                          or p.id in (select s.user_id from event_staff s join events ev on ev.id = s.event_id
                                                       where ev.organization_id = p_org
                                                         and ev.ends_on >= (now() at time zone ev.timezone)::date));
$$;
revoke execute on function public.team_invited_count(uuid) from public, anon, authenticated;

-- The Volunteer Leads and Coordinators the account has now (on events that aren't over, or invited and not
-- expired), each counted once: "the ones you have keep their access" only when there are some.
create or replace function public.team_staff_count(p_org uuid)
returns integer
language sql stable security definer set search_path = public
as $$
  select count(distinct t.email)::int from (
    select lower(p.email::text) as email
      from event_staff s join events e on e.id = s.event_id join profiles p on p.id = s.user_id
     where e.organization_id = p_org and s.role in ('volunteer_director', 'section_lead')
       and e.ends_on >= (now() at time zone e.timezone)::date
    union
    select lower(i.email::text)
      from invitations i join events e on e.id = i.event_id
     where i.organization_id = p_org and i.accepted_at is null and i.expires_at > now()
       and i.role in ('volunteer_director', 'section_lead') and not i.as_host
       and e.ends_on >= (now() at time zone e.timezone)::date
  ) t
  where t.email not like '%@demo.fieldcommandevents.com';
$$;
revoke execute on function public.team_staff_count(uuid) from public, anon, authenticated;

-- 2. Why this person can't join the team -----------------------------------------------------------------------
-- team_add_reason (from 20270214000000_tmea_campaign.sql), following the package the account is on now. When the
-- account is on Free because something ended, the messages say so: what the limit is, that nobody lost access,
-- and the way forward. Other messages are unchanged (the full-team one still starts "Your team is full": the app
-- and undo_team_removals look for it).
create or replace function public.team_add_reason(p_org uuid, p_user uuid, p_email text, p_staff boolean)
returns text
language plpgsql stable security definer set search_path = public
as $$
declare
  tier plan_tiers := public.org_tier(p_org);
  own plan_tiers := public.package_tier(p_org);
  ended boolean;
  addr text := lower(coalesce(p_email, (select email::text from profiles where id = p_user), ''));
  bigger text;
  staff_plan text;
  used int;
  invited int;
  people int;
  target int;
  removing int;
  fix text;
begin
  if tier.code is null or addr like '%@demo.fieldcommandevents.com' then
    return null;
  end if;
  -- On Free now because a package, pilot, trial, or free period ended.
  ended := own.code is distinct from tier.code;
  if p_staff and not tier.event_staff then
    if ended and p_user is not null
       and exists (select 1 from invitations i
                    where i.organization_id = p_org and lower(i.email::text) = addr
                      and i.accepted_at is null and i.expires_at > now() and not i.held_for_publish
                      and not i.as_host and i.role in ('volunteer_director', 'section_lead')) then
      -- Accepting an invitation sent before it ended (decision 1): it still works. (The license check below lets
      -- them in too: the open invitation already uses their license.)
      null;
    elsif ended then
      return format('You can''t add Volunteer Leads or Coordinators on the %s package.%s Write to us about a package that includes them.',
                    tier.name,
                    case when public.team_staff_count(p_org) > 0 then ' The ones you have keep their access.' else '' end);
    else
      staff_plan := public.upgrade_for(null, 'event_staff');
      return format('Your %s package doesn''t include Volunteer Leads and Coordinators. %s', tier.name,
                    coalesce(staff_plan || ' includes them. See your package on the Account page.', 'Write to us about a package that does.'));
    end if;
  end if;
  -- Already using a license (on the team, or invited): adding them again doesn't use another.
  if addr <> '' and addr in (select public.org_team(p_org)) then
    return null;
  end if;
  used := (select count(*) from public.org_team(p_org));
  if tier.max_team is not null and used >= tier.max_team then
    if ended then
      invited := least(public.team_invited_count(p_org), used);
      people := used - invited;
      -- The way forward: the package first, then the exact number to remove (the team gets down to one under the
      -- limit; the Account Host can't be removed, so never below 1). Light check K1, owner decision 2026-12-06.
      target := tier.max_team - 1;
      removing := used - tier.max_team + 1;
      fix := 'To add someone, write to us about a package with more licenses'
             || case when target >= 1 then
                  format(', or get your team down to %s by removing %s %s',
                         target || case when target = 1 then ' license' else ' licenses' end,
                         removing,
                         case when invited > 0 then case when removing = 1 then 'person or invitation' else 'people or invitations' end
                              else case when removing = 1 then 'person' else 'people' end end)
                else '' end || '.';
      if invited = 0 then
        return format('Your team has %s, and the %s package includes %s. Everyone on it keeps their access. %s',
                      people || case when people = 1 then ' person' else ' people' end,
                      tier.name,
                      tier.max_team || case when tier.max_team = 1 then ' license' else ' licenses' end,
                      fix);
      end if;
      return format('Your team uses %s licenses (%s and %s), and the %s package includes %s. Everyone on it keeps their access, and invitations already sent still work. %s',
                    used,
                    people || case when people = 1 then ' person' else ' people' end,
                    invited || case when invited = 1 then ' invitation' else ' invitations' end,
                    tier.name, tier.max_team, fix);
    end if;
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
revoke execute on function public.team_add_reason(uuid, uuid, text, boolean) from public, anon, authenticated;

-- 3. Whether the team is full (from 20270116000000_team_full_for_leads.sql) --------------------------------------
create or replace function public.team_is_full(p_org uuid)
returns boolean
language plpgsql stable security definer set search_path = public
as $$
declare
  tier plan_tiers := public.org_tier(p_org);
begin
  if not (public.is_org_admin(p_org)
          or exists (select 1 from events e where e.organization_id = p_org and public.can_manage_volunteers(e.id))) then
    raise exception 'Only the account''s hosts and Volunteer Leads can see that' using errcode = '42501';
  end if;
  return tier.max_team is not null and (select count(*) from public.org_team(p_org)) >= tier.max_team;
end;
$$;
revoke execute on function public.team_is_full(uuid) from public, anon;
grant execute on function public.team_is_full(uuid) to authenticated;

-- 4. Licenses for My team (from 20270207000000_duplicate_event.sql) ----------------------------------------------
-- Now with what ended: 'ended' (on Free now because the package, pilot, trial, or free period ended), the stored
-- package's name ('package_name'), and how many Volunteer Leads and Coordinators the account has ('staff').
create or replace function public.team_spots(p_org uuid)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  tier plan_tiers := public.org_tier(p_org);
  own plan_tiers := public.package_tier(p_org);
begin
  if not public.is_org_admin(p_org) then
    raise exception 'Only the account''s hosts can see its team' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'used', (select count(*) from public.org_team(p_org)),
    'invited', public.team_invited_count(p_org),
    'max', tier.max_team,
    'plan', tier.name,
    'event_staff', coalesce(tier.event_staff, true),
    'ended', own.code is distinct from tier.code,
    'package_name', own.name,
    'staff', public.team_staff_count(p_org)
  );
end;
$$;
revoke execute on function public.team_spots(uuid) from public, anon;
grant execute on function public.team_spots(uuid) to authenticated;

-- 5. A duplicated event's Publish step (from 20270207000000_duplicate_event.sql) ---------------------------------
create or replace function public.copy_publish_check(p_event uuid)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  c     event_copies;
  ev    events;
  tier  plan_tiers;
  used  int;
begin
  if not public.is_event_admin(p_event) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select * into c from event_copies where event_id = p_event;
  if c.event_id is null then
    return null;
  end if;
  select * into ev from events where id = p_event;
  -- The package the account is on now: Free once its package or free period has ended.
  tier := public.org_tier(ev.organization_id);
  used := (select count(*) from public.org_team(ev.organization_id));
  return jsonb_build_object(
    'source', (c.summary -> 'source') || jsonb_build_object('name', (select se.name from events se where se.id = c.source_event_id)),
    'days_moved', c.days_moved,
    'created_at', c.created_at,
    'first_published_at', c.first_published_at,
    'steps', (select coalesce(jsonb_agg(jsonb_build_object('step', s.step, 'opened', s.opened_at is not null)
                order by array_position(array['details', 'rooms', 'registration', 'jobs', 'volunteers'], s.step)), '[]')
                from event_copy_steps s where s.event_id = p_event),
    -- Every spot still holding "[new date]" (publishing waits for them).
    'new_dates', public.copy_new_date_spots_any(p_event),
    'invitations', (select coalesce(jsonb_agg(to_jsonb(cc)), '[]') from public.copy_coordinators(p_event) cc),
    'team', jsonb_build_object('used', used, 'max', tier.max_team,
                               'free', case when tier.max_team is null then null else greatest(tier.max_team - used, 0) end,
                               'coordinators_included', coalesce(tier.event_staff, true)),
    'discard_blocker', public.copy_discard_blocker(p_event));
end;
$$;
revoke execute on function public.copy_publish_check(uuid) from public, anon;
grant execute on function public.copy_publish_check(uuid) to authenticated;

-- 6. What an account has and uses (from 20270128000100_event_cohosts.sql) -----------------------------------------
-- Licenses and Volunteer Leads and Coordinators follow the package the account is on now; the stored package's
-- stay readable as own_max_team and own_event_staff. Drafts and volunteer history still follow the stored package.
create or replace function public.account_plan(p_org uuid)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  o organizations;
  tier plan_tiers := public.org_tier(p_org);
  own plan_tiers := public.package_tier(p_org);
begin
  select * into o from organizations where id = p_org;
  if o.id is null or not (public.is_org_admin(p_org) or public.is_platform_admin() or exists (select 1 from events ev where ev.organization_id = p_org and public.is_event_admin(ev.id)) or public.can_see_volunteer_history(p_org)
                          or coalesce(auth.jwt() ->> 'role', '') = 'service_role') then
    raise exception 'Only the account''s hosts can see its plan.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'package', o.package,
    'package_name', (select name from plan_tiers where code = o.package),
    -- What it's on now: Free while a paid package's plan isn't active.
    'active', tier.code,
    'active_name', tier.name,
    'rate', o.rate,
    'event_types', to_jsonb(tier.event_types),
    -- What it can make drafts of: its own package's types (plus any with a pass).
    'own_event_types', to_jsonb(own.event_types),
    'one_at_a_time', to_jsonb(tier.one_at_a_time),
    'weekly_hours', tier.weekly_hours,
    -- Licenses and event staff follow the package it's on now (2026-12-06 decision 2).
    'max_team', tier.max_team,
    'event_staff', tier.event_staff,
    'own_max_team', own.max_team,
    'own_event_staff', own.event_staff,
    'volunteer_history', own.volunteer_history,
    -- Whether the Volunteer tracking page shows (also after a downgrade, with history).
    'volunteer_tracking', public.volunteer_tracking_open(p_org),
    'team', (select count(*) from public.org_team(p_org)),
    'published', coalesce((select jsonb_object_agg(t, n) from (
                   select event_type::text t, count(*) n from events
                    where organization_id = p_org and status = 'published' and ends_on >= (now() at time zone timezone)::date group by event_type) x), '{}'::jsonb),
    'passes_unused', coalesce((select jsonb_object_agg(t, n) from (
                   select event_type::text t, count(*) n from event_passes
                    where organization_id = p_org and event_id is null and expires_at > now() group by event_type) x), '{}'::jsonb),
    'pass_total_cents', o.pass_total_cents
  );
end;
$$;
revoke execute on function public.account_plan(uuid) from public, anon;
grant execute on function public.account_plan(uuid) to authenticated, service_role;
