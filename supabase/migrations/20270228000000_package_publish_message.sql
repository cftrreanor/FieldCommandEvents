-- Conference setup, phone first (owner decision CS3, docs/design-decisions/2026-12-09-conference-setup.md): the
-- one-at-a-time publish message says "package", never "plan" (docs/brand-voice.md), for every kind of event.
-- Redefined from the newest version (20270211000000_pricing_page.sql) with only that word changed. Safe to run twice:
-- "create or replace", and the same grants as before (no one but security-definer callers runs it).

-- Why this event can't be published (from 20270211000000_pricing_page.sql, itself from 20270104000000_drafts_any_type.sql). The pass offer names a pass only
-- when one is on the website, and each message has a way forward when no package fits. A lapsed plan names what
-- Free publishes now (from the Free package, not a fixed list) and offers a pass when one is shown.
create or replace function public.org_publish_reason(p_org uuid, p_type text, p_event uuid)
returns text
language plpgsql stable security definer set search_path = public
as $$
declare
  tier plan_tiers := public.org_tier(p_org);
  chosen text;
  other text;
  pass_price integer;
  up text;
begin
  if tier.code is null then
    return 'That account wasn''t found.';
  end if;
  chosen := (select package from organizations where id = p_org);
  if not p_type = any (tier.event_types) then
    if public.org_pass_for(p_org, p_type, p_event) is not null then
      return null;
    end if;
    pass_price := (select price_cents from plan_tiers
                    where kind = 'pass' and show_on_website and p_type = any (event_types) order by sort, code limit 1);
    if chosen <> tier.code then
      return format('Your %s plan isn''t active right now, so you can publish %s only. %s',
                    (select name from plan_tiers where code = chosen), public.event_types_words(tier.event_types),
                    case when pass_price is not null
                         then format('Add a %s pass, or write to us to renew it.', public.event_type_words(p_type))
                         else 'Write to us to renew it.' end);
    end if;
    up := public.upgrade_for(p_type);
    if pass_price is not null then
      return format('Your %s plan doesn''t include %s. Add a %s pass or %s.',
                    tier.name, public.event_type_words(p_type, true), public.event_type_words(p_type),
                    coalesce('upgrade to ' || up, 'write to us about a plan that includes them'));
    end if;
    return format('Your %s plan doesn''t include %s. %s', tier.name, public.event_type_words(p_type, true),
                  coalesce('Upgrade to ' || up || '.', 'Write to us about a plan that includes them.'));
  end if;
  if p_type in ('conference', 'meeting') and not tier.weekly_hours
     and exists (select 1 from conference_settings where event_id = p_event and schedule = 'weekly') then
    up := public.upgrade_for(p_type, 'weekly_hours');
    return format('Your %s plan doesn''t include weekly hours. %s', tier.name,
                  coalesce('Upgrade to ' || up || ' for them.', 'Write to us about a plan that includes them.'));
  end if;
  if p_type = any (tier.one_at_a_time) then
    select name into other from events
     where organization_id = p_org and event_type::text = p_type and status = 'published' and id is distinct from p_event
       and ends_on >= (now() at time zone timezone)::date
     order by starts_on limit 1;
    if other is not null then
      up := public.upgrade_for(p_type);
      return format('Your %s package publishes one %s at a time, and %s is published. You can publish this one after %s ends%s.',
                    tier.name, public.event_type_words(p_type), other, other, coalesce(', or upgrade to ' || up, ''));
    end if;
  end if;
  return null;
end;
$$;
revoke execute on function public.org_publish_reason(uuid, text, uuid) from public, anon, authenticated;
