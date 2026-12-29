-- Video accounts (docs/design-specs/2026-12-20-video-links.md, slice 1): an organizer connects Zoom or Google once, so
-- the app can make a meeting for each booking. The stored key can make and remove meetings in the organizer's real
-- account, so only the server reads this table: no grants to anon or authenticated, and no policies. Pages see the
-- organizer's own connections through my_video_connections(), which never returns the key. Safe to run twice.

create table if not exists public.video_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null check (provider in ('zoom', 'google')),
  -- The account's own email and id at Zoom or Google ("Connected as …"; Zoom's deauthorization names the id).
  account_email text,
  provider_user_id text,
  -- AES-256-GCM with VIDEO_TOKEN_KEY (lib/video-crypto), never plain text.
  refresh_token_enc text not null,
  status text not null default 'connected' check (status in ('connected', 'broken')),
  broken_at timestamptz,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, provider)
);

alter table public.video_connections enable row level security;
revoke all on public.video_connections from anon, authenticated;
grant select, insert, update, delete on public.video_connections to service_role;

create index if not exists video_connections_provider_user on public.video_connections (provider, provider_user_id);

-- The signed-in organizer's own connections, without the key.
create or replace function public.my_video_connections()
returns table (provider text, account_email text, status text, broken_at timestamptz, connected_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select c.provider, c.account_email, c.status, c.broken_at, c.connected_at
  from public.video_connections c
  where c.user_id = auth.uid()
  order by c.provider;
$$;

revoke all on function public.my_video_connections() from public, anon;
grant execute on function public.my_video_connections() to authenticated, service_role;

-- Disconnect: removes only the signed-in organizer's own connection. Returns whether there was one.
create or replace function public.delete_my_video_connection(p_provider text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  gone int;
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  delete from public.video_connections where user_id = auth.uid() and provider = p_provider;
  get diagnostics gone = row_count;
  return gone > 0;
end;
$$;

revoke all on function public.delete_my_video_connection(text) from public, anon;
grant execute on function public.delete_my_video_connection(text) to authenticated, service_role;
