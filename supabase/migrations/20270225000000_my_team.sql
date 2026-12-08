-- =============================================================================
-- My team, phone first (docs/design-specs/2026-12-06-my-team.md, owner decisions
-- docs/design-decisions/2026-12-06-my-team.md rows 10, 13, 17, and the round 3 wording list).
--
--   1. team_can_add (new, row 10 as settled in round 4): could someone be added to this account's team right now, as a
--      Volunteer Lead or Coordinator, or as a co-host, counting one person's license as already gone? Only yes or no,
--      never the package's name or the count. My team words Undo, Invite again, the cancel confirm, and a helper's
--      Leave from it, so the page never promises what the database would refuse (L4, L8).
--   2. account_contacts (widened, row 13; and row 17): answers for an account while one of your events there is
--      at most 10 days over (the same 10 days as event access, 20270117000000_past_helpers_access.sql), and says
--      whether the package the account is on now includes Volunteer Leads and Coordinators (a yes or no only).
--   3. team_add_reason (redefined from 20270215000000_free_limits.sql): the over-the-limit fix in My team's words
--      ("make room: the Free package includes 2 licenses and your team is using 6. Remove 5 …, and you'll have room for
--      someone new"), so the page and every refusal quote one sentence (L1), with "license" and never "spot".
--   4. Removing during the 10 days after an event (owner decision 18, 2026-12-08): the Account Host and co-hosts can
--      take a Volunteer Lead or Coordinator off an event that ended up to 10 days ago (their access ends right away).
--      After those 10 days their role is history and stays ("staff: hosts remove" and "staff: directors remove section
--      leads", from their latest versions).
--   5. undo_team_removals (redefined from its newest version, 20270214000000_tmea_campaign.sql): a refusal for the
--      team's licenses says the database's own sentence (team_add_reason), not a shorter one of its own (built check,
--      Engineer 5). Nothing else changes (E11).
--   6. invitations.sending_at: a send is claimed in one statement before it goes out, so two taps at the same moment
--      send one email (E2). Server only: nobody signed in can read or change it.
--   7. team_removal_job_names (new): the jobs a removed Coordinator led, for "Was: Coordinator of …, leading …", for
--      whoever can see the removal.
--
-- Safe to run twice. Grants are in this file.
-- =============================================================================

-- 1. team_can_add ------------------------------------------------------------------------------------------------
create or replace function public.team_can_add(p_org uuid, p_staff boolean, p_leaving uuid default null)
returns boolean
language plpgsql stable security definer set search_path = public
as $$
declare
  tier plan_tiers;
  leaving text;
  used int;
begin
  -- Only the account's hosts and the people on its event teams (up to 10 days after their event) get an answer;
  -- anyone else hears "no", never an error that says the account exists.
  if auth.uid() is null
     or not (public.is_org_admin(p_org)
             or exists (select 1 from event_staff s join events e on e.id = s.event_id
                         where s.user_id = auth.uid() and e.organization_id = p_org
                           and (now() at time zone e.timezone)::date <= e.ends_on + 10)) then
    return false;
  end if;
  tier := public.org_tier(p_org);
  -- The same rules as team_add_reason(p_org, null, null, p_staff) is null.
  if tier.code is null then
    return true;
  end if;
  if p_staff and not coalesce(tier.event_staff, true) then
    return false;
  end if;
  -- The person leaving (or being removed) counts as gone, but only someone on this account's team or in its
  -- removals: anyone else is ignored, so this can't be used to learn about other accounts.
  if p_leaving is not null
     and (exists (select 1 from organization_members m where m.organization_id = p_org and m.user_id = p_leaving)
          or exists (select 1 from event_staff s join events e on e.id = s.event_id
                      where e.organization_id = p_org and s.user_id = p_leaving)
          or exists (select 1 from team_removals r where r.organization_id = p_org and r.user_id = p_leaving)) then
    select lower(p.email::text) into leaving from profiles p where p.id = p_leaving;
  end if;
  select count(*) into used from public.org_team(p_org) t(email) where t.email is distinct from leaving;
  return tier.max_team is null or used < tier.max_team;
end;
$$;
revoke execute on function public.team_can_add(uuid, boolean, uuid) from public, anon;
grant execute on function public.team_can_add(uuid, boolean, uuid) to authenticated;

-- 2. account_contacts (from 20270116000000_team_full_for_leads.sql) ------------------------------------------------
-- The return type gains a column, so it's dropped and made again.
drop function if exists public.account_contacts(uuid[]);
create function public.account_contacts(p_orgs uuid[])
returns table (organization_id uuid, organization text, host_name text, host_email text, staff_included boolean)
language sql stable security definer set search_path = public
as $$
  select o.id, o.name, coalesce(nullif(p.full_name, ''), p.email::text), p.email::text,
         coalesce((public.org_tier(o.id)).event_staff, true)
    from organizations o
    left join organization_members m on m.organization_id = o.id and m.role = 'owner'
    left join profiles p on p.id = m.user_id
   where o.id = any (p_orgs)
     and exists (select 1 from event_staff s join events e on e.id = s.event_id
                  where s.user_id = auth.uid() and e.organization_id = o.id
                    and (now() at time zone e.timezone)::date <= e.ends_on + 10);
$$;
revoke execute on function public.account_contacts(uuid[]) from public, anon;
grant execute on function public.account_contacts(uuid[]) to authenticated;

-- 3. team_add_reason (from 20270215000000_free_limits.sql) ---------------------------------------------------------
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
      -- My team's words (docs/design-specs/2026-12-06-my-team.md, round 3): the number explained, with what it makes
      -- room for. "the Free package includes 2" said the same way everywhere (round 4).
      fix := 'To add someone, write to us about a package with more licenses'
             || case when target >= 1 then
                  format(', or make room: the %s package includes %s and your team is using %s. Remove %s %s, and you''ll have room for someone new',
                         tier.name,
                         tier.max_team || case when tier.max_team = 1 then ' license' else ' licenses' end,
                         used,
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

-- 4. Removing during the 10 days after an event (owner decision 18) ------------------------------------------------
-- From "staff: hosts remove" in 20270128000100_event_cohosts.sql. A Volunteer Lead or Coordinator: by the event's hosts
-- (the Account Host, co-hosts of every event, and the event's co-hosts while they have access), until 10 days after
-- the event ends in its own time zone, the same 10 days as their access (20270117000000_past_helpers_access.sql).
-- After that the role is history (Past events, Invite again) and stays. A co-host of one event: as before.
drop policy if exists "staff: hosts remove" on public.event_staff;
create policy "staff: hosts remove" on public.event_staff
  for delete to authenticated
  using ((role <> 'co_host' and public.is_event_admin(event_id)
          and exists (select 1 from events e where e.id = event_id and (now() at time zone e.timezone)::date <= e.ends_on + 10))
         or (role = 'co_host' and public.is_org_owner(public.event_org(event_id))));
-- A Volunteer Lead taking off a Coordinator (from 20261004030000_team_invitations_and_editing.sql): the same 10 days,
-- since the event's hosts also pass can_manage_volunteers.
drop policy if exists "staff: directors remove section leads" on public.event_staff;
create policy "staff: directors remove section leads" on public.event_staff
  for delete to authenticated
  using (role = 'section_lead' and public.can_manage_volunteers(event_id)
         and exists (select 1 from events e where e.id = event_id and (now() at time zone e.timezone)::date <= e.ends_on + 10));

-- 5. undo_team_removals (from its newest version, 20270214000000_tmea_campaign.sql) --------------------------------
-- Only the license refusal changes: it says team_add_reason's sentence as it is. Everything else is that version's
-- text, including (r.event_id is null or r.was_every), so a co-host of one event comes back to that event only.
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

  -- The license limit, once per person (holding another role means no new license): the database's own sentence.
  for who in select distinct t.user_id from team_removals t where t.id = any (p_ids) loop
    select public.team_add_reason(t.organization_id, who, null, bool_or(t.role <> 'co_host')) into reason
      from team_removals t where t.id = any (p_ids) and t.user_id = who group by t.organization_id;
    if reason is not null then
      raise exception '%', reason using errcode = 'P0001';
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
revoke execute on function public.undo_team_removals(uuid[]) from public, anon;
grant execute on function public.undo_team_removals(uuid[]) to authenticated;

-- 6. invitations.sending_at (E2) -------------------------------------------------------------------------------------
-- Set by the server in one statement ("update … where sending_at is null or older than 30 seconds returning"), and the
-- email goes out only if a row came back. Nobody signed in reads or changes it (column grants on invitations).
alter table public.invitations add column if not exists sending_at timestamptz;
revoke select (sending_at), update (sending_at) on public.invitations from anon, authenticated;
grant select, insert, update, delete on public.invitations to service_role;

-- 7. team_removal_job_names --------------------------------------------------------------------------------------------
-- The jobs a removed Coordinator led (team_removal_jobs is server only), for removals the caller can see: the same
-- people as the team_removals policies (the account's hosts, the event's hosts, and its Volunteer Leads for
-- Coordinators). Anyone else gets nothing.
create or replace function public.team_removal_job_names(p_ids uuid[])
returns table (removal_id uuid, job text)
language sql stable security definer set search_path = public
as $$
  select j.removal_id, st.name
    from team_removal_jobs j
    join team_removals r on r.id = j.removal_id
    join stations st on st.id = j.station_id
   where j.removal_id = any (p_ids)
     and r.role = 'section_lead'
     and r.event_id is not null
     and (public.is_event_admin(r.event_id) or public.can_manage_volunteers(r.event_id))
   order by st.sort_order, st.name;
$$;
revoke execute on function public.team_removal_job_names(uuid[]) from public, anon;
grant execute on function public.team_removal_job_names(uuid[]) to authenticated;
