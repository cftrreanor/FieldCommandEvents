-- =============================================================================
-- System emails: the sentences added when they apply, and the footer, are editable (owner EE1–EE3,
-- docs/design-decisions/2026-12-11-email-editor.md).
--
--   * system_email_overrides.parts: each edited sentence by its part key (src/lib/system-emails.ts lists them).
--     A key that isn't there: the built-in words. A blank string: left out (the app keeps required ones filled).
--   * admin_save_system_email(): takes the parts too. Platform admins only, logged in admin_log, as before.
-- Safe to run twice.
-- =============================================================================

alter table public.system_email_overrides add column if not exists parts jsonb not null default '{}'::jsonb;
do $$ begin
  alter table public.system_email_overrides add constraint system_email_overrides_parts_object check (jsonb_typeof(parts) = 'object');
exception when duplicate_object then null;
end $$;
grant select on public.system_email_overrides to authenticated;
grant select, insert, update, delete on public.system_email_overrides to service_role;

-- The five-word version becomes one with the parts (from 20261227000000_system_emails.sql).
drop function if exists public.admin_save_system_email(text, text, text, text, text);
create or replace function public.admin_save_system_email(
  p_key text, p_subject text, p_heading text, p_body text, p_button_label text, p_parts jsonb default '{}'::jsonb
)
returns void
language plpgsql security definer set search_path = public
as $$
declare part record;
begin
  if not public.is_platform_admin() then
    raise exception 'Only Field Command Events admins can change system emails.' using errcode = '42501';
  end if;
  p_parts := coalesce(p_parts, '{}'::jsonb);
  if jsonb_typeof(p_parts) <> 'object' then
    raise exception 'The sentences must be a list of words by name.' using errcode = '22023';
  end if;
  for part in select key, value from jsonb_each(p_parts) loop
    if part.key !~ '^[a-z][a-z0-9_]{0,40}$' or jsonb_typeof(part.value) <> 'string' or char_length(part.value #>> '{}') > 1000 then
      raise exception 'One of the sentences is too long or not words.' using errcode = '22023';
    end if;
  end loop;
  insert into system_email_overrides (key, subject, heading, body, button_label, parts, updated_by, updated_at)
  values (p_key, trim(p_subject), trim(p_heading), trim(p_body), nullif(trim(coalesce(p_button_label, '')), ''), p_parts, auth.uid(), now())
  on conflict (key) do update
    set subject = excluded.subject, heading = excluded.heading, body = excluded.body,
        button_label = excluded.button_label, parts = excluded.parts, updated_by = excluded.updated_by, updated_at = now();
  insert into admin_log (admin_id, action, details)
  values (auth.uid(), 'system_email_changed', jsonb_build_object('key', p_key));
end;
$$;
revoke execute on function public.admin_save_system_email(text, text, text, text, text, jsonb) from public, anon;
grant execute on function public.admin_save_system_email(text, text, text, text, text, jsonb) to authenticated;
