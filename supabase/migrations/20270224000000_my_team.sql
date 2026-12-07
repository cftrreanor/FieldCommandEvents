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
--      ("make room: the Free package includes 2 licenses and your team is using 6. Remove 5 …"), so the page and
--      every refusal quote one sentence (L1). Nothing else changes.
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
      -- My team's words (docs/design-specs/2026-12-06-my-team.md, round 3): the number explained, with the spot it
      -- makes room for. "the Free package includes 2" said the same way everywhere (round 4).
      fix := 'To add someone, write to us about a package with more licenses'
             || case when target >= 1 then
                  format(', or make room: the %s package includes %s and your team is using %s. Remove %s %s, and you''ll have 1 spot for someone new',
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
