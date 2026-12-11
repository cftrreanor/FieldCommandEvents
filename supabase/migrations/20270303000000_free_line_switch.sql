-- =============================================================================
-- Pricing page: Free and Free Teacher get a "Shown" switch like the paid packages (owner, 2026-12-11).
--
--   * plan_tiers.free_line_shown: whether a free package's one line shows on the pricing page (and so its compare
--     column, the cheapest-choice suggestions, and the home page's free line, which read the same list). Starts
--     true, so nothing changes until an admin switches one off. Only the pricing page reads it: accounts on Free
--     keep everything, and show_on_website (cards, campaigns, upgrade suggestions) is untouched.
--   * admin_set_free_line_shown(): platform admins only, Free and Free Teacher only, logged in admin_log.
--   * pricing_page(): the free list leaves out a hidden free package. Otherwise as 20270214000000_tmea_campaign.sql.
-- Safe to run twice.
-- =============================================================================

alter table public.plan_tiers add column if not exists free_line_shown boolean not null default true;

create or replace function public.admin_set_free_line_shown(p_code text, p_show boolean, p_note text default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  before plan_tiers;
begin
  if not public.is_platform_admin() then
    raise exception 'Only Field Command Events admins can change packages' using errcode = '42501';
  end if;
  select * into before from plan_tiers where code = p_code and kind = 'package' for update;
  if before.code is null then
    raise exception 'That package doesn''t exist' using errcode = 'P0001';
  end if;
  if before.code not in ('free', 'free_teacher') then
    raise exception '% is a card on the pricing page: use its Show on website switch', before.name using errcode = 'P0001';
  end if;
  if before.free_line_shown = coalesce(p_show, false) then
    return;
  end if;
  update plan_tiers set free_line_shown = coalesce(p_show, false) where code = p_code;
  insert into admin_log (admin_id, action, details)
  values (auth.uid(), case when p_show then 'free_line_shown' else 'free_line_hidden' end, jsonb_build_object(
    'code', p_code, 'name', before.name, 'note', nullif(btrim(coalesce(p_note, '')), '')));
end;
$$;
revoke execute on function public.admin_set_free_line_shown(text, boolean, text) from public, anon;
grant execute on function public.admin_set_free_line_shown(text, boolean, text) to authenticated, service_role;

create or replace function public.pricing_page()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  live boolean := coalesce((select pricing_page_live from site_settings where id), false);
begin
  if not live and not public.is_platform_admin() then
    return null;
  end if;
  return jsonb_build_object(
    'live', live,
    'packages', coalesce((
      select jsonb_agg(jsonb_build_object(
               'code', t.code, 'name', t.name, 'kind', t.kind,
               'event_types', to_jsonb(t.event_types), 'one_at_a_time', to_jsonb(t.one_at_a_time),
               'weekly_hours', t.weekly_hours, 'max_team', t.max_team, 'event_staff', t.event_staff,
               'volunteer_history', t.volunteer_history,
               'price_year_cents', nullif(t.price_year_cents, 0),
               'price_month_cents', nullif(t.price_month_cents, 0),
               'teacher_rate', t.teacher_rate,
               'teacher_year_cents', case when t.teacher_rate then nullif(t.teacher_year_cents, 0) end,
               'best_for', t.best_for, 'recommended', t.recommended, 'sort', t.sort)
             order by t.sort, t.code)
        from plan_tiers t
       where t.kind = 'package' and t.show_on_website and t.retired_at is null
         and t.code not in ('free', 'free_teacher') and cardinality(t.event_types) > 0), '[]'::jsonb),
    'passes', coalesce((
      select jsonb_agg(jsonb_build_object(
               'code', t.code, 'name', t.name, 'kind', t.kind, 'event_type', t.event_types[1],
               'price_cents', nullif(t.price_cents, 0), 'sort', t.sort)
             order by t.sort, t.code)
        from plan_tiers t
       where t.kind = 'pass' and t.show_on_website), '[]'::jsonb),
    'free', coalesce((
      select jsonb_agg(jsonb_build_object(
               'code', t.code, 'name', t.name, 'kind', t.kind,
               'event_types', to_jsonb(t.event_types), 'one_at_a_time', to_jsonb(t.one_at_a_time),
               'weekly_hours', t.weekly_hours, 'max_team', t.max_team, 'event_staff', t.event_staff,
               'volunteer_history', t.volunteer_history, 'sort', t.sort)
             order by t.sort, t.code)
        from plan_tiers t
       where t.code in ('free', 'free_teacher') and t.retired_at is null and t.free_line_shown), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.pricing_page() from public;
grant execute on function public.pricing_page() to anon, authenticated, service_role;
