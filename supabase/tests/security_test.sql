-- Behavioural tests for the core schema: capacity locking, time-gated contact
-- details and role permissions. Run with: npm run test:db
-- Every check raises an exception on failure, so the script stops at the first
-- broken rule.
\set ON_ERROR_STOP on
set client_min_messages = warning;

-- ---------------------------------------------------------------------------
-- Fixtures (as superuser)
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000001', 'host@example.com',     '{"full_name":"Hana Host"}'),
  ('00000000-0000-0000-0000-000000000002', 'director@example.com', '{"full_name":"Dee Director"}'),
  ('00000000-0000-0000-0000-000000000003', 'lead@example.com',     '{"full_name":"Lee Lead","phone":"+15125550103"}'),
  ('00000000-0000-0000-0000-000000000004', 'vol1@example.com',     '{"full_name":"Val One"}'),
  ('00000000-0000-0000-0000-000000000005', 'band@example.com',     '{"full_name":"Bo Band"}'),
  ('00000000-0000-0000-0000-000000000006', 'stranger@example.com', '{"full_name":"Sam Stranger"}'),
  ('00000000-0000-0000-0000-000000000007', 'newlead@example.com',  '{"full_name":"Nia Newlead"}');

do $$ begin
  assert (select count(*) from public.profiles) = 7, 'profiles are created from auth.users';
end $$;

-- Hosts are invited by FieldCommand: without an invitation, nobody can create an organization.
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  assert not public.has_host_invitation(), 'no invitation for a stranger';
  begin
    perform public.create_organization('Stranger Boosters', 'stranger-boosters');
    raise exception 'FAIL: created an organization without an invitation';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.admin_invite_host('stranger@example.com');
    raise exception 'FAIL: a non-admin invited a host';
  exception when insufficient_privilege then null;
  end;
  assert (select count(*) from public.host_invitations) = 0, 'invitations are hidden from non-admins';
end $$;
reset role;
insert into public.host_invitations (email) values ('host@example.com');

-- Organization without a plan, created through the RPC as the (invited) host.
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
select public.has_host_invitation() as invited \gset
\if :invited
\else
  \echo 'FAIL: the invited host has no invitation'
  select 1/0;
\endif
select id from public.create_organization('Pflugerville Band Boosters', 'pf-boosters') \gset org_
do $$ begin
  assert not public.has_host_invitation(), 'an invitation is used up by creating the organization';
  begin
    perform public.create_organization('Second Boosters', 'second-boosters');
    raise exception 'FAIL: one invitation created two organizations';
  exception when insufficient_privilege then null;
  end;
end $$;

-- A new account starts on the pilot; take it to "No plan" to check publishing needs one.
reset role;
update public.organizations set subscription_status = 'none', free_until = null;
set role authenticated;
do $$ declare new_event_id uuid; begin
  -- Drafts are free, and the host can read the new row back (the app uses
  -- INSERT ... RETURNING, which also has to pass the SELECT policies).
  insert into public.events (organization_id, name, slug, starts_on, ends_on, window_start, window_end, venue_address)
  values ((select id from public.organizations limit 1), 'X', 'xx', current_date, current_date, now(), now() + interval '1 hour', 'addr')
  returning id into new_event_id;
  assert new_event_id is not null, 'host reads back the event they created';
  -- ...but publishing needs a plan, whether on insert or by update.
  begin
    insert into public.events (organization_id, name, slug, status, starts_on, ends_on, window_start, window_end, venue_address)
    values ((select id from public.organizations limit 1), 'Y', 'yy', 'published', current_date, current_date, now(), now() + interval '1 hour', 'addr');
    raise exception 'FAIL: published an event without an active plan';
  exception when insufficient_privilege then null; -- RLS rejection
  end;
  begin
    update public.events set status = 'published' where slug = 'xx';
    raise exception 'FAIL: published a draft without an active plan';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.profiles set email = 'hijack@example.com' where id = auth.uid();
    raise exception 'FAIL: user changed their own login email in profiles';
  exception when insufficient_privilege then null;
  end;
  update public.profiles set full_name = 'Hana Host', phone = '+15125550101' where id = auth.uid();
  begin
    update public.organizations set subscription_status = 'active';
    raise exception 'FAIL: host changed their own billing status';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

delete from public.events where slug = 'xx';
update public.organizations set subscription_status = 'comped';

-- Two events: one 10 days out (contacts locked) and one today (unlocked).
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
insert into public.events (id, organization_id, name, slug, status, starts_on, ends_on, window_start, window_end,
                           venue_address, volunteer_signup_open, band_registration_open)
values
  ('10000000-0000-0000-0000-00000000000a', :'org_id', 'Future Classic', 'future', 'published',
   current_date + 10, current_date + 10, now() + interval '10 days', now() + interval '10 days 15 hours',
   '1 Stadium Rd', true, true),
  ('10000000-0000-0000-0000-00000000000b', :'org_id', 'Today Invitational', 'today', 'published',
   (now() at time zone 'America/Chicago')::date, (now() at time zone 'America/Chicago')::date,
   now() - interval '1 hour', now() + interval '10 hours', '2 Stadium Rd', true, true),
  ('10000000-0000-0000-0000-00000000000c', :'org_id', 'Secret Draft', 'draft', 'draft',
   current_date + 30, current_date + 30, now() + interval '30 days', now() + interval '30 days 5 hours',
   '3 Stadium Rd', false, false);

-- People join a team by accepting an invitation; set the team up directly here.
reset role;
insert into public.event_staff (event_id, user_id, role) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000002', 'volunteer_director'),
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000003', 'section_lead'),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-000000000003', 'section_lead');
set role authenticated;
-- A host can't add someone to the team without their say-so (their profile, email
-- and phone would then be readable by the host).
do $$ begin
  begin
    insert into public.event_staff (event_id, user_id, role)
    values ('10000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000006', 'section_lead');
    raise exception 'FAIL: a host added a stranger to the team directly';
  exception when insufficient_privilege then null;
  end;
  assert (select count(*) from public.profiles where id = '00000000-0000-0000-0000-000000000006') = 0,
         'a host can''t read a stranger''s profile';
end $$;

insert into public.stations (id, event_id, name, station_type) values
  ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', 'Parking', 'passive'),
  ('20000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000b', 'Warm-Up A', 'active_checkpoint');

insert into public.station_leads (station_id, user_id, event_id) values
  ('20000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-00000000000a'),
  ('20000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-00000000000b');

insert into public.shifts (id, station_id, title, starts_at, ends_at, max_capacity) values
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', 'Morning Parking',
   now() + interval '10 days', now() + interval '10 days 3 hours', 1),
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-00000000000a', 'Overlapping Parking',
   now() + interval '10 days 1 hour', now() + interval '10 days 4 hours', 5),
  ('30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-00000000000b', 'Warm-Up Crew',
   now(), now() + interval '3 hours', 5);

do $$ begin
  assert (select event_id from public.shifts where id = '30000000-0000-0000-0000-000000000003')
         = '10000000-0000-0000-0000-00000000000b', 'shift.event_id is derived from its station';
  begin
    update public.shifts set registered_count = 0;
    raise exception 'FAIL: user wrote registered_count';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- Volunteer signup: capacity, overlap, all-or-nothing
-- ---------------------------------------------------------------------------
set role service_role;
select public.register_volunteer('10000000-0000-0000-0000-00000000000a', 'Val One', 'Vol1@Example.com', '+15125550104',
       array['30000000-0000-0000-0000-000000000001']::uuid[]);
select public.register_volunteer('10000000-0000-0000-0000-00000000000b', 'Val One', 'vol1@example.com', '+15125550104',
       array['30000000-0000-0000-0000-000000000003']::uuid[]);

do $$ begin
  begin
    perform public.register_volunteer('10000000-0000-0000-0000-00000000000a', 'Late Larry', 'larry@example.com', '+15125550199',
            array['30000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001']::uuid[]);
    raise exception 'FAIL: overbooked a full shift';
  exception when sqlstate 'P0002' then null;
  end;
  assert (select registered_count from public.shifts where id = '30000000-0000-0000-0000-000000000002') = 0,
         'failed signup must not book any of the requested shifts';
  assert not exists (select 1 from public.volunteers where email = 'larry@example.com'),
         'failed signup must not leave a volunteer record behind';

  begin
    perform public.register_volunteer('10000000-0000-0000-0000-00000000000a', 'Val One', 'vol1@example.com', '+15125550104',
            array['30000000-0000-0000-0000-000000000002']::uuid[]);
    raise exception 'FAIL: allowed overlapping shifts';
  exception when sqlstate 'P0003' then null;
  end;

  begin
    perform public.register_volunteer('10000000-0000-0000-0000-00000000000c', 'Val One', 'vol1@example.com', '+15125550104',
            array[]::uuid[]);
    raise exception 'FAIL: signed up for an unpublished event';
  exception when sqlstate 'P0001' then null;
  end;
end $$;
reset role;

do $$ begin
  assert (select registered_count from public.shifts where id = '30000000-0000-0000-0000-000000000001') = 1,
         'registered_count incremented';
end $$;

-- The browser (anon) cannot call signup directly.
set role anon;
do $$ begin
  begin
    perform public.register_volunteer('10000000-0000-0000-0000-00000000000a', 'X', 'x@example.com', '1',
            array['30000000-0000-0000-0000-000000000002']::uuid[]);
    raise exception 'FAIL: anon called register_volunteer';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- Time-gated contact details for Section Leads (PRD §6.2)
-- ---------------------------------------------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$ declare r record; begin
  select * into r from public.station_roster('20000000-0000-0000-0000-00000000000a');
  assert r.volunteer_name = 'Val One', 'lead sees names before event day';
  assert r.email is null and r.phone is null and r.contact_locked, 'lead must NOT see contacts before event day';

  select * into r from public.station_roster('20000000-0000-0000-0000-00000000000b');
  assert r.phone = '+15125550104' and not r.contact_locked, 'lead sees contacts on event day';

  assert (select count(*) from public.volunteers) = 0, 'lead has no direct access to the volunteers table';
end $$;

-- Volunteer Director always sees contacts.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
do $$ declare r record; begin
  select * into r from public.station_roster('20000000-0000-0000-0000-00000000000a');
  assert r.phone is not null, 'director sees contacts before event day';
  assert (select count(*) from public.volunteers) = 1, 'director sees their event''s volunteers only';
end $$;

-- A stranger is refused.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  begin
    perform public.station_roster('20000000-0000-0000-0000-00000000000a');
    raise exception 'FAIL: stranger read a roster';
  exception when insufficient_privilege then null;
  end;
  assert (select count(*) from public.volunteers) = 0, 'stranger sees no volunteers';
  assert (select count(*) from public.my_agenda()) = 0, 'stranger has no agenda';
end $$;

-- ---------------------------------------------------------------------------
-- Volunteer dashboard
-- ---------------------------------------------------------------------------
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000004","email":"vol1@example.com"}';
do $$ declare n int; begin
  select count(*) into n from public.my_agenda();
  assert n = 2, format('volunteer sees one agenda across events (got %s)', n);
  assert (select lead_phone from public.my_agenda() limit 1) = '+15125550103', 'volunteer sees their lead''s phone';
  assert (select count(*) from public.volunteers) = 2, 'volunteer reads only their own records';
end $$;

-- Volunteer cancels their own shift; the slot is released.
select public.cancel_assignment(va.id)
  from public.volunteer_assignments va where va.shift_id = '30000000-0000-0000-0000-000000000001';
reset role;
do $$ begin
  assert (select registered_count from public.shifts where id = '30000000-0000-0000-0000-000000000001') = 0,
         'cancel releases the slot';
end $$;

-- ---------------------------------------------------------------------------
-- Bands
-- ---------------------------------------------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000005","email":"band@example.com"}';
do $$ begin
  begin
    insert into public.bands (event_id, director_user_id, school_name, band_name, classification, school_address,
                              contact_email, head_director_name, head_director_email, head_director_phone,
                              student_count, chaperone_count)
    values ('10000000-0000-0000-0000-00000000000a', auth.uid(), 'Central HS', 'Mighty Marching', '5A', 'addr',
            'band@example.com', 'Bo Band', 'band@example.com', '+15125550105', 120, 26);
    raise exception 'FAIL: allowed 26 chaperones';
  exception when check_violation then null;
  end;
end $$;

insert into public.bands (id, event_id, director_user_id, school_name, band_name, classification, school_address,
                          contact_email, head_director_name, head_director_email, head_director_phone,
                          student_count, chaperone_count, bus_count)
values ('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a',
        '00000000-0000-0000-0000-000000000005', 'Central HS', 'Mighty Marching', '5A', 'addr',
        'band@example.com', 'Bo Band', 'band@example.com', '+15125550105', 120, 25, 3);

do $$ begin
  begin
    update public.bands set buses_at = now();
    raise exception 'FAIL: director changed their contest-day status';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.band_action('40000000-0000-0000-0000-000000000001', 'scratched');
    raise exception 'FAIL: director scratched their own band';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Host drafts the performance order privately.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
insert into public.performance_slots (band_id, event_id, performance_order)
values ('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', 1);

set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000005","email":"band@example.com"}';
do $$ begin
  assert (select count(*) from public.performance_slots) = 0, 'order hidden until published';
end $$;

-- Checkpoint lead (of an active checkpoint) moves the band along.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$ begin
  begin
    perform public.band_action('40000000-0000-0000-0000-000000000001', 'here', '20000000-0000-0000-0000-00000000000a');
    raise exception 'FAIL: a band was tapped in at a regular (non-check-in) station';
  exception when raise_exception then null;
  end;
end $$;

set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
update public.events set performance_order_published = true where id = '10000000-0000-0000-0000-00000000000a';

-- ---------------------------------------------------------------------------
-- Announcements and the public view
-- ---------------------------------------------------------------------------
insert into public.announcements (event_id, sender_id, audiences, priority, body) values
  ('10000000-0000-0000-0000-00000000000a', auth.uid(), '{public}', 'emergency', 'Lightning — take shelter'),
  ('10000000-0000-0000-0000-00000000000a', auth.uid(), '{volunteers}', 'routine', 'Lunch is ready');

set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
do $$ begin
  begin
    insert into public.announcements (event_id, sender_id, audiences, body)
    values ('10000000-0000-0000-0000-00000000000a', auth.uid(), '{public}', 'Hi everyone');
    raise exception 'FAIL: volunteer director sent a global broadcast';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set role anon;
set request.jwt.claims = '';
do $$ begin
  assert (select count(*) from public.events) = 2, 'public sees published events only';
  assert (select count(*) from public.announcements) = 1, 'public sees public announcements only';
  assert (select count(*) from public.performance_slots) = 1, 'public sees the published order';
  assert (select count(*) from public.bands) = 0, 'public sees no band registration details';
  begin
    perform 1 from public.volunteers;
    raise exception 'FAIL: the public read the volunteers table';
  exception when insufficient_privilege then null; -- no access at all
  end;
end $$;
reset role;


-- ---------------------------------------------------------------------------
-- Team invitations
-- ---------------------------------------------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
insert into public.invitations (event_id, email, role, station_id, invited_by)
values ('10000000-0000-0000-0000-00000000000a', 'NewLead@example.com', 'section_lead',
        '20000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000001');
select token from public.invitations where email = 'newlead@example.com' \gset inv_

do $$ begin
  begin
    insert into public.invitations (event_id, email, role, station_id, invited_by)
    values ('10000000-0000-0000-0000-00000000000a', 'x@example.com', 'section_lead',
            '20000000-0000-0000-0000-00000000000b', auth.uid());
    raise exception 'FAIL: invited a lead to another event''s station';
  exception when check_violation then null;
  end;
  begin
    insert into public.station_leads (station_id, user_id, event_id)
    values ('20000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000006', '10000000-0000-0000-0000-00000000000a');
    raise exception 'FAIL: made a non-team member a station lead';
  exception when check_violation then null;
  end;
end $$;

-- A Volunteer Director can invite leads but not other directors.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
do $$ begin
  insert into public.invitations (event_id, email, role, invited_by)
  values ('10000000-0000-0000-0000-00000000000a', 'lead2@example.com', 'section_lead', auth.uid());
  begin
    insert into public.invitations (event_id, email, role, invited_by)
    values ('10000000-0000-0000-0000-00000000000a', 'boss@example.com', 'volunteer_director', auth.uid());
    raise exception 'FAIL: director invited another director';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Strangers can't list invitations, but anyone with the link can read it.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  assert (select count(*) from public.invitations) = 0, 'stranger cannot list invitations';
end $$;
reset role;
set role anon;
set request.jwt.claims = '';
select set_config('test.token', :'inv_token', false) \g /dev/null
do $$ declare r record; begin
  select * into r from public.get_invitation(current_setting('test.token')::uuid);
  assert r.station_name = 'Parking' and r.event_name = 'Future Classic', 'invite page shows the details';
end $$;
reset role;

-- The wrong person can't accept it; the right one can, and becomes the lead.
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  begin
    perform public.accept_invitation(current_setting('test.token')::uuid);
    raise exception 'FAIL: accepted someone else''s invitation';
  exception when sqlstate 'P0001' then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000007","email":"newlead@example.com"}';
select public.accept_invitation(current_setting('test.token')::uuid) \g /dev/null
do $$ begin
  assert exists (select 1 from public.event_staff where user_id = auth.uid() and role = 'section_lead'),
         'accepting adds the person to the team';
  assert exists (select 1 from public.station_leads where station_id = '20000000-0000-0000-0000-00000000000a' and user_id = auth.uid()),
         'accepting makes them a lead of the invited station';
  assert (select count(*) from public.station_leads where station_id = '20000000-0000-0000-0000-00000000000a') = 2,
         'a station can have more than one lead';
  assert (select lead_user_id from public.stations where id = '20000000-0000-0000-0000-00000000000a') = '00000000-0000-0000-0000-000000000003',
         'the first lead stays the volunteers'' contact';
  assert public.leads_station('20000000-0000-0000-0000-00000000000a'), 'a second lead gets lead access';
end $$;

-- The host sees the new lead's name; removing them clears their station.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  assert (select full_name from public.profiles where id = '00000000-0000-0000-0000-000000000007') = 'Nia Newlead',
         'host can see their team''s names';
  delete from public.event_staff where user_id = '00000000-0000-0000-0000-000000000007';
  assert not exists (select 1 from public.station_leads where user_id = '00000000-0000-0000-0000-000000000007'),
         'removing a lead from the team takes them off their stations';
  -- Removing the first lead hands the volunteers' contact to the next one.
  delete from public.station_leads where station_id = '20000000-0000-0000-0000-00000000000a'
     and user_id = '00000000-0000-0000-0000-000000000003';
  assert (select lead_user_id from public.stations where id = '20000000-0000-0000-0000-00000000000a') is null,
         'with no leads left, the station has no contact';
  insert into public.station_leads (station_id, user_id, event_id)
  values ('20000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-00000000000a');
  assert (select lead_user_id from public.stations where id = '20000000-0000-0000-0000-00000000000a') = '00000000-0000-0000-0000-000000000003',
         'adding a lead back makes them the contact';
end $$;

-- ---------------------------------------------------------------------------
-- Rescheduling moves shifts with the event
-- ---------------------------------------------------------------------------
do $$ declare before_start timestamptz; after_start timestamptz; begin
  select starts_at into before_start from public.shifts where id = '30000000-0000-0000-0000-000000000002';
  perform public.reschedule_event('10000000-0000-0000-0000-00000000000a',
    current_date + 12, current_date + 12, now() + interval '12 days', now() + interval '12 days 15 hours',
    'America/Chicago');
  select starts_at into after_start from public.shifts where id = '30000000-0000-0000-0000-000000000002';
  assert after_start - before_start between interval '47 hours' and interval '49 hours',
         format('shift moved two days with the event (%s -> %s)', before_start, after_start);
end $$;

set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$ begin
  begin
    perform public.reschedule_event('10000000-0000-0000-0000-00000000000a',
      current_date, current_date, now(), now() + interval '1 hour', 'America/Chicago');
    raise exception 'FAIL: section lead rescheduled the event';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;


-- ---------------------------------------------------------------------------
-- Public links: event slugs are unique across organizations
-- ---------------------------------------------------------------------------
do $$ begin
  begin
    insert into public.organizations (name, slug, subscription_status) values ('Other Boosters', 'other-boosters', 'comped');
    insert into public.events (organization_id, name, slug, starts_on, ends_on, window_start, window_end, venue_address)
    values ((select id from public.organizations where slug = 'other-boosters'), 'Copy', 'future',
            current_date, current_date, now(), now() + interval '1 hour', 'addr');
    raise exception 'FAIL: two events share a public link';
  exception when unique_violation then null;
  end;
end $$;


-- ---------------------------------------------------------------------------
-- Volunteer passes (no login): a device sees only what it booked
-- ---------------------------------------------------------------------------
set role service_role;
-- Val signs up for another shift at today's event, from "Val's phone".
insert into public.shifts (id, station_id, title, starts_at, ends_at, max_capacity)
values ('30000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-00000000000b', 'Late Crew',
        now() + interval '5 hours', now() + interval '8 hours', 5);
select public.register_volunteer('10000000-0000-0000-0000-00000000000b', 'Val One', 'vol1@example.com', '+15125550104',
       array['30000000-0000-0000-0000-000000000004']::uuid[]) \g /dev/null

do $$ declare
  device_token uuid;      -- what Val's phone keeps after booking "Late Crew"
  email_token uuid;       -- what's in Val's confirmation email
  other_assignment uuid;  -- Val's earlier "Warm-Up Crew" signup
begin
  select va.manage_token into device_token from public.volunteer_assignments va
   where va.shift_id = '30000000-0000-0000-0000-000000000004';
  select v.access_token into email_token from public.volunteers v
   where v.email = 'vol1@example.com' and v.event_id = '10000000-0000-0000-0000-00000000000b';
  select va.id into other_assignment from public.volunteer_assignments va
   where va.shift_id = '30000000-0000-0000-0000-000000000003';

  assert (select count(*) from public.pass_agenda('{}', array[device_token])) = 1,
         'a device pass shows only the shift that device booked';
  assert (select count(*) from public.pass_agenda(array[email_token], '{}')) = 2,
         'the emailed link shows all of that volunteer''s shifts at the event';
  assert (select count(*) from public.pass_agenda(array[gen_random_uuid()], array[gen_random_uuid()])) = 0,
         'made-up tokens show nothing';

  assert not public.cancel_with_pass(other_assignment, '{}', array[device_token]),
         'a device pass cannot cancel a shift it did not book';
  assert exists (select 1 from public.volunteer_assignments where id = other_assignment), 'shift still booked';
  assert public.cancel_with_pass(
           (select id from public.volunteer_assignments where manage_token = device_token), '{}', array[device_token]),
         'a device pass cancels the shift it booked';
  assert (select registered_count from public.shifts where id = '30000000-0000-0000-0000-000000000004') = 0,
         'cancelling with a pass frees the spot';

  assert (select calendar_sequence from public.calendar_entries(array[other_assignment], true)) = 1,
         'calendar updates bump the sequence';
end $$;

-- Someone typing Val's email on the public form can't change her phone number.
select public.register_volunteer('10000000-0000-0000-0000-00000000000b', 'Imposter', 'vol1@example.com', '+19995550000',
       array['30000000-0000-0000-0000-000000000004']::uuid[]) \g /dev/null
do $$ begin
  assert (select phone from public.volunteers where email = 'vol1@example.com'
           and event_id = '10000000-0000-0000-0000-00000000000b') = '+15125550104',
         'public signup does not overwrite an existing volunteer''s details';
end $$;
reset role;

-- Browsers can't read the tokens or call the pass functions.
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  begin
    perform access_token from public.volunteers limit 1;
    raise exception 'FAIL: a signed-in user read volunteer access tokens';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.pass_agenda(array[gen_random_uuid()], '{}');
    raise exception 'FAIL: a browser called pass_agenda';
  exception when insufficient_privilege then null;
  end;
  assert (select count(*) from public.volunteers) >= 1, 'host still reads volunteer names and contacts';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000004","email":"vol1@example.com"}';
do $$ begin
  assert (select count(*) from public.my_agenda()) >= 1, 'signed-in volunteers still see their agenda';
end $$;
reset role;


-- ---------------------------------------------------------------------------
-- Bands: registration window, running order, public schedule
-- ---------------------------------------------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000005","email":"band@example.com"}';
do $$ declare n int; begin
  update public.bands set student_count = 118 where id = '40000000-0000-0000-0000-000000000001';
  get diagnostics n = row_count;
  assert n = 1, 'director edits their band while registration is open';
end $$;

set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
update public.events set band_registration_open = false where id = '10000000-0000-0000-0000-00000000000a';

set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000005","email":"band@example.com"}';
do $$ declare n int; begin
  update public.bands set student_count = 5 where id = '40000000-0000-0000-0000-000000000001';
  get diagnostics n = row_count;
  assert n = 0, 'director cannot edit after registration closes';
  begin
    perform public.save_performance_order('10000000-0000-0000-0000-00000000000a',
      '[{"band_id":"40000000-0000-0000-0000-000000000001"}]'::jsonb);
    raise exception 'FAIL: a band director set the performance order';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Host saves the order with times.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
-- A host can't register a band in someone else's name (it would show that
-- person's email in past_band_directors()).
do $$ begin
  begin
    insert into public.bands (event_id, director_user_id, school_name, band_name, classification, school_address,
                              contact_email, head_director_name, head_director_email, head_director_phone,
                              student_count, chaperone_count)
    values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000006', 'X HS', 'X', '6A', 'addr',
            'x@example.com', 'X', 'x@example.com', '+15125550199', 1, 1);
    raise exception 'FAIL: a host registered a band for another user';
  exception when insufficient_privilege then null;
  end;
end $$;
-- A second band from the same director (set up directly).
reset role;
insert into public.bands (id, event_id, director_user_id, school_name, band_name, classification, school_address,
                          contact_email, head_director_name, head_director_email, head_director_phone,
                          student_count, chaperone_count)
values ('40000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-00000000000a',
        '00000000-0000-0000-0000-000000000005', 'North HS', 'Northern Lights', '6A', 'addr',
        'band@example.com', 'Bo Band', 'band@example.com', '+15125550105', 200, 20);
set role authenticated;
select public.save_performance_order('10000000-0000-0000-0000-00000000000a', jsonb_build_array(
  jsonb_build_object('band_id', '40000000-0000-0000-0000-000000000002', 'perform_at', now() + interval '10 days 2 hours',
                     'warm_up_minutes', 45),
  jsonb_build_object('band_id', '40000000-0000-0000-0000-000000000001', 'perform_at', now() + interval '10 days 3 hours')
)) \g /dev/null
do $$ begin
  assert (select performance_order from public.performance_slots where band_id = '40000000-0000-0000-0000-000000000001') = 2,
         'order follows the list';
  assert (select warm_up_minutes from public.performance_slots where band_id = '40000000-0000-0000-0000-000000000002') = 45,
         'warm-up length is saved';
  begin
    perform public.save_performance_order('10000000-0000-0000-0000-00000000000a',
      '[{"band_id":"40000000-0000-0000-0000-000000000001","warm_up_minutes":20}]'::jsonb);
    raise exception 'FAIL: saved a warm-up length that is not in 15-minute steps';
  exception when check_violation then null;
  end;
  update public.events set ready_minutes_before = 10 where id = '10000000-0000-0000-0000-00000000000a';
  assert (select ready_minutes_before from public.events where id = '10000000-0000-0000-0000-00000000000a') = 10,
         'host sets the ready position';
  begin
    update public.events set ready_minutes_before = 90 where id = '10000000-0000-0000-0000-00000000000a';
    raise exception 'FAIL: saved a ready position over 60 minutes';
  exception when check_violation then null;
  end;
  begin
    perform public.save_performance_order('10000000-0000-0000-0000-00000000000b',
      '[{"band_id":"40000000-0000-0000-0000-000000000001"}]'::jsonb);
    raise exception 'FAIL: scheduled a band at an event it did not register for';
  exception when check_violation then null;
  end;
end $$;
reset role;

set role anon;
set request.jwt.claims = '';
do $$ declare r record; begin
  select * into r from public.public_schedule('future') limit 1;
  assert r.band_name = 'Northern Lights' and r.performance_order = 1, 'public sees the published running order';
  assert (select count(*) from public.public_schedule('draft')) = 0, 'unpublished events show no schedule';
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- Breaks and finals
-- ---------------------------------------------------------------------------
-- A band at another event, to try sneaking into these finals.
insert into public.bands (id, event_id, director_user_id, school_name, band_name, classification, school_address,
                          contact_email, head_director_name, head_director_email, head_director_phone,
                          student_count, chaperone_count)
values ('40000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-00000000000b',
        '00000000-0000-0000-0000-000000000005', 'South HS', 'Southern Sound', '6A', 'addr',
        'band@example.com', 'Bo Band', 'band@example.com', '+15125550105', 100, 10);

set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000005","email":"band@example.com"}';
do $$ begin
  perform public.save_schedule('10000000-0000-0000-0000-00000000000a', 5, '[]', '[]', '[]');
  raise exception 'FAIL: a band director saved the schedule';
exception when insufficient_privilege then null;
end $$;

set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
update public.events set finals_published = false where id = '10000000-0000-0000-0000-00000000000a';
select public.save_schedule('10000000-0000-0000-0000-00000000000a', 7,
  jsonb_build_array(
    jsonb_build_object('band_id', '40000000-0000-0000-0000-000000000002', 'perform_at', now() + interval '10 days 2 hours'),
    jsonb_build_object('band_id', '40000000-0000-0000-0000-000000000001', 'perform_at', now() + interval '10 days 3 hours')),
  jsonb_build_array(jsonb_build_object('starts_at', now() + interval '10 days 4 hours', 'minutes', 45, 'label', 'Lunch')),
  jsonb_build_array(
    jsonb_build_object('band_id', '40000000-0000-0000-0000-000000000002', 'perform_at', now() + interval '10 days 8 hours',
                       'warm_up_minutes', 30),
    jsonb_build_object('band_id', null, 'perform_at', now() + interval '10 days 9 hours'),
    jsonb_build_object('perform_at', now() + interval '10 days 10 hours'))
) \g /dev/null
do $$ begin
  assert (select ready_minutes_before from public.events where id = '10000000-0000-0000-0000-00000000000a') = 7,
         'schedule save sets the ready position';
  assert (select count(*) from public.performance_slots where event_id = '10000000-0000-0000-0000-00000000000a') = 2,
         'schedule save keeps the running order';
  assert (select count(*) from public.schedule_breaks where event_id = '10000000-0000-0000-0000-00000000000a') = 1,
         'host adds a break';
  assert (select count(*) from public.finals_slots where event_id = '10000000-0000-0000-0000-00000000000a' and band_id is null) = 2,
         'finals can hold placeholders';
  begin
    perform public.save_schedule('10000000-0000-0000-0000-00000000000a', 5, '[]', '[]',
      '[{"band_id":"40000000-0000-0000-0000-000000000002"},{"band_id":"40000000-0000-0000-0000-000000000002"}]');
    raise exception 'FAIL: the same band took two finals slots';
  exception when unique_violation then null;
  end;
  begin
    perform public.save_schedule('10000000-0000-0000-0000-00000000000a', 5, '[]', '[]',
      '[{"band_id":"40000000-0000-0000-0000-000000000003"}]');
    raise exception 'FAIL: a band from another event made the finals';
  exception when check_violation then null;
  end;
  begin
    perform public.save_schedule('10000000-0000-0000-0000-00000000000a', 5, '[]',
      '[{"starts_at":"2030-01-01T12:00:00Z","minutes":1,"label":"Too short"}]', '[]');
    raise exception 'FAIL: saved a 1-minute break';
  exception when check_violation then null;
  end;
  assert (select count(*) from public.finals_slots where event_id = '10000000-0000-0000-0000-00000000000a') = 3,
         'a rejected save changes nothing';
end $$;
reset role;

-- Spectators: breaks show with the published order; finals only once published.
set role anon;
set request.jwt.claims = '';
do $$ begin
  assert (select count(*) from public.public_breaks('future')) = 1, 'public sees breaks once the order is published';
  assert (select count(*) from public.public_finals('future')) = 0, 'unpublished finals are hidden';
  assert (select count(*) from public.finals_slots) = 0, 'unpublished finals slots are hidden';
  begin
    perform public.save_schedule('10000000-0000-0000-0000-00000000000a', 5, '[]', '[]', '[]');
    raise exception 'FAIL: anon saved a schedule';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
update public.events set finals_published = true where id = '10000000-0000-0000-0000-00000000000a';
reset role;

-- Stage 1/2: the finals schedule is public, but saved finalists stay private.
set role anon;
set request.jwt.claims = '';
do $$ declare r record; begin
  assert (select count(*) from public.public_finals('future')) = 3, 'published finals show every slot';
  select * into r from public.public_finals('future') where slot_number = 1;
  assert r.band_name is null and r.perform_at is not null, 'finalist names stay hidden until revealed';
  assert (select count(*) from public.finals_slots) = 0, 'raw finals rows stay hidden until revealed';
end $$;
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000005","email":"band@example.com"}';
do $$ begin
  assert (select count(*) from public.finals_slots where band_id = '40000000-0000-0000-0000-000000000002') = 0,
         'a director cannot see their band made the finals before the reveal';
end $$;

-- Stage 3: reveal.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
update public.events set finalists_revealed = true where id = '10000000-0000-0000-0000-00000000000a';
do $$ begin
  update public.events set finals_published = false where id = '10000000-0000-0000-0000-00000000000a';
  raise exception 'FAIL: unpublished finals while finalists were revealed';
exception when check_violation then null;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000005","email":"band@example.com"}';
do $$ begin
  assert (select count(*) from public.finals_slots where band_id = '40000000-0000-0000-0000-000000000002') = 1,
         'a finalist director sees their finals slot once revealed';
end $$;
reset role;

set role anon;
set request.jwt.claims = '';
do $$ declare r record; begin
  select * into r from public.public_finals('future') where slot_number = 1;
  assert r.band_name = 'Northern Lights', 'finalist names show once revealed';
  select * into r from public.public_finals('future') where slot_number = 2;
  assert r.band_name is null and r.perform_at is not null, 'placeholders show their time without a band';
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- Registration deadline and the directors' host contact
-- ---------------------------------------------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
update public.events set band_registration_open = true, band_registration_deadline = current_date - 2
 where id = '10000000-0000-0000-0000-00000000000a';
insert into public.event_director_contacts (event_id, name, phone, email)
values ('10000000-0000-0000-0000-00000000000a', 'Hana Host', '+15125550101', 'host@example.com');

set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000005","email":"band@example.com"}';
do $$ declare n int; begin
  assert not public.band_registration_is_open('10000000-0000-0000-0000-00000000000a'), 'a past deadline closes registration';
  update public.bands set student_count = 7 where id = '40000000-0000-0000-0000-000000000001';
  get diagnostics n = row_count;
  assert n = 0, 'director cannot edit after the deadline';
  begin
    insert into public.bands (event_id, director_user_id, school_name, band_name, classification, school_address,
                              contact_email, head_director_name, head_director_email, head_director_phone,
                              student_count, chaperone_count)
    values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000005', 'Late HS', 'Late Band', '6A',
            'addr', 'band@example.com', 'Bo Band', 'band@example.com', '+15125550105', 10, 1);
    raise exception 'FAIL: registered after the deadline';
  exception when insufficient_privilege then null;
  end;
  assert (select name from public.event_director_contacts
           where event_id = '10000000-0000-0000-0000-00000000000a') = 'Hana Host',
         'a director with a band at the event sees the host contact';
  begin
    insert into public.event_director_contacts (event_id, name) values ('10000000-0000-0000-0000-00000000000b', 'Me');
    raise exception 'FAIL: a director set the host contact';
  exception when insufficient_privilege then null;
  end;
end $$;

set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
update public.events set band_registration_deadline = current_date + 2 where id = '10000000-0000-0000-0000-00000000000a';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000005","email":"band@example.com"}';
do $$ declare n int; begin
  update public.bands set student_count = 7 where id = '40000000-0000-0000-0000-000000000001';
  get diagnostics n = row_count;
  assert n = 1, 'director can edit before the deadline';
end $$;

set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  assert (select count(*) from public.event_director_contacts) = 0, 'strangers cannot see host contacts';
end $$;
reset role;

set role anon;
do $$ begin
  perform 1 from public.event_director_contacts;
  raise exception 'FAIL: anon read host contacts';
exception when insufficient_privilege then null;
end $$;
reset role;

-- The host's phone reaches directors only the day before and on contest day.
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
insert into public.event_director_contacts (event_id, name, phone, email)
values ('10000000-0000-0000-0000-00000000000b', 'Hana Host', '+15125550101', 'host@example.com');
do $$ begin
  assert public.director_contact_phone('10000000-0000-0000-0000-00000000000a') = '+15125550101',
         'the host always sees their own contact phone';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000005","email":"band@example.com"}';
do $$ begin
  assert public.director_contact_phone('10000000-0000-0000-0000-00000000000a') is null,
         'directors do not get the phone ten days out';
  assert (select has_phone from public.event_director_contacts where event_id = '10000000-0000-0000-0000-00000000000a'),
         'directors can tell a phone number exists';
  assert public.director_contact_phone('10000000-0000-0000-0000-00000000000b') = '+15125550101',
         'directors get the phone on contest day';
  begin
    perform phone from public.event_director_contacts;
    raise exception 'FAIL: a director read the phone column directly';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  assert public.director_contact_phone('10000000-0000-0000-0000-00000000000b') is null, 'strangers never get the phone';
end $$;
reset role;

-- Finals have their own ready position.
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
select public.save_schedule('10000000-0000-0000-0000-00000000000a', 6, 10,
  (select coalesce(jsonb_agg(jsonb_build_object('band_id', band_id, 'perform_at', perform_at) order by performance_order), '[]')
     from public.performance_slots where event_id = '10000000-0000-0000-0000-00000000000a'),
  '[]', '[]') \g /dev/null
do $$ begin
  assert (select ready_minutes_before = 6 and finals_ready_minutes_before = 10 from public.events
           where id = '10000000-0000-0000-0000-00000000000a'), 'preliminaries and finals ready positions save separately';
  begin
    perform public.save_schedule('10000000-0000-0000-0000-00000000000a', 5, 90, '[]', '[]', '[]');
    raise exception 'FAIL: saved a finals ready position over 60 minutes';
  exception when check_violation then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000005","email":"band@example.com"}';
do $$ begin
  perform public.save_schedule('10000000-0000-0000-0000-00000000000a', 5, 5, '[]', '[]', '[]');
  raise exception 'FAIL: a band director saved the schedule';
exception when insufficient_privilege then null;
end $$;
reset role;

-- Saving or publishing bumps the schedule version that open pages poll.
create temp table v as select public.schedule_version('future') as before;
grant select on v to authenticated, anon;
select pg_sleep(0.01);
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
-- (a new transaction, so now() moves on)
select public.save_schedule('10000000-0000-0000-0000-00000000000a', 6, 10,
  (select coalesce(jsonb_agg(jsonb_build_object('band_id', band_id, 'perform_at', perform_at) order by performance_order), '[]')
     from public.performance_slots where event_id = '10000000-0000-0000-0000-00000000000a'),
  '[]', '[]') \g /dev/null
reset role;
set role anon;
do $$ begin
  assert public.schedule_version('future') > (select before from v), 'saving the schedule bumps its version';
  assert public.schedule_version('draft') is null, 'unpublished events have no public version';
end $$;
reset role;
drop table v;

-- ---------------------------------------------------------------------------
-- Several Volunteer Leads; several Section Leads per station
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000008', 'second@example.com', '{"full_name":"Val Second"}');
insert into public.event_staff (event_id, user_id, role) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000008', 'volunteer_director');
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000008","email":"second@example.com"}';
do $$ begin
  assert public.can_manage_volunteers('10000000-0000-0000-0000-00000000000a'), 'a second Volunteer Lead can manage volunteers';
  insert into public.station_leads (station_id, user_id, event_id)
  values ('20000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000008', '10000000-0000-0000-0000-00000000000a');
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$ begin
  assert (select count(*) from public.station_leads where station_id = '20000000-0000-0000-0000-00000000000a') = 2,
         'leads see their station''s other leads';
  begin
    insert into public.station_leads (station_id, user_id, event_id)
    values ('20000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-00000000000a');
    raise exception 'FAIL: a Section Lead added a lead';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.stations set lead_user_id = null where id = '20000000-0000-0000-0000-00000000000a';
    raise exception 'FAIL: set the derived lead column directly';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
delete from public.station_leads where user_id = '00000000-0000-0000-0000-000000000008';
delete from public.event_staff where user_id = '00000000-0000-0000-0000-000000000008';

-- ---------------------------------------------------------------------------
-- Co-hosts
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000009', 'cohost@example.com', '{"full_name":"Cory Cohost"}');
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
do $$ begin
  insert into public.invitations (event_id, email, as_host, invited_by)
  values ('10000000-0000-0000-0000-00000000000a', 'cohost@example.com', true, auth.uid());
  raise exception 'FAIL: a Volunteer Lead invited a co-host';
exception when insufficient_privilege then null;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
insert into public.invitations (event_id, email, as_host, invited_by)
values ('10000000-0000-0000-0000-00000000000a', 'cohost@example.com', true, '00000000-0000-0000-0000-000000000001');
select set_config('test.host_token', (select token::text from public.invitations where email = 'cohost@example.com'), false) \g /dev/null
reset role;
set role anon;
do $$ declare r record; begin
  select * into r from public.get_invitation(current_setting('test.host_token')::uuid);
  assert r.as_host and r.role is null, 'the invite page knows it is a co-host invitation';
end $$;
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000009","email":"cohost@example.com"}';
select public.accept_invitation(current_setting('test.host_token')::uuid) \g /dev/null
do $$ begin
  assert public.is_event_admin('10000000-0000-0000-0000-00000000000a'), 'a co-host can run the organization''s events';
  assert not exists (select 1 from public.event_staff where user_id = auth.uid()), 'a co-host is not event staff';
  begin
    delete from public.organization_members where role = 'owner';
    if found then raise exception 'FAIL: a co-host removed the owner'; end if;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
do $$ begin
  delete from public.organization_members where user_id = '00000000-0000-0000-0000-000000000009';
  if found then raise exception 'FAIL: a Volunteer Lead removed a co-host'; end if;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  assert (select full_name from public.profiles where id = '00000000-0000-0000-0000-000000000009') = 'Cory Cohost',
         'the host sees their co-host''s name';
  delete from public.organization_members where user_id = '00000000-0000-0000-0000-000000000009';
  assert found, 'the host can remove a co-host';
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- What leads see: bands without contact details, the published schedule,
-- and (for Section Leads) volunteer announcements only.
-- ---------------------------------------------------------------------------
update public.events set finalists_revealed = false where id = '10000000-0000-0000-0000-00000000000a';
delete from public.finals_slots where event_id = '10000000-0000-0000-0000-00000000000a';
insert into public.finals_slots (event_id, slot_number, band_id)
values ('10000000-0000-0000-0000-00000000000a', 1, '40000000-0000-0000-0000-000000000001');
insert into public.announcements (event_id, sender_id, audiences, body) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000001', '{band_directors}', 'Directors: unload at Lot C');
set role authenticated;

-- Section Lead
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$ declare r record; begin
  assert (select count(*) from public.bands) = 0, 'a Section Lead can''t read band registrations';
  select * into r from public.event_bands('10000000-0000-0000-0000-00000000000a')
   where id = '40000000-0000-0000-0000-000000000001';
  assert r.band_name = 'Mighty Marching', 'a Section Lead sees band names';
  assert r.student_count is null, 'a Section Lead doesn''t get headcounts';
  assert r.bus_count = 3, 'a Section Lead sees vehicles (for parking)';
  assert r.special_needs is null, 'accessibility needs stay with hosts';
  assert (select count(*) from public.performance_slots where event_id = '10000000-0000-0000-0000-00000000000a') > 0,
         'a Section Lead sees the published performance order';
  assert (select count(*) from public.finals_slots) = 0, 'a Section Lead can''t see finalists before the reveal';
  assert exists (select 1 from public.announcements where body = 'Lunch is ready'), 'a Section Lead reads volunteer announcements';
  assert not exists (select 1 from public.announcements where body = 'Directors: unload at Lot C'),
         'a Section Lead doesn''t read band-director announcements';
  begin
    insert into public.announcements (event_id, sender_id, audiences, body)
    values ('10000000-0000-0000-0000-00000000000a', auth.uid(), '{volunteers}', 'Hi team');
    raise exception 'FAIL: a Section Lead sent an announcement';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Volunteer Lead
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
do $$ declare r record; begin
  assert (select count(*) from public.bands) = 0, 'a Volunteer Lead can''t read band contact details';
  select * into r from public.event_bands('10000000-0000-0000-0000-00000000000a')
   where id = '40000000-0000-0000-0000-000000000001';
  assert r.student_count is not null and r.bus_count = 3, 'a Volunteer Lead sees headcounts and vehicles';
  update public.bands set band_name = 'Hacked' where event_id = '10000000-0000-0000-0000-00000000000a';
  if found then raise exception 'FAIL: a Volunteer Lead edited a band'; end if;
  assert (select count(*) from public.finals_slots) = 0, 'a Volunteer Lead can''t see finalists before the reveal';
  assert exists (select 1 from public.announcements where body = 'Directors: unload at Lot C'),
         'a Volunteer Lead reads every announcement';
  insert into public.announcements (event_id, sender_id, audiences, body)
  values ('10000000-0000-0000-0000-00000000000a', auth.uid(), '{volunteers}', 'Shirts at the gate');
end $$;

-- Someone outside the event
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  assert (select count(*) from public.event_bands('10000000-0000-0000-0000-00000000000a')) = 0,
         'outsiders get nothing from event_bands';
end $$;

-- Host still sees everything, including finals before the reveal.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  assert (select count(*) from public.bands where event_id = '10000000-0000-0000-0000-00000000000a') > 0, 'the host reads band registrations';
  assert (select count(*) from public.finals_slots where event_id = '10000000-0000-0000-0000-00000000000a') > 0,
         'the host sees finals before the reveal';
end $$;
reset role;

-- After the reveal, leads see the finals like everyone else.
update public.events set finalists_revealed = true where id = '10000000-0000-0000-0000-00000000000a';
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$ begin
  assert (select count(*) from public.finals_slots) > 0, 'a Section Lead sees finals once revealed';
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- Contest day: ordered check-in stations, parking spots, one-tap stops, undo, notes
-- ---------------------------------------------------------------------------
-- Event A's path: 1 Parking (lead@), 2 Check-in table (no lead), 3 Warm-up, 4 Gate (newlead@).
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  update public.stations set checkpoint_kind = 'parking', checkpoint_order = 1, due_minutes_before_warm_up = 60
   where id = '20000000-0000-0000-0000-00000000000a';
  assert found, 'the host sets up a parking check-in station with a deadline';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$ begin
  update public.stations set due_minutes_before_warm_up = 5 where id = '20000000-0000-0000-0000-00000000000a';
  if found then raise exception 'FAIL: a Section Lead changed their station''s deadline'; end if;
end $$;
reset role;
insert into public.stations (id, event_id, name, station_type, checkpoint_kind, checkpoint_order) values
  ('20000000-0000-0000-0000-0000000000c1', '10000000-0000-0000-0000-00000000000a', 'Check-in table', 'active_checkpoint', 'stop', 2),
  ('20000000-0000-0000-0000-0000000000c2', '10000000-0000-0000-0000-00000000000a', 'Warm-up', 'active_checkpoint', 'warm_up', 3),
  ('20000000-0000-0000-0000-0000000000c3', '10000000-0000-0000-0000-00000000000a', 'Gate', 'active_checkpoint', 'gate', 4);
do $$ begin
  begin
    insert into public.stations (event_id, name, checkpoint_kind) values ('10000000-0000-0000-0000-00000000000a', 'Bad', 'stop');
    raise exception 'FAIL: a check-in station without an order';
  exception when check_violation then null;
  end;
end $$;
insert into public.event_staff (event_id, user_id, role) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000007', 'section_lead')
on conflict do nothing;
insert into public.station_leads (station_id, user_id, event_id) values
  ('20000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-000000000007', '10000000-0000-0000-0000-00000000000a');
update public.bands set special_needs = 'Ramp for the pit' where id = '40000000-0000-0000-0000-000000000001';
insert into public.bands (id, event_id, director_user_id, school_name, band_name, classification, school_address,
                          contact_email, head_director_name, head_director_email, head_director_phone,
                          student_count, chaperone_count)
values ('40000000-0000-0000-0000-000000000009', '10000000-0000-0000-0000-00000000000a',
        '00000000-0000-0000-0000-000000000005', 'West HS', 'West Winds', '5A', 'addr',
        'band@example.com', 'Bo Band', 'band@example.com', '+15125550105', 50, 5);
set role authenticated;

-- The parking lead (lead@)
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$
declare park constant uuid := '20000000-0000-0000-0000-00000000000a';
begin
  perform public.band_action('40000000-0000-0000-0000-000000000002', 'buses_here', park);
  perform public.band_action('40000000-0000-0000-0000-000000000002', 'equipment_here', park);
  perform public.band_action('40000000-0000-0000-0000-000000000002', 'equipment_here', park); -- a double tap changes nothing
  assert (select equipment_spot from public.event_bands('10000000-0000-0000-0000-00000000000a')
           where id = '40000000-0000-0000-0000-000000000002') = 1, 'first equipment in gets spot 1';
  assert (select count(*) from public.band_activity where band_id = '40000000-0000-0000-0000-000000000002') = 2,
         'each tap is logged once';
  perform public.band_action('40000000-0000-0000-0000-000000000001', 'equipment_here', park);
  assert (select equipment_spot from public.event_bands('10000000-0000-0000-0000-00000000000a')
           where id = '40000000-0000-0000-0000-000000000001') = 2, 'spots follow arrival order, not performance order';
  -- Away keeps the spot; left for the day frees it for the next band.
  perform public.band_action('40000000-0000-0000-0000-000000000002', 'away', park);
  assert (select equipment_spot from public.event_bands('10000000-0000-0000-0000-00000000000a')
           where id = '40000000-0000-0000-0000-000000000002') = 1, 'a band away for lunch keeps its spot';
  perform public.band_action('40000000-0000-0000-0000-000000000002', 'back', park);
  perform public.band_action('40000000-0000-0000-0000-000000000002', 'left', park);
  perform public.band_action('40000000-0000-0000-0000-000000000009', 'equipment_here', park);
  assert (select equipment_spot from public.event_bands('10000000-0000-0000-0000-00000000000a')
           where id = '40000000-0000-0000-0000-000000000009') = 1, 'a freed spot goes to the next band';
  begin
    perform public.undo_band_action('40000000-0000-0000-0000-000000000002');
    raise exception 'FAIL: undo gave a spot back to two bands';
  exception when raise_exception then null;
  end;
  perform public.undo_band_action('40000000-0000-0000-0000-000000000009');
  assert (select equipment_spot from public.event_bands('10000000-0000-0000-0000-00000000000a')
           where id = '40000000-0000-0000-0000-000000000009') is null, 'undo takes the spot back';
  -- Only at their own stations, and only that station's taps
  begin
    perform public.band_action('40000000-0000-0000-0000-000000000009', 'here', '20000000-0000-0000-0000-0000000000c1');
    raise exception 'FAIL: a parking lead tapped a band in at the check-in table';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.band_action('40000000-0000-0000-0000-000000000009', 'here', park);
    raise exception 'FAIL: a plain Here tap at parking';
  exception when raise_exception then null;
  end;
  begin
    perform public.band_action('40000000-0000-0000-0000-000000000009', 'scratched');
    raise exception 'FAIL: a Section Lead scratched a band';
  exception when insufficient_privilege then null;
  end;
  -- Notes
  insert into public.band_notes (band_id, body) values ('40000000-0000-0000-0000-000000000002', 'Lunch off campus, back 1:00');
  assert (select event_id from public.band_notes where body like 'Lunch%') = '10000000-0000-0000-0000-00000000000a',
         'a note takes its band''s event';
  assert (select author_name from public.band_notes where body like 'Lunch%') = 'Lee Lead', 'a note shows who wrote it';
  assert (select actor_name from public.band_activity order by id desc limit 1) = 'Lee Lead', 'a tap shows who made it';
  assert (select special_needs from public.event_bands('10000000-0000-0000-0000-00000000000a')
           where id = '40000000-0000-0000-0000-000000000001') is null, 'accessibility needs stay with hosts';
end $$;

-- The gate lead (newlead@): Here and Performed, per round
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000007","email":"newlead@example.com"}';
do $$
declare gate constant uuid := '20000000-0000-0000-0000-0000000000c3';
begin
  begin
    perform public.band_action('40000000-0000-0000-0000-000000000009', 'here', gate);
    raise exception 'FAIL: a gate tap without a round';
  exception when raise_exception then null;
  end;
  perform public.band_action('40000000-0000-0000-0000-000000000009', 'here', gate, 'prelims');
  perform public.band_action('40000000-0000-0000-0000-000000000009', 'here', gate, 'prelims'); -- double tap
  perform public.band_action('40000000-0000-0000-0000-000000000009', 'performed', gate, 'prelims');
  perform public.band_action('40000000-0000-0000-0000-000000000009', 'here', gate, 'finals');
  assert (select count(*) from public.band_stops where band_id = '40000000-0000-0000-0000-000000000009') = 3,
         'prelims and finals stops are kept apart, once each';
  perform public.undo_band_action('40000000-0000-0000-0000-000000000009');
  assert not exists (select 1 from public.band_stops where band_id = '40000000-0000-0000-0000-000000000009' and round = 'finals'),
         'undo removes the latest stop';
end $$;

-- The Volunteer Lead can tap anywhere and scratch; a lead can't undo their taps.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
do $$ begin
  perform public.band_action('40000000-0000-0000-0000-000000000009', 'here', '20000000-0000-0000-0000-0000000000c1');
  perform public.band_action('40000000-0000-0000-0000-000000000009', 'scratched');
  begin
    perform public.band_action('40000000-0000-0000-0000-000000000009', 'performed', '20000000-0000-0000-0000-0000000000c2', 'prelims');
    raise exception 'FAIL: Performed tapped at warm-up';
  exception when raise_exception then null;
  end;
  insert into public.band_notes (band_id, body) values ('40000000-0000-0000-0000-000000000009', 'Director called: running late');
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$ begin
  begin
    perform public.undo_band_action('40000000-0000-0000-0000-000000000009');
    raise exception 'FAIL: a Section Lead undid someone else''s tap';
  exception when insufficient_privilege then null;
  end;
  delete from public.band_notes where body like 'Director called%';
  if found then raise exception 'FAIL: a Section Lead deleted someone else''s note'; end if;
  delete from public.band_notes where body like 'Lunch%';
  assert found, 'a lead deletes their own note';
  assert (select count(*) from public.band_stops where band_id = '40000000-0000-0000-0000-000000000009') = 3,
         'the whole team sees where bands have been';
end $$;

-- Directors and outsiders see none of it.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000005","email":"band@example.com"}';
do $$ begin
  assert (select count(*) from public.band_notes) = 0, 'directors don''t see the team''s notes';
  assert (select count(*) from public.band_activity) = 0, 'directors don''t see the activity log';
  assert (select count(*) from public.band_stops) = 0, 'directors don''t see the stops log';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  begin
    perform public.band_action('40000000-0000-0000-0000-000000000001', 'buses_here', '20000000-0000-0000-0000-00000000000a');
    raise exception 'FAIL: an outsider tapped a band in';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.band_notes (band_id, body) values ('40000000-0000-0000-0000-000000000001', 'hi');
    raise exception 'FAIL: an outsider left a note';
  exception when insufficient_privilege then null;
  end;
end $$;

-- The host sees accessibility needs.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  assert (select special_needs from public.event_bands('10000000-0000-0000-0000-00000000000a')
           where id = '40000000-0000-0000-0000-000000000001') = 'Ramp for the pit', 'the host sees accessibility needs';
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- Running behind: push the rest of the schedule back
-- ---------------------------------------------------------------------------
delete from public.schedule_breaks where event_id = '10000000-0000-0000-0000-00000000000a';
delete from public.performance_slots where event_id = '10000000-0000-0000-0000-00000000000a';
delete from public.finals_slots where event_id = '10000000-0000-0000-0000-00000000000a';
insert into public.performance_slots (band_id, event_id, performance_order, warm_up_at, perform_at) values
  ('40000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-00000000000a', 1, '2030-01-01 09:00+00', '2030-01-01 10:00+00'),
  ('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', 2, '2030-01-01 09:15+00', '2030-01-01 10:15+00'),
  ('40000000-0000-0000-0000-000000000009', '10000000-0000-0000-0000-00000000000a', 3, '2030-01-01 09:30+00', '2030-01-01 10:30+00');
insert into public.schedule_breaks (event_id, starts_at, minutes, label) values
  ('10000000-0000-0000-0000-00000000000a', '2030-01-01 09:55+00', 5, 'Before band 1'),
  ('10000000-0000-0000-0000-00000000000a', '2030-01-01 10:10+00', 5, 'Between 1 and 2'),
  ('10000000-0000-0000-0000-00000000000a', '2030-01-01 18:30+00', 30, 'Before finals');
insert into public.finals_slots (event_id, slot_number, band_id, warm_up_at, perform_at) values
  ('10000000-0000-0000-0000-00000000000a', 1, '40000000-0000-0000-0000-000000000002', '2030-01-01 18:00+00', '2030-01-01 19:00+00');
set role authenticated;

set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
do $$ begin
  begin
    perform public.push_schedule_back('10000000-0000-0000-0000-00000000000a', 2, 10, false);
    raise exception 'FAIL: a Volunteer Lead moved the schedule';
  exception when insufficient_privilege then null;
  end;
end $$;

set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ declare moved int; begin
  begin
    perform public.push_schedule_back('10000000-0000-0000-0000-00000000000a', 2, 0, false);
    raise exception 'FAIL: pushed back by 0 minutes';
  exception when raise_exception then null;
  end;
  select count(*) into moved from public.push_schedule_back('10000000-0000-0000-0000-00000000000a', 2, 10, false);
  assert moved = 2, format('bands #2 and #3 move (got %s)', moved);
  assert (select perform_at from public.performance_slots where performance_order = 1
           and event_id = '10000000-0000-0000-0000-00000000000a') = '2030-01-01 10:00+00', 'band #1 stays put';
  assert (select warm_up_at = '2030-01-01 09:25+00' and perform_at = '2030-01-01 10:25+00' from public.performance_slots
           where performance_order = 2 and event_id = '10000000-0000-0000-0000-00000000000a'), 'band #2 moves 10 minutes later';
  assert (select starts_at from public.schedule_breaks where label = 'Before band 1') = '2030-01-01 09:55+00',
         'a break before the first moved band stays put';
  assert (select starts_at from public.schedule_breaks where label = 'Between 1 and 2') = '2030-01-01 10:20+00',
         'a break after the band before moves';
  assert (select starts_at from public.schedule_breaks where label = 'Before finals') = '2030-01-01 18:30+00',
         'finals breaks stay put unless finals move';
  assert (select perform_at from public.finals_slots where event_id = '10000000-0000-0000-0000-00000000000a') = '2030-01-01 19:00+00',
         'finals stay put unless asked';
  select count(*) into moved from public.push_schedule_back('10000000-0000-0000-0000-00000000000a', 3, 5, true);
  assert moved = 2, format('band #3 and the finalist move (got %s)', moved);
  assert (select perform_at from public.finals_slots where event_id = '10000000-0000-0000-0000-00000000000a') = '2030-01-01 19:05+00',
         'finals move when asked';
  assert (select starts_at from public.schedule_breaks where label = 'Before finals') = '2030-01-01 18:35+00',
         'finals breaks move with the finals';
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- Live status for directors and the public
-- ---------------------------------------------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000005","email":"band@example.com"}';
do $$ begin
  assert exists (select 1 from public.my_band_progress('40000000-0000-0000-0000-000000000009')
                  where checkpoint_kind = 'gate' and round = 'prelims' and performed),
         'a director sees their band performed';
  assert (select count(distinct station_id) from public.my_band_progress('40000000-0000-0000-0000-000000000009')) = 4,
         'a director sees every stop on the path';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  assert (select count(*) from public.my_band_progress('40000000-0000-0000-0000-000000000009')) = 0,
         'nobody else sees a band''s progress';
end $$;
reset role;
set role anon;
set request.jwt.claims = '';
do $$ declare r record; begin
  begin
    perform public.my_band_progress('40000000-0000-0000-0000-000000000009');
    raise exception 'FAIL: the public read a band''s progress';
  exception when insufficient_privilege then null;
  end;
  select * into r from public.public_progress('future') where round = 'prelims' and number = 3;
  assert r.performed and r.scratched, 'the public sees performed and withdrawn';
  select * into r from public.public_progress('future') where round = 'prelims' and number = 2;
  assert not r.performed and not r.at_gate, 'bands not yet at the gate show as such';
  assert (select count(*) from public.public_progress('draft')) = 0, 'nothing for unpublished events';
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- Tap a done step again to take it back
-- ---------------------------------------------------------------------------
update public.bands set buses_at = null, equipment_at = null, equipment_spot = null, away_at = null, left_at = null, scratched_at = null
 where event_id = '10000000-0000-0000-0000-00000000000a';
delete from public.band_stops where event_id = '10000000-0000-0000-0000-00000000000a';
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$
declare park constant uuid := '20000000-0000-0000-0000-00000000000a';
begin
  perform public.band_action('40000000-0000-0000-0000-000000000001', 'buses_here', park);
  perform public.band_action('40000000-0000-0000-0000-000000000001', 'clear_buses', park);
  assert (select buses_at from public.event_bands('10000000-0000-0000-0000-00000000000a')
           where id = '40000000-0000-0000-0000-000000000001') is null, 'tapping Buses again takes it back';
  perform public.band_action('40000000-0000-0000-0000-000000000001', 'equipment_here', park);
  perform public.band_action('40000000-0000-0000-0000-000000000001', 'clear_equipment', park);
  assert (select equipment_spot is null and equipment_at is null from public.event_bands('10000000-0000-0000-0000-00000000000a')
           where id = '40000000-0000-0000-0000-000000000001'), 'taking equipment back frees the spot';
  perform public.band_action('40000000-0000-0000-0000-000000000001', 'equipment_here', park);
  perform public.band_action('40000000-0000-0000-0000-000000000001', 'left', park);
  perform public.band_action('40000000-0000-0000-0000-000000000001', 'clear_left', park);
  assert (select left_at is null and equipment_spot = 1 from public.event_bands('10000000-0000-0000-0000-00000000000a')
           where id = '40000000-0000-0000-0000-000000000001'), 'taking "left" back returns the band to its spot';
  -- Spot 1 taken while they were gone: they get the next free one.
  perform public.band_action('40000000-0000-0000-0000-000000000001', 'left', park);
  perform public.band_action('40000000-0000-0000-0000-000000000002', 'equipment_here', park);
  perform public.band_action('40000000-0000-0000-0000-000000000001', 'clear_left', park);
  assert (select equipment_spot from public.event_bands('10000000-0000-0000-0000-00000000000a')
           where id = '40000000-0000-0000-0000-000000000001') = 2, 'a band coming back gets a free spot if theirs was taken';
  begin
    perform public.band_action('40000000-0000-0000-0000-000000000001', 'clear_here', '20000000-0000-0000-0000-0000000000c3', 'prelims');
    raise exception 'FAIL: a parking lead took back a gate tap';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000007","email":"newlead@example.com"}';
do $$
declare gate constant uuid := '20000000-0000-0000-0000-0000000000c3';
begin
  perform public.band_action('40000000-0000-0000-0000-000000000001', 'here', gate, 'prelims');
  perform public.band_action('40000000-0000-0000-0000-000000000001', 'performed', gate, 'prelims');
  perform public.band_action('40000000-0000-0000-0000-000000000001', 'clear_performed', gate, 'prelims');
  assert (select count(*) from public.band_stops where band_id = '40000000-0000-0000-0000-000000000001') = 1,
         'taking Performed back leaves Here';
  perform public.band_action('40000000-0000-0000-0000-000000000001', 'clear_here', gate, 'prelims');
  assert not exists (select 1 from public.band_stops where band_id = '40000000-0000-0000-0000-000000000001'),
         'taking Here back removes the stop';
  begin
    perform public.band_action('40000000-0000-0000-0000-000000000001', 'clear_buses', gate);
    raise exception 'FAIL: a parking take-back at the gate';
  exception when raise_exception then null;
  end;
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- Pilot requests: only platform admins can read them; no one writes from a browser
-- ---------------------------------------------------------------------------
insert into public.pilot_requests (name, email, organization, bands, volunteers)
values ('Pat Pilot', 'pat@example.com', 'Lakeside Band Boosters', 20, 150);
set role anon;
set request.jwt.claims = '{}';
do $$ begin
  begin
    insert into public.pilot_requests (name, email, organization) values ('Spam Bot', 'bot@example.com', 'Spam');
    raise exception 'FAIL: a visitor wrote a pilot request straight to the table';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.pilot_requests;
    raise exception 'FAIL: a visitor read pilot requests';
  exception when insufficient_privilege then null;
  end;
end $$;
set role authenticated;
-- The host of an organization is not FieldCommand staff.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  assert not public.is_platform_admin(), 'a host is not a platform admin';
  assert (select count(*) from public.pilot_requests) = 0, 'a host can''t read pilot requests';
  update public.pilot_requests set status = 'invited';
  begin
    insert into public.platform_admins (user_id) values (auth.uid());
    raise exception 'FAIL: a user made themselves a platform admin';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.platform_admins;
    raise exception 'FAIL: a user read the platform admin list';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$ begin
  assert (select status from public.pilot_requests where email = 'pat@example.com') = 'new', 'a host can''t change a pilot request';
end $$;
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-000000000006');
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  assert public.is_platform_admin(), 'an admin is a platform admin';
  assert (select count(*) from public.pilot_requests) = 1, 'a platform admin reads pilot requests';
  update public.pilot_requests set status = 'contacted' where email = 'pat@example.com';
  assert (select status from public.pilot_requests where email = 'pat@example.com') = 'contacted', 'a platform admin marks a request contacted';
  begin
    update public.pilot_requests set email = 'changed@example.com';
    raise exception 'FAIL: a platform admin rewrote what someone submitted';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.pilot_requests;
    raise exception 'FAIL: deleted pilot requests from a browser';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
delete from public.platform_admins;

-- ---------------------------------------------------------------------------
-- Invitation emails: the secret one-tap key never reaches a browser
-- ---------------------------------------------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
insert into public.invitations (event_id, email, role, invited_by)
values ('10000000-0000-0000-0000-00000000000a', 'mailme@example.com', 'section_lead', '00000000-0000-0000-0000-000000000001');
insert into public.invitations (event_id, email, as_host, invited_by)
values ('10000000-0000-0000-0000-00000000000a', 'hostmail@example.com', true, '00000000-0000-0000-0000-000000000001');
do $$ begin
  begin
    perform email_token from public.invitations;
    raise exception 'FAIL: a host read the secret email key';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
select set_config('test.key_before', (select email_token::text from public.invitations where email = 'mailme@example.com'), false) \g /dev/null
update public.invitations set expires_at = now() - interval '1 day' where email = 'mailme@example.com';
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare r record;
begin
  select * into r from public.prepare_invitation_email((select id from public.invitations where email = 'mailme@example.com'));
  assert r.email = 'mailme@example.com' and r.role = 'section_lead' and r.inviter_name = 'Hana Host', 'the email gets the invitation details';
  assert r.expires_at > now() + interval '29 days', 'resending an expired invitation gives it another 30 days';
end $$;
-- (Sending again within 5 minutes is refused: tested at the end. Clear it for the next check.)
reset role;
update public.invitations set sent_at = null where email = 'mailme@example.com';
set role authenticated;
-- A Volunteer Lead can send Section Lead invitations, not co-host ones.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
do $$ begin
  perform public.prepare_invitation_email((select id from public.invitations where email = 'mailme@example.com'));
  begin
    perform public.prepare_invitation_email((select id from public.invitations where email = 'hostmail@example.com'));
    raise exception 'FAIL: a Volunteer Lead sent a co-host invitation';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  begin
    perform public.prepare_invitation_email((select id from public.invitations where email = 'mailme@example.com'));
    raise exception 'FAIL: a stranger sent an invitation';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$ begin
  assert (select email_token::text from public.invitations where email = 'mailme@example.com') <> current_setting('test.key_before'),
         'sending makes a new secret key, so older emails stop working';
  assert (select sent_at is not null from public.invitations where email = 'mailme@example.com'), 'sending is recorded';
end $$;
delete from public.invitations where email in ('mailme@example.com', 'hostmail@example.com');

-- ---------------------------------------------------------------------------
-- Removed team members are listed (to the right people) and cleared on return
-- ---------------------------------------------------------------------------
insert into public.event_staff (event_id, user_id, role) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000004', 'section_lead');
insert into public.organization_members (organization_id, user_id, role)
select organization_id, '00000000-0000-0000-0000-000000000004', 'admin' from public.events where id = '10000000-0000-0000-0000-00000000000a';
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
delete from public.event_staff where event_id = '10000000-0000-0000-0000-00000000000a'
   and user_id = '00000000-0000-0000-0000-000000000004' and role = 'section_lead';
delete from public.organization_members where user_id = '00000000-0000-0000-0000-000000000004';
do $$ begin
  assert (select count(*) from public.team_removals where user_id = '00000000-0000-0000-0000-000000000004') = 2,
         'the host sees the removed Section Lead and co-host';
  assert (select removed_by from public.team_removals where role = 'section_lead' and user_id = '00000000-0000-0000-0000-000000000004')
         = '00000000-0000-0000-0000-000000000001', 'who removed them is recorded';
  begin
    insert into public.team_removals (organization_id, role, user_id, email)
    select organization_id, 'co_host', auth.uid(), 'x@example.com' from public.events limit 1;
    raise exception 'FAIL: wrote a removal record directly';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
do $$ begin
  assert (select array_agg(role) from public.team_removals where user_id = '00000000-0000-0000-0000-000000000004') = array['section_lead'],
         'a Volunteer Lead sees removed leads, not removed co-hosts';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$ begin
  assert (select count(*) from public.team_removals) = 0, 'a Section Lead sees no removals';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  assert (select count(*) from public.team_removals) = 0, 'a stranger sees no removals';
end $$;
reset role;
insert into public.event_staff (event_id, user_id, role) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000004', 'section_lead');
do $$ begin
  assert not exists (select 1 from public.team_removals where role = 'section_lead' and user_id = '00000000-0000-0000-0000-000000000004'),
         'joining again clears the removal';
end $$;
-- Deleting an event doesn't trip over its team being removed.
insert into public.event_staff (event_id, user_id, role) values
  ('10000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-000000000004', 'section_lead');
delete from public.events where id = '10000000-0000-0000-0000-00000000000c';
do $$ begin
  assert not exists (select 1 from public.team_removals where event_id = '10000000-0000-0000-0000-00000000000c'),
         'deleting an event leaves no removal records';
end $$;

-- ---------------------------------------------------------------------------
-- Walk-up volunteers: the desk adds them (checked in), even to a full shift
-- ---------------------------------------------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
do $$
declare a uuid; before int;
begin
  select registered_count into before from public.shifts where id = '30000000-0000-0000-0000-000000000002';
  a := public.add_walk_up('30000000-0000-0000-0000-000000000002', 'Wally Walkup', '+15125550190');
  assert (select checked_in_at is not null from public.volunteer_assignments
           where volunteer_id = a and shift_id = '30000000-0000-0000-0000-000000000002'), 'a walk-up is checked in right away';
  assert (select registered_count from public.shifts where id = '30000000-0000-0000-0000-000000000002') = before + 1, 'a walk-up takes a spot';
  assert (select walk_up and email is null from public.volunteers where phone = '+15125550190'), 'a walk-up needs no email';
  begin
    perform public.add_walk_up('30000000-0000-0000-0000-000000000002', 'Wally Walkup', '+15125550190');
    raise exception 'FAIL: the same walk-up added to a shift twice';
  exception when raise_exception then null;
  end;
end $$;
-- A full shift asks first, then grows by one.
reset role;
update public.shifts set max_capacity = registered_count where id = '30000000-0000-0000-0000-000000000002';
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
do $$
declare cap int;
begin
  select max_capacity into cap from public.shifts where id = '30000000-0000-0000-0000-000000000002';
  begin
    perform public.add_walk_up('30000000-0000-0000-0000-000000000002', 'Fiona Full', '+15125550191');
    raise exception 'FAIL: a walk-up went into a full shift without asking';
  exception when sqlstate 'P0004' then null;
  end;
  perform public.add_walk_up('30000000-0000-0000-0000-000000000002', 'Fiona Full', '+15125550191', true);
  assert (select max_capacity from public.shifts where id = '30000000-0000-0000-0000-000000000002') = cap + 1,
         'adding anyway makes room for one more';
end $$;
-- Section Leads and strangers can't add walk-ups.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$ begin
  begin
    perform public.add_walk_up('30000000-0000-0000-0000-000000000002', 'Sly Lead', '+15125550192');
    raise exception 'FAIL: a Section Lead added a walk-up';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  begin
    perform public.add_walk_up('30000000-0000-0000-0000-000000000002', 'Sam Stranger', '+15125550193');
    raise exception 'FAIL: a stranger added a walk-up';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set role anon;
do $$ begin
  begin
    perform public.add_walk_up('30000000-0000-0000-0000-000000000002', 'Anon', '+15125550194');
    raise exception 'FAIL: a visitor added a walk-up';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- Signing up with others, minors, and name-only walk-ups
-- ---------------------------------------------------------------------------
insert into public.shifts (id, station_id, title, starts_at, ends_at, max_capacity) values
  ('3a000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', 'Family Parking',
   now() + interval '11 days', now() + interval '11 days 2 hours', 3),
  ('3a000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-00000000000a', 'Tiny Parking',
   now() + interval '12 days', now() + interval '12 days 2 hours', 1);
set role service_role;
select public.register_volunteer('10000000-0000-0000-0000-00000000000a', 'Pat Pair', 'pat.pair@example.com', '+15125550170',
       array['3a000000-0000-0000-0000-000000000001']::uuid[], false,
       '[{"name": "Sam Pair"}, {"name": "Kim Pairson"}]'::jsonb) \g /dev/null
do $$
declare primary_id uuid;
begin
  select id into primary_id from public.volunteers where email = 'pat.pair@example.com';
  assert (select registered_count from public.shifts where id = '3a000000-0000-0000-0000-000000000001') = 3,
         'everyone in a signup takes a spot';
  assert (select count(*) from public.volunteers where contact_id = primary_id and phone = '+15125550170' and email is null) = 2,
         'the people added share the signer''s phone and have no email';
  -- Someone under 18 joins a sign-up only where a permission record is kept (sign_up_group), or through the event's
  -- team (20270212000000_privacy_live_fixes.sql).
  begin
    perform public.register_volunteer('10000000-0000-0000-0000-00000000000a', 'Pat Pair', 'pat.pair@example.com', '+15125550170',
            array['3a000000-0000-0000-0000-000000000001']::uuid[], false, '[{"name": "Kid Pairson Junior", "minor": true}]'::jsonb);
    raise exception 'FAIL: a minor was added on the public path with no permission record';
  exception when sqlstate 'P0006' then null;
  end;
  assert not exists (select 1 from public.volunteers where contact_id = primary_id and minor), 'so no minor is saved';
  begin
    perform public.register_volunteer('10000000-0000-0000-0000-00000000000a', 'Duo One', 'duo@example.com', '+15125550171',
            array['3a000000-0000-0000-0000-000000000002']::uuid[], false, '[{"name": "Duo Two"}]'::jsonb);
    raise exception 'FAIL: a group of 2 got the last 1 spot';
  exception when sqlstate 'P0002' then null;
  end;
  assert (select registered_count from public.shifts where id = '3a000000-0000-0000-0000-000000000002') = 0
     and not exists (select 1 from public.volunteers where email = 'duo@example.com'), 'a group that doesn''t fit books no one';
  begin
    perform public.register_volunteer('10000000-0000-0000-0000-00000000000a', 'Big Group', 'big@example.com', '+15125550172',
            array['3a000000-0000-0000-0000-000000000002']::uuid[], false,
            '[{"name":"A"},{"name":"B"},{"name":"C"},{"name":"D"},{"name":"E"}]'::jsonb);
    raise exception 'FAIL: added more than 4 people';
  exception when sqlstate 'P0001' then null;
  end;
  perform public.register_volunteer('10000000-0000-0000-0000-00000000000a', 'Teen Volunteer', 'guardian@example.com', '+15125550173',
          array['3a000000-0000-0000-0000-000000000002']::uuid[], true, '[]'::jsonb);
  assert (select full_name from public.volunteers where email = 'guardian@example.com') = 'Teen V.',
         'a minor signing up for themselves keeps only their last initial';
end $$;
reset role;
do $$ begin
  begin
    update public.volunteers set minor = true where email = 'pat.pair@example.com';
    raise exception 'FAIL: stored a minor''s full last name';
  exception when check_violation then null;
  end;
end $$;
-- The desk adds a walk-up by name only, with a minor alongside.
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
do $$
declare walk uuid;
begin
  walk := public.add_walk_up('3a000000-0000-0000-0000-000000000001', 'Nora Noname', null, true, false,
          '[{"name": "Nolan Noname", "minor": true}]'::jsonb);
  assert (select phone is null and walk_up from public.volunteers where id = walk), 'a walk-up needs only a name';
  assert (select count(*) from public.volunteer_assignments va join public.volunteers v on v.id = va.volunteer_id
           where va.shift_id = '3a000000-0000-0000-0000-000000000001' and (v.id = walk or v.contact_id = walk)
             and va.checked_in_at is not null) = 2, 'a walk-up and the person with them are both checked in';
  assert (select max_capacity from public.shifts where id = '3a000000-0000-0000-0000-000000000001') = 5,
         'adding a group to a full shift makes room for all of them';
  assert (select bool_or(minor and signed_up_by = 'Nora Noname') from public.station_roster('20000000-0000-0000-0000-00000000000a')),
         'the roster says who''s a minor and who signed them up';
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- Adults-only stations: no minors, by signup or at the desk
-- ---------------------------------------------------------------------------
update public.stations set adults_only = true where id = '20000000-0000-0000-0000-00000000000a';
insert into public.shifts (id, station_id, title, starts_at, ends_at, max_capacity) values
  ('30000000-0000-0000-0000-0000000000a3', '20000000-0000-0000-0000-00000000000a', 'Grown-up Parking',
   now() + interval '13 days', now() + interval '13 days 2 hours', 5);
set role service_role;
do $$ begin
  begin
    perform public.register_volunteer('10000000-0000-0000-0000-00000000000a', 'Mom Adult', 'mom.adult@example.com', '+15125550180',
            array['30000000-0000-0000-0000-0000000000a3']::uuid[], false, '[{"name": "Kiddo Adult", "minor": true}]'::jsonb);
    raise exception 'FAIL: a minor signed up for an adults-only station';
  exception when sqlstate 'P0005' then null;
  end;
  assert not exists (select 1 from public.volunteers where email = 'mom.adult@example.com'), 'nothing is booked when a minor is turned away';
  perform public.register_volunteer('10000000-0000-0000-0000-00000000000a', 'Mom Adult', 'mom.adult@example.com', '+15125550180',
          array['30000000-0000-0000-0000-0000000000a3']::uuid[], false, '[{"name": "Dad Adult"}]'::jsonb);
  assert (select registered_count from public.shifts where id = '30000000-0000-0000-0000-0000000000a3') = 2, 'adults can sign up';
end $$;
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
do $$ begin
  begin
    perform public.add_walk_up('30000000-0000-0000-0000-0000000000a3', 'Teen Walker', null, false, true);
    raise exception 'FAIL: the desk added a minor to an adults-only station';
  exception when sqlstate 'P0005' then null;
  end;
end $$;
reset role;
update public.stations set adults_only = false where id = '20000000-0000-0000-0000-00000000000a';

-- ---------------------------------------------------------------------------
-- Maps & documents: only hosts see and change the file list
-- ---------------------------------------------------------------------------
do $$ begin
  assert (select not public from storage.buckets where id = 'event-files'), 'the files bucket is private';
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
insert into public.event_files (event_id, label, path, file_name, content_type, size_bytes, audiences, created_by)
values ('10000000-0000-0000-0000-00000000000a', 'Stadium map', '10000000-0000-0000-0000-00000000000a/map.pdf', 'map.pdf',
        'application/pdf', 12345, array['public', 'directors'], '00000000-0000-0000-0000-000000000001');
do $$ begin
  assert (select count(*) from public.event_files) = 1, 'a host sees their files';
  update public.event_files set label = 'Stadium & parking map';
  begin
    insert into public.event_files (event_id, label, path, file_name, content_type, size_bytes, audiences, created_by)
    values ('10000000-0000-0000-0000-00000000000a', 'Bad', '10000000-0000-0000-0000-00000000000b/x.pdf', 'x.pdf',
            'application/pdf', 1, array['public'], auth.uid());
    raise exception 'FAIL: a file path outside its event''s folder';
  exception when check_violation then null;
  end;
  begin
    insert into public.event_files (event_id, label, path, file_name, content_type, size_bytes, audiences, created_by)
    values ('10000000-0000-0000-0000-00000000000a', 'Bad', '10000000-0000-0000-0000-00000000000a/x.exe', 'x.exe',
            'application/x-msdownload', 1, array['public'], auth.uid());
    raise exception 'FAIL: stored a file type that isn''t a PDF or image';
  exception when check_violation then null;
  end;
end $$;
-- A Volunteer Lead, a Section Lead and a stranger can't read or change the list directly.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
do $$ begin
  assert (select count(*) from public.event_files) = 0, 'a Volunteer Lead doesn''t read the file list directly';
  update public.event_files set label = 'hijacked';
  delete from public.event_files;
  begin
    insert into public.event_files (event_id, label, path, file_name, content_type, size_bytes, audiences, created_by)
    values ('10000000-0000-0000-0000-00000000000a', 'Mine', '10000000-0000-0000-0000-00000000000a/m.pdf', 'm.pdf',
            'application/pdf', 1, array['public'], auth.uid());
    raise exception 'FAIL: a Volunteer Lead added a file';
  exception when insufficient_privilege then null;
  end;
end $$;
-- Volunteer badges: a Volunteer Lead can add a map for volunteers and the team (never directors or the public, never
-- hidden until a date), sees the team's files, and can remove only what they added.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
insert into public.event_files (event_id, label, path, file_name, content_type, size_bytes, audiences, created_by)
values ('10000000-0000-0000-0000-00000000000a', 'Host team map', '10000000-0000-0000-0000-00000000000a/team.pdf', 'team.pdf',
        'application/pdf', 1, array['team'], '00000000-0000-0000-0000-000000000001');
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
do $$
declare ok boolean;
begin
  insert into public.event_files (event_id, label, path, file_name, content_type, size_bytes, audiences, created_by)
  values ('10000000-0000-0000-0000-00000000000a', 'Badge map', '10000000-0000-0000-0000-00000000000a/badge.png', 'badge.png',
          'image/png', 1, array['volunteers', 'team'], auth.uid());
  assert (select count(*) from public.event_files) = 2, 'a Volunteer Lead sees the team''s files (theirs and the host''s), not the directors''';
  ok := false;
  begin
    insert into public.event_files (event_id, label, path, file_name, content_type, size_bytes, audiences, created_by)
    values ('10000000-0000-0000-0000-00000000000a', 'Packet', '10000000-0000-0000-0000-00000000000a/d.pdf', 'd.pdf',
            'application/pdf', 1, array['volunteers', 'directors'], auth.uid());
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'a Volunteer Lead can''t share a file with directors';
  ok := false;
  begin
    insert into public.event_files (event_id, label, path, file_name, content_type, size_bytes, audiences, created_by, visible_from)
    values ('10000000-0000-0000-0000-00000000000a', 'Later', '10000000-0000-0000-0000-00000000000a/l.pdf', 'l.pdf',
            'application/pdf', 1, array['team'], auth.uid(), current_date + 5);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'or hide one until a date';
  ok := false;
  begin
    insert into public.event_files (event_id, label, path, file_name, content_type, size_bytes, audiences, created_by)
    values ('10000000-0000-0000-0000-00000000000a', 'Theirs', '10000000-0000-0000-0000-00000000000a/t.pdf', 't.pdf',
            'application/pdf', 1, array['team'], '00000000-0000-0000-0000-000000000001');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'or add one in someone else''s name';
  update public.event_files set label = 'hijacked';
  delete from public.event_files where label = 'Host team map';
  delete from public.event_files where label = 'Badge map';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  assert not exists (select 1 from public.event_files where label = 'hijacked'), 'a Volunteer Lead can''t change files';
  assert exists (select 1 from public.event_files where label = 'Host team map'), 'or remove the host''s';
  assert not exists (select 1 from public.event_files where label = 'Badge map'), 'but can remove the one they added';
  delete from public.event_files where label = 'Host team map';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  begin
    insert into public.event_files (event_id, label, path, file_name, content_type, size_bytes, audiences, created_by)
    values ('10000000-0000-0000-0000-00000000000a', 'Stranger', '10000000-0000-0000-0000-00000000000a/s.pdf', 's.pdf',
            'application/pdf', 1, array['team'], auth.uid());
    raise exception 'FAIL: a stranger added a team file';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  assert (select count(*) from public.event_files) = 0, 'a stranger can''t read the file list';
end $$;
reset role;
set role anon;
do $$ begin
  begin
    perform 1 from public.event_files;
    raise exception 'FAIL: a visitor read the file list';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$ begin
  assert (select label from public.event_files) = 'Stadium & parking map', 'only the host''s change stuck';
end $$;

-- ---------------------------------------------------------------------------
-- Maps & documents: who uploaded a file, and when (replacing counts as uploading)
-- ---------------------------------------------------------------------------
alter table public.event_files disable trigger event_files_stamp_upload;
update public.event_files set uploaded_at = now() - interval '1 day', uploaded_by = null;
alter table public.event_files enable trigger event_files_stamp_upload;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  update public.event_files set label = 'Renamed map';
  assert (select uploaded_by is null and uploaded_at < now() - interval '1 hour' from public.event_files),
         'renaming a file doesn''t change who uploaded it';
  update public.event_files set path = '10000000-0000-0000-0000-00000000000a/new-map.pdf';
  assert (select uploaded_by = auth.uid() and uploaded_at > now() - interval '1 minute' from public.event_files),
         'replacing a file records who uploaded it, and when';
  begin
    insert into public.event_files (event_id, label, path, file_name, content_type, size_bytes, audiences, created_by, uploaded_by)
    values ('10000000-0000-0000-0000-00000000000a', 'Packet', '10000000-0000-0000-0000-00000000000a/p.pdf', 'p.pdf',
            'application/pdf', 1, array['directors'], auth.uid(), '00000000-0000-0000-0000-000000000006');
    raise exception 'FAIL: set someone else as the uploader';
  exception when insufficient_privilege then null;
  end;
  insert into public.event_files (event_id, label, path, file_name, content_type, size_bytes, audiences, created_by)
  values ('10000000-0000-0000-0000-00000000000a', 'Packet', '10000000-0000-0000-0000-00000000000a/p.pdf', 'p.pdf',
          'application/pdf', 1, array['directors'], auth.uid());
  assert (select uploaded_by from public.event_files where label = 'Packet') = auth.uid(), 'a new file records its uploader';
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- Demo mode: demo people, added and removed only by the server
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('d0000000-0000-0000-0000-000000000001', 'host-1@demo.fieldcommandevents.com',     '{"full_name":"Demo Host"}'),
  ('d0000000-0000-0000-0000-000000000002', 'lead-1@demo.fieldcommandevents.com',     '{"full_name":"Demo Section Lead"}'),
  ('d0000000-0000-0000-0000-000000000003', 'director-1@demo.fieldcommandevents.com', '{"full_name":"Demo Director"}'),
  ('d0000000-0000-0000-0000-000000000004', 'vol-1@demo.fieldcommandevents.com',      '{"full_name":"Demo Volunteer"}');
insert into public.demo_accounts (user_id, owner_id, persona) values
  ('d0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'host'),
  ('d0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 'section_lead'),
  ('d0000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000001', 'director'),
  ('d0000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000001', 'volunteer');

-- Browsers (even a demo account) can't see or change any of it.
set role authenticated;
set request.jwt.claims = '{"sub":"d0000000-0000-0000-0000-000000000001","email":"host-1@demo.fieldcommandevents.com"}';
do $$ begin
  begin
    perform 1 from public.demo_accounts;
    raise exception 'FAIL: a browser read the demo accounts';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.demo_events (owner_id, event_id) values (auth.uid(), '10000000-0000-0000-0000-00000000000a');
    raise exception 'FAIL: a browser turned on demo mode';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.demo_join('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', auth.uid());
    raise exception 'FAIL: a browser added a demo person to an event';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.demo_leave('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a');
    raise exception 'FAIL: a browser removed demo people';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set role anon;
do $$ begin
  begin
    perform 1 from public.demo_events;
    raise exception 'FAIL: a visitor read the demo events';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set role service_role;
do $$ begin
  begin
    perform public.demo_join('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a',
                             'd0000000-0000-0000-0000-000000000001');
    raise exception 'FAIL: added a demo person to an event without demo mode on';
  exception when sqlstate 'P0001' then null;
  end;
end $$;
insert into public.demo_events (owner_id, event_id)
values ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a');
do $$
declare
  owner constant uuid := '00000000-0000-0000-0000-000000000001';
  ev    constant uuid := '10000000-0000-0000-0000-00000000000a';
  org   uuid := (select organization_id from public.events where id = ev);
  band  uuid;
  spots int := (select sum(registered_count) from public.shifts where event_id = ev);
begin
  begin
    perform public.demo_join('00000000-0000-0000-0000-000000000002', ev, 'd0000000-0000-0000-0000-000000000001');
    raise exception 'FAIL: used someone else''s demo account';
  exception when sqlstate 'P0001' then null;
  end;

  perform public.demo_join(owner, ev, 'd0000000-0000-0000-0000-000000000001');
  assert exists (select 1 from public.organization_members
                  where organization_id = org and user_id = 'd0000000-0000-0000-0000-000000000001' and role = 'admin'),
         'the demo host co-hosts';

  perform public.demo_join(owner, ev, 'd0000000-0000-0000-0000-000000000002');
  assert exists (select 1 from public.event_staff
                  where event_id = ev and user_id = 'd0000000-0000-0000-0000-000000000002' and role = 'section_lead'),
         'the demo Section Lead is on the team';
  assert (select count(*) from public.station_leads where user_id = 'd0000000-0000-0000-0000-000000000002') between 1 and 2,
         'the demo Section Lead leads a station or two';

  band := public.demo_join(owner, ev, 'd0000000-0000-0000-0000-000000000003');
  assert band is not null and (select school_name from public.bands where id = band) = 'Demo High School',
         'the demo director has a band';
  assert public.demo_join(owner, ev, 'd0000000-0000-0000-0000-000000000003') = band, 'switching again keeps the same band';

  perform public.demo_join(owner, ev, 'd0000000-0000-0000-0000-000000000004');
  perform public.demo_join(owner, ev, 'd0000000-0000-0000-0000-000000000004');
  assert (select count(*) from public.volunteer_assignments va join public.volunteers v on v.id = va.volunteer_id
           where v.email = 'vol-1@demo.fieldcommandevents.com') = 1, 'the demo volunteer has one shift';
  assert (select sum(registered_count) from public.shifts where event_id = ev) = spots + 1, 'their spot is counted';

  perform public.demo_leave(owner, ev);
  assert (select sum(registered_count) from public.shifts where event_id = ev) = spots, 'their spot is freed';
  assert not exists (select 1 from public.volunteers where email = 'vol-1@demo.fieldcommandevents.com'), 'the demo volunteer is gone';
  assert not exists (select 1 from public.bands where id = band), 'the demo band is gone';
  assert not exists (select 1 from public.station_leads where user_id = 'd0000000-0000-0000-0000-000000000002'), 'the demo lead''s stations are freed';
  assert not exists (select 1 from public.event_staff where user_id::text like 'd0000000%'), 'the demo team is gone';
  assert not exists (select 1 from public.organization_members where user_id::text like 'd0000000%'), 'the demo host is gone';
  assert not exists (select 1 from public.team_removals where user_id::text like 'd0000000%'), 'demo people aren''t listed as removed';
  assert not exists (select 1 from public.demo_events where event_id = ev), 'demo mode is off for the event';
  assert exists (select 1 from public.organization_members where organization_id = org and user_id = owner), 'the real host stays';
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- Band invitations: hosts invite directors from their earlier events
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000e1', 'past@example.com', '{"full_name":"Pat Past"}');
insert into public.events (id, organization_id, name, slug, status, starts_on, ends_on, window_start, window_end, venue_address,
                           band_registration_deadline)
values ('10000000-0000-0000-0000-00000000000f',
        (select organization_id from public.events where id = '10000000-0000-0000-0000-00000000000a'),
        'Next Classic', 'next-classic', 'draft', current_date + 40, current_date + 40,
        now() + interval '40 days', now() + interval '40 days 10 hours', '1 Stadium Rd', current_date + 20);
insert into public.bands (event_id, director_user_id, school_name, band_name, classification, school_address,
                          contact_email, head_director_name, head_director_email, head_director_phone,
                          student_count, chaperone_count)
values ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000e1', 'West HS', 'Westwind', '5A',
        'addr', 'past@example.com', 'Pat Past', 'past@example.com', '+15125550120', 80, 8);

set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare r record;
begin
  select * into r from public.past_band_directors('10000000-0000-0000-0000-00000000000f') where email = 'past@example.com';
  assert found, 'a host sees directors from their earlier events';
  assert r.bands = array['Westwind (West HS)'] and r.last_event = 'Today Invitational' and not r.registered
         and r.invited_at is null, 'with their bands, last event and invitation status';
  begin
    insert into public.band_invitations (event_id, email) values ('10000000-0000-0000-0000-00000000000f', 'past@example.com');
    raise exception 'FAIL: a browser created a band invitation';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
insert into public.band_invitations (event_id, email, invited_by)
values ('10000000-0000-0000-0000-00000000000f', 'past@example.com', '00000000-0000-0000-0000-000000000001');
set role authenticated;
do $$ begin
  assert (select invited_at is not null from public.past_band_directors('10000000-0000-0000-0000-00000000000f')
           where email = 'past@example.com'), 'the list shows who was invited';
  assert (select count(*) from public.band_invitations) = 1, 'a host sees their event''s invitations';
  -- 20270109000000: when one waits for opening day, why one failed, and where it moved.
  perform scheduled_for, failed_reason, replaced_by, failed_at from public.band_invitations;
  begin
    perform token from public.band_invitations;
    raise exception 'FAIL: a browser read an invitation''s sign-in token';
  exception when insufficient_privilege then null;
  end;
end $$;
-- A Volunteer Lead, the director and a stranger see neither the list nor the invitations.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
do $$ begin
  assert (select count(*) from public.past_band_directors('10000000-0000-0000-0000-00000000000f')) = 0
         and (select count(*) from public.past_band_directors('10000000-0000-0000-0000-00000000000a')) = 0,
         'a Volunteer Lead doesn''t see past directors';
  assert (select count(*) from public.band_invitations) = 0, 'a Volunteer Lead doesn''t see invitations';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e1","email":"past@example.com"}';
do $$ begin
  assert (select count(*) from public.past_band_directors('10000000-0000-0000-0000-00000000000f')) = 0, 'a director doesn''t see the list';
  assert (select count(*) from public.band_invitations) = 0, 'a director doesn''t read invitations';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  assert (select count(*) from public.past_band_directors('10000000-0000-0000-0000-00000000000f')) = 0, 'a stranger sees nothing';
end $$;
reset role;
set role anon;
do $$ begin
  begin
    perform public.past_band_directors('10000000-0000-0000-0000-00000000000f');
    raise exception 'FAIL: a visitor listed past directors';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.band_invitations;
    raise exception 'FAIL: a visitor read band invitations';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- Admin dashboard: plans, free-until dates and the admin log
-- ---------------------------------------------------------------------------
select organization_id as plan_org from public.events where id = '10000000-0000-0000-0000-00000000000a' \gset
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  begin
    update public.organizations set free_until = current_date + 365;
    raise exception 'FAIL: a host extended their own free period';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.admin_set_plan((select organization_id from public.events where id = '10000000-0000-0000-0000-00000000000a'),
                                  'active', null, null);
    raise exception 'FAIL: a host changed their own plan';
  exception when insufficient_privilege then null;
  end;
  assert (select count(*) from public.admin_log) = 0, 'a host can''t read the admin log';
end $$;
reset role;
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-000000000006');
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$
declare
  org uuid := (select organization_id from public.events where id = '10000000-0000-0000-0000-00000000000a');
  -- Already past in the organization's own time zone, which org_has_active_plan() uses:
  -- on US evenings the server's UTC date is a day ahead, so "UTC yesterday" can still be today there.
  ended date := current_date - 2;
begin
  begin
    perform public.admin_set_plan(org, 'comped', null, null);
    raise exception 'FAIL: a pilot without its last free day';
  exception when sqlstate 'P0001' then null;
  end;
  perform public.admin_set_plan(org, 'comped', ended, 'Pilot ended');
  assert not public.org_has_active_plan(org), 'a pilot past its last day isn''t active';
  assert (select details->'to'->>'free_until' from public.admin_log where organization_id = org) = ended::text
         and (select details->>'note' from public.admin_log where organization_id = org) = 'Pilot ended'
         and (select admin_id from public.admin_log where organization_id = org) = auth.uid(),
         'the change is logged with who made it';
end $$;
reset role;

-- After a pilot ends: published events stay editable, new ones can't be published.
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  update public.events set director_info = 'Gates open at 7.' where id = '10000000-0000-0000-0000-00000000000a';
  assert (select director_info from public.events where id = '10000000-0000-0000-0000-00000000000a') = 'Gates open at 7.',
         'a host still edits a published event after their pilot ends';
  begin
    update public.events set status = 'published' where id = '10000000-0000-0000-0000-00000000000f';
    raise exception 'FAIL: published a new event after the pilot ended';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
select public.admin_set_plan(:'plan_org', 'comped', current_date, null);
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  update public.events set status = 'published' where id = '10000000-0000-0000-0000-00000000000f';
  assert (select status from public.events where id = '10000000-0000-0000-0000-00000000000f') = 'published',
         'a pilot is active through its last day';
end $$;
reset role;
set role anon;
do $$ begin
  begin
    perform 1 from public.admin_log;
    raise exception 'FAIL: a visitor read the admin log';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
delete from public.platform_admins;
update public.organizations set subscription_status = 'comped', free_until = null;

-- ---------------------------------------------------------------------------
-- Event types: volunteer events have no bands
-- ---------------------------------------------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare
  org uuid := (select organization_id from public.events where id = '10000000-0000-0000-0000-00000000000a');
  vol uuid;
  plain uuid;
begin
  assert (select event_type from public.events where id = '10000000-0000-0000-0000-00000000000a') = 'band_contest',
         'existing events are band contests';

  insert into public.events (organization_id, name, slug, event_type, starts_on, ends_on, window_start, window_end, venue_address)
  values (org, 'Fall Fundraiser', 'fall-fundraiser', 'volunteer', current_date + 20, current_date + 20,
          now() + interval '20 days', now() + interval '20 days 6 hours', '1 Main St')
  returning id into vol;
  insert into public.stations (event_id, name) values (vol, 'Concessions');
  begin
    insert into public.stations (event_id, name, checkpoint_kind, checkpoint_order) values (vol, 'Bus parking', 'parking', 1);
    raise exception 'FAIL: a band check-in station on a volunteer event';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    insert into public.bands (event_id, director_user_id, school_name, band_name, classification, school_address,
                              contact_email, head_director_name, head_director_email, head_director_phone,
                              student_count, chaperone_count)
    values (vol, auth.uid(), 'Central HS', 'Mighty Marching', '5A', 'addr', 'band@example.com', 'Bo Band',
            'band@example.com', '+15125550105', 10, 1);
    raise exception 'FAIL: a band on a volunteer event';
  exception when sqlstate 'P0001' then null;
  end;
  update public.events set band_registration_open = true where id = vol;
  assert not public.band_registration_is_open(vol), 'band registration never opens on a volunteer event';

  -- A band contest with bands can't become a volunteer event.
  begin
    update public.events set event_type = 'volunteer' where id = '10000000-0000-0000-0000-00000000000a';
    raise exception 'FAIL: switched a contest with bands to a volunteer event';
  exception when sqlstate 'P0001' then null;
  end;

  -- One without bands can; its check-in stations become plain stations.
  insert into public.events (organization_id, name, slug, starts_on, ends_on, window_start, window_end, venue_address)
  values (org, 'Maybe Contest', 'maybe-contest', current_date + 30, current_date + 30,
          now() + interval '30 days', now() + interval '30 days 6 hours', '1 Main St')
  returning id into plain;
  insert into public.stations (event_id, name, checkpoint_kind, checkpoint_order) values (plain, 'Gate', 'gate', 1);
  update public.events set event_type = 'volunteer', band_registration_open = true where id = plain;
  assert (select event_type from public.events where id = plain) = 'volunteer', 'switched to a volunteer event';
  assert (select checkpoint_kind is null from public.stations where event_id = plain), 'its check-in station became a plain station';
  assert not (select band_registration_open from public.events where id = plain), 'and band registration closed';
  update public.events set event_type = 'band_contest' where id = plain;
  assert (select event_type from public.events where id = plain) = 'band_contest', 'and back to a band contest';
  delete from public.events where id in (vol, plain);
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- School visitor events: parent registration, each adult's record, the door,
-- the stop mark, the report and downloads, 30-day erasing with totals kept
-- (20261030000000_school_visits.sql, 20270206000000_visitor_adults.sql)
-- ---------------------------------------------------------------------------
insert into public.events (id, organization_id, name, slug, status, event_type, starts_on, ends_on, window_start, window_end, venue_address)
values ('10000000-0000-0000-0000-0000000000c1',
        (select organization_id from public.events where id = '10000000-0000-0000-0000-00000000000a'),
        'Open House', 'open-house', 'published', 'school_visit', current_date + 3, current_date + 3,
        now() + interval '3 days', now() + interval '3 days 3 hours', '1 School Rd');
update public.events set starts_on = (now() at time zone timezone)::date + 3, ends_on = (now() at time zone timezone)::date + 3
 where id = '10000000-0000-0000-0000-0000000000c1';
-- Registration starts closed, even once the event is published: nobody can register until the host opens it.
set role service_role;
do $$ begin
  assert not (select parent_registration_open from public.events where id = '10000000-0000-0000-0000-0000000000c1'),
         'parent registration starts closed';
  begin
    perform public.register_parents('10000000-0000-0000-0000-0000000000c1', 'Early Parent', 'early@example.com', null,
            '[{"name":"Early Kid","teacher":"Smith","grade":"3rd"}]');
    raise exception 'registered before the host opened registration';
  exception when raise_exception then
    if sqlerrm not like '%closed%' then raise; end if;
  end;
end $$;
reset role;
update public.events set parent_registration_open = true where id = '10000000-0000-0000-0000-0000000000c1';
-- The door team: a Section Lead (Lee), a Volunteer Lead (Nia), and a Co-host of just this event (Val).
insert into public.event_staff (event_id, user_id, role)
values ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000003', 'section_lead'),
       ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000007', 'volunteer_director'),
       ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000004', 'co_host');
set role service_role;
do $$
declare t1 uuid; t2 uuid; ad record;
begin
  t1 := public.register_parents('10000000-0000-0000-0000-0000000000c1', 'Rita Parent', 'Rita@example.com', '+15125550170',
          '[{"name":"Ava Lopez","teacher":"Smith","grade":"3rd"},{"name":"Leo Lopez","teacher":"Jones","grade":"K"}]');
  -- Registering again with the same email changes nothing (someone who only
  -- knows a parent's email can't replace their children); the server emails
  -- that parent their own link instead.
  t2 := public.register_parents('10000000-0000-0000-0000-0000000000c1', 'Someone Else', 'rita@example.com', null,
          '[{"name":"Other Kid","teacher":"X","grade":"3rd"}]');
  assert t2 is null and (select parent_name = 'Rita Parent' and jsonb_array_length(children) = 2
                           from public.parent_registrations where email = 'rita@example.com'),
         'registering again with a known email changes nothing';
  assert (select adult_count from public.parent_registrations where email = 'rita@example.com') = 1,
         'one adult when not given';
  -- Each adult is a record. A name typed in one box is split at the last space, not marked when the split is safe.
  select a.* into ad from public.parent_registration_adults a join public.parent_registrations r on r.id = a.registration_id
   where r.email = 'rita@example.com';
  assert ad.position = 0 and ad.first_name = 'Rita' and ad.last_name = 'Parent' and ad.name_split_by_app and not ad.name_needs_check
         and ad.event_id = '10000000-0000-0000-0000-0000000000c1', 'the registering adult''s record, split safely';
  -- The parent edits from their own link: same link, calendar invite version bumped.
  assert public.update_parent_registration(t1, 'Rita Parent', null,
           '[{"name":"Ava Lopez","teacher":"Smith","grade":"3rd"}]', '[" Marco Lopez ", "Rosa Diaz"]')
         = '10000000-0000-0000-0000-0000000000c1', 'a parent edits with their link';
  assert (select jsonb_array_length(children) = 1 and calendar_sequence = 1 and phone is null
            from public.parent_registrations where access_token = t1),
         'editing replaces the children and bumps the calendar invite version';
  assert (select adult_count = 3 from public.parent_registrations where email = 'rita@example.com')
         and (select string_agg(a.full_name, ',' order by a.position) from public.parent_registration_adults a
                join public.parent_registrations r on r.id = a.registration_id where r.email = 'rita@example.com')
             = 'Rita Parent,Marco Lopez,Rosa Diaz',
         'other adults are their own records, counted with the parent';
  assert (select a.id = (select x.id from public.parent_registration_adults x join public.parent_registrations r on r.id = x.registration_id
                          where r.email = 'rita@example.com' and x.position = 0)
            from public.parent_registration_adults a where a.first_name = 'Rita'), 'the registering adult keeps their record';
  begin
    perform public.update_parent_registration(gen_random_uuid(), 'Rita Parent', null, '[{"name":"A B","teacher":"X","grade":"1st"}]');
    raise exception 'FAIL: edited a registration without its link';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    perform public.register_parents('10000000-0000-0000-0000-0000000000c1', 'Big Group', 'big@example.com', null,
              '[{"name":"Mia","teacher":"Lee","grade":"2nd"}]', '["A One","B Two","C Three","D Four","E Five","F Six"]');
    raise exception 'FAIL: registered 6 other adults';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    perform public.register_parents('10000000-0000-0000-0000-0000000000c1', 'Blank Adult', 'blank@example.com', null,
              '[{"name":"Mia","teacher":"Lee","grade":"2nd"}]', '[" "]');
    raise exception 'FAIL: registered an adult with no name';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    perform public.register_parents('10000000-0000-0000-0000-0000000000c1', 'No Kids', 'nokids@example.com', null, '[]');
    raise exception 'FAIL: registered with no children';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    perform public.register_parents('10000000-0000-0000-0000-0000000000c1', 'Half Filled', 'half@example.com', null,
              '[{"name":"Mia","teacher":"","grade":"2nd"}]');
    raise exception 'FAIL: registered a child without a teacher';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    perform public.register_parents('10000000-0000-0000-0000-00000000000a', 'Wrong Event', 'wrong@example.com', null,
              '[{"name":"Mia","teacher":"Lee","grade":"2nd"}]');
    raise exception 'FAIL: parent registration on a band contest';
  exception when sqlstate 'P0001' then null;
  end;

  -- First and Last in their own boxes: kept as typed, never marked.
  perform public.register_parents('10000000-0000-0000-0000-0000000000c1', null, 'vandyke@example.com', null,
            '[{"name":"Zoe Van Dyke","teacher":"Lee","grade":"2nd"}]',
            '[{"first_name":"Ana","last_name":"García López"}]', 'Pieter', 'Van Dyke');
  assert (select parent_name = 'Pieter Van Dyke' and adult_count = 2 from public.parent_registrations where email = 'vandyke@example.com'),
         'the registration''s name comes from First and Last';
  assert (select bool_and(not a.name_split_by_app and not a.name_needs_check)
                 and string_agg(a.first_name || '|' || a.last_name, ',' order by a.position) = 'Pieter|Van Dyke,Ana|García López'
            from public.parent_registration_adults a join public.parent_registrations r on r.id = a.registration_id
           where r.email = 'vandyke@example.com'), 'First and Last are kept as typed';
  begin
    perform public.register_parents('10000000-0000-0000-0000-0000000000c1', null, 'nolast@example.com', null,
              '[{"name":"Mia","teacher":"Lee","grade":"2nd"}]', '[]', 'Solo', ' ');
    raise exception 'FAIL: registered with First but no Last';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    perform public.register_parents('10000000-0000-0000-0000-0000000000c1', 'Pat Lin', 'nolast2@example.com', null,
              '[{"name":"Mia","teacher":"Lee","grade":"2nd"}]', '[{"first_name":"Kim","last_name":""}]');
    raise exception 'FAIL: registered another adult with First but no Last';
  exception when sqlstate 'P0001' then null;
  end;
  -- One box, a risky split: marked for a Host to check, with the name as typed.
  perform public.register_parents('10000000-0000-0000-0000-0000000000c1', 'Maria de la Cruz', 'cruz@example.com', null,
            '[{"name":"Lia Cruz","teacher":"Lee","grade":"2nd"}]', '["Jan van Berg", "Cher"]');
  assert (select string_agg(a.first_name || '|' || a.last_name || '|' || a.name_needs_check || '|' || coalesce(a.typed_name, ''), ','
                            order by a.position)
            from public.parent_registration_adults a join public.parent_registrations r on r.id = a.registration_id
           where r.email = 'cruz@example.com')
         = 'Maria|de la Cruz|true|Maria de la Cruz,Jan|van Berg|true|Jan van Berg,Cher||true|Cher',
         'risky splits (3+ words, a particle, one word) are marked to check, with particles in the last name';
  assert not (public.split_person_name('Ben Okafor')).unsure and (public.split_person_name('Mary Ann Smith')).unsure
         and (public.split_person_name('Luis da Silva')).unsure and (public.split_person_name('  Ben   Okafor ')).last_name = 'Okafor',
         'only splits that could be wrong are marked';
  assert (select string_agg(s.first_name || '|' || s.last_name, ',' order by x.o)
            from unnest(array['Luis Von Berg', 'Victor De la Cruz', 'Juan Carlos de la Cruz', 'Mary St. John', 'Anne Saint Clair',
                              'Derek Le Blanc', 'Ana García López', 'Van Morrison']) with ordinality x(n, o)
            cross join lateral public.split_person_name(x.n) s)
         = 'Luis|Von Berg,Victor|De la Cruz,Juan Carlos|de la Cruz,Mary|St. John,Anne|Saint Clair,Derek|Le Blanc,Ana García|López,Van|Morrison',
         'particles (von, de la, St., Saint, le...) start the last name; otherwise the last word is the last name';

  perform public.register_parents('10000000-0000-0000-0000-0000000000c1', 'Sam Second', 'sam@example.com', null,
            '[{"name":"Noah Kim","teacher":"Lee","grade":"5th"}]');
  assert public.cancel_parent_registration((select access_token from public.parent_registrations where email = 'sam@example.com'))
         = '10000000-0000-0000-0000-0000000000c1', 'a parent cancels with their link';
  assert not exists (select 1 from public.parent_registration_adults a where a.first_name = 'Sam'), 'cancelling removes the adults';
end $$;
reset role;

-- Who sees families: Hosts and Co-hosts any time while kept; the door team from the day before through the event day.
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$ begin
  assert not public.can_check_in_parents('10000000-0000-0000-0000-0000000000c1'), 'a Section Lead can''t work the door before event day';
  assert (select count(*) from public.parent_registrations) = 0, 'a Section Lead sees no children''s details before event day';
  assert (select count(*) from public.parent_registration_adults) = 0, 'or adults';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000007","email":"newlead@example.com"}';
do $$ begin
  assert public.can_check_in_parents('10000000-0000-0000-0000-0000000000c1'), 'a Volunteer Lead is on the door team';
  assert (select count(*) from public.parent_registrations) = 0, 'a Volunteer Lead sees no families three days ahead';
  assert (select count(*) from public.parent_registration_adults) = 0, 'or adults';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000004","email":"vol1@example.com"}';
do $$ begin
  assert (select count(*) from public.parent_registrations) = 3, 'a Co-host sees every family three days ahead';
  assert (select count(*) from public.parent_registration_adults) = 8, 'and every adult';
  assert (select count(*) from public.parent_registration_emails('10000000-0000-0000-0000-0000000000c1')) = 3,
         'Hosts and Co-hosts get email addresses from the server';
  begin
    perform email from public.parent_registrations;
    raise exception 'FAIL: a browser read families'' email addresses';
  exception when insufficient_privilege then null;
  end;
end $$;
-- The day before: a practice run at the door.
reset role;
update public.events set starts_on = (now() at time zone timezone)::date + 1, ends_on = (now() at time zone timezone)::date + 1
 where id = '10000000-0000-0000-0000-0000000000c1';
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$ begin
  assert (select count(*) from public.parent_registration_adults) = 0, 'a Section Lead still sees nothing the day before';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000007","email":"newlead@example.com"}';
do $$
declare marco uuid;
begin
  assert (select count(*) from public.parent_registrations) = 3, 'a Volunteer Lead sees families the day before';
  assert (select count(*) from public.parent_registration_adults) = 8, 'and their adults';
  begin
    perform email from public.parent_registrations;
    raise exception 'FAIL: a Volunteer Lead read families'' email addresses';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.parent_registration_emails('10000000-0000-0000-0000-0000000000c1');
    raise exception 'FAIL: a Volunteer Lead got email addresses';
  exception when insufficient_privilege then null;
  end;
  begin
    perform access_token from public.parent_registrations;
    raise exception 'FAIL: a browser read a parent''s private link';
  exception when insufficient_privilege then null;
  end;
  select id into marco from public.parent_registration_adults where first_name = 'Marco';
  perform public.set_parent_adult_checked_in(marco, true);
  assert (select checked_in_at is not null and checked_in_by = auth.uid() and checked_in_by_name = 'Nia Newlead'
            from public.parent_registration_adults where id = marco), 'a practice check-in, by whom, with their name kept';
  assert public.parent_check_in_counts((select checked_in_at from public.parent_registration_adults where id = marco),
                                       (select timezone from public.events where id = '10000000-0000-0000-0000-0000000000c1'), (select starts_on from public.events where id = '10000000-0000-0000-0000-0000000000c1')),
         'the day before, a practice check-in shows as checked in';
  -- The Volunteer Lead can't set the stop mark, fix names, or open the report or downloads.
  begin
    perform public.set_parent_adult_front_office(marco, true);
    raise exception 'FAIL: a Volunteer Lead set the stop mark';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.set_parent_adult_name(marco, 'Marcos', 'Lopez');
    raise exception 'FAIL: a Volunteer Lead changed a name';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.parent_visitor_list('10000000-0000-0000-0000-0000000000c1');
    raise exception 'FAIL: a Volunteer Lead downloaded the visitor list';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.parent_visitor_list_status('10000000-0000-0000-0000-0000000000c1');
    raise exception 'FAIL: a Volunteer Lead saw the download status';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.parent_check_in_report('10000000-0000-0000-0000-0000000000c1');
    raise exception 'FAIL: a Volunteer Lead opened the report';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.parent_check_in_summary('10000000-0000-0000-0000-0000000000c1');
    raise exception 'FAIL: a Volunteer Lead saw the report''s numbers';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.record_parent_download('10000000-0000-0000-0000-0000000000c1', 'visitor_list', 3);
    raise exception 'FAIL: a Volunteer Lead wrote the download log';
  exception when insufficient_privilege then null;
  end;
  assert (select count(*) from public.parent_list_downloads) = 0, 'a Volunteer Lead can''t read the download log';
  begin
    perform public.confirm_parent_report_copy('10000000-0000-0000-0000-0000000000c1');
    raise exception 'FAIL: a Volunteer Lead confirmed the school has a copy';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.parent_removed_adults;
    raise exception 'FAIL: a Volunteer Lead read removed adults';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.parent_report_copies;
    raise exception 'FAIL: a Volunteer Lead read the copy confirmations';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.parent_registration_adults set sent_to_office_at = now();
    raise exception 'FAIL: a browser wrote an adult''s record';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Hosts and Co-hosts: the stop mark ("Send to the front office"), names, the visitor list and its download log.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000004","email":"vol1@example.com"}';
do $$
declare
  marco uuid; rosa uuid; maria uuid;
  n int;
  s record;
begin
  select id into marco from public.parent_registration_adults where first_name = 'Marco';
  select id into rosa from public.parent_registration_adults where first_name = 'Rosa';
  select id into maria from public.parent_registration_adults where last_name = 'de la Cruz';

  -- Marking someone already checked in clears their check-in.
  perform public.set_parent_adult_front_office(marco, true);
  assert (select sent_to_office_at is not null and sent_to_office_by = auth.uid() and checked_in_at is null and checked_in_by_name is null
            from public.parent_registration_adults where id = marco), 'the stop mark is set, and clears a check-in';
  perform public.set_parent_adult_front_office(marco, true);  -- twice is the same
  begin
    perform public.set_parent_adult_checked_in(marco, true);
    raise exception 'FAIL: checked in an adult sent to the front office';
  exception when sqlstate 'P0001' then
    if sqlerrm not like '%front office%' then raise; end if;
  end;
  assert (select checked_in_at is null from public.parent_registration_adults where id = marco), 'check-in refused a marked adult';
  perform public.set_parent_adult_front_office(rosa, true);
  perform public.set_parent_adult_front_office(rosa, false);
  assert (select sent_to_office_at is null and sent_to_office_by is null from public.parent_registration_adults where id = rosa),
         'a Co-host clears the mark ("Let Rosa check in")';

  -- Names to check: "Save name" with the split a Co-host chose (the guess, here) or typed.
  perform public.set_parent_adult_name(maria, 'Maria', 'de la Cruz');
  assert (select first_name = 'Maria' and last_name = 'de la Cruz' and not name_needs_check and name_confirmed_at is not null
                 and name_changed_at is null and full_name = 'Maria de la Cruz'
            from public.parent_registration_adults where id = maria), 'a Co-host confirms the guessed split (not a change)';
  perform public.set_parent_adult_name(maria, 'Maria de', 'la Cruz');
  perform public.set_parent_adult_name(maria, 'Maria', 'de la Cruz');
  assert (select name_changed_at is not null from public.parent_registration_adults where id = maria), 'a different split is a change';
  assert (select parent_name from public.parent_registrations where id = (select registration_id from public.parent_registration_adults where id = maria)) = 'Maria de la Cruz',
         'the registration''s name follows';
  perform public.set_parent_adult_name((select id from public.parent_registration_adults where first_name = 'Cher'), 'Cher', 'Okoro');
  begin
    perform public.set_parent_adult_name(rosa, 'Rosa', ' ');
    raise exception 'FAIL: saved a name without a last name';
  exception when sqlstate 'P0001' then null;
  end;

  -- The visitor list: one row per adult per child; email and phone only on the registering adult's rows.
  select count(*) into n from public.parent_visitor_list('10000000-0000-0000-0000-0000000000c1');
  assert n = 8, 'one row per adult per child';
  assert (select count(*) from public.parent_visitor_list('10000000-0000-0000-0000-0000000000c1') where email is not null) = 3
         and not exists (select 1 from public.parent_visitor_list('10000000-0000-0000-0000-0000000000c1')
                          where adult_position > 0 and (email is not null or phone is not null)),
         'email and phone only on the registering adult''s rows';
  assert (select bool_and(not is_new and not name_changed) from public.parent_visitor_list('10000000-0000-0000-0000-0000000000c1')),
         'nothing is "new" before the first download';
  perform public.record_parent_download('10000000-0000-0000-0000-0000000000c1', 'visitor_list', n);
  assert (select by_user = auth.uid() and by_name = 'Val One' and row_count = 8 from public.parent_list_downloads),
         'the download log: who, when, which list, how many rows';
  assert (select bool_and(listed_at is not null and listed_first_name = first_name and listed_last_name = last_name)
            from public.parent_registration_adults where event_id = '10000000-0000-0000-0000-0000000000c1'),
         'a download notes each adult''s name as the school now has it';
  begin
    perform public.record_parent_download('10000000-0000-0000-0000-0000000000c1', 'everything', 1);
    raise exception 'FAIL: logged an unknown kind of download';
  exception when check_violation then null;
  end;
end $$;
reset role;
-- After the download: a family adds an adult, and a Host corrects a name.
update public.parent_registration_adults set added_at = now() - interval '1 hour',
       name_changed_at = case when name_changed_at is not null then now() - interval '1 hour' end;
update public.parent_list_downloads set at = now() - interval '1 minute';
set role service_role;
do $$ begin
  perform public.update_parent_registration((select access_token from public.parent_registrations where email = 'vandyke@example.com'),
            null, null, '[{"name":"Zoe Van Dyke","teacher":"Lee","grade":"2nd"}]',
            jsonb_build_array(jsonb_build_object('id', (select id from public.parent_registration_adults where first_name = 'Ana'),
                                                 'first_name', 'Ana', 'last_name', 'García López'),
                              jsonb_build_object('first_name', 'Joost', 'last_name', 'Van Dyke')),
            'Pieter', 'Van Dyke');
end $$;
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare s record;
begin
  perform public.set_parent_adult_name((select id from public.parent_registration_adults where first_name = 'Rosa'), 'Rosa', 'Díaz');
  assert (select string_agg(first_name, ',' order by first_name) from public.parent_visitor_list('10000000-0000-0000-0000-0000000000c1') where is_new) = 'Joost',
         'an adult added since the last download is new';
  assert (select string_agg(first_name || ' was ' || was_first_name || ' ' || was_last_name, ',' order by first_name)
            from public.parent_visitor_list('10000000-0000-0000-0000-0000000000c1') where name_changed) = 'Rosa was Rosa Diaz',
         'a name corrected since the last download is labeled, with the name it had ("Was")';
  select * into s from public.parent_visitor_list_status('10000000-0000-0000-0000-0000000000c1');
  assert s.last_by_name = 'Val One' and s.last_rows = 8 and s.adults = 9 and s.rows = 9 and s.new_adults = 1 and s.changed_adults = 1
         and s.removed_adults = 0 and s.names_to_check = 1,
         format('the top card: last download, 9 adults in 9 rows, 1 new, 1 corrected, 1 name to check (%s)', s);
end $$;
reset role;
-- A family takes an adult off after a download: the next download lists them as removed (name only), then forgets them.
set role service_role;
do $$
declare tok uuid := (select access_token from public.parent_registrations where email = 'vandyke@example.com');
begin
  perform public.update_parent_registration(tok, null, null, '[{"name":"Zoe Van Dyke","teacher":"Lee","grade":"2nd"}]',
            '[{"first_name":"Joost","last_name":"Van Dyke"}]', 'Pieter', 'Van Dyke');
  assert (select string_agg(first_name || '|' || last_name, ',') from public.parent_removed_adults) = 'Ana|García López',
         'a listed adult who''s removed is kept by name until the next download';
  perform public.update_parent_registration(tok, null, null, '[{"name":"Zoe Van Dyke","teacher":"Lee","grade":"2nd"}]',
            '[{"first_name":"Ana","last_name":"García López"},{"first_name":"Joost","last_name":"Van Dyke"}]', 'Pieter', 'Van Dyke');
  assert (select count(*) from public.parent_removed_adults) = 1, 'an adult never downloaded isn''t kept when removed';
end $$;
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare s record;
begin
  assert (select string_agg(first_name || '|' || last_name || '|' || coalesce(child_name, '-') || '|' || coalesce(email, '-'), ',')
            from public.parent_visitor_list('10000000-0000-0000-0000-0000000000c1') where removed) = 'Ana|García López|-|-',
         'the visitor list names a removed adult, with nothing else';
  select * into s from public.parent_visitor_list_status('10000000-0000-0000-0000-0000000000c1');
  assert s.removed_adults = 1 and s.new_adults = 2, format('the top card counts the removed adult (%s)', s);
  perform public.record_parent_download('10000000-0000-0000-0000-0000000000c1', 'visitor_list', 9);
  assert not exists (select 1 from public.parent_visitor_list('10000000-0000-0000-0000-0000000000c1')
                      where removed or is_new or name_changed), 'after the next download, nothing is new, changed, or removed';
  begin
    perform public.confirm_parent_report_copy('10000000-0000-0000-0000-0000000000c1');
    raise exception 'FAIL: confirmed a copy of a report that isn''t final';
  exception when sqlstate 'P0001' then null;
  end;
end $$;
reset role;
set role service_role;
do $$
declare tok uuid := (select access_token from public.parent_registrations where email = 'rita@example.com');
begin
  begin
    perform public.update_parent_registration(tok, 'Rita Parent', null, '[{"name":"Ava Lopez","teacher":"Smith","grade":"3rd"}]', '["Rosa Díaz"]');
    raise exception 'FAIL: a parent removed an adult sent to the front office';
  exception when sqlstate 'P0001' then
    if sqlerrm not like '%contact the school%' then raise; end if;
  end;
  begin
    perform public.update_parent_registration(tok, 'Rita Parent', null, '[{"name":"Ava Lopez","teacher":"Smith","grade":"3rd"}]',
              jsonb_build_array(jsonb_build_object('id', (select id from public.parent_registration_adults where first_name = 'Marco'),
                                                   'first_name', 'Marc', 'last_name', 'Lopez'), 'Rosa Díaz'));
    raise exception 'FAIL: a parent renamed an adult sent to the front office';
  exception when sqlstate 'P0001' then
    if sqlerrm not like '%contact the school%' then raise; end if;
  end;
  begin
    perform public.cancel_parent_registration(tok);
    raise exception 'FAIL: a parent cancelled a registration with an adult sent to the front office';
  exception when sqlstate 'P0001' then
    if sqlerrm not like '%contact the school%' then raise; end if;
  end;
  assert (select adult_count = 3 from public.parent_registrations where access_token = tok), 'the registration is unchanged';
  -- Keeping the marked adult (matched by name) while changing others is fine; the mark stays with Marco.
  perform public.update_parent_registration(tok, 'Rita Parent', null, '[{"name":"Ava Lopez","teacher":"Smith","grade":"3rd"}]',
            '["Rosa Díaz", "marco lopez"]');
  assert (select position = 2 and sent_to_office_at is not null from public.parent_registration_adults where first_name = 'Marco'),
         'a marked adult keeps the mark when the list is reordered';
end $$;
reset role;

-- The event day: the Section Lead works the door; practice check-ins from the day before don't count.
update public.events set starts_on = (now() at time zone timezone)::date, ends_on = (now() at time zone timezone)::date
 where id = '10000000-0000-0000-0000-0000000000c1';
update public.parent_registration_adults set checked_in_at = now() - interval '1 day', checked_in_by_name = 'Nia Newlead'
 where first_name = 'Pieter';
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$
declare rita uuid; rosa uuid;
begin
  assert public.can_check_in_parents('10000000-0000-0000-0000-0000000000c1'), 'a Section Lead works the door on event day';
  assert (select count(*) from public.parent_registrations) = 3, 'the team sees registrations';
  assert (select count(*) from public.parent_registration_adults) = 9, 'and adults';
  assert not public.parent_check_in_counts((select checked_in_at from public.parent_registration_adults where first_name = 'Pieter'),
                                           (select timezone from public.events where id = '10000000-0000-0000-0000-0000000000c1'), (select starts_on from public.events where id = '10000000-0000-0000-0000-0000000000c1')),
         'a practice check-in from the day before doesn''t count on the event day';
  assert public.clear_practice_parent_check_ins('10000000-0000-0000-0000-0000000000c1') = 1, 'and is cleared';
  assert (select checked_in_at is null and checked_in_by_name is null from public.parent_registration_adults where first_name = 'Pieter'),
         'Pieter is waiting again';
  select id into rita from public.parent_registration_adults where first_name = 'Rita';
  select id into rosa from public.parent_registration_adults where first_name = 'Rosa';
  perform public.set_parent_adult_checked_in(rita, true);
  assert (select checked_in_at is not null and checked_in_by = auth.uid() and checked_in_by_name = 'Lee Lead'
            from public.parent_registration_adults where id = rita), 'checked in, and by whom';
  assert (select checked_in_at is null from public.parent_registration_adults where id = rosa),
         'checking in the parent leaves the other adults waiting';
  perform public.set_parent_adult_checked_in(rosa, true);
  perform public.set_parent_adult_checked_in(rosa, false);
  assert (select checked_in_at is null and checked_in_by is null from public.parent_registration_adults where id = rosa),
         'one adult''s check-in can be undone';
  perform public.set_parent_adult_checked_in(rosa, true);
  begin
    perform public.set_parent_adult_checked_in((select id from public.parent_registration_adults where first_name = 'Marco'), true);
    raise exception 'FAIL: the door checked in an adult sent to the front office';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    perform public.set_parent_adult_front_office(rosa, true);
    raise exception 'FAIL: a Section Lead set the stop mark';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.set_parent_adult_front_office((select id from public.parent_registration_adults where first_name = 'Marco'), false);
    raise exception 'FAIL: a Section Lead cleared the stop mark';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.parent_check_in_report('10000000-0000-0000-0000-0000000000c1');
    raise exception 'FAIL: a Section Lead opened the report';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.parent_registrations set parent_name = 'Changed';
    raise exception 'FAIL: a browser edited a registration';
  exception when insufficient_privilege then null;
  end;
end $$;
-- A stranger sees nothing and changes nothing.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  begin
    perform public.update_parent_registration(gen_random_uuid(), 'X Y', null, '[]');
    raise exception 'FAIL: a browser called update_parent_registration';
  exception when insufficient_privilege then null;
  end;
  assert (select count(*) from public.parent_registrations) = 0, 'a stranger sees no registrations';
  assert (select count(*) from public.parent_registration_adults) = 0, 'or adults';
  assert (select count(*) from public.parent_list_downloads) = 0, 'or the download log';
  begin
    perform public.set_parent_adult_checked_in(gen_random_uuid(), false);
    raise exception 'FAIL: a stranger checked someone in';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.clear_practice_parent_check_ins('10000000-0000-0000-0000-0000000000c1');
    raise exception 'FAIL: a stranger cleared check-ins';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.parent_visitor_list('10000000-0000-0000-0000-0000000000c1');
    raise exception 'FAIL: a stranger downloaded the visitor list';
  exception when insufficient_privilege then null;
  end;
end $$;
-- The report on the day (the Account Host): every adult, grouped; counts.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare s record;
begin
  assert (select string_agg(first_name || ':' || status, ',' order by first_name) from public.parent_check_in_report('10000000-0000-0000-0000-0000000000c1'))
         = 'Ana:not_yet,Cher:not_yet,Jan:not_yet,Joost:not_yet,Marco:front_office,Maria:not_yet,Pieter:not_yet,Rita:checked_in,Rosa:checked_in',
         'the report: each adult''s status';
  assert (select checked_in_by_name = 'Lee Lead' from public.parent_check_in_report('10000000-0000-0000-0000-0000000000c1') where first_name = 'Rita'),
         'with who checked them in';
  assert (select typed_name = 'Jan van Berg' and name_needs_check from public.parent_check_in_report('10000000-0000-0000-0000-0000000000c1')
           where first_name = 'Jan'), 'a name still to check shows as typed';
  select * into s from public.parent_check_in_summary('10000000-0000-0000-0000-0000000000c1');
  assert s.families = 3 and s.adults = 9 and s.children = 3 and s.checked_in = 2 and s.sent_to_office = 1 and s.not_checked_in = 6
         and s.is_event_day and not s.is_final and s.kept and not s.deleted and s.saved_at is null,
         format('the report''s numbers on the day (%s)', s);
  perform public.record_parent_download('10000000-0000-0000-0000-0000000000c1', 'report_print', 9);
  assert (select saved_kind = 'report_print' and saved_by_name = 'Hana Host' from public.parent_check_in_summary('10000000-0000-0000-0000-0000000000c1')),
         '"printed or downloaded by" is recorded';
end $$;
reset role;

-- After the event's last day: check-ins and stop marks lock, and the report is final.
update public.events set starts_on = (now() at time zone timezone)::date - 2, ends_on = (now() at time zone timezone)::date - 1,
       window_start = now() - interval '2 days', window_end = now() - interval '2 days' + interval '3 hours'
 where id = '10000000-0000-0000-0000-0000000000c1';
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  begin
    perform public.set_parent_adult_checked_in((select id from public.parent_registration_adults where first_name = 'Pieter'), true);
    raise exception 'FAIL: checked someone in after the event';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    perform public.set_parent_adult_checked_in((select id from public.parent_registration_adults where first_name = 'Rita'), false);
    raise exception 'FAIL: undid a check-in after the event';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    perform public.set_parent_adult_front_office((select id from public.parent_registration_adults where first_name = 'Marco'), false);
    raise exception 'FAIL: changed a stop mark after the event';
  exception when sqlstate 'P0001' then null;
  end;
  assert (select is_final and checked_in = 2 and sent_to_office = 1 and copy_confirmed_at is null
            from public.parent_check_in_summary('10000000-0000-0000-0000-0000000000c1')),
         'the report is final';
  -- "Our school has a copy": recorded once, with who and when.
  perform public.confirm_parent_report_copy('10000000-0000-0000-0000-0000000000c1');
  perform public.confirm_parent_report_copy('10000000-0000-0000-0000-0000000000c1');
  assert (select copy_confirmed_at is not null and copy_confirmed_by_name = 'Hana Host'
            from public.parent_check_in_summary('10000000-0000-0000-0000-0000000000c1')),
         'a Host confirms the school has a copy';
  -- A mistaken tap can be undone until the deletion date: the warning comes back, and a new confirmation counts.
  perform public.undo_parent_report_copy('10000000-0000-0000-0000-0000000000c1');
  assert (select copy_confirmed_at is null from public.parent_check_in_summary('10000000-0000-0000-0000-0000000000c1')),
         'a Host undoes "Our school has a copy"';
  perform public.confirm_parent_report_copy('10000000-0000-0000-0000-0000000000c1');
  assert (select copy_confirmed_at is not null from public.parent_check_in_summary('10000000-0000-0000-0000-0000000000c1')),
         'and confirms it again';
  begin
    perform 1 from public.parent_report_copies;
    raise exception 'FAIL: a browser read the copy confirmations table';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  begin
    perform public.confirm_parent_report_copy('10000000-0000-0000-0000-0000000000c1');
    raise exception 'FAIL: a stranger confirmed the school has a copy';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.undo_parent_report_copy('10000000-0000-0000-0000-0000000000c1');
    raise exception 'FAIL: a stranger undid the school''s copy';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000004","email":"vol1@example.com"}';
do $$ begin
  perform public.undo_parent_report_copy('10000000-0000-0000-0000-0000000000c1');
  perform public.confirm_parent_report_copy('10000000-0000-0000-0000-0000000000c1');
  assert (select copy_confirmed_at is not null from public.parent_check_in_summary('10000000-0000-0000-0000-0000000000c1')),
         'a Co-host can undo and confirm the school''s copy too';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000007","email":"newlead@example.com"}';
do $$ begin
  begin
    perform public.undo_parent_report_copy('10000000-0000-0000-0000-0000000000c1');
    raise exception 'FAIL: a Volunteer Lead undid the school''s copy';
  exception when insufficient_privilege then null;
  end;
  assert (select count(*) from public.parent_registration_adults) = 0, 'a Volunteer Lead sees no families after the event day';
  assert (select count(*) from public.parent_registrations) = 0, 'or registrations';
end $$;
reset role;
-- The emails the daily job sends: the morning after (and the markers stop repeats).
set role service_role;
do $$ begin
  assert exists (select 1 from public.parent_report_emails_due() where event_id = '10000000-0000-0000-0000-0000000000c1'
                   and kind = 'morning_after' and saved and confirmed), 'the morning-after email is due (it knows the school has a copy)';
  insert into public.parent_report_emails (event_id, kind) values ('10000000-0000-0000-0000-0000000000c1', 'morning_after');
  assert not exists (select 1 from public.parent_report_emails_due() where event_id = '10000000-0000-0000-0000-0000000000c1'),
         'and goes once';
end $$;
reset role;
set role authenticated;
do $$ begin
  begin
    perform public.parent_report_emails_due();
    raise exception 'FAIL: a browser listed the report emails';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
delete from public.event_staff where event_id = '10000000-0000-0000-0000-0000000000c1';
update public.events set starts_on = (now() at time zone timezone)::date + 3, ends_on = (now() at time zone timezone)::date + 3,
       window_start = now() + interval '3 days', window_end = now() + interval '3 days 3 hours'
 where id = '10000000-0000-0000-0000-0000000000c1';
-- Registration closes on its own at the time the host picked.
do $$ begin
  update public.events set parent_registration_closes_at = now() - interval '1 minute' where id = '10000000-0000-0000-0000-0000000000c1';
  begin
    perform public.register_parents('10000000-0000-0000-0000-0000000000c1', 'Too Late', 'late@example.com', null,
              '[{"name":"Mia","teacher":"Lee","grade":"2nd"}]');
    raise exception 'FAIL: registered after registration closed';
  exception when sqlstate 'P0001' then null;
  end;
  update public.events set parent_registration_closes_at = now() + interval '1 day' where id = '10000000-0000-0000-0000-0000000000c1';
  perform public.register_parents('10000000-0000-0000-0000-0000000000c1', 'On Time', 'ontime@example.com', null,
            '[{"name":"Mia","teacher":"Lee","grade":"2nd"}]');
  delete from public.parent_registrations where email = 'ontime@example.com';
  update public.events set parent_registration_closes_at = null where id = '10000000-0000-0000-0000-0000000000c1';
end $$;
do $$ begin
  assert (select checked_in_at is not null from public.parent_registration_adults where first_name = 'Rita'),
         'a stranger couldn''t undo a check-in';
end $$;
set role anon;
do $$ begin
  begin
    perform 1 from public.parent_registrations;
    raise exception 'FAIL: a visitor read parent registrations';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.parent_registration_adults;
    raise exception 'FAIL: a visitor read adults';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.parent_list_downloads;
    raise exception 'FAIL: a visitor read the download log';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.parent_event_totals;
    raise exception 'FAIL: a visitor read the totals';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.register_parents('10000000-0000-0000-0000-0000000000c1', 'Direct', 'direct@example.com', null,
              '[{"name":"X","teacher":"Y","grade":"1st"}]');
    raise exception 'FAIL: a browser registered without going through the server';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.parent_visitor_list('10000000-0000-0000-0000-0000000000c1');
    raise exception 'FAIL: a visitor downloaded the visitor list';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.parent_check_in_report('10000000-0000-0000-0000-0000000000c1');
    raise exception 'FAIL: a visitor opened the report';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.parent_check_in_summary('10000000-0000-0000-0000-0000000000c1');
    raise exception 'FAIL: a visitor saw the report''s numbers';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.record_parent_download('10000000-0000-0000-0000-0000000000c1', 'report_print', 1);
    raise exception 'FAIL: a visitor wrote the download log';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.set_parent_adult_front_office(gen_random_uuid(), true);
    raise exception 'FAIL: a visitor set the stop mark';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.confirm_parent_report_copy('10000000-0000-0000-0000-0000000000c1');
    raise exception 'FAIL: a visitor confirmed a copy';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.parent_removed_adults;
    raise exception 'FAIL: a visitor read removed adults';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- No bands on a school visitor event, and it keeps its type once parents register.
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  begin
    update public.events set event_type = 'volunteer' where id = '10000000-0000-0000-0000-0000000000c1';
    raise exception 'FAIL: switched a school visitor event with registrations';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    insert into public.stations (event_id, name, checkpoint_kind, checkpoint_order)
    values ('10000000-0000-0000-0000-0000000000c1', 'Gate', 'gate', 1);
    raise exception 'FAIL: a band check-in station on a school visitor event';
  exception when sqlstate 'P0001' then null;
  end;
end $$;
reset role;

-- 30 days after the event: hidden, then erased, keeping names-free totals.
update public.events set starts_on = (now() at time zone timezone)::date - 31, ends_on = (now() at time zone timezone)::date - 31,
       window_start = now() - interval '31 days', window_end = now() - interval '31 days' + interval '3 hours'
 where id = '10000000-0000-0000-0000-0000000000c1';
-- A practice check-in from the day before the event (left behind): never counted in the kept totals.
update public.parent_registration_adults set checked_in_at = now() - interval '32 days'
 where event_id = '10000000-0000-0000-0000-0000000000c1' and first_name = 'Pieter';
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  assert (select count(*) from public.parent_registrations) = 0, 'registrations are hidden 30 days after the event';
  assert (select count(*) from public.parent_registration_adults) = 0, 'and adults';
  begin
    perform public.parent_check_in_report('10000000-0000-0000-0000-0000000000c1');
    raise exception 'FAIL: the report showed names after 30 days';
  exception when insufficient_privilege then null;
  end;
  -- Before the daily clean-up runs, the deleted report already shows the totals it's about to keep (not "none kept").
  assert (select deleted and families = 3 and adults = 9 and checked_in = 2 and sent_to_office = 1 and not_checked_in = 6
            from public.parent_check_in_summary('10000000-0000-0000-0000-0000000000c1')),
         'past the deletion date, before the clean-up: the totals from the rows';
  begin
    perform public.undo_parent_report_copy('10000000-0000-0000-0000-0000000000c1');
    raise exception 'FAIL: undid the school''s copy after the deletion date';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
insert into public.parent_removed_adults (event_id, first_name, last_name) values ('10000000-0000-0000-0000-0000000000c1', 'Gone', 'Adult');
set role service_role;
do $$ begin
  assert public.purge_parent_registrations() = 3, 'and erased by the clean-up';
  assert not exists (select 1 from public.parent_removed_adults), 'removed adults'' names are erased too';
  assert not exists (select 1 from public.parent_registrations), 'nothing left';
  assert not exists (select 1 from public.parent_registration_adults), 'no adults left';
  assert (select families = 3 and adults = 9 and children = 3 and checked_in = 2 and sent_to_office = 1
            from public.parent_event_totals where event_id = '10000000-0000-0000-0000-0000000000c1'),
         'the clean-up keeps totals first';
  assert public.purge_parent_registrations() = 0, 'a second clean-up changes nothing';
  -- Totals and the download log hold no family names.
  assert not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'parent_event_totals'
                        and data_type in ('text', 'jsonb', 'character varying', 'USER-DEFINED')),
         'the totals have no names';
  assert not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'parent_list_downloads'
                        and data_type in ('text', 'jsonb', 'character varying', 'USER-DEFINED') and column_name not in ('kind', 'by_name')),
         'the download log has no family names (only who downloaded)';
end $$;
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ declare s record; begin
  select * into s from public.parent_check_in_summary('10000000-0000-0000-0000-0000000000c1');
  assert s.deleted and not s.kept and s.families = 3 and s.checked_in = 2 and s.sent_to_office = 1 and s.not_checked_in = 6
         and s.deleted_at is not null and s.saved_kind = 'report_print',
         format('the report''s deleted state shows the totals (%s)', s);
  assert (select count(*) from public.parent_event_totals) = 1, 'the Account Host reads the totals';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  assert (select count(*) from public.parent_event_totals) = 0, 'a stranger doesn''t';
  begin
    perform public.parent_check_in_summary('10000000-0000-0000-0000-0000000000c1');
    raise exception 'FAIL: a stranger saw the totals';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
delete from public.events where id = '10000000-0000-0000-0000-0000000000c1';

-- ---------------------------------------------------------------------------
-- Group events: groups register like bands; rooms and each group's times
-- ---------------------------------------------------------------------------
insert into public.events (id, organization_id, name, slug, status, event_type, starts_on, ends_on, window_start, window_end,
                           venue_address, band_registration_open)
values ('10000000-0000-0000-0000-0000000000d1',
        (select organization_id from public.events where id = '10000000-0000-0000-0000-00000000000a'),
        'Spring Choir Festival', 'spring-choir', 'published', 'group_event', current_date + 5, current_date + 5,
        now() + interval '5 days', now() + interval '5 days 8 hours', '1 School Rd', true);
set role authenticated;
-- A director registers a choir (registration is open on a choir festival).
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000005","email":"band@example.com"}';
insert into public.bands (id, event_id, director_user_id, school_name, band_name, classification, school_address,
                          contact_email, head_director_name, head_director_email, head_director_phone,
                          student_count, chaperone_count)
values ('40000000-0000-0000-0000-0000000000d1', '10000000-0000-0000-0000-0000000000d1', auth.uid(), 'Central HS',
        'Varsity Treble', '5A', 'addr', 'band@example.com', 'Bo Band', 'band@example.com', '+15125550105', 40, 4);
-- A second group (set up directly; groups register under their own director).
reset role;
insert into public.bands (id, event_id, director_user_id, school_name, band_name, classification, school_address,
                          contact_email, head_director_name, head_director_email, head_director_phone,
                          student_count, chaperone_count)
values ('40000000-0000-0000-0000-0000000000d2', '10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-000000000002',
        'West HS', 'Chamber Singers', '5A', 'addr', 'w@example.com', 'Dee Director', 'director@example.com', '+15125550106', 24, 2);
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare
  ev    uuid := '10000000-0000-0000-0000-0000000000d1';
  t0    timestamptz := date_trunc('hour', now()) + interval '5 days';
  warm  uuid; stage uuid; sight uuid;
begin
  perform public.save_rooms(ev, '[
    {"name":"Warm-up","note":"Choir room, Room 112","on_path":true,"minutes":20},
    {"name":"Main Stage","note":"Auditorium","on_path":true,"minutes":15},
    {"name":"Sight-reading","note":"Black box","on_path":true,"minutes":20},
    {"name":"Hospitality","on_path":false}]');
  select id into warm from public.rooms where event_id = ev and name = 'Warm-up';
  select id into stage from public.rooms where event_id = ev and name = 'Main Stage';
  select id into sight from public.rooms where event_id = ev and name = 'Sight-reading';
  assert (select path_order from public.rooms where id = sight) = 3
     and (select path_order from public.rooms where event_id = ev and name = 'Hospitality') is null,
         'rooms on the path are numbered in order; others are just listed';

  perform public.save_room_schedule(ev, t0, 20, 5, jsonb_build_array(
    jsonb_build_object('band_id', '40000000-0000-0000-0000-0000000000d1'),
    jsonb_build_object('band_id', '40000000-0000-0000-0000-0000000000d2', 'skipped_room_ids', jsonb_build_array(sight),
                       'extra_minutes_before', 10)));
  assert (select count(*) from public.room_slots where event_id = ev) = 5, 'three stops for one choir, two for the one skipping a room';
  assert (select starts_at from public.room_slots where room_id = stage and band_id = '40000000-0000-0000-0000-0000000000d1')
         = t0 + interval '25 minutes', 'the next room starts after the last one plus passing time';
  assert (select starts_at from public.room_slots where room_id = warm and band_id = '40000000-0000-0000-0000-0000000000d2')
         = t0 + interval '30 minutes', 'the next choir starts one interval later, plus its break';
  assert not exists (select 1 from public.room_slots where room_id = sight and band_id = '40000000-0000-0000-0000-0000000000d2'),
         'a skipped room has no time';

  -- Renaming or retiming a room updates everyone's times.
  perform public.save_rooms(ev, jsonb_build_array(
    jsonb_build_object('id', warm, 'name', 'Warm-up', 'on_path', true, 'minutes', 30),
    jsonb_build_object('id', stage, 'name', 'Main Stage', 'on_path', true, 'minutes', 15),
    jsonb_build_object('id', sight, 'name', 'Sight-reading', 'on_path', true, 'minutes', 20)));
  assert (select starts_at from public.room_slots where room_id = stage and band_id = '40000000-0000-0000-0000-0000000000d1')
         = t0 + interval '35 minutes', 'room changes rebuild the times';
  assert not exists (select 1 from public.rooms where event_id = ev and name = 'Hospitality'), 'a room left out is removed';

  begin
    update public.events set event_type = 'volunteer' where id = ev;
    raise exception 'FAIL: switched a choir festival with choirs registered';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    insert into public.stations (event_id, name, checkpoint_kind, checkpoint_order) values (ev, 'Gate', 'gate', 1);
    raise exception 'FAIL: a band check-in station on a choir festival';
  exception when sqlstate 'P0001' then null;
  end;
end $$;

-- The team sees the working schedule before it's posted.
reset role;
insert into public.event_staff (event_id, user_id, role)
values ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-000000000003', 'section_lead');
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$ begin
  assert (select count(*) from public.room_slots) = 5, 'the team sees every choir''s times before they''re posted';
  assert (select count(*) from public.group_order) = 0, 'but not the host''s working order';
end $$;
-- Not posted yet: directors and the public see no times.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000005","email":"band@example.com"}';
do $$ begin
  assert (select count(*) from public.room_slots) = 0, 'a director sees no times before the schedule is posted';
  assert (select count(*) from public.group_order) = 0, 'and never the host''s working order';
  begin
    perform public.save_rooms('10000000-0000-0000-0000-0000000000d1', '[]');
    raise exception 'FAIL: a director changed the rooms';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.save_room_schedule('10000000-0000-0000-0000-0000000000d1', now(), 20, 5, '[]');
    raise exception 'FAIL: a director changed the schedule';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set role anon;
do $$ begin
  assert (select count(*) from public.public_room_schedule('spring-choir')) = 0, 'nothing public before it''s posted';
  assert (select count(*) from public.rooms where event_id = '10000000-0000-0000-0000-0000000000d1') = 3, 'room names are public';
  begin
    perform 1 from public.room_slots;
    raise exception 'FAIL: the public read room_slots directly';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
update public.events set performance_order_published = true where id = '10000000-0000-0000-0000-0000000000d1';
set role anon;
do $$ begin
  assert (select count(*) from public.public_room_schedule('spring-choir')) = 5, 'the posted schedule is public';
end $$;
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000005","email":"band@example.com"}';
do $$ begin
  assert (select count(*) from public.room_slots) = 3, 'once posted, a director sees only their own choir''s times';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  assert (select count(*) from public.room_slots) = 0, 'a stranger reads no times directly';
end $$;
-- On the day: the team taps groups in ("Arrived", then "Done" per room).
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$
declare
  stage uuid := (select id from public.rooms where event_id = '10000000-0000-0000-0000-0000000000d1' and name = 'Main Stage');
begin
  perform public.group_checkin('40000000-0000-0000-0000-0000000000d1', null, true);
  perform public.group_checkin('40000000-0000-0000-0000-0000000000d1', null, true);
  assert (select count(*) from public.group_checkins) = 1, 'a Section Lead marks a group arrived (twice is still once)';
  perform public.group_checkin('40000000-0000-0000-0000-0000000000d2', stage, true);
  assert (select count(*) from public.group_checkins where band_id = '40000000-0000-0000-0000-0000000000d2') = 2,
         'a room done also marks the group arrived';
  assert (select actor_name from public.group_checkins where room_id = stage) is not null, 'taps say who';
  perform public.group_checkin('40000000-0000-0000-0000-0000000000d2', stage, false);
  assert not exists (select 1 from public.group_checkins where room_id = stage), 'a tap can be taken back';
  perform public.group_checkin('40000000-0000-0000-0000-0000000000d2', stage, true);
  begin
    perform public.group_checkin('40000000-0000-0000-0000-0000000000d1',
      (select id from public.rooms where event_id <> '10000000-0000-0000-0000-0000000000d1' limit 1), true);
    raise exception 'FAIL: checked a group into another event''s room';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    perform public.group_checkin('40000000-0000-0000-0000-000000000001', null, true);
    raise exception 'FAIL: group check-in on a band contest';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    insert into public.group_checkins (event_id, band_id) values ('10000000-0000-0000-0000-0000000000d1', '40000000-0000-0000-0000-0000000000d1');
    raise exception 'FAIL: wrote group_checkins directly';
  exception when insufficient_privilege then null;
  end;
end $$;
-- A director sees their own group's taps, can't tap; a stranger sees and taps nothing.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000005","email":"band@example.com"}';
do $$ begin
  assert (select count(*) from public.group_checkins) = 1, 'a director sees only their own group''s taps';
  begin
    perform public.group_checkin('40000000-0000-0000-0000-0000000000d1', null, false);
    raise exception 'FAIL: a director took back a check-in';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
do $$ begin
  assert (select count(*) from public.group_checkins) = 2, 'the other director sees their group''s arrival and room';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  assert (select count(*) from public.group_checkins) = 0, 'a stranger reads no taps';
  begin
    perform public.group_checkin('40000000-0000-0000-0000-0000000000d1', null, true);
    raise exception 'FAIL: a stranger checked a group in';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set role anon;
do $$ begin
  begin
    perform 1 from public.group_checkins;
    raise exception 'FAIL: the public read group_checkins';
  exception when insufficient_privilege then null;
  end;
end $$;
-- Festival update (2026-11-11): versions, marks that stay, two days, dates, door links, the live view,
-- registration, publishing, copying, and directors' marks.
reset role;
update public.events set ends_on = starts_on + 1 where id = '10000000-0000-0000-0000-0000000000d1';
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare
  ev    uuid := '10000000-0000-0000-0000-0000000000d1';
  warm  uuid := (select id from public.rooms where event_id = '10000000-0000-0000-0000-0000000000d1' and name = 'Warm-up');
  stage uuid := (select id from public.rooms where event_id = '10000000-0000-0000-0000-0000000000d1' and name = 'Main Stage');
  sight uuid := (select id from public.rooms where event_id = '10000000-0000-0000-0000-0000000000d1' and name = 'Sight-reading');
  v0    bigint := (select room_schedule_version from public.events where id = '10000000-0000-0000-0000-0000000000d1');
  v1    bigint;
  d1    date := (select starts_on from public.events where id = '10000000-0000-0000-0000-0000000000d1');
  t1    timestamptz;
  t2    timestamptz := date_trunc('hour', now()) + interval '6 days 2 hours';
  ok    boolean := false;
  rooms jsonb;
begin
  rooms := jsonb_build_array(
    jsonb_build_object('id', warm, 'name', 'Warm-up', 'on_path', true, 'minutes', 30),
    jsonb_build_object('id', stage, 'name', 'Main Stage', 'on_path', true, 'minutes', 15),
    jsonb_build_object('id', sight, 'name', 'Sight-reading', 'on_path', true, 'minutes', 20));
  v1 := public.save_rooms(ev, rooms, v0, 'Warm-up 30 minutes');
  assert v1 = v0 + 1, 'a save moves the version on';
  assert (select summary from public.room_schedule_changes where event_id = ev and version = v1) = 'Warm-up 30 minutes'
     and (select saver_name from public.room_schedule_changes where event_id = ev and version = v1) is not null,
         'and records who saved what';
  begin
    perform public.save_rooms(ev, rooms, v0);
  exception when sqlstate 'FC409' then ok := true;
  end;
  assert ok, 'a save from a page that loaded an older version is refused (two co-hosts at once)';
  ok := false;
  begin
    perform public.save_room_schedule(ev, now(), 20, 5, '[]', null, v0);
  exception when sqlstate 'FC409' then ok := true;
  end;
  assert ok, 'the schedule checks the version too';

  -- The team marked a group done in Main Stage, so it can't be removed.
  ok := false;
  begin
    perform public.save_rooms(ev, jsonb_build_array(
      jsonb_build_object('id', warm, 'name', 'Warm-up', 'on_path', true, 'minutes', 30),
      jsonb_build_object('id', sight, 'name', 'Sight-reading', 'on_path', true, 'minutes', 20)));
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok and exists (select 1 from public.rooms where id = stage), 'a room with the team''s marks can''t be removed';

  -- Two days: each day has its own first start; the second day counts from its own start.
  t1 := (select starts_at from public.room_slots where room_id = warm and band_id = '40000000-0000-0000-0000-0000000000d1');
  perform public.save_room_schedule(ev, t1, 20, 5, jsonb_build_array(
      jsonb_build_object('band_id', '40000000-0000-0000-0000-0000000000d1'),
      jsonb_build_object('band_id', '40000000-0000-0000-0000-0000000000d2', 'day', d1 + 1, 'extra_minutes_before', 10)),
    jsonb_build_array(jsonb_build_object('day', d1 + 1, 'starts_at', t2)));
  assert (select starts_at from public.room_slots where room_id = warm and band_id = '40000000-0000-0000-0000-0000000000d2')
         = t2 + interval '10 minutes', 'the first group on day two starts at day two''s start (plus its break)';
  assert (select starts_at from public.room_slots where room_id = warm and band_id = '40000000-0000-0000-0000-0000000000d1') = t1,
         'day one keeps its own start';
  ok := false;
  begin
    perform public.save_room_schedule(ev, t1, 20, 5, jsonb_build_array(
      jsonb_build_object('band_id', '40000000-0000-0000-0000-0000000000d1', 'day', d1 + 5)));
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'a group can only be on one of the festival''s days';
end $$;

-- The schedule moves with the festival's dates.
reset role;
do $$
declare
  ev uuid := '10000000-0000-0000-0000-0000000000d1';
  before_1 timestamptz := (select min(starts_at) from public.room_slots where band_id = '40000000-0000-0000-0000-0000000000d1');
  before_2 timestamptz := (select min(starts_at) from public.room_slots where band_id = '40000000-0000-0000-0000-0000000000d2');
begin
  update public.events set starts_on = starts_on + 7, ends_on = ends_on + 7 where id = ev;
  assert (select min(starts_at) from public.room_slots where band_id = '40000000-0000-0000-0000-0000000000d1')
         = ((before_1 at time zone 'America/Chicago') + interval '7 days') at time zone 'America/Chicago'
         or (select timezone from public.events where id = ev) <> 'America/Chicago',
         'moving the festival a week moves day one''s times with it';
  assert (select min(starts_at) from public.room_slots where band_id = '40000000-0000-0000-0000-0000000000d2') - before_2
         between interval '6 days 23 hours' and interval '7 days 1 hour', 'and day two''s';
  assert (select day from public.group_order where band_id = '40000000-0000-0000-0000-0000000000d2')
         = (select starts_on + 1 from public.events where id = ev), 'groups stay on their day';
  update public.events set starts_on = starts_on - 7, ends_on = ends_on - 7 where id = ev;
end $$;

-- In the app: shortening the dates is refused while a group is on a day that would drop off, naming it; moving both
-- dates together moves everyone; a new time zone keeps every group's clock times; each move is a new version.
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare
  ev  uuid := '10000000-0000-0000-0000-0000000000d1';
  ok  boolean := false;
  msg text;
  v0  bigint := (select room_schedule_version from public.events where id = '10000000-0000-0000-0000-0000000000d1');
  local_1 timestamp := (select min(starts_at) at time zone 'America/Chicago' from public.room_slots
                         where band_id = '40000000-0000-0000-0000-0000000000d1');
  d2_day  date := (select day from public.group_order where band_id = '40000000-0000-0000-0000-0000000000d2');
begin
  assert (select timezone from public.events where id = ev) = 'America/Chicago', 'the test festival is on Central Time';
  begin
    update public.events set ends_on = starts_on where id = ev;
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like 'Move Chamber Singers to another day first%', 'shortening the dates is refused, naming the group on the dropped day';
  assert (select ends_on from public.events where id = ev) = d2_day, 'and the dates stay as they were';
  ok := false;
  begin
    update public.events set starts_on = starts_on + 1 where id = ev;
  exception when sqlstate 'P0001' then ok := sqlerrm like 'Move Chamber Singers%';
  end;
  assert ok, 'moving only the first day later pushes day two off the end: refused too';
  update public.events set starts_on = starts_on + 1, ends_on = ends_on + 1 where id = ev;
  assert (select day from public.group_order where band_id = '40000000-0000-0000-0000-0000000000d2') = d2_day + 1,
         'moving both dates together moves the groups with them';
  assert (select room_schedule_version from public.events where id = ev) = v0 + 1
     and (select summary from public.room_schedule_changes where event_id = ev and version = v0 + 1) = 'The festival''s dates moved',
         'a date move is a new version, logged';
  update public.events set starts_on = starts_on - 1, ends_on = ends_on - 1 where id = ev;
  update public.events set timezone = 'America/Denver' where id = ev;
  assert (select min(starts_at) at time zone 'America/Denver' from public.room_slots where band_id = '40000000-0000-0000-0000-0000000000d1') = local_1,
         'a new time zone keeps each group''s clock times';
  assert (select summary from public.room_schedule_changes where event_id = ev
           and version = (select room_schedule_version from public.events where id = ev)) = 'The festival''s time zone changed',
         'and is a new version too';
  update public.events set timezone = 'America/Chicago' where id = ev;
  assert (select min(starts_at) at time zone 'America/Chicago' from public.room_slots where band_id = '40000000-0000-0000-0000-0000000000d1') = local_1,
         'and back again';
end $$;

-- Rooms and spacing save in one step, and the database checks the ranges.
do $$
declare
  ev uuid := '10000000-0000-0000-0000-0000000000d1';
  v0 bigint := (select room_schedule_version from public.events where id = '10000000-0000-0000-0000-0000000000d1');
  ok boolean := false;
begin
  assert public.save_rooms(ev, null, v0, 'A new group every 25 minutes', 25, 10) = v0 + 1, 'spacing saves as one version step';
  assert (select room_interval_minutes = 25 and room_passing_minutes = 10 from public.events where id = ev), 'with both numbers';
  begin
    perform public.save_rooms(ev, null, null, null, 2, null);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'a new group every 2 minutes is refused';
  ok := false;
  begin
    perform public.save_rooms(ev, null, null, null, null, 90);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, '90 minutes of walking is refused';
  ok := false;
  begin
    perform public.save_rooms(ev, jsonb_build_array(jsonb_build_object('name', 'Long room', 'on_path', true, 'minutes', 0)));
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'a room on the path takes 1 to 240 minutes';
  ok := false;
  begin
    perform public.save_room_schedule(ev, now(), 20, 61, '[]');
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'the schedule checks the walking time too';
  perform public.save_rooms(ev, null, null, 'Back to every 20 minutes', 20, 5);
end $$;
reset role;

-- On the day: in a room now, didn't come, and the hand-off.
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$
declare
  stage uuid := (select id from public.rooms where event_id = '10000000-0000-0000-0000-0000000000d1' and name = 'Main Stage');
  warm  uuid := (select id from public.rooms where event_id = '10000000-0000-0000-0000-0000000000d1' and name = 'Warm-up');
begin
  perform public.group_mark('40000000-0000-0000-0000-0000000000d2', null, 'no_show', true);
  assert exists (select 1 from public.group_checkins where band_id = '40000000-0000-0000-0000-0000000000d2' and kind = 'no_show'),
         'the team marks a group that didn''t come';
  perform public.group_mark('40000000-0000-0000-0000-0000000000d2', warm, 'in', true);
  assert not exists (select 1 from public.group_checkins where band_id = '40000000-0000-0000-0000-0000000000d2' and kind = 'no_show'),
         'marking it in a room clears "didn''t come"';
  perform public.group_room_handoff(warm, '40000000-0000-0000-0000-0000000000d2', '40000000-0000-0000-0000-0000000000d1');
  assert exists (select 1 from public.group_checkins where band_id = '40000000-0000-0000-0000-0000000000d2' and room_id = warm and kind = 'done')
     and exists (select 1 from public.group_checkins where band_id = '40000000-0000-0000-0000-0000000000d1' and room_id = warm and kind = 'in'),
         '"done, next group is in" marks both';
  -- Done keeps the mark that it went in (20270131000000), so Undo puts it back with its first time.
  assert exists (select 1 from public.group_checkins where band_id = '40000000-0000-0000-0000-0000000000d2' and room_id = warm and kind = 'in'),
         'done in a room keeps when it went in';
  perform public.group_mark('40000000-0000-0000-0000-0000000000d2', warm, 'done', false);
  assert exists (select 1 from public.group_checkins where band_id = '40000000-0000-0000-0000-0000000000d2' and room_id = warm and kind = 'in')
     and not exists (select 1 from public.group_checkins where band_id = '40000000-0000-0000-0000-0000000000d2' and room_id = warm and kind = 'done'),
         'undoing done leaves the group in the room';
  perform public.group_mark('40000000-0000-0000-0000-0000000000d2', warm, 'done', true);
  begin
    perform public.group_mark('40000000-0000-0000-0000-0000000000d1', warm, 'no_show', true);
    raise exception 'FAIL: "didn''t come" for one room';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    perform public.room_door_link_new(stage);
    raise exception 'FAIL: a lead made a door link';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000005","email":"band@example.com"}';
do $$ begin
  begin
    perform public.group_mark('40000000-0000-0000-0000-0000000000d1', null, 'done', true);
    raise exception 'FAIL: a director marked their own group';
  exception when insufficient_privilege then null;
  end;
end $$;

-- A door link: one room, no sign-in, until it's turned off.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
select set_config('test.door', public.room_door_link_new(
  (select id from public.rooms where event_id = '10000000-0000-0000-0000-0000000000d1' and name = 'Sight-reading')), false);
reset role;
set role anon;
do $$
declare
  tok   text := current_setting('test.door');
  door  jsonb := public.room_door(current_setting('test.door'));
  sight uuid := (select id from public.rooms where event_id = '10000000-0000-0000-0000-0000000000d1' and name = 'Sight-reading');
  stage uuid := (select id from public.rooms where event_id = '10000000-0000-0000-0000-0000000000d1' and name = 'Main Stage');
begin
  assert door -> 'room' ->> 'name' = 'Sight-reading', 'a door link opens its room without signing in';
  assert jsonb_array_length(door -> 'groups') = 2, 'with every group that has a time there';
  assert not (door::text ilike '%example.com%') and not (door::text ilike '%Bo Band%') and not (door::text ilike '%actor%'),
         'and no one''s email, name, or who marked what';
  assert public.room_door('not-a-real-token-not-a-real-token-not-a-real') is null, 'a wrong link opens nothing';
  perform public.room_door_handoff(tok, null, '40000000-0000-0000-0000-0000000000d1');
  assert exists (select 1 from public.public_room_live('spring-choir') where band_id = '40000000-0000-0000-0000-0000000000d1'
                  and room_id = sight and kind = 'in'), 'the door marks a group in its room';
  begin
    perform public.room_door_mark(tok, '40000000-0000-0000-0000-0000000000d1', 'no_show', true);
    raise exception 'FAIL: the door marked "didn''t come"';
  exception when sqlstate 'P0001' then null;
  end;
  -- Its own room only: the stage id is never accepted, the room comes from the link.
  assert not exists (select 1 from public.public_room_live('spring-choir') where room_id = stage and kind = 'in'),
         'a door link can''t mark another room';
end $$;
-- Families' live view has only "in a room" and "done there", never arrived or didn't come.
do $$ begin
  assert not exists (select 1 from public.public_room_live('spring-choir') where room_id is null or kind not in ('in', 'done')),
         'the live view shows only in and done marks in rooms';
end $$;
-- A withdrawn group leaves the door, the posted schedule, and the live view, and the door can't mark it.
reset role;
update public.bands set scratched_at = now() where id = '40000000-0000-0000-0000-0000000000d1';
set role anon;
do $$
declare
  tok text := current_setting('test.door');
  ok  boolean := false;
begin
  assert not (public.room_door(tok)::text like '%40000000-0000-0000-0000-0000000000d1%'), 'a withdrawn group isn''t on the door''s list';
  assert not exists (select 1 from public.public_room_schedule('spring-choir') where band_id = '40000000-0000-0000-0000-0000000000d1'),
         'or the posted schedule';
  assert not exists (select 1 from public.public_room_live('spring-choir') where band_id = '40000000-0000-0000-0000-0000000000d1'),
         'or the live view';
  begin
    perform public.room_door_mark(tok, '40000000-0000-0000-0000-0000000000d1', 'done', true);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'the door can''t mark a withdrawn group';
end $$;
reset role;
update public.bands set scratched_at = null where id = '40000000-0000-0000-0000-0000000000d1';
-- A door link stops working at the end of the day after the festival's last day.
do $$
declare
  ev    uuid := '10000000-0000-0000-0000-0000000000d1';
  s0    date := (select starts_on from public.events where id = '10000000-0000-0000-0000-0000000000d1');
  today date := (now() at time zone (select timezone from public.events where id = '10000000-0000-0000-0000-0000000000d1'))::date;
begin
  update public.events set starts_on = today - 2, ends_on = today - 1 where id = ev;
  assert public.room_door(current_setting('test.door')) is not null, 'a door link works the day after the festival';
  update public.events set starts_on = today - 3, ends_on = today - 2 where id = ev;
  assert public.room_door(current_setting('test.door')) is null, 'and not the day after that';
  update public.events set starts_on = s0, ends_on = s0 + 1 where id = ev;
  assert public.room_door(current_setting('test.door')) is not null, 'back on its dates, it works again';
end $$;
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  perform public.room_door_link_off((select id from public.rooms where event_id = '10000000-0000-0000-0000-0000000000d1' and name = 'Sight-reading'));
end $$;
reset role;
set role anon;
do $$ begin
  assert public.room_door(current_setting('test.door')) is null, 'a turned-off link opens nothing';
  begin
    perform public.room_door_mark(current_setting('test.door'), '40000000-0000-0000-0000-0000000000d1', 'done', true);
    raise exception 'FAIL: a turned-off door link marked a group';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.room_door_links;
    raise exception 'FAIL: the public read door links';
  exception when insufficient_privilege then null;
  end;
  assert (select count(*) from public.public_room_live('spring-choir')) > 0, 'families see the team''s marks once posted';
end $$;
reset role;
update public.events set performance_order_published = false where id = '10000000-0000-0000-0000-0000000000d1';
set role anon;
do $$ begin
  assert (select count(*) from public.public_room_live('spring-choir')) = 0, 'and nothing before the schedule is posted';
end $$;
reset role;
-- A director reads their group's marks only while the festival is published.
update public.events set status = 'draft' where id = '10000000-0000-0000-0000-0000000000d1';
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000005","email":"band@example.com"}';
do $$ begin
  assert (select count(*) from public.group_checkins) = 0, 'a director reads no marks on an unpublished festival';
end $$;
reset role;
update public.events set status = 'published', performance_order_published = true where id = '10000000-0000-0000-0000-0000000000d1';

-- Registration: no classifications, fewer answers, when a group can come, and a group limit.
update public.events set classifications = '{}', max_groups = 3 where id = '10000000-0000-0000-0000-0000000000d1';
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$
declare ok boolean := false;
begin
  insert into public.bands (id, event_id, director_user_id, school_name, band_name, contact_email, head_director_email,
                            student_count, available_day, earliest_start)
  values ('40000000-0000-0000-0000-0000000000d3', '10000000-0000-0000-0000-0000000000d1', auth.uid(), 'East MS', 'Treble Choir',
          'stranger@example.com', 'stranger@example.com', 30,
          (select starts_on from public.events where id = '10000000-0000-0000-0000-0000000000d1'), '09:00');
  assert exists (select 1 from public.bands where id = '40000000-0000-0000-0000-0000000000d3'),
         'a festival with no classifications takes a group with only the short form';
  assert public.group_event_full('10000000-0000-0000-0000-0000000000d1'), 'three of three: the festival is full';
  begin
    insert into public.bands (event_id, director_user_id, school_name, band_name, contact_email, head_director_email, student_count)
    values ('10000000-0000-0000-0000-0000000000d1', auth.uid(), 'North MS', 'Choir', 's@example.com', 's@example.com', 20);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'a full festival takes no more groups';
  ok := false;
  begin
    update public.bands set available_day = current_date + 60 where id = '40000000-0000-0000-0000-0000000000d3';
  exception when check_violation then ok := true;
  end;
  assert ok, 'a group can only pick one of the festival''s days';
  ok := false;
  begin
    update public.bands set earliest_start = '11:00', latest_finish = '10:00' where id = '40000000-0000-0000-0000-0000000000d3';
  exception when check_violation then ok := true;
  end;
  assert ok, 'the earliest start comes before the latest finish';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    update public.events set max_groups = 2 where id = '10000000-0000-0000-0000-0000000000d1';
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'the group limit can''t drop below the groups already registered';
end $$;
reset role;
do $$
declare ok boolean := false;
begin
  begin
    insert into public.bands (event_id, director_user_id, school_name, band_name, classification, contact_email, head_director_email,
                              student_count)
    values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000006', 'X HS', 'Band',
            (select classifications[1] from public.events where id = '10000000-0000-0000-0000-00000000000a'),
            's@example.com', 's@example.com', 20);
  exception when check_violation then ok := true;
  end;
  assert ok, 'a band contest still needs the school address, head director, phone, and chaperones';
end $$;

-- Publishing a festival needs a room; copying last year's festival brings its rooms, not its groups or team.
insert into public.events (id, organization_id, name, slug, status, event_type, starts_on, ends_on, window_start, window_end,
                           band_registration_deadline, venue_address)
values ('10000000-0000-0000-0000-0000000000d4',
        (select organization_id from public.events where id = '10000000-0000-0000-0000-0000000000d1'),
        'Spring Choir Festival 2', 'spring-choir-2', 'draft', 'group_event', current_date + 40, current_date + 40,
        now() + interval '40 days', now() + interval '40 days 8 hours', current_date + 30, '1 School Rd');
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare ok boolean := false; res jsonb;
begin
  begin
    update public.events set status = 'published' where id = '10000000-0000-0000-0000-0000000000d4';
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'a festival with no rooms can''t be published';
  ok := false;
  begin
    perform public.copy_group_event_setup('10000000-0000-0000-0000-0000000000d1', '10000000-0000-0000-0000-0000000000d4');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'dup: the old festival copy can''t be called by anyone signed in (Duplicate event replaced it)';
end $$;
-- The shared copy body still works for the server (it runs as the host's claims).
reset role;
do $$
declare ok boolean := false; res jsonb;
begin
  res := public.copy_group_event_setup('10000000-0000-0000-0000-0000000000d1', '10000000-0000-0000-0000-0000000000d4');
  assert (res ->> 'rooms')::int = 3, 'copying brings the rooms';
  assert (select count(*) from public.rooms where event_id = '10000000-0000-0000-0000-0000000000d4' and path_order is not null) = 3,
         'in their order';
  assert not exists (select 1 from public.bands where event_id = '10000000-0000-0000-0000-0000000000d4')
     and not exists (select 1 from public.event_staff where event_id = '10000000-0000-0000-0000-0000000000d4')
     and not exists (select 1 from public.group_order where event_id = '10000000-0000-0000-0000-0000000000d4'),
         'but not its groups, team, or order';
  ok := false;
  begin
    perform public.copy_group_event_setup('10000000-0000-0000-0000-0000000000d1', '10000000-0000-0000-0000-0000000000d4');
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'a festival that''s set up can''t be copied into';
end $$;
set role authenticated;
do $$
begin
  update public.events set status = 'published' where id = '10000000-0000-0000-0000-0000000000d4';
  assert (select status from public.events where id = '10000000-0000-0000-0000-0000000000d4') = 'published',
         'with rooms and a deadline, it publishes';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$ begin
  begin
    perform public.copy_group_event_setup('10000000-0000-0000-0000-0000000000d1', '10000000-0000-0000-0000-0000000000d4');
    raise exception 'FAIL: a lead copied a festival';
  exception when insufficient_privilege then null;
  end;
  assert (select count(*) from public.room_schedule_changes) = 0, 'a lead doesn''t read the change log';
end $$;
reset role;
delete from public.events where id = '10000000-0000-0000-0000-0000000000d4';
-- Schedule emails (20270130000000): a send list from each group's own addresses, hosts only, once posted.
update public.events set status = 'published', performance_order_published = false where id = '10000000-0000-0000-0000-0000000000d1';
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare
  ok boolean := false;
  b  uuid;
begin
  begin
    perform public.queue_room_schedule_emails('10000000-0000-0000-0000-0000000000d1', 'posted',
      array['40000000-0000-0000-0000-0000000000d1', '40000000-0000-0000-0000-0000000000d2']::uuid[]);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'nobody is emailed their times before the schedule is posted';
end $$;
-- Posting flips the posted flag and queues every director's email in one step.
do $$
declare
  ev  uuid := '10000000-0000-0000-0000-0000000000d1';
  ok  boolean := false;
  res jsonb;
begin
  begin
    perform public.post_room_schedule(ev, -1);
  exception when sqlstate 'FC409' then ok := true;
  end;
  assert ok and not (select performance_order_published from public.events where id = ev),
         'posting from a page that loaded an older version is refused, and nothing is posted';
  res := public.post_room_schedule(ev, (select room_schedule_version from public.events where id = ev));
  assert (res ->> 'posted')::boolean and (select performance_order_published from public.events where id = ev),
         'a host posts the schedule';
  assert (select count(*) from public.room_schedule_emails where batch = (res ->> 'batch')::uuid and kind = 'posted') > 0,
         'and every director''s email is on the send list in the same step';
  assert not (public.post_room_schedule(ev, null) ->> 'posted')::boolean, 'posting twice queues nothing more';
  assert public.retry_room_schedule_emails(ev, null) = 0, 'nothing to send again yet, across every list';
end $$;
reset role;
update public.events set performance_order_published = false where id = '10000000-0000-0000-0000-0000000000d1';
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$ begin
  begin
    perform public.post_room_schedule('10000000-0000-0000-0000-0000000000d1', null);
    raise exception 'FAIL: a lead posted the schedule';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
reset role;
set role anon;
do $$ begin
  begin
    perform public.post_room_schedule('10000000-0000-0000-0000-0000000000d1', null);
    raise exception 'FAIL: the public posted the schedule';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
reset role;
update public.events set performance_order_published = true where id = '10000000-0000-0000-0000-0000000000d1';
set role authenticated;
do $$
declare
  b uuid;
begin
  b := public.queue_room_schedule_emails('10000000-0000-0000-0000-0000000000d1', 'changed',
    array['40000000-0000-0000-0000-0000000000d1', '40000000-0000-0000-0000-0000000000d2', '40000000-0000-0000-0000-0000000000a1']::uuid[],
    '{"40000000-0000-0000-0000-0000000000d2": "Main Stage 9:10 AM (was 9:00 AM)"}');
  assert b is not null, 'a host queues the emails';
  assert (select count(*) from public.room_schedule_emails where batch = b) = 3,
         'each group''s head director and contact, once each, and only groups at this festival';
  assert (select greet_name from public.room_schedule_emails where batch = b and to_email = 'director@example.com') = 'Dee',
         'greeting the head director by first name';
  assert (select greet_name from public.room_schedule_emails where batch = b and to_email = 'w@example.com') is null,
         'and nobody by a name that isn''t theirs';
  assert (select what_changed from public.room_schedule_emails where batch = b and to_email = 'w@example.com') = 'Main Stage 9:10 AM (was 9:00 AM)',
         'with what changed for that group';
  assert public.retry_room_schedule_emails('10000000-0000-0000-0000-0000000000d1', b) = 0, 'nothing to send again yet';
  begin
    insert into public.room_schedule_emails (event_id, batch, kind, band_id, to_email)
    values ('10000000-0000-0000-0000-0000000000d1', b, 'posted', '40000000-0000-0000-0000-0000000000d1', 'anyone@example.com');
    raise exception 'FAIL: a host wrote the send list directly';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$ begin
  assert (select count(*) from public.room_schedule_emails) = 0, 'a lead doesn''t read the send list';
  begin
    perform public.queue_room_schedule_emails('10000000-0000-0000-0000-0000000000d1', 'posted', array['40000000-0000-0000-0000-0000000000d1']::uuid[]);
    raise exception 'FAIL: a lead emailed directors';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000005","email":"band@example.com"}';
do $$ begin
  assert (select count(*) from public.room_schedule_emails) = 0, 'a director doesn''t read the send list';
  begin
    perform public.retry_room_schedule_emails('10000000-0000-0000-0000-0000000000d1', gen_random_uuid());
    raise exception 'FAIL: a director re-sent schedule emails';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set role anon;
do $$ begin
  begin
    perform 1 from public.room_schedule_emails;
    raise exception 'FAIL: the public read the send list';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
delete from public.events where id = '10000000-0000-0000-0000-0000000000d1';

-- A FieldCommand admin invites a new host; they can then set up one organization.
reset role;
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-000000000006') on conflict do nothing;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  perform public.admin_invite_host(' NewLead@Example.com ');
  assert (select count(*) from public.host_invitations where email = 'newlead@example.com' and used_at is null) = 1,
         'an admin invites a host (email tidied)';
  assert exists (select 1 from public.admin_log where action = 'invite_host'), 'the invitation is logged';
  begin
    perform public.admin_invite_host('not-an-email');
    raise exception 'FAIL: invited a host with a bad email';
  exception when sqlstate 'P0001' then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000007","email":"newlead@example.com"}';
do $$ begin
  assert public.has_host_invitation(), 'the invited person sees their invitation';
  perform public.create_organization('Newlead Boosters', 'newlead-boosters');
  assert not public.has_host_invitation(), 'and it''s used up';
end $$;
reset role;
do $$ begin
  assert (select used_at is not null and organization_id = (select id from public.organizations where slug = 'newlead-boosters')
            from public.host_invitations where email = 'newlead@example.com'),
         'the invitation records the organization it created';
end $$;
delete from public.organizations where slug = 'newlead-boosters';

-- Volunteer records are deleted 10 days after the event (companions too); shift totals stay.
reset role;
insert into public.events (id, organization_id, name, slug, status, starts_on, ends_on, window_start, window_end, venue_address)
values
  ('10000000-0000-0000-0000-0000000000e1', :'org_id', 'Long Ago Fair', 'long-ago', 'published',
   current_date - 12, current_date - 12, now() - interval '12 days', now() - interval '12 days' + interval '5 hours', '1 Old Rd'),
  ('10000000-0000-0000-0000-0000000000e2', :'org_id', 'Last Week Fair', 'last-week', 'published',
   current_date - 9, current_date - 9, now() - interval '9 days', now() - interval '9 days' + interval '5 hours', '2 Old Rd');
insert into public.stations (id, event_id, name, station_type)
values ('20000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-0000000000e1', 'Tickets', 'passive');
insert into public.shifts (id, station_id, title, starts_at, ends_at, max_capacity, registered_count)
values ('30000000-0000-0000-0000-0000000000e1', '20000000-0000-0000-0000-0000000000e1', 'Morning',
        now() - interval '12 days', now() - interval '12 days' + interval '2 hours', 5, 2);
insert into public.volunteers (id, event_id, full_name, email, phone)
values ('50000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-0000000000e1', 'Old Volunteer', 'old@example.com', '+15125550101'),
       ('50000000-0000-0000-0000-0000000000e3', '10000000-0000-0000-0000-0000000000e2', 'Recent Volunteer', 'recent@example.com', '+15125550103');
insert into public.volunteers (id, event_id, full_name, email, phone, contact_id)
values ('50000000-0000-0000-0000-0000000000e2', '10000000-0000-0000-0000-0000000000e1', 'Kid V.', 'old+kid@example.com', '+15125550101',
        '50000000-0000-0000-0000-0000000000e1');
insert into public.volunteer_assignments (shift_id, volunteer_id)
values ('30000000-0000-0000-0000-0000000000e1', '50000000-0000-0000-0000-0000000000e1'),
       ('30000000-0000-0000-0000-0000000000e1', '50000000-0000-0000-0000-0000000000e2');
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  begin
    perform public.purge_volunteers();
    raise exception 'FAIL: a browser ran the volunteer clean-up';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set role service_role;
do $$ begin
  assert public.purge_volunteers() = 2, 'an event over 10 days ago loses its volunteer and their under-18 helper';
end $$;
reset role;
do $$ begin
  assert not exists (select 1 from public.volunteers where event_id = '10000000-0000-0000-0000-0000000000e1'), 'no names, emails or phones left';
  assert not exists (select 1 from public.volunteer_assignments where shift_id = '30000000-0000-0000-0000-0000000000e1'), 'nor their sign-ups';
  assert (select registered_count from public.shifts where id = '30000000-0000-0000-0000-0000000000e1') = 2, 'the shift total stays';
  assert exists (select 1 from public.volunteers where id = '50000000-0000-0000-0000-0000000000e3'), 'an event 9 days ago keeps its volunteers';
  assert exists (select 1 from public.volunteers where event_id = '10000000-0000-0000-0000-00000000000a'), 'upcoming events keep theirs';
end $$;
delete from public.events where id in ('10000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-0000000000e2');

-- Admin CRM: the pilot pipeline moves itself along; notes, the email log and
-- sign-ins are for FieldCommand admins only.
reset role;
delete from public.platform_admins;
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-000000000006');
insert into public.pilot_requests (id, name, email, organization)
values ('60000000-0000-0000-0000-0000000000c1', 'Pia Pipeline', 'pia@example.com', 'Pipeline HS');
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000c1', 'pia@example.com', '{"full_name":"Pia Pipeline"}');
insert into auth.audit_log_entries (payload, created_at) values
  ('{"actor_id":"00000000-0000-0000-0000-0000000000c1","action":"login"}', now() - interval '1 hour'),
  ('{"actor_id":"00000000-0000-0000-0000-0000000000c1","action":"token_refreshed"}', now()),
  ('{"actor_id":"00000000-0000-0000-0000-000000000001","action":"login"}', now());
insert into public.email_log (to_email, subject, status, created_at) values
  ('pia@example.com', 'Old note to a host', 'sent', now() - interval '20 days'),
  ('volunteer-only@example.com', 'Old volunteer email', 'sent', now() - interval '20 days'),
  ('volunteer-only@example.com', 'Recent volunteer email', 'sent', now() - interval '2 days'),
  ('pia@example.com', 'Ancient', 'failed', now() - interval '200 days');

set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  assert (select count(*) from public.email_log) = 0, 'a host can''t read the email log';
  assert (select count(*) from public.admin_notes) = 0, 'or admin notes';
  begin
    insert into public.admin_notes (organization_id, body, author_id)
    values ((select id from public.organizations limit 1), 'sneaky', auth.uid());
    raise exception 'FAIL: a host wrote an admin note';
  exception when insufficient_privilege then null;
  end;
  begin
    perform * from public.admin_sign_ins();
    raise exception 'FAIL: a host listed everyone''s sign-ins';
  exception when insufficient_privilege then null;
  end;
  begin
    perform * from public.admin_auth_history('00000000-0000-0000-0000-0000000000c1');
    raise exception 'FAIL: a host read someone''s sign-in history';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.purge_admin_records();
    raise exception 'FAIL: a browser ran the admin clean-up';
  exception when insufficient_privilege then null;
  end;
end $$;
set role anon;
do $$ begin
  begin
    perform 1 from public.admin_notes;
    raise exception 'FAIL: anon read admin notes';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.email_log;
    raise exception 'FAIL: anon read the email log';
  exception when insufficient_privilege then null;
  end;
end $$;

set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  assert (select count(*) from public.email_log) = 4, 'an admin reads the email log';
  assert (select count(*) from public.admin_auth_history('00000000-0000-0000-0000-0000000000c1')) = 1,
         'an admin sees one person''s sign-ins, without session refreshes';
  assert exists (select 1 from public.admin_sign_ins() where user_id = '00000000-0000-0000-0000-0000000000c1'),
         'and everyone''s account dates';
  insert into public.admin_notes (pilot_request_id, body, follow_up_on)
  values ('60000000-0000-0000-0000-0000000000c1', 'Call after spring break', current_date + 7);
  assert (select author_id from public.admin_notes where body = 'Call after spring break') = auth.uid(), 'notes are signed by their admin';
  begin
    insert into public.admin_notes (pilot_request_id, body, author_id)
    values ('60000000-0000-0000-0000-0000000000c1', 'Pretending', '00000000-0000-0000-0000-000000000001');
    raise exception 'FAIL: an admin wrote a note in someone else''s name';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.admin_notes (body) values ('About nobody');
    raise exception 'FAIL: a note about nothing';
  exception when check_violation then null;
  end;
  update public.admin_notes set done_at = now(), done_by = auth.uid() where body = 'Call after spring break';
  assert (select done_at is not null from public.admin_notes where body = 'Call after spring break'), 'an admin marks a follow-up done';
  begin
    update public.admin_notes set author_id = '00000000-0000-0000-0000-000000000001';
    raise exception 'FAIL: changed who wrote a note';
  exception when insufficient_privilege then null;
  end;

  update public.pilot_requests set status = 'contacted' where id = '60000000-0000-0000-0000-0000000000c1';
  perform public.admin_invite_host('pia@example.com', '60000000-0000-0000-0000-0000000000c1');
  assert (select status from public.pilot_requests where id = '60000000-0000-0000-0000-0000000000c1') = 'invited',
         'inviting the host moves the request to "invited"';
  begin
    update public.pilot_requests set status = 'accepted' where id = '60000000-0000-0000-0000-0000000000c1';
    raise exception 'FAIL: an unknown stage';
  exception when check_violation then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","email":"pia@example.com"}';
do $$ begin
  perform public.create_organization('Pipeline Boosters', 'pipeline-boosters');
end $$;
reset role;
do $$ begin
  assert (select status = 'set_up' and organization_id = (select id from public.organizations where slug = 'pipeline-boosters')
            from public.pilot_requests where id = '60000000-0000-0000-0000-0000000000c1'),
         'setting up the organization moves the request to "set up" and links it';
  assert (select subscription_status = 'comped' and free_until = date '2027-06-30'
            from public.organizations where slug = 'pipeline-boosters'),
         'an invited host''s new account starts on the free pilot, through the school pilot''s end (20270213000000_pilot_dates.sql)';
end $$;
insert into public.events (id, organization_id, name, slug, starts_on, ends_on, window_start, window_end, venue_address)
values ('10000000-0000-0000-0000-0000000000c1', (select id from public.organizations where slug = 'pipeline-boosters'),
        'Pipeline Contest', 'pipeline-contest', current_date + 30, current_date + 30, now() + interval '30 days',
        now() + interval '30 days 5 hours', '1 Pipe Rd');
update public.events set status = 'published' where id = '10000000-0000-0000-0000-0000000000c1';
do $$ begin
  assert (select status from public.pilot_requests where id = '60000000-0000-0000-0000-0000000000c1') = 'active',
         'publishing their first event makes the pilot "active"';
end $$;
set role service_role;
do $$ begin
  assert public.purge_admin_records() = 2, 'old emails to people without an account, and anything past 180 days, are removed';
end $$;
reset role;
do $$ begin
  assert exists (select 1 from public.email_log where subject = 'Old note to a host'), 'a host''s 20-day-old email stays';
  assert exists (select 1 from public.email_log where subject = 'Recent volunteer email'), 'a recent volunteer email stays';
end $$;
delete from public.organizations where slug = 'pipeline-boosters';
delete from public.pilot_requests where id = '60000000-0000-0000-0000-0000000000c1';
delete from public.email_log;
delete from public.platform_admins;

-- Admin email templates: FieldCommand admins only.
reset role;
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-000000000006');
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  insert into public.email_templates (name, subject, body) values ('Welcome', 'Welcome, {{first_name}}', 'Hi {{first_name}}!');
  assert (select created_by from public.email_templates where name = 'Welcome') = auth.uid(), 'templates are signed by their admin';
  update public.email_templates set body = 'Hello {{first_name}}!', updated_at = now() where name = 'Welcome';
  assert (select body from public.email_templates where name = 'Welcome') = 'Hello {{first_name}}!', 'an admin edits a template';
  begin
    insert into public.email_templates (name, subject, body, created_by) values ('Fake', 'x', 'y', '00000000-0000-0000-0000-000000000001');
    raise exception 'FAIL: a template in someone else''s name';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  assert (select count(*) from public.email_templates) = 0, 'a host can''t read email templates';
  begin
    insert into public.email_templates (name, subject, body, created_by) values ('Mine', 'x', 'y', auth.uid());
    raise exception 'FAIL: a host saved an email template';
  exception when insufficient_privilege then null;
  end;
  update public.email_templates set body = 'hacked';
  delete from public.email_templates;
end $$;
set role anon;
do $$ begin
  begin
    perform 1 from public.email_templates;
    raise exception 'FAIL: anon read email templates';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$ begin
  assert (select body from public.email_templates where name = 'Welcome') = 'Hello {{first_name}}!', 'a host can''t change or delete templates';
end $$;
delete from public.email_templates;
delete from public.platform_admins;

-- The database's messages use the company name, and the rules behind them are unchanged.
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$
declare msg text;
begin
  begin
    perform public.create_organization('Name Check Boosters', 'name-check-boosters');
    raise exception 'FAIL: created an organization without an invitation';
  exception when insufficient_privilege then
    get stacked diagnostics msg = message_text;
  end;
  assert msg like '%Field Command Events%', 'the invitation message says Field Command Events';
  begin
    perform * from public.admin_sign_ins();
    raise exception 'FAIL: a non-admin listed sign-ins';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Company banners: admins write them; signed-in people read live ones;
-- visitors only live public ones; people close their own (not urgent ones).
reset role;
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-000000000006');
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  insert into public.site_banners (title, audience, host_filter) values ('Hosts: new feature', 'hosts', 'pilot');
  insert into public.site_banners (title, audience) values ('Pilot spots filling up', 'public');
  insert into public.site_banners (title, audience, tone) values ('Outage tonight', 'hosts', 'urgent');
  insert into public.site_banners (title, audience, starts_at) values ('Next month', 'hosts', now() + interval '30 days');
  -- Aimed at free teacher accounts, or at everyone but them.
  insert into public.site_banners (title, audience, host_filter, starts_at) values ('Teachers only', 'hosts', 'teacher', now() + interval '30 days');
  insert into public.site_banners (title, audience, host_filter, starts_at) values ('Schools only', 'hosts', 'schools', now() + interval '30 days');
  begin
    insert into public.site_banners (title, audience, host_filter) values ('Bad filter', 'hosts', 'everyone');
    raise exception 'FAIL: a banner with an unknown host filter';
  exception when check_violation then null;
  end;
  assert (select created_by from public.site_banners where title = 'Outage tonight') = auth.uid(), 'banners are signed by their admin';
  begin
    insert into public.site_banners (title, audience, created_by) values ('Fake', 'public', '00000000-0000-0000-0000-000000000001');
    raise exception 'FAIL: a banner in someone else''s name';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.site_banners (title, audience, link_url) values ('Bad link', 'public', 'javascript:alert(1)');
    raise exception 'FAIL: a banner with a javascript: link';
  exception when check_violation then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  assert (select count(*) from public.site_banners) = 3, 'a signed-in person reads the live banners, not scheduled ones';
  begin
    insert into public.site_banners (title, audience, created_by) values ('Mine', 'public', auth.uid());
    raise exception 'FAIL: a host posted a company banner';
  exception when insufficient_privilege then null;
  end;
  update public.site_banners set title = 'hacked';
  delete from public.site_banners;
  insert into public.site_banner_dismissals (banner_id) select id from public.site_banners where title = 'Hosts: new feature';
  assert (select count(*) from public.site_banner_dismissals) = 1, 'a host closes a banner for themselves';
  begin
    insert into public.site_banner_dismissals (banner_id) select id from public.site_banners where title = 'Outage tonight';
    raise exception 'FAIL: closed an urgent banner';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.site_banner_dismissals (banner_id, user_id)
    select id, '00000000-0000-0000-0000-000000000002' from public.site_banners where title = 'Pilot spots filling up';
    raise exception 'FAIL: closed a banner for someone else';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
do $$ begin
  assert (select count(*) from public.site_banner_dismissals) = 0, 'people only see their own dismissals';
end $$;
set role anon;
do $$ begin
  assert (select count(*) from public.site_banners) = 1, 'visitors only see live public banners';
  assert (select title from public.site_banners) = 'Pilot spots filling up', 'the public one';
  begin
    insert into public.site_banner_dismissals (banner_id) select id from public.site_banners;
    raise exception 'FAIL: anon wrote a dismissal';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.site_banners where title = 'hacked') = 0 and (select count(*) from public.site_banners) = 6,
         'a host can''t change or delete banners';
end $$;
delete from public.site_banners;
delete from public.platform_admins;

-- Event banners: hosts and Volunteer Leads post; they can end them early
-- (Volunteer Leads only their own kind); nothing else about a sent one changes.
reset role;
insert into public.event_staff (event_id, user_id, role) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000002', 'volunteer_director'),
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000003', 'section_lead')
on conflict do nothing;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  insert into public.announcements (event_id, sender_id, audiences, priority, body, ends_at)
  values ('10000000-0000-0000-0000-00000000000a', auth.uid(), '{public,band_directors}', 'schedule', 'Band switch: Lakeview now at 2:15', now() + interval '2 hours');
  update public.announcements set ends_at = now() where body = 'Band switch: Lakeview now at 2:15';
  assert (select ends_at <= now() from public.announcements where body = 'Band switch: Lakeview now at 2:15'), 'a host ends a banner early';
  begin
    update public.announcements set body = 'changed' where body = 'Band switch: Lakeview now at 2:15';
    raise exception 'FAIL: changed what a sent banner says';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
do $$ begin
  insert into public.announcements (event_id, sender_id, audiences, priority, body)
  values ('10000000-0000-0000-0000-00000000000a', auth.uid(), '{volunteers,section_leads}', 'routine', 'Lunch is in the cafeteria');
  update public.announcements set ends_at = now() where body = 'Lunch is in the cafeteria';
  assert (select ends_at is not null from public.announcements where body = 'Lunch is in the cafeteria'), 'a Volunteer Lead ends their banner';
  update public.announcements set ends_at = now() + interval '1 day' where body = 'Band switch: Lakeview now at 2:15';
  begin
    insert into public.announcements (event_id, sender_id, audiences, priority, body)
    values ('10000000-0000-0000-0000-00000000000a', auth.uid(), '{public}', 'routine', 'To everyone');
    raise exception 'FAIL: a Volunteer Lead posted to the public';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$ begin
  begin
    insert into public.announcements (event_id, sender_id, audiences, priority, body)
    values ('10000000-0000-0000-0000-00000000000a', auth.uid(), '{volunteers}', 'routine', 'From a Section Lead');
    raise exception 'FAIL: a Section Lead posted a banner';
  exception when insufficient_privilege then null;
  end;
  update public.announcements set ends_at = now();
end $$;
reset role;
do $$ begin
  assert (select ends_at <= now() from public.announcements where body = 'Band switch: Lakeview now at 2:15'),
         'a Volunteer Lead can''t change the end of a host''s public banner';
  assert (select count(*) from public.announcements where body = 'Lunch is in the cafeteria' and ends_at is not null) = 1,
         'a Section Lead can''t end banners (the Volunteer Lead had already ended this one)';
end $$;
set role anon;
do $$ begin
  assert (select count(*) from public.announcements where body = 'Band switch: Lakeview now at 2:15') = 1, 'visitors read public banners';
  assert (select count(*) from public.announcements where body = 'Lunch is in the cafeteria') = 0, 'but not the team''s';
end $$;
reset role;
delete from public.announcements where event_id = '10000000-0000-0000-0000-00000000000a' and body in ('Band switch: Lakeview now at 2:15', 'Lunch is in the cafeteria');

-- School fairs: booths belong to fairs only; the host and Volunteer Leads
-- manage them; the event team checks partners in; the public list has no
-- contact details and only listed booths of published fairs.
reset role;
insert into public.events (id, organization_id, name, slug, status, event_type, starts_on, ends_on, window_start, window_end, venue_address)
values ('10000000-0000-0000-0000-0000000000f1', :'org_id', 'Cardinal Renaissance Fair', 'ren-fair', 'draft', 'fair',
        current_date + 10, current_date + 10, now() + interval '10 days', now() + interval '10 days 3 hours', '1 Cardinal Way');
insert into public.event_staff (event_id, user_id, role) values
  ('10000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-000000000003', 'section_lead');
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  insert into public.fair_booths (event_id, title, host_name, zone, contact_email)
  values ('10000000-0000-0000-0000-0000000000f1', 'Dunk Tank', 'Brightwater Wireless', 'Activity Stations', 'events@brightwater.example');
  insert into public.fair_booths (event_id, title, zone, show_publicly)
  values ('10000000-0000-0000-0000-0000000000f1', 'Supply closet', 'Back of house', false);
  begin
    insert into public.fair_booths (event_id, title) values ('10000000-0000-0000-0000-00000000000a', 'Not a fair');
    raise exception 'FAIL: a booth on a band contest';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    update public.fair_booths set arrived_at = now() where title = 'Dunk Tank';
    raise exception 'FAIL: set arrival directly instead of through check-in';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$ begin
  assert (select count(*) from public.fair_booths where event_id = '10000000-0000-0000-0000-0000000000f1') = 2, 'a Station Coordinator sees the booths';
  perform public.fair_booth_checkin((select id from public.fair_booths where title = 'Dunk Tank'), true);
  assert (select arrived_at is not null and arrived_by = auth.uid() from public.fair_booths where title = 'Dunk Tank'), 'and checks a partner in';
  begin
    insert into public.fair_booths (event_id, title) values ('10000000-0000-0000-0000-0000000000f1', 'Sneaky booth');
    raise exception 'FAIL: a Station Coordinator added a booth';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  assert (select count(*) from public.fair_booths) = 0, 'strangers can''t read booths (or partner contacts)';
  begin
    perform public.fair_booth_checkin((select id from public.fair_booths limit 1), false);
    raise exception 'FAIL: a stranger checked a partner in';
  exception when sqlstate 'P0001' or insufficient_privilege then null;
  end;
end $$;
set role anon;
do $$ begin
  assert (select count(*) from public.public_fair_booths('ren-fair')) = 0, 'a draft fair lists nothing';
  begin
    perform 1 from public.fair_booths;
    raise exception 'FAIL: anon read the booths table';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
update public.events set status = 'published' where id = '10000000-0000-0000-0000-0000000000f1';
set role anon;
do $$ begin
  assert (select count(*) from public.public_fair_booths('ren-fair')) = 1, 'the public sees listed booths only';
  assert (select host_name from public.public_fair_booths('ren-fair')) = 'Brightwater Wireless', 'with who hosts them';
end $$;
reset role;
do $$ begin
  begin
    update public.events set event_type = 'volunteer' where id = '10000000-0000-0000-0000-0000000000f1';
    raise exception 'FAIL: a fair with booths changed type';
  exception when sqlstate 'P0001' then null;
  end;
end $$;
-- Fair zones: the host (and Volunteer Leads) create, rename and delete them,
-- carrying booths along; Station Coordinators only read; strangers see none.
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  insert into public.fair_zones (event_id, name) values
    ('10000000-0000-0000-0000-0000000000f1', 'Activity Stations'),
    ('10000000-0000-0000-0000-0000000000f1', 'Game Zone');
  begin
    insert into public.fair_zones (event_id, name) values ('10000000-0000-0000-0000-00000000000a', 'Not a fair');
    raise exception 'FAIL: a zone on a band contest';
  exception when sqlstate 'P0001' then null;
  end;
  perform public.rename_fair_zone('10000000-0000-0000-0000-0000000000f1', 'Activity Stations', 'Activities');
  assert (select zone from public.fair_booths where title = 'Dunk Tank') = 'Activities', 'renaming a zone moves its booths';
  assert exists (select 1 from public.fair_zones where event_id = '10000000-0000-0000-0000-0000000000f1' and name = 'Activities'), 'and renames the zone';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$ begin
  assert (select count(*) from public.fair_zones where event_id = '10000000-0000-0000-0000-0000000000f1') = 2, 'a Station Coordinator sees the zones';
  begin
    insert into public.fair_zones (event_id, name) values ('10000000-0000-0000-0000-0000000000f1', 'Sneaky zone');
    raise exception 'FAIL: a Station Coordinator added a zone';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.rename_fair_zone('10000000-0000-0000-0000-0000000000f1', 'Game Zone', 'Mine');
    raise exception 'FAIL: a Station Coordinator renamed a zone';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.delete_fair_zone('10000000-0000-0000-0000-0000000000f1', 'Activities');
    raise exception 'FAIL: a Station Coordinator deleted a zone';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  assert (select count(*) from public.fair_zones) = 0, 'strangers can''t read zones';
  begin
    perform public.delete_fair_zone('10000000-0000-0000-0000-0000000000f1', 'Activities');
    raise exception 'FAIL: a stranger deleted a zone';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  perform public.delete_fair_zone('10000000-0000-0000-0000-0000000000f1', 'Activities');
  assert (select zone is null from public.fair_booths where title = 'Dunk Tank'), 'deleting a zone leaves its booths with no zone';
  assert not exists (select 1 from public.fair_zones where name = 'Activities'), 'and removes the zone';
end $$;
reset role;
delete from public.events where id = '10000000-0000-0000-0000-0000000000f1';

-- ---------------------------------------------------------------------------
-- Demo sample data: filled in by the server only, and taken back off with the
-- demo people
-- ---------------------------------------------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  begin
    perform public.demo_seed('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', null);
    raise exception 'FAIL: a browser filled an event with sample data';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.demo_samples;
    raise exception 'FAIL: a browser read the sample-data list';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

insert into public.events (id, organization_id, name, slug, status, starts_on, ends_on, window_start, window_end, venue_address, event_type)
select ('10000000-0000-0000-0000-0000000000d' || n)::uuid, e.organization_id, 'Demo ' || t, 'demo-sample-' || n, 'draft',
       current_date + 20, current_date + 20, now() + interval '20 days', now() + interval '20 days 6 hours', '1 Main St',
       t::public.event_type
  from public.events e,
       (values (1, 'band_contest'), (2, 'group_event'), (3, 'school_visit'), (4, 'fair'), (5, 'volunteer')) v(n, t)
 where e.id = '10000000-0000-0000-0000-00000000000a';

set role service_role;
do $$
declare
  owner constant uuid := '00000000-0000-0000-0000-000000000001';
  director constant uuid := 'd0000000-0000-0000-0000-000000000003';
  ev uuid;
  n int;
begin
  begin
    perform public.demo_seed(owner, '10000000-0000-0000-0000-0000000000d1', director);
    raise exception 'FAIL: sample data without demo mode on';
  exception when sqlstate 'P0001' then null;
  end;

  for n in 1..5 loop
    ev := ('10000000-0000-0000-0000-0000000000d' || n)::uuid;
    insert into public.demo_events (owner_id, event_id) values (owner, ev);
    perform public.demo_seed(owner, ev, director);
    perform public.demo_seed(owner, ev, director);  -- a second switch adds nothing
    assert (select count(*) from public.stations where event_id = ev) = 3, 'three sample stations';
    assert (select count(*) from public.volunteers where event_id = ev) = 14, 'a dozen volunteers plus two students';
    assert (select count(*) from public.volunteers where event_id = ev and minor and contact_id is not null) = 2,
           'the students are signed up by a parent';
    assert (select sum(registered_count) from public.shifts where event_id = ev)
         = (select count(*) from public.volunteer_assignments va join public.shifts s on s.id = va.shift_id where s.event_id = ev),
           'every sign-up is counted';
  end loop;

  assert (select count(*) from public.bands where event_id = '10000000-0000-0000-0000-0000000000d1') = 6, 'a band contest gets bands';
  assert (select count(*) from public.bands where event_id = '10000000-0000-0000-0000-0000000000d2') = 5, 'a group event gets groups';
  assert (select count(*) from public.rooms where event_id = '10000000-0000-0000-0000-0000000000d2') = 3, 'and rooms';
  assert (select count(*) from public.parent_registrations where event_id = '10000000-0000-0000-0000-0000000000d3') = 400,
         'a school visit gets 400 sample families';
  assert (select count(distinct parent_name) from public.parent_registrations where event_id = '10000000-0000-0000-0000-0000000000d3') = 400,
         'each with its own name';
  assert exists (select 1 from public.parent_registrations where event_id = '10000000-0000-0000-0000-0000000000d3'
                   and parent_name = 'Cleave Treanor' and email like '%@demo.fieldcommandevents.com'), 'the owner''s name is on the list, with a demo address';
  assert (select count(*) from public.parent_registrations where event_id = '10000000-0000-0000-0000-0000000000d3'
            and jsonb_array_length(children) > 1) between 100 and 200, 'some with more than one child';
  assert (select count(*) from public.parent_registrations where event_id = '10000000-0000-0000-0000-0000000000d3'
            and adult_count > 1) between 60 and 120, 'some bringing another adult';
  assert (select count(*) from public.parent_registration_adults where event_id = '10000000-0000-0000-0000-0000000000d3')
         = (select sum(adult_count) from public.parent_registrations where event_id = '10000000-0000-0000-0000-0000000000d3'),
         'each adult is a record';
  assert exists (select 1 from public.parent_registration_adults where event_id = '10000000-0000-0000-0000-0000000000d3'
                   and position = 0 and first_name = 'Cleave' and last_name = 'Treanor' and not name_needs_check),
         'Cleave Treanor is family 1, first and last name';
  assert (select count(*) from public.parent_registration_adults where event_id = '10000000-0000-0000-0000-0000000000d3'
            and name_needs_check) between 5 and 10, 'a few names to check';
  assert (select count(*) from public.fair_booths where event_id = '10000000-0000-0000-0000-0000000000d4') = 8, 'a fair gets booths';
  assert (select count(*) from public.fair_booths where event_id = '10000000-0000-0000-0000-0000000000d4' and host_name = 'Brightwater Wireless') = 1,
         'sample booths name made-up businesses only';
  assert not exists (select 1 from public.bands where event_id = '10000000-0000-0000-0000-0000000000d5'), 'a volunteer event gets no bands';
  assert not exists (
    select email from public.volunteers where email is not null and email not like '%@demo.fieldcommandevents.com'
       and event_id::text like '10000000-0000-0000-0000-0000000000d%'
    union all
    select email from public.parent_registrations where email not like '%@demo.fieldcommandevents.com'
       and event_id = '10000000-0000-0000-0000-0000000000d3'
  ), 'sample people are never emailed';

  -- The demo volunteer signs up for a sample job's shift, and leaving still clears it all.
  perform public.demo_join(owner, '10000000-0000-0000-0000-0000000000d5', 'd0000000-0000-0000-0000-000000000004');
  assert exists (select 1 from public.volunteers where email = 'vol-1@demo.fieldcommandevents.com'
                    and event_id = '10000000-0000-0000-0000-0000000000d5'), 'the demo volunteer joins a sample job';
  for n in 1..5 loop
    ev := ('10000000-0000-0000-0000-0000000000d' || n)::uuid;
    perform public.demo_leave(owner, ev);
    assert not exists (select 1 from public.stations where event_id = ev), 'sample stations are gone';
    assert not exists (select 1 from public.volunteers where event_id = ev), 'sample volunteers are gone';
    assert not exists (select 1 from public.bands where event_id = ev), 'sample bands are gone';
    assert not exists (select 1 from public.rooms where event_id = ev), 'sample rooms are gone';
    assert not exists (select 1 from public.parent_registrations where event_id = ev), 'sample parents are gone';
    assert not exists (select 1 from public.fair_booths where event_id = ev), 'sample booths are gone';
    assert not exists (select 1 from public.demo_samples where event_id = ev), 'nothing left on the list';
  end loop;
  assert not exists (select 1 from public.volunteers where email = 'vol-1@demo.fieldcommandevents.com'), 'the demo volunteer is gone too';
end $$;
reset role;
delete from public.events where id::text like '10000000-0000-0000-0000-0000000000d%';

-- Demo sample data for a conference: sample families booked into most of its
-- times (setting up sample times if it has none), never emailed, and gone
-- again with the demo people.
insert into public.events (id, organization_id, name, slug, status, event_type, timezone, starts_on, ends_on, window_start, window_end, venue_address)
select '10000000-0000-0000-0000-0000000000d6', e.organization_id, 'Demo Conferences', 'demo-sample-6', 'draft', 'conference', 'America/Chicago',
       current_date + 20, current_date + 20,
       ((current_date + 20) + time '15:00') at time zone 'America/Chicago',
       ((current_date + 20) + time '17:00') at time zone 'America/Chicago', ''
  from public.events e where e.id = '10000000-0000-0000-0000-00000000000a';
insert into public.demo_events (owner_id, event_id) values ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000d6');
set role service_role;
do $$
declare
  owner constant uuid := '00000000-0000-0000-0000-000000000001';
  ev    constant uuid := '10000000-0000-0000-0000-0000000000d6';
begin
  perform public.demo_seed(owner, ev, null);
  perform public.demo_seed(owner, ev, null);  -- a second switch adds nothing
  assert (select times_saved_at is not null from public.conference_settings where event_id = ev), 'sample meeting times are set up';
  assert (select count(*) from public.conference_bookings where event_id = ev) = 6,
         'two of every three 15-minute times are booked (6 of 8)';
  assert not exists (select 1 from public.stations where event_id = ev), 'a conference gets no stations';
  assert not exists (select 1 from public.volunteers where event_id = ev), 'or volunteers';
  assert not exists (select 1 from public.conference_bookings b, jsonb_array_elements(b.parents) p
                      where b.event_id = ev and p ->> 'email' not like '%@demo.fieldcommandevents.com'),
         'sample families are never emailed';
  assert (select count(*) from public.conference_open_times('demo-sample-6')) = 0, 'a draft still lists no times';
  perform public.demo_leave(owner, ev);
  assert not exists (select 1 from public.conference_bookings where event_id = ev), 'sample bookings are gone';
  assert not exists (select 1 from public.conference_settings where event_id = ev), 'and the sample meeting times';
  assert not exists (select 1 from public.demo_samples where event_id = ev), 'nothing left on the list';
end $$;
reset role;
delete from public.events where id = '10000000-0000-0000-0000-0000000000d6';

-- Pilot requests: only known event types can be saved.
do $$ begin
  begin
    insert into public.pilot_requests (name, email, organization, event_types)
    values ('Odd Type', 'odd@example.com', 'Odd PTO', array['rodeo']);
    raise exception 'FAIL: saved an unknown event type on a pilot request';
  exception when check_violation then null;
  end;
  insert into public.pilot_requests (name, email, organization, event_types)
  values ('Fair Host', 'fairhost@example.com', 'Oak PTO', array['fair', 'volunteer']);
  delete from public.pilot_requests where email = 'fairhost@example.com';
  -- Teachers ask for parent-teacher conferences through the same form.
  insert into public.pilot_requests (name, email, organization, event_types)
  values ('Tess Teacher', 'tess@example.com', 'Oak Elementary', array['conference']);
  delete from public.pilot_requests where email = 'tess@example.com';
end $$;

-- Volunteer reminders: only the server marks a shift as reminded.
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  begin
    update public.volunteer_assignments set reminded_at = now();
    raise exception 'FAIL: a browser marked volunteer shifts as reminded';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- Data retention (privacy policy): closing accounts, old pilot requests,
-- directors' details after 2 years, booth contacts after 15 months, files
-- after 30 days. Only FieldCommand admins close accounts; only the server
-- runs the clean-ups.
-- ---------------------------------------------------------------------------
reset role;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000f8', 'closehost@example.com', '{"full_name":"Cleo Closing"}'),
  ('00000000-0000-0000-0000-0000000000f9', 'closeteam@example.com', '{"full_name":"Tad Team"}');
-- (On an active package: an account whose package has ended can't add Coordinators, 20270215000000_free_limits.sql.)
insert into public.organizations (id, name, slug, subscription_status)
values ('60000000-0000-0000-0000-000000000001', 'Closing Boosters', 'closing-boosters', 'comped');
insert into public.organization_members (organization_id, user_id, role)
values ('60000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000f8', 'owner');
insert into public.events (id, organization_id, name, slug, status, starts_on, ends_on, window_start, window_end, venue_address)
values ('10000000-0000-0000-0000-0000000000a9', '60000000-0000-0000-0000-000000000001', 'Closing Contest', 'closing-contest',
        'published', current_date + 20, current_date + 20, now() + interval '20 days', now() + interval '20 days 6 hours', '9 Close Rd');
-- Their team member also directs a band at another organization's contest, so keeps their account.
insert into public.event_staff (event_id, user_id, role)
values ('10000000-0000-0000-0000-0000000000a9', '00000000-0000-0000-0000-0000000000f9', 'section_lead');
insert into public.bands (event_id, director_user_id, school_name, band_name, classification, school_address,
                          contact_email, head_director_name, head_director_email, head_director_phone, student_count, chaperone_count)
values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000f9', 'Team HS', 'Team Band', '4A', 'addr',
        'closeteam@example.com', 'Tad Team', 'closeteam@example.com', '+15125550109', 40, 5);
insert into public.pilot_requests (name, email, organization, organization_id)
values ('Cleo Closing', 'closehost@example.com', 'Closing Boosters', '60000000-0000-0000-0000-000000000001');
insert into public.event_files (event_id, label, path, file_name, content_type, size_bytes, audiences)
values ('10000000-0000-0000-0000-0000000000a9', 'Parking', '10000000-0000-0000-0000-0000000000a9/parking.pdf', 'parking.pdf',
        'application/pdf', 100, array['public']);
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-000000000006') on conflict do nothing;

set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  begin
    perform public.admin_close_account('60000000-0000-0000-0000-000000000001', null);
    raise exception 'FAIL: a host closed an account';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.purge_closed_accounts();
    raise exception 'FAIL: a browser ran the closed-account clean-up';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.user_deletion_queue;
    raise exception 'FAIL: a browser read the account deletion queue';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.purge_band_directors();
    raise exception 'FAIL: a browser ran the directors'' details clean-up';
  exception when insufficient_privilege then null;
  end;
  begin
    perform * from public.expired_event_files();
    raise exception 'FAIL: a browser listed expired files';
  exception when insufficient_privilege then null;
  end;
end $$;

set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
select public.admin_close_account('60000000-0000-0000-0000-000000000001', 'Moving to another tool');
reset role;
do $$ begin
  assert (select closed_at is not null from public.organizations where id = '60000000-0000-0000-0000-000000000001'), 'an admin closes the account';
  assert (select status from public.events where id = '10000000-0000-0000-0000-0000000000a9') = 'draft',
         'closing an account takes its published events offline';
  assert (select (details->>'unpublished')::int from public.admin_log
           where organization_id = '60000000-0000-0000-0000-000000000001' and action = 'account_closed') = 1,
         'the log says how many events went offline';
  begin
    update public.events set status = 'published' where id = '10000000-0000-0000-0000-0000000000a9';
    raise exception 'FAIL: a closed account published an event';
  exception when insufficient_privilege then null;
  end;
end $$;
set role authenticated;
do $$ begin
  begin
    perform public.admin_close_account('60000000-0000-0000-0000-000000000001', null);
    raise exception 'FAIL: closed an account twice';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
end $$;
select public.admin_reopen_account('60000000-0000-0000-0000-000000000001', 'Changed their mind');
reset role;
do $$ begin
  assert (select closed_at is null from public.organizations where id = '60000000-0000-0000-0000-000000000001'), 'and can reopen it';
end $$;
set role authenticated;
select public.admin_close_account('60000000-0000-0000-0000-000000000001', null);
reset role;
do $$ begin
  assert (select count(*) from public.admin_log where organization_id = '60000000-0000-0000-0000-000000000001'
            and action in ('account_closed', 'account_reopened')) = 3, 'closing and reopening are logged';
end $$;

set role service_role;
do $$ begin
  assert public.purge_closed_accounts() = 0, 'a just-closed account stays for 90 days';
end $$;
reset role;
update public.organizations set closed_at = now() - interval '91 days' where id = '60000000-0000-0000-0000-000000000001';
set role service_role;
do $$ begin
  assert exists (select 1 from public.expired_event_files() where path = '10000000-0000-0000-0000-0000000000a9/parking.pdf'),
         'its files are handed to the server to remove from storage first';
  assert public.purge_closed_accounts() = 1, '90 days after closing, the account goes';
end $$;
reset role;
do $$ begin
  assert not exists (select 1 from public.organizations where id = '60000000-0000-0000-0000-000000000001'), 'no organization left';
  assert not exists (select 1 from public.events where id = '10000000-0000-0000-0000-0000000000a9'), 'nor its events';
  assert not exists (select 1 from public.pilot_requests where email = 'closehost@example.com'), 'nor its pilot request';
  assert exists (select 1 from public.user_deletion_queue where user_id = '00000000-0000-0000-0000-0000000000f8'),
         'its host, with no other role, is queued for account deletion';
  assert not exists (select 1 from public.user_deletion_queue where user_id = '00000000-0000-0000-0000-0000000000f9'),
         'a team member who directs a band elsewhere keeps their account';
end $$;
set role service_role;
do $$ begin
  assert (select array_agg(u) from public.user_deletions_due() u) = array['00000000-0000-0000-0000-0000000000f8'::uuid],
         'the server is handed the host to delete';
end $$;
reset role;
-- Someone who picks up a role before the server gets to them leaves the queue.
insert into public.organizations (id, name, slug) values ('60000000-0000-0000-0000-000000000002', 'New Start PTO', 'new-start');
insert into public.organization_members (organization_id, user_id, role)
values ('60000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000f8', 'owner');
set role service_role;
do $$ begin
  assert not exists (select 1 from public.user_deletions_due()), 'a host who started again isn''t deleted';
end $$;
reset role;
do $$ begin
  assert not exists (select 1 from public.user_deletion_queue), 'and is out of the queue';
end $$;
delete from public.organizations where id = '60000000-0000-0000-0000-000000000002';

-- Pilot requests that never became an account go after a year.
insert into public.pilot_requests (name, email, organization, created_at) values
  ('Old Lead', 'oldlead@example.com', 'Old PTO', now() - interval '13 months'),
  ('New Lead', 'newlead2@example.com', 'New PTO', now() - interval '11 months');
insert into public.pilot_requests (name, email, organization, organization_id, created_at)
values ('Old Customer', 'oldcustomer@example.com', 'Customer Boosters', :'org_id', now() - interval '13 months');
set role service_role;
do $$ begin
  assert public.purge_pilot_requests() = 1, 'a request over a year old with no account is deleted';
end $$;
reset role;
do $$ begin
  assert not exists (select 1 from public.pilot_requests where email = 'oldlead@example.com'), 'the old lead is gone';
  assert exists (select 1 from public.pilot_requests where email = 'newlead2@example.com'), 'a newer one stays';
  assert exists (select 1 from public.pilot_requests where email = 'oldcustomer@example.com'), 'one that became an account stays';
end $$;
delete from public.pilot_requests where email in ('newlead2@example.com', 'oldcustomer@example.com');

-- Directors' details are removed 2 years after the event; the band's name and headcounts stay.
insert into public.events (id, organization_id, name, slug, status, starts_on, ends_on, window_start, window_end, venue_address)
values ('10000000-0000-0000-0000-0000000000b8', :'org_id', 'Ancient Contest', 'ancient-contest', 'published',
        current_date - interval '2 years 5 days', current_date - interval '2 years 5 days',
        now() - interval '2 years 5 days', now() - interval '2 years 5 days' + interval '6 hours', '1 Past Ln'),
       ('10000000-0000-0000-0000-0000000000b9', :'org_id', 'Recent Contest', 'recent-contest', 'published',
        current_date - interval '2 years' + interval '5 days', current_date - interval '2 years' + interval '5 days',
        now() - interval '2 years' + interval '5 days', now() - interval '2 years' + interval '5 days 6 hours', '2 Past Ln');
insert into public.bands (id, event_id, director_user_id, school_name, band_name, classification, school_address,
                          contact_email, head_director_name, head_director_email, head_director_phone,
                          assistant_directors, student_count, chaperone_count, special_needs, meal_note)
values ('40000000-0000-0000-0000-0000000000b8', '10000000-0000-0000-0000-0000000000b8', '00000000-0000-0000-0000-000000000005',
        'Old HS', 'Old Band', '5A', '1 Old School Rd', 'band@example.com', 'Bo Band', 'band@example.com', '+15125550105',
        array['Ann Assistant'], 90, 10, 'Ramp for a wheelchair', 'Two meals without nuts'),
       ('40000000-0000-0000-0000-0000000000b9', '10000000-0000-0000-0000-0000000000b9', '00000000-0000-0000-0000-000000000005',
        'Old HS', 'Newer Band', '5A', '1 Old School Rd', 'band@example.com', 'Bo Band', 'band@example.com', '+15125550105',
        '{}', 80, 10, null, 'We eat at noon');
insert into public.band_invitations (event_id, email) values ('10000000-0000-0000-0000-0000000000b8', 'band@example.com');
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  assert exists (select 1 from public.past_band_directors('10000000-0000-0000-0000-00000000000a') d where 'Old Band (Old HS)' = any (d.bands)),
         'before the clean-up, the host can invite the old band''s director back';
end $$;
reset role;
set role service_role;
do $$ begin
  assert public.purge_band_directors() = 1, 'one registration over 2 years old loses its director''s details';
  assert public.purge_band_directors() = 0, 'and only once';
end $$;
reset role;
-- The meal note goes with them (20270212000000_privacy_live_fixes.sql), also on a registration cleared before that update.
do $$ begin
  assert (select meal_note is null from public.bands where id = '40000000-0000-0000-0000-0000000000b8'), 'the old band''s meal note is gone';
  assert (select meal_note = 'We eat at noon' from public.bands where id = '40000000-0000-0000-0000-0000000000b9'),
         'a registration under 2 years old keeps its meal note';
  update public.bands set meal_note = 'Left from before the update' where id = '40000000-0000-0000-0000-0000000000b8';
end $$;
set role service_role;
do $$
declare cleared_at timestamptz := (select details_removed_at from public.bands where id = '40000000-0000-0000-0000-0000000000b8');
begin
  assert public.purge_band_directors() = 1, 'a meal note left on an already cleared registration is cleared';
  assert public.purge_band_directors() = 0, 'and only once';
  assert (select meal_note is null and details_removed_at = cleared_at from public.bands where id = '40000000-0000-0000-0000-0000000000b8'),
         'without changing when the details were removed';
end $$;
reset role;
do $$ begin
  assert (select head_director_name = '' and head_director_email = '' and head_director_phone = '' and contact_email = ''
             and school_address = '' and assistant_directors = '{}' and special_needs is null and details_removed_at is not null
            from public.bands where id = '40000000-0000-0000-0000-0000000000b8'), 'no names, emails, phones, address or notes left';
  assert (select band_name = 'Old Band' and school_name = 'Old HS' and student_count = 90
            from public.bands where id = '40000000-0000-0000-0000-0000000000b8'), 'the band, school and headcount stay';
  assert (select head_director_email = 'band@example.com' from public.bands where id = '40000000-0000-0000-0000-0000000000b9'),
         'a registration under 2 years old keeps its details';
  assert not exists (select 1 from public.band_invitations where event_id = '10000000-0000-0000-0000-0000000000b8'),
         'the old event''s invitations are gone';
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  assert not exists (select 1 from public.past_band_directors('10000000-0000-0000-0000-00000000000a') d where 'Old Band (Old HS)' = any (d.bands)),
         'after it, the old registration no longer offers its director to invite';
end $$;
reset role;
delete from public.events where id in ('10000000-0000-0000-0000-0000000000b8', '10000000-0000-0000-0000-0000000000b9');

-- Fair booth contacts are removed 15 months after the fair.
insert into public.events (id, organization_id, name, slug, status, event_type, starts_on, ends_on, window_start, window_end, venue_address)
values ('10000000-0000-0000-0000-0000000000c8', :'org_id', 'Old Fair', 'old-fair', 'published', 'fair',
        current_date - interval '16 months', current_date - interval '16 months',
        now() - interval '16 months', now() - interval '16 months' + interval '4 hours', '1 Fair Rd'),
       ('10000000-0000-0000-0000-0000000000c9', :'org_id', 'Last Year Fair', 'last-year-fair', 'published', 'fair',
        current_date - interval '14 months', current_date - interval '14 months',
        now() - interval '14 months', now() - interval '14 months' + interval '4 hours', '2 Fair Rd');
insert into public.fair_booths (event_id, title, contact_name, contact_email, contact_phone) values
  ('10000000-0000-0000-0000-0000000000c8', 'Old Dunk Tank', 'Pat Partner', 'pat@partner.example', '+15125550110'),
  ('10000000-0000-0000-0000-0000000000c9', 'New Dunk Tank', 'Pat Partner', 'pat@partner.example', '+15125550110');
set role service_role;
do $$ begin
  assert public.purge_booth_contacts() = 1, 'a booth at a fair over 15 months ago loses its contact';
end $$;
reset role;
do $$ begin
  assert (select contact_name is null and contact_email is null and contact_phone is null and title = 'Old Dunk Tank'
            from public.fair_booths where event_id = '10000000-0000-0000-0000-0000000000c8'), 'the booth stays, without its contact';
  assert (select contact_email = 'pat@partner.example' from public.fair_booths where event_id = '10000000-0000-0000-0000-0000000000c9'),
         'a fair 14 months ago keeps its contacts';
end $$;
delete from public.events where id in ('10000000-0000-0000-0000-0000000000c8', '10000000-0000-0000-0000-0000000000c9');

-- Uploaded files are listed for removal 30 days after the event.
insert into public.events (id, organization_id, name, slug, status, starts_on, ends_on, window_start, window_end, venue_address)
values ('10000000-0000-0000-0000-0000000000d8', :'org_id', 'Old Files Contest', 'old-files', 'published',
        current_date - 35, current_date - 35, now() - interval '35 days', now() - interval '35 days' + interval '6 hours', '1 File Rd'),
       ('10000000-0000-0000-0000-0000000000d9', :'org_id', 'Recent Files Contest', 'recent-files', 'published',
        current_date - 25, current_date - 25, now() - interval '25 days', now() - interval '25 days' + interval '6 hours', '2 File Rd');
insert into public.event_files (event_id, label, path, file_name, content_type, size_bytes, audiences) values
  ('10000000-0000-0000-0000-0000000000d8', 'Old map', '10000000-0000-0000-0000-0000000000d8/map.pdf', 'map.pdf', 'application/pdf', 100, array['public']),
  ('10000000-0000-0000-0000-0000000000d9', 'New map', '10000000-0000-0000-0000-0000000000d9/map.pdf', 'map.pdf', 'application/pdf', 100, array['public']);
set role service_role;
do $$ begin
  assert (select array_agg(path) from public.expired_event_files()) = array['10000000-0000-0000-0000-0000000000d8/map.pdf'],
         'only the file of the event over 30 days ago is due for removal';
end $$;
reset role;
delete from public.events where id in ('10000000-0000-0000-0000-0000000000d8', '10000000-0000-0000-0000-0000000000d9');
delete from public.platform_admins where user_id = '00000000-0000-0000-0000-000000000006';

-- Deleting an event (Edit details → Delete this event): only its hosts can,
-- and everything attached to it goes too (stations, shifts, volunteers, team).
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
insert into public.events (id, organization_id, name, slug, status, starts_on, ends_on, window_start, window_end,
                           venue_address, volunteer_signup_open)
values ('10000000-0000-0000-0000-0000000000e9', :'org_id', 'Delete Me Fair', 'delete-me', 'published',
        current_date + 20, current_date + 20, now() + interval '20 days', now() + interval '20 days 4 hours',
        '9 Gone Rd', true);
insert into public.stations (id, event_id, name, station_type) values
  ('20000000-0000-0000-0000-0000000000e9', '10000000-0000-0000-0000-0000000000e9', 'Snacks', 'passive');
insert into public.shifts (id, station_id, title, starts_at, ends_at, max_capacity) values
  ('30000000-0000-0000-0000-0000000000e9', '20000000-0000-0000-0000-0000000000e9', 'Snack Shift',
   now() + interval '20 days', now() + interval '20 days 2 hours', 3);
reset role;
insert into public.event_staff (event_id, user_id, role) values
  ('10000000-0000-0000-0000-0000000000e9', '00000000-0000-0000-0000-000000000003', 'section_lead');
set role service_role;
select public.register_volunteer('10000000-0000-0000-0000-0000000000e9', 'Del Volunteer', 'del@example.com', '+15125550188',
       array['30000000-0000-0000-0000-0000000000e9']::uuid[]);
reset role;

-- A Section Lead and a stranger can't delete it (the row just isn't theirs to delete).
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
delete from public.events where id = '10000000-0000-0000-0000-0000000000e9';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
delete from public.events where id = '10000000-0000-0000-0000-0000000000e9';
reset role;
do $$ begin
  assert exists (select 1 from public.events where id = '10000000-0000-0000-0000-0000000000e9'),
         'only a host can delete an event';
end $$;

-- The host can, and its volunteers, shifts, stations and team go with it.
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
delete from public.events where id = '10000000-0000-0000-0000-0000000000e9';
reset role;
do $$ begin
  assert not exists (select 1 from public.events where id = '10000000-0000-0000-0000-0000000000e9'), 'the host deleted the event';
  assert not exists (select 1 from public.volunteers where email = 'del@example.com'), 'its volunteers are deleted';
  assert not exists (select 1 from public.shifts where id = '30000000-0000-0000-0000-0000000000e9'), 'its shifts are deleted';
  assert not exists (select 1 from public.stations where id = '20000000-0000-0000-0000-0000000000e9'), 'its stations are deleted';
  assert not exists (select 1 from public.event_staff where event_id = '10000000-0000-0000-0000-0000000000e9'), 'its team is removed';
end $$;

-- Spreadsheet imports. Bands: the host saves directors' details (band_prefills);
-- only the director with that email sees them, nobody is registered.
insert into public.events (id, organization_id, name, slug, status, event_type, starts_on, ends_on, window_start, window_end,
                           venue_address, volunteer_signup_open)
values ('10000000-0000-0000-0000-0000000000f1', :'org_id', 'Import Contest', 'import-contest', 'draft', 'band_contest',
        current_date + 30, current_date + 30, now() + interval '30 days', now() + interval '30 days 8 hours', '1 Sheet Rd', false),
       ('10000000-0000-0000-0000-0000000000f2', :'org_id', 'Import Lunch', 'import-lunch', 'draft', 'school_visit',
        current_date + 30, current_date + 30, now() + interval '30 days', now() + interval '30 days 2 hours', '2 Sheet Rd', false),
       ('10000000-0000-0000-0000-0000000000f3', :'org_id', 'Import Picnic', 'import-picnic', 'draft', 'volunteer',
        current_date + 30, current_date + 30, now() + interval '30 days', now() + interval '30 days 2 hours', '3 Sheet Rd', false);
insert into public.event_staff (event_id, user_id, role) values
  ('10000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-000000000002', 'volunteer_director'),
  ('10000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-000000000003', 'section_lead'),
  ('10000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-000000000003', 'section_lead');
insert into public.stations (id, event_id, name, station_type) values
  ('20000000-0000-0000-0000-0000000000f1', '10000000-0000-0000-0000-0000000000f1', 'Gate', 'passive');
insert into public.shifts (id, station_id, event_id, title, starts_at, ends_at, max_capacity) values
  ('30000000-0000-0000-0000-0000000000f1', '20000000-0000-0000-0000-0000000000f1', '10000000-0000-0000-0000-0000000000f1',
   'Gate Morning', now() + interval '30 days', now() + interval '30 days 2 hours', 1);

set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
insert into public.band_prefills (event_id, email, school_name, band_name, classification, created_by) values
  ('10000000-0000-0000-0000-0000000000f1', 'band@example.com', 'Sheet High', 'Sheet High Band', '5A',
   '00000000-0000-0000-0000-000000000001');
-- Importing the same row again updates it in place.
insert into public.band_prefills (event_id, email, school_name, band_name, classification, created_by) values
  ('10000000-0000-0000-0000-0000000000f1', 'band@example.com', 'Sheet High', 'Sheet High Band', '6A',
   '00000000-0000-0000-0000-000000000001')
on conflict (event_id, email, band_name) do update
  set event_id = excluded.event_id, email = excluded.email, band_name = excluded.band_name,
      school_name = excluded.school_name, classification = excluded.classification, created_by = excluded.created_by;
do $$ begin
  assert (select count(*) = 1 and min(classification) = '6A' from public.band_prefills where email = 'band@example.com'),
         'a re-import updates the saved details';
  -- Not for a volunteer event, and never in someone else's name.
  begin
    insert into public.band_prefills (event_id, email, band_name, created_by)
    values ('10000000-0000-0000-0000-0000000000f3', 'band@example.com', 'Nope', '00000000-0000-0000-0000-000000000001');
    raise exception 'saved band details for a volunteer event';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.band_prefills (event_id, email, band_name, created_by)
    values ('10000000-0000-0000-0000-0000000000f1', 'band@example.com', 'Nope', '00000000-0000-0000-0000-000000000006');
    raise exception 'saved band details as someone else';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$ begin
  assert not exists (select 1 from public.bands where event_id = '10000000-0000-0000-0000-0000000000f1'),
         'importing registers nobody';
end $$;

set role authenticated;
-- Not a Volunteer Lead, a Section Lead or a stranger: they can't read or add any.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
do $$ begin
  assert (select count(*) from public.band_prefills) = 0, 'a Volunteer Lead can''t read saved band details';
  assert (select count(*) from public.my_band_prefills('10000000-0000-0000-0000-0000000000f1')) = 0,
         'nor see them for someone else''s email';
  begin
    insert into public.band_prefills (event_id, email, band_name, created_by)
    values ('10000000-0000-0000-0000-0000000000f1', 'x@example.com', 'Nope', '00000000-0000-0000-0000-000000000002');
    raise exception 'a Volunteer Lead saved band details';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  assert (select count(*) from public.band_prefills) = 0, 'a stranger can''t read saved band details';
  delete from public.band_prefills;
end $$;
-- The director it names sees their own.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000005","email":"band@example.com"}';
do $$ begin
  assert (select band_name from public.my_band_prefills('10000000-0000-0000-0000-0000000000f1')) = 'Sheet High Band',
         'the director sees the details saved for them';
  assert (select count(*) from public.band_prefills) = 0, 'but not the table itself';
end $$;
reset role;
set role anon;
do $$ begin
  begin
    perform public.my_band_prefills('10000000-0000-0000-0000-0000000000f1');
    raise exception 'anon read saved band details';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.band_prefills where event_id = '10000000-0000-0000-0000-0000000000f1') = 1,
         'the stranger''s delete removed nothing';
end $$;

-- Volunteers: hosts and Volunteer Leads import; a full shift grows to fit.
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
select public.import_volunteer('10000000-0000-0000-0000-0000000000f1', 'Ida Import', 'ida@example.com', '+15125550170', false,
       '[{"name": "Ivy Importson", "minor": true}]', array['30000000-0000-0000-0000-0000000000f1']::uuid[]) \g /dev/null
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
select public.import_volunteer('10000000-0000-0000-0000-0000000000f1', 'Lia Lead-Added', 'lia@example.com', null, false,
       '[]', array['30000000-0000-0000-0000-0000000000f1']::uuid[]) \g /dev/null
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$ begin
  begin
    perform public.import_volunteer('10000000-0000-0000-0000-0000000000f1', 'No Way', 'noway@example.com', null, false,
            '[]', array['30000000-0000-0000-0000-0000000000f1']::uuid[]);
    raise exception 'a Section Lead imported volunteers';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  begin
    perform public.import_volunteer('10000000-0000-0000-0000-0000000000f1', 'No Way', 'noway@example.com', null, false,
            '[]', array['30000000-0000-0000-0000-0000000000f1']::uuid[]);
    raise exception 'a stranger imported volunteers';
  exception when insufficient_privilege then null;
  end;
  -- Nor onto another event's shift through an event they don't run.
  begin
    perform public.import_volunteer('10000000-0000-0000-0000-0000000000f3', 'No Way', 'noway@example.com', null, false,
            '[]', array['30000000-0000-0000-0000-0000000000f1']::uuid[]);
    raise exception 'a stranger imported volunteers to an event they don''t run';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$ begin
  assert (select registered_count = 3 and max_capacity = 3 from public.shifts where id = '30000000-0000-0000-0000-0000000000f1'),
         'the full shift grew to fit the three imported people';
  assert exists (select 1 from public.volunteers where full_name = 'Ivy I.' and minor and contact_id is not null),
         'an imported under-18 helper keeps only a last initial';
  assert not exists (select 1 from public.volunteers where email = 'noway@example.com'), 'nobody else was imported';
end $$;

-- A host can't import onto another event's shift through their own event.
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  begin
    perform public.import_volunteer('10000000-0000-0000-0000-0000000000f3', 'Wrong Event', 'wrong@example.com', null, false,
            '[]', array['30000000-0000-0000-0000-0000000000f1']::uuid[]);
    raise exception 'imported onto a shift from another event';
  exception when raise_exception then
    if sqlerrm not like '%does not exist%' then raise; end if;
  end;
end $$;

-- Parents: the host of a school visit only, open or not; an email already registered is left alone.
select public.import_parent_registration('10000000-0000-0000-0000-0000000000f2', 'Pam Parent', 'pam@example.com', null,
       '[{"name": "Pia Parent", "teacher": "Smith", "grade": "3rd"}]') \g /dev/null
do $$ begin
  assert public.import_parent_registration('10000000-0000-0000-0000-0000000000f2', 'Someone Else', 'pam@example.com', null,
         '[{"name": "Other Kid", "teacher": "Jones", "grade": "1st"}]') is null, 'a second import of the same email changes nothing';
  begin
    perform public.import_parent_registration('10000000-0000-0000-0000-0000000000f1', 'Pam Parent', 'pam2@example.com', null,
            '[{"name": "Pia Parent", "teacher": "Smith", "grade": "3rd"}]');
    raise exception 'imported parents into a band contest';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$ begin
  begin
    perform public.import_parent_registration('10000000-0000-0000-0000-0000000000f2', 'Lead Parent', 'leadp@example.com', null,
            '[{"name": "Kid", "teacher": "Smith", "grade": "3rd"}]');
    raise exception 'a Section Lead imported children''s details';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
-- Imports take First name and Last name columns, or a full name (split, and marked when the split could be wrong).
do $$ begin
  perform public.import_parent_registration('10000000-0000-0000-0000-0000000000f2', null, 'vd@example.com', null,
          '[{"name": "Zoe Van Dyke", "teacher": "Lee", "grade": "2nd"}]', '[{"first_name": "Ana", "last_name": "García López"}]',
          'Pieter', 'Van Dyke');
  perform public.import_parent_registration('10000000-0000-0000-0000-0000000000f2', 'Luis da Silva', 'ds@example.com', null,
          '[{"name": "Eva da Silva", "teacher": "Lee", "grade": "2nd"}]', '["Rosa Lima"]');
  begin
    perform public.import_parent_registration('10000000-0000-0000-0000-0000000000f2', null, 'nolast@example.com', null,
            '[{"name": "Kid", "teacher": "Lee", "grade": "2nd"}]', '[]', 'Solo', null);
    raise exception 'FAIL: imported a First name with no Last name';
  exception when sqlstate 'P0001' then null;
  end;
end $$;
reset role;
do $$ begin
  assert (select string_agg(a.first_name || '|' || a.last_name || '|' || a.name_split_by_app || '|' || a.name_needs_check, ',' order by r.email, a.position)
            from public.parent_registration_adults a join public.parent_registrations r on r.id = a.registration_id
           where r.email in ('vd@example.com', 'ds@example.com'))
         = 'Luis|da Silva|true|true,Rosa|Lima|true|false,Pieter|Van Dyke|false|false,Ana|García López|false|false',
         'imported names: First/Last kept, full names split and marked only when unsure';
  assert (select parent_name = 'Pam Parent' and children -> 0 ->> 'name' = 'Pia Parent'
            from public.parent_registrations where email = 'pam@example.com'), 'the imported family is registered once';
  assert not exists (select 1 from public.parent_registrations where email = 'leadp@example.com'), 'the lead''s import was refused';
end $$;

-- Saved band details go once the event is over.
-- (Two days back, so it's over in the event's own time zone at any hour.)
update public.events set starts_on = current_date - 2, ends_on = current_date - 2,
       window_start = now() - interval '2 days', window_end = now() - interval '44 hours'
 where id = '10000000-0000-0000-0000-0000000000f1';
set role service_role;
do $$ begin
  assert public.purge_band_prefills() = 1, 'saved band details are removed after the event';
end $$;
reset role;
delete from public.events where id in ('10000000-0000-0000-0000-0000000000f1', '10000000-0000-0000-0000-0000000000f2',
                                       '10000000-0000-0000-0000-0000000000f3');

-- Stations, step by step: hosts and Volunteer Leads mark a station's details
-- as saved; a Section Lead or a stranger can't.
insert into public.events (id, organization_id, name, slug, status, starts_on, ends_on, window_start, window_end, venue_address)
values ('10000000-0000-0000-0000-0000000000fa', :'org_id', 'Steps Fair', 'steps-fair', 'draft',
        current_date + 40, current_date + 40, now() + interval '40 days', now() + interval '40 days 4 hours', '4 Step Rd');
insert into public.stations (id, event_id, name, station_type) values
  ('20000000-0000-0000-0000-0000000000fa', '10000000-0000-0000-0000-0000000000fa', 'Ticket Table', 'passive');
insert into public.event_staff (event_id, user_id, role) values
  ('10000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-000000000002', 'volunteer_director'),
  ('10000000-0000-0000-0000-0000000000fa', '00000000-0000-0000-0000-000000000003', 'section_lead');
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
update public.stations set details_saved_at = now() where id = '20000000-0000-0000-0000-0000000000fa';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
update public.stations set details_saved_at = now() where id = '20000000-0000-0000-0000-0000000000fa';
reset role;
do $$ begin
  assert (select details_saved_at is null from public.stations where id = '20000000-0000-0000-0000-0000000000fa'),
         'a Section Lead or a stranger can''t mark station details saved';
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
update public.stations set details_saved_at = now() where id = '20000000-0000-0000-0000-0000000000fa';
reset role;
do $$ begin
  assert (select details_saved_at is not null from public.stations where id = '20000000-0000-0000-0000-0000000000fa'),
         'a Volunteer Lead marks station details saved';
end $$;
delete from public.events where id = '10000000-0000-0000-0000-0000000000fa';

-- Parent-teacher conferences: free (no plan needed), one published per
-- account, ready before publishing; one day; never switch kinds. Settings
-- (with the video link) are for the event's hosts and team only.
reset role;
update public.organizations set subscription_status = 'none' where id = :'org_id';
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
insert into public.events (id, organization_id, name, slug, status, event_type, starts_on, ends_on, window_start, window_end, venue_address)
values
  ('10000000-0000-0000-0000-0000000000c1', :'org_id', 'Fall Conferences', 'fall-conf', 'draft', 'conference',
   current_date + 20, current_date + 20, now() + interval '20 days', now() + interval '20 days 4 hours', '1 School Rd'),
  ('10000000-0000-0000-0000-0000000000c2', :'org_id', 'Spring Conferences', 'spring-conf', 'draft', 'conference',
   current_date + 30, current_date + 30, now() + interval '30 days', now() + interval '30 days 4 hours', '1 School Rd'),
  ('10000000-0000-0000-0000-0000000000c3', :'org_id', 'Book Fair Helpers', 'book-fair-helpers', 'draft', 'volunteer',
   current_date + 30, current_date + 30, now() + interval '30 days', now() + interval '30 days 4 hours', '1 School Rd');
reset role;
-- Added while the package is active (once it has ended, nobody new joins: 20270215000000_free_limits.sql).
update public.organizations set subscription_status = 'comped' where id = :'org_id';
insert into public.event_staff (event_id, user_id, role) values
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000003', 'section_lead');
update public.organizations set subscription_status = 'none' where id = :'org_id';
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare ok boolean;
begin
  -- One day only.
  ok := false;
  begin
    update public.events set ends_on = starts_on + 1 where id = '10000000-0000-0000-0000-0000000000c1';
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'a conference can''t span two days';
  -- Never switches kinds, either way.
  ok := false;
  begin
    update public.events set event_type = 'volunteer' where id = '10000000-0000-0000-0000-0000000000c1';
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'a conference can''t become another kind of event';
  ok := false;
  begin
    update public.events set event_type = 'conference' where id = '10000000-0000-0000-0000-0000000000c3';
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'another kind of event can''t become a conference';
  -- Settings only on conferences.
  ok := false;
  begin
    insert into public.conference_settings (event_id) values ('10000000-0000-0000-0000-0000000000c3');
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'meeting times only belong to conferences';
  -- Not ready yet: publishing says what's missing.
  ok := false;
  begin
    update public.events set status = 'published' where id = '10000000-0000-0000-0000-0000000000c1';
  exception when sqlstate 'P0001' then ok := sqlerrm like '%meeting times%';
  end;
  assert ok, 'a conference without meeting times can''t be published';
  insert into public.conference_settings (event_id, meeting_minutes, times_saved_at, meeting_mode, video_link)
  values ('10000000-0000-0000-0000-0000000000c1', 15, now(), 'video', 'https://zoom.us/j/123');
  ok := false;
  begin
    update public.events set status = 'published' where id = '10000000-0000-0000-0000-0000000000c1';
  exception when sqlstate 'P0001' then ok := sqlerrm like '%waiting room%';
  end;
  assert ok, 'a video conference needs the waiting room ticked';
  ok := false;
  begin
    update public.conference_settings set video_link = 'javascript:alert(1)' where event_id = '10000000-0000-0000-0000-0000000000c1';
  exception when check_violation then ok := true;
  end;
  assert ok, 'the meeting link must be an https link';
  update public.conference_settings set waiting_room_confirmed = true where event_id = '10000000-0000-0000-0000-0000000000c1';
  -- Free: publishes without a plan.
  update public.events set status = 'published' where id = '10000000-0000-0000-0000-0000000000c1';
  assert (select status from public.events where id = '10000000-0000-0000-0000-0000000000c1') = 'published',
         'a ready conference publishes without a paid plan';
  -- Only one published at a time.
  insert into public.conference_settings (event_id, meeting_minutes, times_saved_at, meeting_mode, room)
  values ('10000000-0000-0000-0000-0000000000c2', 20, now(), 'in_person', 'Room 214, purple hallway');
  ok := false;
  begin
    update public.events set status = 'published' where id = '10000000-0000-0000-0000-0000000000c2';
  exception when sqlstate 'P0001' then ok := sqlerrm like '%Fall Conferences%';
  end;
  assert ok, 'only one conference can be published at a time';
  update public.events set status = 'draft' where id = '10000000-0000-0000-0000-0000000000c1';
  -- In person needs the school's address (asked in step 2).
  update public.events set venue_address = '' where id = '10000000-0000-0000-0000-0000000000c2';
  ok := false;
  begin
    update public.events set status = 'published' where id = '10000000-0000-0000-0000-0000000000c2';
  exception when sqlstate 'P0001' then ok := sqlerrm like '%address%';
  end;
  assert ok, 'an in-person conference needs the school''s address';
  update public.events set venue_address = '1 School Rd' where id = '10000000-0000-0000-0000-0000000000c2';
  update public.events set status = 'published' where id = '10000000-0000-0000-0000-0000000000c2';
  -- Video always needs the one pasted link: "I'll add it to each invite" no longer counts (20270123000000).
  update public.conference_settings set video_link = null, waiting_room_confirmed = false, own_link = true
   where event_id = '10000000-0000-0000-0000-0000000000c1';
  assert public.conference_not_ready('10000000-0000-0000-0000-0000000000c1') = 'Add your meeting link first.',
         'a video conference needs its link, even with the old "own link" setting';
  update public.conference_settings set video_link = 'https://zoom.us/j/123', waiting_room_confirmed = true, own_link = false
   where event_id = '10000000-0000-0000-0000-0000000000c1';
  -- Other kinds still need a plan.
  ok := false;
  begin
    update public.events set status = 'published' where id = '10000000-0000-0000-0000-0000000000c3';
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'other kinds of event still need a plan to publish';
  -- The contact email shown when every time is booked (20270124000000): the host sets it; it must look like one.
  update public.conference_settings set contact_email = 'dana@example.com' where event_id = '10000000-0000-0000-0000-0000000000c1';
  assert (select contact_email from public.conference_settings where event_id = '10000000-0000-0000-0000-0000000000c1') = 'dana@example.com',
         'the host sets a contact email';
  ok := false;
  begin
    update public.conference_settings set contact_email = 'not an email' where event_id = '10000000-0000-0000-0000-0000000000c1';
  exception when check_violation then ok := true;
  end;
  assert ok, 'a contact email has to look like one';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$
declare ok boolean := false;
begin
  update public.conference_settings set contact_email = 'lead@evil.example' where event_id = '10000000-0000-0000-0000-0000000000c1';
  assert (select contact_email from public.conference_settings where event_id = '10000000-0000-0000-0000-0000000000c1') = 'dana@example.com',
         'the team can''t change the contact email';
  assert (select video_link from public.conference_settings where event_id = '10000000-0000-0000-0000-0000000000c1') = 'https://zoom.us/j/123',
         'the conference''s team can read its settings';
  update public.conference_settings set video_link = 'https://evil.example' where event_id = '10000000-0000-0000-0000-0000000000c1';
  assert (select video_link from public.conference_settings where event_id = '10000000-0000-0000-0000-0000000000c1') = 'https://zoom.us/j/123',
         'the team can''t change the settings';
  begin
    update public.events set status = 'published' where id = '10000000-0000-0000-0000-0000000000c1';
  exception when others then ok := true;
  end;
  assert ok or (select status from public.events where id = '10000000-0000-0000-0000-0000000000c1') = 'draft',
         'the team can''t publish a conference';
  assert public.conference_not_ready('10000000-0000-0000-0000-0000000000c1') like 'Only the event%',
         'readiness is for the event''s hosts';
  assert public.other_published_conference('10000000-0000-0000-0000-0000000000c1') is null,
         'and so is the other published conference';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  assert (select count(*) from public.conference_settings) = 0, 'strangers can''t read conference settings';
end $$;
set role anon;
set request.jwt.claims = '';
do $$
declare n integer;
begin
  begin
    select count(*) into n from public.conference_settings;
    raise exception 'FAIL: anonymous visitors read conference settings';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
delete from public.events where id in ('10000000-0000-0000-0000-0000000000c1', '10000000-0000-0000-0000-0000000000c2',
                                       '10000000-0000-0000-0000-0000000000c3');
update public.organizations set subscription_status = 'comped' where id = :'org_id';

-- Conference bookings: families book open times (one family per time, one
-- meeting per child), the public sees only open times, the team reads
-- bookings, families change or cancel by link, and old bookings are purged.
reset role;
insert into public.events (id, organization_id, name, slug, status, event_type, timezone, starts_on, ends_on, window_start, window_end, venue_address)
values ('10000000-0000-0000-0000-0000000000d1', :'org_id', 'Ms. Smith Conferences', 'conf-d1', 'published', 'conference', 'America/Chicago',
        current_date + 3, current_date + 3,
        ((current_date + 3) + time '15:00') at time zone 'America/Chicago',
        ((current_date + 3) + time '16:00') at time zone 'America/Chicago', '1 School Rd');
insert into public.conference_settings (event_id, meeting_minutes, gap_minutes, breaks, times_saved_at, meeting_mode, room)
values ('10000000-0000-0000-0000-0000000000d1', 15, 0, '[{"start": "15:30", "minutes": 15, "label": "Break"}]', now(), 'in_person', 'Room 214');
insert into public.event_staff (event_id, user_id, role) values
  ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-000000000003', 'section_lead');
do $$
declare
  d   date := current_date + 3;
  s1  timestamptz := (d + time '15:00') at time zone 'America/Chicago';
  s2  timestamptz := (d + time '15:15') at time zone 'America/Chicago';
  s3  timestamptz := (d + time '15:45') at time zone 'America/Chicago';
  t1  uuid;
  ok  boolean;
  fam jsonb := '[{"name": "Maria Lopez", "email": "Maria@Example.com"}, {"name": "Jo Lopez", "email": "jo@example.com"}]';
begin
  assert (select array_agg(t order by t) from public.conference_slot_starts('10000000-0000-0000-0000-0000000000d1') t) = array[s1, s2, s3],
         'meeting times skip the break';
  t1 := public.book_conference('10000000-0000-0000-0000-0000000000d1', s1, 'Ava Lopez', fam, 'video', 'Reading');
  assert (select meeting_mode from public.conference_bookings where access_token = t1) = 'in_person',
         'an in-person conference books in person, whatever the form says';
  assert (select parents -> 0 ->> 'email' from public.conference_bookings where access_token = t1) = 'maria@example.com',
         'parents'' emails are stored lower case';
  ok := false;
  begin
    perform public.book_conference('10000000-0000-0000-0000-0000000000d1', s1, 'Ben Park', '[{"name": "Kim Park", "email": "kim@example.com"}]', null, null);
  exception when sqlstate 'P0001' then ok := sqlerrm like '%just taken%';
  end;
  assert ok, 'a booked time can''t be booked again';
  ok := false;
  begin
    perform public.book_conference('10000000-0000-0000-0000-0000000000d1', s2, ' ava lopez ', fam, null, null);
  exception when sqlstate 'P0001' then ok := sqlerrm like '%already has a meeting%';
  end;
  assert ok, 'a child has one meeting';
  ok := false;
  begin
    perform public.book_conference('10000000-0000-0000-0000-0000000000d1', s1 + interval '5 minutes', 'Cy Diaz', '[{"name": "Al Diaz", "email": "al@example.com"}]', null, null);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'only real meeting times can be booked';
  ok := false;
  begin
    perform public.book_conference('10000000-0000-0000-0000-0000000000d1', s2, 'Cy Diaz', '[{"name": "Al Diaz", "email": "not-an-email"}]', null, null);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'each parent needs an email address';
  -- Change from the link: a new time, and a new calendar version.
  perform public.change_conference_booking(t1, s3, null);
  assert (select starts_at = s3 and calendar_sequence = 1 from public.conference_bookings where access_token = t1),
         'a family moves their meeting';
end $$;
-- "Emailed a link to pick a new time" is for one time: it clears when the meeting's time changes.
do $$
declare t1 uuid := (select access_token from public.conference_bookings where child_name = 'Ava Lopez');
begin
  update public.conference_bookings set reschedule_requested_at = now() where access_token = t1;
  update public.conference_bookings set note = note where access_token = t1;
  assert (select reschedule_requested_at is not null from public.conference_bookings where access_token = t1),
         'the emailed mark stays while the time is the same';
  update public.conference_bookings set starts_at = starts_at + interval '1 minute' where access_token = t1;
  assert (select reschedule_requested_at is null from public.conference_bookings where access_token = t1),
         'the emailed mark clears when the meeting''s time changes';
  update public.conference_bookings set starts_at = starts_at - interval '1 minute' where access_token = t1;
  update public.conference_bookings set reschedule_requested_at = now() where access_token = t1;
end $$;
-- The public sees only open times, and can't read or make bookings directly.
set role anon;
set request.jwt.claims = '';
do $$
declare ok boolean := false; n integer;
begin
  assert (select count(*) from public.conference_open_times('conf-d1')) = 2, 'the public sees the two open times';
  assert not exists (select 1 from public.conference_open_times('conf-d1') o
                      join (select ((current_date + 3) + time '15:45') at time zone 'America/Chicago' as t) b on o.starts_at = b.t),
         'a booked time isn''t listed';
  begin
    select count(*) into n from public.conference_bookings;
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'anonymous visitors can''t read bookings';
  ok := false;
  begin
    perform public.book_conference('10000000-0000-0000-0000-0000000000d1', now() + interval '3 days', 'X Y', '[]', null, null);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'anonymous visitors can''t call the booking function directly';
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  assert (select count(*) from public.conference_bookings) = 0, 'strangers can''t read bookings';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$ begin
  assert (select count(*) from public.conference_bookings where event_id = '10000000-0000-0000-0000-0000000000d1') = 0,
         'only the teacher sees bookings, not the event''s team';
  delete from public.conference_bookings where event_id = '10000000-0000-0000-0000-0000000000d1';
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.conference_bookings where event_id = '10000000-0000-0000-0000-0000000000d1') = 1,
         'the team can''t cancel bookings';
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  assert (select count(*) from public.conference_bookings where event_id = '10000000-0000-0000-0000-0000000000d1') = 1,
         'the teacher sees their bookings';
  assert (select reschedule_requested_at is not null from public.conference_bookings where event_id = '10000000-0000-0000-0000-0000000000d1'),
         'the teacher sees who was emailed a link to pick a new time';
  declare ok boolean := false;
  begin
    begin
      update public.conference_bookings set reschedule_requested_at = null where event_id = '10000000-0000-0000-0000-0000000000d1';
    exception when insufficient_privilege then ok := true;
    end;
    assert ok, 'only the server marks who was emailed a link';
  end;
  delete from public.conference_bookings where event_id = '10000000-0000-0000-0000-0000000000d1';
end $$;
reset role;
do $$
declare
  t uuid;
  ok boolean := false;
begin
  assert (select count(*) from public.conference_bookings where event_id = '10000000-0000-0000-0000-0000000000d1') = 0,
         'the host can cancel a booking';
  -- Cancel by link.
  t := public.book_conference('10000000-0000-0000-0000-0000000000d1', ((current_date + 3) + time '15:15') at time zone 'America/Chicago',
                              'Dee Fox', '[{"name": "Ann Fox", "email": "ann@example.com"}]', null, null);
  perform public.cancel_conference_booking(t);
  assert not exists (select 1 from public.conference_bookings where access_token = t), 'a family cancels by link';
  -- Drafts take no bookings.
  update public.events set status = 'draft' where id = '10000000-0000-0000-0000-0000000000d1';
  begin
    perform public.book_conference('10000000-0000-0000-0000-0000000000d1', ((current_date + 3) + time '15:15') at time zone 'America/Chicago',
                                   'Dee Fox', '[{"name": "Ann Fox", "email": "ann@example.com"}]', null, null);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'an unpublished conference takes no bookings';
  assert (select count(*) from public.conference_open_times('conf-d1')) = 0, 'and lists no times';
  -- Purged 30 days after.
  update public.events set status = 'published' where id = '10000000-0000-0000-0000-0000000000d1';
  perform public.book_conference('10000000-0000-0000-0000-0000000000d1', ((current_date + 3) + time '15:15') at time zone 'America/Chicago',
                                 'Dee Fox', '[{"name": "Ann Fox", "email": "ann@example.com"}]', null, null);
  update public.events set starts_on = current_date - 40, ends_on = current_date - 40 where id = '10000000-0000-0000-0000-0000000000d1';
  assert public.purge_conference_bookings() = 1, 'bookings are deleted 30 days after the conference';
end $$;
delete from public.events where id = '10000000-0000-0000-0000-0000000000d1';

-- ---------------------------------------------------------------------------
-- Free teacher accounts: by invitation, conferences only
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('0000000a-0000-0000-0000-000000000001', 'teacher@example.com', '{}'),
  ('0000000a-0000-0000-0000-000000000002', 'uninvited@example.com', '{}');
set role authenticated;
-- Without an invitation, nobody makes a teacher account (or an organization).
set request.jwt.claims = '{"sub":"0000000a-0000-0000-0000-000000000002","email":"uninvited@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.create_teacher_account('Una Uninvited', 'Oak Elementary', 'America/Chicago');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'a teacher account needs an invitation';
  ok := false;
  begin
    perform public.create_organization('Una Boosters', 'una-boosters');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'so does an organization';
end $$;
reset role;
insert into public.host_invitations (email) values ('teacher@example.com');
set role authenticated;
set request.jwt.claims = '{"sub":"0000000a-0000-0000-0000-000000000001","email":"teacher@example.com"}';
do $$
declare
  org public.organizations;
  ok boolean := false;
begin
  begin
    perform public.create_teacher_account('Tia Teacher', '', 'America/Chicago');
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'a teacher account needs a school';
  ok := false;
  begin
    perform public.create_teacher_account('Tia Teacher', 'Oak Elementary', 'Not/AZone');
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'a teacher account needs a real time zone';

  org := public.create_teacher_account('Tia Teacher', 'Oak Elementary', 'America/Chicago');
  assert org.account_kind = 'teacher' and org.school = 'Oak Elementary', 'an invited teacher sets up their account';
  assert org.subscription_status = 'none', 'with no plan: one free conference, weekly hours stay premium';
  assert (select full_name from public.profiles where id = auth.uid()) = 'Tia Teacher', 'their name is saved';
  ok := false;
  begin
    perform public.create_teacher_account('Tia Teacher', 'Oak Elementary', 'America/Chicago');
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'one account per person';

  insert into public.events (organization_id, name, slug, event_type, starts_on, ends_on, window_start, window_end, venue_address)
  values (org.id, 'Fall Conferences', 'tia-fall', 'conference', current_date + 5, current_date + 5,
          now() + interval '5 days', now() + interval '5 days 3 hours', '');
  ok := false;
  begin
    insert into public.events (organization_id, name, slug, event_type, starts_on, ends_on, window_start, window_end, venue_address)
    values (org.id, 'Fun Run', 'tia-run', 'volunteer', current_date + 5, current_date + 5,
            now() + interval '5 days', now() + interval '5 days 3 hours', '1 Oak St');
  exception when insufficient_privilege then ok := true;
  end;
  assert not ok, 'teacher accounts can set up other kinds of events to try';
  ok := false;
  begin
    update public.events set status = 'published' where slug = 'tia-run';
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'teacher accounts publish conferences only';
  delete from public.events where slug = 'tia-run';

  ok := false;
  begin
    update public.organizations set account_kind = 'standard' where id = org.id;
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'a teacher can''t upgrade their own account';
end $$;
reset role;
do $$ begin
  assert (select used_at is not null from public.host_invitations where email = 'teacher@example.com'), 'the teacher''s invitation is used';
end $$;
set role authenticated;
-- A host with an organization can't also make a teacher account.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.create_teacher_account('Hana Host', 'Oak Elementary', 'America/Chicago');
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'people who already host can''t make a second account';
end $$;
set role anon;
do $$
declare ok boolean := false;
begin
  begin
    perform public.create_teacher_account('Anon', 'Oak Elementary', 'America/Chicago');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'signing up needs a sign-in';
end $$;
reset role;
do $$
declare ok boolean := false;
begin
  -- Other kinds of events on a teacher account are try-it events, and the
  -- outside-invitation rule holds even for the server.
  insert into public.events (organization_id, name, slug, event_type, starts_on, ends_on, window_start, window_end, venue_address)
  values ((select id from public.organizations where school = 'Oak Elementary'), 'Band Day', 'tia-band', 'band_contest',
          current_date + 5, current_date + 5, now() + interval '5 days', now() + interval '5 days 3 hours', '1 Oak St');
  assert public.event_is_trial((select id from public.events where slug = 'tia-band')), 'a band contest is a try-it event for a teacher';
  begin
    insert into public.band_invitations (event_id, email) values ((select id from public.events where slug = 'tia-band'), 'dir@example.com');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'the outside-invitation rule holds for everyone';
  delete from public.events where slug = 'tia-band';
end $$;

-- ---------------------------------------------------------------------------
-- Admin tools for teacher accounts: pipeline card, suspend, upgrade
-- ---------------------------------------------------------------------------
select set_config('test.tia_org', id::text, false) from public.organizations where school = 'Oak Elementary';
do $$ begin
  assert (select status from public.pilot_requests
           where organization_id = current_setting('test.tia_org')::uuid) = 'teacher',
         'a teacher sign-up adds a Teacher (free) pipeline card';
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"0000000a-0000-0000-0000-000000000001","email":"teacher@example.com"}';
do $$
declare
  org uuid := current_setting('test.tia_org')::uuid;
  ok boolean := false;
begin
  begin
    perform public.admin_upgrade_teacher(org, 'event', null);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'a teacher can''t upgrade their own account';
  ok := false;
  begin
    perform public.admin_unsuspend_account(org, null);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'only admins can unsuspend';
end $$;
reset role;
update public.events set status = 'published' where slug = 'tia-fall';
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-000000000006');
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$
declare
  org uuid := current_setting('test.tia_org')::uuid;
begin
  assert public.admin_suspend_account(org, 'Spam') = 1, 'suspending unpublishes the account''s events';
end $$;
reset role;
do $$
declare
  org uuid := current_setting('test.tia_org')::uuid;
  ok boolean := false;
begin
  assert (select status from public.events where slug = 'tia-fall') = 'draft', 'the conference is offline';
  assert exists (select 1 from public.admin_log where organization_id = org and action = 'account_suspended'), 'suspending is logged';
  begin
    update public.events set status = 'published' where slug = 'tia-fall';
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'a suspended account can''t publish';
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$
declare
  org uuid := current_setting('test.tia_org')::uuid;
begin
  perform public.admin_unsuspend_account(org, null);
  perform public.admin_upgrade_teacher(org, 'event', 'Joined the pilot');
end $$;
reset role;
do $$
declare
  org uuid := current_setting('test.tia_org')::uuid;
begin
  assert (select account_kind from public.organizations where id = org) = 'standard', 'an admin upgrades a teacher account';
  assert (select status from public.pilot_requests where organization_id = org) = 'set_up', 'its pipeline card moves to Set up';
  update public.events set status = 'published' where slug = 'tia-fall';
  insert into public.events (organization_id, name, slug, event_type, starts_on, ends_on, window_start, window_end, venue_address)
  values (org, 'Fun Run', 'tia-run2', 'volunteer', current_date + 5, current_date + 5,
          now() + interval '5 days', now() + interval '5 days 3 hours', '1 Oak St');
end $$;
delete from public.platform_admins where user_id = '00000000-0000-0000-0000-000000000006';

-- Penetration test hardening (20261129000000_security_hardening.sql) ---------
-- An invitation can't be re-sent within 5 minutes, and one organization can't
-- send more than 40 invitation emails an hour (even by cancelling and re-inviting).
reset role;
insert into public.invitations (event_id, email, role, invited_by)
values ('10000000-0000-0000-0000-00000000000a', 'flood@example.com', 'volunteer_director', '00000000-0000-0000-0000-000000000001');
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare ok boolean := false;
begin
  perform public.prepare_invitation_email((select id from public.invitations where email = 'flood@example.com'));
  begin
    perform public.prepare_invitation_email((select id from public.invitations where email = 'flood@example.com'));
  exception when raise_exception then ok := true;
  end;
  assert ok, 'the same invitation can''t be re-sent within 5 minutes';
end $$;
reset role;
update public.invitations set sent_at = null where email = 'flood@example.com';
insert into public.invitation_sends (organization_id)
select e.organization_id from public.events e, generate_series(1, 40) where e.id = '10000000-0000-0000-0000-00000000000a';
set role authenticated;
do $$
declare ok boolean := false;
begin
  begin
    perform public.prepare_invitation_email((select id from public.invitations where email = 'flood@example.com'));
  exception when raise_exception then ok := true;
  end;
  assert ok, 'an organization can''t send more than 40 invitation emails an hour';
end $$;
-- Nobody can read the send records directly.
do $$
declare ok boolean := false;
begin
  begin
    perform 1 from public.invitation_sends;
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'invitation send records are private';
end $$;
reset role;
delete from public.invitation_sends;
delete from public.invitations where email = 'flood@example.com';

-- Visitors who aren't signed in have no write permission on any table.
set role anon;
do $$
declare
  t text;
  ok boolean;
begin
  foreach t in array array['volunteers', 'parent_registrations', 'parent_registration_adults', 'parent_list_downloads',
                           'parent_event_totals', 'parent_report_emails', 'conference_bookings', 'events', 'organizations',
                           'organization_members', 'profiles', 'bands', 'invitations'] loop
    ok := false;
    begin
      execute format('delete from public.%I', t);
    exception when insufficient_privilege then ok := true;
    end;
    assert ok, format('anon can''t delete from %s', t);
  end loop;
  ok := false;
  begin
    insert into public.volunteers (event_id, full_name, email) values (gen_random_uuid(), 'X', 'x@example.com');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'anon can''t add volunteers directly';
end $$;
reset role;
do $$ begin
  assert not exists (
    select 1 from information_schema.role_table_grants
     where grantee = 'anon' and table_schema = 'public' and privilege_type in ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE')
  ), 'anon holds no write permission on any table';
end $$;

-- Conference outcomes (20261130000000_conference_outcomes.sql) --------------
-- The teacher marks a started meeting Met or No-show; nobody else can.
reset role;
insert into public.events (id, organization_id, name, slug, status, event_type, timezone, starts_on, ends_on, window_start, window_end, venue_address)
values ('10000000-0000-0000-0000-0000000000d2', :'org_id', 'Mr. Lee Conferences', 'conf-d2', 'published', 'conference', 'America/Chicago',
        current_date + 3, current_date + 3,
        ((current_date + 3) + time '15:00') at time zone 'America/Chicago',
        ((current_date + 3) + time '16:00') at time zone 'America/Chicago', '1 School Rd');
insert into public.conference_settings (event_id, meeting_minutes, gap_minutes, breaks, times_saved_at, meeting_mode, room)
values ('10000000-0000-0000-0000-0000000000d2', 15, 0, '[]', now(), 'in_person', 'Room 9');
select set_config('test.outcome_token', public.book_conference('10000000-0000-0000-0000-0000000000d2',
  ((current_date + 3) + time '15:00') at time zone 'America/Chicago', 'Eli Ward', '[{"name": "Sam Ward", "email": "sam@example.com"}]', null, null)::text, false) \g /dev/null
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare
  bid uuid := (select b.id from public.conference_bookings b where b.event_id = '10000000-0000-0000-0000-0000000000d2');
  ok boolean := false;
begin
  begin
    perform public.set_conference_outcome(bid, 'met');
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'a meeting can''t be marked before it starts';
end $$;
reset role;
update public.conference_bookings set starts_at = now() - interval '10 minutes' where access_token = current_setting('test.outcome_token')::uuid;
set role authenticated;
do $$
declare
  bid uuid := (select b.id from public.conference_bookings b where b.event_id = '10000000-0000-0000-0000-0000000000d2');
  ok boolean := false;
begin
  perform public.set_conference_outcome(bid, 'met');
  assert (select outcome from public.conference_bookings where conference_bookings.id = bid) = 'met', 'the teacher marks a meeting Met';
  perform public.set_conference_outcome(bid, 'no_show');
  assert (select outcome from public.conference_bookings where conference_bookings.id = bid) = 'no_show', 'and changes it to No-show';
  begin
    perform public.set_conference_outcome(bid, 'late');
  exception when sqlstate '22023' then ok := true;
  end;
  assert ok, 'only Met or No-show';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.set_conference_outcome((select id from public.conference_bookings limit 1), 'met');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'strangers can''t mark meetings';
end $$;
reset role;
do $$
declare
  ok boolean := false;
  -- The stranger can't see the booking's id, so try it with the real one too.
  real_id uuid := (select id from public.conference_bookings where access_token = current_setting('test.outcome_token')::uuid);
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}', true);
  begin
    perform public.set_conference_outcome(real_id, 'met');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'strangers can''t mark a meeting even with its id';
end $$;
reset role;
do $$ begin
  assert (select outcome from public.conference_bookings where access_token = current_setting('test.outcome_token')::uuid) = 'no_show',
         'the stranger changed nothing';
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  perform public.set_conference_outcome((select id from public.conference_bookings where event_id = '10000000-0000-0000-0000-0000000000d2'), null);
  assert (select outcome is null and outcome_at is null from public.conference_bookings where event_id = '10000000-0000-0000-0000-0000000000d2'),
         'tapping again undoes it';
end $$;
reset role;
delete from public.events where id = '10000000-0000-0000-0000-0000000000d2';

-- Conference bookings: the event's hosts and co-hosts, and rescheduling
-- (20261228000000_reschedule_meetings.sql; 20261209000000 kept bookings to the
-- teacher who set the conference up). Another host on the account now sees and
-- manages the bookings, and can move a meeting to an open time or a typed-in one.
insert into public.organization_members (organization_id, user_id, role)
values (:'org_id', '00000000-0000-0000-0000-000000000009', 'admin');
insert into public.events (id, organization_id, name, slug, status, event_type, timezone, starts_on, ends_on, window_start, window_end, venue_address, created_by)
values ('10000000-0000-0000-0000-0000000000d3', :'org_id', 'Ms. Park Conferences', 'conf-d3', 'published', 'conference', 'America/Chicago',
        current_date + 3, current_date + 3,
        ((current_date + 3) + time '15:00') at time zone 'America/Chicago',
        ((current_date + 3) + time '16:00') at time zone 'America/Chicago', '1 School Rd', '00000000-0000-0000-0000-000000000001');
insert into public.conference_settings (event_id, meeting_minutes, gap_minutes, breaks, times_saved_at, meeting_mode, room)
values ('10000000-0000-0000-0000-0000000000d3', 15, 0, '[]', now(), 'in_person', 'Room 3');
select set_config('test.park_token', public.book_conference('10000000-0000-0000-0000-0000000000d3',
  ((current_date + 3) + time '15:00') at time zone 'America/Chicago', 'Ivy Chen', '[{"name": "Lin Chen", "email": "lin@example.com"}]', null, 'Math')::text, false) \g /dev/null
select set_config('test.park_token2', public.book_conference('10000000-0000-0000-0000-0000000000d3',
  ((current_date + 3) + time '15:15') at time zone 'America/Chicago', 'Max Lee', '[{"name": "Ana Lee", "email": "ana@example.com"}]', null, null)::text, false) \g /dev/null
select set_config('test.ivy', (select id::text from public.conference_bookings where access_token = current_setting('test.park_token')::uuid), false) \g /dev/null
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000009","email":"cohost@example.com"}';
do $$
declare
  ev  uuid := '10000000-0000-0000-0000-0000000000d3';
  ivy uuid := current_setting('test.ivy')::uuid;
  at3 timestamptz := ((current_date + 3) + time '15:00') at time zone 'America/Chicago';
  ok  boolean;
begin
  assert public.is_conference_teacher(ev), 'another host on the account runs its conferences too';
  assert (select count(*) from public.conference_bookings where event_id = ev) = 2, 'and reads the bookings';

  perform public.reschedule_conference_booking(ivy, ((current_date + 3) + time '17:10') at time zone 'America/Chicago');
  reset role;
  assert (select starts_at = ((current_date + 3) + time '17:10') at time zone 'America/Chicago' and calendar_sequence = 1
            from public.conference_bookings where id = ivy),
         'a co-host moves a meeting to a typed-in time after hours (and the calendar invite updates)';
  set local role authenticated;
  assert exists (select 1 from public.conference_open_times('conf-d3') t where t.starts_at = at3), 'its old time opens up';

  perform public.reschedule_conference_booking(ivy, ((current_date + 3) + time '15:37') at time zone 'America/Chicago');
  assert not exists (select 1 from public.conference_open_times('conf-d3') t
                      where t.starts_at in (at3 + interval '30 minutes', at3 + interval '45 minutes')),
         'families aren''t offered times that overlap a typed-in meeting';
  assert exists (select 1 from public.conference_open_times('conf-d3') t where t.starts_at = at3), 'but are offered the rest';

  ok := false;
  begin
    perform public.reschedule_conference_booking(ivy, ((current_date + 3) + time '15:20') at time zone 'America/Chicago');
  exception when others then ok := sqlerrm = 'That time overlaps another meeting. Pick another.';
  end;
  assert ok, 'a reschedule can''t overlap another meeting';
  ok := false;
  begin
    perform public.reschedule_conference_booking(ivy, ((current_date + 4) + time '15:00') at time zone 'America/Chicago');
  exception when others then ok := sqlerrm = 'Pick a day within the event''s dates.';
  end;
  assert ok, 'or fall outside the event''s days';
  ok := false;
  begin
    perform public.reschedule_conference_booking(ivy, now() - interval '1 hour');
  exception when others then ok := sqlerrm = 'Pick a time that hasn''t passed yet.';
  end;
  assert ok, 'or be in the past';
end $$;
reset role;
do $$
declare
  at3 timestamptz := ((current_date + 3) + time '15:00') at time zone 'America/Chicago';
  ok  boolean := false;
begin
  begin
    perform public.change_conference_booking(current_setting('test.park_token2')::uuid, at3 + interval '45 minutes', null);
  exception when others then ok := sqlerrm = 'That time was just taken. Please pick another.';
  end;
  assert ok, 'a family can''t change into a time that overlaps a typed-in meeting';
  perform public.change_conference_booking(current_setting('test.park_token2')::uuid, at3, null);
  assert (select starts_at = at3 from public.conference_bookings where access_token = current_setting('test.park_token2')::uuid),
         'but can change to an open time';
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$
declare ok boolean := false;
begin
  assert public.conference_booked_count('10000000-0000-0000-0000-0000000000d3') is null, 'strangers get no count';
  assert (select count(*) from public.conference_bookings where event_id = '10000000-0000-0000-0000-0000000000d3') = 0,
         'or bookings';
  begin
    perform public.reschedule_conference_booking('00000000-0000-0000-0000-000000000000', now() + interval '1 day');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'and can''t reschedule';
end $$;
reset role;
do $$
declare ok boolean := false;
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}', true);
  begin
    perform public.reschedule_conference_booking(current_setting('test.ivy')::uuid,
      ((current_date + 3) + time '15:30') at time zone 'America/Chicago');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'not even a real meeting they can''t see';
end $$;
reset role;
update public.conference_bookings set starts_at = now() - interval '10 minutes' where access_token = current_setting('test.park_token')::uuid;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000009","email":"cohost@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.reschedule_conference_booking(current_setting('test.ivy')::uuid, now() + interval '1 hour');
  exception when others then ok := sqlerrm = 'This meeting has already started, so it can''t be moved.';
  end;
  assert ok, 'a meeting that has started can''t be moved';
  perform public.set_conference_outcome(current_setting('test.ivy')::uuid, 'met');
  delete from public.conference_bookings where event_id = '10000000-0000-0000-0000-0000000000d3';
  assert (select count(*) from public.conference_bookings where event_id = '10000000-0000-0000-0000-0000000000d3') = 0,
         'a co-host marks and cancels meetings too';
end $$;
reset role;
delete from public.events where id = '10000000-0000-0000-0000-0000000000d3';
delete from public.organization_members where user_id = '00000000-0000-0000-0000-000000000009';

-- Conference bookings follow the day (20261210000000_conference_bookings_follow_day.sql)
-- Changing a conference's day moves each booking to the new day at the same
-- time of day, and bumps its calendar sequence for the updated invites.
insert into public.events (id, organization_id, name, slug, status, event_type, timezone, starts_on, ends_on, window_start, window_end, venue_address, created_by)
values ('10000000-0000-0000-0000-0000000000d4', :'org_id', 'Moving Conferences', 'conf-d4', 'published', 'conference', 'America/Chicago',
        current_date + 3, current_date + 3,
        ((current_date + 3) + time '15:00') at time zone 'America/Chicago',
        ((current_date + 3) + time '16:00') at time zone 'America/Chicago', '1 School Rd', '00000000-0000-0000-0000-000000000001');
insert into public.conference_settings (event_id, meeting_minutes, gap_minutes, breaks, times_saved_at, meeting_mode, room)
values ('10000000-0000-0000-0000-0000000000d4', 15, 0, '[]', now(), 'in_person', 'Room 4');
select set_config('test.move_token', public.book_conference('10000000-0000-0000-0000-0000000000d4',
  ((current_date + 3) + time '15:15') at time zone 'America/Chicago', 'Max Ruiz', '[{"name": "Ana Ruiz", "email": "ana@example.com"}]', null, null)::text, false) \g /dev/null
update public.conference_bookings set reminded_at = now() where access_token = current_setting('test.move_token')::uuid;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.move_conference_bookings('10000000-0000-0000-0000-0000000000d4', 'UTC');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'nobody calls move_conference_bookings directly';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  perform public.reschedule_event('10000000-0000-0000-0000-0000000000d4', current_date + 5, current_date + 5,
    ((current_date + 5) + time '15:00') at time zone 'America/Chicago',
    ((current_date + 5) + time '16:00') at time zone 'America/Chicago', 'America/Chicago');
end $$;
reset role;
do $$ begin
  assert (select starts_at from public.conference_bookings where access_token = current_setting('test.move_token')::uuid)
         = ((current_date + 5) + time '15:15') at time zone 'America/Chicago',
         'a booking moves to the conference''s new day at the same time';
  assert (select calendar_sequence = 1 and reminded_at is null from public.conference_bookings where access_token = current_setting('test.move_token')::uuid),
         'a moved booking gets a new calendar sequence and a fresh reminder';
end $$;
-- A booking left on another day (before this fix) lands on the conference's
-- day the next time the day changes.
update public.conference_bookings set starts_at = ((current_date + 9) + time '15:30') at time zone 'America/Chicago'
 where access_token = current_setting('test.move_token')::uuid;
update public.events set starts_on = current_date + 6, ends_on = current_date + 6,
       window_start = ((current_date + 6) + time '15:00') at time zone 'America/Chicago',
       window_end = ((current_date + 6) + time '16:00') at time zone 'America/Chicago'
 where id = '10000000-0000-0000-0000-0000000000d4';
do $$ begin
  assert (select starts_at from public.conference_bookings where access_token = current_setting('test.move_token')::uuid)
         = ((current_date + 6) + time '15:30') at time zone 'America/Chicago',
         'a stray booking lands on the conference''s day';
end $$;
delete from public.events where id = '10000000-0000-0000-0000-0000000000d4';

-- ---------------------------------------------------------------------------
-- Children's details: the 30 days are counted in the event's own time zone.
-- Kiritimati (UTC+14) and Pago Pago (UTC-11) are always 1 or 2 calendar days
-- apart, so with the same end date one is past 30 days and the other isn't.
-- ---------------------------------------------------------------------------
insert into public.events (id, organization_id, name, slug, event_type, timezone, starts_on, ends_on, window_start, window_end, venue_address)
select x.id, :'org_id', x.name, x.slug, x.kind::public.event_type, x.tz,
       (now() at time zone 'Pacific/Kiritimati')::date - 31, (now() at time zone 'Pacific/Kiritimati')::date - 31,
       now() - interval '32 days', now() - interval '32 days' + interval '3 hours', '1 School Rd'
  from (values
    ('10000000-0000-0000-0000-0000000000e1'::uuid, 'East visit', 'tz-east-visit', 'school_visit', 'Pacific/Kiritimati'),
    ('10000000-0000-0000-0000-0000000000e2'::uuid, 'West visit', 'tz-west-visit', 'school_visit', 'Pacific/Pago_Pago'),
    ('10000000-0000-0000-0000-0000000000e3'::uuid, 'East conference', 'tz-east-conf', 'conference', 'Pacific/Kiritimati'),
    ('10000000-0000-0000-0000-0000000000e4'::uuid, 'West conference', 'tz-west-conf', 'conference', 'Pacific/Pago_Pago')
  ) as x(id, name, slug, kind, tz);
insert into public.parent_registrations (event_id, parent_name, email, phone, children)
select id, 'Pat Lee', 'pat@example.com', '+15125550100', '[{"name": "Sam Lee", "teacher": "Ms. Ray", "grade": "2"}]'
  from public.events where id in ('10000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-0000000000e2');
insert into public.conference_bookings (event_id, starts_at, child_name, parents, meeting_mode)
select id, window_start, 'Sam Lee', '[{"name": "Pat Lee", "email": "pat@example.com"}]', 'in_person'
  from public.events where id in ('10000000-0000-0000-0000-0000000000e3', '10000000-0000-0000-0000-0000000000e4');
set role service_role;
do $$ begin
  assert not public.parent_data_kept('10000000-0000-0000-0000-0000000000e1'), 'past 30 days in the event''s time zone: hidden';
  assert public.parent_data_kept('10000000-0000-0000-0000-0000000000e2'), 'not yet 30 days in the event''s time zone: still shown';
  assert public.purge_parent_registrations() = 1, 'only the visit past 30 days, local time, is erased';
  assert exists (select 1 from public.parent_registrations where event_id = '10000000-0000-0000-0000-0000000000e2'), 'the other is kept';
  assert public.purge_conference_bookings() = 1, 'only the conference past 30 days, local time, is erased';
  assert exists (select 1 from public.conference_bookings where event_id = '10000000-0000-0000-0000-0000000000e4'), 'the other is kept';
end $$;
reset role;
delete from public.events where id in ('10000000-0000-0000-0000-0000000000e1', '10000000-0000-0000-0000-0000000000e2',
                                       '10000000-0000-0000-0000-0000000000e3', '10000000-0000-0000-0000-0000000000e4');

-- ---------------------------------------------------------------------------
-- "Saved by" (20261203000000_event_saves.sql): each part of an event keeps its
-- last save by a host or Volunteer Lead. Saves by anyone else, background jobs
-- and joining a team don't count. Read only through event_saves(), by the
-- event's hosts and Volunteer Leads.
-- ---------------------------------------------------------------------------
set request.jwt.claims = '';
insert into public.events (id, organization_id, name, slug, event_type, status, starts_on, ends_on, window_start, window_end, venue_address)
values ('10000000-0000-0000-0000-0000000005a1', :'org_id', 'Saves Fair', 'saves-fair', 'fair', 'draft',
        current_date + 40, current_date + 40, now() + interval '40 days', now() + interval '40 days 4 hours', '5 Save Rd');
insert into public.event_staff (event_id, user_id, role) values
  ('10000000-0000-0000-0000-0000000005a1', '00000000-0000-0000-0000-000000000002', 'volunteer_director'),
  ('10000000-0000-0000-0000-0000000005a1', '00000000-0000-0000-0000-000000000003', 'section_lead');
insert into public.stations (id, event_id, name, station_type) values
  ('20000000-0000-0000-0000-0000000005a1', '10000000-0000-0000-0000-0000000005a1', 'Gate', 'passive');
do $$ begin
  assert not exists (select 1 from public.event_saves where event_id = '10000000-0000-0000-0000-0000000005a1'),
         'changes with nobody signed in (background jobs) aren''t saves';
end $$;

-- Someone who doesn't manage the event (a Section Lead, a band director, a stranger) never shows as a save.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
insert into public.fair_zones (event_id, name) values ('10000000-0000-0000-0000-0000000005a1', 'North');
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000005","email":"band@example.com"}';
update public.events set venue_name = 'Band field' where id = '10000000-0000-0000-0000-0000000005a1';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
insert into public.announcements (event_id, sender_id, audiences, priority, body)
values ('10000000-0000-0000-0000-0000000005a1', '00000000-0000-0000-0000-000000000006', '{volunteers}', 'routine', 'Hi');
-- Joining a team isn't editing it.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000007","email":"newlead@example.com"}';
insert into public.event_staff (event_id, user_id, role)
values ('10000000-0000-0000-0000-0000000005a1', '00000000-0000-0000-0000-000000000007', 'volunteer_director');
do $$ begin
  assert not exists (select 1 from public.event_saves where event_id = '10000000-0000-0000-0000-0000000005a1'),
         'saves by people who don''t manage the event, or joining a team, aren''t recorded';
end $$;
delete from public.event_staff where event_id = '10000000-0000-0000-0000-0000000005a1'
   and user_id = '00000000-0000-0000-0000-000000000007';

-- The host edits details and opens volunteer sign-up; the Volunteer Lead adds a shift.
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
update public.events set venue_name = 'Main lot', volunteer_signup_open = true where id = '10000000-0000-0000-0000-0000000005a1';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
insert into public.shifts (station_id, title, starts_at, ends_at, max_capacity)
values ('20000000-0000-0000-0000-0000000005a1', 'Morning', now() + interval '40 days', now() + interval '40 days 2 hours', 3);
do $$ begin
  begin
    perform public.record_event_save('10000000-0000-0000-0000-0000000005a1', 'details');
    raise exception 'FAIL: record_event_save can be called directly';
  exception when insufficient_privilege then null;
  end;
  assert (select count(*) from public.event_saves) = 0, 'the saves table isn''t readable directly';
  assert (select count(*) from public.event_saves('10000000-0000-0000-0000-0000000005a1')) = 2, 'a Volunteer Lead reads the saves';
  assert (select role = 'Volunteer Lead' and is_you from public.event_saves('10000000-0000-0000-0000-0000000005a1') where area = 'volunteers'),
         'the shift is saved by the Volunteer Lead (you)';
  assert (select name = 'Hana Host' and role = 'Host' and not is_you and managers >= 2
            from public.event_saves('10000000-0000-0000-0000-0000000005a1') where area = 'details'),
         'details are saved by the Host, by name';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$ begin
  assert (select count(*) from public.event_saves('10000000-0000-0000-0000-0000000005a1')) = 0, 'a Section Lead can''t read saves';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  assert (select count(*) from public.event_saves('10000000-0000-0000-0000-0000000005a1')) = 0, 'a stranger can''t read saves';
end $$;
set role anon;
set request.jwt.claims = '';
do $$ begin
  begin
    perform public.event_saves('10000000-0000-0000-0000-0000000005a1');
    raise exception 'FAIL: a visitor read saves';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
-- Turning sign-up on again (no change) or a sign-up count changing isn't a new save.
update public.event_saves set saved_at = now() - interval '1 day' where event_id = '10000000-0000-0000-0000-0000000005a1';
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
update public.events set volunteer_signup_open = true where id = '10000000-0000-0000-0000-0000000005a1';
reset role;
update public.shifts set registered_count = registered_count + 1 where station_id = '20000000-0000-0000-0000-0000000005a1';
do $$ begin
  assert (select bool_and(saved_at < now() - interval '12 hours') from public.event_saves
           where event_id = '10000000-0000-0000-0000-0000000005a1'), 'no-change updates aren''t saves';
end $$;
delete from public.events where id = '10000000-0000-0000-0000-0000000005a1';
do $$ begin
  assert not exists (select 1 from public.event_saves where event_id = '10000000-0000-0000-0000-0000000005a1'),
         'deleting the event removes its saves';
end $$;
set request.jwt.claims = '';

-- ---------------------------------------------------------------------------
-- Account logo for volunteer badges (20261205000000_org_logo.sql): only the
-- account's hosts set it, only into the account's own folder, and nobody
-- writes the column directly.
-- ---------------------------------------------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
select public.set_org_logo(:'org_id', :'org_id' || '/logo.png') as first_old \gset
do $$ begin
  assert (select logo_path from public.organizations where id = (select organization_id from public.organization_members
            where user_id = '00000000-0000-0000-0000-000000000001' limit 1)) like '%/logo.png', 'a host sets the account logo';
end $$;
select public.set_org_logo(:'org_id', :'org_id' || '/new.png') as old_path \gset
\if :{?old_path}
\else
  \echo 'FAIL: no previous logo path returned'
  select 1/0;
\endif
do $$ begin
  begin
    perform public.set_org_logo((select organization_id from public.organization_members
                                  where user_id = '00000000-0000-0000-0000-000000000001' limit 1), '00000000-0000-0000-0000-00000000dead/x.png');
    raise exception 'FAIL: a logo was set from another account''s folder';
  exception when invalid_parameter_value then null;
  end;
  begin
    update public.organizations set logo_path = null;
    raise exception 'FAIL: the logo column was written directly';
  exception when insufficient_privilege then null;
  end;
end $$;
-- A Volunteer Lead, a Section Lead and a stranger can't change it.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
do $$ begin
  begin
    perform public.set_org_logo((select organization_id from public.events where slug = 'future'), null);
    raise exception 'FAIL: a Volunteer Lead changed the account logo';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  begin
    perform public.set_org_logo((select organization_id from public.events where slug = 'future'), null);
    raise exception 'FAIL: a stranger changed the account logo';
  exception when insufficient_privilege then null;
  end;
end $$;
set role anon;
set request.jwt.claims = '';
do $$ begin
  begin
    perform public.set_org_logo((select id from public.organizations limit 1), null);
    raise exception 'FAIL: a visitor changed an account logo';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$ begin
  assert (select logo_path from public.organizations where id = (select organization_id from public.events where slug = 'future')) like '%/new.png',
         'the logo is unchanged by people who can''t set it';
end $$;

-- ---------------------------------------------------------------------------
-- Account color (20261206000000_org_brand_color.sql): only the account's hosts
-- set it, only as a #rrggbb color, and nobody writes the column directly.
-- ---------------------------------------------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
select public.set_org_brand_color(:'org_id', '#7a1f2b');
do $$ begin
  assert (select brand_color from public.organizations where id = (select organization_id from public.events where slug = 'future')) = '#7a1f2b',
         'a host sets the account color';
  begin
    perform public.set_org_brand_color((select organization_id from public.events where slug = 'future'), 'red; drop table events');
    raise exception 'FAIL: a color that isn''t #rrggbb was saved';
  exception when invalid_parameter_value then null;
  end;
  begin
    update public.organizations set brand_color = '#000000';
    raise exception 'FAIL: the color column was written directly';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
do $$ begin
  begin
    perform public.set_org_brand_color((select organization_id from public.events where slug = 'future'), '#000000');
    raise exception 'FAIL: a Volunteer Lead changed the account color';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  begin
    perform public.set_org_brand_color((select organization_id from public.events where slug = 'future'), '#000000');
    raise exception 'FAIL: a stranger changed the account color';
  exception when insufficient_privilege then null;
  end;
end $$;
set role anon;
set request.jwt.claims = '';
do $$ begin
  begin
    perform public.set_org_brand_color((select id from public.organizations limit 1), '#000000');
    raise exception 'FAIL: a visitor changed an account color';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$ begin
  assert (select brand_color from public.organizations where id = (select organization_id from public.events where slug = 'future')) = '#7a1f2b',
         'the color is unchanged by people who can''t set it';
end $$;

-- ---------------------------------------------------------------------------
-- Director withdraw (20261207000000_director_withdraw.sql): a director marks
-- only their own band withdrawn; nobody else can, and it can't be undone by them.
-- ---------------------------------------------------------------------------
reset role;
insert into public.bands (id, event_id, director_user_id, school_name, band_name, classification, school_address,
                          contact_email, head_director_name, head_director_email, head_director_phone,
                          student_count, chaperone_count)
values ('40000000-0000-0000-0000-0000000000dd', '10000000-0000-0000-0000-00000000000a',
        '00000000-0000-0000-0000-000000000005', 'West HS', 'Westwind Winds', '5A', 'addr',
        'band@example.com', 'Bo Band', 'band@example.com', '+15125550105', 60, 8);
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  begin
    perform public.withdraw_my_band('40000000-0000-0000-0000-0000000000dd');
    raise exception 'FAIL: a stranger withdrew someone else''s band';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  begin
    perform public.withdraw_my_band('40000000-0000-0000-0000-0000000000dd');
    raise exception 'FAIL: a host used the director''s withdraw';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000005","email":"band@example.com"}';
select public.withdraw_my_band('40000000-0000-0000-0000-0000000000dd');
-- Undoing it isn't theirs to do: a direct write fails or changes nothing (checked below).
do $$ begin
  begin
    update public.bands set scratched_at = null where id = '40000000-0000-0000-0000-0000000000dd';
  exception when insufficient_privilege then null;
  end;
end $$;
set role anon;
set request.jwt.claims = '';
do $$ begin
  begin
    perform public.withdraw_my_band('40000000-0000-0000-0000-000000000001');
    raise exception 'FAIL: a visitor withdrew a band';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$ begin
  assert (select scratched_at from public.bands where id = '40000000-0000-0000-0000-0000000000dd') is not null,
         'the director withdrew their band, and only the organizer can undo it';
end $$;

-- ---------------------------------------------------------------------------
-- Pending band registrations (20261208000000_pending_band_registrations.sql):
-- only our server touches them. Visitors and signed-in people can't read,
-- add, or change one.
-- ---------------------------------------------------------------------------
reset role;
insert into public.pending_band_registrations (event_id, email, details)
values ('10000000-0000-0000-0000-00000000000a', 'someone@example.com', '{"band_name":"Waiting Winds"}');
set role anon;
set request.jwt.claims = '';
do $$ begin
  begin
    perform 1 from public.pending_band_registrations;
    raise exception 'FAIL: a visitor read pending registrations';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.pending_band_registrations (event_id, email, details)
    values ('10000000-0000-0000-0000-00000000000a', 'x@example.com', '{}');
    raise exception 'FAIL: a visitor added a pending registration';
  exception when insufficient_privilege then null;
  end;
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  begin
    perform 1 from public.pending_band_registrations;
    raise exception 'FAIL: a host read pending registrations';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"someone@example.com"}';
do $$ begin
  begin
    delete from public.pending_band_registrations;
    raise exception 'FAIL: a signed-in person deleted pending registrations';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.pending_band_registrations where email = 'someone@example.com') = 1,
         'pending registrations are untouched by browsers';
end $$;


-- ---------------------------------------------------------------------------
-- Conference weekly hours and phone calls (20261211000000_conference_weekly_hours.sql)
-- ---------------------------------------------------------------------------
insert into public.events (id, organization_id, name, slug, status, event_type, timezone, starts_on, ends_on, window_start, window_end, venue_address, created_by)
values ('10000000-0000-0000-0000-0000000000e1', :'org_id', 'Ms. Park Call Hours', 'calls-e1', 'draft', 'conference', 'America/Chicago',
        (now() at time zone 'America/Chicago')::date, (now() at time zone 'America/Chicago')::date,
        now(), now() + interval '1 hour', '', '00000000-0000-0000-0000-000000000001');
-- Every day 3 to 4, 15-minute calls, a day off, 24 hours' notice, two weeks ahead.
insert into public.conference_settings (event_id, meeting_minutes, gap_minutes, breaks, times_saved_at, meeting_mode, schedule,
                                        weekly_hours, closed_dates, min_notice_hours, max_days_ahead)
values ('10000000-0000-0000-0000-0000000000e1', 15, 0, '[]', now(), 'phone', 'weekly',
        (select jsonb_agg(jsonb_build_object('day', d, 'start', '15:00', 'end', '16:00')) from generate_series(0, 6) d),
        jsonb_build_array(((now() at time zone 'America/Chicago')::date + 3)::text), 24, 14);
do $$
declare
  ok boolean := false;
  today date := (now() at time zone 'America/Chicago')::date;
begin
  -- Weekly hours run between the first and last day.
  update public.events set ends_on = today + 60 where id = '10000000-0000-0000-0000-0000000000e1';
  begin
    update public.conference_settings set schedule = 'one_day' where event_id = '10000000-0000-0000-0000-0000000000e1';
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'a conference day has to be one day';
  ok := false;
  begin
    update public.conference_settings set weekly_hours = '[{"day": 2, "start": "16:30", "end": "15:30"}]'
     where event_id = '10000000-0000-0000-0000-0000000000e1';
  exception when check_violation then ok := true;
  end;
  assert ok, 'weekly hours have to end after they start';
  ok := false;
  begin
    update public.conference_settings set closed_dates = '["next tuesday"]' where event_id = '10000000-0000-0000-0000-0000000000e1';
  exception when check_violation then ok := true;
  end;
  assert ok, 'days off are dates';
  update public.events set status = 'published' where id = '10000000-0000-0000-0000-0000000000e1';
end $$;

set role anon;
do $$
declare
  today date := (now() at time zone 'America/Chicago')::date;
  times timestamptz[];
begin
  select array_agg(starts_at) into times from public.conference_open_times('calls-e1');
  assert (select min(t) from unnest(times) t) > now() + interval '24 hours', 'families book at least 24 hours ahead';
  assert (select max((t at time zone 'America/Chicago')::date) from unnest(times) t) <= today + 14, 'and up to two weeks ahead';
  assert not exists (select 1 from unnest(times) t where (t at time zone 'America/Chicago')::date = today + 3), 'not on a day off';
  assert (select count(*) from unnest(times) t where (t at time zone 'America/Chicago')::date = today + 5) = 4,
         'four 15-minute calls each day from 3 to 4';
end $$;
reset role;

set role service_role;
do $$
declare
  day5 timestamptz := (((now() at time zone 'America/Chicago')::date + 5) + time '15:00') at time zone 'America/Chicago';
  ok boolean := false;
  tok uuid;
begin
  begin
    perform public.book_conference('10000000-0000-0000-0000-0000000000e1', day5, 'Ivy Chen',
      '[{"name": "Lin Chen", "email": "lin@example.com"}]', null, null);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'phone calls need a number to call';
  tok := public.book_conference('10000000-0000-0000-0000-0000000000e1', day5, 'Ivy Chen',
    '[{"name": "Lin Chen", "email": "lin@example.com"}]', null, null, '(512) 555-0101');
  assert (select meeting_mode = 'phone' and call_phone = '5125550101' from public.conference_bookings where access_token = tok),
         'the family''s number is saved for the teacher to call';
  ok := false;
  begin
    perform public.book_conference('10000000-0000-0000-0000-0000000000e1', day5 + interval '15 minutes', 'ivy chen',
      '[{"name": "Lin Chen", "email": "lin@example.com"}]', null, null, '5125550101');
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'one upcoming meeting per child';
  -- Once it's past, the family can book again.
  update public.conference_bookings set starts_at = now() - interval '2 days' where access_token = tok;
  perform public.book_conference('10000000-0000-0000-0000-0000000000e1', day5 + interval '15 minutes', 'Ivy Chen',
    '[{"name": "Lin Chen", "email": "lin@example.com"}]', null, null, '5125550101');
  assert (select count(*) from public.conference_bookings where event_id = '10000000-0000-0000-0000-0000000000e1') = 2,
         'with weekly hours, a family books again after their meeting';
  ok := false;
  begin
    perform public.book_conference('10000000-0000-0000-0000-0000000000e1', now() + interval '2 hours', 'Max Ruiz',
      '[{"name": "Ana Ruiz", "email": "ana@example.com"}]', null, null, '5125550102');
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'not inside the notice';

  -- Children's details go 30 days after each meeting, not after the last day.
  update public.conference_bookings set starts_at = now() - interval '32 days' where access_token = tok;
  assert public.purge_conference_bookings() = 1, 'a weekly meeting is deleted 30 days after it';
  assert (select count(*) from public.conference_bookings where event_id = '10000000-0000-0000-0000-0000000000e1') = 1,
         'and the upcoming one is kept';
end $$;
reset role;
do $$
declare before timestamptz;
begin
  before := (select starts_at from public.conference_bookings where event_id = '10000000-0000-0000-0000-0000000000e1');
  update public.events set starts_on = starts_on + 1 where id = '10000000-0000-0000-0000-0000000000e1';
  assert (select starts_at from public.conference_bookings where event_id = '10000000-0000-0000-0000-0000000000e1') = before,
         'weekly meetings stay put when the first day changes';
end $$;
delete from public.events where id = '10000000-0000-0000-0000-0000000000e1';

-- Weekly hours are premium: a free teacher account can't publish them until it has a plan.
set role authenticated;
set request.jwt.claims = '{"sub":"0000000a-0000-0000-0000-000000000001","email":"teacher@example.com"}';
do $$
declare
  org uuid := (select organization_id from public.organization_members where user_id = auth.uid());
  today date := (now() at time zone 'America/Chicago')::date;
  ok boolean := false;
begin
  insert into public.events (id, organization_id, name, slug, event_type, timezone, starts_on, ends_on, window_start, window_end, venue_address, created_by)
  values ('10000000-0000-0000-0000-0000000000e2', org, 'Tia Call Hours', 'tia-calls', 'conference', 'America/Chicago',
          today, today, now(), now() + interval '1 hour', '', auth.uid());
  insert into public.conference_settings (event_id, meeting_minutes, times_saved_at, meeting_mode, schedule, weekly_hours)
  values ('10000000-0000-0000-0000-0000000000e2', 15, now(), 'phone', 'weekly', '[{"day": 2, "start": "15:00", "end": "16:00"}]');
  update public.events set ends_on = today + 30 where id = '10000000-0000-0000-0000-0000000000e2';
  begin
    update public.events set status = 'published' where id = '10000000-0000-0000-0000-0000000000e2';
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'weekly hours need a plan';
end $$;
reset role;
update public.organizations set subscription_status = 'comped', free_until = null
 where id = (select organization_id from public.events where id = '10000000-0000-0000-0000-0000000000e2');
set role authenticated;
do $$ begin
  update public.events set status = 'published' where id = '10000000-0000-0000-0000-0000000000e2';
  assert (select status = 'published' from public.events where id = '10000000-0000-0000-0000-0000000000e2'),
         'with a plan, weekly hours publish';
end $$;
reset role;
delete from public.events where id = '10000000-0000-0000-0000-0000000000e2';

-- ---------------------------------------------------------------------------
-- Who gets an event's notifications (20261230000000): one row per kind of
-- email, hosts only, and only plain email addresses, at most five.
-- ---------------------------------------------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  insert into public.event_notification_recipients (event_id, kind, member_ids, extra_emails)
  values ('10000000-0000-0000-0000-00000000000a', 'volunteer_digest', array['00000000-0000-0000-0000-000000000001']::uuid[], array['office@school.org']);
  assert (select extra_emails = array['office@school.org'] from public.event_notification_recipients where event_id = '10000000-0000-0000-0000-00000000000a'),
         'a host picks who gets notifications';
  begin
    insert into public.event_notification_recipients (event_id, kind) values ('10000000-0000-0000-0000-00000000000a', 'everything');
    raise exception 'FAIL: an unknown kind of notification was saved';
  exception when check_violation then null;
  end;
  begin
    update public.event_notification_recipients set extra_emails = array['x@y.org>, evil@z.org'] where event_id = '10000000-0000-0000-0000-00000000000a';
    raise exception 'FAIL: an address with extra recipients was saved';
  exception when check_violation then null;
  end;
  begin
    update public.event_notification_recipients set extra_emails = array['a@x.org','b@x.org','c@x.org','d@x.org','e@x.org','f@x.org']
     where event_id = '10000000-0000-0000-0000-00000000000a';
    raise exception 'FAIL: more than five other addresses were saved';
  exception when check_violation then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
do $$ begin
  assert not exists (select 1 from public.event_notification_recipients), 'a Volunteer Lead can''t see who gets notifications';
  update public.event_notification_recipients set extra_emails = array['vl@example.com'] where event_id = '10000000-0000-0000-0000-00000000000a';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  assert not exists (select 1 from public.event_notification_recipients), 'a stranger can''t see who gets notifications';
  begin
    insert into public.event_notification_recipients (event_id, kind, extra_emails) values ('10000000-0000-0000-0000-00000000000b', 'bookings', array['phish@example.com']);
    raise exception 'FAIL: a stranger added themselves to an event''s notifications';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$ begin
  assert (select extra_emails = array['office@school.org'] from public.event_notification_recipients where event_id = '10000000-0000-0000-0000-00000000000a'),
         'the Volunteer Lead''s change didn''t apply';
end $$;
set role anon;
do $$ begin
  begin
    perform 1 from public.event_notification_recipients;
    raise exception 'FAIL: the public read who gets notifications';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
delete from public.event_notification_recipients;

-- A dropped sign-up is noted for the daily summary; only the server can read the note.
do $$
declare a record;
begin
  select va.id, va.shift_id, v.full_name into a
    from public.volunteer_assignments va join public.volunteers v on v.id = va.volunteer_id limit 1;
  if a.id is null then raise notice 'no sign-up to test the dropped-shift note on'; return; end if;
  begin
    delete from public.volunteer_assignments where id = a.id;
    assert exists (select 1 from public.volunteer_dropped_shifts where shift_id = a.shift_id and full_name = a.full_name),
           'a cancelled sign-up is noted for the daily summary';
    raise exception 'undo the test delete';
  exception when raise_exception then
    if sqlerrm <> 'undo the test delete' then raise; end if;
  end;
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  perform 1 from public.volunteer_dropped_shifts;
  raise exception 'FAIL: a host read the dropped sign-ups table directly';
exception when insufficient_privilege then null;
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- Event email settings (where replies go): Hosts only, never the public or
-- the event team, and only a plain email address.
-- ---------------------------------------------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  insert into public.event_email_settings (event_id, replies, reply_to)
  values ('10000000-0000-0000-0000-00000000000a', true, 'info@boosters.org');
  assert (select reply_to from public.event_email_settings where event_id = '10000000-0000-0000-0000-00000000000a') = 'info@boosters.org',
         'a host saves where replies go';
  update public.event_email_settings set replies = false where event_id = '10000000-0000-0000-0000-00000000000a';
  assert (select not replies from public.event_email_settings where event_id = '10000000-0000-0000-0000-00000000000a'),
         'a host turns replies off';
  begin
    update public.event_email_settings set reply_to = 'x@y.org>, evil@z.org' where event_id = '10000000-0000-0000-0000-00000000000a';
    raise exception 'FAIL: a reply address with extra recipients was saved';
  exception when check_violation then null;
  end;
end $$;
-- Volunteer Lead, Section Lead and a stranger: can't see or change it.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
do $$ begin
  assert not exists (select 1 from public.event_email_settings), 'a Volunteer Lead can''t read where replies go';
  update public.event_email_settings set reply_to = 'vl@example.com' where event_id = '10000000-0000-0000-0000-00000000000a';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$ begin
  assert not exists (select 1 from public.event_email_settings), 'a Section Lead can''t read where replies go';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  assert not exists (select 1 from public.event_email_settings), 'a stranger can''t read where replies go';
  begin
    insert into public.event_email_settings (event_id, replies, reply_to)
    values ('10000000-0000-0000-0000-00000000000b', true, 'phish@example.com');
    raise exception 'FAIL: a stranger set where an event''s replies go';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$ begin
  assert (select reply_to from public.event_email_settings where event_id = '10000000-0000-0000-0000-00000000000a') = 'info@boosters.org',
         'the Volunteer Lead''s change didn''t apply';
end $$;
-- Who emails come from: one of the account's hosts, never anyone else.
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  update public.event_email_settings set sender_id = '00000000-0000-0000-0000-000000000001'
   where event_id = '10000000-0000-0000-0000-00000000000a';
  assert (select sender_id from public.event_email_settings where event_id = '10000000-0000-0000-0000-00000000000a')
         = '00000000-0000-0000-0000-000000000001', 'a host names themself as who emails come from';
  begin
    -- The Volunteer Lead is on the event's team but isn't one of the account's hosts.
    update public.event_email_settings set sender_id = '00000000-0000-0000-0000-000000000002'
     where event_id = '10000000-0000-0000-0000-00000000000a';
    raise exception 'FAIL: emails were set to come from someone who isn''t a host';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
end $$;
reset role;
set role anon;
do $$ begin
  begin
    perform 1 from public.event_email_settings;
    raise exception 'FAIL: the public read event email settings';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.calendar_entries(array[]::uuid[], false);
    raise exception 'FAIL: the public called calendar_entries';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
delete from public.event_email_settings;

-- ---------------------------------------------------------------------------
-- Several ways to meet: a teacher offers any mix of in person, video and phone;
-- each family picks one the teacher offers, and a phone call needs a number.
-- ---------------------------------------------------------------------------
reset role;
insert into public.events (id, organization_id, name, slug, status, event_type, timezone, starts_on, ends_on, window_start, window_end, venue_address, created_by)
values ('10000000-0000-0000-0000-0000000000f1', :'org_id', 'Ms. Ito Conferences', 'conf-f1', 'published', 'conference', 'America/Chicago',
        current_date + 3, current_date + 3,
        ((current_date + 3) + time '15:00') at time zone 'America/Chicago',
        ((current_date + 3) + time '16:00') at time zone 'America/Chicago', '1 School Rd', '00000000-0000-0000-0000-000000000001');
insert into public.conference_settings (event_id, meeting_minutes, gap_minutes, breaks, times_saved_at, meeting_modes, room)
values ('10000000-0000-0000-0000-0000000000f1', 15, 0, '[]', now(), array['in_person', 'phone'], 'Room 9');
do $$
declare
  d    date := current_date + 3;
  s1   timestamptz := (d + time '15:00') at time zone 'America/Chicago';
  s2   timestamptz := (d + time '15:15') at time zone 'America/Chicago';
  s3   timestamptz := (d + time '15:30') at time zone 'America/Chicago';
  t_in uuid;
  t_ph uuid;
  fam  jsonb := '[{"name": "Lee Ito", "email": "lee@example.com"}]';
  ok   boolean;
begin
  assert (select meeting_mode from public.conference_settings where event_id = '10000000-0000-0000-0000-0000000000f1') = 'in_person',
         'the old single column follows the list';
  ok := false;
  begin
    perform public.book_conference('10000000-0000-0000-0000-0000000000f1', s1, 'Kai Ito', fam, 'video', null);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'a family can''t pick a way the teacher doesn''t offer';
  ok := false;
  begin
    perform public.book_conference('10000000-0000-0000-0000-0000000000f1', s1, 'Kai Ito', fam, null, null);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'with several ways, the family has to pick one';
  ok := false;
  begin
    perform public.book_conference('10000000-0000-0000-0000-0000000000f1', s1, 'Kai Ito', fam, 'phone', null);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'a phone call needs a number to call';
  t_ph := public.book_conference('10000000-0000-0000-0000-0000000000f1', s1, 'Kai Ito', fam, 'phone', null, '(512) 555-0199');
  assert (select meeting_mode = 'phone' and call_phone = '5125550199' from public.conference_bookings where access_token = t_ph),
         'a family books a phone call';
  t_in := public.book_conference('10000000-0000-0000-0000-0000000000f1', s2, 'Mia Ito', fam, 'in_person', null, '5125550199');
  assert (select meeting_mode = 'in_person' and call_phone is null from public.conference_bookings where access_token = t_in),
         'an in-person meeting keeps no number to call';
  ok := false;
  begin
    perform public.change_conference_booking(t_in, s3, 'phone');
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'switching to a phone call needs a number';
  perform public.change_conference_booking(t_in, s3, 'phone', '512-555-0123');
  assert (select meeting_mode = 'phone' and call_phone = '5125550123' and starts_at = s3
            from public.conference_bookings where access_token = t_in),
         'a family switches to a phone call';
  perform public.change_conference_booking(t_ph, s2, 'in_person');
  assert (select meeting_mode = 'in_person' and call_phone is null from public.conference_bookings where access_token = t_ph),
         'switching away from a call drops the number';
  ok := false;
  begin
    update public.conference_settings set meeting_modes = array['fax'] where event_id = '10000000-0000-0000-0000-0000000000f1';
  exception when check_violation then ok := true;
  end;
  assert ok, 'only in person, video and phone';
  ok := false;
  begin
    update public.conference_settings set meeting_modes = array['video', 'video'] where event_id = '10000000-0000-0000-0000-0000000000f1';
  exception when check_violation then ok := true;
  end;
  assert ok, 'each way once';
  ok := false;
  begin
    update public.conference_settings set meeting_modes = array[]::text[] where event_id = '10000000-0000-0000-0000-0000000000f1';
  exception when check_violation then ok := true;
  end;
  assert ok, 'at least one way';
  -- The app from before this update still sets the old column.
  update public.conference_settings set meeting_mode = 'either' where event_id = '10000000-0000-0000-0000-0000000000f1';
  assert (select meeting_modes = array['in_person', 'video'] from public.conference_settings where event_id = '10000000-0000-0000-0000-0000000000f1'),
         'the list follows the old single column';
end $$;
-- Publishing checks every way offered: adding video needs its link.
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  update public.conference_settings set meeting_modes = array['in_person', 'phone'] where event_id = '10000000-0000-0000-0000-0000000000f1';
  assert public.conference_not_ready('10000000-0000-0000-0000-0000000000f1') is null, 'in person and phone with a room is ready';
  update public.conference_settings set meeting_modes = array['phone', 'video'] where event_id = '10000000-0000-0000-0000-0000000000f1';
  assert public.conference_not_ready('10000000-0000-0000-0000-0000000000f1') = 'Add your meeting link first.',
         'adding video needs a meeting link';
end $$;
reset role;
delete from public.events where id = '10000000-0000-0000-0000-0000000000f1';

-- Tables get no access automatically (Supabase from October 30, 2026), so a
-- migration that creates one must grant it: the server's key needs every table.
do $$
declare missing text;
begin
  select string_agg(c.relname, ', ' order by c.relname) into missing
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p')
     and not has_table_privilege('service_role', c.oid, 'select, insert, update, delete');
  if missing is not null then
    raise exception 'FAIL: grant select, insert, update, delete to service_role on: %', missing;
  end if;
  -- The live database still has today's access; this keeps the tests honest about it.
  assert has_table_privilege('anon', 'public.events', 'select'), 'published events stay readable by visitors';
  assert not has_table_privilege('anon', 'public.events', 'insert'), 'visitors still can''t write';
  assert not has_table_privilege('authenticated', 'public.event_email_settings', 'insert'),
         'reply settings stay limited to their own columns';
end $$;

-- The QA outbox: only the server (its own key) reads or writes it.
do $$ begin
  assert not has_table_privilege('anon', 'public.qa_outbox', 'select'), 'visitors can''t read the QA outbox';
  assert not has_table_privilege('authenticated', 'public.qa_outbox', 'select'), 'signed-in people can''t read the QA outbox';
  assert not has_table_privilege('authenticated', 'public.qa_outbox', 'insert'), 'signed-in people can''t write to the QA outbox';
  assert has_table_privilege('service_role', 'public.qa_outbox', 'insert'), 'the server saves QA emails';
  -- QA comments and replies: the same.
  assert not has_table_privilege('anon', 'public.qa_comments', 'select'), 'visitors can''t read QA comments';
  assert not has_table_privilege('authenticated', 'public.qa_comments', 'select'), 'signed-in people can''t read QA comments';
  assert not has_table_privilege('authenticated', 'public.qa_comment_replies', 'insert'), 'signed-in people can''t write QA replies';
  assert has_table_privilege('service_role', 'public.qa_comment_replies', 'insert'), 'the server saves QA replies';
  -- Site visit counts: the same, and only the server can add to them.
  assert not has_table_privilege('anon', 'public.site_metrics', 'select'), 'visitors can''t read site visit counts';
  assert not has_table_privilege('anon', 'public.site_metrics', 'insert'), 'visitors can''t write site visit counts';
  assert not has_table_privilege('authenticated', 'public.site_metrics', 'select'), 'signed-in people can''t read site visit counts';
  assert not has_function_privilege('anon', 'public.bump_site_metric(date, text, text, text, text)', 'execute'), 'visitors can''t add to the counts directly';
  assert not has_function_privilege('authenticated', 'public.bump_site_metric(date, text, text, text, text)', 'execute'), 'signed-in people can''t add to the counts directly';
  assert has_function_privilege('service_role', 'public.bump_site_metric(date, text, text, text, text)', 'execute'), 'the server adds to the counts';
end $$;
-- Counting twice adds up, in one row; a click's label keeps it apart.
select public.bump_site_metric('2026-10-24', '/', 'Google', 'view');
select public.bump_site_metric('2026-10-24', '/', 'Google', 'view');
select public.bump_site_metric('2026-10-24', '/', 'Google', 'click', 'Header: FAQ');
do $$ begin
  assert (select count from public.site_metrics where day = '2026-10-24' and path = '/' and source = 'Google' and event = 'view') = 2,
         'two visits make a count of two';
  assert (select count from public.site_metrics where day = '2026-10-24' and event = 'click' and label = 'Header: FAQ') = 1,
         'a click is counted under its label';
  begin
    perform public.bump_site_metric('2026-10-24', '/', 'Google', 'hovered');
    raise exception 'FAIL: an unknown kind of count was saved';
  exception when check_violation then null;
  end;
end $$;
delete from public.site_metrics where day = '2026-10-24';
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  begin
    perform 1 from public.qa_outbox;
    raise exception 'FAIL: a signed-in person read the QA outbox';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.qa_comments;
    raise exception 'FAIL: a signed-in person read QA comments';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.bump_site_metric('2026-10-24', '/', 'Google', 'view');
    raise exception 'FAIL: a signed-in person added to the site visit counts';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- Conferences that don't ask for the child's name: none is kept, and a family
-- books one meeting per first parent's email
-- ---------------------------------------------------------------------------
reset role;
insert into public.events (id, organization_id, name, slug, status, event_type, timezone, starts_on, ends_on, window_start, window_end, venue_address, ask_child_name)
values ('1c000000-0000-0000-0000-000000000001', :'org_id', 'No-Name Conferences', 'conf-no-child', 'published', 'conference', 'America/Chicago',
        current_date + 3, current_date + 3,
        ((current_date + 3) + time '09:00') at time zone 'America/Chicago',
        ((current_date + 3) + time '10:00') at time zone 'America/Chicago', '1 School Rd', false);
insert into public.conference_settings (event_id, meeting_minutes, gap_minutes, breaks, times_saved_at, meeting_mode, room)
values ('1c000000-0000-0000-0000-000000000001', 20, 0, '[]', now(), 'in_person', 'Room 5');
do $$
declare
  d  date := current_date + 3;
  s1 timestamptz := (d + time '09:00') at time zone 'America/Chicago';
  s2 timestamptz := (d + time '09:20') at time zone 'America/Chicago';
  t1 uuid;
  ok boolean := false;
begin
  t1 := public.book_conference('1c000000-0000-0000-0000-000000000001', s1, 'Should Not Keep',
          '[{"name": "Dana Reyes", "email": "Dana@Example.com"}]', null, null);
  assert (select child_name is null from public.conference_bookings where access_token = t1),
         'no child''s name is kept when the teacher doesn''t ask for it';
  begin
    perform public.book_conference('1c000000-0000-0000-0000-000000000001', s2, null, '[{"name": "Dana R", "email": "dana@example.com"}]', null, null);
  exception when sqlstate 'P0001' then ok := sqlerrm like '%already have a meeting%';
  end;
  assert ok, 'one meeting per first parent''s email';
  perform public.book_conference('1c000000-0000-0000-0000-000000000001', s2, null, '[{"name": "Lee Park", "email": "lee@example.com"}]', null, null);
  -- Asking again: the child's name is required.
  update public.events set ask_child_name = true where id = '1c000000-0000-0000-0000-000000000001';
  ok := false;
  begin
    perform public.book_conference('1c000000-0000-0000-0000-000000000001', s1 + interval '40 minutes', null, '[{"name": "Mo Li", "email": "mo@example.com"}]', null, null);
  exception when sqlstate 'P0001' then ok := sqlerrm like '%child%';
  end;
  assert ok, 'with the question on, the child''s name is required';
end $$;
delete from public.events where id = '1c000000-0000-0000-0000-000000000001';

-- ---------------------------------------------------------------------------
-- Each event can switch the account's logo and color off (on by default)
-- ---------------------------------------------------------------------------
reset role;
insert into public.events (id, organization_id, name, slug, status, event_type, timezone, starts_on, ends_on, window_start, window_end, venue_address)
values ('1b000000-0000-0000-0000-000000000001', :'org_id', 'Brand Switch', 'brand-switch', 'draft', 'volunteer', 'America/Chicago',
        current_date + 3, current_date + 3, now() + interval '3 days', now() + interval '3 days 2 hours', '1 Main St');
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
update public.events set show_brand = false where id = '1b000000-0000-0000-0000-000000000001';
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
update public.events set show_brand = true where id = '1b000000-0000-0000-0000-000000000001';
reset role;
do $$
begin
  assert (select not show_brand from public.events where id = '1b000000-0000-0000-0000-000000000001'),
         'a host switches the logo off for one event, and a stranger can''t switch it back';
  assert (select show_brand from public.events where id = '10000000-0000-0000-0000-00000000000a'), 'events show it by default';
end $$;
delete from public.events where id = '1b000000-0000-0000-0000-000000000001';

-- ---------------------------------------------------------------------------
-- Volunteer history: shifts signed up and checked in per adult, per account;
-- hosts and Volunteer Leads read it; kept when volunteers are deleted;
-- hosts remove people; forgotten 2 years after their last event
-- ---------------------------------------------------------------------------
reset role;
insert into public.events (id, organization_id, name, slug, status, event_type, timezone, starts_on, ends_on, window_start, window_end, venue_address)
values
  ('1d000000-0000-0000-0000-000000000001', :'org_id', 'Spring Car Wash', 'vh-past', 'published', 'volunteer', 'America/Chicago',
   current_date - 20, current_date - 20, now() - interval '20 days', now() - interval '20 days' + interval '4 hours', '1 Main St'),
  ('1d000000-0000-0000-0000-000000000002', :'org_id', 'Fall Fair', 'vh-next', 'published', 'volunteer', 'America/Chicago',
   current_date + 20, current_date + 20, now() + interval '20 days', now() + interval '20 days 4 hours', '1 Main St');
insert into public.stations (id, event_id, name, station_type) values
  ('1d000000-0000-0000-0000-0000000000a1', '1d000000-0000-0000-0000-000000000001', 'Wash', 'passive'),
  ('1d000000-0000-0000-0000-0000000000a2', '1d000000-0000-0000-0000-000000000002', 'Tickets', 'passive');
insert into public.shifts (id, station_id, event_id, title, starts_at, ends_at, max_capacity) values
  ('1d000000-0000-0000-0000-0000000000b1', '1d000000-0000-0000-0000-0000000000a1', '1d000000-0000-0000-0000-000000000001', 'Morning',
   now() - interval '20 days', now() - interval '20 days' + interval '2 hours', 10),
  ('1d000000-0000-0000-0000-0000000000b2', '1d000000-0000-0000-0000-0000000000a1', '1d000000-0000-0000-0000-000000000001', 'Afternoon',
   now() - interval '20 days' + interval '2 hours', now() - interval '20 days' + interval '4 hours', 10),
  ('1d000000-0000-0000-0000-0000000000b3', '1d000000-0000-0000-0000-0000000000a2', '1d000000-0000-0000-0000-000000000002', 'Evening',
   now() + interval '20 days', now() + interval '20 days 2 hours', 10);
insert into public.volunteers (id, event_id, full_name, email, phone, minor) values
  ('1d000000-0000-0000-0000-0000000000c1', '1d000000-0000-0000-0000-000000000001', 'Ann Able', 'ann@example.com', '+15125550001', false),
  ('1d000000-0000-0000-0000-0000000000c2', '1d000000-0000-0000-0000-000000000001', 'Bob Bell', 'bob@example.com', '+15125550002', false),
  ('1d000000-0000-0000-0000-0000000000c3', '1d000000-0000-0000-0000-000000000001', 'Kid A.', 'kid@example.com', '+15125550003', true),
  ('1d000000-0000-0000-0000-0000000000c4', '1d000000-0000-0000-0000-000000000002', 'Ann Able', 'ann@example.com', '+15125550001', false);
insert into public.volunteer_assignments (shift_id, volunteer_id, checked_in_at) values
  ('1d000000-0000-0000-0000-0000000000b1', '1d000000-0000-0000-0000-0000000000c1', now() - interval '20 days'),
  ('1d000000-0000-0000-0000-0000000000b2', '1d000000-0000-0000-0000-0000000000c1', null),
  ('1d000000-0000-0000-0000-0000000000b1', '1d000000-0000-0000-0000-0000000000c2', now() - interval '20 days'),
  ('1d000000-0000-0000-0000-0000000000b1', '1d000000-0000-0000-0000-0000000000c3', now() - interval '20 days'),
  ('1d000000-0000-0000-0000-0000000000b3', '1d000000-0000-0000-0000-0000000000c4', null);
insert into public.event_staff (event_id, user_id, role) values
  ('1d000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'volunteer_director');
-- An old volunteer, last seen over 2 years ago.
insert into public.volunteer_history (organization_id, email, event_id, event_name, event_on, full_name, signed_up, checked_in)
values (:'org_id', 'vh-old@example.com', gen_random_uuid(), 'Old Fair', current_date - interval '3 years', 'Old Timer', 2, 2);

set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare org uuid := (select organization_id from public.events where id = '1d000000-0000-0000-0000-000000000001');
begin
  assert (select signed_up = 2 and checked_in = 1 and events = 1 from public.volunteer_report(org) where email = 'ann@example.com'),
         'a host sees Ann: 2 ended shifts signed up, 1 checked in (her upcoming shift doesn''t count yet)';
  assert (select signed_up = 1 and checked_in = 1 from public.volunteer_report(org) where email = 'bob@example.com'), 'and Bob';
  assert not exists (select 1 from public.volunteer_report(org) where email = 'kid@example.com'), 'under-18 helpers are left out';
end $$;
do $$
declare ok boolean := false;
begin
  begin
    perform 1 from public.volunteer_history;
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'hosts can''t read the history table directly';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$
declare org uuid := (select organization_id from public.events where id = '1d000000-0000-0000-0000-000000000002');
        ok boolean := false;
begin
  assert (select count(*) from public.volunteer_report(org)) >= 2, 'a Volunteer Lead on one of the account''s events sees the history';
  begin
    perform public.remove_volunteer_history(org, 'ann@example.com');
  exception when sqlstate '42501' then ok := true;
  end;
  assert ok, 'but only hosts remove people';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform 1 from public.volunteer_report((select organization_id from public.organization_members where user_id = '00000000-0000-0000-0000-000000000001' limit 1));
  exception when sqlstate '42501' then ok := true;
  end;
  assert ok, 'strangers can''t see an account''s volunteer history';
end $$;

-- The daily clean-up keeps the counts, deletes the volunteers, and forgets old history.
reset role;
select public.purge_volunteers();
do $$
begin
  assert not exists (select 1 from public.volunteers where event_id = '1d000000-0000-0000-0000-000000000001'), 'volunteers are still deleted';
  assert (select signed_up = 2 and checked_in = 1 and event_name = 'Spring Car Wash'
            from public.volunteer_history where email = 'ann@example.com'), 'Ann''s counts are kept';
  assert not exists (select 1 from public.volunteer_history where email = 'kid@example.com'), 'under-18 helpers aren''t kept';
  assert not exists (select 1 from public.volunteer_history where email = 'vh-old@example.com'), 'history over 2 years old is forgotten';
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare org uuid := (select organization_id from public.events where id = '1d000000-0000-0000-0000-000000000001');
begin
  assert (select signed_up = 2 and checked_in = 1 from public.volunteer_report(org) where email = 'ann@example.com'),
         'the report reads the same after the clean-up';
  perform public.remove_volunteer_history(org, 'Ann@Example.com');
  assert not exists (select 1 from public.volunteer_report(org) where email = 'ann@example.com'), 'a host removes Ann';
end $$;
reset role;
do $$
begin
  assert not exists (select 1 from public.volunteer_history where email = 'ann@example.com'), 'her history is deleted';
end $$;
delete from public.events where id in ('1d000000-0000-0000-0000-000000000001', '1d000000-0000-0000-0000-000000000002');
delete from public.volunteer_history where email = 'bob@example.com';
-- Without volunteer tracking in the package, nothing is kept: volunteers are simply deleted.
select set_config('app.package_change', 'on', false);
update public.organizations set package = 'schedule' where id = :'org_id';
select set_config('app.package_change', '', false);
insert into public.events (id, organization_id, name, slug, status, event_type, timezone, starts_on, ends_on, window_start, window_end, venue_address)
values ('1d000000-0000-0000-0000-000000000003', :'org_id', 'Bake Sale', 'vh-nopkg', 'published', 'volunteer', 'America/Chicago',
        current_date - 20, current_date - 20, now() - interval '20 days', now() - interval '20 days' + interval '4 hours', '1 Main St');
insert into public.stations (id, event_id, name, station_type) values
  ('1d000000-0000-0000-0000-0000000000a3', '1d000000-0000-0000-0000-000000000003', 'Table', 'passive');
insert into public.shifts (id, station_id, event_id, title, starts_at, ends_at, max_capacity) values
  ('1d000000-0000-0000-0000-0000000000b4', '1d000000-0000-0000-0000-0000000000a3', '1d000000-0000-0000-0000-000000000003', 'Morning',
   now() - interval '20 days', now() - interval '20 days' + interval '2 hours', 10);
insert into public.volunteers (id, event_id, full_name, email, phone, minor) values
  ('1d000000-0000-0000-0000-0000000000c5', '1d000000-0000-0000-0000-000000000003', 'Cal Cook', 'cal@example.com', '+15125550005', false);
insert into public.volunteer_assignments (shift_id, volunteer_id, checked_in_at) values
  ('1d000000-0000-0000-0000-0000000000b4', '1d000000-0000-0000-0000-0000000000c5', now() - interval '20 days');
select public.purge_volunteers();
do $$
begin
  assert not exists (select 1 from public.volunteers where event_id = '1d000000-0000-0000-0000-000000000003'), 'the volunteer is deleted';
  assert not exists (select 1 from public.volunteer_history where email = 'cal@example.com'),
         'and without volunteer tracking in the package, no history is kept';
end $$;
delete from public.events where id = '1d000000-0000-0000-0000-000000000003';
select set_config('app.package_change', 'on', false);
update public.organizations set package = 'event' where id = :'org_id';
select set_config('app.package_change', '', false);
delete from public.volunteer_history_removed where email = 'ann@example.com';

-- ---------------------------------------------------------------------------
-- Meetings: booked like conferences, with no child; one per main contact
-- ---------------------------------------------------------------------------
reset role;
insert into public.events (id, organization_id, name, slug, status, event_type, timezone, starts_on, ends_on, window_start, window_end, venue_address)
values ('1e000000-0000-0000-0000-000000000001', :'org_id', 'Advising Meetings', 'meet-1e', 'published', 'meeting', 'America/Chicago',
        current_date + 3, current_date + 3,
        ((current_date + 3) + time '09:00') at time zone 'America/Chicago',
        ((current_date + 3) + time '10:00') at time zone 'America/Chicago', '1 Office Rd');
insert into public.conference_settings (event_id, meeting_minutes, gap_minutes, breaks, times_saved_at, meeting_mode, room)
values ('1e000000-0000-0000-0000-000000000001', 20, 0, '[]', now(), 'in_person', 'Suite 2');
do $$
declare
  d  date := current_date + 3;
  s1 timestamptz := (d + time '09:00') at time zone 'America/Chicago';
  s2 timestamptz := (d + time '09:20') at time zone 'America/Chicago';
  t1 uuid;
  ok boolean := false;
begin
  t1 := public.book_conference('1e000000-0000-0000-0000-000000000001', s1, null,
          '[{"name": "Dana Reyes", "email": "Dana@Example.com"}, {"name": "Lee Reyes", "email": "lee@example.com"}]', null, 'Planning');
  assert (select child_name is null and parents -> 0 ->> 'email' = 'dana@example.com' from public.conference_bookings where access_token = t1),
         'a meeting is booked with no child, the main contact first';
  begin
    perform public.book_conference('1e000000-0000-0000-0000-000000000001', s2, null, '[{"name": "Dana R", "email": "dana@example.com"}]', null, null);
  exception when sqlstate 'P0001' then ok := sqlerrm like '%already have a meeting%';
  end;
  assert ok, 'one meeting per main contact';
  perform public.book_conference('1e000000-0000-0000-0000-000000000001', s2, null, '[{"name": "Lee Reyes", "email": "lee@example.com"}]', null, null);
  assert (select count(*) from public.conference_bookings where event_id = '1e000000-0000-0000-0000-000000000001') = 2,
         'someone else can book their own meeting';
  assert not exists (select 1 from public.conference_open_times('meet-1e') t where t in (s1, s2)), 'booked times aren''t offered';
  -- A meeting never keeps a child's name, even if one is sent.
  delete from public.conference_bookings where event_id = '1e000000-0000-0000-0000-000000000001' and parents -> 0 ->> 'email' = 'lee@example.com';
  t1 := public.book_conference('1e000000-0000-0000-0000-000000000001', s2, 'Some Kid', '[{"name": "Lee Reyes", "email": "lee@example.com"}]', null, null);
  assert (select child_name is null from public.conference_bookings where access_token = t1), 'a meeting never keeps a child''s name';
  ok := false;
  begin
    perform public.book_conference('1e000000-0000-0000-0000-000000000001', s1 + interval '40 minutes', null, '[]', null, null);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'a meeting needs someone to book it';
  ok := false;
  begin
    update public.events set event_type = 'conference' where id = '1e000000-0000-0000-0000-000000000001';
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'a meeting can''t become a conference';
  insert into public.pilot_requests (name, email, organization, event_types)
  values ('Mo Meet', 'mo@example.com', 'Mo Advising', array['meeting']);
  delete from public.pilot_requests where email = 'mo@example.com';
end $$;
-- Meetings need a plan to publish (no free one like a teacher's conference).
update public.events set status = 'draft' where id = '1e000000-0000-0000-0000-000000000001';
create temp table meet_plan as select subscription_status, free_until from public.organizations where id = :'org_id';
update public.organizations set subscription_status = 'none', free_until = null where id = :'org_id';
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    update public.events set status = 'published' where id = '1e000000-0000-0000-0000-000000000001';
  exception when sqlstate '42501' then ok := sqlerrm like '%plan isn''t active%';
  end;
  assert ok, 'publishing meetings needs a plan';
end $$;
reset role;
update public.organizations set subscription_status = 'comped', free_until = date '2099-01-01' where id = :'org_id';
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
update public.events set status = 'published' where id = '1e000000-0000-0000-0000-000000000001';
reset role;
do $$ begin
  assert (select status = 'published' from public.events where id = '1e000000-0000-0000-0000-000000000001'), 'with a plan, meetings publish';
end $$;
update public.organizations o set subscription_status = m.subscription_status, free_until = m.free_until
  from meet_plan m where o.id = :'org_id';
drop table meet_plan;
-- Demo mode: sample people book meetings, with no child.
delete from public.conference_bookings where event_id = '1e000000-0000-0000-0000-000000000001';
insert into public.demo_events (owner_id, event_id) values ('00000000-0000-0000-0000-000000000001', '1e000000-0000-0000-0000-000000000001');
set role service_role;
do $$
begin
  perform public.demo_seed('00000000-0000-0000-0000-000000000001', '1e000000-0000-0000-0000-000000000001', null);
  assert (select count(*) from public.conference_bookings where event_id = '1e000000-0000-0000-0000-000000000001') > 0, 'sample meetings are booked';
  assert not exists (select 1 from public.conference_bookings where event_id = '1e000000-0000-0000-0000-000000000001' and child_name is not null),
         'sample meetings have no child';
  assert not exists (select 1 from public.volunteers where event_id = '1e000000-0000-0000-0000-000000000001'), 'meetings get no volunteers';
  perform public.demo_leave('00000000-0000-0000-0000-000000000001', '1e000000-0000-0000-0000-000000000001');
end $$;
reset role;
delete from public.events where id = '1e000000-0000-0000-0000-000000000001';

-- ---------------------------------------------------------------------------
-- Packages and event passes (20261223000000_packages.sql)
-- ---------------------------------------------------------------------------
reset role;
insert into auth.users (id, email, raw_user_meta_data) values
  ('0000000b-0000-0000-0000-000000000001', 'pkhost@example.com', '{"full_name":"Pat Package"}'),
  ('0000000b-0000-0000-0000-000000000002', 'pkco@example.com', '{"full_name":"Cora Cohost"}'),
  ('0000000b-0000-0000-0000-000000000003', 'pkthird@example.com', '{"full_name":"Theo Third"}');
insert into public.organizations (id, name, slug, subscription_status, free_until)
values ('70000000-0000-0000-0000-000000000001', 'Package PTA', 'package-pta', 'comped', date '2099-01-01');
insert into public.organization_members (organization_id, user_id, role)
values ('70000000-0000-0000-0000-000000000001', '0000000b-0000-0000-0000-000000000001', 'owner');
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-000000000006');
-- Upgrade suggestions name only packages and passes shown on the website (20270211000000_pricing_page.sql). Its
-- first run shows every unretired paid package and every pass, so suggestions keep naming them, and leaves the
-- page itself hidden.
do $$ begin
  assert not exists (select 1 from public.plan_tiers
                      where show_on_website <> (code not in ('free', 'free_teacher') and retired_at is null)),
         'pricing: the first run shows every unretired paid package and every pass, never Free or Free Teacher';
  assert not (select pricing_page_live from public.site_settings), 'pricing: the first run leaves the pricing page hidden';
end $$;
do $$ begin
  assert (select package from public.organizations where id = '70000000-0000-0000-0000-000000000001') = 'event',
         'accounts start on Event Command';
  assert not exists (select 1 from public.organizations where account_kind = 'teacher' and package <> 'free_teacher'),
         'free teacher accounts are on Free Teacher';
  assert (select price_cents from public.plan_tiers where code = 'pass_band_contest') = 15000, 'pass prices are in plan_tiers';
end $$;

-- Only an admin, or a payment (the service role), changes a package.
set role authenticated;
set request.jwt.claims = '{"sub":"0000000b-0000-0000-0000-000000000001","email":"pkhost@example.com"}';
do $$
declare ok boolean := false;
begin
  assert not exists (select 1 from public.plan_tiers), 'hosts can''t read the packages table (monthly prices, hidden packages): only admins do';
  begin
    perform public.set_account_package('70000000-0000-0000-0000-000000000001', 'district', 'standard', null, 'admin');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'a host can''t change their own package';
  ok := false;
  begin
    perform public.add_event_pass('70000000-0000-0000-0000-000000000001', 'fair', null, 'payment', 0);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'a host can''t give themselves a pass';
  ok := false;
  begin
    update public.plan_tiers set max_team = 99 where code = 'schedule';
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'hosts can''t change package limits';
  ok := false;
  begin
    insert into public.event_passes (organization_id, event_type, price_cents, source)
    values ('70000000-0000-0000-0000-000000000001', 'fair', 0, 'admin');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'hosts can''t write passes directly';
end $$;
reset role;
do $$
declare ok boolean := false;
begin
  begin
    update public.organizations set package = 'district' where id = '70000000-0000-0000-0000-000000000001';
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'even the server changes packages only through set_account_package()';
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.set_account_package('70000000-0000-0000-0000-000000000001', 'schedule', 'standard', null, 'payment');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'an admin can''t claim to be a payment';
  perform public.set_account_package('70000000-0000-0000-0000-000000000001', 'schedule', 'standard', 'Chose Schedule Command', 'admin');
end $$;
reset role;
do $$ begin
  assert (select package from public.organizations where id = '70000000-0000-0000-0000-000000000001') = 'schedule', 'an admin sets the package';
  assert exists (select 1 from public.admin_log where organization_id = '70000000-0000-0000-0000-000000000001'
                   and action = 'package_changed' and details ->> 'source' = 'admin'
                   and details -> 'to' ->> 'package' = 'schedule'), 'the change is logged as made by an admin';
end $$;

-- Schedule Command: one published volunteer event at a time, no band contests.
set role authenticated;
set request.jwt.claims = '{"sub":"0000000b-0000-0000-0000-000000000001","email":"pkhost@example.com"}';
do $$
declare
  ok boolean := false;
  msg text;
begin
  insert into public.events (id, organization_id, name, slug, event_type, starts_on, ends_on, window_start, window_end, venue_address)
  values ('70000000-0000-0000-0000-0000000000e1', '70000000-0000-0000-0000-000000000001', 'Fall Fun Run', 'pk-run', 'volunteer',
          current_date + 9, current_date + 9, now() + interval '9 days', now() + interval '9 days 3 hours', '1 Track Rd'),
         ('70000000-0000-0000-0000-0000000000e2', '70000000-0000-0000-0000-000000000001', 'Book Fair', 'pk-books', 'volunteer',
          current_date + 19, current_date + 19, now() + interval '19 days', now() + interval '19 days 3 hours', '1 Library Ln');
  -- A volunteer event publishes with a job volunteers can see.
  insert into public.stations (id, event_id, name) values
    ('70000000-0000-0000-0000-0000000000f1', '70000000-0000-0000-0000-0000000000e1', 'Water table'),
    ('70000000-0000-0000-0000-0000000000f2', '70000000-0000-0000-0000-0000000000e2', 'Book sorting');
  insert into public.shifts (station_id, title, starts_at, ends_at, max_capacity) values
    ('70000000-0000-0000-0000-0000000000f1', 'Morning', now() + interval '9 days', now() + interval '9 days 2 hours', 4),
    ('70000000-0000-0000-0000-0000000000f2', 'Morning', now() + interval '19 days', now() + interval '19 days 2 hours', 4);
  update public.events set status = 'published' where id = '70000000-0000-0000-0000-0000000000e1';
  assert public.org_can_publish('70000000-0000-0000-0000-0000000000e2') like
         'Your Schedule Command plan publishes one volunteer event at a time%Volunteer Command.',
         'org_can_publish says why, in plain words';
  begin
    update public.events set status = 'published' where id = '70000000-0000-0000-0000-0000000000e2';
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like '%You can publish this one after Fall Fun Run ends, or upgrade to Volunteer Command.',
         'one published volunteer event at a time, and the message never suggests unpublishing';
  update public.events set name = 'Fall Fun Run 5K' where id = '70000000-0000-0000-0000-0000000000e1';
  -- Any type can be a draft (a "try it" event); publishing it needs a plan or a pass.
  insert into public.events (id, organization_id, name, slug, event_type, starts_on, ends_on, window_start, window_end, venue_address)
  values ('70000000-0000-0000-0000-0000000000e4', '70000000-0000-0000-0000-000000000001', 'Try a Contest', 'pk-band-try', 'band_contest',
          current_date + 9, current_date + 9, now() + interval '9 days', now() + interval '9 days 3 hours', '1 Field Rd');
  assert public.event_trial('70000000-0000-0000-0000-0000000000e4'), 'a band contest is a try-it event on Schedule Command';
  assert not public.event_trial('70000000-0000-0000-0000-0000000000e2'), 'a volunteer event isn''t';
  ok := false;
  begin
    update public.events set status = 'published' where id = '70000000-0000-0000-0000-0000000000e4';
  exception when insufficient_privilege then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like '%doesn''t include band contests. Add a band contest pass or upgrade to Event Command.',
         'Schedule Command can''t publish band contests without a pass';
  -- A published event can't switch to a type the plan doesn't include.
  ok := false;
  begin
    update public.events set event_type = 'fair' where id = '70000000-0000-0000-0000-0000000000e1';
  exception when insufficient_privilege then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like '%doesn''t include school fairs%', 'a published event can''t change to a type outside the plan';
  -- A draft can.
  update public.events set event_type = 'fair' where id = '70000000-0000-0000-0000-0000000000e2';
  update public.events set event_type = 'volunteer' where id = '70000000-0000-0000-0000-0000000000e2';
end $$;
-- Strangers don't learn whether an event is a try-it event.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  assert not public.event_trial('70000000-0000-0000-0000-0000000000e4'), 'only the event''s team sees whether it''s a try-it event';
end $$;
-- Try-it events can't invite directors from outside the account, even from the server.
reset role;
do $$
declare
  ok boolean := false;
  msg text;
begin
  begin
    insert into public.band_invitations (event_id, email) values ('70000000-0000-0000-0000-0000000000e4', 'dir@example.com');
  exception when insufficient_privilege then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like '%this event can''t send invitations yet%', 'a try-it event can''t send band invitations';
end $$;
-- Only events that haven't ended count toward "one at a time".
update public.events set starts_on = current_date - 3, ends_on = current_date - 3,
       window_start = now() - interval '3 days', window_end = now() - interval '3 days' + interval '3 hours'
 where id = '70000000-0000-0000-0000-0000000000e1';
set role authenticated;
set request.jwt.claims = '{"sub":"0000000b-0000-0000-0000-000000000001","email":"pkhost@example.com"}';
do $$ begin
  assert public.org_can_publish('70000000-0000-0000-0000-0000000000e2') is null, 'a finished event doesn''t block the next one';
  update public.events set status = 'published' where id = '70000000-0000-0000-0000-0000000000e2';
  update public.events set status = 'draft' where id = '70000000-0000-0000-0000-0000000000e2';
end $$;
reset role;
update public.events set starts_on = current_date + 9, ends_on = current_date + 9,
       window_start = now() + interval '9 days', window_end = now() + interval '9 days 3 hours'
 where id = '70000000-0000-0000-0000-0000000000e1';
-- "Hasn't ended" is in the event's own time zone: an event that ends today
-- where it happens still counts, even when it's already tomorrow in UTC.
update public.events set timezone = 'Pacific/Kiritimati',
       starts_on = (now() at time zone 'Pacific/Kiritimati')::date, ends_on = (now() at time zone 'Pacific/Kiritimati')::date
 where id = '70000000-0000-0000-0000-0000000000e1';
do $$ begin
  assert public.org_publish_reason('70000000-0000-0000-0000-000000000001', 'volunteer', '70000000-0000-0000-0000-0000000000e2') like '%at a time%',
         'an event ending today in its own time zone still counts';
end $$;
update public.events set ends_on = (now() at time zone 'Pacific/Kiritimati')::date - 1, starts_on = (now() at time zone 'Pacific/Kiritimati')::date - 1
 where id = '70000000-0000-0000-0000-0000000000e1';
do $$ begin
  assert public.org_publish_reason('70000000-0000-0000-0000-000000000001', 'volunteer', '70000000-0000-0000-0000-0000000000e2') is null,
         'one that ended yesterday in its own time zone doesn''t';
  assert coalesce((public.account_plan('70000000-0000-0000-0000-000000000001') -> 'published' ->> 'volunteer')::int, 0) = 0,
         'the plan summary doesn''t count a finished event as published';
end $$;
update public.events set timezone = 'America/Chicago', starts_on = current_date + 9, ends_on = current_date + 9
 where id = '70000000-0000-0000-0000-0000000000e1';
-- Event emails from a try-it event go only to the account's own people.
do $$ begin
  assert public.event_email_blocked('70000000-0000-0000-0000-0000000000e4', array['pkhost@example.com', 'Parent@Example.com'])
         = array['Parent@Example.com'], 'a try-it event emails nobody outside the account';
  assert public.event_email_blocked('70000000-0000-0000-0000-0000000000e2', array['parent@example.com']) = '{}'::text[],
         'other events email as usual';
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"0000000b-0000-0000-0000-000000000001","email":"pkhost@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.event_email_blocked('70000000-0000-0000-0000-0000000000e4', array['x@example.com']);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'only the server asks which emails are held back';
  assert (select name from public.account_host('70000000-0000-0000-0000-000000000001')) is not null, 'the account''s hosts see who the Account Host is';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000004","email":"outsider@example.com"}';
do $$ begin
  assert not exists (select 1 from public.account_host('70000000-0000-0000-0000-000000000001')), 'nobody else does';
end $$;
-- After the plan lapses: only conferences publish, published events stay up and
-- aren't try-it events.
reset role;
update public.organizations set free_until = current_date - 10 where id = '70000000-0000-0000-0000-000000000001';
set role authenticated;
set request.jwt.claims = '{"sub":"0000000b-0000-0000-0000-000000000001","email":"pkhost@example.com"}';
do $$
declare ok boolean := false; msg text;
begin
  begin
    update public.events set status = 'published' where id = '70000000-0000-0000-0000-0000000000e2';
  exception when insufficient_privilege then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like '%isn''t active right now, so you can publish parent-teacher conferences only%', 'a lapsed plan publishes conferences only';
  assert (select status from public.events where id = '70000000-0000-0000-0000-0000000000e1') = 'published', 'published events stay up';
  assert not public.event_trial('70000000-0000-0000-0000-0000000000e1'), 'and a published event is never a try-it event';
  -- Unpublishing it now means it can't be published again until the plan comes back.
  assert public.org_can_publish('70000000-0000-0000-0000-0000000000e1') like '%isn''t active right now%',
         'the app can warn before unpublishing that it can''t be republished';
  update public.events set status = 'draft' where id = '70000000-0000-0000-0000-0000000000e1';
  ok := false;
  begin
    update public.events set status = 'published' where id = '70000000-0000-0000-0000-0000000000e1';
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'an unpublished event can''t be republished while the plan is lapsed';
end $$;
reset role;
update public.organizations set free_until = date '2099-01-01' where id = '70000000-0000-0000-0000-000000000001';
update public.events set status = 'published' where id = '70000000-0000-0000-0000-0000000000e1';
-- Someone on the try-it event's own team isn't outside the account (event staff
-- normally needs a bigger plan, so this row skips the triggers).
set session_replication_role = replica;
insert into public.event_staff (event_id, user_id, role)
values ('70000000-0000-0000-0000-0000000000e4', '00000000-0000-0000-0000-000000000003', 'volunteer_director');
set session_replication_role = origin;
select set_config('pk.staff_email', (select email from public.profiles where id = '00000000-0000-0000-0000-000000000003'), false);
do $$ begin
  assert public.event_email_blocked('70000000-0000-0000-0000-0000000000e4', array[current_setting('pk.staff_email')]) = '{}'::text[],
         'a try-it event can email its own team';
end $$;
set role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-000000000003', 'email', current_setting('pk.staff_email'))::text, false);
do $$ begin
  assert public.event_trial('70000000-0000-0000-0000-0000000000e4'), 'its Volunteer Lead sees that it''s a try-it event';
end $$;
reset role;
delete from public.event_staff where event_id = '70000000-0000-0000-0000-0000000000e4';

-- A pass publishes one band contest, once.
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
select set_config('pk.pass', public.add_event_pass('70000000-0000-0000-0000-000000000001', 'band_contest', 'Spring contest', 'admin')::text, false);
reset role;
set role service_role;
select public.add_event_pass('70000000-0000-0000-0000-000000000001', 'fair', null, 'payment') as pk_fair_pass \gset
reset role;
update public.event_passes set expires_at = now() - interval '1 day' where id = :'pk_fair_pass';
do $$ begin
  assert (select pass_total_cents from public.organizations where id = '70000000-0000-0000-0000-000000000001') = 25000,
         'pass purchases add up toward Event Command';
  assert exists (select 1 from public.admin_log where action = 'pass_added' and details ->> 'source' = 'payment'), 'a paid pass is logged as a payment';
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"0000000b-0000-0000-0000-000000000001","email":"pkhost@example.com"}';
do $$
declare ok boolean := false;
begin
  assert (select count(*) from public.event_passes where organization_id = '70000000-0000-0000-0000-000000000001') = 2,
         'hosts see their own passes';
  insert into public.events (id, organization_id, name, slug, event_type, starts_on, ends_on, window_start, window_end, venue_address, band_registration_deadline)
  values ('70000000-0000-0000-0000-0000000000e3', '70000000-0000-0000-0000-000000000001', 'Marching Contest', 'pk-band', 'band_contest',
          current_date + 9, current_date + 9, now() + interval '9 days', now() + interval '9 days 3 hours', '1 Field Rd', current_date + 5);
  update public.events set status = 'published' where id = '70000000-0000-0000-0000-0000000000e3';
  assert (select event_id from public.event_passes where id = current_setting('pk.pass')::uuid) = '70000000-0000-0000-0000-0000000000e3',
         'publishing uses the pass';
  update public.events set status = 'draft' where id = '70000000-0000-0000-0000-0000000000e3';
  update public.events set status = 'published' where id = '70000000-0000-0000-0000-0000000000e3';
  insert into public.events (id, organization_id, name, slug, event_type, starts_on, ends_on, window_start, window_end, venue_address, band_registration_deadline)
  values ('70000000-0000-0000-0000-0000000000e5', '70000000-0000-0000-0000-000000000001', 'Second Contest', 'pk-band2', 'band_contest',
          current_date + 9, current_date + 9, now() + interval '9 days', now() + interval '9 days 3 hours', '1 Field Rd', current_date + 5),
         ('70000000-0000-0000-0000-0000000000e6', '70000000-0000-0000-0000-000000000001', 'Fall Fair', 'pk-fair', 'fair',
          current_date + 9, current_date + 9, now() + interval '9 days', now() + interval '9 days 3 hours', '1 Fair Rd', null);
  begin
    update public.events set status = 'published' where id = '70000000-0000-0000-0000-0000000000e5';
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'a pass is for one event';
  ok := false;
  begin
    update public.events set status = 'published' where id = '70000000-0000-0000-0000-0000000000e6';
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'an expired pass can''t be used';
  assert public.event_trial('70000000-0000-0000-0000-0000000000e3') is false, 'an event with its own pass isn''t a try-it event';
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.event_passes where event_id is not null and organization_id = '70000000-0000-0000-0000-000000000001') = 1,
         'republishing the same event doesn''t use another pass';
end $$;
-- A published event that used a pass can't change kind (one pass per event).
set role service_role;
select public.add_event_pass('70000000-0000-0000-0000-000000000001', 'fair', null, 'payment') as pk_fair_pass2 \gset
reset role;
do $$
declare ok boolean := false; msg text;
begin
  begin
    update public.events set event_type = 'fair' where id = '70000000-0000-0000-0000-0000000000e3';
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like '%published with a band contest pass%', 'a published event with a pass keeps its kind';
end $$;
select set_config('pk.fair2', :'pk_fair_pass2', false);
do $$ begin
  assert (select event_id from public.event_passes where id = current_setting('pk.fair2')::uuid) is null, 'and the other pass stays unused';
end $$;

-- Team: Schedule Command is a host and a co-host, with no Volunteer Leads or Section Leads.
set role authenticated;
set request.jwt.claims = '{"sub":"0000000b-0000-0000-0000-000000000001","email":"pkhost@example.com"}';
do $$
declare
  ok boolean := false;
  msg text;
begin
  insert into public.invitations (event_id, email, as_host, invited_by)
  values ('70000000-0000-0000-0000-0000000000e1', 'pkco@example.com', true, '0000000b-0000-0000-0000-000000000001');
  begin
    insert into public.invitations (event_id, email, role, invited_by)
    values ('70000000-0000-0000-0000-0000000000e1', 'pkthird@example.com', 'volunteer_director', '0000000b-0000-0000-0000-000000000001');
  exception when insufficient_privilege then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like '%package doesn''t include Volunteer Leads and Coordinators%', 'Schedule Command has no Volunteer Leads';
end $$;
reset role;
insert into public.organization_members (organization_id, user_id, role)
values ('70000000-0000-0000-0000-000000000001', '0000000b-0000-0000-0000-000000000002', 'admin');
-- A Co-host sees who the Account Host is (to ask about a plan).
set role authenticated;
set request.jwt.claims = '{"sub":"0000000b-0000-0000-0000-000000000002","email":"pkco@example.com"}';
do $$ begin
  assert (select user_id from public.account_host('70000000-0000-0000-0000-000000000001')) = '0000000b-0000-0000-0000-000000000001'
     and (select email from public.account_host('70000000-0000-0000-0000-000000000001')) is not null,
         'a Co-host sees the Account Host''s name and email';
end $$;
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"0000000b-0000-0000-0000-000000000001","email":"pkhost@example.com"}';
do $$
declare
  ok boolean := false;
  msg text;
begin
  begin
    insert into public.invitations (event_id, email, as_host, invited_by)
    values ('70000000-0000-0000-0000-0000000000e1', 'pkthird@example.com', true, '0000000b-0000-0000-0000-000000000001');
  exception when insufficient_privilege then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like '%Your team is full: your Schedule Command package includes 2 licenses%', 'a full team can''t invite more';
end $$;
reset role;
do $$
declare ok boolean := false;
begin
  begin
    insert into public.organization_members (organization_id, user_id, role)
    values ('70000000-0000-0000-0000-000000000001', '0000000b-0000-0000-0000-000000000003', 'admin');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'team limits hold however someone is added';
end $$;

-- Volunteer Command: a team of up to 5, Volunteer Leads, and volunteer history.
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
select public.set_account_package('70000000-0000-0000-0000-000000000001', 'volunteer', 'standard', null, 'admin');
reset role;
insert into public.event_staff (event_id, user_id, role)
values ('70000000-0000-0000-0000-0000000000e1', '0000000b-0000-0000-0000-000000000003', 'volunteer_director');
set role authenticated;
set request.jwt.claims = '{"sub":"0000000b-0000-0000-0000-000000000001","email":"pkhost@example.com"}';
do $$ begin
  update public.events set status = 'published' where id = '70000000-0000-0000-0000-0000000000e2';
  assert (select (public.account_plan('70000000-0000-0000-0000-000000000001') ->> 'team')::int) = 3, 'the team counts each person once';
  perform public.volunteer_report('70000000-0000-0000-0000-000000000001');
end $$;
-- Downgrading keeps everyone, and published events stay up and editable.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
select public.set_account_package('70000000-0000-0000-0000-000000000001', 'schedule', 'standard', 'Downgraded', 'admin');
set request.jwt.claims = '{"sub":"0000000b-0000-0000-0000-000000000001","email":"pkhost@example.com"}';
do $$
declare ok boolean := false;
begin
  assert (select count(*) from public.events where organization_id = '70000000-0000-0000-0000-000000000001' and status = 'published') = 3,
         'a downgrade leaves published events up';
  update public.events set name = 'Book Fair 2' where id = '70000000-0000-0000-0000-0000000000e2';
  begin
    perform public.volunteer_report('70000000-0000-0000-0000-000000000001');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'with no history from before, a downgraded account sees the preview, not volunteer tracking';
  assert not (public.account_plan('70000000-0000-0000-0000-000000000001') ->> 'volunteer_tracking')::boolean, 'the plan says it''s a preview';
end $$;
reset role;
-- With history it built up on Volunteer Command, a downgraded account keeps seeing its tracking.
insert into public.volunteer_history (organization_id, email, event_id, event_name, event_on, full_name, signed_up, checked_in)
values ('70000000-0000-0000-0000-000000000001', 'pkvol@example.com', gen_random_uuid(), 'Spring Fair', date '2026-04-01', 'Pat Vol', 2, 2);
set role authenticated;
set request.jwt.claims = '{"sub":"0000000b-0000-0000-0000-000000000001","email":"pkhost@example.com"}';
do $$ begin
  assert (select count(*) from public.volunteer_report('70000000-0000-0000-0000-000000000001')) = 1, 'a downgraded account with history keeps its tracking';
  assert (public.account_plan('70000000-0000-0000-0000-000000000001') ->> 'volunteer_tracking')::boolean, 'and the plan says so';
end $$;
-- Hosts can't mark an account as having had tracking.
do $$
declare ok boolean := false;
begin
  begin
    update public.organizations set had_volunteer_tracking = true where id = '70000000-0000-0000-0000-000000000001';
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'had_volunteer_tracking changes only with the package';
end $$;
reset role;
-- An account that never had tracking sees the preview, even with history recorded.
insert into public.organizations (id, name, slug, account_kind) values ('70000000-0000-0000-0000-000000000002', 'Pkg Teacher', 'pkg-teacher', 'teacher');
insert into public.organization_members (organization_id, user_id, role)
values ('70000000-0000-0000-0000-000000000002', '0000000b-0000-0000-0000-000000000002', 'owner');
insert into public.volunteer_history (organization_id, email, event_id, event_name, event_on, full_name, signed_up, checked_in)
values ('70000000-0000-0000-0000-000000000002', 'pkvol@example.com', gen_random_uuid(), 'Book Fair', date '2026-04-01', 'Pat Vol', 1, 1);
set role authenticated;
set request.jwt.claims = '{"sub":"0000000b-0000-0000-0000-000000000002","email":"pkco@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.volunteer_report('70000000-0000-0000-0000-000000000002');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'an account that never had volunteer tracking sees the preview';
  ok := false;
  begin
    perform public.volunteer_history_export('70000000-0000-0000-0000-000000000002');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'and can''t download its history either';
end $$;
reset role;
delete from public.organizations where id = '70000000-0000-0000-0000-000000000002';
do $$ begin
  assert (select count(*) from public.org_team('70000000-0000-0000-0000-000000000001')) = 3, 'nobody is removed on a downgrade';
end $$;
-- Someone outside the account can't read its passes or plan.
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare ok boolean := false;
begin
  assert not exists (select 1 from public.event_passes where organization_id = '70000000-0000-0000-0000-000000000001'), 'passes are private';
  assert public.org_can_publish('70000000-0000-0000-0000-0000000000e2') = 'That event wasn''t found.', 'publishing reasons are private';
  begin
    perform public.account_plan('70000000-0000-0000-0000-000000000001');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'an account''s plan is private';
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- Package and pilot length chosen on a host invitation (20261224000000_invitation_plan.sql)
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('0000000c-0000-0000-0000-000000000001', 'chosen@example.com', '{"full_name":"Cho Chosen"}'),
  ('0000000c-0000-0000-0000-000000000002', 'plain@example.com', '{"full_name":"Pla Plain"}'),
  ('0000000c-0000-0000-0000-000000000003', 'teachchoice@example.com', '{"full_name":"Tea Choice"}');
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  perform public.admin_invite_host('chosen@example.com', null, 'volunteer', 'trialing', date '2027-03-01');
  -- Inviting again with nothing chosen keeps the earlier choices.
  perform public.admin_invite_host('chosen@example.com');
  assert (select package = 'volunteer' and plan_status = 'trialing' and free_until = date '2027-03-01'
            from public.host_invitations where email = 'chosen@example.com'), 're-inviting keeps earlier choices';
  -- Changed before it's used.
  perform public.admin_set_invitation_plan('chosen@example.com', 'schedule', 'comped', date '2027-02-01');
  perform public.admin_invite_host('plain@example.com');
  perform public.admin_invite_host('teachchoice@example.com', null, 'free', 'comped', date '2027-02-15');
  begin
    perform public.admin_invite_host('nope@example.com', null, 'pass_fair', null, null);
    raise exception 'FAIL: an invitation took a pass as its package';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    perform public.admin_invite_host('nope@example.com', null, 'event', 'active', date '2027-01-01');
    raise exception 'FAIL: an invitation took a paid plan';
  exception when sqlstate 'P0001' then null;
  end;
end $$;

-- The chosen package and plan carry over when they set up.
set request.jwt.claims = '{"sub":"0000000c-0000-0000-0000-000000000001","email":"chosen@example.com"}';
do $$
declare
  org public.organizations;
begin
  begin
    perform public.admin_set_invitation_plan('chosen@example.com', 'district', 'comped', date '2099-01-01');
    raise exception 'FAIL: an invited person changed their own invitation';
  exception when insufficient_privilege then null;
  end;
  org := public.create_organization('Chosen Boosters', 'chosen-boosters');
  assert org.package = 'schedule' and org.subscription_status = 'comped' and org.free_until = date '2027-02-01',
         'the invitation''s package and plan carry over to the organization';
end $$;
-- A host can't set their own package, plan, or free-through date.
do $$
declare ok boolean;
begin
  ok := false;
  begin
    update public.organizations set package = 'event' where slug = 'chosen-boosters';
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'a host can''t change their own package';
  ok := false;
  begin
    update public.organizations set subscription_status = 'active', free_until = date '2099-01-01' where slug = 'chosen-boosters';
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'a host can''t change their own plan or free-through date';
  ok := false;
  begin
    perform public.set_account_package((select id from public.organizations where slug = 'chosen-boosters'), 'event', 'standard', null, 'admin');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'a host can''t call set_account_package';
  ok := false;
  begin
    perform public.admin_set_plan((select id from public.organizations where slug = 'chosen-boosters'), 'comped', date '2099-01-01', null);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'a host can''t call admin_set_plan';
  ok := false;
  begin
    perform public.apply_package((select id from public.organizations where slug = 'chosen-boosters'), 'event', 'standard', null, 'admin', null);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'a host can''t call the shared package steps directly';
end $$;

-- No choices: Event Command, free pilot through June 30, 2027 (the school pilot, 20270213000000_pilot_dates.sql).
set request.jwt.claims = '{"sub":"0000000c-0000-0000-0000-000000000002","email":"plain@example.com"}';
do $$
declare
  org public.organizations;
begin
  org := public.create_organization('Plain Boosters', 'plain-boosters');
  assert org.package = 'event' and org.subscription_status = 'comped' and org.free_until = date '2027-06-30',
         'an invitation with no package starts on Event Command, free through the school pilot''s end';
end $$;

-- Two pilot dates (20270213000000_pilot_dates.sql): with a package but no plan chosen, the free period follows it.
reset role;
insert into auth.users (id, email, raw_user_meta_data) values
  ('0000000c-0000-0000-0000-000000000004', 'schedonly@example.com', '{"full_name":"Sch Only"}'),
  ('0000000c-0000-0000-0000-000000000005', 'teachnoend@example.com', '{"full_name":"Tea Noend"}'),
  ('0000000c-0000-0000-0000-000000000006', 'fairpilot@example.com', '{"full_name":"Fai Pilot"}');
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  perform public.admin_invite_host('schedonly@example.com', null, 'schedule', null, null);
  perform public.admin_invite_host('fairpilot@example.com', null, 'volunteer', null, null);
  -- Free Teacher can go out with no end date, and that clears a plan chosen before. Since the TMEA update
  -- (20270214000000_tmea_campaign.sql) "no end date" is sent as status 'none' (no free period), as the invite panel does.
  perform public.admin_send_host_invitation('teachnoend@example.com', 'Tea Noend', null, null, 'free_teacher', 'comped', date '2027-06-30');
  perform public.admin_send_host_invitation('teachnoend@example.com', 'Tea Noend', null, null, 'free_teacher', 'none', null);
  assert (select package = 'free_teacher' and plan_status = 'none' and free_until is null
            from public.host_invitations where email = 'teachnoend@example.com'), 'a Free Teacher invitation can have no end date';
  begin
    perform public.admin_send_host_invitation('noend@example.com', 'No End', null, null, 'event', null, null);
    raise exception 'FAIL: an Event Command invitation went out with no free period';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    perform public.admin_send_host_invitation('noend@example.com', 'No End', null, null, 'free_teacher', 'comped', null);
    raise exception 'FAIL: a free pilot went out with no last free day';
  exception when sqlstate 'P0001' then null;
  end;
end $$;
-- Only an admin sends one with no end date.
set request.jwt.claims = '{"sub":"0000000c-0000-0000-0000-000000000005","email":"teachnoend@example.com"}';
do $$ begin
  begin
    perform public.admin_send_host_invitation('teachnoend@example.com', 'Tea Noend', null, null, 'free_teacher', null, null);
    raise exception 'FAIL: someone who isn''t an admin sent an invitation';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"0000000c-0000-0000-0000-000000000004","email":"schedonly@example.com"}';
do $$
declare
  org public.organizations;
begin
  org := public.create_organization('Schedule Only Club', 'schedule-only-club');
  assert org.package = 'schedule' and org.subscription_status = 'comped' and org.free_until = date '2027-01-01',
         'Schedule Command with no plan chosen is free through January 1, 2027';
end $$;
set request.jwt.claims = '{"sub":"0000000c-0000-0000-0000-000000000006","email":"fairpilot@example.com"}';
do $$
declare
  org public.organizations;
begin
  org := public.create_organization('Fair Pilot PTO', 'fair-pilot-pto');
  assert org.package = 'volunteer' and org.subscription_status = 'comped' and org.free_until = date '2027-06-30',
         'another package with no plan chosen is free through June 30, 2027';
end $$;
set request.jwt.claims = '{"sub":"0000000c-0000-0000-0000-000000000005","email":"teachnoend@example.com"}';
do $$
declare
  org public.organizations;
begin
  org := public.create_organization('Noend Conferences', 'noend-conferences');
  assert org.package = 'free_teacher' and org.subscription_status = 'none' and org.free_until is null,
         'Free Teacher with no plan chosen starts with no plan and no end date';
end $$;
reset role;
do $$ begin
  assert not exists (select 1 from public.organizations where slug in ('schedule-only-club', 'fair-pilot-pto', 'noend-conferences')
                       and free_until is not null and free_until not in (date '2027-01-01', date '2027-06-30')),
         'no other date is used';
end $$;
-- The reminder two weeks before a free period ends (20270213000000_pilot_dates.sql, owner decision 6): the daily job
-- asks free_period_reminders_due() with the server key, and free_period_reminders stops repeats.
update public.organizations set free_until = (now() at time zone default_timezone)::date + 10 where slug = 'schedule-only-club';
update public.organizations set free_until = (now() at time zone default_timezone)::date + 20 where slug = 'fair-pilot-pto';
update public.organizations set subscription_status = 'comped', free_until = (now() at time zone default_timezone)::date + 5
 where slug = 'noend-conferences';
set role service_role;
do $$
declare
  sched uuid := (select id from public.organizations where slug = 'schedule-only-club');
  d date := (select free_until from public.organizations where slug = 'schedule-only-club');
begin
  assert (select count(*) from public.free_period_reminders_due() r where r.organization_id = sched
            and r.email = 'schedonly@example.com' and r.status = 'comped' and r.free_until = d) = 1,
         'a free period ending within two weeks is due, to its Account Host';
  assert not exists (select 1 from public.free_period_reminders_due() r join public.organizations o on o.id = r.organization_id
                       where o.slug = 'fair-pilot-pto'), 'one ending in three weeks isn''t due yet';
  assert not exists (select 1 from public.free_period_reminders_due() r join public.organizations o on o.id = r.organization_id
                       where o.slug = 'noend-conferences'), 'Free Teacher never gets it';
  insert into public.free_period_reminders (organization_id, free_until) values (sched, d);
  assert not exists (select 1 from public.free_period_reminders_due() where organization_id = sched), 'it goes once per date';
  begin
    insert into public.free_period_reminders (organization_id, free_until) values (sched, d);
    raise exception 'FAIL: a second reminder was claimed for the same date';
  exception when unique_violation then null;
  end;
end $$;
reset role;
-- A new last free day set in Admin gets its own reminder; a closed account gets none.
update public.organizations set free_until = free_until + 1 where slug = 'schedule-only-club';
set role service_role;
do $$ begin
  assert exists (select 1 from public.free_period_reminders_due() r join public.organizations o on o.id = r.organization_id
                   where o.slug = 'schedule-only-club'), 'a changed last free day is due again';
end $$;
reset role;
update public.organizations set closed_at = now() where slug = 'schedule-only-club';
set role service_role;
do $$ begin
  assert not exists (select 1 from public.free_period_reminders_due() r join public.organizations o on o.id = r.organization_id
                       where o.slug = 'schedule-only-club'), 'a closed account isn''t reminded';
end $$;
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"0000000c-0000-0000-0000-000000000004","email":"schedonly@example.com"}';
do $$ begin
  begin
    perform 1 from public.free_period_reminders_due();
    raise exception 'FAIL: a signed-in person listed the free period reminders';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.free_period_reminders;
    raise exception 'FAIL: a signed-in person read the reminder log';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.free_period_reminders (organization_id, free_until)
    values ((select id from public.organizations where slug = 'fair-pilot-pto'), current_date);
    raise exception 'FAIL: a signed-in person marked a reminder sent';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set role anon;
do $$ begin
  begin
    perform 1 from public.free_period_reminders_due();
    raise exception 'FAIL: the public listed the free period reminders';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.free_period_reminders;
    raise exception 'FAIL: the public read the reminder log';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
delete from public.organizations where slug in ('schedule-only-club', 'fair-pilot-pto', 'noend-conferences');
delete from public.host_invitations where email in ('schedonly@example.com', 'teachnoend@example.com', 'fairpilot@example.com');
delete from public.pilot_requests where email = 'teachnoend@example.com';
set role authenticated;

-- A free teacher account picks up its invitation's plan too.
set request.jwt.claims = '{"sub":"0000000c-0000-0000-0000-000000000003","email":"teachchoice@example.com"}';
do $$
declare
  org public.organizations;
begin
  org := public.create_teacher_account('Tea Choice', 'Choice Elementary', 'America/Chicago');
  assert org.package = 'free' and org.subscription_status = 'comped' and org.free_until = date '2027-02-15',
         'a teacher account gets its invitation''s plan';
end $$;

-- Logged as the admin who invited them, and the used invitation can't be changed.
reset role;
do $$ begin
  assert exists (select 1 from public.admin_log l join public.organizations o on o.id = l.organization_id
                  where o.slug = 'chosen-boosters' and l.action = 'plan_changed'
                    and l.details ->> 'note' = 'Set from host invitation'
                    and l.admin_id = '00000000-0000-0000-0000-000000000006'), 'the plan from the invitation is logged';
  assert exists (select 1 from public.admin_log l join public.organizations o on o.id = l.organization_id
                  where o.slug = 'chosen-boosters' and l.action = 'package_changed'
                    and l.details ->> 'note' = 'Set from host invitation'), 'and the package';
  assert not exists (select 1 from public.admin_log l join public.organizations o on o.id = l.organization_id
                      where o.slug = 'plain-boosters' and l.details ->> 'note' = 'Set from host invitation'),
         'nothing is logged when nothing was chosen';
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  begin
    perform public.admin_set_invitation_plan('chosen@example.com', 'event', 'comped', date '2027-01-01');
    raise exception 'FAIL: changed a used invitation';
  exception when sqlstate 'P0001' then null;
  end;
end $$;
reset role;
delete from public.organizations where slug in ('chosen-boosters', 'plain-boosters')
   or id in (select organization_id from public.organization_members where user_id = '0000000c-0000-0000-0000-000000000003');
delete from public.host_invitations where email in ('chosen@example.com', 'plain@example.com', 'teachchoice@example.com');

-- ---------------------------------------------------------------------------
-- Invite a host from the panel (20261225000000_invite_host_panel.sql)
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('0000000d-0000-0000-0000-000000000001', 'panelhost@example.com', '{"full_name":"Nia Panel"}'),
  ('0000000d-0000-0000-0000-000000000002', 'noorg@example.com', '{"full_name":"Noel Noorg"}');
insert into public.pilot_requests (id, name, email, organization, status)
values ('0000000d-0000-0000-0000-0000000000a1', 'Asa Asked', 'asked@example.com', 'Asked PTA', 'new');
set role authenticated;
set request.jwt.claims = '{"sub":"0000000d-0000-0000-0000-000000000001","email":"panelhost@example.com"}';
do $$ begin
  perform public.admin_send_host_invitation('panelhost@example.com', 'Nia Panel', null, null, 'event', 'comped', date '2027-02-01');
  raise exception 'FAIL: a non-admin sent a host invitation';
exception when insufficient_privilege then null;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$
declare
  first uuid;
  again uuid;
  asked uuid;
begin
  first := public.admin_send_host_invitation(' PanelHost@Example.com ', 'Nia Panel', null, '+15125550100', 'volunteer', 'comped', date '2027-02-01');
  assert (select status = 'invited' and organization = 'Nia Panel' and phone = '+15125550100' and email = 'panelhost@example.com'
            from public.pilot_requests where id = first), 'the panel adds a card under Invited';
  assert (select package = 'volunteer' and plan_status = 'comped' and free_until = date '2027-02-01' and pilot_request_id = first
            from public.host_invitations where email = 'panelhost@example.com'), 'with the package and free period on the invitation';
  again := public.admin_send_host_invitation('panelhost@example.com', 'Nia Panel', 'Panel PTA', null, 'schedule', 'trialing', date '2027-03-01');
  assert again = first, 'inviting again uses the same card';
  assert (select organization = 'Panel PTA' and phone = '+15125550100' from public.pilot_requests where id = first),
         'and updates it, keeping what wasn''t changed';
  asked := public.admin_send_host_invitation('asked@example.com', 'Asa Asked', null, null, 'event', 'comped', date '2027-01-15');
  assert asked = '0000000d-0000-0000-0000-0000000000a1', 'someone who asked to join keeps their card';
  assert (select status = 'invited' and organization = 'Asked PTA' from public.pilot_requests where id = asked), 'and it moves to Invited';
  perform public.admin_send_host_invitation('noorg@example.com', 'Noel Noorg', '', '', 'event', 'comped', date '2027-01-15');
  begin
    perform public.admin_send_host_invitation('nopkg@example.com', 'No Package', null, null, null, null, null);
    raise exception 'FAIL: invited without a package';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    perform public.admin_send_host_invitation('noname@example.com', ' ', null, null, 'event', 'comped', date '2027-01-15');
    raise exception 'FAIL: invited without a name';
  exception when sqlstate 'P0001' then null;
  end;
end $$;
-- Setting up moves the card on, and a card with only their name gets the organization's.
set request.jwt.claims = '{"sub":"0000000d-0000-0000-0000-000000000001","email":"panelhost@example.com"}';
select 1 from public.create_organization('Panel Boosters', 'panel-boosters');
set request.jwt.claims = '{"sub":"0000000d-0000-0000-0000-000000000002","email":"noorg@example.com"}';
select 1 from public.create_organization('Noorg Boosters', 'noorg-boosters');
reset role;
do $$ begin
  assert (select status = 'set_up' and organization = 'Panel PTA' and organization_id is not null
            from public.pilot_requests where email = 'panelhost@example.com'), 'the card moves to Set up and keeps the name given';
  assert (select organization = 'Noorg Boosters' from public.pilot_requests where email = 'noorg@example.com'),
         'a card without an organization shows the one they set up';
  assert (select package = 'schedule' and subscription_status = 'trialing' from public.organizations where slug = 'panel-boosters'),
         'and they start on the package and plan from the panel';
end $$;
delete from public.organizations where slug in ('panel-boosters', 'noorg-boosters');
delete from public.host_invitations where email in ('panelhost@example.com', 'noorg@example.com', 'asked@example.com');
delete from public.pilot_requests where email in ('panelhost@example.com', 'noorg@example.com', 'asked@example.com');

-- ---------------------------------------------------------------------------
-- Save and invite later (20261226000000_host_leads.sql)
-- ---------------------------------------------------------------------------
reset role;
insert into auth.users (id, email, raw_user_meta_data) values
  ('0000000e-0000-0000-0000-000000000001', 'savedlead@example.com', '{"full_name":"Lee Lead"}');
set role authenticated;
set request.jwt.claims = '{"sub":"0000000e-0000-0000-0000-000000000001","email":"savedlead@example.com"}';
do $$ begin
  perform public.admin_save_host_lead('savedlead@example.com', 'Lee Lead', null, null, 'event', 'comped', date '2027-01-15', null);
  raise exception 'FAIL: a non-admin saved a lead';
exception when insufficient_privilege then null;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$
declare
  first uuid;
  again uuid;
begin
  first := public.admin_save_host_lead('SavedLead@Example.com', 'Lee Lead', null, '+15125550123', 'volunteer', 'trialing', date '2027-02-01', null);
  assert (select status = 'new' and organization = 'Lee Lead' and planned_package = 'volunteer' and planned_status = 'trialing'
            and planned_free_until = date '2027-02-01' from public.pilot_requests where id = first), 'a lead lands under Lead with the choices saved';
  assert not exists (select 1 from public.host_invitations where email = 'savedlead@example.com'), 'and nobody is invited';
  again := public.admin_save_host_lead('savedlead@example.com', 'Lee Lead', 'Lead PTA', null, 'schedule', 'comped', date '2027-03-01', null);
  assert again = first, 'saving again updates the same card';
  assert (select organization = 'Lead PTA' and planned_package = 'schedule' and phone = '+15125550123' from public.pilot_requests where id = first),
         'with the new choices';
  begin
    perform public.admin_save_host_lead('savedlead@example.com', 'Lee Lead', null, null, 'pass_fair', null, null, null);
    raise exception 'FAIL: saved a pass as a package';
  exception when sqlstate 'P0001' then null;
  end;
end $$;
-- Until they're invited, a lead can't set up an account.
set request.jwt.claims = '{"sub":"0000000e-0000-0000-0000-000000000001","email":"savedlead@example.com"}';
do $$ begin
  perform public.create_organization('Lead Boosters', 'lead-boosters');
  raise exception 'FAIL: a lead set up an account without an invitation';
exception when insufficient_privilege then null;
end $$;
-- Inviting them later moves the same card to Invited.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  assert public.admin_send_host_invitation('savedlead@example.com', 'Lee Lead', null, null, 'schedule', 'comped', date '2027-03-01')
         = (select id from public.pilot_requests where email = 'savedlead@example.com'), 'inviting a lead uses their card';
  assert (select status = 'invited' from public.pilot_requests where email = 'savedlead@example.com'), 'and moves it to Invited';
end $$;
reset role;
delete from public.host_invitations where email = 'savedlead@example.com';
delete from public.pilot_requests where email = 'savedlead@example.com';

-- ---------------------------------------------------------------------------
-- Editable system emails (20261227000000_system_emails.sql)
-- ---------------------------------------------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.admin_save_system_email('team_invite_cohost', 'Hi', 'Hello', 'Body', null);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'a host can''t change a system email';
  ok := false;
  begin
    insert into public.system_email_overrides (key, subject, heading, body) values ('team_invite_cohost', 'x', 'x', 'x');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'nor write the table directly';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  perform public.admin_save_system_email('team_invite_cohost', ' Join {{organization}} ', 'Co-host with us', 'Hello {{name}}', ' ');
  assert (select subject = 'Join {{organization}}' and button_label is null from public.system_email_overrides where key = 'team_invite_cohost'),
         'an admin saves a system email (trimmed; a blank button keeps the built-in one)';
  perform public.admin_save_system_email('team_invite_cohost', 'Join us', 'Co-host with us', 'Hello', 'Accept');
  assert (select subject = 'Join us' and button_label = 'Accept' from public.system_email_overrides where key = 'team_invite_cohost'),
         'saving again updates it';
  assert exists (select 1 from public.admin_log where action = 'system_email_changed'), 'and it''s logged';
  begin
    perform public.admin_save_system_email('Bad Key!', 'x', 'x', 'x', null);
    raise exception 'FAIL: saved a bad key';
  exception when check_violation then null;
  end;
  perform public.admin_reset_system_email('team_invite_cohost');
  assert not exists (select 1 from public.system_email_overrides where key = 'team_invite_cohost'), 'resetting goes back to the built-in wording';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.admin_reset_system_email('team_invite_cohost');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'a host can''t reset a system email';
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- One-tap host invitations and video passcodes (20261229000000_one_tap_host_invites_and_passcode.sql)
-- ---------------------------------------------------------------------------
insert into public.host_invitations (email, email_token, sent_at) values ('onetap@example.com', gen_random_uuid(), now());
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$
declare ok boolean := false;
begin
  assert (select count(*) from public.host_invitations where email = 'onetap@example.com') = 1, 'an admin still reads host invitations';
  begin
    perform email_token from public.host_invitations where email = 'onetap@example.com';
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'but not the secret sign-in key from the invitation email';
end $$;
reset role;
delete from public.host_invitations where email = 'onetap@example.com';
do $$
declare ok boolean := false;
begin
  assert has_column_privilege('authenticated', 'public.conference_settings', 'video_passcode', 'UPDATE'), 'hosts can save a meeting passcode';
  assert not has_column_privilege('anon', 'public.conference_settings', 'video_passcode', 'SELECT'), 'the public can''t read it';
  begin
    insert into public.conference_settings (event_id, video_passcode)
    select id, repeat('x', 51) from public.events where event_type in ('conference', 'meeting') limit 1;
    if not found then ok := true; raise notice 'no conference left to test the passcode length on'; end if;
  exception when check_violation then ok := true;
  end;
  assert ok, 'a passcode is at most 50 characters';
end $$;

-- ---------------------------------------------------------------------------
-- Items to bring (20261231000000): sections without times, sign-ups that
-- can't overfill, a public board of first names and notes only.
-- ---------------------------------------------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
insert into public.stations (id, event_id, name, signup_kind) values
  ('20000000-0000-0000-0000-0000000000f1', '10000000-0000-0000-0000-00000000000a', 'Potluck', 'items');
insert into public.station_items (id, station_id, event_id, name, needed) values
  ('70000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-0000000000f1', '10000000-0000-0000-0000-00000000000a', 'Desserts', 1),
  ('70000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-0000000000f1', '10000000-0000-0000-0000-00000000000a', 'Drinks', 3);
do $$ begin
  begin
    insert into public.station_items (station_id, event_id, name, needed)
    values ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', 'Chips', 2);
    raise exception 'FAIL: an item went in a section of time slots';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    update public.station_items set claimed_count = 0;
    raise exception 'FAIL: a host set how many are claimed by hand';
  exception when insufficient_privilege then null;
  end;
end $$;
-- A station switches between time slots and items only while it's empty;
-- shifts never go in an items station.
insert into public.stations (id, event_id, name) values
  ('20000000-0000-0000-0000-0000000000f2', '10000000-0000-0000-0000-00000000000a', 'Bake Sale');
update public.stations set signup_kind = 'items' where id = '20000000-0000-0000-0000-0000000000f2';
update public.stations set signup_kind = 'shifts' where id = '20000000-0000-0000-0000-0000000000f2';
do $$ begin
  assert (select signup_kind from public.stations where id = '20000000-0000-0000-0000-0000000000f2') = 'shifts',
    'an empty station switches kinds both ways';
  begin
    update public.stations set signup_kind = 'shifts' where id = '20000000-0000-0000-0000-0000000000f1';
    raise exception 'FAIL: a station with items switched to time slots';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    update public.stations set signup_kind = 'items' where id = '20000000-0000-0000-0000-00000000000a';
    raise exception 'FAIL: a station with shifts switched to items';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    insert into public.shifts (station_id, title, starts_at, ends_at, max_capacity)
    values ('20000000-0000-0000-0000-0000000000f1', 'Sneaky', now() + interval '10 days', now() + interval '10 days 1 hour', 2);
    raise exception 'FAIL: a shift went in an items station';
  exception when sqlstate 'P0001' then null;
  end;
end $$;
delete from public.stations where id = '20000000-0000-0000-0000-0000000000f2';
-- A stranger can't add items to someone else's event.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  begin
    insert into public.station_items (station_id, event_id, name, needed)
    values ('20000000-0000-0000-0000-0000000000f1', '10000000-0000-0000-0000-00000000000a', 'Spam', 9);
    raise exception 'FAIL: a stranger added an item';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set role service_role;
do $$
declare v uuid;
begin
  v := public.sign_up_volunteer('10000000-0000-0000-0000-00000000000a', 'Pat Potluck', 'pat.potluck@example.com', '+15125550170',
         array[]::uuid[], false, '[]', '[{"item": "70000000-0000-0000-0000-000000000001", "note": "Brownies"}]');
  assert (select claimed_count from public.station_items where id = '70000000-0000-0000-0000-000000000001') = 1,
         'signing up for an item claims one';
  begin
    perform public.sign_up_volunteer('10000000-0000-0000-0000-00000000000a', 'Late Lou', 'lou@example.com', '+15125550171',
            array[]::uuid[], false, '[]', '[{"item": "70000000-0000-0000-0000-000000000002"}, {"item": "70000000-0000-0000-0000-000000000001"}]');
    raise exception 'FAIL: overfilled an item';
  exception when sqlstate 'P0002' then null;
  end;
  assert (select claimed_count from public.station_items where id = '70000000-0000-0000-0000-000000000002') = 0,
         'a failed item sign-up claims nothing';
  assert not exists (select 1 from public.volunteers where email = 'lou@example.com'), 'and leaves no volunteer behind';
  begin
    perform public.sign_up_volunteer('10000000-0000-0000-0000-00000000000a', 'Nobody', 'nobody@example.com', '+15125550172',
            array[]::uuid[], false, '[]', '[]');
    raise exception 'FAIL: signed up for nothing';
  exception when sqlstate 'P0001' then null;
  end;
  -- Cancelling with the item's own link frees it again and is noted for the daily summary.
  assert public.cancel_item_with_pass(
           (select id from public.item_signups where volunteer_id = v), '{}',
           array[(select manage_token from public.item_signups where volunteer_id = v)]),
         'a volunteer cancels an item with their link';
  assert (select claimed_count from public.station_items where id = '70000000-0000-0000-0000-000000000001') = 0, 'which frees it';
  assert exists (select 1 from public.volunteer_dropped_shifts where item_id = '70000000-0000-0000-0000-000000000001'),
         'and is noted for the daily summary';
  perform public.sign_up_volunteer('10000000-0000-0000-0000-00000000000a', 'Pat Potluck', 'pat.potluck@example.com', '+15125550170',
          array[]::uuid[], false, '[]', '[{"item": "70000000-0000-0000-0000-000000000001", "note": "Brownies"}]');
end $$;
reset role;

-- Shifts and items together: Judy can't take two overlapping shifts, but she
-- can bring her brownies and help set up at 5:30 in the same sign-up.
set role service_role;
do $$
declare
  day timestamptz := date_trunc('day', now() + interval '12 days');
  judy uuid;
begin
  insert into public.shifts (id, station_id, title, starts_at, ends_at, max_capacity) values
    ('3e1d0000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', 'Setup 5:00', day + interval '17 hours', day + interval '18 hours', 5),
    ('3e1d0000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-00000000000a', 'Setup 5:30', day + interval '17 hours 30 minutes', day + interval '18 hours 30 minutes', 5);
  insert into public.station_items (id, station_id, event_id, name, needed) values
    ('7e1d0000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-0000000000f1', '10000000-0000-0000-0000-00000000000a', 'Desserts', 4);

  begin
    perform public.sign_up_volunteer('10000000-0000-0000-0000-00000000000a', 'Judy Baker', 'judy@example.com', '+15125550180',
            array['3e1d0000-0000-0000-0000-000000000001', '3e1d0000-0000-0000-0000-000000000002']::uuid[], false, '[]',
            '[{"item": "7e1d0000-0000-0000-0000-000000000003", "note": "Famous brownies"}]');
    raise exception 'FAIL: signed up for two overlapping shifts';
  exception when sqlstate 'P0003' then null;
  end;
  assert not exists (select 1 from public.volunteers where email = 'judy@example.com'), 'an overlap saves nothing, items included';
  assert (select claimed_count from public.station_items where id = '7e1d0000-0000-0000-0000-000000000003') = 0, 'the brownies are not claimed';

  judy := public.sign_up_volunteer('10000000-0000-0000-0000-00000000000a', 'Judy Baker', 'judy@example.com', '+15125550180',
            array['3e1d0000-0000-0000-0000-000000000002']::uuid[], false, '[]',
            '[{"item": "7e1d0000-0000-0000-0000-000000000003", "note": "Famous brownies"}]');
  assert (select count(*) from public.volunteer_assignments where volunteer_id = judy) = 1, 'Judy has the 5:30 setup shift';
  assert (select note from public.item_signups where volunteer_id = judy) = 'Famous brownies', 'and is bringing her brownies';

  -- Coming back later for the 5:00 shift still overlaps her 5:30 one.
  begin
    perform public.sign_up_volunteer('10000000-0000-0000-0000-00000000000a', 'Judy Baker', 'judy@example.com', '+15125550180',
            array['3e1d0000-0000-0000-0000-000000000001']::uuid[], false, '[]', '[]');
    raise exception 'FAIL: added an overlapping shift on a second visit';
  exception when sqlstate 'P0003' then null;
  end;

  -- And she can bring as many things as she likes: 14 more in one go.
  insert into public.station_items (station_id, event_id, name, needed)
  select '20000000-0000-0000-0000-0000000000f1', '10000000-0000-0000-0000-00000000000a', 'Extra ' || n, 2
    from generate_series(1, 14) n;
  perform public.sign_up_volunteer('10000000-0000-0000-0000-00000000000a', 'Judy Baker', 'judy@example.com', '+15125550180',
          array[]::uuid[], false, '[]',
          (select jsonb_agg(jsonb_build_object('item', id)) from public.station_items where name like 'Extra %'));
  assert (select count(*) from public.item_signups where volunteer_id = judy) = 15, 'Judy is bringing 15 things';

  delete from public.volunteers where id = judy;
  delete from public.station_items where name like 'Extra %';
  delete from public.shifts where id in ('3e1d0000-0000-0000-0000-000000000001', '3e1d0000-0000-0000-0000-000000000002');
  delete from public.station_items where id = '7e1d0000-0000-0000-0000-000000000003';
end $$;
reset role;

-- A volunteer under 18 bringing something: the public board shows what, never their name.
insert into public.volunteers (id, event_id, full_name, email, phone, minor)
values ('7e1d0000-0000-0000-0000-0000000000f9', '10000000-0000-0000-0000-00000000000a', 'Kit Y.', 'kit@example.com', '+15125550188', true);
insert into public.station_items (id, station_id, event_id, name, needed)
select '7e1d0000-0000-0000-0000-0000000000f8', station_id, event_id, 'Cookies for the bake table', 5
  from public.station_items where event_id = '10000000-0000-0000-0000-00000000000a' limit 1;
insert into public.item_signups (item_id, event_id, volunteer_id, note)
values ('7e1d0000-0000-0000-0000-0000000000f8', '10000000-0000-0000-0000-00000000000a', '7e1d0000-0000-0000-0000-0000000000f9', 'Cookies');
set role anon;
do $$ begin
  assert (select first_name is null from public.public_item_board('10000000-0000-0000-0000-00000000000a') where note = 'Cookies'),
         'the public never sees the name of a volunteer under 18 on the bring list';
  assert not exists (select 1 from public.public_item_board('10000000-0000-0000-0000-00000000000a') where first_name in ('Kit', 'Kit Y.')),
         'not even their first name';
end $$;
reset role;
delete from public.volunteers where id = '7e1d0000-0000-0000-0000-0000000000f9';
delete from public.station_items where id = '7e1d0000-0000-0000-0000-0000000000f8';

-- The board shows first names and notes, never emails or phones; not for drafts.
set role anon;
do $$ begin
  assert (select first_name = 'Pat' and note = 'Brownies' from public.public_item_board('10000000-0000-0000-0000-00000000000a') limit 1),
         'the public sees who is bringing what by first name';
  begin
    perform 1 from public.item_signups;
    raise exception 'FAIL: the public read item sign-ups directly';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.sign_up_volunteer('10000000-0000-0000-0000-00000000000a', 'X', 'x@example.com', '1', array[]::uuid[], false, '[]', '[]');
    raise exception 'FAIL: the public called sign_up_volunteer directly';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
-- The Volunteer Lead sees the sign-ups; a stranger doesn't.
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
do $$ begin
  assert (select count(*) from public.item_signups where event_id = '10000000-0000-0000-0000-00000000000a') = 1,
         'a Volunteer Lead sees who is bringing what';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  assert not exists (select 1 from public.item_signups), 'a stranger can''t see item sign-ups';
end $$;
-- The volunteer, signed in with their email, sees and cancels their own.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f9","email":"pat.potluck@example.com"}';
do $$ begin
  assert (select count(*) from public.my_items()) = 1, 'a volunteer sees their own items';
  assert public.cancel_my_item((select signup_id from public.my_items() limit 1)), 'and cancels one';
end $$;
reset role;
delete from public.stations where id = '20000000-0000-0000-0000-0000000000f1';
delete from public.volunteers where email = 'pat.potluck@example.com';
delete from public.volunteer_dropped_shifts where item_id is not null;

-- ---------------------------------------------------------------------------
-- Group sign-ups (20270102000000): each person on their own shifts, adults-only
-- shifts and minimum ages, capacity counting everyone, the guardian's
-- permanent confirmation, switching shifts, and summary choices.
-- ---------------------------------------------------------------------------
set role service_role;
do $$
declare
  day     timestamptz := date_trunc('day', now() + interval '14 days');
  consent text := 'I confirm I am this volunteer''s parent or legal guardian, or have their permission to sign them up.';
  r       jsonb;
  judy    uuid;
  maya    uuid;
  bob     uuid;
  tickets uuid := '9a000000-0000-0000-0000-000000000004';
begin
  insert into public.shifts (id, station_id, title, starts_at, ends_at, max_capacity, adults_only, min_age) values
    ('9a000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', 'Chairs', day + interval '17 hours', day + interval '18 hours', 3, false, null),
    ('9a000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-00000000000a', 'Concessions', day + interval '18 hours', day + interval '20 hours', 1, false, null),
    ('9a000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-00000000000a', 'Parking', day + interval '15 hours', day + interval '16 hours', 5, true, null),
    ('9a000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-00000000000a', 'Tickets', day + interval '20 hours', day + interval '21 hours', 5, false, 16);

  -- Who can take which shift.
  assert public.shift_ineligible('9a000000-0000-0000-0000-000000000003', false, null) is null, 'adults can take adults-only shifts';
  assert public.shift_ineligible('9a000000-0000-0000-0000-000000000003', true, 17) = 'Adults only', 'minors can''t take adults-only shifts';
  assert public.shift_ineligible(tickets, true, 15) = 'Ages 16 and up', 'a 15-year-old is too young for a 16-and-up shift';
  assert public.shift_ineligible(tickets, true, 16) is null, 'a 16-year-old can take it';
  assert public.shift_ineligible(tickets, true, null) = 'Ages 16 and up', 'a minor with no age can''t take a shift with a minimum age';
  assert public.shift_ineligible(tickets, false, null) is null, 'an adult can take a shift with a minimum age';
  assert public.shift_ineligible('9a000000-0000-0000-0000-000000000001', true, 10) is null, 'anyone can take an open shift';

  -- A minor in the group needs the guardian's confirmation; nothing is saved without it.
  begin
    perform public.sign_up_group('10000000-0000-0000-0000-00000000000a', 'Judy Ortiz', 'judy.o@example.com', '+15125550190',
      array['9a000000-0000-0000-0000-000000000001']::uuid[], false, null, '[]',
      '[{"name": "Maya Ortiz", "minor": true, "age": 15, "shift_ids": ["9a000000-0000-0000-0000-000000000001"]}]', null);
    raise exception 'FAIL: signed up a minor without the guardian''s confirmation';
  exception when sqlstate 'P0006' then null;
  end;
  assert not exists (select 1 from public.volunteers where email = 'judy.o@example.com'), 'no confirmation saves nothing';

  -- A 15-year-old can't be put on a 16-and-up shift, or an adults-only one.
  begin
    perform public.sign_up_group('10000000-0000-0000-0000-00000000000a', 'Judy Ortiz', 'judy.o@example.com', '+15125550190',
      array['9a000000-0000-0000-0000-000000000001']::uuid[], false, null, '[]',
      '[{"name": "Maya Ortiz", "minor": true, "age": 15, "shift_ids": ["9a000000-0000-0000-0000-000000000004"]}]', consent);
    raise exception 'FAIL: a 15-year-old took a 16-and-up shift';
  exception when sqlstate 'P0005' then null;
  end;
  begin
    perform public.sign_up_group('10000000-0000-0000-0000-00000000000a', 'Judy Ortiz', 'judy.o@example.com', '+15125550190',
      array['9a000000-0000-0000-0000-000000000001']::uuid[], false, null, '[]',
      '[{"name": "Maya Ortiz", "minor": true, "age": 17, "shift_ids": ["9a000000-0000-0000-0000-000000000003"]}]', consent);
    raise exception 'FAIL: a minor took an adults-only shift';
  exception when sqlstate 'P0005' then null;
  end;
  assert not exists (select 1 from public.volunteers where email = 'judy.o@example.com'), 'a refused person saves no one in the group';
  assert (select registered_count from public.shifts where id = '9a000000-0000-0000-0000-000000000001') = 0, 'and takes no spots';

  -- Up to 6 other people.
  begin
    perform public.sign_up_group('10000000-0000-0000-0000-00000000000a', 'Judy Ortiz', 'judy.o@example.com', '+15125550190',
      array['9a000000-0000-0000-0000-000000000001']::uuid[], false, null, '[]',
      (select jsonb_agg(jsonb_build_object('name', 'Helper ' || n, 'minor', false, 'shift_ids', jsonb_build_array('9a000000-0000-0000-0000-000000000003')))
         from generate_series(1, 7) n), null);
    raise exception 'FAIL: added 7 other people';
  exception when sqlstate 'P0001' then null;
  end;

  -- Judy, her daughter Maya (15) on the same shift, and her neighbor Bob on another.
  r := public.sign_up_group('10000000-0000-0000-0000-00000000000a', 'Judy Ortiz', 'judy.o@example.com', '+15125550190',
    array['9a000000-0000-0000-0000-000000000001']::uuid[], false, null, '[]',
    '[{"name": "Maya Ortiz", "minor": true, "age": 15, "shift_ids": ["9a000000-0000-0000-0000-000000000001"]},
      {"name": "Bob Lee", "minor": false, "email": "Bob.Lee@example.com", "phone": "+15125550191", "shift_ids": ["9a000000-0000-0000-0000-000000000002"]}]',
    consent);
  judy := (r ->> 'booker')::uuid;
  maya := (r -> 'people' ->> 0)::uuid;
  bob := (r -> 'people' ->> 1)::uuid;
  assert (select registered_count from public.shifts where id = '9a000000-0000-0000-0000-000000000001') = 2, 'Judy and Maya each take a spot';
  assert (select registered_count from public.shifts where id = '9a000000-0000-0000-0000-000000000002') = 1, 'Bob takes his own';
  assert (select contact_id = judy and minor and age = 15 and full_name = 'Maya O.' and email is null and phone = '+15125550190'
            from public.volunteers where id = maya), 'Maya is booked by Judy, kept as "Maya O." with her age, reached through Judy';
  assert (select contact_id = judy and email = 'bob.lee@example.com' and phone = '+15125550191' from public.volunteers where id = bob),
         'Bob is booked by Judy, with his own email and phone';
  assert (select access_token from public.volunteers where id = bob) <> (select access_token from public.volunteers where id = judy),
         'Bob has his own private link';
  assert (select count(*) from public.minor_consents where volunteer_id = maya) = 1, 'the guardian''s confirmation is kept for Maya';
  assert (select booker_name = 'Judy Ortiz' and booker_email = 'judy.o@example.com' and minor_name = 'Maya O.' and wording = consent
                 and timezone is not null and consented_at is not null
            from public.minor_consents where volunteer_id = maya), 'with who confirmed, when, and the exact words';
  assert not exists (select 1 from public.minor_consents where volunteer_id in (judy, bob)), 'adults get no confirmation record';

  -- A full shift refuses the whole group, and each person counts toward the spots.
  begin
    perform public.sign_up_group('10000000-0000-0000-0000-00000000000a', 'Ann Ash', 'ann@example.com', '+15125550192',
      array['9a000000-0000-0000-0000-000000000003']::uuid[], false, null, '[]',
      '[{"name": "Al Ash", "minor": false, "shift_ids": ["9a000000-0000-0000-0000-000000000002"]}]', null);
    raise exception 'FAIL: booked a full shift';
  exception when sqlstate 'P0002' then null;
  end;
  begin
    perform public.sign_up_group('10000000-0000-0000-0000-00000000000a', 'Ann Ash', 'ann@example.com', '+15125550192',
      array['9a000000-0000-0000-0000-000000000001']::uuid[], false, null, '[]',
      '[{"name": "Al Ash", "minor": false, "shift_ids": ["9a000000-0000-0000-0000-000000000001"]}]', null);
    raise exception 'FAIL: two people took the last spot';
  exception when sqlstate 'P0002' then null;
  end;
  assert not exists (select 1 from public.volunteers where email = 'ann@example.com'), 'a refused group saves no one';
  assert (select registered_count from public.shifts where id = '9a000000-0000-0000-0000-000000000001') = 2, 'and takes no spots';

  -- The confirmation can never be changed or deleted.
  begin
    update public.minor_consents set wording = 'Something else entirely, edited later.' where volunteer_id = maya;
    raise exception 'FAIL: edited a guardian''s confirmation';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.minor_consents where volunteer_id = maya;
    raise exception 'FAIL: deleted a guardian''s confirmation';
  exception when insufficient_privilege then null;
  end;

  -- Bob switches to Tickets with his own link; his old spot opens up and the summary hears of it.
  assert not public.swap_shift_with_pass((select id from public.volunteer_assignments where volunteer_id = bob), tickets,
           array[(select access_token from public.volunteers where id = judy)], '{}'),
         'Judy''s link can''t switch Bob''s shift';
  assert public.swap_shift_with_pass((select id from public.volunteer_assignments where volunteer_id = bob), tickets,
           array[(select access_token from public.volunteers where id = bob)], '{}'),
         'Bob switches his shift with his link';
  assert (select registered_count from public.shifts where id = '9a000000-0000-0000-0000-000000000002') = 0, 'Concessions has a spot again';
  assert (select registered_count from public.shifts where id = tickets) = 1, 'Tickets has Bob';
  assert exists (select 1 from public.volunteer_changes where volunteer_id = bob and to_shift_id = tickets), 'the switch is noted for the summary';
  -- Maya can't switch to a shift she's too young for.
  begin
    perform public.swap_shift_with_pass((select id from public.volunteer_assignments where volunteer_id = maya), tickets,
              array[(select access_token from public.volunteers where id = maya)], '{}');
    raise exception 'FAIL: a 15-year-old switched to a 16-and-up shift';
  exception when sqlstate 'P0005' then null;
  end;
end $$;
reset role;

-- No one but the server signs up a group.
set role anon;
do $$ begin
  begin
    perform public.sign_up_group('10000000-0000-0000-0000-00000000000a', 'X', 'x@example.com', '1', array[]::uuid[]);
    raise exception 'FAIL: the public called sign_up_group directly';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.minor_consents;
    raise exception 'FAIL: the public read guardian confirmations';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Only an adult can sign up a volunteer under 13 (owner, 2026-11-29; 20270212000000_privacy_live_fixes.sql).
-- Everything here is undone at the end (the last line rolls the block back), so later tests see no change.
set role service_role;
do $$
declare
  day     timestamptz := date_trunc('day', now() + interval '14 days');
  ev      uuid := '10000000-0000-0000-0000-00000000000a';
  greet   uuid := '9a000000-0000-0000-0000-0000000000c1';
  consent text := 'I confirm I am this volunteer''s parent or legal guardian, or have their permission to sign them up.';
  r       jsonb;
  teen    uuid;
  kid     uuid;
begin
  begin
    insert into public.shifts (id, station_id, title, starts_at, ends_at, max_capacity)
    values (greet, '20000000-0000-0000-0000-00000000000a', 'Greeters', day + interval '9 hours', day + interval '10 hours', 10);

    -- Under 18 and under 13, on their own: refused, nothing saved.
    begin
      perform public.sign_up_group(ev, 'Zoe K.', 'zoe.parent@example.com', '+15125550193', array[greet], true, 12, '[]', '[]', consent);
      raise exception 'FAIL: a 12-year-old signed themselves up';
    exception when sqlstate 'P0001' then
      assert sqlerrm like 'A parent or guardian needs to sign you up.%', 'a 12-year-old is told a parent or guardian signs them up: ' || sqlerrm;
    end;
    begin
      perform public.sign_up_volunteer(ev, 'Zoe K.', 'zoe.parent@example.com', '+15125550193', array[greet], true, '[]', '[]', 5);
      raise exception 'FAIL: a 5-year-old signed themselves up';
    exception when sqlstate 'P0001' then
      assert sqlerrm like 'A parent or guardian needs to sign you up.%', 'sign_up_volunteer refuses it too: ' || sqlerrm;
    end;
    -- Under 18 with no age: refused (the age decides whether an adult has to sign them up).
    begin
      perform public.sign_up_group(ev, 'Zoe K.', 'zoe.parent@example.com', '+15125550193', array[greet], true, null, '[]', '[]', consent);
      raise exception 'FAIL: someone under 18 signed up without an age';
    exception when sqlstate 'P0001' then
      assert sqlerrm = 'Please enter your age.', 'someone under 18 must give their age: ' || sqlerrm;
    end;
    assert not exists (select 1 from public.volunteers where email = 'zoe.parent@example.com'), 'a refused under-13 sign-up saves no one';
    assert not exists (select 1 from public.minor_consents where booker_email = 'zoe.parent@example.com'), 'and no permission record';
    assert (select registered_count from public.shifts where id = greet) = 0, 'and takes no spot';

    -- 13 to 17 can still sign up on their own, but can't add anyone under 13.
    begin
      perform public.sign_up_group(ev, 'Theo M.', 'theo.parent@example.com', '+15125550194', array[greet], true, 14, '[]',
        '[{"name": "Tia M.", "minor": true, "age": 9, "shift_ids": ["9a000000-0000-0000-0000-0000000000c1"]}]', consent);
      raise exception 'FAIL: a 14-year-old signed up a 9-year-old';
    exception when sqlstate 'P0001' then
      assert sqlerrm like 'A parent or guardian needs to sign up Tia M.%', 'a 14-year-old can''t add a 9-year-old: ' || sqlerrm;
    end;
    assert not exists (select 1 from public.volunteers where email = 'theo.parent@example.com'), 'that saves no one either';
    r := public.sign_up_group(ev, 'Theo M.', 'theo.parent@example.com', '+15125550194', array[greet], true, 13, '[]', '[]', consent);
    teen := (r ->> 'booker')::uuid;
    assert (select minor and age = 13 from public.volunteers where id = teen), 'a 13-year-old signs up on their own';
    assert exists (select 1 from public.minor_consents where volunteer_id = teen), 'with the permission record';

    -- An adult can still sign up a child under 13.
    r := public.sign_up_group(ev, 'Rosa Diaz', 'rosa.d@example.com', '+15125550195', array[greet], false, null, '[]',
      '[{"name": "Lucy Diaz", "minor": true, "age": 7, "shift_ids": ["9a000000-0000-0000-0000-0000000000c1"]}]', consent);
    kid := (r -> 'people' ->> 0)::uuid;
    assert (select minor and age = 7 and full_name = 'Lucy D.' from public.volunteers where id = kid), 'an adult signs up a 7-year-old';
    assert (select booker_name = 'Rosa Diaz' from public.minor_consents where volunteer_id = kid), 'with the adult''s permission record';
    assert (select registered_count from public.shifts where id = greet) = 3, 'Theo, Rosa, and Lucy each take a spot';

    raise exception 'undo' using errcode = 'P0099';
  exception when sqlstate 'P0099' then null;
  end;
  assert not exists (select 1 from public.shifts where id = greet), 'the under-13 checks leave nothing behind';
end $$;
reset role;

-- A parent can sign up just their child, and a teen who uses a parent's email gets their own record, whichever of
-- them signs up first (owner, 2026-12-01; 20270212000000_privacy_live_fixes.sql). Undone at the end.
set role service_role;
do $$
declare
  day      timestamptz := date_trunc('day', now() + interval '14 days');
  ev       uuid := '10000000-0000-0000-0000-00000000000a';
  greet    uuid := '9a000000-0000-0000-0000-0000000000c2';
  older    uuid := '9a000000-0000-0000-0000-0000000000c3';
  consent  text := 'I confirm I am this volunteer''s parent or legal guardian, or have their permission to sign them up.';
  r        jsonb;
  parent   uuid;
  teen     uuid;
  kid      uuid;
  e        record;
begin
  begin
    insert into public.shifts (id, station_id, title, starts_at, ends_at, max_capacity, adults_only, min_age) values
      (greet, '20000000-0000-0000-0000-00000000000a', 'Greeters 2', day + interval '11 hours', day + interval '12 hours', 10, false, null),
      (older, '20000000-0000-0000-0000-00000000000a', 'Ushers', day + interval '13 hours', day + interval '14 hours', 10, false, 16);

    -- An adult signs up only their child: no shift for themselves, still the contact, with a permission record.
    r := public.sign_up_group(ev, 'Nora Vance', 'nora.v@example.com', '+15125550170', array[]::uuid[], false, null, '[]',
      '[{"name": "Ivy Vance", "minor": true, "age": 8, "shift_ids": ["9a000000-0000-0000-0000-0000000000c2"]}]', consent);
    parent := (r ->> 'booker')::uuid;
    kid := (r -> 'people' ->> 0)::uuid;
    assert (select not minor and email = 'nora.v@example.com' and phone = '+15125550170' from public.volunteers where id = parent),
           'only a child: the adult is the contact, with their email and phone';
    assert not exists (select 1 from public.volunteer_assignments where volunteer_id = parent), 'and takes no shift';
    assert (select contact_id = parent and minor and age = 8 from public.volunteers where id = kid), 'the child is signed up under them';
    assert exists (select 1 from public.volunteer_assignments where volunteer_id = kid and shift_id = greet), 'on their shift';
    assert (select booker_email = 'nora.v@example.com' from public.minor_consents where volunteer_id = kid), 'with the adult''s permission record';
    -- Without the permission tick, nothing.
    begin
      perform public.sign_up_group(ev, 'Omar Wells', 'omar.w@example.com', '+15125550171', array[]::uuid[], false, null, '[]',
        '[{"name": "Ada Wells", "minor": true, "age": 9, "shift_ids": ["9a000000-0000-0000-0000-0000000000c2"]}]', null);
      raise exception 'FAIL: an adult signed up only a child without confirming permission';
    exception when sqlstate 'P0006' then null;
    end;
    assert not exists (select 1 from public.volunteers where email = 'omar.w@example.com'), 'no permission saves no one';
    -- Someone under 18 still picks a shift for themselves; and a sign-up of no one is refused.
    begin
      perform public.sign_up_group(ev, 'Kai W.', 'omar.w@example.com', '+15125550171', array[]::uuid[], true, 15, '[]',
        '[{"name": "Bo W.", "minor": true, "age": 14, "shift_ids": ["9a000000-0000-0000-0000-0000000000c2"]}]', consent);
      raise exception 'FAIL: someone under 18 signed up only another person';
    exception when sqlstate 'P0001' then
      assert sqlerrm = 'Pick a shift for yourself first.', 'someone under 18 takes a shift too: ' || sqlerrm;
    end;
    begin
      perform public.sign_up_group(ev, 'Omar Wells', 'omar.w@example.com', '+15125550171', array[]::uuid[], false, null, '[]', '[]', null);
      raise exception 'FAIL: a sign-up of no one was saved';
    exception when sqlstate 'P0001' then null;
    end;

    -- A teen adding someone under 18 gives their age (it decides whether an adult has to sign them up).
    begin
      perform public.sign_up_group(ev, 'Kai W.', 'omar.w@example.com', '+15125550171', array[greet], true, 15, '[]',
        '[{"name": "Bo W.", "minor": true, "shift_ids": ["9a000000-0000-0000-0000-0000000000c2"]}]', consent);
      raise exception 'FAIL: a teen added someone under 18 with no age';
    exception when sqlstate 'P0001' then
      assert sqlerrm = 'Please enter Bo W.''s age.', 'a teen must give the age of anyone under 18 they add: ' || sqlerrm;
    end;
    assert not exists (select 1 from public.volunteers where email = 'omar.w@example.com' or contact_email = 'omar.w@example.com'),
           'that saves no one';

    -- Parent first, then the teen with the parent's email: the teen gets their own record.
    r := public.sign_up_group(ev, 'Pat Reyes', 'pat.r@example.com', '+15125550172', array[greet], false, null, '[]', '[]', null);
    parent := (r ->> 'booker')::uuid;
    -- The under-13 check uses what the form said, not the parent's adult record that shares the email.
    begin
      perform public.sign_up_group(ev, 'Sam R.', 'pat.r@example.com', '+15125550172', array[greet], true, 14, '[]',
        '[{"name": "Tia R.", "minor": true, "age": 9, "shift_ids": ["9a000000-0000-0000-0000-0000000000c2"]}]', consent);
      raise exception 'FAIL: a 14-year-old using a parent''s email signed up a 9-year-old';
    exception when sqlstate 'P0001' then
      assert sqlerrm like 'A parent or guardian needs to sign up Tia R.%', 'a teen with a parent''s email can''t add a 9-year-old: ' || sqlerrm;
    end;
    -- Shift ages use the teen's own age, not the parent's adult record.
    begin
      perform public.sign_up_group(ev, 'Sam R.', 'pat.r@example.com', '+15125550172', array[older], true, 14, '[]', '[]', consent);
      raise exception 'FAIL: a 14-year-old took a 16-and-up shift under a parent''s adult record';
    exception when sqlstate 'P0005' then null;
    end;
    r := public.sign_up_group(ev, 'Sam R.', 'pat.r@example.com', '+15125550172', array[greet], true, 14, '[]', '[]', consent);
    teen := (r ->> 'booker')::uuid;
    assert teen <> parent, 'parent first: the teen gets their own record';
    assert (select minor and age = 14 and full_name = 'Sam R.' and email is null and contact_email = 'pat.r@example.com'
              from public.volunteers where id = teen), 'under 18, their own age, reached at the parent''s email';
    assert (select not minor and email = 'pat.r@example.com' from public.volunteers where id = parent), 'the parent''s record is unchanged';
    assert (select count(*) from public.volunteer_assignments where shift_id = greet and volunteer_id in (parent, teen)) = 2,
           'each takes their own spot';
    assert (select booker_volunteer_id = teen and booker_email = 'pat.r@example.com' from public.minor_consents where volunteer_id = teen),
           'with a permission record for the teen';
    select * into e from public.calendar_entries((select array_agg(id) from public.volunteer_assignments where volunteer_id = teen));
    assert e.volunteer_email = 'pat.r@example.com' and e.volunteer_name = 'Sam R.', 'the teen''s confirmation and reminders go to that email';
    -- Signing up again reuses the teen's record.
    r := public.sign_up_group(ev, 'Sam R.', 'pat.r@example.com', '+15125550172', array[greet], true, 14, '[]', '[]', consent);
    assert (r ->> 'booker')::uuid = teen, 'the teen signing up again reuses their record';

    -- Teen first, then the parent with the same email: the parent gets their own adult record.
    r := public.sign_up_group(ev, 'Lee Q.', 'quinn.f@example.com', '+15125550173', array[greet], true, 15, '[]', '[]', consent);
    teen := (r ->> 'booker')::uuid;
    assert (select minor and email = 'quinn.f@example.com' from public.volunteers where id = teen), 'the teen signs up with the parent''s email';
    r := public.sign_up_group(ev, 'Quinn Foster', 'quinn.f@example.com', '+15125550173', array[older], false, null, '[]', '[]', null);
    parent := (r ->> 'booker')::uuid;
    assert parent <> teen, 'teen first: the parent gets their own record';
    assert (select not minor and age is null and full_name = 'Quinn Foster' and email = 'quinn.f@example.com' from public.volunteers where id = parent),
           'an adult record with the email';
    assert (select minor and age = 15 and email is null and contact_email = 'quinn.f@example.com' from public.volunteers where id = teen),
           'the teen keeps their record, reached at the same email';
    assert exists (select 1 from public.volunteer_assignments where volunteer_id = parent and shift_id = older), 'the parent takes the 16-and-up shift';
    assert exists (select 1 from public.volunteer_assignments where volunteer_id = teen and shift_id = greet), 'the teen keeps their shift';
    assert exists (select 1 from public.minor_consents where volunteer_id = teen), 'and their permission record';
    select * into e from public.calendar_entries((select array_agg(id) from public.volunteer_assignments where volunteer_id = teen));
    assert e.volunteer_email = 'quinn.f@example.com', 'the teen''s emails still reach that address';
    r := public.sign_up_group(ev, 'Lee Q.', 'quinn.f@example.com', '+15125550173', array[greet], true, 15, '[]', '[]', consent);
    assert (r ->> 'booker')::uuid = teen, 'the teen signing up again finds their record';

    -- Minors can't join through the companions path without a permission record.
    begin
      perform public.sign_up_volunteer(ev, 'Gail Hart', 'gail.h@example.com', '+15125550174', array[greet], false,
        '[{"name": "Finn H.", "minor": true}]', '[]', null);
      raise exception 'FAIL: a minor was added without a permission record';
    exception when sqlstate 'P0006' then null;
    end;

    -- The 10-day deletion takes both records: they're volunteers of the event like any other.
    update public.events set starts_on = (now() - interval '20 days')::date, ends_on = (now() - interval '20 days')::date where id = ev;
    perform public.purge_volunteers();
    assert not exists (select 1 from public.volunteers where email in ('pat.r@example.com', 'quinn.f@example.com', 'nora.v@example.com')
                          or contact_email in ('pat.r@example.com', 'quinn.f@example.com')),
           'the 10-day deletion removes the parent''s and the teen''s records';

    raise exception 'undo' using errcode = 'P0099';
  exception when sqlstate 'P0099' then null;
  end;
  assert not exists (select 1 from public.shifts where id in (greet, older)), 'the shared-email checks leave nothing behind';
end $$;
reset role;

-- Round 2 (owner, 2026-12-01; 20270212000000_privacy_live_fixes.sql): a parent who signs up only their child sees,
-- cancels, and is reminded of the child's shift with their own link; a returning teen who forgets "I'm under 18" isn't
-- made into an adult record; a Coordinator doesn't see a teen's contact address off event day; the record function
-- isn't open to the public. Run as the database owner, switching roles inside; undone at the end.
do $$
declare
  day      timestamptz := date_trunc('day', now() + interval '14 days');
  ev       uuid := '10000000-0000-0000-0000-00000000000a';
  greet    uuid := '9a000000-0000-0000-0000-0000000000c4';
  later    uuid := '9a000000-0000-0000-0000-0000000000c5';
  consent  text := 'I confirm I am this volunteer''s parent or legal guardian, or have their permission to sign them up.';
  r        jsonb;
  parent   uuid;
  kid      uuid;
  grown    uuid;
  pat      uuid;
  teen     uuid;
  a        record;
  n        int;
begin
  assert not has_function_privilege('anon', 'public.volunteer_signup_record(uuid, text, text, text, boolean, int)', 'execute')
     and not has_function_privilege('authenticated', 'public.volunteer_signup_record(uuid, text, text, text, boolean, int)', 'execute'),
         'only the server makes sign-up records';
  assert not has_function_privilege('anon', 'public.pass_reaches(uuid, uuid[])', 'execute')
     and not has_function_privilege('authenticated', 'public.pass_reaches(uuid, uuid[])', 'execute')
     and not has_function_privilege('authenticated', 'public.pass_agenda(uuid[], uuid[])', 'execute'),
         'only the server checks links';
  begin
    insert into public.shifts (id, station_id, title, starts_at, ends_at, max_capacity) values
      (greet, '20000000-0000-0000-0000-00000000000a', 'Greeters 3', day + interval '15 hours', day + interval '16 hours', 10),
      (later, '20000000-0000-0000-0000-00000000000a', 'Greeters 4', day + interval '17 hours', day + interval '18 hours', 10);

    -- Only a child, twice: the same parent and child records, one spot.
    r := public.sign_up_group(ev, 'Nora Vance', 'nora.v@example.com', '+15125550170', array[]::uuid[], false, null, '[]',
      '[{"name": "Ivy Vance", "minor": true, "age": 8, "shift_ids": ["9a000000-0000-0000-0000-0000000000c4"]}]', consent);
    parent := (r ->> 'booker')::uuid;
    kid := (r -> 'people' ->> 0)::uuid;
    r := public.sign_up_group(ev, 'Nora Vance', 'nora.v@example.com', '+15125550170', array[]::uuid[], false, null, '[]',
      '[{"name": "Ivy Vance", "minor": true, "age": 8, "shift_ids": ["9a000000-0000-0000-0000-0000000000c4"]}]', consent);
    assert (r ->> 'booker')::uuid = parent and (r -> 'people' ->> 0)::uuid = kid, 'only a child, twice: the same records';
    assert (select count(*) from public.volunteer_assignments where volunteer_id = kid) = 1, 'and one spot';
    assert not exists (select 1 from public.volunteer_assignments where volunteer_id = parent), 'still no shift for the parent';
    -- An adult the parent adds with their own email gets their own link; the parent's doesn't reach them.
    r := public.sign_up_group(ev, 'Nora Vance', 'nora.v@example.com', '+15125550170', array[]::uuid[], false, null, '[]',
      '[{"name": "Jo Vance", "minor": false, "email": "jo.v@example.com", "shift_ids": ["9a000000-0000-0000-0000-0000000000c5"]}]', null);
    grown := (r -> 'people' ->> 0)::uuid;

    -- The parent's link sees the child's shift, marked as someone they signed up, reached at the parent's email.
    select * into a from public.pass_agenda(array[(select access_token from public.volunteers where id = parent)], '{}');
    assert a.volunteer_name = 'Ivy V.' and a.for_someone and a.volunteer_email = 'nora.v@example.com',
           'the parent''s link shows Ivy''s shift, marked as hers';
    select count(*) into n from public.pass_agenda(array[(select access_token from public.volunteers where id = parent)], '{}');
    assert n = 1, 'but not the shift of someone added with their own email';
    assert not public.pass_reaches(grown, array[(select access_token from public.volunteers where id = parent)]),
           'someone with their own email is reached only by their own link';
    -- Someone else's link reaches nothing of theirs.
    r := public.sign_up_group(ev, 'Pat Reyes', 'pat.r@example.com', '+15125550172', array[greet], false, null, '[]', '[]', null);
    pat := (r ->> 'booker')::uuid;
    assert not public.cancel_with_pass((select id from public.volunteer_assignments where volunteer_id = kid),
                                       array[(select access_token from public.volunteers where id = pat)], '{}'),
           'another volunteer''s link can''t cancel the child''s shift';
    -- The parent's link can switch and cancel it.
    assert public.swap_shift_with_pass((select id from public.volunteer_assignments where volunteer_id = kid), later,
                                       array[(select access_token from public.volunteers where id = parent)], '{}'),
           'the parent''s link switches the child''s shift';
    assert public.cancel_with_pass((select id from public.volunteer_assignments where volunteer_id = kid),
                                   array[(select access_token from public.volunteers where id = parent)], '{}'),
           'and cancels it';
    assert not exists (select 1 from public.volunteer_assignments where volunteer_id = kid), 'the child''s spot is free again';

    -- A teen with their own record at a parent's email isn't reached through the parent's link (they have their own).
    r := public.sign_up_group(ev, 'Sam R.', 'pat.r@example.com', '+15125550172', array[greet], true, 14, '[]', '[]', consent);
    teen := (r ->> 'booker')::uuid;
    select count(*) into n from public.pass_agenda(array[(select access_token from public.volunteers where id = pat)], '{}');
    assert n = 1, 'the parent''s link shows only the parent''s shift';
    -- The teen signing up again without ticking "I'm under 18" is refused, not made into an adult record.
    begin
      perform public.sign_up_group(ev, 'Sam Reyes', 'pat.r@example.com', '+15125550172', array[later], false, null, '[]', '[]', null);
      raise exception 'FAIL: a returning teen was booked as an adult';
    exception when sqlstate 'P0001' then
      assert sqlerrm = 'Someone under 18 already signed up with this email and a name like yours. If that''s you, tap Change shifts or details, tick “I''m under 18”, and confirm again. If not, use a different email.',
             'returning teen: ' || sqlerrm;
    end;
    assert not exists (select 1 from public.volunteer_assignments where shift_id = later and volunteer_id in (pat, teen)), 'nothing booked';
    -- The parent with their own name still signs up as themselves.
    r := public.sign_up_group(ev, 'Pat Reyes', 'pat.r@example.com', '+15125550172', array[later], false, null, '[]', '[]', null);
    assert (r ->> 'booker')::uuid = pat, 'the parent signs up again as themselves';

    -- Teen first, then the teen again without the tick: refused, and the teen's record is unchanged.
    r := public.sign_up_group(ev, 'Lee Q.', 'quinn.f@example.com', '+15125550173', array[greet], true, 15, '[]', '[]', consent);
    teen := (r ->> 'booker')::uuid;
    begin
      perform public.sign_up_group(ev, 'Lee Quinn', 'quinn.f@example.com', '+15125550173', array[later], false, null, '[]', '[]', null);
      raise exception 'FAIL: a returning teen (teen first) was made an adult record';
    exception when sqlstate 'P0001' then null;
    end;
    assert (select minor and email = 'quinn.f@example.com' and contact_email is null from public.volunteers where id = teen),
           'the teen''s record keeps its email and its age';
    assert (select count(*) from public.volunteers where email = 'quinn.f@example.com' or contact_email = 'quinn.f@example.com') = 1,
           'and no adult record was made';

    -- A Coordinator sees no teen's contact address off event day; a Volunteer Lead does.
    r := public.sign_up_group(ev, 'Sam R.', 'pat.r@example.com', '+15125550172', array[greet], true, 14, '[]', '[]', consent);
    set local role authenticated;
    perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}', true);
    select * into a from public.station_roster('20000000-0000-0000-0000-00000000000a') where volunteer_name = 'Sam R.' limit 1;
    assert a.email is null and a.phone is null and a.contact_locked, 'a Coordinator doesn''t see the teen''s contact address before event day';
    perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}', true);
    select * into a from public.station_roster('20000000-0000-0000-0000-00000000000a') where volunteer_name = 'Sam R.' limit 1;
    assert a.email = 'pat.r@example.com', 'a Volunteer Lead sees the address the teen is reached at';
    reset role;

    raise exception 'undo' using errcode = 'P0099';
  exception when sqlstate 'P0099' then null;
  end;
  assert not exists (select 1 from public.shifts where id in (greet, later)), 'the round 2 checks leave nothing behind';
end $$;
reset role;

-- Round 3 (owner, 2026-12-01; 20270212000000_privacy_live_fixes.sql): only people added on the sign-up page reach the
-- link of whoever signed them up; an under-18 a teen adds gives their own email; a sign-up returns only the shifts it
-- booked; nothing says why a shift doesn't fit someone already on the list; a parent switching their child's shift
-- hears the child's name; the permission words are saved as shown. Undone at the end.
set role service_role;
do $$
declare
  day      timestamptz := date_trunc('day', now() + interval '14 days');
  ev       uuid := '10000000-0000-0000-0000-00000000000a';
  a1       uuid := '9a000000-0000-0000-0000-0000000000c6';
  a2       uuid := '9a000000-0000-0000-0000-0000000000c7';
  a3       uuid := '9a000000-0000-0000-0000-0000000000c8';
  a4       uuid := '9a000000-0000-0000-0000-0000000000c9';
  adult_words text := 'I''m the parent or legal guardian of each volunteer under 18 in this sign-up, or I have their parent or guardian''s permission to sign them up.';
  teen_words  text := 'My parent or legal guardian has given me permission to sign up.';
  r        jsonb;
  parent   uuid;
  tok      uuid;
  kid      uuid;
  walked   uuid;
  teen     uuid;
  friend   uuid;
  n        int;
begin
  begin
    insert into public.shifts (id, station_id, title, starts_at, ends_at, max_capacity) values
      (a1, '20000000-0000-0000-0000-00000000000a', 'Greeters 5', day + interval '19 hours', day + interval '20 hours', 10),
      (a2, '20000000-0000-0000-0000-00000000000a', 'Greeters 6', day + interval '19 hours 30 minutes', day + interval '20 hours 30 minutes', 10),
      (a3, '20000000-0000-0000-0000-00000000000a', 'Greeters 7', day + interval '21 hours', day + interval '22 hours', 10),
      (a4, '20000000-0000-0000-0000-00000000000a', 'Greeters 8', day + interval '21 hours 30 minutes', day + interval '22 hours 30 minutes', 10);

    -- A parent signs up their child on the form, with the adult permission words, saved word for word.
    r := public.sign_up_group(ev, 'Rae Okafor', 'rae.o@example.com', '+15125550180', array[]::uuid[], false, null, '[]',
      '[{"name": "Tia Okafor", "minor": true, "age": 9, "shift_ids": ["9a000000-0000-0000-0000-0000000000c6"]}]', adult_words);
    parent := (r ->> 'booker')::uuid;
    kid := (r -> 'people' ->> 0)::uuid;
    tok := (select access_token from public.volunteers where id = parent);
    assert (select added_on_form from public.volunteers where id = kid), 'a child added on the form is marked as added there';
    assert (select wording from public.minor_consents where volunteer_id = kid) = adult_words, 'the adult version is saved as shown';
    -- The sign-up returns the shift it booked, and only that.
    assert (r -> 'assignments') = to_jsonb(array(select id from public.volunteer_assignments where volunteer_id = kid)),
           'a sign-up returns the shifts it booked';
    r := public.sign_up_group(ev, 'Rae Okafor', 'rae.o@example.com', '+15125550180', array[]::uuid[], false, null, '[]',
      '[{"name": "Tia Okafor", "minor": true, "age": 9, "shift_ids": ["9a000000-0000-0000-0000-0000000000c6"]}]', adult_words);
    assert jsonb_array_length(r -> 'assignments') = 0, 'the same sign-up again returns nothing (nothing new joins the device)';

    -- Someone the event's team adds with the parent (the walk-up desk, a spreadsheet import) isn't reached by the
    -- parent's link, and isn't marked as added on the form.
    walked := (public.signup_companions(ev, parent, '+15125550180', '[{"name": "Uma Okafor", "minor": false}]', true))[1];
    perform public.book_group(ev, array[walked], array[a3], false, false);
    assert not (select added_on_form from public.volunteers where id = walked), 'a walk-up added with someone isn''t marked';
    assert not public.pass_reaches(walked, array[tok]), 'the parent''s link doesn''t reach someone the team added with them';
    assert not public.cancel_with_pass((select id from public.volunteer_assignments where volunteer_id = walked), array[tok], '{}'),
           'or cancel their shift';
    select count(*) into n from public.pass_agenda(array[tok], '{}');
    assert n = 1, 'the parent''s link lists only the child they signed up on the form';
    -- An imported companion (not a walk-up) isn't reached either.
    walked := (public.signup_companions(ev, parent, '+15125550180', '[{"name": "Ike Okafor", "minor": false}]', false))[1];
    assert not public.pass_reaches(walked, array[tok]), 'nor someone imported with them';

    -- The parent adds Tia to a shift that overlaps hers: refused without saying what Tia already holds.
    begin
      perform public.sign_up_group(ev, 'Rae Okafor', 'rae.o@example.com', '+15125550180', array[]::uuid[], false, null, '[]',
        '[{"name": "Tia Okafor", "minor": true, "age": 9, "shift_ids": ["9a000000-0000-0000-0000-0000000000c7"]}]', adult_words);
      raise exception 'FAIL: an overlapping shift was booked for someone already on the list';
    exception when sqlstate 'P0001' then
      assert sqlerrm = 'We couldn''t add Tia O. to one of those shifts. Please pick a different shift for them.', 'generic refusal: ' || sqlerrm;
    end;
    -- Switching for the child with the parent's link: the messages name the child.
    perform public.book_group(ev, array[kid], array[a3], false, false);
    begin
      perform public.swap_shift_with_pass((select id from public.volunteer_assignments where volunteer_id = kid and shift_id = a1), a3, array[tok], '{}');
      raise exception 'FAIL: switched onto a shift the child already holds';
    exception when sqlstate 'P0001' then
      assert sqlerrm = 'Tia O. is already signed up for "Greeters 7".', 'switch, already held: ' || sqlerrm;
    end;
    begin
      perform public.swap_shift_with_pass((select id from public.volunteer_assignments where volunteer_id = kid and shift_id = a1), a4, array[tok], '{}');
      raise exception 'FAIL: switched onto an overlapping shift';
    exception when sqlstate 'P0003' then
      assert sqlerrm = '"Greeters 8" overlaps with another shift Tia O. signed up for.', 'switch, overlap: ' || sqlerrm;
    end;

    -- A teen signing up alone saves the teen words.
    r := public.sign_up_group(ev, 'Zoe K.', 'zoe.k@example.com', '+15125550181', array[a1], true, 15, '[]', '[]', teen_words);
    teen := (r ->> 'booker')::uuid;
    assert (select wording from public.minor_consents where volunteer_id = teen) = teen_words, 'the teen version is saved as shown';
    -- A teen adding a friend under 18 with no email: refused, nothing saved.
    begin
      perform public.sign_up_group(ev, 'Zoe K.', 'zoe.k@example.com', '+15125550181', array[a3], true, 15, '[]',
        '[{"name": "Max Lund", "minor": true, "age": 14, "shift_ids": ["9a000000-0000-0000-0000-0000000000c8"]}]', adult_words);
      raise exception 'FAIL: a teen added an under-18 with no email';
    exception when sqlstate 'P0001' then
      assert sqlerrm = 'Please enter Max L.''s own email. Anyone under 18 you add needs one.', 'teen adds a friend: ' || sqlerrm;
    end;
    assert not exists (select 1 from public.volunteers where full_name = 'Max L.'), 'no friend record was made';
    -- With the friend's own email: saved, and the friend is reached only by their own link.
    r := public.sign_up_group(ev, 'Zoe K.', 'zoe.k@example.com', '+15125550181', array[a3], true, 15, '[]',
      '[{"name": "Max Lund", "minor": true, "age": 14, "email": "max.l@example.com", "shift_ids": ["9a000000-0000-0000-0000-0000000000c8"]}]', adult_words);
    friend := (r -> 'people' ->> 0)::uuid;
    assert (select email = 'max.l@example.com' and minor from public.volunteers where id = friend), 'the friend has their own email';
    assert not public.pass_reaches(friend, array[(select access_token from public.volunteers where id = teen)]),
           'the teen''s link (in a parent''s inbox) doesn''t reach the friend';
    -- An adult adding a child with no email is unchanged.
    assert (select email is null from public.volunteers where id = kid), 'an adult can still add a child with no email';

    -- Someone outside the event can't mark a walk-up as added on the form (so the parent's link would reach them).
    set local role authenticated;
    perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}', true);
    update public.volunteers set added_on_form = true where id = walked;
    get diagnostics n = row_count;
    assert n = 0, 'a stranger can''t mark someone as added on the sign-up page';
    reset role;
    assert not (select added_on_form from public.volunteers where id = walked), 'the walk-up stays unmarked';

    raise exception 'undo' using errcode = 'P0099';
  exception when sqlstate 'P0099' then null;
  end;
  assert not exists (select 1 from public.shifts where id in (a1, a2, a3, a4)), 'the round 3 checks leave nothing behind';
end $$;
reset role;

-- The event team sees the confirmation (and the roster marks it); a stranger doesn't.
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
do $$ begin
  assert (select count(*) from public.minor_consents where minor_name = 'Maya O.') = 1, 'a Volunteer Lead sees the guardian''s confirmation';
  assert (select guardian_confirmed and signed_up_by = 'Judy Ortiz'
            from public.station_roster('20000000-0000-0000-0000-00000000000a') where volunteer_name = 'Maya O.'),
         'the roster shows Maya was booked by Judy, with her guardian''s confirmation';
  assert (select not guardian_confirmed from public.station_roster('20000000-0000-0000-0000-00000000000a') where volunteer_name = 'Bob Lee'),
         'adults show no guardian marker';
  begin
    update public.minor_consents set wording = 'Changed by a Volunteer Lead, not allowed.';
    raise exception 'FAIL: a Volunteer Lead edited a guardian''s confirmation';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  assert not exists (select 1 from public.minor_consents), 'a stranger sees no guardian confirmations';
end $$;

-- Summary choices: your own, on an event you run volunteers for; hosts set anyone's.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
do $$ begin
  insert into public.volunteer_digest_prefs (event_id, user_id, new_bookings, changes, cancellations)
  values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000002', false, true, true);
  begin
    insert into public.volunteer_digest_prefs (event_id, user_id, new_bookings, changes, cancellations)
    values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000001', false, false, false);
    raise exception 'FAIL: a Volunteer Lead set a host''s summary choices';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  begin
    insert into public.volunteer_digest_prefs (event_id, user_id) values ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-000000000006');
    raise exception 'FAIL: a stranger added summary choices to someone else''s event';
  exception when insufficient_privilege then null;
  end;
  assert not exists (select 1 from public.volunteer_digest_prefs), 'a stranger sees no summary choices';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  update public.volunteer_digest_prefs set new_bookings = true
   where event_id = '10000000-0000-0000-0000-00000000000a' and user_id = '00000000-0000-0000-0000-000000000002';
  assert (select new_bookings from public.volunteer_digest_prefs where user_id = '00000000-0000-0000-0000-000000000002'),
         'a host can change a Volunteer Lead''s summary choices';
end $$;
reset role;
delete from public.volunteer_digest_prefs;
delete from public.volunteers where email in ('judy.o@example.com', 'bob.lee@example.com') or full_name = 'Maya O.';
delete from public.shifts where id::text like '9a000000-%';
delete from public.volunteer_changes;
delete from public.volunteer_dropped_shifts;

delete from public.platform_admins where user_id = '00000000-0000-0000-0000-000000000006';

-- ---------------------------------------------------------------------------
-- Feedback (20270103000000): only the server saves it, only platform admins read it.
-- ---------------------------------------------------------------------------
set role service_role;
insert into public.feedback (kind, message, page, sender_hash, email)
values ('bug', 'The Save button did nothing.', '/e/future/volunteer', 'abc', 'sam@example.com');
reset role;
set role anon;
do $$ begin
  begin
    insert into public.feedback (kind, message, page, sender_hash) values ('idea', 'Spam', '/', 'x');
    raise exception 'FAIL: the public saved feedback directly';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.feedback;
    raise exception 'FAIL: the public read feedback';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  assert not exists (select 1 from public.feedback), 'a host can''t read anyone''s feedback';
  begin
    insert into public.feedback (kind, message, page, sender_hash) values ('idea', 'Sneaky', '/', 'x');
    raise exception 'FAIL: a signed-in user saved feedback directly';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-000000000006');
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  assert (select count(*) from public.feedback) = 1, 'a platform admin reads feedback';
end $$;
reset role;
delete from public.platform_admins where user_id = '00000000-0000-0000-0000-000000000006';
delete from public.feedback;
do $$ begin
  assert not (select public from storage.buckets where id = 'feedback-screenshots'), 'feedback screenshots are private';
end $$;

-- ---------------------------------------------------------------------------
-- Volunteer jobs: showing or hidden
-- ---------------------------------------------------------------------------
update public.organizations set subscription_status = 'active', package = 'event' where id = :'org_id';
insert into public.events (id, organization_id, name, slug, event_type, starts_on, ends_on, window_start, window_end, venue_address, volunteer_signup_open)
values ('10000000-0000-0000-0000-0000000000b7', :'org_id', 'Spring Fling', 'spring-fling-jobs', 'volunteer',
        current_date + 40, current_date + 40, now() + interval '40 days', now() + interval '40 days 4 hours', '1 School Rd', true);
insert into public.event_staff (event_id, user_id, role) values
  ('10000000-0000-0000-0000-0000000000b7', '00000000-0000-0000-0000-000000000002', 'volunteer_director'),
  ('10000000-0000-0000-0000-0000000000b7', '00000000-0000-0000-0000-000000000003', 'section_lead'),
  ('10000000-0000-0000-0000-0000000000b7', '00000000-0000-0000-0000-000000000007', 'section_lead');
do $$ begin
  assert (select showing from public.stations limit 1), 'jobs made before this update are showing';
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare ok boolean := false; msg text;
begin
  insert into public.stations (id, event_id, name, showing) values
    ('10000000-0000-0000-0000-0000000000b8', '10000000-0000-0000-0000-0000000000b7', 'Face painting', false),
    ('10000000-0000-0000-0000-0000000000b9', '10000000-0000-0000-0000-0000000000b7', 'Ticket table', true);
  insert into public.shifts (id, station_id, title, starts_at, ends_at, max_capacity) values
    ('10000000-0000-0000-0000-0000000000ba', '10000000-0000-0000-0000-0000000000b8', 'Morning', now() + interval '40 days', now() + interval '40 days 2 hours', 3);
  -- Only a hidden job: not ready to publish.
  begin
    update public.events set status = 'published' where id = '10000000-0000-0000-0000-0000000000b7';
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like 'Show at least one volunteer job%', 'a volunteer event needs a showing job to publish';
  -- The showing job has no shift yet, so it doesn't count either.
  ok := false;
  begin
    update public.events set status = 'published' where id = '10000000-0000-0000-0000-0000000000b7';
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'a showing job needs a shift or a thing to bring';
  insert into public.shifts (id, station_id, title, starts_at, ends_at, max_capacity) values
    ('10000000-0000-0000-0000-0000000000bb', '10000000-0000-0000-0000-0000000000b9', 'Morning', now() + interval '40 days', now() + interval '40 days 2 hours', 3);
  update public.events set status = 'published' where id = '10000000-0000-0000-0000-0000000000b7';
  -- The last showing job can't be hidden while it's live.
  ok := false;
  begin
    update public.stations set showing = false where id = '10000000-0000-0000-0000-0000000000b9';
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like '%last job volunteers can see%', 'the last showing job stays while the event is live';
  -- Hosts see hidden jobs (to preview them).
  assert exists (select 1 from public.stations where id = '10000000-0000-0000-0000-0000000000b8'), 'a host sees a hidden job';
  assert exists (select 1 from public.shifts where id = '10000000-0000-0000-0000-0000000000ba'), 'and its shifts';
end $$;
reset role;
insert into public.station_leads (station_id, user_id, event_id) values
  ('10000000-0000-0000-0000-0000000000b8', '00000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-0000000000b7'),
  ('10000000-0000-0000-0000-0000000000b9', '00000000-0000-0000-0000-000000000007', '10000000-0000-0000-0000-0000000000b7');
-- The public sees only showing jobs.
set role anon;
set request.jwt.claims = '{"role":"anon"}';
do $$ begin
  assert not exists (select 1 from public.stations where id = '10000000-0000-0000-0000-0000000000b8'), 'the public doesn''t see a hidden job';
  assert not exists (select 1 from public.shifts where id = '10000000-0000-0000-0000-0000000000ba'), 'or its shifts';
  assert exists (select 1 from public.stations where id = '10000000-0000-0000-0000-0000000000b9'), 'it sees a showing job';
end $$;
-- The sign-up page signs people up through the server: still not onto a hidden job.
set role service_role;
set request.jwt.claims = '{"role":"service_role"}';
do $$
declare ok boolean := false; msg text;
begin
  begin
    perform public.sign_up_volunteer('10000000-0000-0000-0000-0000000000b7', 'Pat Parent', 'pat@example.com', null,
                                     array['10000000-0000-0000-0000-0000000000ba']::uuid[]);
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like '%isn''t open for sign-up yet%', 'nobody signs up for a hidden job, even with its id';
  perform public.sign_up_volunteer('10000000-0000-0000-0000-0000000000b7', 'Pat Parent', 'pat@example.com', null,
                                   array['10000000-0000-0000-0000-0000000000bb']::uuid[]);
end $$;
reset role;
-- Switching shifts with a pass (through the server) can't land on a hidden job either.
select set_config('jobs.asg', a.id::text, false), set_config('jobs.vtok', v.access_token::text, false)
  from public.volunteer_assignments a join public.volunteers v on v.id = a.volunteer_id
 where v.email = 'pat@example.com' and a.shift_id = '10000000-0000-0000-0000-0000000000bb';
set role service_role;
set request.jwt.claims = '{"role":"service_role"}';
do $$ begin
  begin
    perform public.swap_shift_with_pass(current_setting('jobs.asg')::uuid, '10000000-0000-0000-0000-0000000000ba',
                                        array[current_setting('jobs.vtok')::uuid], '{}'::uuid[]);
  exception when others then null;
  end;
  assert (select shift_id from public.volunteer_assignments where id = current_setting('jobs.asg')::uuid) = '10000000-0000-0000-0000-0000000000bb',
         'a volunteer can''t switch onto a hidden job';
end $$;
reset role;
-- Demo mode's volunteer joins a showing job, never a hidden one.
insert into public.demo_events (owner_id, event_id) values ('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000b7');
set role service_role;
set request.jwt.claims = '{"role":"service_role"}';
do $$ begin
  perform public.demo_join('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000b7', 'd0000000-0000-0000-0000-000000000004');
  assert (select a.shift_id from public.volunteer_assignments a join public.volunteers v on v.id = a.volunteer_id
           where v.email = 'vol-1@demo.fieldcommandevents.com' and v.event_id = '10000000-0000-0000-0000-0000000000b7')
         = '10000000-0000-0000-0000-0000000000bb', 'the demo volunteer joins the showing job';
  perform public.demo_leave('00000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-0000000000b7');
end $$;
reset role;
-- Coordinators: their own hidden job, not anyone else's.
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","email":"lead@example.com"}';
do $$ begin
  assert exists (select 1 from public.stations where id = '10000000-0000-0000-0000-0000000000b8'), 'a Coordinator previews their own hidden job';
  assert exists (select 1 from public.shifts where id = '10000000-0000-0000-0000-0000000000ba'), 'and its shifts';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000007","email":"newlead@example.com"}';
do $$ begin
  assert not exists (select 1 from public.stations where id = '10000000-0000-0000-0000-0000000000b8'), 'another Coordinator doesn''t see it';
  assert not exists (select 1 from public.shifts where id = '10000000-0000-0000-0000-0000000000ba'), 'or its shifts';
  assert exists (select 1 from public.stations where id = '10000000-0000-0000-0000-0000000000b9'), 'they see their own showing job';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
do $$
declare ok boolean := false; msg text;
begin
  assert exists (select 1 from public.stations where id = '10000000-0000-0000-0000-0000000000b8'), 'a Volunteer Lead previews hidden jobs';
  -- Not even a Volunteer Lead adds a walk-up to a hidden job; they're told to show it first.
  begin
    perform public.add_walk_up('10000000-0000-0000-0000-0000000000ba', 'Wally Walkup', null);
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like 'This job is hidden from volunteers. Show it%', 'no walk-ups on a hidden job';
  ok := false;
  -- Signed up: the job can't be hidden, and its shift can't be deleted.
  update public.stations set showing = true where id = '10000000-0000-0000-0000-0000000000b8';
  begin
    update public.stations set showing = false where id = '10000000-0000-0000-0000-0000000000b9';
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like 'People are signed up for this job%', 'a job with sign-ups can''t be hidden';
  ok := false;
  begin
    delete from public.shifts where id = '10000000-0000-0000-0000-0000000000bb';
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'a shift with sign-ups can''t be deleted';
  ok := false;
  begin
    delete from public.stations where id = '10000000-0000-0000-0000-0000000000b9';
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'nor can its whole job';
  -- With another showing job, a job without sign-ups can be hidden again.
  update public.stations set showing = false where id = '10000000-0000-0000-0000-0000000000b8';
  -- Things to bring follow the same rules.
  insert into public.stations (id, event_id, name, signup_kind) values
    ('10000000-0000-0000-0000-0000000000bc', '10000000-0000-0000-0000-0000000000b7', 'Bake sale', 'items');
  insert into public.station_items (id, station_id, event_id, name, needed) values
    ('10000000-0000-0000-0000-0000000000bd', '10000000-0000-0000-0000-0000000000bc', '10000000-0000-0000-0000-0000000000b7', 'Brownies', 4);
end $$;
reset role;
set role service_role;
set request.jwt.claims = '{"role":"service_role"}';
select public.sign_up_volunteer('10000000-0000-0000-0000-0000000000b7', 'Bea Baker', 'bea@example.com', null, '{}'::uuid[], false, '[]',
                                '[{"item": "10000000-0000-0000-0000-0000000000bd"}]') is not null as signed_up \gset
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","email":"director@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    delete from public.station_items where id = '10000000-0000-0000-0000-0000000000bd';
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'a thing to bring with sign-ups can''t be deleted';
  ok := false;
  begin
    update public.stations set showing = false where id = '10000000-0000-0000-0000-0000000000bc';
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'nor its job hidden';
end $$;
reset role;
-- Things to bring on a hidden job are hidden too.
update public.stations set showing = false where id = '10000000-0000-0000-0000-0000000000b8';
insert into public.stations (id, event_id, name, signup_kind, showing) values
  ('10000000-0000-0000-0000-0000000000be', '10000000-0000-0000-0000-0000000000b7', 'Raffle prizes', 'items', false);
insert into public.station_items (id, station_id, event_id, name, needed) values
  ('10000000-0000-0000-0000-0000000000bf', '10000000-0000-0000-0000-0000000000be', '10000000-0000-0000-0000-0000000000b7', 'Gift cards', 5);
set role anon;
set request.jwt.claims = '{"role":"anon"}';
do $$ begin
  assert not exists (select 1 from public.station_items where id = '10000000-0000-0000-0000-0000000000bf'),
         'the public doesn''t see a hidden job''s things to bring';
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000007","email":"newlead@example.com"}';
do $$ begin
  assert not exists (select 1 from public.station_items where id = '10000000-0000-0000-0000-0000000000bf'),
         'nor does another Coordinator';
end $$;
-- Every other way onto a hidden job is refused too, even for organizers.
set role service_role;
set request.jwt.claims = '{"role":"service_role"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.sign_up_group('10000000-0000-0000-0000-0000000000b7', 'Gus Group', 'gus@example.com', null,
                                 array['10000000-0000-0000-0000-0000000000ba']::uuid[]);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'the group sign-up refuses a hidden job';
  ok := false;
  begin
    perform public.sign_up_volunteer('10000000-0000-0000-0000-0000000000b7', 'Ida Item', 'ida@example.com', null, '{}'::uuid[], false, '[]',
                                     '[{"item": "10000000-0000-0000-0000-0000000000bf"}]');
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'and a hidden job''s thing to bring';
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare ok boolean := false; msg text;
begin
  begin
    perform public.import_volunteer('10000000-0000-0000-0000-0000000000b7', 'Ivy Import', 'ivy@example.com', null, false, '[]',
                                    array['10000000-0000-0000-0000-0000000000ba']::uuid[]);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'a host can''t import people onto a hidden job';
  -- A shift with sign-ups can't move into a hidden job.
  ok := false;
  begin
    update public.shifts set station_id = '10000000-0000-0000-0000-0000000000b8' where id = '10000000-0000-0000-0000-0000000000bb';
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like '%can''t move to a hidden job%', 'a signed-up shift doesn''t move into a hidden job';
  -- A live event keeps a job volunteers can see: its last ones can't be deleted.
  insert into public.stations (id, event_id, name) values
    ('10000000-0000-0000-0000-0000000000c0', '10000000-0000-0000-0000-0000000000b7', 'Parking');
  insert into public.shifts (id, station_id, title, starts_at, ends_at, max_capacity) values
    ('10000000-0000-0000-0000-0000000000c1', '10000000-0000-0000-0000-0000000000c0', 'Morning', now() + interval '40 days', now() + interval '40 days 2 hours', 3);
  delete from public.stations where id = '10000000-0000-0000-0000-0000000000c0';
end $$;
reset role;
-- Only one showing job left: its shift can't go.
delete from public.item_signups where item_id = '10000000-0000-0000-0000-0000000000bd';
delete from public.stations where id = '10000000-0000-0000-0000-0000000000bc';
delete from public.volunteer_assignments where shift_id = '10000000-0000-0000-0000-0000000000bb';
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare ok boolean := false; msg text;
begin
  begin
    delete from public.shifts where id = '10000000-0000-0000-0000-0000000000bb';
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like 'Volunteers need at least one job%', 'the last showing job''s last shift stays while the event is live';
  ok := false;
  begin
    delete from public.stations where id = '10000000-0000-0000-0000-0000000000b9';
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'and so does the job';
  -- Replacing its shifts (new ones first, like "Fill the day") is fine.
  insert into public.shifts (id, station_id, title, starts_at, ends_at, max_capacity) values
    ('10000000-0000-0000-0000-0000000000c3', '10000000-0000-0000-0000-0000000000b9', 'Midday', now() + interval '40 days 2 hours', now() + interval '40 days 4 hours', 3);
  delete from public.shifts where id = '10000000-0000-0000-0000-0000000000bb';
end $$;
reset role;
-- Switching a live event to a volunteer event needs a showing job too.
insert into public.events (id, organization_id, name, slug, status, event_type, starts_on, ends_on, window_start, window_end, venue_address)
values ('10000000-0000-0000-0000-0000000000c2', :'org_id', 'Fun Fair', 'fun-fair-switch', 'published', 'fair',
        current_date + 40, current_date + 40, now() + interval '40 days', now() + interval '40 days 4 hours', '1 School Rd');
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare ok boolean := false; msg text;
begin
  begin
    update public.events set event_type = 'volunteer' where id = '10000000-0000-0000-0000-0000000000c2';
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like 'Show at least one volunteer job%', 'a live event can''t become a volunteer event without a showing job';
end $$;
reset role;
delete from public.events where id = '10000000-0000-0000-0000-0000000000c2';
-- Deleting the whole event takes everything with it.
delete from public.events where id = '10000000-0000-0000-0000-0000000000b7';
do $$ begin
  assert not exists (select 1 from public.shifts where id = '10000000-0000-0000-0000-0000000000bb'), 'deleting the event removes its signed-up shifts too';
end $$;

-- Band registration rules (20270107000000): publishing needs a deadline and a classification,
-- registration needs a deadline to open, classifications bands use stay, one at a time, https links.
insert into public.events (id, organization_id, name, slug, status, event_type, starts_on, ends_on, window_start, window_end,
                           venue_address, classifications)
values ('10000000-0000-0000-0000-0000000000d1', :'org_id', 'Rules Invitational', 'rules-invitational', 'draft', 'band_contest',
        current_date + 50, current_date + 50, now() + interval '50 days', now() + interval '50 days 10 hours', '1 Field Rd', '{}');
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare ok boolean; msg text; ev uuid := '10000000-0000-0000-0000-0000000000d1'; cls text[];
begin
  ok := false;
  begin
    update public.events set status = 'published' where id = ev;
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like 'Publishing needs a registration deadline%', 'a band contest can''t publish without a deadline';

  update public.events set band_registration_deadline = current_date + 30 where id = ev;
  ok := false;
  begin
    update public.events set status = 'published' where id = ev;
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like 'Publishing needs at least one classification%', 'or without a classification';

  cls := public.add_event_classification(ev, ' 1A ');
  cls := public.add_event_classification(ev, '1A');
  assert cls = array['1A'], 'classifications are added once, trimmed';
  cls := public.add_event_classification(ev, 'Class AA');
  assert cls = array['1A', 'Class AA'], 'and added one at a time';
  ok := false;
  begin
    perform public.add_event_classification(ev, '   ');
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'a blank classification is refused';

  update public.events set status = 'published' where id = ev;

  ok := false;
  begin
    update public.events set band_registration_deadline = null where id = ev;
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'a live band contest''s deadline can''t be cleared';

  cls := public.remove_event_classification(ev, 'Class AA');
  ok := false;
  begin
    perform public.remove_event_classification(ev, '1A');
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like 'Publishing needs at least one classification%', 'a live band contest keeps at least one classification';
end $$;
reset role;
-- A band registered in 1A keeps 1A on the list.
update public.events set band_registration_open = true where id = '10000000-0000-0000-0000-0000000000d1';
insert into public.bands (event_id, director_user_id, school_name, band_name, classification, school_address,
                          contact_email, head_director_name, head_director_email, head_director_phone,
                          student_count, chaperone_count)
values ('10000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-000000000005', 'Rule HS', 'Rule Band', '1A', 'addr',
        'rule@example.com', 'Ru Le', 'rule@example.com', '+15125550111', 60, 5);
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare ok boolean; msg text; ev uuid := '10000000-0000-0000-0000-0000000000d1';
begin
  perform public.add_event_classification(ev, '2A');
  ok := false;
  begin
    update public.events set classifications = array['2A'] where id = ev;
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like 'Bands are registered in 1A%', 'a classification bands are registered in can''t be removed';
  perform public.remove_event_classification(ev, '2A');

  -- Reopening registration needs a deadline (closing first, as superuser can't clear it while live).
  update public.events set band_registration_open = false where id = ev;

  ok := false;
  begin
    update public.events set payment_link = 'http://example.com/pay' where id = ev;
  exception when check_violation then ok := true;
  end;
  assert ok, 'a payment link must be https';
  update public.events set payment_link = 'https://example.com/pay' where id = ev;
end $$;
reset role;
-- Reopening with no deadline: set up as the server (unpublished, no deadline), then try as the host.
update public.events set status = 'draft', band_registration_deadline = null where id = '10000000-0000-0000-0000-0000000000d1';
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare ok boolean := false; msg text;
begin
  begin
    update public.events set band_registration_open = true where id = '10000000-0000-0000-0000-0000000000d1';
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like 'Pick a registration deadline%', 'registration can''t open without a deadline';
end $$;
-- The deadline falls before contest day; the chaperone limit stays at or above what bands bring;
-- classifications match without case, and rename moves their bands.
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare ok boolean; msg text; ev uuid := '10000000-0000-0000-0000-0000000000d1'; cls text[];
begin
  ok := false;
  begin
    update public.events set band_registration_deadline = current_date + 50 where id = ev;
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like 'The registration deadline needs to be before contest day%', 'a deadline on contest day is refused';
  update public.events set band_registration_deadline = current_date + 30 where id = ev;
  ok := false;
  begin
    update public.events set starts_on = current_date + 20, ends_on = current_date + 20 where id = ev;
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like 'The registration deadline needs to be before contest day%', 'moving contest day before the deadline is refused';

  ok := false;
  begin
    update public.events set chaperone_limit = 3 where id = ev;
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like 'Rule Band registered 5 chaperones%', 'the chaperone limit can''t drop below a registered band';
  update public.events set chaperone_limit = 5 where id = ev;

  cls := public.add_event_classification(ev, '1a');
  assert cls = array['1A'], 'a classification differing only in case isn''t added twice';

  cls := public.rename_event_classification(ev, '1A', '1A Small');
  assert cls = array['1A Small'], 'a classification with bands can be renamed';
  perform public.add_event_classification(ev, '2A');
  ok := false;
  begin
    perform public.rename_event_classification(ev, '2A', '1a small');
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like '1a small is already a classification%', 'a rename can''t duplicate another classification';
  perform public.remove_event_classification(ev, '2A');
end $$;
reset role;
do $$ begin
  assert (select classification from public.bands where event_id = '10000000-0000-0000-0000-0000000000d1') = '1A Small',
    'renaming a classification moves its bands with it';
end $$;
set role authenticated;
-- Someone outside the event can't add or remove classifications.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.add_event_classification('10000000-0000-0000-0000-0000000000d1', '9A');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'a stranger can''t add a classification';
  ok := false;
  begin
    perform public.rename_event_classification('10000000-0000-0000-0000-0000000000d1', '1A Small', 'Mine');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'or rename one';
end $$;
reset role;
delete from public.events where id = '10000000-0000-0000-0000-0000000000d1';

-- Registration that opens on a set day (20270108000000): not open before it, open from it, and it
-- can't open after the deadline.
insert into public.events (id, organization_id, name, slug, status, event_type, starts_on, ends_on, window_start, window_end,
                           venue_address, classifications, band_registration_deadline, band_registration_open, band_registration_opens_on)
values ('10000000-0000-0000-0000-0000000000d2', :'org_id', 'Opens Later Classic', 'opens-later-classic', 'published', 'band_contest',
        current_date + 60, current_date + 60, now() + interval '60 days', now() + interval '60 days 10 hours', '1 Field Rd',
        '{1A}', current_date + 30, true, current_date + 5);
do $$ begin
  assert not public.band_registration_is_open('10000000-0000-0000-0000-0000000000d2'), 'registration isn''t open before its opening day';
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000005","email":"director@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    insert into public.bands (event_id, director_user_id, school_name, band_name, classification, school_address,
                              contact_email, head_director_name, head_director_email, head_director_phone, student_count, chaperone_count)
    values ('10000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-000000000005', 'Early HS', 'Early Band', '1A', 'addr',
            'early@example.com', 'Ear Ly', 'early@example.com', '+15125550112', 50, 2);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'a director can''t register before registration opens';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare ok boolean := false; msg text;
begin
  begin
    update public.events set band_registration_opens_on = current_date + 40 where id = '10000000-0000-0000-0000-0000000000d2';
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like 'Registration has to open on or before its deadline%', 'registration can''t open after its deadline';
  -- Today in the event's own time zone (the day can differ from UTC's near midnight).
  update public.events set band_registration_opens_on = (now() at time zone timezone)::date where id = '10000000-0000-0000-0000-0000000000d2';
  assert public.band_registration_is_open('10000000-0000-0000-0000-0000000000d2'), 'registration is open from its opening day';
  update public.events set band_registration_opens_on = null where id = '10000000-0000-0000-0000-0000000000d2';
  assert public.band_registration_is_open('10000000-0000-0000-0000-0000000000d2'), 'with no opening day, it''s open once published';
end $$;
reset role;
delete from public.events where id = '10000000-0000-0000-0000-0000000000d2';

-- ---------------------------------------------------------------------------
-- Spots held for adults (20270110000000): a job's shifts keep spots for adults;
-- under-18s can't take them (signing up or switching), adults go first in a
-- group, an organizer adding over capacity isn't held back, and the counts
-- show on a published event's sign-up page.
-- ---------------------------------------------------------------------------
set role service_role;
do $$
declare
  day   timestamptz := date_trunc('day', now() + interval '16 days');
  sh    uuid := '9c000000-0000-0000-0000-000000000001';
  sh2   uuid := '9c000000-0000-0000-0000-000000000002';
  t1 uuid; t2 uuid; t3 uuid; ad uuid; ad2 uuid; t4 uuid;
  ok boolean;
begin
  update public.stations set min_adults = 2 where id = '20000000-0000-0000-0000-00000000000a';
  insert into public.shifts (id, station_id, title, starts_at, ends_at, max_capacity) values
    (sh,  '20000000-0000-0000-0000-00000000000a', 'Teen concessions', day + interval '17 hours', day + interval '19 hours', 3),
    (sh2, '20000000-0000-0000-0000-00000000000a', 'Late concessions', day + interval '20 hours', day + interval '22 hours', 3);
  insert into public.volunteers (event_id, full_name, email, phone, minor) values
    ('10000000-0000-0000-0000-00000000000a', 'Teen A.', 'held.t1@example.com', '+15125550301', true) returning id into t1;
  insert into public.volunteers (event_id, full_name, email, phone, minor) values
    ('10000000-0000-0000-0000-00000000000a', 'Teen B.', 'held.t2@example.com', '+15125550302', true) returning id into t2;
  insert into public.volunteers (event_id, full_name, email, phone, minor) values
    ('10000000-0000-0000-0000-00000000000a', 'Teen C.', 'held.t3@example.com', '+15125550303', true) returning id into t3;
  insert into public.volunteers (event_id, full_name, email, phone, minor) values
    ('10000000-0000-0000-0000-00000000000a', 'Teen D.', 'held.t4@example.com', '+15125550304', true) returning id into t4;
  insert into public.volunteers (event_id, full_name, email, phone) values
    ('10000000-0000-0000-0000-00000000000a', 'Ada Adult', 'held.ad@example.com', '+15125550305') returning id into ad;
  insert into public.volunteers (event_id, full_name, email, phone) values
    ('10000000-0000-0000-0000-00000000000a', 'Abe Adult', 'held.ad2@example.com', '+15125550306') returning id into ad2;

  assert public.adults_still_needed(sh) = 2, 'an empty shift needs both its adults';
  -- 3 spots, 2 held for adults: one under-18 fits, a second doesn't.
  perform public.book_group('10000000-0000-0000-0000-00000000000a', array[t1], array[sh], false, false);
  ok := false;
  begin
    perform public.book_group('10000000-0000-0000-0000-00000000000a', array[t2], array[sh], false, false);
  exception when sqlstate 'P0005' then ok := true;
  end;
  assert ok, 'an under-18 can''t take a spot held for adults';
  -- An adult can, and it's still held for the other adult.
  perform public.book_group('10000000-0000-0000-0000-00000000000a', array[ad], array[sh], false, false);
  assert public.adults_still_needed(sh) = 1, 'one adult signed up, one still needed';
  ok := false;
  begin
    perform public.book_group('10000000-0000-0000-0000-00000000000a', array[t2], array[sh], false, false);
  exception when sqlstate 'P0005' then ok := true;
  end;
  assert ok, 'the last spot stays held for an adult';
  -- An organizer adding over capacity (a walk-up) isn't held back.
  perform public.book_group('10000000-0000-0000-0000-00000000000a', array[t2], array[sh], true, true);
  assert exists (select 1 from public.volunteer_assignments where shift_id = sh and volunteer_id = t2), 'an organizer can still add an under-18';

  -- A parent and teen signing up together: the adult goes first, so both fit in the order given teen-first.
  perform public.book_group('10000000-0000-0000-0000-00000000000a', array[t3, ad2], array[sh2], false, false);
  assert (select count(*) from public.volunteer_assignments where shift_id = sh2) = 2, 'a teen and adult together both fit';
  -- Now 1 spot left, 1 adult still needed: no more under-18s.
  ok := false;
  begin
    perform public.book_group('10000000-0000-0000-0000-00000000000a', array[t4], array[sh2], false, false);
  exception when sqlstate 'P0005' then ok := true;
  end;
  assert ok, 'with one spot left and one adult needed, an under-18 is refused';

  -- Adults-only jobs don't hold spots (nobody under 18 can sign up anyway).
  update public.stations set adults_only = true where id = '20000000-0000-0000-0000-00000000000a';
  assert public.adults_still_needed(sh2) = 0, 'an adults-only job holds no spots';
  update public.stations set adults_only = false where id = '20000000-0000-0000-0000-00000000000a';
end $$;

-- Switching to a shift whose open spot is held for an adult is refused for an under-18.
do $$
declare ok boolean := false; asg uuid; tok uuid;
begin
  select va.id, v.access_token into asg, tok from public.volunteer_assignments va join public.volunteers v on v.id = va.volunteer_id
   where v.email = 'held.t1@example.com';
  update public.events set volunteer_signup_open = true where id = '10000000-0000-0000-0000-00000000000a';
  begin
    perform public.swap_shift_with_pass(asg, '9c000000-0000-0000-0000-000000000002', array[tok], null);
  exception when sqlstate 'P0005' then ok := true;
  end;
  assert ok, 'an under-18 can''t switch into a spot held for adults';
end $$;

-- The sign-up page can read each shift's adults still needed (counts only).
set role anon;
do $$
begin
  assert (select adults_needed from public.shift_adult_needs('10000000-0000-0000-0000-00000000000a')
           where shift_id = '9c000000-0000-0000-0000-000000000002') = 1, 'a published event shows adults still needed';
end $$;
do $$
declare ok boolean := false;
begin
  begin
    perform public.adults_still_needed('9c000000-0000-0000-0000-000000000002');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'the public can''t call the per-shift helper directly';
end $$;
reset role;
delete from public.volunteers where email like 'held.%@example.com';
delete from public.shifts where id in ('9c000000-0000-0000-0000-000000000001', '9c000000-0000-0000-0000-000000000002');
update public.stations set min_adults = null where id = '20000000-0000-0000-0000-00000000000a';

-- ---------------------------------------------------------------------------
-- Meals for visiting bands (20270111000000): directors can say how many meals
-- they need on their own registration; the public can't write it; prices and
-- lengths stay in bounds.
-- ---------------------------------------------------------------------------
do $$
declare ok boolean;
begin
  assert has_column_privilege('authenticated', 'public.bands', 'meal_counts', 'INSERT'), 'directors can order meals when registering';
  assert has_column_privilege('authenticated', 'public.bands', 'meal_counts', 'UPDATE'), 'and change the order while registration is open';
  assert has_column_privilege('authenticated', 'public.bands', 'meal_note', 'UPDATE'), 'with a note';
  assert not has_column_privilege('anon', 'public.bands', 'meal_counts', 'UPDATE'), 'the public can''t';
  -- Meal counts are whole numbers from 0 to 2,000, in a plain object.
  assert public.valid_meal_counts('{"Regular": 110, "Vegetarian": 6}'), 'a normal order is fine';
  assert public.valid_meal_counts('{}'), 'no order is fine';
  assert not public.valid_meal_counts('{"Regular": -1}'), 'no negative counts';
  assert not public.valid_meal_counts('{"Regular": 2.5}'), 'no half meals';
  assert not public.valid_meal_counts('{"Regular": 5000}'), 'no impossible counts';
  assert not public.valid_meal_counts('{"Regular": "lots"}'), 'numbers only';
  assert not public.valid_meal_counts('[1, 2]'), 'a plain object only';
  ok := false;
  begin
    update public.events set meal_options = array['1','2','3','4','5','6','7','8','9','10','11'] where id = '10000000-0000-0000-0000-00000000000a';
  exception when check_violation then ok := true;
  end;
  assert ok, 'up to 10 meal options';
  ok := false;
  begin
    update public.events set meal_price_cents = -1 where id = '10000000-0000-0000-0000-00000000000a';
  exception when check_violation then ok := true;
  end;
  assert ok, 'a meal price can''t be negative';
  ok := false;
  begin
    update public.events set meal_details = repeat('x', 1001) where id = '10000000-0000-0000-0000-00000000000a';
  exception when check_violation then ok := true;
  end;
  assert ok, 'meal details stay under 1,000 characters';
  update public.events set meals_offered = true, meal_price_cents = 850 where id = '10000000-0000-0000-0000-00000000000a';
  assert (select meals_offered and meal_price_cents = 850 from public.events where id = '10000000-0000-0000-0000-00000000000a'), 'a host can offer meals with a price';
  update public.events set meals_offered = false, meal_price_cents = null where id = '10000000-0000-0000-0000-00000000000a';
end $$;

-- ---------------------------------------------------------------------------
-- Start from a previous contest (20270112000000): a host copies an earlier
-- contest's setup into a new draft on the same account. Shifts move to the new
-- day; strangers can't copy; a contest that's already set up can't be copied into.
-- ---------------------------------------------------------------------------
set role service_role;
insert into public.events (id, organization_id, name, slug, status, event_type, starts_on, ends_on, window_start, window_end, venue_address, classifications)
select '10000000-0000-0000-0000-0000000000c7', organization_id, 'Future Classic 2', 'future-2', 'draft', 'band_contest',
       starts_on + 364, ends_on + 364, window_start + interval '364 days', window_end + interval '364 days', venue_address, '{}'
  from public.events where id = '10000000-0000-0000-0000-00000000000a';
update public.events set event_type = 'band_contest', classifications = array['1A','2A'], chaperone_limit = 7,
       band_registration_deadline = starts_on - 1
 where id = '10000000-0000-0000-0000-00000000000a';
-- Another draft, ten years earlier: the moved deadline lands in the past.
insert into public.events (id, organization_id, name, slug, status, event_type, starts_on, ends_on, window_start, window_end, venue_address, classifications)
select '10000000-0000-0000-0000-0000000000ca', organization_id, 'Old Classic', 'old-classic', 'draft', 'band_contest',
       starts_on - 3650, ends_on - 3650, window_start - interval '3650 days', window_end - interval '3650 days', venue_address, '{}'
  from public.events where id = '10000000-0000-0000-0000-00000000000a';
-- A volunteer event on the same account.
insert into public.events (id, organization_id, name, slug, status, event_type, starts_on, ends_on, window_start, window_end, venue_address)
select '10000000-0000-0000-0000-0000000000c9', organization_id, 'Cleanup Day', 'cleanup-c9', 'draft', 'volunteer',
       starts_on + 364, ends_on + 364, window_start + interval '364 days', window_end + interval '364 days', venue_address
  from public.events where id = '10000000-0000-0000-0000-00000000000a';
reset role;
-- The same host's second account, with a draft band contest on it.
insert into public.organizations (id, name, slug) values ('60000000-0000-0000-0000-0000000000c8', 'Second Boosters', 'second-boosters');
insert into public.organization_members (organization_id, user_id, role)
values ('60000000-0000-0000-0000-0000000000c8', '00000000-0000-0000-0000-000000000001', 'owner');
set role service_role;
insert into public.events (id, organization_id, name, slug, status, event_type, starts_on, ends_on, window_start, window_end, venue_address, classifications)
select '10000000-0000-0000-0000-0000000000c8', '60000000-0000-0000-0000-0000000000c8', 'Other Classic', 'other-classic', 'draft', 'band_contest',
       starts_on + 364, ends_on + 364, window_start + interval '364 days', window_end + interval '364 days', venue_address, '{}'
  from public.events where id = '10000000-0000-0000-0000-00000000000a';
reset role;

set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.copy_band_contest_setup('10000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-0000000000c7');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'a stranger can''t copy a contest';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
-- Nobody signed in calls it any more (Duplicate event replaced it); its checks still hold for the server.
reset role;
do $$
declare ok boolean := false;
begin
  begin
    perform public.copy_band_contest_setup('10000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-0000000000c8');
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'a host of two accounts can''t copy a contest from one account into the other';
  assert (select classifications = '{}' from public.events where id = '10000000-0000-0000-0000-0000000000c8'), 'and nothing came over';
  ok := false;
  begin
    perform public.copy_band_contest_setup('10000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-0000000000c9');
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'only a band contest can start from a band contest';
  perform public.copy_band_contest_setup('10000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-0000000000ca');
  assert (select band_registration_deadline is null and classifications = array['1A','2A'] from public.events where id = '10000000-0000-0000-0000-0000000000ca'),
         'a deadline that would land in the past is left blank, and the rest still comes over';
end $$;
do $$
declare r jsonb; ok boolean := false;
begin
  r := public.copy_band_contest_setup('10000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-0000000000c7');
  assert (select n.band_registration_deadline is not distinct from
                 (case when o.band_registration_deadline + 364 >= current_date then o.band_registration_deadline + 364 end)
            from public.events n, public.events o
           where n.id = '10000000-0000-0000-0000-0000000000c7' and o.id = '10000000-0000-0000-0000-00000000000a'),
         'the deadline moves by the same number of days as contest day';
  assert (r ->> 'jobs')::int = (select count(*) from public.stations where event_id = '10000000-0000-0000-0000-00000000000a'), 'every job comes over';
  assert (select classifications = array['1A','2A'] and chaperone_limit = 7 from public.events where id = '10000000-0000-0000-0000-0000000000c7'),
         'registration settings come over';
  assert (select count(*) from public.shifts where event_id = '10000000-0000-0000-0000-0000000000c7')
       = (select count(*) from public.shifts where event_id = '10000000-0000-0000-0000-00000000000a'), 'every shift comes over';
  assert not exists (
    select 1 from public.shifts n
     where n.event_id = '10000000-0000-0000-0000-0000000000c7'
       and not exists (select 1 from public.shifts o where o.event_id = '10000000-0000-0000-0000-00000000000a'
                         and o.title = n.title and o.starts_at + interval '364 days' = n.starts_at)), 'shifts move to the new contest day';
  assert (select coalesce(sum(registered_count), 0) from public.shifts where event_id = '10000000-0000-0000-0000-0000000000c7') = 0, 'nobody signed up comes over';
  assert not exists (select 1 from public.bands where event_id = '10000000-0000-0000-0000-0000000000c7'), 'no bands come over';
  begin
    perform public.copy_band_contest_setup('10000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-0000000000c7');
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'a contest that''s already set up can''t be copied into';
end $$;
reset role;
set role service_role;
select set_config('app.cleaning_up', 'on', false);
delete from public.events where id in ('10000000-0000-0000-0000-0000000000c7', '10000000-0000-0000-0000-0000000000c8',
                                       '10000000-0000-0000-0000-0000000000c9', '10000000-0000-0000-0000-0000000000ca');
update public.events set band_registration_deadline = null where id = '10000000-0000-0000-0000-00000000000a';
select set_config('app.cleaning_up', 'off', false);
reset role;
delete from public.organizations where id = '60000000-0000-0000-0000-0000000000c8';

-- ---------------------------------------------------------------------------
-- My team (20270113000000): the removal ladder, leaving, co-host clean-up,
-- account-level co-host invitations, team spots (invitations hold one; past
-- events don't), and handing the account on.
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('0000007e-0000-0000-0000-000000000001', 'tmowner@example.com', '{"full_name":"Tia Owner"}'),
  ('0000007e-0000-0000-0000-000000000002', 'tmco1@example.com', '{"full_name":"Cal Cohost"}'),
  ('0000007e-0000-0000-0000-000000000003', 'tmco2@example.com', '{"full_name":"Coy Cohost"}'),
  ('0000007e-0000-0000-0000-000000000004', 'tmvl@example.com', '{"full_name":"Vi Lead"}'),
  ('0000007e-0000-0000-0000-000000000005', 'tmcoord@example.com', '{"full_name":"Cy Coord"}'),
  ('0000007e-0000-0000-0000-000000000006', 'tmpast@example.com', '{"full_name":"Pat Past"}');
insert into public.organizations (id, name, slug, subscription_status, free_until)
values ('7d000000-0000-0000-0000-000000000001', 'Team PTA', 'team-pta', 'comped', date '2099-01-01');
insert into public.organization_members (organization_id, user_id, role) values
  ('7d000000-0000-0000-0000-000000000001', '0000007e-0000-0000-0000-000000000001', 'owner'),
  ('7d000000-0000-0000-0000-000000000001', '0000007e-0000-0000-0000-000000000002', 'admin'),
  ('7d000000-0000-0000-0000-000000000001', '0000007e-0000-0000-0000-000000000003', 'admin');
insert into public.events (id, organization_id, name, slug, status, event_type, starts_on, ends_on, window_start, window_end, venue_address, timezone) values
  ('7d000000-0000-0000-0000-0000000000e1', '7d000000-0000-0000-0000-000000000001', 'Spring Fair', 'team-spring-fair', 'draft', 'volunteer',
   current_date + 30, current_date + 30, now() + interval '30 days', now() + interval '30 days 6 hours', '1 Fair Rd', 'America/Chicago'),
  ('7d000000-0000-0000-0000-0000000000e2', '7d000000-0000-0000-0000-000000000001', 'Last Fall', 'team-last-fall', 'draft', 'volunteer',
   current_date - 30, current_date - 30, now() - interval '30 days', now() - interval '30 days' + interval '6 hours', '1 Fair Rd', 'America/Chicago');
insert into public.stations (id, event_id, name) values
  ('7d000000-0000-0000-0000-0000000000b1', '7d000000-0000-0000-0000-0000000000e1', 'Ring toss');
insert into public.event_staff (event_id, user_id, role) values
  ('7d000000-0000-0000-0000-0000000000e1', '0000007e-0000-0000-0000-000000000004', 'volunteer_director'),
  ('7d000000-0000-0000-0000-0000000000e1', '0000007e-0000-0000-0000-000000000005', 'section_lead'),
  ('7d000000-0000-0000-0000-0000000000e2', '0000007e-0000-0000-0000-000000000006', 'section_lead');
-- Co-host 2 leads a job.
insert into public.station_leads (station_id, user_id, event_id)
values ('7d000000-0000-0000-0000-0000000000b1', '0000007e-0000-0000-0000-000000000003', '7d000000-0000-0000-0000-0000000000e1');

-- A co-host can't remove another co-host, or invite one.
set role authenticated;
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000002","email":"tmco1@example.com"}';
do $$
declare ok boolean := false;
begin
  delete from public.organization_members where user_id = '0000007e-0000-0000-0000-000000000003';
  assert exists (select 1 from public.organization_members where user_id = '0000007e-0000-0000-0000-000000000003'),
         'a co-host can''t remove another co-host';
  delete from public.organization_members where user_id = '0000007e-0000-0000-0000-000000000001';
  assert exists (select 1 from public.organization_members where user_id = '0000007e-0000-0000-0000-000000000001'),
         'nobody removes the Account Host';
  begin
    insert into public.invitations (organization_id, email, as_host, invited_by)
    values ('7d000000-0000-0000-0000-000000000001', 'tmnew@example.com', true, '0000007e-0000-0000-0000-000000000002');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'a co-host can''t invite a co-host';
  -- A co-host can remove Volunteer Leads and Coordinators.
  assert public.is_event_admin('7d000000-0000-0000-0000-0000000000e1'), 'a co-host hosts every event';
end $$;
-- A Coordinator leaves on their own; a Volunteer Lead can't remove another Volunteer Lead.
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000005","email":"tmcoord@example.com"}';
do $$ begin
  delete from public.event_staff where user_id = '0000007e-0000-0000-0000-000000000005';
  assert not exists (select 1 from public.event_staff where user_id = '0000007e-0000-0000-0000-000000000005'),
         'a Coordinator can leave an event';
end $$;
reset role;

-- The Account Host invites a co-host to the account (no event), and the invitation holds a spot.
reset role;
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-000000000006') on conflict do nothing;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
select public.set_account_package('7d000000-0000-0000-0000-000000000001', 'volunteer', 'standard', null, 'admin');
reset role;
delete from public.platform_admins where user_id = '00000000-0000-0000-0000-000000000006';
set role authenticated;
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000001","email":"tmowner@example.com"}';
do $$
declare ok boolean := false; msg text;
begin
  -- Owner, 2 co-hosts, and the Volunteer Lead: 4. Last Fall's Coordinator doesn't count.
  assert ((public.team_spots('7d000000-0000-0000-0000-000000000001')) ->> 'used')::int = 4, 'helpers on past events don''t hold a spot';
  insert into public.invitations (organization_id, email, as_host, invited_by)
  values ('7d000000-0000-0000-0000-000000000001', 'tmnew@example.com', true, '0000007e-0000-0000-0000-000000000001');
  assert ((public.team_spots('7d000000-0000-0000-0000-000000000001')) ->> 'used')::int = 5, 'an open invitation holds a spot';
  assert ((public.team_spots('7d000000-0000-0000-0000-000000000001')) ->> 'invited')::int = 1, 'and is counted as invited';
  begin
    insert into public.invitations (event_id, email, role, invited_by)
    values ('7d000000-0000-0000-0000-0000000000e1', 'tmsixth@example.com', 'section_lead', '0000007e-0000-0000-0000-000000000001');
  exception when insufficient_privilege then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like 'Your team is full%', 'a full team (invitations included) can''t invite more';
  -- Someone already on the team can be invited to another role without a new spot.
  insert into public.invitations (event_id, email, role, invited_by)
  values ('7d000000-0000-0000-0000-0000000000e1', 'tmvl@example.com', 'section_lead', '0000007e-0000-0000-0000-000000000001');
  delete from public.invitations where email = 'tmvl@example.com';
end $$;
-- Invitations can be looked up by account, as My team and team setup do (20270119000000).
do $$ begin
  assert exists (select 1 from public.invitations
                  where organization_id = '7d000000-0000-0000-0000-000000000001' and email = 'tmnew@example.com'),
         'the Account Host can find the account''s invitations by account';
end $$;
-- A Volunteer Lead doesn't see the account's co-host invitations (co-hosts and the Account Host do).
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000004","email":"tmvl@example.com"}';
do $$ begin
  assert not exists (select 1 from public.invitations where email = 'tmnew@example.com'), 'a Volunteer Lead can''t see co-host invitations';
end $$;
-- What a Volunteer Lead can't do (design review 2026-11-05): read the hosts' team count, remove
-- another Volunteer Lead, or see removed Volunteer Leads (they see removed Coordinators).
reset role;
set session_replication_role = replica;
insert into public.event_staff (event_id, user_id, role)
values ('7d000000-0000-0000-0000-0000000000e1', '0000007e-0000-0000-0000-000000000006', 'volunteer_director');
set session_replication_role = origin;
insert into public.team_removals (organization_id, event_id, role, user_id, email, full_name)
values ('7d000000-0000-0000-0000-000000000001', '7d000000-0000-0000-0000-0000000000e1', 'volunteer_director',
        '0000007e-0000-0000-0000-000000000006', 'tmgonevl@example.com', 'Gone Lead'),
       ('7d000000-0000-0000-0000-000000000001', '7d000000-0000-0000-0000-0000000000e1', 'section_lead',
        '0000007e-0000-0000-0000-000000000006', 'tmgonecoord@example.com', 'Gone Coordinator');
set role authenticated;
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000004","email":"tmvl@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.team_spots('7d000000-0000-0000-0000-000000000001');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'a Volunteer Lead can''t read the hosts'' team count';
  delete from public.event_staff where user_id = '0000007e-0000-0000-0000-000000000006' and role = 'volunteer_director';
  assert exists (select 1 from public.event_staff where user_id = '0000007e-0000-0000-0000-000000000006' and role = 'volunteer_director'),
         'a Volunteer Lead can''t remove another Volunteer Lead';
  assert exists (select 1 from public.team_removals where email = 'tmgonecoord@example.com'), 'a Volunteer Lead sees removed Coordinators';
  assert not exists (select 1 from public.team_removals where email = 'tmgonevl@example.com'), 'but not removed Volunteer Leads';
end $$;
reset role;
set session_replication_role = replica;
delete from public.event_staff where user_id = '0000007e-0000-0000-0000-000000000006' and role = 'volunteer_director';
set session_replication_role = origin;
delete from public.team_removals where email in ('tmgonevl@example.com', 'tmgonecoord@example.com');
set role authenticated;

-- The invited co-host accepts the account invitation.
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000006","email":"tmpast@example.com"}';
reset role;
update public.invitations set email = 'tmpast@example.com' where email = 'tmnew@example.com';
select set_config('tm.invite', (select token from public.invitations where email = 'tmpast@example.com' and as_host)::text, false);
set role authenticated;
do $$ begin
  assert public.accept_invitation(current_setting('tm.invite')::uuid) is null,
         'an account invitation has no event';
  assert exists (select 1 from public.organization_members where organization_id = '7d000000-0000-0000-0000-000000000001'
                   and user_id = '0000007e-0000-0000-0000-000000000006' and role = 'admin'), 'accepting makes them a co-host';
end $$;

-- Resending an expired invitation needs a free team spot, like a new one (20270115000000).
-- The team is full here (5 of 5 on Volunteer Command).
reset role;
set session_replication_role = replica;  -- add an old, expired invitation without today's checks
insert into public.invitations (organization_id, email, as_host, invited_by, expires_at)
values ('7d000000-0000-0000-0000-000000000001', 'tmexpired@example.com', true, '0000007e-0000-0000-0000-000000000001',
        now() - interval '1 day');
set session_replication_role = origin;
set role authenticated;
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000001","email":"tmowner@example.com"}';
do $$
declare ok boolean := false; msg text;
begin
  assert ((public.team_spots('7d000000-0000-0000-0000-000000000001')) ->> 'used')::int
       = ((public.team_spots('7d000000-0000-0000-0000-000000000001')) ->> 'max')::int, 'the team is full';
  begin
    perform public.prepare_invitation_email((select id from public.invitations where email = 'tmexpired@example.com'));
  exception when insufficient_privilege then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like 'Your team is full%', 'resending an expired invitation on a full team is refused';
  assert (select expires_at < now() from public.invitations where email = 'tmexpired@example.com'), 'and the link stays expired';
end $$;
-- A Volunteer Lead can see that the team is full (20270116000000); someone outside the account can't.
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000004","email":"tmvl@example.com"}';
do $$ begin
  assert public.team_is_full('7d000000-0000-0000-0000-000000000001'), 'a Volunteer Lead sees the team is full';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.team_is_full('7d000000-0000-0000-0000-000000000001');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'someone outside the account can''t ask whether its team is full';
end $$;
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000001","email":"tmowner@example.com"}';
-- People on an account's event team see who to ask; others see nothing (20270116000000).
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000004","email":"tmvl@example.com"}';
do $$ begin
  assert (select host_email from public.account_contacts(array['7d000000-0000-0000-0000-000000000001'::uuid])) = 'tmowner@example.com',
         'a Volunteer Lead sees the Account Host''s contact';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  assert not exists (select 1 from public.account_contacts(array['7d000000-0000-0000-0000-000000000001'::uuid])),
         'someone outside the account sees no contact';
end $$;
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000001","email":"tmowner@example.com"}';
-- Past helpers stop seeing an event 10 days after it ends (20270117000000); hosts keep it.
reset role;
insert into public.events (id, organization_id, name, slug, status, event_type, starts_on, ends_on, window_start, window_end, venue_address, timezone) values
  ('7d000000-0000-0000-0000-0000000000e3', '7d000000-0000-0000-0000-000000000001', 'Long Over', 'team-long-over', 'draft', 'volunteer',
   current_date - 20, current_date - 20, now() - interval '20 days', now() - interval '20 days' + interval '6 hours', '1 Fair Rd', 'America/Chicago'),
  ('7d000000-0000-0000-0000-0000000000e4', '7d000000-0000-0000-0000-000000000001', 'Just Over', 'team-just-over', 'draft', 'volunteer',
   current_date - 5, current_date - 5, now() - interval '5 days', now() - interval '5 days' + interval '6 hours', '1 Fair Rd', 'America/Chicago');
set session_replication_role = replica;
insert into public.event_staff (event_id, user_id, role) values
  ('7d000000-0000-0000-0000-0000000000e3', '0000007e-0000-0000-0000-000000000004', 'volunteer_director'),
  ('7d000000-0000-0000-0000-0000000000e4', '0000007e-0000-0000-0000-000000000004', 'volunteer_director');
set session_replication_role = origin;
set role authenticated;
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000004","email":"tmvl@example.com"}';
do $$ begin
  assert not exists (select 1 from public.events where id = '7d000000-0000-0000-0000-0000000000e3'),
         'a past Volunteer Lead can''t see an event 10 days after it ends';
  assert not public.can_manage_volunteers('7d000000-0000-0000-0000-0000000000e3'), 'or manage its volunteers';
  assert not exists (select 1 from public.event_staff where event_id = '7d000000-0000-0000-0000-0000000000e3'), 'or see its team';
  assert exists (select 1 from public.events where id = '7d000000-0000-0000-0000-0000000000e4'), 'within 10 days they still can';
  assert public.can_manage_volunteers('7d000000-0000-0000-0000-0000000000e4'), 'and still manage it';
  -- Leaving an event that's over doesn't erase it from their history.
  delete from public.event_staff where event_id = '7d000000-0000-0000-0000-0000000000e4' and user_id = '0000007e-0000-0000-0000-000000000004';
end $$;
reset role;
do $$ begin
  assert exists (select 1 from public.event_staff where event_id = '7d000000-0000-0000-0000-0000000000e4'
                   and user_id = '0000007e-0000-0000-0000-000000000004'), 'a past role can''t be left (it''s history)';
end $$;
-- Volunteer history, with only past events left: refused once they're more than 10 days over.
set session_replication_role = replica;
create temp table tm_lead_rows as
  select * from public.event_staff where user_id = '0000007e-0000-0000-0000-000000000004'
     and event_id not in ('7d000000-0000-0000-0000-0000000000e3', '7d000000-0000-0000-0000-0000000000e4');
delete from public.event_staff where user_id = '0000007e-0000-0000-0000-000000000004'
   and event_id not in ('7d000000-0000-0000-0000-0000000000e3', '7d000000-0000-0000-0000-0000000000e4');
set session_replication_role = origin;
set role authenticated;
do $$ begin
  assert public.can_see_volunteer_history('7d000000-0000-0000-0000-000000000001'), 'within 10 days of their event, a Volunteer Lead sees volunteer history';
end $$;
reset role;
set session_replication_role = replica;
delete from public.event_staff where event_id = '7d000000-0000-0000-0000-0000000000e4' and user_id = '0000007e-0000-0000-0000-000000000004';
set session_replication_role = origin;
set role authenticated;
do $$ begin
  assert not public.can_see_volunteer_history('7d000000-0000-0000-0000-000000000001'),
         'with only an event over 10 days ago, a past Volunteer Lead can''t see volunteer history';
end $$;
reset role;
set session_replication_role = replica;
insert into public.event_staff select * from tm_lead_rows;
set session_replication_role = origin;
drop table tm_lead_rows;
set role authenticated;
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000001","email":"tmowner@example.com"}';
do $$ begin
  assert exists (select 1 from public.event_staff where event_id = '7d000000-0000-0000-0000-0000000000e3'),
         'the Account Host still sees past teams (their history)';
end $$;
reset role;
set session_replication_role = replica;
delete from public.event_staff where event_id in ('7d000000-0000-0000-0000-0000000000e3', '7d000000-0000-0000-0000-0000000000e4');
set session_replication_role = origin;
delete from public.events where id in ('7d000000-0000-0000-0000-0000000000e3', '7d000000-0000-0000-0000-0000000000e4');
set role authenticated;

-- A Coordinator sees their event's Volunteer Lead (20270118000000); someone else doesn't.
reset role;
set session_replication_role = replica;
insert into public.event_staff (event_id, user_id, role)
values ('7d000000-0000-0000-0000-0000000000e1', '0000007e-0000-0000-0000-000000000006', 'section_lead');
set session_replication_role = origin;
set role authenticated;
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000006","email":"tmpast@example.com"}';
do $$ begin
  assert exists (select 1 from public.event_volunteer_leads(array['7d000000-0000-0000-0000-0000000000e1'::uuid]) where email = 'tmvl@example.com'),
         'a Coordinator sees their event''s Volunteer Lead';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  assert not exists (select 1 from public.event_volunteer_leads(array['7d000000-0000-0000-0000-0000000000e1'::uuid])),
         'someone not on the event sees no Volunteer Lead';
end $$;
reset role;
set session_replication_role = replica;
delete from public.event_staff where event_id = '7d000000-0000-0000-0000-0000000000e1'
   and user_id = '0000007e-0000-0000-0000-000000000006' and role = 'section_lead';
set session_replication_role = origin;
set role authenticated;
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000001","email":"tmowner@example.com"}';
-- Someone who already holds a spot can have their expired invitation sent again.
reset role;
update public.invitations set email = 'tmvl@example.com' where email = 'tmexpired@example.com';
set role authenticated;
do $$ begin
  perform public.prepare_invitation_email((select id from public.invitations where email = 'tmvl@example.com' and as_host));
  assert (select expires_at > now() from public.invitations where email = 'tmvl@example.com' and as_host),
         'resending renews the link when it needs no new spot';
end $$;
reset role;
delete from public.invitations where email = 'tmvl@example.com' and as_host;
set role authenticated;

-- Removing a co-host takes away their job leads too.
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000001","email":"tmowner@example.com"}';
do $$ begin
  delete from public.organization_members where user_id = '0000007e-0000-0000-0000-000000000003';
  assert not exists (select 1 from public.organization_members where user_id = '0000007e-0000-0000-0000-000000000003'),
         'the Account Host removes a co-host';
  assert not exists (select 1 from public.station_leads where user_id = '0000007e-0000-0000-0000-000000000003'),
         'a removed co-host stops leading jobs';
end $$;
-- A co-host can leave on their own.
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000006","email":"tmpast@example.com"}';
do $$ begin
  delete from public.organization_members where user_id = '0000007e-0000-0000-0000-000000000006' and organization_id = '7d000000-0000-0000-0000-000000000001';
  assert not exists (select 1 from public.organization_members where user_id = '0000007e-0000-0000-0000-000000000006'
                       and organization_id = '7d000000-0000-0000-0000-000000000001'), 'a co-host can stop being a co-host';
end $$;

-- Test helper: an offer's token from its id (offer_account_host returns the id; the token
-- itself is never readable from the browser). Dropped at the end of the handing-on tests.
reset role;
create function public.test_handoff_token(p_id uuid) returns uuid language sql security definer set search_path = public
  as $f$ select token from account_host_handoffs where id = p_id $f$;
grant execute on function public.test_handoff_token(uuid) to authenticated;
set role authenticated;
-- Handing the account on: only the Account Host offers, only to a co-host, and only they accept.
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000002","email":"tmco1@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.offer_account_host('7d000000-0000-0000-0000-000000000001', '0000007e-0000-0000-0000-000000000002');
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'a co-host can''t take the account';
end $$;
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000001","email":"tmowner@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.offer_account_host('7d000000-0000-0000-0000-000000000001', '0000007e-0000-0000-0000-000000000004');
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'the account goes only to a co-host';
  perform set_config('tm.handoff', public.test_handoff_token(public.offer_account_host('7d000000-0000-0000-0000-000000000001', '0000007e-0000-0000-0000-000000000002'))::text, false);
end $$;
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000004","email":"tmvl@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.accept_account_host(current_setting('tm.handoff')::uuid);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'only the co-host it''s for can accept';
  assert not (select for_you from public.get_account_host_offer(current_setting('tm.handoff')::uuid)), 'and the link isn''t theirs';
  assert (select organization from public.get_account_host_offer(current_setting('tm.handoff')::uuid)) is null,
         'someone else learns nothing about the account from the link';
end $$;
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000002","email":"tmco1@example.com"}';
do $$ begin
  perform public.accept_account_host(current_setting('tm.handoff')::uuid);
  assert (select role from public.organization_members where organization_id = '7d000000-0000-0000-0000-000000000001'
            and user_id = '0000007e-0000-0000-0000-000000000002') = 'owner', 'the co-host becomes the Account Host';
  assert (select role from public.organization_members where organization_id = '7d000000-0000-0000-0000-000000000001'
            and user_id = '0000007e-0000-0000-0000-000000000001') = 'admin', 'and the old Account Host stays on as a co-host';
end $$;

-- ---------------------------------------------------------------------------
-- My team part 3 (20270120000000): Undo after removing, and handing on the role.
-- The Account Host is now tmco1 (…02); tmowner (…01) is a co-host; tmvl (…04) is the
-- Volunteer Lead of Spring Fair (…e1).
-- ---------------------------------------------------------------------------
reset role;
insert into public.station_leads (station_id, user_id, event_id)
values ('7d000000-0000-0000-0000-0000000000b1', '0000007e-0000-0000-0000-000000000004', '7d000000-0000-0000-0000-0000000000e1')
on conflict do nothing;
set role authenticated;
-- The Account Host removes the Volunteer Lead (who leads Ring toss), then undoes it.
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000002","email":"tmco1@example.com"}';
do $$ begin
  delete from public.event_staff where user_id = '0000007e-0000-0000-0000-000000000004' and event_id = '7d000000-0000-0000-0000-0000000000e1';
  assert not exists (select 1 from public.station_leads where user_id = '0000007e-0000-0000-0000-000000000004'), 'removing takes their jobs';
end $$;
reset role;
select set_config('tm.undo', (select id from public.team_removals where user_id = '0000007e-0000-0000-0000-000000000004'
                                and event_id = '7d000000-0000-0000-0000-0000000000e1' and role = 'volunteer_director')::text, false);
do $$ begin
  assert exists (select 1 from public.team_removal_jobs where removal_id = current_setting('tm.undo')::uuid),
         'the removal remembers the jobs they led';
end $$;
set role authenticated;
-- Someone else can't undo it, and nobody can read what the removal noted.
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000001","email":"tmowner@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.undo_team_removals(array[current_setting('tm.undo')::uuid]);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'only whoever removed them can undo it';
  ok := false;
  begin
    perform 1 from public.team_removal_jobs;
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'what a removal noted is server-only';
  ok := false;
  begin
    perform 1 from public.team_removal_notices;
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'who was emailed is server-only';
end $$;
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000002","email":"tmco1@example.com"}';
do $$ begin
  perform public.undo_team_removals(array[current_setting('tm.undo')::uuid]);
  assert exists (select 1 from public.event_staff where user_id = '0000007e-0000-0000-0000-000000000004'
                   and event_id = '7d000000-0000-0000-0000-0000000000e1' and role = 'volunteer_director'), 'Undo puts them back';
  assert exists (select 1 from public.station_leads where user_id = '0000007e-0000-0000-0000-000000000004'
                   and station_id = '7d000000-0000-0000-0000-0000000000b1'), 'with the jobs they led';
end $$;
do $$
declare ok boolean := false;
begin
  begin
    perform public.undo_team_removals(array[current_setting('tm.undo')::uuid]);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'a second Undo finds nothing';
end $$;
-- After 10 minutes, Undo is refused.
do $$ begin
  delete from public.event_staff where user_id = '0000007e-0000-0000-0000-000000000004' and event_id = '7d000000-0000-0000-0000-0000000000e1';
end $$;
reset role;
update public.team_removals set removed_at = now() - interval '11 minutes'
 where user_id = '0000007e-0000-0000-0000-000000000004' and event_id = '7d000000-0000-0000-0000-0000000000e1';
select set_config('tm.undo', (select id from public.team_removals where user_id = '0000007e-0000-0000-0000-000000000004'
                                and event_id = '7d000000-0000-0000-0000-0000000000e1')::text, false);
set role authenticated;
do $$
declare ok boolean := false;
begin
  begin
    perform public.undo_team_removals(array[current_setting('tm.undo')::uuid]);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'Undo ends after 10 minutes';
end $$;
-- Someone who left on their own can't be "undone" back in, even by themselves.
reset role;
select set_config('tm.left', (select id from public.team_removals where user_id = '0000007e-0000-0000-0000-000000000006'
                               and organization_id = '7d000000-0000-0000-0000-000000000001' and role = 'co_host')::text, false);
set role authenticated;
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000006","email":"tmpast@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.undo_team_removals(array[current_setting('tm.left')::uuid]);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'leaving on your own can''t be undone';
end $$;
-- Invited again since: Undo is refused (the invitation decides).
reset role;
insert into public.event_staff (event_id, user_id, role)
values ('7d000000-0000-0000-0000-0000000000e1', '0000007e-0000-0000-0000-000000000004', 'volunteer_director');
set role authenticated;
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000002","email":"tmco1@example.com"}';
do $$ begin
  delete from public.event_staff where user_id = '0000007e-0000-0000-0000-000000000004' and event_id = '7d000000-0000-0000-0000-0000000000e1';
end $$;
reset role;
insert into public.invitations (event_id, email, role, invited_by)
values ('7d000000-0000-0000-0000-0000000000e1', 'tmvl@example.com', 'volunteer_director', '0000007e-0000-0000-0000-000000000002');
set role authenticated;
do $$
declare ok boolean := false;
begin
  begin
    perform public.undo_team_removals(array(select id from public.team_removals
      where user_id = '0000007e-0000-0000-0000-000000000004' and event_id = '7d000000-0000-0000-0000-0000000000e1'));
  exception when sqlstate 'P0001' then ok := sqlerrm like '%invited again%';
  end;
  assert ok, 'someone invited again since can''t be undone back in';
end $$;
reset role;
delete from public.invitations where event_id = '7d000000-0000-0000-0000-0000000000e1' and email = 'tmvl@example.com';
insert into public.event_staff (event_id, user_id, role)
values ('7d000000-0000-0000-0000-0000000000e1', '0000007e-0000-0000-0000-000000000003', 'section_lead');
set role authenticated;
-- One Undo is for one person: removals of two people can't be undone together.
do $$ begin
  delete from public.event_staff where user_id = '0000007e-0000-0000-0000-000000000003' and event_id = '7d000000-0000-0000-0000-0000000000e1';
end $$;
do $$
declare ok boolean := false;
begin
  begin
    perform public.undo_team_removals(array(select id from public.team_removals
      where organization_id = '7d000000-0000-0000-0000-000000000001' and removed_by = '0000007e-0000-0000-0000-000000000002'
        and removed_at > now() - interval '10 minutes'
        and user_id in ('0000007e-0000-0000-0000-000000000004', '0000007e-0000-0000-0000-000000000003')));
  exception when sqlstate 'P0001' then ok := sqlerrm like '%one person%';
  end;
  assert ok, 'Undo puts back one person at a time';
end $$;
-- The team filled up after the removal: Undo is refused (it would go over the plan's spots).
reset role;
select set_config('tm.max_team', coalesce((public.package_tier('7d000000-0000-0000-0000-000000000001')).max_team::text, ''), false);
set session_replication_role = replica;
update public.plan_tiers set max_team = (select count(*) from public.org_team('7d000000-0000-0000-0000-000000000001'))
 where code = (public.package_tier('7d000000-0000-0000-0000-000000000001')).code;
set session_replication_role = origin;
set role authenticated;
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000002","email":"tmco1@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.undo_team_removals(array(select id from public.team_removals
      where user_id = '0000007e-0000-0000-0000-000000000004' and event_id = '7d000000-0000-0000-0000-0000000000e1'));
  exception when sqlstate 'P0001' then ok := sqlerrm like '%filled up%';
  end;
  assert ok, 'Undo can''t go over the plan''s licenses';
end $$;
reset role;
set session_replication_role = replica;
update public.plan_tiers set max_team = nullif(current_setting('tm.max_team'), '')::int
 where code = (public.package_tier('7d000000-0000-0000-0000-000000000001')).code;
set session_replication_role = origin;
-- The remover lost the role that let them remove someone: Undo is refused.
insert into public.event_staff (event_id, user_id, role) values
  ('7d000000-0000-0000-0000-0000000000e1', '0000007e-0000-0000-0000-000000000004', 'volunteer_director'),
  ('7d000000-0000-0000-0000-0000000000e1', '0000007e-0000-0000-0000-000000000003', 'section_lead');
set role authenticated;
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000004","email":"tmvl@example.com"}';
do $$ begin
  delete from public.event_staff where user_id = '0000007e-0000-0000-0000-000000000003' and event_id = '7d000000-0000-0000-0000-0000000000e1';
  assert found, 'the Volunteer Lead removes a Coordinator';
end $$;
reset role;
delete from public.event_staff where user_id = '0000007e-0000-0000-0000-000000000004' and event_id = '7d000000-0000-0000-0000-0000000000e1';
select set_config('tm.undo', (select id from public.team_removals where user_id = '0000007e-0000-0000-0000-000000000003'
                                and event_id = '7d000000-0000-0000-0000-0000000000e1' and removed_by = '0000007e-0000-0000-0000-000000000004')::text, false);
set role authenticated;
do $$
declare ok boolean := false;
begin
  begin
    perform public.undo_team_removals(array[current_setting('tm.undo')::uuid]);
  exception when insufficient_privilege then ok := sqlerrm like '%own role has changed%';
  end;
  assert ok, 'someone who has since lost their role can''t undo';
end $$;
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000002","email":"tmco1@example.com"}';

-- Handing on: an offer is closed by its own token, by the Account Host (withdrawn) or the
-- person it's for (declined), and by nobody else.
do $$ begin
  perform set_config('tm.handoff', public.test_handoff_token(public.offer_account_host('7d000000-0000-0000-0000-000000000001', '0000007e-0000-0000-0000-000000000001'))::text, false);
end $$;
reset role;
do $$ begin
  assert (select expires_at from public.account_host_handoffs where token = current_setting('tm.handoff')::uuid)
       = ((((now() at time zone 'America/Chicago')::date + 15)::timestamp) at time zone 'America/Chicago'),
         'an offer is open to the end of the 14th day in the account''s time zone';
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000001","email":"tmowner@example.com"}';
do $$
declare ok boolean := false;
begin
  assert public.my_account_host_offer('7d000000-0000-0000-0000-000000000001') = current_setting('tm.handoff')::uuid,
         'the person it''s for can get their link';
  begin
    perform token from public.account_host_handoffs;
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'offer tokens stay on the server';
  assert public.close_account_host_offer(current_setting('tm.handoff')::uuid) = 'declined', 'the person it''s for declines it';
end $$;
-- An open offer ends when that co-host is removed, and Undo doesn't bring it back.
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000002","email":"tmco1@example.com"}';
do $$
declare ok boolean := false;
begin
  perform set_config('tm.handoff', public.test_handoff_token(public.offer_account_host('7d000000-0000-0000-0000-000000000001', '0000007e-0000-0000-0000-000000000001'))::text, false);
  delete from public.organization_members where organization_id = '7d000000-0000-0000-0000-000000000001'
     and user_id = '0000007e-0000-0000-0000-000000000001';
  assert (select closed_reason from public.account_host_handoffs where organization_id = '7d000000-0000-0000-0000-000000000001'
            and to_user = '0000007e-0000-0000-0000-000000000001' order by created_at desc limit 1) = 'left',
         'removing the co-host ends the offer';
  perform public.undo_team_removals(array[(select id from public.team_removals where organization_id = '7d000000-0000-0000-0000-000000000001'
                                             and user_id = '0000007e-0000-0000-0000-000000000001' and role = 'co_host')]);
  assert exists (select 1 from public.organization_members where organization_id = '7d000000-0000-0000-0000-000000000001'
                   and user_id = '0000007e-0000-0000-0000-000000000001' and role = 'admin'), 'Undo puts a co-host back';
end $$;
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000001","email":"tmowner@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.accept_account_host(current_setting('tm.handoff')::uuid);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'the ended offer stays ended after Undo';
end $$;
-- Someone not involved can't close an offer.
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000002","email":"tmco1@example.com"}';
do $$ begin
  perform set_config('tm.handoff', public.test_handoff_token(public.offer_account_host('7d000000-0000-0000-0000-000000000001', '0000007e-0000-0000-0000-000000000001'))::text, false);
end $$;
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000004","email":"tmvl@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.close_account_host_offer(current_setting('tm.handoff')::uuid);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'only the Account Host or the person it''s for can close an offer';
end $$;
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000002","email":"tmco1@example.com"}';
do $$ begin
  assert public.close_account_host_offer(current_setting('tm.handoff')::uuid) = 'withdrawn', 'the Account Host withdraws it';
end $$;
-- Withdraw and decline say which they mean, so a stale page can't do the other.
do $$
declare ok boolean := false;
begin
  perform set_config('tm.handoff', public.test_handoff_token(public.offer_account_host('7d000000-0000-0000-0000-000000000001', '0000007e-0000-0000-0000-000000000001'))::text, false);
  begin
    perform public.close_account_host_offer(current_setting('tm.handoff')::uuid, 'declined');
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'the Account Host can''t decline their own offer';
  assert public.my_account_host_offer('7d000000-0000-0000-0000-000000000001') is null, 'the offer''s token is only for the person it''s for';
end $$;
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000001","email":"tmowner@example.com"}';
do $$
declare o record;
begin
  assert public.my_account_host_offer('7d000000-0000-0000-0000-000000000001') = current_setting('tm.handoff')::uuid, 'the person it''s for gets its token';
  select * into o from public.get_account_host_offer(current_setting('tm.handoff')::uuid);
  assert o.open and o.closed_reason is null and o.current_host is not null and not o.host_now, 'the link shows the open offer and who has the role';
  assert public.accept_account_host(current_setting('tm.handoff')::uuid) = '7d000000-0000-0000-0000-000000000001', 'accepting returns the account';
  assert public.accept_account_host(current_setting('tm.handoff')::uuid) is null, 'accepting again changes nothing (so nobody is emailed twice)';
  select * into o from public.get_account_host_offer(current_setting('tm.handoff')::uuid);
  assert o.accepted and o.host_now, 'the link then shows it was accepted';
  -- An offer that runs out shows as expired.
  perform set_config('tm.handoff', public.test_handoff_token(public.offer_account_host('7d000000-0000-0000-0000-000000000001', '0000007e-0000-0000-0000-000000000002'))::text, false);
end $$;
reset role;
update public.account_host_handoffs set expires_at = now() - interval '1 minute' where token = current_setting('tm.handoff')::uuid;
set role authenticated;
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000002","email":"tmco1@example.com"}';
do $$
declare o record;
begin
  select * into o from public.get_account_host_offer(current_setting('tm.handoff')::uuid);
  assert not o.open and o.closed_reason = 'expired', 'an offer that ran out says it expired';
end $$;
-- Signed-out visitors can't read offers at all.
set role anon;
do $$
declare ok boolean := false;
begin
  begin
    perform 1 from public.account_host_handoffs;
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'offers aren''t readable signed out';
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000002","email":"tmco1@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform last_sent_at from public.account_host_handoffs;
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'when an offer email went out is server-only';
end $$;
-- An offer from someone who is no longer the Account Host can't be accepted.
reset role;
update public.account_host_handoffs set cancelled_at = now(), closed_reason = 'withdrawn'
 where organization_id = '7d000000-0000-0000-0000-000000000001' and accepted_at is null and cancelled_at is null;
insert into public.account_host_handoffs (organization_id, to_user, offered_by)
values ('7d000000-0000-0000-0000-000000000001', '0000007e-0000-0000-0000-000000000002', '0000007e-0000-0000-0000-000000000003');
select set_config('tm.handoff', (select token from public.account_host_handoffs where organization_id = '7d000000-0000-0000-0000-000000000001'
                                   and accepted_at is null and cancelled_at is null)::text, false);
set role authenticated;
set request.jwt.claims = '{"sub":"0000007e-0000-0000-0000-000000000002","email":"tmco1@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.accept_account_host(current_setting('tm.handoff')::uuid);
  exception when sqlstate 'P0001' then ok := sqlerrm like '%Account Host has changed%';
  end;
  assert ok, 'an offer from a former Account Host can''t be accepted';
  assert (select role from public.organization_members where organization_id = '7d000000-0000-0000-0000-000000000001'
            and user_id = '0000007e-0000-0000-0000-000000000002') = 'admin', 'and nothing changed';
end $$;
reset role;
reset role;
drop function public.test_handoff_token(uuid);
delete from public.organizations where id = '7d000000-0000-0000-0000-000000000001';

-- ---------------------------------------------------------------------------
-- Packages page (20270114000000): only admins change what a package includes or
-- a pass's price; each change is checked and logged.
-- ---------------------------------------------------------------------------
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.admin_update_package('free', '{conference,band_contest}', '{}', 2, false, false, null);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'a host can''t change a package';
  ok := false;
  begin
    perform public.admin_set_pass_price('pass_fair', 1, null);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'a host can''t change a pass price';
  ok := false;
  begin
    perform public.admin_package_impact('free', 'band_contest', 'yes');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'a host can''t see package impact';
end $$;
reset role;
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-000000000006') on conflict do nothing;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$
declare ok boolean := false; before public.plan_tiers;
begin
  select * into before from public.plan_tiers where code = 'schedule';
  perform public.admin_update_package('schedule', '{conference,meeting,volunteer,band_contest}', '{volunteer}', 3, false, false, 'test');
  assert (select 'band_contest' = any (event_types) and max_team = 3 from public.plan_tiers where code = 'schedule'), 'an admin changes a package';
  assert exists (select 1 from public.admin_log where action = 'package_edited' and details ->> 'code' = 'schedule'), 'and it''s logged';
  assert (public.admin_package_impact('schedule', 'band_contest', 'no') ->> 'accounts') is not null, 'an admin sees the impact';
  begin
    perform public.admin_update_package('schedule', '{conference}', '{volunteer}', 2, false, false, null);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'one at a time must be an included type';
  ok := false;
  begin
    perform public.admin_update_package('schedule', '{conference,rocket_launch}', '{}', 2, false, false, null);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'only real event types';
  ok := false;
  perform public.admin_update_package('schedule', before.event_types, before.one_at_a_time, before.max_team, before.event_staff, before.volunteer_history, 'put back');
  perform public.admin_set_pass_price('pass_fair', 12000, 'test');
  assert (select price_cents from public.plan_tiers where code = 'pass_fair') = 12000, 'an admin changes a pass price';
  perform public.admin_set_pass_price('pass_fair', 10000, 'put back');
  -- Rename and price a package; teacher prices only stick where the package has a teacher rate.
  perform public.admin_update_package_details('volunteer', 'Volunteer Plus', 2500, 25000, 1000, 10000, 'test');
  assert (select name = 'Volunteer Plus' and price_year_cents = 25000 and teacher_year_cents is null from public.plan_tiers where code = 'volunteer'),
         'an admin renames and prices a package (one rate, no teacher price)';
  perform public.admin_update_package_details('schedule', 'Schedule Command', 900, 9000, 500, 5000, 'test');
  assert (select teacher_year_cents = 5000 from public.plan_tiers where code = 'schedule'), 'Schedule Command has a teacher rate';
  begin
    perform public.admin_update_package_details('volunteer', 'Event Command', null, null, null, null, null);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'two packages can''t share a name';
  perform public.admin_update_package_details('volunteer', 'Volunteer Command', null, null, null, null, 'put back');
  perform public.admin_update_package_details('schedule', 'Schedule Command', null, null, null, null, 'put back');
end $$;
reset role;
delete from public.platform_admins where user_id = '00000000-0000-0000-0000-000000000006';

-- New packages and retiring them (20270127000000_package_create_retire.sql).
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-000000000006') on conflict do nothing;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.admin_create_package('Sneaky Command', 'event', null);
  exception when sqlstate '42501' then ok := true;
  end;
  assert ok, 'a host can''t create a package';
end $$;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$
declare
  made text;
  ok boolean := false;
begin
  made := public.admin_create_package('Booster Command', 'event', 'test');
  assert made = 'booster_command', 'the code comes from the name';
  assert (select n.event_types = t.event_types and n.max_team is not distinct from t.max_team and n.volunteer_history = t.volunteer_history
                 and n.price_month_cents is null and n.price_year_cents is null and n.retired_at is null
            from public.plan_tiers n, public.plan_tiers t where n.code = 'booster_command' and t.code = 'event'),
         'a new package copies what its starting package includes, with prices not set';
  begin
    perform public.admin_create_package('booster command', 'event', null);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'two packages can''t share a name';
  ok := false;
  begin
    perform public.admin_create_package('Pass Copy', 'pass_fair', null);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'a package starts from a package, not a pass';
  ok := false;
  begin
    perform public.admin_set_package_retired('free', true, null);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'Free, Free Teacher, and Event Command can''t be retired';
end $$;
reset role;
-- An account on the package before it's retired keeps it.
select set_config('app.package_change', 'on', false);
update public.organizations set package = 'booster_command' where id = :'org_id';
select set_config('app.package_change', '', false);
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
select public.admin_set_package_retired('booster_command', true, 'test');
reset role;
do $$
declare ok boolean := false;
begin
  assert (select retired_at is not null from public.plan_tiers where code = 'booster_command'), 'retired';
  assert (select count(*) from public.organizations where package = 'booster_command') = 1, 'the account on it keeps it';
  perform set_config('app.package_change', 'on', false);
  update public.organizations set rate = rate where package = 'booster_command';
  begin
    update public.organizations set package = 'booster_command'
     where id = (select id from public.organizations where package <> 'booster_command' limit 1);
  exception when sqlstate 'P0001' then ok := true;
  end;
  perform set_config('app.package_change', '', false);
  assert ok, 'a retired package can''t be given to another account';
  ok := false;
  begin
    insert into public.host_invitations (email, package) values ('retired-pkg@example.com', 'booster_command');
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'or to an invitation';
end $$;
-- An invitation sent before the package was retired still starts its host on it.
do $$
declare
  inv public.host_invitations;
  org uuid;
  ok boolean := false;
begin
  insert into public.organizations (name, slug) values ('Promised Boosters', 'promised-boosters-test') returning id into org;
  inv.email := 'promised@example.com';
  inv.package := 'booster_command';
  perform public.apply_invitation_plan(org, inv);
  assert (select package = 'booster_command' from public.organizations where id = org),
         'an invitation sent before retiring still gives its package';
  delete from public.organizations where id = org;
  -- A pilot request's plan can't be newly set to it.
  begin
    update public.pilot_requests set planned_package = 'booster_command' where id = (select id from public.pilot_requests limit 1);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok or not exists (select 1 from public.pilot_requests), 'or to a pilot request''s plan';
end $$;
-- An account already on it can still change only its rate.
select set_config('test.retired_org', (select id::text from public.organizations where package = 'booster_command' limit 1), false);
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$
declare org uuid := current_setting('test.retired_org')::uuid;
begin
  perform public.set_account_package(org, 'booster_command', 'teacher', 'rate only', 'admin');
  perform public.set_account_package(org, 'booster_command', 'standard', 'put back', 'admin');
end $$;
reset role;
do $$ begin
  assert exists (select 1 from public.admin_log where action = 'package_changed' and details ->> 'note' = 'rate only'),
         'changing only the rate keeps a retired package';
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
select public.admin_set_package_retired('booster_command', false, 'test');
reset role;
do $$ begin
  assert (select retired_at is null from public.plan_tiers where code = 'booster_command'), 'and it can be brought back';
  assert exists (select 1 from public.admin_log where action = 'package_created' and details ->> 'code' = 'booster_command'),
         'creating is logged';
  assert exists (select 1 from public.admin_log where action = 'package_retired' and details ->> 'code' = 'booster_command'),
         'retiring is logged';
end $$;
select set_config('app.package_change', 'on', false);
update public.organizations set package = 'event' where id = :'org_id';
select set_config('app.package_change', '', false);
delete from public.plan_tiers where code = 'booster_command';
delete from public.platform_admins where user_id = '00000000-0000-0000-0000-000000000006';


-- ---------------------------------------------------------------------------
-- Co-hosts of one event (20270128000100): access to their event only, until 10 days after it;
-- only the Account Host adds, changes, or removes co-hosts, and deletes events; "From your team";
-- taking a co-host of every event off one event, Undo, and Change.
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('0000008c-0000-0000-0000-000000000001', 'ecowner@example.com', '{"full_name":"Eve Owner"}'),
  ('0000008c-0000-0000-0000-000000000002', 'ecevery@example.com', '{"full_name":"Al Every"}'),
  ('0000008c-0000-0000-0000-000000000003', 'econe@example.com', '{"full_name":"Di One"}'),
  ('0000008c-0000-0000-0000-000000000004', 'ecvl@example.com', '{"full_name":"Jo Lead"}'),
  ('0000008c-0000-0000-0000-000000000005', 'ecother@example.com', '{"full_name":"Ot Other"}');
update public.profiles set phone = '+15555550101' where id::text like '0000008c%';
insert into public.organizations (id, name, slug, subscription_status, free_until)
values ('8c000000-0000-0000-0000-000000000001', 'Event Cohost Boosters', 'ec-boosters', 'comped', date '2099-01-01');
insert into public.organization_members (organization_id, user_id, role) values
  ('8c000000-0000-0000-0000-000000000001', '0000008c-0000-0000-0000-000000000001', 'owner'),
  ('8c000000-0000-0000-0000-000000000001', '0000008c-0000-0000-0000-000000000002', 'admin');
insert into public.events (id, organization_id, name, slug, status, event_type, starts_on, ends_on, window_start, window_end, venue_address, timezone) values
  ('8c000000-0000-0000-0000-0000000000e1', '8c000000-0000-0000-0000-000000000001', 'Drumline', 'ec-drumline', 'draft', 'volunteer',
   current_date + 20, current_date + 20, now() + interval '20 days', now() + interval '20 days 6 hours', '1 Band Rd', 'America/Chicago'),
  ('8c000000-0000-0000-0000-0000000000e2', '8c000000-0000-0000-0000-000000000001', 'Spring Concert', 'ec-spring', 'draft', 'volunteer',
   current_date + 60, current_date + 60, now() + interval '60 days', now() + interval '60 days 6 hours', '1 Band Rd', 'America/Chicago'),
  ('8c000000-0000-0000-0000-0000000000e3', '8c000000-0000-0000-0000-000000000001', 'Old Car Wash', 'ec-old', 'draft', 'volunteer',
   current_date - 20, current_date - 20, now() - interval '20 days', now() - interval '20 days' + interval '6 hours', '1 Band Rd', 'America/Chicago'),
  ('8c000000-0000-0000-0000-0000000000e4', '8c000000-0000-0000-0000-000000000001', 'Throwaway', 'ec-throwaway', 'draft', 'volunteer',
   current_date + 90, current_date + 90, now() + interval '90 days', now() + interval '90 days 6 hours', '1 Band Rd', 'America/Chicago');
insert into public.stations (id, event_id, name) values
  ('8c000000-0000-0000-0000-0000000000b1', '8c000000-0000-0000-0000-0000000000e1', 'Parking');
insert into public.event_staff (event_id, user_id, role) values
  ('8c000000-0000-0000-0000-0000000000e1', '0000008c-0000-0000-0000-000000000004', 'volunteer_director'),
  ('8c000000-0000-0000-0000-0000000000e2', '0000008c-0000-0000-0000-000000000005', 'section_lead');
insert into public.station_leads (station_id, user_id, event_id)
values ('8c000000-0000-0000-0000-0000000000b1', '0000008c-0000-0000-0000-000000000002', '8c000000-0000-0000-0000-0000000000e1');
reset role;
insert into public.platform_admins (user_id) values ('00000000-0000-0000-0000-000000000006') on conflict do nothing;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
select public.set_account_package('8c000000-0000-0000-0000-000000000001', 'event', 'standard', null, 'admin');
reset role;
delete from public.platform_admins where user_id = '00000000-0000-0000-0000-000000000006';

-- A co-host of every event can't invite or add a co-host of one event.
set role authenticated;
set request.jwt.claims = '{"sub":"0000008c-0000-0000-0000-000000000002","email":"ecevery@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    insert into public.invitations (event_id, email, role, invited_by)
    values ('8c000000-0000-0000-0000-0000000000e1', 'econe@example.com', 'co_host', '0000008c-0000-0000-0000-000000000002');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'only the Account Host invites a co-host of one event';
  ok := false;
  begin
    perform public.add_team_member('8c000000-0000-0000-0000-0000000000e1', '0000008c-0000-0000-0000-000000000004', 'co_host');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'only the Account Host adds a co-host from the team';
  -- Co-hosts of every event no longer delete events.
  delete from public.events where id = '8c000000-0000-0000-0000-0000000000e4';
  assert exists (select 1 from public.events where id = '8c000000-0000-0000-0000-0000000000e4'), 'a co-host can''t delete an event';
end $$;

-- The Account Host invites Di to co-host Drumline only; Di accepts.
set request.jwt.claims = '{"sub":"0000008c-0000-0000-0000-000000000001","email":"ecowner@example.com"}';
insert into public.invitations (event_id, email, role, invited_by)
values ('8c000000-0000-0000-0000-0000000000e1', 'econe@example.com', 'co_host', '0000008c-0000-0000-0000-000000000001');
reset role;
select set_config('test.ec_token', (select token::text from public.invitations where email = 'econe@example.com'), false);
set role authenticated;
set request.jwt.claims = '{"sub":"0000008c-0000-0000-0000-000000000003","email":"econe@example.com"}';
select public.accept_invitation(current_setting('test.ec_token')::uuid) \g /dev/null
do $$
declare ok boolean := false; n int;
begin
  assert public.is_event_admin('8c000000-0000-0000-0000-0000000000e1'), 'a co-host of one event hosts it';
  assert not public.is_event_admin('8c000000-0000-0000-0000-0000000000e2'), 'but not the account''s other events';
  assert not public.is_org_admin('8c000000-0000-0000-0000-000000000001'), 'and isn''t an account host';
  assert not exists (select 1 from public.events where id = '8c000000-0000-0000-0000-0000000000e2'), 'they can''t see other drafts';
  assert not exists (select 1 from public.organization_members where organization_id = '8c000000-0000-0000-0000-000000000001'),
         'they can''t read the account''s members';
  assert not exists (select 1 from public.event_staff where event_id = '8c000000-0000-0000-0000-0000000000e2'),
         'or other events'' teams';
  -- They run the event: edit it, but not move it to another account, or delete it.
  update public.events set name = 'Drumline Invitational' where id = '8c000000-0000-0000-0000-0000000000e1';
  assert (select name from public.events where id = '8c000000-0000-0000-0000-0000000000e1') = 'Drumline Invitational', 'they can edit it';
  begin
    update public.events set organization_id = '7d000000-0000-0000-0000-000000000001' where id = '8c000000-0000-0000-0000-0000000000e1';
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'they can''t move it to another account';
  delete from public.events where id = '8c000000-0000-0000-0000-0000000000e1';
  assert exists (select 1 from public.events where id = '8c000000-0000-0000-0000-0000000000e1'), 'or delete it';
  -- The hosts: names and emails, no phone numbers but their own.
  select count(*) into n from public.event_hosts('8c000000-0000-0000-0000-0000000000e1') h where h.phone is not null;
  assert n = 1, 'a co-host of one event sees only their own phone number';
  -- From your team: only this event's people.
  assert not exists (select 1 from public.team_options('8c000000-0000-0000-0000-0000000000e1') o
                      where o.user_id in ('0000008c-0000-0000-0000-000000000005', '0000008c-0000-0000-0000-000000000002')),
         'their team list shows only people on this event';
  ok := false;
  begin
    perform public.add_team_member('8c000000-0000-0000-0000-0000000000e1', '0000008c-0000-0000-0000-000000000005', 'section_lead');
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'they can''t add someone from another event';
  ok := false;
  begin
    insert into public.invitations (event_id, email, role, invited_by)
    values ('8c000000-0000-0000-0000-0000000000e1', 'ecnew@example.com', 'co_host', '0000008c-0000-0000-0000-000000000003');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'they can''t invite co-hosts';
  ok := false;
  begin
    perform public.team_spots('8c000000-0000-0000-0000-000000000001');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'or see the account''s team count';
end $$;

-- A co-host of every event can't remove a co-host of one event; the Account Host can see them and add from the team.
set request.jwt.claims = '{"sub":"0000008c-0000-0000-0000-000000000002","email":"ecevery@example.com"}';
do $$ begin
  delete from public.event_staff where user_id = '0000008c-0000-0000-0000-000000000003';
  assert exists (select 1 from public.event_staff where user_id = '0000008c-0000-0000-0000-000000000003'),
         'only the Account Host removes a co-host of one event';
end $$;
set request.jwt.claims = '{"sub":"0000008c-0000-0000-0000-000000000001","email":"ecowner@example.com"}';
do $$
declare n int;
begin
  select count(*) into n from public.event_hosts('8c000000-0000-0000-0000-0000000000e1');
  assert n = 3, 'the Account Host sees all three hosts of the event';
  assert exists (select 1 from public.team_options('8c000000-0000-0000-0000-0000000000e1') o
                  where o.user_id = '0000008c-0000-0000-0000-000000000005' and o.event_id = '8c000000-0000-0000-0000-0000000000e2'),
         'the Account Host''s team list includes other events'' people';
  -- Making the Volunteer Lead a co-host replaces the Volunteer Lead role.
  perform public.add_team_member('8c000000-0000-0000-0000-0000000000e1', '0000008c-0000-0000-0000-000000000004', 'co_host');
  assert (select array_agg(role::text) from public.event_staff
           where user_id = '0000008c-0000-0000-0000-000000000004' and event_id = '8c000000-0000-0000-0000-0000000000e1') = array['co_host'],
         'co-host replaces Volunteer Lead';
  assert not exists (select 1 from public.team_removals where user_id = '0000008c-0000-0000-0000-000000000004'),
         'and isn''t recorded as a removal';
end $$;

-- Taking the co-host of every event off Drumline: they keep the other open events, one by one; Undo restores.
do $$
declare rid uuid;
begin
  rid := public.remove_cohost_from_event('8c000000-0000-0000-0000-0000000000e1', '0000008c-0000-0000-0000-000000000002');
  assert not exists (select 1 from public.organization_members where user_id = '0000008c-0000-0000-0000-000000000002'),
         'off one event, they''re no longer a co-host of every event';
  assert exists (select 1 from public.event_staff where user_id = '0000008c-0000-0000-0000-000000000002'
                  and event_id = '8c000000-0000-0000-0000-0000000000e2' and role = 'co_host'), 'they stay on Spring Concert';
  assert not exists (select 1 from public.event_staff where user_id = '0000008c-0000-0000-0000-000000000002'
                      and event_id = '8c000000-0000-0000-0000-0000000000e1'), 'and are off Drumline';
  assert not exists (select 1 from public.station_leads where user_id = '0000008c-0000-0000-0000-000000000002'),
         'their job on Drumline needs a new Coordinator';
  assert (select count(*) from public.team_removals where user_id = '0000008c-0000-0000-0000-000000000002') = 1,
         'one removal is recorded (Drumline)';
  perform public.undo_team_removals(array[rid]);
  assert exists (select 1 from public.organization_members where user_id = '0000008c-0000-0000-0000-000000000002' and role = 'admin'),
         'Undo makes them a co-host of every event again';
  assert not exists (select 1 from public.event_staff where user_id = '0000008c-0000-0000-0000-000000000002'),
         'without the one-event rows';
  assert exists (select 1 from public.station_leads where user_id = '0000008c-0000-0000-0000-000000000002'),
         'and back on their job';
  -- Change: a co-host of one event to every event, and back to one.
  perform public.change_cohost('8c000000-0000-0000-0000-000000000001', '0000008c-0000-0000-0000-000000000003', 'every');
  assert exists (select 1 from public.organization_members where user_id = '0000008c-0000-0000-0000-000000000003'),
         'Change makes them a co-host of every event';
  assert not exists (select 1 from public.event_staff where user_id = '0000008c-0000-0000-0000-000000000003'), 'with no one-event row';
  perform public.change_cohost('8c000000-0000-0000-0000-000000000001', '0000008c-0000-0000-0000-000000000003', 'only',
                               '8c000000-0000-0000-0000-0000000000e1');
  assert not exists (select 1 from public.organization_members where user_id = '0000008c-0000-0000-0000-000000000003'),
         'and back to one event';
  assert exists (select 1 from public.event_staff where user_id = '0000008c-0000-0000-0000-000000000003' and role = 'co_host'),
         'on Drumline';
  -- The Account Host deletes events.
  delete from public.events where id = '8c000000-0000-0000-0000-0000000000e4';
  assert not exists (select 1 from public.events where id = '8c000000-0000-0000-0000-0000000000e4'), 'the Account Host deletes events';
end $$;

-- A co-host of one event can leave; access ends 10 days after their event.
set request.jwt.claims = '{"sub":"0000008c-0000-0000-0000-000000000004","email":"ecvl@example.com"}';
do $$ begin
  delete from public.event_staff where user_id = '0000008c-0000-0000-0000-000000000004';
  assert not exists (select 1 from public.event_staff where user_id = '0000008c-0000-0000-0000-000000000004'),
         'a co-host of one event can leave';
end $$;
reset role;
insert into public.event_staff (event_id, user_id, role)
values ('8c000000-0000-0000-0000-0000000000e3', '0000008c-0000-0000-0000-000000000005', 'co_host');
set role authenticated;
set request.jwt.claims = '{"sub":"0000008c-0000-0000-0000-000000000005","email":"ecother@example.com"}';
do $$ begin
  assert not public.is_event_admin('8c000000-0000-0000-0000-0000000000e3'), 'access ends 10 days after the event';
end $$;
-- Light-check fixes (20270128000200): the Account Host's name, volunteer history like a Volunteer Lead, no
-- account-wide lists, no changing co-hosts, and leaving until access ends.
reset role;
update public.events set ends_on = current_date - 3, starts_on = current_date - 3 where id = '8c000000-0000-0000-0000-0000000000e3';
insert into public.event_staff (event_id, user_id, role)
values ('8c000000-0000-0000-0000-0000000000e3', '0000008c-0000-0000-0000-000000000004', 'co_host');
set role authenticated;
set request.jwt.claims = '{"sub":"0000008c-0000-0000-0000-000000000003","email":"econe@example.com"}';
do $$
declare ok boolean := false;
begin
  assert (select count(*) from public.account_host('8c000000-0000-0000-0000-000000000001')) = 1,
         'a co-host of one event can see who the Account Host is';
  assert public.can_see_volunteer_history('8c000000-0000-0000-0000-000000000001'),
         'a co-host of one event sees volunteer history, like a Volunteer Lead';
  assert not exists (select 1 from public.past_band_directors('8c000000-0000-0000-0000-0000000000e1')),
         'but not the account''s past band directors';
  begin
    perform public.change_cohost('8c000000-0000-0000-0000-000000000001', '0000008c-0000-0000-0000-000000000003', 'every');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'a co-host of one event can''t change co-hosts (even themself)';
  ok := false;
  begin
    perform public.remove_cohost_from_event('8c000000-0000-0000-0000-0000000000e1', '0000008c-0000-0000-0000-000000000002');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'or take a co-host of every event off an event';
end $$;
set request.jwt.claims = '{"sub":"0000008c-0000-0000-0000-000000000004","email":"ecvl@example.com"}';
do $$ begin
  assert public.is_event_admin('8c000000-0000-0000-0000-0000000000e3'), 'three days after the event, a co-host still has access';
  delete from public.event_staff where user_id = '0000008c-0000-0000-0000-000000000004';
  assert not exists (select 1 from public.event_staff where user_id = '0000008c-0000-0000-0000-000000000004'),
         'and can stop co-hosting until it ends';
end $$;
reset role;
delete from public.organizations where id = '8c000000-0000-0000-0000-000000000001';

-- ---------------------------------------------------------------------------
-- Sponsors add-on (20270201000000): only a platform admin flips the switch; writes only by the event's hosts,
-- with the add-on on, on band contests, festivals, and fairs; at most 4 levels and one Presented by; moves
-- across levels; removing a level moves its sponsors; the public sees only published, shown, kept sponsors
-- with the add-on on; reuse only from events the person hosts; copying a contest or festival brings no
-- sponsors; and the daily cleanup.
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('0000005b-0000-0000-0000-000000000001', 'sphost@example.com', '{"full_name":"Sia Host"}'),
  ('0000005b-0000-0000-0000-000000000002', 'splead@example.com', '{"full_name":"Lou Lead"}'),
  ('0000005b-0000-0000-0000-000000000003', 'spother@example.com', '{"full_name":"Oz Other"}'),
  ('0000005b-0000-0000-0000-000000000004', 'spadmin@example.com', '{"full_name":"Ada Admin"}');
insert into public.organizations (id, name, slug, subscription_status, free_until) values
  ('5b000000-0000-0000-0000-000000000001', 'Sponsor Boosters', 'sp-boosters', 'comped', date '2099-01-01'),
  ('5b000000-0000-0000-0000-000000000002', 'Other Sponsor Boosters', 'sp-other-boosters', 'comped', date '2099-01-01');
insert into public.organization_members (organization_id, user_id, role) values
  ('5b000000-0000-0000-0000-000000000001', '0000005b-0000-0000-0000-000000000001', 'owner'),
  ('5b000000-0000-0000-0000-000000000002', '0000005b-0000-0000-0000-000000000003', 'owner');
insert into public.platform_admins (user_id) values ('0000005b-0000-0000-0000-000000000004');
set role authenticated;
set request.jwt.claims = '{"sub":"0000005b-0000-0000-0000-000000000004","email":"spadmin@example.com"}';
select public.set_account_package('5b000000-0000-0000-0000-000000000001', 'event', 'standard', null, 'admin');
select public.set_account_package('5b000000-0000-0000-0000-000000000002', 'event', 'standard', null, 'admin');
reset role;
insert into public.events (id, organization_id, name, slug, status, event_type, starts_on, ends_on, window_start, window_end, venue_address, timezone) values
  ('5b000000-0000-0000-0000-0000000000e1', '5b000000-0000-0000-0000-000000000001', 'Marching Classic', 'sp-band', 'draft', 'band_contest',
   current_date + 30, current_date + 30, now() + interval '30 days', now() + interval '30 days 8 hours', '1 Band Rd', 'America/Chicago'),
  ('5b000000-0000-0000-0000-0000000000e2', '5b000000-0000-0000-0000-000000000001', 'Marching Classic 2025', 'sp-band-2025', 'published', 'band_contest',
   current_date - 300, current_date - 300, now() - interval '300 days', now() - interval '300 days' + interval '8 hours', '1 Band Rd', 'America/Chicago'),
  ('5b000000-0000-0000-0000-0000000000e3', '5b000000-0000-0000-0000-000000000001', 'Choir Festival', 'sp-fest', 'draft', 'group_event',
   current_date + 60, current_date + 60, now() + interval '60 days', now() + interval '60 days 8 hours', '1 Band Rd', 'America/Chicago'),
  ('5b000000-0000-0000-0000-0000000000e4', '5b000000-0000-0000-0000-000000000001', 'Car Wash', 'sp-vol', 'draft', 'volunteer',
   current_date + 20, current_date + 20, now() + interval '20 days', now() + interval '20 days 4 hours', '1 Band Rd', 'America/Chicago'),
  ('5b000000-0000-0000-0000-0000000000e6', '5b000000-0000-0000-0000-000000000001', 'Marching Classic 2027', 'sp-band-2027', 'draft', 'band_contest',
   current_date + 400, current_date + 400, now() + interval '400 days', now() + interval '400 days 8 hours', '1 Band Rd', 'America/Chicago'),
  ('5b000000-0000-0000-0000-0000000000e7', '5b000000-0000-0000-0000-000000000001', 'Choir Festival 2027', 'sp-fest-2027', 'draft', 'group_event',
   current_date + 420, current_date + 420, now() + interval '420 days', now() + interval '420 days 8 hours', '1 Band Rd', 'America/Chicago'),
  ('5b000000-0000-0000-0000-0000000000e9', '5b000000-0000-0000-0000-000000000002', 'Other Classic', 'sp-other', 'published', 'band_contest',
   current_date + 30, current_date + 30, now() + interval '30 days', now() + interval '30 days 8 hours', '1 Band Rd', 'America/Chicago');
insert into public.event_staff (event_id, user_id, role)
values ('5b000000-0000-0000-0000-0000000000e1', '0000005b-0000-0000-0000-000000000002', 'volunteer_director');

-- With the add-on off, the host can't add sponsors; and only a platform admin flips the switch.
set role authenticated;
set request.jwt.claims = '{"sub":"0000005b-0000-0000-0000-000000000001","email":"sphost@example.com"}';
do $$
declare ok boolean := false;
begin
  assert not public.sponsors_enabled('5b000000-0000-0000-0000-000000000001'), 'the add-on starts off';
  begin
    perform public.save_sponsor('5b000000-0000-0000-0000-0000000000e1', null, 'Ridge Line Pizza');
  exception when raise_exception then ok := true;
  end;
  assert ok, 'with the add-on off, sponsors can''t be added';
  ok := false;
  begin
    perform public.admin_set_sponsors('5b000000-0000-0000-0000-000000000001', true, null);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'a host can''t turn the add-on on';
  ok := false;
  begin
    update public.organizations set sponsors_on = true where id = '5b000000-0000-0000-0000-000000000001';
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'or flip the column directly';
end $$;
set request.jwt.claims = '{"sub":"0000005b-0000-0000-0000-000000000004","email":"spadmin@example.com"}';
select public.admin_set_sponsors('5b000000-0000-0000-0000-000000000001', true, 'Asked by the president');
select public.admin_set_sponsors('5b000000-0000-0000-0000-000000000002', true, null);
reset role;
do $$ begin
  assert (select sponsors_on and sponsors_on_since is not null and sponsors_on_by = '0000005b-0000-0000-0000-000000000004'
            from public.organizations where id = '5b000000-0000-0000-0000-000000000001'), 'on, since when, and by whom';
  assert exists (select 1 from public.admin_log where organization_id = '5b000000-0000-0000-0000-000000000001'
                   and action = 'sponsors_turned_on' and details ->> 'note' = 'Asked by the president'), 'turning it on is logged';
end $$;

-- The host sets up levels (at most 4) and sponsors (one Presented by).
set role authenticated;
set request.jwt.claims = '{"sub":"0000005b-0000-0000-0000-000000000001","email":"sphost@example.com"}';
do $$
declare
  ev constant uuid := '5b000000-0000-0000-0000-0000000000e1';
  ok boolean := false;
  gold uuid; silver uuid; bronze uuid; friend uuid;
  a uuid; b uuid; c uuid; d uuid;
  r jsonb;
begin
  assert public.sponsors_enabled('5b000000-0000-0000-0000-000000000001'), 'the host sees the add-on is on';
  -- Before any level: no level needed. The first level takes everyone in.
  a := public.save_sponsor(ev, null, 'Ridge Line Pizza', p_website => 'https://ridgelinepizza.example',
         p_logo_path => '5b000000-0000-0000-0000-000000000001/5b000000-0000-0000-0000-0000000000e1/5b000000-0000-0000-0000-0000000000f1/master.png',
         p_logo_width => 1200, p_logo_height => 400, p_presented_by => true);
  assert (select level_id from public.sponsors where id = a) is null, 'no level before there are levels';
  gold := public.save_sponsor_level(ev, null, 'Gold');
  assert (select level_id from public.sponsors where id = a) = gold, 'the first level takes existing sponsors';
  silver := public.save_sponsor_level(ev, null, 'Silver');
  bronze := public.save_sponsor_level(ev, null, 'Bronze');
  b := public.save_sponsor(ev, null, 'Hill Country Credit Union', gold);
  c := public.save_sponsor(ev, null, 'Cedar Music Co.', null, 'Friend');
  friend := (select level_id from public.sponsors where id = c);
  assert (select name from public.sponsor_levels where id = friend) = 'Friend', 'a new level from the add window';
  begin
    perform public.save_sponsor_level(ev, null, 'Patron');
  exception when raise_exception then ok := true;
  end;
  assert ok, 'a fifth level is refused';
  ok := false;
  begin
    perform public.save_sponsor(ev, null, 'Two Rivers Coffee', null, 'Patron');
  exception when raise_exception then ok := true;
  end;
  assert ok, 'and a fifth from the add window too';
  ok := false;
  begin
    perform public.save_sponsor(ev, null, 'No Level Inc');
  exception when raise_exception then ok := true;
  end;
  assert ok, 'with levels, a sponsor needs one';
  ok := false;
  begin
    perform public.save_sponsor(ev, null, 'Sketchy Links', silver, p_website => 'http://sketchy.example');
  exception when check_violation then ok := true;
  end;
  assert ok, 'websites are https only (the database checks too)';
  ok := false;
  begin
    perform public.save_sponsor(ev, null, 'Wrong Folder', silver,
      p_logo_path => '5b000000-0000-0000-0000-000000000002/5b000000-0000-0000-0000-0000000000e9/5b000000-0000-0000-0000-0000000000f1/master.png',
      p_logo_width => 600, p_logo_height => 200);
  exception when raise_exception then ok := true;
  end;
  assert ok, 'a logo must be in this event''s own folder';

  -- Presented by: one per event; choosing another replaces it; a hidden sponsor can't be picked.
  d := public.save_sponsor(ev, null, 'Oak Street Dental', silver, p_presented_by => true);
  assert (select count(*) from public.sponsors where event_id = ev and presented_by) = 1, 'one Presented by per event';
  assert (select presented_by from public.sponsors where id = d), 'the new one replaces the old';
  perform public.set_presented_by(ev, a);
  assert (select presented_by from public.sponsors where id = a) and not (select presented_by from public.sponsors where id = d), 'Change Presented by';
  perform public.set_sponsor_shown(d, false);
  ok := false;
  begin
    perform public.set_presented_by(ev, d);
  exception when raise_exception then ok := true;
  end;
  assert ok, 'a hidden sponsor can''t be Presented by';
  perform public.set_sponsor_shown(d, true);

  -- Moves: within a level, then across into the next or previous level.
  r := public.move_sponsor(b, 'up');
  assert (r ->> 'place')::int = 1 and not (r ->> 'crossed')::boolean, 'up within Gold';
  r := public.move_sponsor(b, 'up');
  assert not (r ->> 'moved')::boolean, 'the very first can''t go up';
  r := public.move_sponsor(a, 'down');
  assert (r ->> 'crossed')::boolean and r ->> 'level_name' = 'Silver' and (r ->> 'place')::int = 1, 'down from the bottom of Gold goes to the top of Silver';
  assert (select position from public.sponsors where id = d) = 2, 'Silver''s others move down one';
  r := public.move_sponsor(a, 'up');
  assert (r ->> 'crossed')::boolean and r ->> 'level_name' = 'Gold' and (r ->> 'place')::int = 2, 'and up from the top of Silver goes to the bottom of Gold';
  r := public.move_sponsor(c, 'down');
  assert not (r ->> 'moved')::boolean, 'the very last can''t go down';

  -- Levels: reorder; remove one by choosing where its sponsors go.
  perform public.move_sponsor_level(friend, 'up');
  assert (select position from public.sponsor_levels where id = friend) = 3, 'a level moves up';
  ok := false;
  begin
    perform public.remove_sponsor_level(silver, null);
  exception when raise_exception then ok := true;
  end;
  assert ok, 'removing a level with sponsors needs a level for them';
  perform public.remove_sponsor_level(silver, bronze);
  assert (select level_id from public.sponsors where id = d) = bronze, 'its sponsors move in one step';
  assert (select count(*) from public.sponsor_levels where event_id = ev) = 3, 'and the level is gone';
  assert (select string_agg(name, ',' order by position) from public.sponsor_levels where event_id = ev) = 'Gold,Friend,Bronze', 'levels renumbered';

  -- Remove and Undo; Presented by comes back with it if nobody took it.
  perform public.remove_sponsor(a);
  assert (select removed_at is not null from public.sponsors where id = a), 'removed (kept for Undo)';
  r := public.restore_sponsor(a);
  assert (r ->> 'presented_by')::boolean and (select removed_at is null from public.sponsors where id = a), 'Undo brings it back as Presented by';
  perform public.remove_sponsor(a);
  perform public.set_presented_by(ev, b);
  r := public.restore_sponsor(a);
  assert not (r ->> 'presented_by')::boolean, 'Undo after someone else became Presented by leaves them';
  assert (select count(*) from public.sponsors where event_id = ev and presented_by and removed_at is null) = 1, 'still one Presented by';
  perform public.set_presented_by(ev, a);
  perform public.set_sponsor_shown(c, false);

  -- Not on other kinds of events.
  ok := false;
  begin
    perform public.save_sponsor('5b000000-0000-0000-0000-0000000000e4', null, 'Ridge Line Pizza');
  exception when raise_exception then ok := true;
  end;
  assert ok, 'no sponsors on a volunteer event';
end $$;
reset role;
do $$
declare ok boolean := false;
begin
  begin
    insert into public.sponsors (event_id, level_id, name, presented_by)
    values ('5b000000-0000-0000-0000-0000000000e1', (select id from public.sponsor_levels where name = 'Gold' and event_id = '5b000000-0000-0000-0000-0000000000e1'),
            'Second Title Sponsor', true);
  exception when unique_violation then ok := true;
  end;
  assert ok, 'the database refuses a second Presented by';
end $$;

-- Nobody else reads or writes them: not a Volunteer Lead of the event, not another account's host, not anon.
set role authenticated;
set request.jwt.claims = '{"sub":"0000005b-0000-0000-0000-000000000002","email":"splead@example.com"}';
do $$
declare ok boolean := false;
begin
  assert not exists (select 1 from public.sponsors), 'a Volunteer Lead reads no sponsors';
  assert not exists (select 1 from public.sponsor_levels), 'or levels';
  assert not public.sponsors_enabled('5b000000-0000-0000-0000-000000000001'), 'and isn''t told about the add-on';
  begin
    perform public.save_sponsor('5b000000-0000-0000-0000-0000000000e1', null, 'Lead''s Pick', (select null::uuid));
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'a Volunteer Lead can''t add sponsors';
end $$;
set request.jwt.claims = '{"sub":"0000005b-0000-0000-0000-000000000003","email":"spother@example.com"}';
do $$
declare
  ok boolean := false;
  victim uuid;
begin
  assert not exists (select 1 from public.sponsors where event_id = '5b000000-0000-0000-0000-0000000000e1'), 'another account''s host reads none';
  begin
    perform public.save_sponsor('5b000000-0000-0000-0000-0000000000e1', null, 'Intruder Inc');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'another account''s host can''t add sponsors';
  ok := false;
  begin
    perform public.remove_sponsor('00000000-0000-0000-0000-000000000000');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'or remove one';
  ok := false;
  begin
    perform public.reuse_sponsors('5b000000-0000-0000-0000-0000000000e9', '5b000000-0000-0000-0000-0000000000e1');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'or copy another account''s sponsors into their own event';
  assert not exists (select 1 from public.sponsor_reuse_sources('5b000000-0000-0000-0000-0000000000e9')), 'and isn''t offered them';
end $$;
reset role;
-- A Volunteer Lead and another account's host can't change a specific sponsor either.
do $$ begin perform set_config('sp.victim', (select id::text from public.sponsors where name = 'Hill Country Credit Union'), false); end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"0000005b-0000-0000-0000-000000000002","email":"splead@example.com"}';
do $$
declare ok int := 0;
begin
  begin perform public.remove_sponsor(current_setting('sp.victim')::uuid); exception when insufficient_privilege then ok := ok + 1; end;
  begin perform public.move_sponsor(current_setting('sp.victim')::uuid, 'down'); exception when insufficient_privilege then ok := ok + 1; end;
  begin perform public.set_sponsor_shown(current_setting('sp.victim')::uuid, false); exception when insufficient_privilege then ok := ok + 1; end;
  assert ok = 3, 'a Volunteer Lead can''t remove, move, or hide a sponsor';
end $$;
set request.jwt.claims = '{"sub":"0000005b-0000-0000-0000-000000000003","email":"spother@example.com"}';
do $$
declare ok int := 0;
begin
  begin perform public.remove_sponsor(current_setting('sp.victim')::uuid); exception when insufficient_privilege then ok := ok + 1; end;
  begin perform public.set_presented_by('5b000000-0000-0000-0000-0000000000e1', null); exception when insufficient_privilege then ok := ok + 1; end;
  begin perform public.save_sponsor_level('5b000000-0000-0000-0000-0000000000e1', null, 'Platinum'); exception when insufficient_privilege then ok := ok + 1; end;
  assert ok = 3, 'another account''s host can''t remove a sponsor, change Presented by, or add a level';
end $$;
reset role;

-- The public read: nothing on a draft (its hosts can preview), nothing hidden or removed, nothing with the add-on off.
set role anon;
set request.jwt.claims = '';
do $$ begin
  assert not exists (select 1 from public.public_sponsors('sp-band')), 'anon sees nothing on a draft';
end $$;
do $$
declare ok boolean := false;
begin
  begin
    perform 1 from public.sponsors;
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'anon can''t read the sponsors table';
end $$;
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"0000005b-0000-0000-0000-000000000001","email":"sphost@example.com"}';
do $$ begin
  assert (select count(*) from public.public_sponsors('sp-band')) = 3, 'the host previews the draft''s showing sponsors';
end $$;
reset role;
update public.events set status = 'published' where id = '5b000000-0000-0000-0000-0000000000e1';
set role anon;
do $$ begin
  assert (select count(*) from public.public_sponsors('sp-band')) = 3, 'published: anon sees the showing sponsors';
  assert not exists (select 1 from public.public_sponsors('sp-band') where name = 'Cedar Music Co.'), 'not the hidden one';
  assert (select name from public.public_sponsors('sp-band') where presented_by) = 'Ridge Line Pizza', 'Presented by';
  assert (select level_rank from public.public_sponsors('sp-band') where name = 'Ridge Line Pizza') = 0, 'Gold is the first level';
  assert (select logo_version from public.public_sponsors('sp-band') where name = 'Ridge Line Pizza') = '5b000000-0000-0000-0000-0000000000f1',
         'the logo''s version, not its path';
  -- The logo route's one check: that sponsor, that version, on that page.
  assert (select published from public.public_sponsor_logo('sp-band', (select id from public.public_sponsors('sp-band') where name = 'Ridge Line Pizza'),
          '5b000000-0000-0000-0000-0000000000f1')), 'a shown logo is served, cacheable once published';
  assert not exists (select 1 from public.public_sponsor_logo('sp-band', (select id from public.public_sponsors('sp-band') where name = 'Ridge Line Pizza'),
          '5b000000-0000-0000-0000-0000000000f9')), 'not an old version';
  assert not exists (select 1 from public.public_sponsor_logo('sp-other', (select id from public.public_sponsors('sp-band') where name = 'Ridge Line Pizza'),
          '5b000000-0000-0000-0000-0000000000f1')), 'and not through another event''s page';
end $$;
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"0000005b-0000-0000-0000-000000000001","email":"sphost@example.com"}';
select public.remove_sponsor((select id from public.sponsors where name = 'Oak Street Dental'));
reset role;
set role anon;
do $$ begin
  assert not exists (select 1 from public.public_sponsors('sp-band') where name = 'Oak Street Dental'), 'removed sponsors don''t show';
end $$;
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"0000005b-0000-0000-0000-000000000004","email":"spadmin@example.com"}';
select public.admin_set_sponsors('5b000000-0000-0000-0000-000000000001', false, null);
reset role;
set role anon;
do $$ begin
  assert not exists (select 1 from public.public_sponsors('sp-band')), 'with the add-on off, nothing shows';
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.sponsors where event_id = '5b000000-0000-0000-0000-0000000000e1') = 4, 'but every sponsor is kept';
  assert exists (select 1 from public.admin_log where organization_id = '5b000000-0000-0000-0000-000000000001' and action = 'sponsors_turned_off'), 'turning it off is logged';
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"0000005b-0000-0000-0000-000000000001","email":"sphost@example.com"}';
do $$
declare ok boolean := false;
begin
  assert (select count(*) from public.sponsors where event_id = '5b000000-0000-0000-0000-0000000000e1') = 4, 'the host still sees them (kept)';
  begin
    perform public.set_sponsor_shown((select id from public.sponsors where name = 'Cedar Music Co.'), true);
  exception when raise_exception then ok := true;
  end;
  assert ok, 'but can''t change them while it''s off';
end $$;
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"0000005b-0000-0000-0000-000000000004","email":"spadmin@example.com"}';
select public.admin_set_sponsors('5b000000-0000-0000-0000-000000000001', true, null);
reset role;

-- Reuse: last year's sponsors and levels, only from events the person hosts; duplicates skipped; 4 levels at most.
set role authenticated;
set request.jwt.claims = '{"sub":"0000005b-0000-0000-0000-000000000001","email":"sphost@example.com"}';
do $$
declare
  last constant uuid := '5b000000-0000-0000-0000-0000000000e2';
  fest constant uuid := '5b000000-0000-0000-0000-0000000000e3';
  g uuid; s uuid; f uuid;
  r jsonb;
  ok boolean := false;
begin
  g := public.save_sponsor_level(last, null, 'Gold');
  s := public.save_sponsor_level(last, null, 'Silver');
  f := public.save_sponsor_level(last, null, 'Friends of the Band');
  perform public.save_sponsor(last, null, 'Ridge Line Pizza', g, p_presented_by => true,
    p_logo_path => '5b000000-0000-0000-0000-000000000001/5b000000-0000-0000-0000-0000000000e2/5b000000-0000-0000-0000-0000000000f2/master.jpg',
    p_logo_width => 900, p_logo_height => 300);
  perform public.save_sponsor(last, null, 'Big Sky Roofing', s);
  perform public.save_sponsor(last, null, 'Two Rivers Coffee', f, p_show => false);
  perform public.save_sponsor(last, null, 'Kolache Corner', f);

  assert (select count(*) from public.sponsor_reuse_sources(fest) where event_id = last and same_kind is false) = 1, 'other events the host runs are offered';
  -- Into the festival (no levels yet): year two brings the levels and the sponsors, none as Presented by, all showing.
  r := public.reuse_sponsors(fest, last, null, '{}', true);
  assert (r ->> 'added')::int = 4 and (r ->> 'skipped')::int = 0, 'all four come along';
  assert (select string_agg(name, ',' order by position) from public.sponsor_levels where event_id = fest) = 'Gold,Silver,Friends of the Band', 'with the levels, in order';
  assert not exists (select 1 from public.sponsors where event_id = fest and (presented_by or not show_public)), 'not Presented by, and showing';
  assert jsonb_array_length(r -> 'logos') = 1
         and (r -> 'logos' -> 0 ->> 'to') like '5b000000-0000-0000-0000-000000000001/5b000000-0000-0000-0000-0000000000e3/%/master.jpg',
         'the logo is copied into the new event''s folder';
  assert (select copied_from is not null from public.sponsors where event_id = fest and name = 'Big Sky Roofing'), 'remembers where it came from';
  r := public.reuse_sponsors(fest, last, null, '{}', true);
  assert (r ->> 'added')::int = 0 and (r ->> 'skipped')::int = 4, 'a second time, all are skipped as duplicates';
  assert (select count(*) from public.sponsor_levels where event_id = fest) = 3, 'and no levels are doubled';

  -- Into this year's contest (4 levels, the most): a level that doesn't match must be picked.
  perform public.save_sponsor_level('5b000000-0000-0000-0000-0000000000e1', null, 'Silver');
  begin
    perform public.reuse_sponsors('5b000000-0000-0000-0000-0000000000e1', last, null, '{}', false);
  exception when raise_exception then ok := true;
  end;
  assert ok, 'with 4 levels, an unmatched level needs a choice';
  r := public.reuse_sponsors('5b000000-0000-0000-0000-0000000000e1', last, null,
         jsonb_build_object('Friends of the Band', (select id from public.sponsor_levels where event_id = '5b000000-0000-0000-0000-0000000000e1' and name = 'Friend')), false);
  assert (r ->> 'skipped')::int = 1, 'Ridge Line Pizza is already there (same name)';
  assert (select count(*) from public.sponsor_levels where event_id = '5b000000-0000-0000-0000-0000000000e1') = 4, 'still 4 levels';
  assert (select l.name from public.sponsors sp join public.sponsor_levels l on l.id = sp.level_id
           where sp.event_id = '5b000000-0000-0000-0000-0000000000e1' and sp.name = 'Kolache Corner') = 'Friend', 'the picked level is used';
  assert (select l.name from public.sponsors sp join public.sponsor_levels l on l.id = sp.level_id
           where sp.event_id = '5b000000-0000-0000-0000-0000000000e1' and sp.name = 'Big Sky Roofing') = 'Silver', 'matched by name';
  assert not exists (select 1 from public.sponsors where event_id = '5b000000-0000-0000-0000-0000000000e1' and copied_from is not null and show_public),
         'on a published event, copies arrive hidden so the organizer can check first';
  assert (select logo_path is null from public.sponsors where event_id = fest and name = 'Ridge Line Pizza'),
         'a copied logo isn''t attached until its files are copied';

  -- Not from another account's event the host doesn't run.
  ok := false;
  begin
    perform public.reuse_sponsors('5b000000-0000-0000-0000-0000000000e1', '5b000000-0000-0000-0000-0000000000e9');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'reuse only from events the person hosts';
end $$;

-- Copying last year's contest or festival brings no sponsors or levels (the shared copy body, as the server runs it).
reset role;
do $$ begin
  perform public.copy_band_contest_setup('5b000000-0000-0000-0000-0000000000e2', '5b000000-0000-0000-0000-0000000000e6');
  perform public.copy_group_event_setup('5b000000-0000-0000-0000-0000000000e3', '5b000000-0000-0000-0000-0000000000e7');
  assert not exists (select 1 from public.sponsors where event_id in ('5b000000-0000-0000-0000-0000000000e6', '5b000000-0000-0000-0000-0000000000e7')),
         'copying a contest or festival brings no sponsors';
  assert not exists (select 1 from public.sponsor_levels where event_id in ('5b000000-0000-0000-0000-0000000000e6', '5b000000-0000-0000-0000-0000000000e7')),
         'or levels';
end $$;
reset role;

-- Reuse uses only this event's levels, stays inside the account (even for a co-host of another account's event),
-- and attaches a copied logo only to its own copy, in this event's folder.
insert into public.event_staff (event_id, user_id, role)
values ('5b000000-0000-0000-0000-0000000000e9', '0000005b-0000-0000-0000-000000000001', 'co_host');
insert into public.sponsors (event_id, name) values ('5b000000-0000-0000-0000-0000000000e9', 'Other Account Pizza');
set role authenticated;
set request.jwt.claims = '{"sub":"0000005b-0000-0000-0000-000000000001","email":"sphost@example.com"}';
do $$
declare
  ok boolean := false;
  cp uuid;
  gold_there constant uuid := (select id from public.sponsor_levels where event_id = '5b000000-0000-0000-0000-0000000000e2' and name = 'Gold');
begin
  perform public.save_sponsor('5b000000-0000-0000-0000-0000000000e7', null, 'Lone Star Sheet Music');
  begin
    perform public.reuse_sponsors('5b000000-0000-0000-0000-0000000000e1', '5b000000-0000-0000-0000-0000000000e7', null, jsonb_build_object('', gold_there), false);
  exception when raise_exception then ok := sqlerrm = 'That level isn''t on this event.';
  end;
  assert ok, 'a level from another event can''t be used, even for sponsors with no level';
  ok := false;
  begin
    perform public.remove_sponsor_level((select id from public.sponsor_levels where event_id = '5b000000-0000-0000-0000-0000000000e1' and name = 'Friend'), gold_there);
  exception when raise_exception then ok := true;
  end;
  assert ok, 'removing a level moves its sponsors only to a level on the same event';

  assert public.is_event_admin('5b000000-0000-0000-0000-0000000000e9'), 'the host co-hosts another account''s event';
  assert not exists (select 1 from public.sponsor_reuse_sources('5b000000-0000-0000-0000-0000000000e1') where event_id = '5b000000-0000-0000-0000-0000000000e9'),
         'but isn''t offered its sponsors';
  ok := false;
  begin
    perform public.reuse_sponsors('5b000000-0000-0000-0000-0000000000e1', '5b000000-0000-0000-0000-0000000000e9');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'or able to copy them into their own account';

  cp := (select id from public.sponsors where event_id = '5b000000-0000-0000-0000-0000000000e3' and name = 'Ridge Line Pizza');
  ok := false;
  begin
    perform public.attach_reused_sponsor_logo(cp, '5b000000-0000-0000-0000-000000000001/5b000000-0000-0000-0000-0000000000e1/5b000000-0000-0000-0000-0000000000f3/master.jpg');
  exception when raise_exception then ok := true;
  end;
  assert ok, 'a copied logo goes only in its own event''s folder';
  ok := false;
  begin
    perform public.attach_reused_sponsor_logo((select id from public.sponsors where event_id = '5b000000-0000-0000-0000-0000000000e7' and name = 'Lone Star Sheet Music'),
      '5b000000-0000-0000-0000-000000000001/5b000000-0000-0000-0000-0000000000e7/5b000000-0000-0000-0000-0000000000f3/master.jpg');
  exception when raise_exception then ok := true;
  end;
  assert ok, 'and only on a sponsor copied with a logo';
  perform public.attach_reused_sponsor_logo(cp, '5b000000-0000-0000-0000-000000000001/5b000000-0000-0000-0000-0000000000e3/5b000000-0000-0000-0000-0000000000f3/master.jpg');
  assert (select logo_width = 900 and logo_height = 300 and logo_path like '%/5b000000-0000-0000-0000-0000000000f3/master.jpg' from public.sponsors where id = cp),
         'attached with the size of the logo it came from';
end $$;
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"0000005b-0000-0000-0000-000000000003","email":"spother@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.attach_reused_sponsor_logo((select id from public.sponsors where name = 'Ridge Line Pizza' and event_id = '5b000000-0000-0000-0000-0000000000e3'), null);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'another account''s host can''t attach a logo to this account''s sponsor';
end $$;
reset role;

-- Cleanup: removed sponsors after a day, and files nothing points to.
update public.sponsors set removed_at = now() - interval '2 days' where name = 'Oak Street Dental';
do $$ begin perform set_config('sp.purged', (select id::text from public.sponsors where name = 'Oak Street Dental'), false); end $$;
insert into storage.objects (bucket_id, name, created_at) values
  ('sponsor-logos', '5b000000-0000-0000-0000-000000000001/5b000000-0000-0000-0000-0000000000e1/5b000000-0000-0000-0000-0000000000f1/master.png', now() - interval '3 days'),
  ('sponsor-logos', '5b000000-0000-0000-0000-000000000001/5b000000-0000-0000-0000-0000000000e1/5b000000-0000-0000-0000-0000000000f1/t0.png', now() - interval '3 days'),
  ('sponsor-logos', '5b000000-0000-0000-0000-000000000001/5b000000-0000-0000-0000-0000000000e1/5b000000-0000-0000-0000-0000000000f9/t0.png', now() - interval '3 days'),
  ('sponsor-logos', '5b000000-0000-0000-0000-000000000001/5b000000-0000-0000-0000-0000000000e1/5b000000-0000-0000-0000-0000000000f8/t0.png', now()),
  ('sponsor-logos', 'uploads/5b000000-0000-0000-0000-0000000000e1/old.png', now() - interval '2 days'),
  ('org-logos', 'somewhere/else.png', now() - interval '3 days');
set role authenticated;
set request.jwt.claims = '{"sub":"0000005b-0000-0000-0000-000000000001","email":"sphost@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.purge_removed_sponsors();
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'only the daily job purges';
end $$;
reset role;
set role service_role;
do $$ begin
  assert public.purge_removed_sponsors() = 1, 'a sponsor removed over a day ago is deleted';
  assert not exists (select 1 from public.sponsors where name = 'Oak Street Dental'), 'gone';
  assert (select array_agg(o order by o) from public.sponsor_logo_orphans() o) = array[
           '5b000000-0000-0000-0000-000000000001/5b000000-0000-0000-0000-0000000000e1/5b000000-0000-0000-0000-0000000000f9/t0.png',
           'uploads/5b000000-0000-0000-0000-0000000000e1/old.png'],
         'orphans: an unused version and an old upload, not files in use or made today';
end $$;
reset role;
-- Sponsors whose logo file is missing show by name (an hour after their last change).
update public.sponsors set updated_at = now() - interval '2 hours';
set role service_role;
do $$ begin
  assert public.clear_missing_sponsor_logos() >= 2, 'logos whose files are missing are cleared';
  assert (select logo_path is null and logo_width is null from public.sponsors where event_id = '5b000000-0000-0000-0000-0000000000e2' and name = 'Ridge Line Pizza'),
         'last year''s, whose file was never stored';
  assert (select logo_path is not null from public.sponsors where event_id = '5b000000-0000-0000-0000-0000000000e1' and name = 'Ridge Line Pizza'),
         'not one whose file is there';
end $$;
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"0000005b-0000-0000-0000-000000000001","email":"sphost@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.clear_missing_sponsor_logos();
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'only the daily job clears missing logos';
  ok := false;
  begin
    perform public.restore_sponsor(current_setting('sp.purged')::uuid);
  exception when sqlstate 'P0002' then ok := sqlerrm = 'That sponsor was removed for good.';
  end;
  assert ok, 'Undo after the daily cleanup says it was removed for good';
end $$;
reset role;
-- Demo mode's sample sponsors: server only; only on band contests, festivals, and fairs with the add-on on; once,
-- never beside the event's own sponsors; and gone again (levels too) when the demo ends.
insert into public.events (id, organization_id, name, slug, status, event_type, starts_on, ends_on, window_start, window_end, venue_address, timezone)
values
  ('5b000000-0000-0000-0000-0000000000d1', '5b000000-0000-0000-0000-000000000001', 'Demo Classic', 'sp-demo-band', 'draft', 'band_contest',
   current_date + 30, current_date + 30, now() + interval '30 days', now() + interval '30 days 8 hours', '1 Band Rd', 'America/Chicago'),
  ('5b000000-0000-0000-0000-0000000000d2', '5b000000-0000-0000-0000-000000000001', 'Demo Fair', 'sp-demo-fair', 'draft', 'fair',
   current_date + 30, current_date + 30, now() + interval '30 days', now() + interval '30 days 8 hours', '1 Band Rd', 'America/Chicago'),
  ('5b000000-0000-0000-0000-0000000000d3', '5b000000-0000-0000-0000-000000000001', 'Demo Car Wash', 'sp-demo-vol', 'draft', 'volunteer',
   current_date + 30, current_date + 30, now() + interval '30 days', now() + interval '30 days 8 hours', '1 Band Rd', 'America/Chicago');
insert into public.demo_events (owner_id, event_id)
select '0000005b-0000-0000-0000-000000000004', id from public.events where id::text like '5b000000-0000-0000-0000-0000000000d_';
-- The fair already has its own sponsor (and a level of its own).
insert into public.sponsor_levels (id, event_id, name, position) values ('5b000000-0000-0000-0000-0000000001d2', '5b000000-0000-0000-0000-0000000000d2', 'Booth hosts', 1);
insert into public.sponsors (event_id, level_id, name) values ('5b000000-0000-0000-0000-0000000000d2', '5b000000-0000-0000-0000-0000000001d2', 'Fair Own Sponsor');
update public.organizations set sponsors_on = true where id = '5b000000-0000-0000-0000-000000000001';

set role authenticated;
set request.jwt.claims = '{"sub":"0000005b-0000-0000-0000-000000000004","email":"spadmin@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.demo_seed_sponsors('0000005b-0000-0000-0000-000000000004', '5b000000-0000-0000-0000-0000000000d1', '["Gold"]', '[{"name":"Fake"}]');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'even a platform admin''s browser can''t add sample sponsors';
end $$;
reset role;

set role service_role;
do $$
declare
  owner constant uuid := '0000005b-0000-0000-0000-000000000004';
  band  constant uuid := '5b000000-0000-0000-0000-0000000000d1';
  fair  constant uuid := '5b000000-0000-0000-0000-0000000000d2';
  lv    jsonb := '["Gold", "Silver", "Bronze", "Friends", "Fifth"]';
  sp    jsonb := '[{"name": "Harbor Lane Credit Union", "level": 0, "presented_by": true, "website": "https://example.com/harbor-lane",
                    "logo_path": "5b000000-0000-0000-0000-000000000001/5b000000-0000-0000-0000-0000000000d1/0d000000-0000-0000-0000-000000000001/master.png",
                    "logo_width": 900, "logo_height": 300},
                   {"name": "Bluebird Bakery", "level": 1},
                   {"name": "Summit Music Supply", "level": 2, "presented_by": true},
                   {"name": "The Okafor Family", "level": 3}]';
  ok boolean := false;
begin
  begin
    perform public.demo_seed_sponsors(owner, '5b000000-0000-0000-0000-0000000000e1', lv, sp);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'no sample sponsors without demo mode on';

  assert not public.demo_seed_sponsors(owner, '5b000000-0000-0000-0000-0000000000d3', lv, sp), 'a volunteer event gets none';
  assert not public.demo_seed_sponsors(owner, fair, lv, sp), 'an event with its own sponsors gets none';
  assert (select count(*) from public.sponsors where event_id = fair) = 1, 'the fair keeps only its own';

  assert public.demo_seed_sponsors(owner, band, lv, sp), 'a band contest with the add-on on gets them';
  assert not public.demo_seed_sponsors(owner, band, lv, sp), 'once';
  assert (select count(*) from public.sponsor_levels where event_id = band) = 4, 'at most four levels';
  assert (select count(*) from public.sponsors where event_id = band) = 4, 'every sample sponsor';
  assert (select count(*) from public.sponsors where event_id = band and presented_by) = 1, 'one Presented by';
  assert (select presented_by and logo_width = 900 and level_id = (select id from public.sponsor_levels where event_id = band and name = 'Gold')
            from public.sponsors where event_id = band and name = 'Harbor Lane Credit Union'), 'in its level, with its logo';
  assert (select count(*) from public.demo_samples where event_id = band and kind in ('sponsor', 'sponsor_level')) = 8, 'all on the list';
end $$;
reset role;

-- The add-on off: nothing is added.
delete from public.sponsors where event_id = '5b000000-0000-0000-0000-0000000000d2';
update public.organizations set sponsors_on = false where id = '5b000000-0000-0000-0000-000000000001';
set role service_role;
do $$ begin
  assert not public.demo_seed_sponsors('0000005b-0000-0000-0000-000000000004', '5b000000-0000-0000-0000-0000000000d2', '["Gold"]', '[{"name": "Bluebird Bakery", "level": 0}]'),
         'none with the add-on off';
end $$;
reset role;
update public.organizations set sponsors_on = true where id = '5b000000-0000-0000-0000-000000000001';
set role service_role;
do $$
declare
  owner constant uuid := '0000005b-0000-0000-0000-000000000004';
  band  constant uuid := '5b000000-0000-0000-0000-0000000000d1';
  fair  constant uuid := '5b000000-0000-0000-0000-0000000000d2';
begin
  -- With levels of its own (and no sponsors), the samples go into them; no new levels.
  assert public.demo_seed_sponsors(owner, fair, '["Gold", "Silver"]', '[{"name": "Bluebird Bakery", "level": 0}, {"name": "Northgate Hardware", "level": 1}]'),
         'a fair whose sponsors are gone gets samples';
  assert (select count(*) from public.sponsor_levels where event_id = fair) = 1, 'in its own level';
  assert (select count(*) from public.sponsors where event_id = fair and level_id = '5b000000-0000-0000-0000-0000000001d2') = 2, 'both of them';

  -- Something the admin adds during the demo, in a sample level, stays when the demo ends.
  insert into public.sponsors (event_id, level_id, name)
  select band, id, 'Added During Demo' from public.sponsor_levels where event_id = band and name = 'Silver';
  perform public.demo_leave(owner, band);
  perform public.demo_leave(owner, fair);
  assert (select count(*) from public.sponsors where event_id = band) = 1, 'sample sponsors are gone';
  assert (select level_id is null from public.sponsors where event_id = band), 'what the admin added stays, with no level';
  assert not exists (select 1 from public.sponsor_levels where event_id = band), 'sample levels are gone';
  assert not exists (select 1 from public.sponsors where event_id = fair), 'the fair''s samples are gone';
  assert exists (select 1 from public.sponsor_levels where event_id = fair), 'its own level stays';
  assert not exists (select 1 from public.demo_samples where event_id in (band, fair)), 'nothing left on the list';
end $$;
reset role;
delete from public.events where id::text like '5b000000-0000-0000-0000-0000000000d_';

-- Deleting an event deletes its sponsors (their files become orphans).
delete from public.events where id = '5b000000-0000-0000-0000-0000000000e1';
do $$ begin
  assert not exists (select 1 from public.sponsors where event_id = '5b000000-0000-0000-0000-0000000000e1'), 'a deleted event''s sponsors go with it';
  assert (select count(*) from public.sponsor_logo_orphans()) = 4, 'and its files are swept';
end $$;
delete from storage.objects where bucket_id in ('sponsor-logos', 'org-logos');
delete from public.organizations where id in ('5b000000-0000-0000-0000-000000000001', '5b000000-0000-0000-0000-000000000002');
delete from public.platform_admins where user_id = '0000005b-0000-0000-0000-000000000004';

-- ---------------------------------------------------------------------------
-- Duplicate event (20270207000000): who may duplicate, what a copy holds (and
-- never holds), dates across daylight saving, the request id, held invitations
-- (no token, can't be accepted, no team spot until sent, deleted with their job),
-- what a copied Coordinator sees before and after accepting, the plan gate on
-- publishing, the copied steps, and Delete and start over.
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('000000dc-0000-0000-0000-000000000001', 'dcowner@example.com',    '{"full_name":"Dina Owner"}'),
  ('000000dc-0000-0000-0000-000000000002', 'dccohost@example.com',   '{"full_name":"Cy Cohost"}'),
  ('000000dc-0000-0000-0000-000000000003', 'dcone@example.com',      '{"full_name":"Oni Onevent"}'),
  ('000000dc-0000-0000-0000-000000000004', 'dcvl@example.com',       '{"full_name":"Vic Lead"}'),
  ('000000dc-0000-0000-0000-000000000005', 'dccoord@example.com',    '{"full_name":"Coco Ordinator"}'),
  ('000000dc-0000-0000-0000-000000000006', 'dcstranger@example.com', '{"full_name":"Stan Ger"}'),
  ('000000dc-0000-0000-0000-000000000007', 'dccoord2@example.com',   '{"full_name":"Lu Litter"}'),
  ('000000dc-0000-0000-0000-000000000008', 'dcother@example.com',    '{"full_name":"Otto Other"}');
insert into public.organizations (id, name, slug, package, subscription_status) values
  ('dc000000-0000-0000-0000-000000000001', 'Duplicate Boosters', 'dup-boosters', 'event', 'comped'),
  ('dc000000-0000-0000-0000-000000000002', 'Other Account', 'dup-other', 'event', 'comped');
insert into public.organization_members (organization_id, user_id, role) values
  ('dc000000-0000-0000-0000-000000000001', '000000dc-0000-0000-0000-000000000001', 'owner'),
  ('dc000000-0000-0000-0000-000000000001', '000000dc-0000-0000-0000-000000000002', 'admin'),
  ('dc000000-0000-0000-0000-000000000002', '000000dc-0000-0000-0000-000000000008', 'owner');

-- The source: last January's two-day volunteer event (Central Time, standard time), published with sign-up open.
-- A future event on the same account where the Co-host of one event, the Volunteer Lead, and a Coordinator work now.
-- Another account's event.
insert into public.events (id, organization_id, name, slug, status, event_type, timezone, starts_on, ends_on, window_start, window_end,
                           venue_name, venue_address, public_notes, volunteer_signup_open)
values
  ('dc000000-0000-0000-0000-0000000000e1', 'dc000000-0000-0000-0000-000000000001', 'Winter Cleanup Day', 'dup-winter', 'published', 'volunteer',
   'America/Chicago', make_date(extract(year from current_date)::int - 1, 1, 16), make_date(extract(year from current_date)::int - 1, 1, 17),
   (make_date(extract(year from current_date)::int - 1, 1, 16) + time '08:00') at time zone 'America/Chicago',
   (make_date(extract(year from current_date)::int - 1, 1, 17) + time '14:00') at time zone 'America/Chicago',
   'Cedar Hollow Park', '2200 Cedar Hollow Rd', 'Bring gloves. See you Jan 16!', true),
  ('dc000000-0000-0000-0000-0000000000e2', 'dc000000-0000-0000-0000-000000000001', 'Spring Plant Sale', 'dup-spring', 'published', 'volunteer',
   'America/Chicago', current_date + 20, current_date + 20, now() + interval '20 days', now() + interval '20 days 6 hours',
   null, '1 Garden Way', null, true),
  ('dc000000-0000-0000-0000-0000000000e3', 'dc000000-0000-0000-0000-000000000002', 'Other Fun Run', 'dup-other-run', 'published', 'volunteer',
   'America/Chicago', current_date + 20, current_date + 20, now() + interval '20 days', now() + interval '20 days 6 hours',
   null, '9 Track Rd', null, true),
  ('dc000000-0000-0000-0000-0000000000e4', 'dc000000-0000-0000-0000-000000000001', 'Advising Hours', 'dup-meeting', 'draft', 'meeting',
   'America/Chicago', current_date + 20, current_date + 20, now() + interval '20 days', now() + interval '20 days 6 hours',
   null, '1 School Rd', null, false);
insert into public.stations (id, event_id, name, instructions, sort_order, signup_kind) values
  ('dc000000-0000-0000-0000-0000000005a1', 'dc000000-0000-0000-0000-0000000000e1', 'Trail crew', 'Meet at the north lot', 1, 'shifts'),
  ('dc000000-0000-0000-0000-0000000005a2', 'dc000000-0000-0000-0000-0000000000e1', 'Litter pickup', null, 2, 'shifts'),
  ('dc000000-0000-0000-0000-0000000005a3', 'dc000000-0000-0000-0000-0000000000e1', 'Check-in table', null, 3, 'shifts'),
  ('dc000000-0000-0000-0000-0000000005a4', 'dc000000-0000-0000-0000-0000000000e1', 'Supplies', null, 4, 'items'),
  ('dc000000-0000-0000-0000-0000000005a5', 'dc000000-0000-0000-0000-0000000000e1', 'Greeters', null, 5, 'shifts'),
  ('dc000000-0000-0000-0000-0000000005b1', 'dc000000-0000-0000-0000-0000000000e2', 'Cashier', null, 1, 'shifts'),
  ('dc000000-0000-0000-0000-0000000005c1', 'dc000000-0000-0000-0000-0000000000e3', 'Water stop', null, 1, 'shifts');
insert into public.shifts (id, station_id, event_id, title, starts_at, ends_at, max_capacity) values
  ('dc000000-0000-0000-0000-0000000006a1', 'dc000000-0000-0000-0000-0000000005a1', 'dc000000-0000-0000-0000-0000000000e1', 'Morning',
   (make_date(extract(year from current_date)::int - 1, 1, 16) + time '09:00') at time zone 'America/Chicago',
   (make_date(extract(year from current_date)::int - 1, 1, 16) + time '11:00') at time zone 'America/Chicago', 6),
  ('dc000000-0000-0000-0000-0000000006a2', 'dc000000-0000-0000-0000-0000000005a2', 'dc000000-0000-0000-0000-0000000000e1', 'Afternoon',
   (make_date(extract(year from current_date)::int - 1, 1, 17) + time '11:00') at time zone 'America/Chicago',
   (make_date(extract(year from current_date)::int - 1, 1, 17) + time '14:00') at time zone 'America/Chicago', 5),
  ('dc000000-0000-0000-0000-0000000006a3', 'dc000000-0000-0000-0000-0000000005a3', 'dc000000-0000-0000-0000-0000000000e1', 'Morning',
   (make_date(extract(year from current_date)::int - 1, 1, 16) + time '07:30') at time zone 'America/Chicago',
   (make_date(extract(year from current_date)::int - 1, 1, 16) + time '10:00') at time zone 'America/Chicago', 2),
  ('dc000000-0000-0000-0000-0000000006a5', 'dc000000-0000-0000-0000-0000000005a5', 'dc000000-0000-0000-0000-0000000000e1', 'Morning',
   (make_date(extract(year from current_date)::int - 1, 1, 16) + time '08:00') at time zone 'America/Chicago',
   (make_date(extract(year from current_date)::int - 1, 1, 16) + time '09:00') at time zone 'America/Chicago', 2),
  ('dc000000-0000-0000-0000-0000000006b1', 'dc000000-0000-0000-0000-0000000005b1', 'dc000000-0000-0000-0000-0000000000e2', 'Morning',
   now() + interval '20 days', now() + interval '20 days 2 hours', 3),
  ('dc000000-0000-0000-0000-0000000006c1', 'dc000000-0000-0000-0000-0000000005c1', 'dc000000-0000-0000-0000-0000000000e3', 'Morning',
   now() + interval '20 days', now() + interval '20 days 2 hours', 3);
insert into public.station_items (id, station_id, event_id, name, needed) values
  ('dc000000-0000-0000-0000-0000000007a4', 'dc000000-0000-0000-0000-0000000005a4', 'dc000000-0000-0000-0000-0000000000e1', 'Work gloves', 3);
-- The team: a Coordinator of two jobs (not an account member), a Coordinator of one, and a Co-host of every event
-- (an account member) leading a job; a Co-host of one event and a Volunteer Lead; one invitation nobody accepted.
insert into public.event_staff (event_id, user_id, role) values
  ('dc000000-0000-0000-0000-0000000000e1', '000000dc-0000-0000-0000-000000000003', 'co_host'),
  ('dc000000-0000-0000-0000-0000000000e1', '000000dc-0000-0000-0000-000000000004', 'volunteer_director'),
  ('dc000000-0000-0000-0000-0000000000e1', '000000dc-0000-0000-0000-000000000005', 'section_lead'),
  ('dc000000-0000-0000-0000-0000000000e1', '000000dc-0000-0000-0000-000000000007', 'section_lead'),
  ('dc000000-0000-0000-0000-0000000000e2', '000000dc-0000-0000-0000-000000000003', 'co_host'),
  ('dc000000-0000-0000-0000-0000000000e2', '000000dc-0000-0000-0000-000000000004', 'volunteer_director'),
  ('dc000000-0000-0000-0000-0000000000e2', '000000dc-0000-0000-0000-000000000005', 'section_lead');
insert into public.station_leads (station_id, user_id) values
  ('dc000000-0000-0000-0000-0000000005a1', '000000dc-0000-0000-0000-000000000005'),
  ('dc000000-0000-0000-0000-0000000005a3', '000000dc-0000-0000-0000-000000000005'),
  ('dc000000-0000-0000-0000-0000000005a2', '000000dc-0000-0000-0000-000000000007'),
  ('dc000000-0000-0000-0000-0000000005a5', '000000dc-0000-0000-0000-000000000002'),
  ('dc000000-0000-0000-0000-0000000005b1', '000000dc-0000-0000-0000-000000000005');
insert into public.invitations (event_id, email, role, station_id, invited_by) values
  ('dc000000-0000-0000-0000-0000000000e1', 'dcpending@example.com', 'section_lead', 'dc000000-0000-0000-0000-0000000005a3',
   '000000dc-0000-0000-0000-000000000001');
-- Who signed up, what they did, and the rest that never comes over.
insert into public.volunteers (id, event_id, full_name, email, phone) values
  ('dc000000-0000-0000-0000-0000000008a1', 'dc000000-0000-0000-0000-0000000000e1', 'Vera Volunteer', 'dcvol@example.com', '+15125550188');
insert into public.volunteer_assignments (shift_id, volunteer_id, checked_in_at) values
  ('dc000000-0000-0000-0000-0000000006a1', 'dc000000-0000-0000-0000-0000000008a1', now() - interval '300 days');
update public.shifts set registered_count = 1 where id = 'dc000000-0000-0000-0000-0000000006a1';
insert into public.item_signups (item_id, event_id, volunteer_id) values
  ('dc000000-0000-0000-0000-0000000007a4', 'dc000000-0000-0000-0000-0000000000e1', 'dc000000-0000-0000-0000-0000000008a1');
update public.station_items set claimed_count = 1 where id = 'dc000000-0000-0000-0000-0000000007a4';
insert into public.announcements (event_id, sender_id, audiences, body)
values ('dc000000-0000-0000-0000-0000000000e1', '000000dc-0000-0000-0000-000000000001', '{volunteers}', 'Thanks, everyone');
insert into public.event_notification_recipients (event_id, kind, member_ids)
values ('dc000000-0000-0000-0000-0000000000e1', 'volunteer_digest', array['000000dc-0000-0000-0000-000000000001']::uuid[]);
insert into public.event_email_settings (event_id, replies, reply_to)
values ('dc000000-0000-0000-0000-0000000000e1', true, 'dcreplies@example.com');
insert into public.event_files (event_id, label, path, file_name, content_type, size_bytes, audiences, created_by)
values ('dc000000-0000-0000-0000-0000000000e1', 'Park map',
        'dc000000-0000-0000-0000-0000000000e1/0d0d0d0d-0000-0000-0000-000000000001-park-map.pdf', 'Park map.pdf',
        'application/pdf', 2048, '{public}', '000000dc-0000-0000-0000-000000000001');
insert into public.event_passes (organization_id, event_type, price_cents, source, event_id)
values ('dc000000-0000-0000-0000-000000000001', 'volunteer', 0, 'admin', 'dc000000-0000-0000-0000-0000000000e1');

-- Who may duplicate: never a stranger, a Co-host of one event, a Volunteer Lead, a Coordinator, another account's
-- host, or anyone signed out.
set role anon;
do $$
declare ok boolean := false;
begin
  begin
    perform public.duplicate_event('dc000000-0000-0000-0000-0000000000e1', current_date + 30, 'Copy', gen_random_uuid());
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'dup: anon can''t duplicate';
  ok := false;
  begin
    perform 1 from public.event_copies;
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'dup: anon can''t read where copies came from';
end $$;
reset role;
set role authenticated;
do $$
declare
  who  text;
  ok   boolean;
  ev   uuid;
begin
  foreach who in array array['000000dc-0000-0000-0000-000000000006:dcstranger@example.com',
                             '000000dc-0000-0000-0000-000000000003:dcone@example.com',
                             '000000dc-0000-0000-0000-000000000004:dcvl@example.com',
                             '000000dc-0000-0000-0000-000000000005:dccoord@example.com',
                             '000000dc-0000-0000-0000-000000000008:dcother@example.com'] loop
    perform set_config('request.jwt.claims', json_build_object('sub', split_part(who, ':', 1), 'email', split_part(who, ':', 2))::text, true);
    foreach ev in array array['dc000000-0000-0000-0000-0000000000e1', 'dc000000-0000-0000-0000-0000000000e2']::uuid[] loop
      ok := false;
      begin
        perform public.duplicate_event(ev, current_date + 30, 'Copy', gen_random_uuid());
      exception when insufficient_privilege then ok := true;
      end;
      assert ok, format('dup: %s can''t duplicate %s', split_part(who, ':', 2), ev);
    end loop;
  end loop;
  -- The Co-host of one event really is one (and can run that event), but can't create events.
  perform set_config('request.jwt.claims', '{"sub":"000000dc-0000-0000-0000-000000000003","email":"dcone@example.com"}', true);
  assert public.is_event_admin('dc000000-0000-0000-0000-0000000000e2'), 'dup: the Co-host of one event hosts it';
  -- The Account Host can't duplicate another account's event into theirs (or at all).
  perform set_config('request.jwt.claims', '{"sub":"000000dc-0000-0000-0000-000000000001","email":"dcowner@example.com"}', true);
  ok := false;
  begin
    perform public.duplicate_event('dc000000-0000-0000-0000-0000000000e3', current_date + 30, 'Copy', gen_random_uuid());
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'dup: another account''s event can''t be duplicated';
  assert not exists (select 1 from public.events where name = 'Copy'), 'dup: nothing was made by a refused duplicate';
end $$;

-- The Account Host duplicates last January's event to April next year (daylight saving time by then).
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000001","email":"dcowner@example.com"}';
do $$
declare
  ok  boolean;
  r   jsonb;
  r2  jsonb;
  c1  uuid;
  y   int := extract(year from current_date)::int;
  n   int := (select count(*) from public.events);
begin
  -- The rules on the day, the kind, and the name.
  ok := false;
  begin
    perform public.duplicate_event('dc000000-0000-0000-0000-0000000000e1', (now() at time zone 'America/Chicago')::date - 1, 'Copy', gen_random_uuid());
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'dup: a new first day in the past is refused';
  ok := false;
  begin
    perform public.duplicate_event('dc000000-0000-0000-0000-0000000000e4', current_date + 30, 'Copy', gen_random_uuid());
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'dup: only events with jobs are duplicated';
  ok := false;
  begin
    perform public.duplicate_event('dc000000-0000-0000-0000-0000000000e1', current_date + 30, '  ', gen_random_uuid());
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'dup: the name is needed';
  ok := false;
  begin
    perform public.duplicate_event('dc000000-0000-0000-0000-0000000000e1', current_date + 30, 'Copy', null);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'dup: a request id is needed';
  assert (select count(*) from public.events) = n, 'dup: nothing made by refused duplicates';

  r := public.duplicate_event('dc000000-0000-0000-0000-0000000000e1', make_date(y + 1, 4, 17), ' Spring Cleanup Day ',
                              'dc000000-0000-0000-0000-00000000aaa1');
  c1 := (r ->> 'event_id')::uuid;
  perform set_config('dup.c1', c1::text, false);
  assert not (r ->> 'existing')::boolean, 'dup: a new copy';
  -- A retry with the same request id (a double press, a dropped connection) returns the same copy.
  r2 := public.duplicate_event('dc000000-0000-0000-0000-0000000000e1', make_date(y + 1, 4, 24), 'Another name',
                               'dc000000-0000-0000-0000-00000000aaa1');
  assert (r2 ->> 'event_id')::uuid = c1 and (r2 ->> 'existing')::boolean, 'dup: the same request id returns the copy that exists';
  assert r2 -> 'summary' = r -> 'summary', 'dup: with the same summary';
  assert (select count(*) from public.events) = n + 1, 'dup: one copy, not two';

  -- A draft with sign-up closed on the source's account, a new slug, the name as typed, the same length.
  assert (select status = 'draft' and not volunteer_signup_open and not band_registration_open
                 and organization_id = 'dc000000-0000-0000-0000-000000000001' and name = 'Spring Cleanup Day'
                 and slug <> 'dup-winter' and slug like 'spring-cleanup-day-%'
                 and starts_on = make_date(y + 1, 4, 17) and ends_on = make_date(y + 1, 4, 18)
                 and venue_name = 'Cedar Hollow Park' and public_notes = 'Bring gloves. See you [new date]!'
                 and created_by = '000000dc-0000-0000-0000-000000000001'
            from public.events where id = c1), 'dup: a draft, sign-up closed, same account, new slug, same length';
  -- Same local clock time across daylight saving: 8:00 AM CST in January is 8:00 AM CDT in April.
  assert (select (window_start at time zone 'America/Chicago') = make_date(y + 1, 4, 17) + time '08:00'
             and (window_end at time zone 'America/Chicago') = make_date(y + 1, 4, 18) + time '14:00'
            from public.events where id = c1), 'dup: the hours keep their clock time';
  assert (select (sh.starts_at at time zone 'America/Chicago') = make_date(y + 1, 4, 17) + time '09:00'
             and (sh.ends_at at time zone 'America/Chicago') = make_date(y + 1, 4, 17) + time '11:00'
             and extract(hour from sh.starts_at at time zone 'UTC') = 14
            from public.shifts sh join public.stations st on st.id = sh.station_id
           where sh.event_id = c1 and st.name = 'Trail crew'), 'dup: a shift across daylight saving keeps its clock time (14:00 UTC, not 15:00)';
  assert (select (sh.starts_at at time zone 'America/Chicago') = make_date(y + 1, 4, 18) + time '11:00'
            from public.shifts sh join public.stations st on st.id = sh.station_id
           where sh.event_id = c1 and st.name = 'Litter pickup'), 'dup: a second-day shift moves to the second day';

  -- What comes over.
  assert (select count(*) from public.stations where event_id = c1) = 5, 'dup: every job';
  assert (select count(*) from public.shifts where event_id = c1) = 4, 'dup: every shift';
  assert (select max_capacity from public.shifts sh join public.stations st on st.id = sh.station_id where sh.event_id = c1 and st.name = 'Trail crew') = 6,
         'dup: with the same spots';
  assert (select count(*) from public.station_items where event_id = c1 and name = 'Work gloves' and needed = 3) = 1, 'dup: things to bring';
  assert (select instructions from public.stations where event_id = c1 and name = 'Trail crew') = 'Meet at the north lot', 'dup: instructions';
  assert (select count(*) from public.event_files where event_id = c1 and path like c1::text || '/%' and path like '%-park-map.pdf'
             and label = 'Park map') = 1, 'dup: the map, in the copy''s folder';
  assert (r -> 'files' -> 0 ->> 'from') = 'dc000000-0000-0000-0000-0000000000e1/0d0d0d0d-0000-0000-0000-000000000001-park-map.pdf',
         'dup: the answer names the file to copy';
  assert (r2 -> 'files' -> 0 ->> 'to') = (r -> 'files' -> 0 ->> 'to'), 'dup: and a retry names it again, from the rows';
  -- What's stored keeps counts and ids only: no names, addresses, or file names.
  assert (select position('@' in summary::text) = 0 and position('Park map' in summary::text) = 0 and position('park-map' in summary::text) = 0
                 and position('"name"' in summary::text) = 0
            from public.event_copies where event_id = c1), 'dup: the stored summary keeps no names, addresses, or file names';

  -- Never: anyone who signed up, what they did, or the rest.
  assert (select coalesce(sum(registered_count), 0) from public.shifts where event_id = c1) = 0, 'dup: shift counts are 0';
  assert (select coalesce(sum(claimed_count), 0) from public.station_items where event_id = c1) = 0, 'dup: things-to-bring counts are 0';
  assert not exists (select 1 from public.volunteers where event_id = c1), 'dup: no volunteers';
  assert not exists (select 1 from public.volunteer_assignments va join public.shifts sh on sh.id = va.shift_id where sh.event_id = c1), 'dup: no assignments';
  assert not exists (select 1 from public.item_signups where event_id = c1), 'dup: no item sign-ups';
  assert not exists (select 1 from public.event_staff where event_id = c1), 'dup: no Co-hosts of one event, Volunteer Leads, or Coordinators on the team';
  assert not exists (select 1 from public.announcements where event_id = c1), 'dup: no announcements';
  assert not exists (select 1 from public.event_notification_recipients where event_id = c1), 'dup: nobody notified';
  assert not exists (select 1 from public.event_email_settings where event_id = c1), 'dup: replies go to the default';
  assert not exists (select 1 from public.event_passes where event_id = c1), 'dup: no pass';
  assert not exists (select 1 from public.bands where event_id = c1), 'dup: no bands';
  assert (select count(*) from public.event_files where event_id = c1) = 1, 'dup: no files beyond the copied one';
  assert not exists (select 1 from public.event_saves where event_id = c1), 'dup: copying isn''t a save';
  -- Coordinators: the account member is on their job; the others are held invitations; the unaccepted one isn't copied.
  assert (select array_agg(user_id) from public.station_leads where event_id = c1) = array['000000dc-0000-0000-0000-000000000002']::uuid[],
         'dup: only the account member is copied onto a job';
  assert (select lead_user_id from public.stations where event_id = c1 and name = 'Greeters') = '000000dc-0000-0000-0000-000000000002',
         'dup: and leads it';
  assert not exists (select 1 from public.stations where event_id = c1 and name <> 'Greeters' and lead_user_id is not null),
         'dup: every other job has no lead';
  assert (select count(*) from public.invitations where event_id = c1) = 2, 'dup: two held invitations';
  assert not exists (select 1 from public.invitations where event_id = c1 and (not held_for_publish or token is not null or sent_at is not null)),
         'dup: held, with no token, never sent';
  assert (select cardinality(extra_station_ids) = 1 and copied_from_event_id = 'dc000000-0000-0000-0000-0000000000e1'
            from public.invitations where event_id = c1 and email = 'dccoord@example.com'), 'dup: one invitation for both of a Coordinator''s jobs';
  assert not exists (select 1 from public.invitations where event_id = c1 and email = 'dcpending@example.com'), 'dup: an invitation nobody accepted doesn''t come over';
  assert (r -> 'summary' ->> 'not_copied_invitations')::int = 1, 'dup: the summary counts it';
  assert position('dcpending' in (r -> 'summary')::text) = 0, 'dup: and keeps no address from the source''s invitations';
  -- Old dates typed into copied text are blanked to "[new date]" in the same transaction; times and other text stay.
  assert (select public_notes from public.events where id = c1) = 'Bring gloves. See you [new date]!', 'dup: an old date in the description is blanked';
  assert (select jsonb_array_length(public.copy_new_date_spots(c1))) = 1
     and public.copy_new_date_spots(c1) -> 0 ->> 'step' = 'details', 'dup: the step that holds the marker';
  assert (r -> 'summary' -> 'coordinators' ->> 'held')::int = 2 and jsonb_array_length(r -> 'coordinators' -> 'held') = 2
     and (r -> 'summary' -> 'coordinators' ->> 'added')::int = 1, 'dup: the summary counts Coordinators held and added';
  assert (select count(*) from public.event_copy_steps where event_id = c1 and opened_at is null) = 2, 'dup: two copied steps, not opened';
  assert (select source_event_id = 'dc000000-0000-0000-0000-0000000000e1' from public.event_copies where event_id = c1), 'dup: where it came from';
  -- The source didn't change.
  assert (select status = 'published' and volunteer_signup_open from public.events where id = 'dc000000-0000-0000-0000-0000000000e1'),
         'dup: the source is untouched';
  assert (select count(*) from public.volunteers where event_id = 'dc000000-0000-0000-0000-0000000000e1') = 1, 'dup: the source keeps its volunteers';
end $$;
-- Where a copy came from is never a column on events (anon reads every events column of a published event).
reset role;
do $$ begin
  assert not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'events'
                       and (column_name like '%copied%' or column_name like '%source%' or column_name like '%request%')),
         'dup: events has no copied-from column';
end $$;
-- A Co-host of every event can duplicate too; the same request id from someone else is their own copy.
set role authenticated;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000002","email":"dccohost@example.com"}';
do $$
declare r jsonb;
begin
  r := public.duplicate_event('dc000000-0000-0000-0000-0000000000e1', current_date + 60, 'Cohost Copy', 'dc000000-0000-0000-0000-00000000aaa1');
  assert (r ->> 'event_id')::uuid <> current_setting('dup.c1')::uuid and not (r ->> 'existing')::boolean,
         'dup: a Co-host of every event duplicates; a request id is per person';
  perform set_config('dup.cc', r ->> 'event_id', false);
end $$;

-- Before accepting, a copied Coordinator sees nothing of the copy, and their held invitation can't be accepted.
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000005","email":"dccoord@example.com"}';
do $$
declare
  c1 uuid := current_setting('dup.c1')::uuid;
  ok boolean := false;
begin
  assert not exists (select 1 from public.events where id = c1), 'dup: a copied Coordinator can''t see the copy';
  assert not exists (select 1 from public.stations where event_id = c1), 'dup: or its jobs';
  assert not exists (select 1 from public.shifts where event_id = c1), 'dup: or its shifts';
  assert not exists (select 1 from public.volunteers where event_id = c1), 'dup: or its volunteers';
  assert not exists (select 1 from public.invitations where event_id = c1), 'dup: or the invitations';
  assert not exists (select 1 from public.event_copies), 'dup: or where it came from';
  begin
    perform public.accept_invitation(null);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'dup: a held invitation can''t be accepted (it has no token)';
  assert not exists (select 1 from public.get_invitation(null)), 'dup: nor looked up';
  ok := false;
  begin
    perform public.copy_coordinators(c1);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'dup: a Coordinator can''t list the copy''s Coordinators';
  ok := false;
  begin
    perform public.prepare_invitation_email((select id from public.invitations where event_id = c1 limit 1));
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'dup: or send a held invitation';
end $$;
reset role;
do $$
declare
  c1 uuid := current_setting('dup.c1')::uuid;
  ok boolean := false;
begin
  -- Even if someone had the token of a held invitation, accepting refuses it.
  assert (select count(*) from public.invitations where event_id = c1 and token is null) = 2, 'dup: no token to have';
  begin
    update public.invitations set token = gen_random_uuid() where event_id = c1;
  exception when check_violation then ok := true;
  end;
  assert ok, 'dup: a held invitation can''t be given a token';
end $$;
-- The Volunteer Lead of the source can't send or manage the copy's invitations either.
set role authenticated;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000004","email":"dcvl@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.prepare_invitation_email((select id from public.invitations where event_id = current_setting('dup.c1')::uuid limit 1));
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'dup: a Volunteer Lead of the source can''t send a copy''s invitation';
  ok := false;
  begin
    perform public.mark_copy_step(current_setting('dup.c1')::uuid, 'details');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'dup: or mark its steps';
end $$;
-- Anon sees nothing of the draft copy.
reset role;
set role anon;
do $$ begin
  assert not exists (select 1 from public.events where id = current_setting('dup.c1')::uuid), 'dup: anon can''t read the copy';
  assert not exists (select 1 from public.stations where event_id = current_setting('dup.c1')::uuid), 'dup: or its jobs';
  assert not exists (select 1 from public.shifts where event_id = current_setting('dup.c1')::uuid), 'dup: or its shifts';
end $$;
reset role;

-- Held invitations hold no team spot. With a plan of 5 spots and 5 people on the team, the copy still works, the
-- Coordinator already on the team can be sent, and the other waits for a free spot.
select set_config('app.package_change', 'on', false);
update public.organizations set package = 'volunteer' where id = 'dc000000-0000-0000-0000-000000000001';
select set_config('app.package_change', 'off', false);
do $$ begin
  assert (select count(*) from public.org_team('dc000000-0000-0000-0000-000000000001')) = 5, 'dup: the team has 5 (held invitations don''t count)';
  assert not exists (select 1 from public.org_team('dc000000-0000-0000-0000-000000000001') t where t = 'dccoord2@example.com'),
         'dup: a held invitation isn''t on the team';
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000001","email":"dcowner@example.com"}';
do $$
declare
  c1    uuid := current_setting('dup.c1')::uuid;
  r     jsonb;
  ok    boolean := false;
  lu    uuid := (select id from public.invitations where event_id = current_setting('dup.c1')::uuid and email = 'dccoord2@example.com');
  co    uuid := (select id from public.invitations where event_id = current_setting('dup.c1')::uuid and email = 'dccoord@example.com');
begin
  assert ((public.team_spots('dc000000-0000-0000-0000-000000000001')) ->> 'used')::int = 5, 'dup: team spots don''t count held invitations';
  r := public.duplicate_event('dc000000-0000-0000-0000-0000000000e1', current_date + 90, 'Full Team Copy', gen_random_uuid());
  assert (select count(*) from public.invitations where event_id = (r ->> 'event_id')::uuid and held_for_publish) = 2,
         'dup: a full team never stops the copy, and its Coordinators are held';
  perform set_config('dup.c3', r ->> 'event_id', false);
  assert (select why_not like 'Your team is full%' and not can_send from public.copy_coordinators(c1) where invitation_id = lu),
         'dup: the list says who waits for a free spot';
  assert (select status = 'held' and can_send and why_not is null from public.copy_coordinators(c1) where invitation_id = co),
         'dup: someone already on the team can be sent';
  begin
    perform public.prepare_invitation_email(lu);
  exception when insufficient_privilege then ok := sqlerrm like 'Your team is full%';
  end;
  assert ok, 'dup: sending a held invitation needs a free spot';
  assert (select held_for_publish and token is null from public.invitations where id = lu), 'dup: and it stays held';
end $$;
reset role;
-- A plan without Coordinators: nobody can be sent.
select set_config('app.package_change', 'on', false);
update public.organizations set package = 'schedule' where id = 'dc000000-0000-0000-0000-000000000001';
select set_config('app.package_change', 'off', false);
set role authenticated;
do $$
declare ok boolean := false;
begin
  assert (select bool_and(not can_send and why_not like '%doesn''t include Volunteer Leads and Coordinators%')
            from public.copy_coordinators(current_setting('dup.c1')::uuid)), 'dup: the list says the plan doesn''t include Coordinators';
  begin
    perform public.prepare_invitation_email((select id from public.invitations where event_id = current_setting('dup.c1')::uuid and email = 'dccoord@example.com'));
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'dup: a plan without Coordinators can''t send one';
end $$;
reset role;
select set_config('app.package_change', 'on', false);
update public.organizations set package = 'event' where id = 'dc000000-0000-0000-0000-000000000001';
select set_config('app.package_change', 'off', false);

-- Send now: the hold clears, a token and 30 days start, and the invitation now holds a spot. If the email didn't
-- go out, it goes back to held.
set role authenticated;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000001","email":"dcowner@example.com"}';
do $$
declare
  co uuid := (select id from public.invitations where event_id = current_setting('dup.c1')::uuid and email = 'dccoord@example.com');
  lu uuid := (select id from public.invitations where event_id = current_setting('dup.c1')::uuid and email = 'dccoord2@example.com');
  d  record;
begin
  select * into d from public.prepare_invitation_email(lu);
  assert d.token is not null and d.expires_at between now() + interval '29 days' and now() + interval '31 days', 'dup: sending starts the 30 days';
  assert (select not held_for_publish and sent_at is not null from public.invitations where id = lu), 'dup: and clears the hold';
  assert ((public.team_spots('dc000000-0000-0000-0000-000000000001')) ->> 'used')::int = 6, 'dup: a sent invitation holds a spot';
  perform public.copy_invitation_not_sent(lu);
  assert (select held_for_publish and token is null and sent_at is null from public.invitations where id = lu),
         'dup: an email that didn''t go out puts it back to held';
  perform public.prepare_invitation_email(co);
  assert (select status from public.copy_coordinators(current_setting('dup.c1')::uuid) where invitation_id = co) = 'sent', 'dup: the ladder says sent';
end $$;
reset role;
update public.invitations set expires_at = now() - interval '1 minute', sent_at = now() - interval '31 days'
 where event_id = current_setting('dup.c1')::uuid and email = 'dccoord@example.com';
set role authenticated;
do $$
declare
  c1 uuid := current_setting('dup.c1')::uuid;
  co uuid := (select id from public.invitations where event_id = current_setting('dup.c1')::uuid and email = 'dccoord@example.com');
  lu uuid := (select id from public.invitations where event_id = current_setting('dup.c1')::uuid and email = 'dccoord2@example.com');
  ok boolean := false;
  rid uuid;
begin
  assert (select status = 'expired' and can_send from public.copy_coordinators(c1) where invitation_id = co), 'dup: the ladder says expired, and it can be sent again';
  perform public.prepare_invitation_email(co);
  -- The email didn't go out: back to expired (it was emailed once), never "Not emailed yet".
  perform public.copy_invitation_not_sent(co, true);
  assert (select status from public.copy_coordinators(c1) where invitation_id = co) = 'expired', 'dup: a failed re-send of an expired invitation stays expired';
  reset role;
  update public.invitations set sent_at = now() - interval '31 days' where id = co;
  set role authenticated;
  perform public.prepare_invitation_email(co);
  assert (select status from public.copy_coordinators(c1) where invitation_id = co) = 'sent', 'dup: sent again';
  -- Remove a held Coordinator, then Undo; a sent one is cancelled instead.
  begin
    perform public.remove_copy_invitation(co);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'dup: a sent invitation isn''t removed here (Cancel invitation)';
  rid := public.remove_copy_invitation(lu);
  assert not exists (select 1 from public.invitations where id = lu), 'dup: removed';
  perform set_config('dup.rid', rid::text, false);
end $$;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000002","email":"dccohost@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.undo_remove_copy_invitation(current_setting('dup.rid')::uuid);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'dup: only the person who removed them can undo it';
end $$;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000001","email":"dcowner@example.com"}';
do $$
declare lu uuid;
begin
  lu := public.undo_remove_copy_invitation(current_setting('dup.rid')::uuid);
  assert (select held_for_publish and token is null and email = 'dccoord2@example.com' from public.invitations where id = lu), 'dup: Undo puts them back, held';
  -- No name lookup across accounts: an address shows a name only once they accept, or when they're already on
  -- this account's team.
  perform public.fix_copy_invitation_email(lu, 'dcstranger@example.com');
  assert (select name = 'dcstranger@example.com' from public.copy_coordinators(current_setting('dup.c1')::uuid) where invitation_id = lu),
         'dup: changing the address to a stranger''s shows the address, not their name';
  perform public.fix_copy_invitation_email(lu, 'dcother@example.com');
  assert (select name = 'dcother@example.com' from public.copy_coordinators(current_setting('dup.c1')::uuid) where invitation_id = lu),
         'dup: or another account''s Account Host''s name';
  assert position('Otto' in public.copy_publish_check(current_setting('dup.c1')::uuid)::text) = 0, 'dup: the publish check doesn''t name them either';
  perform public.fix_copy_invitation_email(lu, 'dcvl@example.com');
  assert (select name = 'Vic Lead' from public.copy_coordinators(current_setting('dup.c1')::uuid) where invitation_id = lu),
         'dup: someone already on this account''s team shows by name';
  perform public.fix_copy_invitation_email(lu, 'lu.litter@example.com');
  assert (select email = 'lu.litter@example.com' from public.invitations where id = lu), 'dup: Fix the address on a held invitation';
end $$;
-- A Volunteer Lead can't delete a held invitation (only the event's hosts send or remove one).
reset role;
insert into public.event_staff (event_id, user_id, role) values (current_setting('dup.c1')::uuid, '000000dc-0000-0000-0000-000000000004', 'volunteer_director');
select set_config('dup.heldn', (select count(*)::text from public.invitations where event_id = current_setting('dup.c1')::uuid and held_for_publish), false);
set role authenticated;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000004","email":"dcvl@example.com"}';
delete from public.invitations where event_id = current_setting('dup.c1')::uuid and held_for_publish;
reset role;
do $$ begin
  assert current_setting('dup.heldn')::int > 0
     and (select count(*) from public.invitations where event_id = current_setting('dup.c1')::uuid and held_for_publish) = current_setting('dup.heldn')::int,
         'dup: a Volunteer Lead can''t delete a held invitation';
end $$;
delete from public.event_staff where event_id = current_setting('dup.c1')::uuid and user_id = '000000dc-0000-0000-0000-000000000004';
set role authenticated;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000001","email":"dcowner@example.com"}';
do $$ begin
end $$;
-- Deleting a job deletes its held invitation (a Coordinator of two jobs keeps the other).
reset role;
do $$
declare
  c3 uuid := current_setting('dup.c3')::uuid;
begin
  delete from public.stations where event_id = c3 and name = 'Litter pickup';
  assert not exists (select 1 from public.invitations where event_id = c3 and email = 'dccoord2@example.com'), 'dup: a held invitation goes with its job';
  delete from public.stations where event_id = c3 and name = 'Trail crew';
  assert (select station_id = (select id from public.stations where event_id = c3 and name = 'Check-in table') and cardinality(extra_station_ids) = 0
            from public.invitations where event_id = c3 and email = 'dccoord@example.com'), 'dup: a Coordinator of two jobs keeps the other';
end $$;

-- The copied steps: opening one checks it off; strangers can't.
set role authenticated;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000006","email":"dcstranger@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.copy_publish_check(current_setting('dup.c1')::uuid);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'dup: a stranger can''t read the publish check';
  assert not exists (select 1 from public.event_copy_steps), 'dup: or the copied steps';
  ok := false;
  begin
    perform public.copy_new_date_spots(current_setting('dup.c1')::uuid);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'dup: or where "[new date]" is';
end $$;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000001","email":"dcowner@example.com"}';
do $$
declare
  c1 uuid := current_setting('dup.c1')::uuid;
  pc jsonb;
begin
  perform public.mark_copy_step(c1, 'details');
  pc := public.copy_publish_check(c1);
  assert (pc -> 'steps' -> 0 ->> 'step') = 'details' and (pc -> 'steps' -> 0 ->> 'opened')::boolean, 'dup: opening a copied step checks it off';
  assert not (pc -> 'steps' -> 1 ->> 'opened')::boolean, 'dup: the other copied step isn''t opened';
  assert not (pc -> 'steps' -> 0 ? 'confirmed'), 'dup: no separate "looks right"';
  assert (pc -> 'new_dates' -> 0 ->> 'step') = 'details' and (pc -> 'new_dates' -> 0 ->> 'count')::int = 1, 'dup: the "[new date]" spots';
  assert jsonb_array_length(pc -> 'invitations') = 2, 'dup: who can be emailed';
  assert public.copy_publish_check('dc000000-0000-0000-0000-0000000000e2') is null, 'dup: nothing for an event that wasn''t duplicated';
end $$;

-- Publishing the copy still needs a plan.
reset role;
update public.events set public_notes = 'Bring gloves.' where id = current_setting('dup.c3')::uuid;  -- its "[new date]" filled in
update public.organizations set subscription_status = 'none' where id = 'dc000000-0000-0000-0000-000000000001';
set role authenticated;
do $$
declare ok boolean := false;
begin
  begin
    update public.events set status = 'published' where id = current_setting('dup.c3')::uuid;
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'dup: publishing a copy hits the plan gate';
  assert (select status = 'draft' from public.events where id = current_setting('dup.c3')::uuid), 'dup: and it stays a draft';
end $$;
reset role;
update public.organizations set subscription_status = 'comped' where id = 'dc000000-0000-0000-0000-000000000001';

-- A copy for today, published, its Coordinator emailed and accepted: they see only their job's volunteers, with
-- phone numbers on the copy's event days only (the April copy's are hidden until then).
set role authenticated;
do $$
declare
  r  jsonb;
  c2 uuid;
begin
  r := public.duplicate_event('dc000000-0000-0000-0000-0000000000e1', (now() at time zone 'America/Chicago')::date, 'Cleanup Today', gen_random_uuid());
  c2 := (r ->> 'event_id')::uuid;
  perform set_config('dup.c2', c2::text, false);
  -- Publishing waits until every "[new date]" is filled in (whichever button, or the API).
  begin
    update public.events set status = 'published', volunteer_signup_open = true where id = c2;
    assert false, 'dup: a copy with "[new date]" left can''t be published';
  exception when sqlstate 'P0001' then
    assert sqlerrm like 'Add the new date first.%Details (1 place)%', 'dup: the reason names the step and how many: ' || sqlerrm;
  end;
  assert (select status = 'draft' from public.events where id = c2), 'dup: it stays a draft';
  update public.events set public_notes = 'Bring gloves. See you today!' where id = c2;
  update public.events set status = 'published', volunteer_signup_open = true where id = c2;
  assert (select first_published_at is not null from public.event_copies where event_id = c2), 'dup: the first publish is remembered';
  perform public.prepare_invitation_email((select id from public.invitations where event_id = c2 and email = 'dccoord@example.com'));
end $$;
reset role;
select set_config('dup.c2tok', (select token::text from public.invitations where event_id = current_setting('dup.c2')::uuid and email = 'dccoord@example.com'), false);
select set_config('dup.c1tok', (select token::text from public.invitations where event_id = current_setting('dup.c1')::uuid and email = 'dccoord@example.com'), false);
insert into public.volunteers (id, event_id, full_name, email, phone) values
  ('dc000000-0000-0000-0000-0000000008c1', current_setting('dup.c2')::uuid, 'Tia Trail', 'dctia@example.com', '+15125550191'),
  ('dc000000-0000-0000-0000-0000000008c2', current_setting('dup.c2')::uuid, 'Lars Litter', 'dclars@example.com', '+15125550192'),
  ('dc000000-0000-0000-0000-0000000008c3', current_setting('dup.c1')::uuid, 'Ana April', 'dcana@example.com', '+15125550193');
insert into public.volunteer_assignments (shift_id, volunteer_id)
select sh.id, 'dc000000-0000-0000-0000-0000000008c1' from public.shifts sh join public.stations st on st.id = sh.station_id
 where sh.event_id = current_setting('dup.c2')::uuid and st.name = 'Trail crew';
insert into public.volunteer_assignments (shift_id, volunteer_id)
select sh.id, 'dc000000-0000-0000-0000-0000000008c2' from public.shifts sh join public.stations st on st.id = sh.station_id
 where sh.event_id = current_setting('dup.c2')::uuid and st.name = 'Litter pickup';
insert into public.volunteer_assignments (shift_id, volunteer_id)
select sh.id, 'dc000000-0000-0000-0000-0000000008c3' from public.shifts sh join public.stations st on st.id = sh.station_id
 where sh.event_id = current_setting('dup.c1')::uuid and st.name = 'Trail crew';
set role authenticated;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000005","email":"dccoord@example.com"}';
do $$
declare
  c1 uuid := current_setting('dup.c1')::uuid;
  c2 uuid := current_setting('dup.c2')::uuid;
  r  record;
  ok boolean := false;
begin
  assert public.accept_invitation(current_setting('dup.c2tok')::uuid) = c2, 'dup: the sent invitation is accepted';
  assert (select count(*) from public.station_leads where event_id = c2 and user_id = auth.uid()) = 2, 'dup: for both of their jobs';
  select * into r from public.station_roster((select id from public.stations where event_id = c2 and name = 'Trail crew'));
  assert r.volunteer_name = 'Tia Trail' and r.phone = '+15125550191' and not r.contact_locked, 'dup: their job''s volunteers, with phone numbers on the event day';
  begin
    perform public.station_roster((select id from public.stations where event_id = c2 and name = 'Litter pickup'));
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'dup: not another job''s volunteers';
  assert not exists (select 1 from public.volunteers where event_id = c2), 'dup: no direct read of the volunteers';
  -- Accepted early on the April copy (a draft): the volunteer's phone number waits for the event days.
  assert public.accept_invitation(current_setting('dup.c1tok')::uuid) = c1, 'dup: Send now can be accepted before publishing';
  select * into r from public.station_roster((select id from public.stations where event_id = c1 and name = 'Trail crew'));
  assert r.volunteer_name = 'Ana April' and r.phone is null and r.contact_locked, 'dup: phone numbers only on the copy''s event days';
  assert not exists (select 1 from public.event_copies), 'dup: a Coordinator doesn''t read where a copy came from';
end $$;

-- Delete and start over: only whoever made the copy, never published, nothing on it.
reset role;
delete from public.volunteers where id = 'dc000000-0000-0000-0000-0000000008c3';
set role authenticated;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000001","email":"dcowner@example.com"}';
do $$
declare
  ok  boolean;
  r   jsonb;
  c4  uuid;
  tok uuid;
begin
  -- Another admin's copy (the Account Host included) isn't theirs to discard here.
  ok := false;
  begin
    perform public.discard_event_copy(current_setting('dup.cc')::uuid);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'dup: only the person who made the copy discards it';
  -- Published (even if unpublished again).
  update public.events set status = 'draft', volunteer_signup_open = false where id = current_setting('dup.c2')::uuid;
  ok := false;
  begin
    perform public.discard_event_copy(current_setting('dup.c2')::uuid);
  exception when sqlstate 'P0001' then ok := sqlerrm like '%published%';
  end;
  assert ok, 'dup: never a copy that was published';
  -- Someone accepted.
  ok := false;
  begin
    perform public.discard_event_copy(current_setting('dup.c1')::uuid);
  exception when sqlstate 'P0001' then ok := sqlerrm like 'Coco Ordinator has accepted%';
  end;
  assert ok, 'dup: never once someone accepted (and it says who)';
  -- A volunteer signed up.
  r := public.duplicate_event('dc000000-0000-0000-0000-0000000000e1', current_date + 120, 'Discard Me', gen_random_uuid());
  c4 := (r ->> 'event_id')::uuid;
  perform set_config('dup.c4', c4::text, false);
  perform public.prepare_invitation_email((select id from public.invitations where event_id = c4 and email = 'dccoord@example.com'));
end $$;
reset role;
select set_config('dup.c4tok', (select token::text from public.invitations where event_id = current_setting('dup.c4')::uuid and email = 'dccoord@example.com'), false);
insert into public.volunteers (id, event_id, full_name, email) values
  ('dc000000-0000-0000-0000-0000000008d1', current_setting('dup.c4')::uuid, 'Early Bird', 'dcearly@example.com');
set role authenticated;
do $$
declare ok boolean := false;
begin
  begin
    perform public.discard_event_copy(current_setting('dup.c4')::uuid);
  exception when sqlstate 'P0001' then ok := sqlerrm like 'People have signed up%';
  end;
  assert ok, 'dup: never once people signed up';
end $$;
reset role;
delete from public.volunteers where id = 'dc000000-0000-0000-0000-0000000008d1';
set role authenticated;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000005","email":"dccoord@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.discard_event_copy(current_setting('dup.c4')::uuid);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'dup: a Coordinator can''t discard a copy';
end $$;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000001","email":"dcowner@example.com"}';
do $$
declare r jsonb;
begin
  assert public.copy_discard_blocker(current_setting('dup.c4')::uuid) is null, 'dup: nothing on it, so it can be discarded';
  r := public.discard_event_copy(current_setting('dup.c4')::uuid);
  assert (r -> 'paths' ->> 0) like current_setting('dup.c4') || '/%', 'dup: the stored files to remove';
  assert not exists (select 1 from public.events where id = current_setting('dup.c4')::uuid), 'dup: the copy is gone';
end $$;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000005","email":"dccoord@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.accept_invitation(current_setting('dup.c4tok')::uuid);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'dup: a sent-but-unaccepted invitation stops working with the discarded copy';
end $$;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000002","email":"dccohost@example.com"}';
do $$ begin
  perform public.discard_event_copy(current_setting('dup.cc')::uuid);
  assert not exists (select 1 from public.events where id = current_setting('dup.cc')::uuid), 'dup: a Co-host of every event discards their own copy';
end $$;
reset role;

-- A band contest with bands, a performance schedule, and registration dates: none of the bands or schedule come
-- over; registration setup does, with its dates moved (or left blank when that's in the past).
insert into public.events (id, organization_id, name, slug, status, event_type, timezone, starts_on, ends_on, window_start, window_end,
                           venue_address, classifications, director_info, band_registration_deadline, band_registration_opens_on,
                           band_registration_open)
values ('dc000000-0000-0000-0000-0000000000f1', 'dc000000-0000-0000-0000-000000000001', 'Pecan Valley Contest', 'dup-pecan', 'draft',
        'band_contest', 'America/Chicago', current_date + 40, current_date + 40, now() + interval '40 days', now() + interval '40 days 8 hours',
        '1 Stadium Rd', array['1A', '2A'], 'Fee: $150 per band, due ' || to_char(current_date + 30, 'Mon FMDD'), current_date + 30, current_date + 5, false);
insert into public.event_director_contacts (event_id, name, email) values ('dc000000-0000-0000-0000-0000000000f1', 'Dina Owner', 'dcowner@example.com');
set role authenticated;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000001","email":"dcowner@example.com"}';
do $$
declare
  r  jsonb;
  b  uuid;
  b2 uuid;
begin
  r := public.duplicate_event('dc000000-0000-0000-0000-0000000000f1', current_date + 47, 'Pecan Valley Contest 2', gen_random_uuid());
  b := (r ->> 'event_id')::uuid;
  assert (select classifications = array['1A', '2A'] and director_info = 'Fee: $150 per band, due [new date]'
                 and band_registration_deadline = current_date + 37 and band_registration_opens_on = current_date + 12
                 and not band_registration_open and status = 'draft'
            from public.events where id = b), 'dup: a contest''s registration setup comes over, dates moved a week';
  assert exists (select 1 from public.event_director_contacts where event_id = b and name = 'Dina Owner'), 'dup: with the contact for directors';
  assert (select array_agg(step order by step) from public.event_copy_steps where event_id = b) = array['details', 'registration'],
         'dup: a contest''s copied steps';
  -- Moved back toward today, the opening day would be in the past: left blank, and the summary says so.
  r := public.duplicate_event('dc000000-0000-0000-0000-0000000000f1', current_date + 33, 'Pecan Valley Early', gen_random_uuid());
  b2 := (r ->> 'event_id')::uuid;
  assert (select band_registration_opens_on is null and band_registration_deadline = current_date + 23 from public.events where id = b2),
         'dup: a registration date in the past is left blank';
  assert (r -> 'summary' -> 'registration' ->> 'opens_on_left_blank')::boolean, 'dup: and the summary says so';
end $$;
reset role;
-- The pf-boosters contest with bands, schedule, volunteers, and Coordinators: none of them come over.
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$
declare
  r jsonb;
  b uuid;
begin
  assert exists (select 1 from public.bands where event_id = '10000000-0000-0000-0000-00000000000a'), 'dup: the source has bands';
  r := public.duplicate_event('10000000-0000-0000-0000-00000000000a', current_date + 400, 'Future Classic Next Year', gen_random_uuid());
  b := (r ->> 'event_id')::uuid;
  assert not exists (select 1 from public.bands where event_id = b), 'dup: no bands';
  assert not exists (select 1 from public.performance_slots where event_id = b), 'dup: no performance schedule';
  assert not exists (select 1 from public.finals_slots where event_id = b), 'dup: no finals';
  assert not exists (select 1 from public.band_invitations where event_id = b), 'dup: no invitations to bands';
  assert not exists (select 1 from public.volunteers where event_id = b), 'dup: no volunteers';
  assert not exists (select 1 from public.event_staff where event_id = b), 'dup: no team';
  assert not exists (select 1 from public.announcements where event_id = b), 'dup: no announcements';
  assert not exists (select 1 from public.invitations where event_id = b and not held_for_publish), 'dup: only held invitations';
  assert (select count(*) from public.stations where event_id = b) = (select count(*) from public.stations where event_id = '10000000-0000-0000-0000-00000000000a'),
         'dup: every job';
  perform set_config('dup.fc', b::text, false);
end $$;
reset role;

-- A Co-host of one event is told whether their event could be published again (Event settings' Publishing card);
-- the event's Volunteer Lead still isn't.
set role authenticated;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000003"}';
do $$ begin
  assert public.org_can_publish('dc000000-0000-0000-0000-0000000000e2') is distinct from 'That event wasn''t found.',
         'a Co-host of one event gets their event''s publishing reason';
end $$;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000004"}';
do $$ begin
  assert public.org_can_publish('dc000000-0000-0000-0000-0000000000e2') = 'That event wasn''t found.',
         'a Volunteer Lead doesn''t get the account''s publishing reasons';
end $$;
reset role;

-- dup: blank. Old dates typed into copied text become "[new date]": the same cases as src/lib/old-dates.test.ts
-- (keep the two in step). A copy on Sat-Sun, Nov 6-7, 2027.
do $$
declare k date[] := array['2027-11-06', '2027-11-07']::date[];
begin
  assert public.copy_blank_dates('Arrive by 7:45 on Nov 7. See you Saturday, Nov 7!', k) = 'Arrive by 7:45 on Nov 7. See you [new date]!',
         'dup: blank: a time stays; a date with the wrong weekday goes';
  assert public.copy_blank_dates('Forms due 11/1/26 or 10/30. Bring 1/2 gallon. Room 13/40.', k)
         = 'Forms due [new date] or [new date]. Bring 1/2 gallon. Room 13/40.', 'dup: blank: numbers, not fractions or non-dates';
  assert public.copy_blank_dates('Through November 22nd, 2026 and Nov. 21-22. The 2026 shirts.', k)
         = 'Through [new date] and [new date]. The 2026 shirts.', 'dup: blank: long months, ranges; a year alone stays';
  assert public.copy_blank_dates('May 3rd; march on; Dec 1–2', k) = '[new date]; march on; [new date]', 'dup: blank: words that aren''t dates stay';
  assert public.copy_blank_dates('See you Nov 7 2027 and Sunday, Nov 7 and Sat Nov 6', k) = 'See you Nov 7 2027 and Sunday, Nov 7 and Sat Nov 6',
         'dup: blank: the copy''s own days stay';
  assert public.copy_blank_dates('Monitor 11/7 maybe. Sat 11/14.', k) = 'Monitor 11/7 maybe. [new date].', 'dup: blank: a weekday with a number';
  assert public.copy_blank_dates('Nov 7, 2026', k) = '[new date]', 'dup: blank: the right day in another year is old';
  assert public.copy_blank_dates(null, k) is null and public.copy_marker_count('a [new date] b [new date]') = 2, 'dup: blank: counts';
end $$;

-- dup: blank, more. Grades, scores, words, names, and links stay; more ways of writing a date are caught (the same
-- cases as src/lib/old-dates.test.ts).
do $$
declare k date[] := array['2027-11-06', '2027-11-07']::date[];
begin
  assert public.copy_blank_dates('Grades 4/5 and 6/7/8 meet at 9. Grade 3/4 too.', k) = 'Grades 4/5 and 6/7/8 meet at 9. Grade 3/4 too.', 'dup: blank: grades stay';
  assert public.copy_blank_dates('Scored 10/10 and 9/10 last year', k) = 'Scored 10/10 and 9/10 last year', 'dup: blank: scores stay';
  assert public.copy_blank_dates('We march 8 to 5. You may 2 shifts.', k) = 'We march 8 to 5. You may 2 shifts.', 'dup: blank: lowercase march and may stay';
  assert public.copy_blank_dates('Ask Jan 2 hours before', k) = 'Ask Jan 2 hours before', 'dup: blank: a name before a count stays';
  assert public.copy_blank_dates('See https://example.org/2026/11/1 or [Nov 1 map](https://x.org/nov-1) or www.site.com/11/1 or parks.org/11/1', k)
         = 'See https://example.org/2026/11/1 or [Nov 1 map](https://x.org/nov-1) or www.site.com/11/1 or parks.org/11/1', 'dup: blank: links stay';
  assert public.copy_blank_dates('Nov 1 at https://x.org/a and Nov 2', k) = '[new date] at https://x.org/a and [new date]', 'dup: blank: around a link';
  assert public.copy_blank_dates('On 8 November, the 8th of November, 2026-11-08, 11-8-2026, and Saturday the 8th.', k)
         = 'On [new date], [new date], [new date], [new date], and [new date].', 'dup: blank: day first, ISO, dashes, and "Saturday the 8th"';
  assert public.copy_blank_dates('Saturday the 6th, Sunday 7 November 2027, 2027-11-07', k) = 'Saturday the 6th, Sunday 7 November 2027, 2027-11-07',
         'dup: blank: the copy''s own days stay, written any way';
  assert public.copy_blank_dates('Sunday the 6th', k) = '[new date]', 'dup: blank: the 6th is a Saturday';
  assert public.copy_blank_dates('Ages 5/6 and Age 7/8. Sizes 10/12, Table 11/12, Room 3/4, Rooms 1/2, #2/3.', k)
         = 'Ages 5/6 and Age 7/8. Sizes 10/12, Table 11/12, Room 3/4, Rooms 1/2, #2/3.', 'dup: blank: a number after ages, sizes, tables, rooms, or # stays';
  assert public.copy_blank_dates('Grade 3 March. Play 1 March, 1 Chorale. 2 Overture and 1 March.', k)
         = 'Grade 3 March. Play 1 March, 1 Chorale. 2 Overture and 1 March.', 'dup: blank: a March after a grade or a count stays';
  assert public.copy_blank_dates('Due 1 March, then 3 March 2026 and the 1st March.', k) = 'Due [new date], then [new date] and [new date].',
         'dup: blank: a March that is a date still goes';
  assert public.copy_blank_dates('Pick up 11/2 at Room 3.', k) = 'Pick up [new date] at Room 3.', 'dup: blank: a date before a room still goes';
end $$;

-- dup: places. An old-style job's Location is a place (the job form shows its box while it holds one); a map's name
-- is counted under Maps and documents; text that "[new date]" would push past its limit comes over whole and is
-- listed as a place to change by hand, never failing the copy.
insert into public.events (id, organization_id, name, slug, status, event_type, timezone, starts_on, ends_on, window_start, window_end,
                           venue_address, classifications, director_info)
values
  ('dc000000-0000-0000-0000-0000000000e8', 'dc000000-0000-0000-0000-000000000001', 'Leaf Day', 'dup-leaf', 'published', 'volunteer',
   'America/Chicago', current_date - 300, current_date - 300, now() - interval '300 days', now() - interval '299 days 18 hours',
   '1 Leaf Ln', '{}', null),
  ('dc000000-0000-0000-0000-0000000000e7', 'dc000000-0000-0000-0000-000000000001', 'Fall Classic', 'dup-classic', 'published', 'band_contest',
   'America/Chicago', current_date - 300, current_date - 300, now() - interval '300 days', now() - interval '299 days 18 hours',
   '1 Band Way', array['1A'], repeat('a', 2950) || ' Due 11/2, 11/3, 11/4, 11/5, 11/6.');
insert into public.stations (id, event_id, name, location, sort_order, signup_kind) values
  ('dc000000-0000-0000-0000-0000000005e8', 'dc000000-0000-0000-0000-0000000000e8', 'Raking', 'Lot B (11/2 only)', 1, 'shifts');
insert into public.event_files (id, event_id, label, path, file_name, content_type, size_bytes, audiences, created_by)
values
  ('dc000000-0000-0000-0000-0000000009e1', 'dc000000-0000-0000-0000-0000000000e8', 'Park map 11/2',
   'dc000000-0000-0000-0000-0000000000e8/0d0d0d0d-0000-0000-0000-000000000002-map.png', 'map.png', 'image/png', 10, '{public}', '000000dc-0000-0000-0000-000000000001'),
  ('dc000000-0000-0000-0000-0000000009e2', 'dc000000-0000-0000-0000-0000000000e8', repeat('b', 112) || ' 11/2',
   'dc000000-0000-0000-0000-0000000000e8/0d0d0d0d-0000-0000-0000-000000000003-rules.pdf', 'rules.pdf', 'application/pdf', 10, '{public}', '000000dc-0000-0000-0000-000000000001');
set role authenticated;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000001","email":"dcowner@example.com"}';
do $$
declare r jsonb; c uuid; b uuid; sp jsonb; ok boolean := false;
begin
  r := public.duplicate_event('dc000000-0000-0000-0000-0000000000e8', current_date + 60, 'Leaf Day again', gen_random_uuid());
  c := (r ->> 'event_id')::uuid;
  sp := public.copy_new_date_spots(c);
  assert (select location from public.stations where event_id = c) = 'Lot B ([new date] only)', 'dup: an old-style job''s Location is marked';
  assert exists (select 1 from jsonb_array_elements(sp) x where x ->> 'what' = 'location' and x ->> 'step' = 'jobs' and (x ->> 'count')::int = 1),
         'dup: and it''s a place of its own (its box shows while it holds one)';
  assert exists (select 1 from jsonb_array_elements(sp) x where x ->> 'what' = 'file' and x ->> 'step' = 'files' and x ->> 'detail' = 'Park map [new date]'),
         'dup: a map''s name is counted under Maps and documents';
  assert (select label from public.event_files where event_id = c and file_name = 'rules.pdf') = repeat('b', 112) || ' 11/2',
         'dup: a name "[new date]" would push past 120 characters comes over whole, never cut';
  assert exists (select 1 from jsonb_array_elements(sp) x where x ->> 'what' = 'document' and (x ->> 'unmarked')::boolean),
         'dup: and is listed as a place to change by hand';
  begin
    update public.events set status = 'published' where id = c;
  exception when sqlstate 'P0001' then
    ok := sqlerrm like '%Maps and documents (2 places)%Jobs and shifts (1 place)%';
  end;
  assert ok, 'dup: the publish block names Maps and documents, in places';
  update public.event_files set label = 'Rules' where event_id = c and file_name = 'rules.pdf';
  assert not exists (select 1 from jsonb_array_elements(public.copy_new_date_spots(c)) x where x ->> 'what' = 'document'),
         'dup: once it''s changed, it isn''t a place any more';

  -- Information for directors near its 3,000-character limit, with several dates: the copy is made, nothing is cut.
  r := public.duplicate_event('dc000000-0000-0000-0000-0000000000e7', current_date + 60, 'Fall Classic again', gen_random_uuid());
  b := (r ->> 'event_id')::uuid;
  assert (select director_info from public.events where id = b) = (select director_info from public.events where id = 'dc000000-0000-0000-0000-0000000000e7'),
         'dup: long information for directors comes over whole when the markers wouldn''t fit';
  assert exists (select 1 from jsonb_array_elements(public.copy_new_date_spots(b)) x
                  where x ->> 'what' = 'director-info' and x ->> 'step' = 'registration' and (x ->> 'unmarked')::boolean),
         'dup: and is a place to change its dates by hand';
  update public.events set director_info = 'Due [new date].' where id = b;
  assert exists (select 1 from jsonb_array_elements(public.copy_new_date_spots(b)) x where x ->> 'what' = 'director-info' and not (x ->> 'unmarked')::boolean),
         'dup: a changed field counts its markers again';
end $$;

-- dup: privacy. A removed Coordinator's address is gone once Undo can't bring it back (cleared on read and daily);
-- a Co-host of only the copy sees names only for this event's team; a send that never went out reads as not emailed.
do $$
declare r jsonb; c uuid; inv uuid; rid uuid;
begin
  r := public.duplicate_event('dc000000-0000-0000-0000-0000000000e1', current_date + 90, 'Privacy copy', gen_random_uuid());
  c := (r ->> 'event_id')::uuid;
  perform set_config('dup.cp', c::text, false);
  assert public.copy_invitation_is_held(c, 'DCcoord@example.com'), 'dup: inviting a held address is told it''s waiting for this copy';
  select invitation_id into inv from public.copy_coordinators(c) where email = 'dccoord2@example.com';
  rid := public.remove_copy_invitation(inv);
  assert 'dccoord2@example.com' in (select * from public.copy_recent_removals(c)), 'dup: while Undo works, they aren''t offered again';
  perform set_config('dup.rid', rid::text, false);
end $$;
reset role;
update public.copy_invitation_removals set removed_at = now() - interval '11 minutes' where id = current_setting('dup.rid')::uuid;
do $$ begin
  assert public.purge_copy_invitation_removals() = 1, 'dup: the daily clean-up removes it';
  assert not exists (select 1 from public.copy_invitation_removals where invitation::text like '%dccoord2%'), 'dup: the removed address is gone';
end $$;
insert into public.event_staff (event_id, user_id, role) values (current_setting('dup.cp')::uuid, '000000dc-0000-0000-0000-000000000006', 'co_host');
update public.invitations set held_for_publish = false, token = gen_random_uuid(), sent_at = now() - interval '10 minutes', delivered_at = null,
                              expires_at = now() + interval '29 days'
 where event_id = current_setting('dup.cp')::uuid and email = 'dccoord@example.com';
set role authenticated;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000006","email":"dcstranger@example.com"}';
do $$ begin
  assert (select name from public.copy_coordinators(current_setting('dup.cp')::uuid) where email = 'dccoord@example.com') = 'dccoord@example.com',
         'dup: a Co-host of only the copy doesn''t see the name of someone on the account''s other events';
  assert (select status from public.copy_coordinators(current_setting('dup.cp')::uuid) where email = 'dccoord@example.com') = 'held',
         'dup: sent but never delivered reads as not emailed yet';
  assert not public.copy_invitation_is_held('dc000000-0000-0000-0000-0000000000e1', 'dccoord@example.com'), 'dup: nothing held on the source';
end $$;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000001","email":"dcowner@example.com"}';
do $$ begin
  assert (select name from public.copy_coordinators(current_setting('dup.cp')::uuid) where email = 'dccoord@example.com') = 'Coco Ordinator',
         'dup: the Account Host sees the name of someone on the account''s team';
end $$;
reset role;

-- dup: removal rows keep no link keys (Undo makes new ones).
do $$ begin
  assert not exists (select 1 from public.copy_invitation_removals where invitation ? 'token' or invitation ? 'email_token'),
         'dup: a removed invitation''s link keys aren''t kept';
end $$;

-- dup: Change email gives the invitation new link keys: the first email's one-tap link (k) and invitation link
-- (token) stop working.
select set_config('dup.oldtok', (select token::text from public.invitations where event_id = current_setting('dup.cp')::uuid and email = 'dccoord@example.com'), false);
select set_config('dup.oldk', (select email_token::text from public.invitations where event_id = current_setting('dup.cp')::uuid and email = 'dccoord@example.com'), false);
select set_config('dup.fixid', (select id::text from public.invitations where event_id = current_setting('dup.cp')::uuid and email = 'dccoord@example.com'), false);
set role authenticated;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000001","email":"dcowner@example.com"}';
select public.fix_copy_invitation_email(current_setting('dup.fixid')::uuid, 'dccoord.fixed@example.com');
reset role;
do $$ begin
  assert (select token is not null and token::text <> current_setting('dup.oldtok') and email_token::text <> current_setting('dup.oldk')
            from public.invitations where id = current_setting('dup.fixid')::uuid), 'dup: Change email gives new link keys';
  assert not exists (select 1 from public.invitations where token::text = current_setting('dup.oldtok')), 'dup: the old invitation link no longer matches';
  assert not exists (select 1 from public.invitations where email_token::text = current_setting('dup.oldk')), 'dup: the old one-tap link (k) no longer matches';
  assert not exists (select 1 from public.get_invitation(current_setting('dup.oldtok')::uuid)), 'dup: and the old link finds nothing';
end $$;
-- A held one changes its address with no token (it gets one when it's sent), and a new one-tap key.
select set_config('dup.oldk', (select email_token::text from public.invitations where event_id = current_setting('dup.c1')::uuid and email = 'lu.litter@example.com'), false);
set role authenticated;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000001","email":"dcowner@example.com"}';
select public.fix_copy_invitation_email((select id from public.invitations where event_id = current_setting('dup.c1')::uuid and email = 'lu.litter@example.com'), 'lu.trail@example.com');
reset role;
do $$ begin
  assert (select held_for_publish and token is null and email_token::text <> current_setting('dup.oldk')
            from public.invitations where event_id = current_setting('dup.c1')::uuid and email = 'lu.trail@example.com'), 'dup: a held one stays without a token, with a new key';
end $$;

-- dup: a Volunteer Lead doesn't read held invitations (only the event's hosts do); they still read the rest.
insert into public.event_staff (event_id, user_id, role) values (current_setting('dup.c1')::uuid, '000000dc-0000-0000-0000-000000000004', 'volunteer_director');
insert into public.invitations (event_id, email, role, station_id, invited_by)
select current_setting('dup.c1')::uuid, 'dcvisible@example.com', 'section_lead', st.id, '000000dc-0000-0000-0000-000000000001'
  from public.stations st where st.event_id = current_setting('dup.c1')::uuid order by st.sort_order limit 1;
set role authenticated;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000004","email":"dcvl@example.com"}';
do $$ begin
  assert public.can_manage_volunteers(current_setting('dup.c1')::uuid), 'dup: the Volunteer Lead manages the copy''s volunteers';
  assert not exists (select 1 from public.invitations where event_id = current_setting('dup.c1')::uuid and held_for_publish),
         'dup: a Volunteer Lead can''t read held invitations';
  assert exists (select 1 from public.invitations where event_id = current_setting('dup.c1')::uuid and email = 'dcvisible@example.com'),
         'dup: but still reads the event''s other Coordinator invitations';
end $$;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000001","email":"dcowner@example.com"}';
do $$ begin
  assert exists (select 1 from public.invitations where event_id = current_setting('dup.c1')::uuid and held_for_publish), 'dup: the Account Host reads them';
end $$;
reset role;
delete from public.invitations where email = 'dcvisible@example.com';
delete from public.event_staff where event_id = current_setting('dup.c1')::uuid and user_id = '000000dc-0000-0000-0000-000000000004';

-- dup: what duplicating would bring, counted in the database, only for the account's hosts and its own events.
set role authenticated;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000001","email":"dcowner@example.com"}';
do $$
declare r record;
begin
  select * into r from public.duplicate_counts('dc000000-0000-0000-0000-000000000001',
    array['dc000000-0000-0000-0000-0000000000e1', (select id from public.events where organization_id = 'dc000000-0000-0000-0000-000000000002' limit 1)]::uuid[]);
  assert r.event_id = 'dc000000-0000-0000-0000-0000000000e1' and r.jobs = 5 and r.shifts = 4 and r.items = 1 and r.files = 1 and r.rooms = 0
         and r.coordinators = 3 and r.invited = 2, format('dup: counts what duplicating brings (%s)', row_to_json(r));
  assert (select count(*) from public.duplicate_counts('dc000000-0000-0000-0000-000000000001',
            array['dc000000-0000-0000-0000-0000000000e1', (select id from public.events where organization_id = 'dc000000-0000-0000-0000-000000000002' limit 1)]::uuid[])) = 1,
         'dup: another account''s event isn''t counted';
end $$;
do $$
declare who text; ok boolean;
begin
  foreach who in array array['000000dc-0000-0000-0000-000000000003', '000000dc-0000-0000-0000-000000000004', '000000dc-0000-0000-0000-000000000005'] loop
    perform set_config('request.jwt.claims', json_build_object('sub', who)::text, true);
    ok := false;
    begin
      perform public.duplicate_counts('dc000000-0000-0000-0000-000000000001', array['dc000000-0000-0000-0000-0000000000e1']::uuid[]);
    exception when insufficient_privilege then ok := true;
    end;
    assert ok, format('dup: %s can''t count what duplicating brings', who);
  end loop;
end $$;
reset role;
set role anon;
do $$
declare ok boolean := false;
begin
  begin
    perform public.duplicate_counts('dc000000-0000-0000-0000-000000000001', array['dc000000-0000-0000-0000-0000000000e1']::uuid[]);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'dup: anon can''t count what duplicating brings';
end $$;
reset role;

-- dup: running the migration again (a database that ran an earlier version). Invitations already sent get their
-- delivery time; held ones stay blank; summaries written by earlier versions lose names, addresses, and file names;
-- removals lose their link keys. Twice, to show it's safe to run twice.
insert into public.invitations (event_id, email, role, station_id, invited_by, sent_at)
values ('dc000000-0000-0000-0000-0000000000e2', 'dcbackfill@example.com', 'section_lead', 'dc000000-0000-0000-0000-0000000005b1',
        '000000dc-0000-0000-0000-000000000001', now() - interval '3 days');
update public.invitations set delivered_at = null where email = 'dcbackfill@example.com';
update public.event_copies c
   set summary = c.summary
     || jsonb_build_object('name', 'Privacy copy')
     || jsonb_build_object('source', (c.summary -> 'source') || jsonb_build_object('name', 'Trail day'))
     || jsonb_build_object('coordinators', jsonb_build_object(
          'held', jsonb_build_array(jsonb_build_object('name', 'Coco Ordinator', 'email', 'dccoord@example.com')),
          'added', jsonb_build_array(jsonb_build_object('name', 'Cohost Every')),
          'skipped', '[]'::jsonb))
     || jsonb_build_object('files', (select jsonb_agg(jsonb_build_object('id', ef.id, 'label', ef.label, 'file_name', ef.file_name,
                                                                       'from', sf.path, 'to', ef.path))
                                      from public.event_files ef
                                      join public.event_files sf on sf.event_id = 'dc000000-0000-0000-0000-0000000000e1' and sf.label = 'Park map'
                                     where ef.event_id = c.event_id and ef.file_name = 'Park map.pdf'))
 where c.event_id = current_setting('dup.cp')::uuid;
insert into public.copy_invitation_removals (event_id, removed_by, invitation)
values (current_setting('dup.cp')::uuid, '000000dc-0000-0000-0000-000000000001',
        jsonb_build_object('email', 'dcold@example.com', 'token', gen_random_uuid(), 'email_token', gen_random_uuid()));
\ir ../migrations/20270207000000_duplicate_event.sql
\ir ../migrations/20270207000000_duplicate_event.sql
-- Later updates that redefine its functions, run again too, so what follows tests today's versions.
\ir ../migrations/20270209000000_volunteer_signup_opens_on.sql
\ir ../migrations/20270209000000_volunteer_signup_opens_on.sql
\ir ../migrations/20270215000000_free_limits.sql
\ir ../migrations/20270215000000_free_limits.sql
do $$
declare sm jsonb := (select summary from public.event_copies where event_id = current_setting('dup.cp')::uuid);
begin
  assert (select delivered_at = sent_at from public.invitations where email = 'dcbackfill@example.com'), 'dup: an invitation already sent gets its delivery time';
  assert not exists (select 1 from public.invitations where held_for_publish and delivered_at is not null), 'dup: a held one stays not emailed';
  assert not (sm ? 'name') and not (sm -> 'source' ? 'name'), 'dup: an old summary loses the copy''s and the source''s names';
  assert position('@' in sm::text) = 0 and position('Coco' in sm::text) = 0 and position('Cohost' in sm::text) = 0, 'dup: and the Coordinators'' names and addresses';
  assert (sm -> 'coordinators' ->> 'held')::int = 1 and (sm -> 'coordinators' ->> 'added')::int = 1 and (sm -> 'coordinators' ->> 'skipped')::int = 0,
         'dup: keeping how many';
  assert position('Park map' in sm::text) = 0 and position('park-map' in sm::text) = 0, 'dup: and the file names and paths';
  assert (sm -> 'files' -> 0 ->> 'source_id')::uuid = (select id from public.event_files where event_id = 'dc000000-0000-0000-0000-0000000000e1' and label = 'Park map')
         and (sm -> 'files' -> 0 ->> 'id') is not null, 'dup: keeping each file''s id and its source''s, so a retry still finds them';
  assert (sm -> 'source' ->> 'id') = 'dc000000-0000-0000-0000-0000000000e1', 'dup: and where it came from';
  assert not exists (select 1 from public.copy_invitation_removals where invitation ? 'token' or invitation ? 'email_token'), 'dup: old removals lose their link keys';
end $$;
delete from public.copy_invitation_removals where invitation ->> 'email' = 'dcold@example.com';
delete from public.invitations where email = 'dcbackfill@example.com';

-- ---------------------------------------------------------------------------
-- Volunteer sign-up that opens on a set day (20270209000000): refused the day before and allowed on the day, in
-- the event's own time zone; things to bring and switching shifts wait for it too; duplicating moves the day (or
-- leaves it blank if that's past); and nobody signed out, or from another account, can change it.
-- ---------------------------------------------------------------------------
reset role;
-- Pago Pago (UTC-11) is always a day behind Kiritimati (UTC+14): Kiritimati's today is the day before there.
insert into public.events (id, organization_id, name, slug, status, event_type, timezone, starts_on, ends_on, window_start, window_end,
                           venue_address, volunteer_signup_open, volunteer_signup_opens_on)
values ('50000000-0000-0000-0000-0000000000f1', 'dc000000-0000-0000-0000-000000000001', 'Opens Later Cleanup', 'so-opens-later',
        'published', 'volunteer', 'Pacific/Pago_Pago', current_date + 30, current_date + 30,
        now() + interval '30 days', now() + interval '30 days 6 hours', '1 Shore Rd', true,
        (now() at time zone 'Pacific/Kiritimati')::date);
insert into public.stations (id, event_id, name, sort_order, signup_kind) values
  ('50000000-0000-0000-0000-0000000000f2', '50000000-0000-0000-0000-0000000000f1', 'Beach crew', 1, 'shifts'),
  ('50000000-0000-0000-0000-0000000000f3', '50000000-0000-0000-0000-0000000000f1', 'Supplies', 2, 'items');
insert into public.shifts (id, station_id, event_id, title, starts_at, ends_at, max_capacity) values
  ('50000000-0000-0000-0000-0000000000f4', '50000000-0000-0000-0000-0000000000f2', '50000000-0000-0000-0000-0000000000f1', 'Morning',
   now() + interval '30 days', now() + interval '30 days 2 hours', 5),
  ('50000000-0000-0000-0000-0000000000f5', '50000000-0000-0000-0000-0000000000f2', '50000000-0000-0000-0000-0000000000f1', 'Afternoon',
   now() + interval '30 days 3 hours', now() + interval '30 days 5 hours', 5);
insert into public.station_items (id, station_id, event_id, name, needed) values
  ('50000000-0000-0000-0000-0000000000f6', '50000000-0000-0000-0000-0000000000f3', '50000000-0000-0000-0000-0000000000f1', 'Trash bags', 3);
-- Someone the organizer signed up earlier, with their own link.
insert into public.volunteers (id, event_id, full_name, email, phone) values
  ('50000000-0000-0000-0000-0000000000f7', '50000000-0000-0000-0000-0000000000f1', 'Early Ezra', 'so.ezra@example.com', '+15125550190');
insert into public.volunteer_assignments (id, shift_id, volunteer_id) values
  ('50000000-0000-0000-0000-0000000000f8', '50000000-0000-0000-0000-0000000000f4', '50000000-0000-0000-0000-0000000000f7');
update public.shifts set registered_count = 1 where id = '50000000-0000-0000-0000-0000000000f4';

do $$
declare
  ok  boolean;
  msg text;
  ev  public.events;
  tok uuid := (select access_token from public.volunteers where id = '50000000-0000-0000-0000-0000000000f7');
begin
  select * into ev from public.events where id = '50000000-0000-0000-0000-0000000000f1';
  assert not public.volunteer_signup_is_open(ev) and public.volunteer_signup_opens_later(ev),
         'opens later: the day before, in the event''s time zone, sign-up isn''t open yet';

  -- A shift, the day before: refused, saying when it opens.
  ok := false;
  begin
    perform public.sign_up_volunteer('50000000-0000-0000-0000-0000000000f1', 'Pat Early', 'so.pat@example.com', '+15125550191',
                                     array['50000000-0000-0000-0000-0000000000f4']::uuid[]);
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg = 'Volunteer sign-up opens ' || public.volunteer_signup_day(ev.volunteer_signup_opens_on) || '. Please come back then.',
         'opens later: a sign-up the day before is refused, saying when it opens';
  -- A group sign-up books through the same rule.
  ok := false;
  begin
    perform public.sign_up_group('50000000-0000-0000-0000-0000000000f1', 'Pat Early', 'so.pat@example.com', '+15125550191',
                                 array['50000000-0000-0000-0000-0000000000f4']::uuid[]);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'opens later: a group sign-up the day before is refused';
  -- A thing to bring, the day before: refused.
  ok := false;
  begin
    perform public.sign_up_volunteer('50000000-0000-0000-0000-0000000000f1', 'Ida Early', 'so.ida@example.com', '+15125550192',
                                     '{}'::uuid[], false, '[]', '[{"item": "50000000-0000-0000-0000-0000000000f6"}]');
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'opens later: an item sign-up the day before is refused';
  -- The older call, too.
  ok := false;
  begin
    perform public.register_volunteer('50000000-0000-0000-0000-0000000000f1', 'Pat Early', 'so.pat@example.com', '+15125550191',
                                      array['50000000-0000-0000-0000-0000000000f4']::uuid[]);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'opens later: the older sign-up call is refused the day before';
  -- Switching shifts with your own link, the day before: refused.
  ok := false;
  begin
    perform public.swap_shift_with_pass('50000000-0000-0000-0000-0000000000f8', '50000000-0000-0000-0000-0000000000f5', array[tok], null);
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like 'Volunteer sign-up opens %, so shifts can''t be switched until then.', 'opens later: a swap the day before is refused';
  assert not exists (select 1 from public.volunteers where event_id = '50000000-0000-0000-0000-0000000000f1' and email <> 'so.ezra@example.com')
     and (select shift_id from public.volunteer_assignments where id = '50000000-0000-0000-0000-0000000000f8') = '50000000-0000-0000-0000-0000000000f4',
         'opens later: nothing was saved the day before';

  -- The same day in the event's time zone: open.
  update public.events set timezone = 'Pacific/Kiritimati' where id = '50000000-0000-0000-0000-0000000000f1';
  select * into ev from public.events where id = '50000000-0000-0000-0000-0000000000f1';
  assert public.volunteer_signup_is_open(ev) and not public.volunteer_signup_opens_later(ev), 'opens later: open on the day';
  perform public.sign_up_volunteer('50000000-0000-0000-0000-0000000000f1', 'Pat Early', 'so.pat@example.com', '+15125550191',
                                   array['50000000-0000-0000-0000-0000000000f4']::uuid[], false, '[]', '[{"item": "50000000-0000-0000-0000-0000000000f6"}]');
  assert exists (select 1 from public.item_signups where item_id = '50000000-0000-0000-0000-0000000000f6'), 'opens later: a sign-up on the day goes through';
  assert public.swap_shift_with_pass('50000000-0000-0000-0000-0000000000f8', '50000000-0000-0000-0000-0000000000f5', array[tok], null),
         'opens later: a swap on the day goes through';

  -- Switched off, the day doesn't open it; no day, it's open as soon as it's switched on.
  update public.events set volunteer_signup_open = false where id = '50000000-0000-0000-0000-0000000000f1';
  select * into ev from public.events where id = '50000000-0000-0000-0000-0000000000f1';
  assert not public.volunteer_signup_is_open(ev) and not public.volunteer_signup_opens_later(ev), 'opens later: switched off stays closed';
  update public.events set volunteer_signup_open = true, volunteer_signup_opens_on = null where id = '50000000-0000-0000-0000-0000000000f1';
  select * into ev from public.events where id = '50000000-0000-0000-0000-0000000000f1';
  assert public.volunteer_signup_is_open(ev), 'opens later: with no day, open once switched on';
end $$;

-- Nobody signed out, and no one from another account, can change the day.
set role anon;
do $$
declare ok boolean := false;
begin
  begin
    update public.events set volunteer_signup_opens_on = current_date + 1 where id = '50000000-0000-0000-0000-0000000000f1';
  exception when insufficient_privilege then ok := true;
  end;
  ok := ok or not found;
  assert ok, 'opens later: anon can''t change the day';
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000008","email":"dcother@example.com"}';
do $$
begin
  update public.events set volunteer_signup_opens_on = current_date + 1 where id = '50000000-0000-0000-0000-0000000000f1';
  assert not found, 'opens later: another account''s host can''t change the day';
end $$;
reset role;
do $$
begin
  assert (select volunteer_signup_opens_on is null from public.events where id = '50000000-0000-0000-0000-0000000000f1'),
         'opens later: the day is unchanged';
end $$;

-- Who can change the day: a Co-host of the event can, a Coordinator (event staff) can't. Walk-ups added at the
-- desk still work before the day. Switching sign-up off clears the day (a day is set only while it's on).
update public.events set timezone = 'Pacific/Pago_Pago', volunteer_signup_opens_on = current_date + 5
 where id = '50000000-0000-0000-0000-0000000000f1';
insert into public.event_staff (event_id, user_id, role) values
  ('50000000-0000-0000-0000-0000000000f1', '000000dc-0000-0000-0000-000000000003', 'co_host'),
  ('50000000-0000-0000-0000-0000000000f1', '000000dc-0000-0000-0000-000000000005', 'section_lead');
set role authenticated;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000003","email":"dcone@example.com"}';
do $$
begin
  update public.events set volunteer_signup_opens_on = current_date + 6 where id = '50000000-0000-0000-0000-0000000000f1';
  assert found, 'opens later: a Co-host of the event can change the day';
end $$;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000005","email":"dccoord@example.com"}';
do $$
begin
  update public.events set volunteer_signup_opens_on = current_date + 7 where id = '50000000-0000-0000-0000-0000000000f1';
  assert not found, 'opens later: a Coordinator can''t change the day';
end $$;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000001","email":"dcowner@example.com"}';
do $$
declare
  ev public.events;
  w  uuid;
begin
  select * into ev from public.events where id = '50000000-0000-0000-0000-0000000000f1';
  assert ev.volunteer_signup_opens_on = current_date + 6 and public.volunteer_signup_opens_later(ev),
         'opens later: the Co-host''s day stands, and sign-up is waiting for it';
  w := public.add_walk_up('50000000-0000-0000-0000-0000000000f5', 'Wanda Walkup', null);
  assert exists (select 1 from public.volunteer_assignments where volunteer_id = w and shift_id = '50000000-0000-0000-0000-0000000000f5'),
         'opens later: a walk-up added at the desk before the day still goes through';

  -- Moving the event's dates moves the day by the same number of days.
  perform public.reschedule_event(ev.id, ev.starts_on + 2, ev.ends_on + 2, ev.window_start + interval '2 days',
                                  ev.window_end + interval '2 days', ev.timezone);
  assert (select volunteer_signup_opens_on = current_date + 8 and volunteer_signup_open from public.events where id = ev.id),
         'opens later: moving the dates moves the day';
  -- A day that would be past is cleared, and sign-up stays closed (never opens sooner than planned).
  select * into ev from public.events where id = '50000000-0000-0000-0000-0000000000f1';
  perform public.reschedule_event(ev.id, ev.starts_on - 10, ev.ends_on - 10, ev.window_start - interval '10 days',
                                  ev.window_end - interval '10 days', ev.timezone);
  select * into ev from public.events where id = '50000000-0000-0000-0000-0000000000f1';
  assert ev.volunteer_signup_opens_on is null and not ev.volunteer_signup_open and not public.volunteer_signup_is_open(ev),
         'opens later: a day that no longer fits is cleared, and sign-up stays closed';

  -- Switching sign-up off clears any day.
  update public.events set volunteer_signup_open = true, volunteer_signup_opens_on = current_date + 6 where id = ev.id;
  update public.events set volunteer_signup_open = false where id = ev.id;
  assert (select volunteer_signup_opens_on is null from public.events where id = ev.id),
         'opens later: switching sign-up off clears the day';
  update public.events set volunteer_signup_opens_on = current_date + 6 where id = ev.id;
  assert (select volunteer_signup_opens_on is null from public.events where id = ev.id),
         'opens later: a day can''t be set while sign-up is switched off';

  -- The date box's limits, in the database too: not past, not after the last day.
  select * into ev from public.events where id = '50000000-0000-0000-0000-0000000000f1';
  begin
    update public.events set volunteer_signup_open = true, volunteer_signup_opens_on = ev.ends_on + 1 where id = ev.id;
    assert false, 'opens later: a day after the last day is refused';
  exception when sqlstate 'P0001' then
    assert sqlerrm like 'Pick a day from today to the event''s last day (%).', 'opens later: saying the range: ' || sqlerrm;
  end;
  begin
    update public.events set volunteer_signup_open = true, volunteer_signup_opens_on = current_date - 3 where id = ev.id;
    assert false, 'opens later: a past day is refused';
  exception when sqlstate 'P0001' then null;
  end;
end $$;
reset role;
-- A fair's day comes before fair day (online sign-up closes on the day itself).
insert into public.events (id, organization_id, name, slug, status, event_type, timezone, starts_on, ends_on, window_start, window_end,
                           venue_address, volunteer_signup_open)
values ('50000000-0000-0000-0000-0000000000fa', 'dc000000-0000-0000-0000-000000000001', 'Opens Later Fair', 'so-opens-later-fair',
        'draft', 'fair', 'America/Chicago', current_date + 20, current_date + 21,
        now() + interval '20 days', now() + interval '20 days 6 hours', '1 Midway', true);
do $$
begin
  begin
    update public.events set volunteer_signup_opens_on = starts_on where id = '50000000-0000-0000-0000-0000000000fa';
    assert false, 'opens later: a fair''s day on fair day is refused';
  exception when sqlstate 'P0001' then
    assert sqlerrm like 'Pick a day from today to the day before the fair (%).', 'opens later: saying the fair''s range: ' || sqlerrm;
  end;
  update public.events set volunteer_signup_opens_on = starts_on - 1 where id = '50000000-0000-0000-0000-0000000000fa';
  assert (select volunteer_signup_opens_on = starts_on - 1 from public.events where id = '50000000-0000-0000-0000-0000000000fa'),
         'opens later: the day before the fair is fine';
  -- Moving a fair's dates earlier leaves no room before it: cleared, and sign-up stays closed.
  perform public.reschedule_event('50000000-0000-0000-0000-0000000000fa', current_date + 1, current_date + 2,
                                  now() + interval '1 day', now() + interval '1 day 6 hours', 'America/Chicago');
  assert (select volunteer_signup_opens_on is null and not volunteer_signup_open from public.events where id = '50000000-0000-0000-0000-0000000000fa'),
         'opens later: a fair moved so close that its day would be today or past: cleared, and sign-up stays closed';
end $$;
reset role;

-- Duplicating moves the day by the same number of days, or leaves it blank once that's in the past.
-- (Last year's event had a day, set back then: written past the date box's limits, as the past allowed.)
set session_replication_role = replica;
update public.events set volunteer_signup_opens_on = starts_on - 10 where id = 'dc000000-0000-0000-0000-0000000000e1';
set session_replication_role = origin;
set role authenticated;
set request.jwt.claims = '{"sub":"000000dc-0000-0000-0000-000000000001","email":"dcowner@example.com"}';
do $$
declare
  r     jsonb;
  later date := current_date + 200;
  today date := (now() at time zone 'America/Chicago')::date;
begin
  r := public.duplicate_event('dc000000-0000-0000-0000-0000000000e1', later, 'Opens Later Copy', gen_random_uuid());
  assert (select volunteer_signup_opens_on = later - 10 from public.events where id = (r ->> 'event_id')::uuid),
         'opens later: duplicating moves the day by the same number of days';
  assert (r -> 'summary' -> 'signup' ->> 'opens_on')::date = later - 10
     and not (r -> 'summary' -> 'signup' ->> 'opens_on_left_blank')::boolean, 'opens later: and the summary says so';
  -- A copy that keeps a day has sign-up switched on, so publishing it with sign-up open waits for that day.
  assert (select status = 'draft' and volunteer_signup_open from public.events where id = (r ->> 'event_id')::uuid),
         'opens later: a copy that keeps the day has sign-up switched on';
  update public.events set public_notes = null where id = (r ->> 'event_id')::uuid;
  update public.events set status = 'published', volunteer_signup_open = true where id = (r ->> 'event_id')::uuid;
  assert (select public.volunteer_signup_opens_later(e) and not public.volunteer_signup_is_open(e)
            from public.events e where e.id = (r ->> 'event_id')::uuid),
         'opens later: published with sign-up open, the copy waits for its day';
  -- Unpublishing clears the day, so it can't open by itself later.
  update public.events set status = 'draft', volunteer_signup_open = false where id = (r ->> 'event_id')::uuid;
  assert (select volunteer_signup_opens_on is null from public.events where id = (r ->> 'event_id')::uuid),
         'opens later: unpublishing clears the day';
  r := public.duplicate_event('dc000000-0000-0000-0000-0000000000e1', today, 'Opens Past Copy', gen_random_uuid());
  assert (select volunteer_signup_opens_on is null from public.events where id = (r ->> 'event_id')::uuid),
         'opens later: a day that would be past is left blank';
  assert (r -> 'summary' -> 'signup' ->> 'opens_on_left_blank')::boolean, 'opens later: and the summary says it was left blank';
end $$;
reset role;
update public.events set volunteer_signup_opens_on = null where id = 'dc000000-0000-0000-0000-0000000000e1';

-- Clean up.
set role service_role;
select set_config('app.cleaning_up', 'on', false);
delete from public.events where organization_id in ('dc000000-0000-0000-0000-000000000001', 'dc000000-0000-0000-0000-000000000002')
   or id = current_setting('dup.fc')::uuid;
select set_config('app.cleaning_up', 'off', false);
reset role;
delete from public.organizations where id in ('dc000000-0000-0000-0000-000000000001', 'dc000000-0000-0000-0000-000000000002');

-- ---------------------------------------------------------------------------
-- The organization page and "More ways to help" (20270210000000_org_page.sql).
-- Who can turn it on and choose events (the Account Host and Co-hosts of every event; not a Co-host of one event,
-- a Volunteer Lead, or a Coordinator, through the functions or by direct update); the turn-on refusals (empty or a
-- person's name, no contact, teacher accounts); the address set once; new events starting on or waiting for
-- review (duplicate_event too); what the public read lists and leaves out (drafts, other kinds, page off,
-- teacher and suspended accounts, switched off, full, closed, past, fair day, other accounts) and that no names,
-- emails, or phones come back; Help anytime's access and end dates; the closed note's contact; carrying details
-- over; and the names-free count.
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('000000ab-0000-0000-0000-000000000001', 'abowner@example.com',   '{"full_name":"Paula Page"}'),
  ('000000ab-0000-0000-0000-000000000002', 'abevery@example.com',   '{"full_name":"Cora Every"}'),
  ('000000ab-0000-0000-0000-000000000003', 'abone@example.com',     '{"full_name":"Oren One"}'),
  ('000000ab-0000-0000-0000-000000000004', 'ablead@example.com',    '{"full_name":"Vera Lead"}'),
  ('000000ab-0000-0000-0000-000000000005', 'abcoord@example.com',   '{"full_name":"Cody Coord"}'),
  ('000000ab-0000-0000-0000-000000000006', 'abother@example.com',   '{"full_name":"Otis Outside"}'),
  ('000000ab-0000-0000-0000-000000000007', 'abteacher@example.com', '{"full_name":"Tess Teacher"}');
insert into public.organizations (id, name, slug, package, subscription_status, account_kind) values
  ('ab000000-0000-0000-0000-000000000001', 'Paula Page', 'paula-page-x1y2', 'event', 'comped', 'standard'),
  ('ab000000-0000-0000-0000-000000000002', 'Riverside Band Boosters', 'ab-riverside', 'event', 'comped', 'standard'),
  ('ab000000-0000-0000-0000-000000000003', 'Ms. Teacher''s class', 'ab-teacher', 'event', 'comped', 'teacher');
insert into public.organization_members (organization_id, user_id, role) values
  ('ab000000-0000-0000-0000-000000000001', '000000ab-0000-0000-0000-000000000001', 'owner'),
  ('ab000000-0000-0000-0000-000000000001', '000000ab-0000-0000-0000-000000000002', 'admin'),
  ('ab000000-0000-0000-0000-000000000002', '000000ab-0000-0000-0000-000000000006', 'owner'),
  ('ab000000-0000-0000-0000-000000000003', '000000ab-0000-0000-0000-000000000007', 'owner');

-- The account's events (made before the page is on, so they all start off):
--   a1 volunteer, open, room           a2 fair, items still needed only      a3 draft volunteer
--   a4 meeting                         a5 volunteer, never switched on       a6 volunteer, every shift full
--   a7 volunteer, over                 a8 volunteer, sign-up opens later     a9 fair, today is fair day
--   b1 volunteer, sign-up closed       b2 volunteer, today, its only shift ended
--   b3 volunteer, one shift overlapping a1's first   b4 volunteer, ended 15 days ago (past the 10-day keep)
--   b5 volunteer more than a year out
-- And another account's open volunteer event (c1).
insert into public.events (id, organization_id, name, slug, status, event_type, timezone, starts_on, ends_on, window_start, window_end,
                           venue_name, venue_address, volunteer_signup_open, volunteer_signup_opens_on)
values
  ('ab000000-0000-0000-0000-0000000000a1', 'ab000000-0000-0000-0000-000000000001', 'Fall Carnival', 'ab-carnival', 'published', 'volunteer',
   'America/Chicago', current_date + 20, current_date + 20, now() + interval '20 days', now() + interval '20 days 8 hours', 'Maple Grove Elementary', '1 School Rd', true, null),
  ('ab000000-0000-0000-0000-0000000000a2', 'ab000000-0000-0000-0000-000000000001', 'Book Fair', 'ab-book-fair', 'published', 'fair',
   'America/Chicago', current_date + 30, current_date + 31, now() + interval '30 days', now() + interval '31 days 6 hours', null, '1 School Rd', true, null),
  ('ab000000-0000-0000-0000-0000000000a3', 'ab000000-0000-0000-0000-000000000001', 'Secret Planning', 'ab-draft', 'draft', 'volunteer',
   'America/Chicago', current_date + 25, current_date + 25, now() + interval '25 days', now() + interval '25 days 4 hours', null, '1 School Rd', false, null),
  ('ab000000-0000-0000-0000-0000000000a4', 'ab000000-0000-0000-0000-000000000001', 'Board Meeting', 'ab-meeting', 'published', 'meeting',
   'America/Chicago', current_date + 22, current_date + 22, now() + interval '22 days', now() + interval '22 days 2 hours', null, '1 School Rd', false, null),
  ('ab000000-0000-0000-0000-0000000000a5', 'ab000000-0000-0000-0000-000000000001', 'Quiet Cleanup', 'ab-quiet', 'published', 'volunteer',
   'America/Chicago', current_date + 21, current_date + 21, now() + interval '21 days', now() + interval '21 days 4 hours', null, '1 School Rd', true, null),
  ('ab000000-0000-0000-0000-0000000000a6', 'ab000000-0000-0000-0000-000000000001', 'Full Bake Sale', 'ab-full', 'published', 'volunteer',
   'America/Chicago', current_date + 23, current_date + 23, now() + interval '23 days', now() + interval '23 days 4 hours', null, '1 School Rd', true, null),
  ('ab000000-0000-0000-0000-0000000000a7', 'ab000000-0000-0000-0000-000000000001', 'Last Week Picnic', 'ab-over', 'published', 'volunteer',
   'America/Chicago', current_date - 3, current_date - 3, now() - interval '3 days', now() - interval '3 days' + interval '4 hours', null, '1 School Rd', true, null),
  ('ab000000-0000-0000-0000-0000000000a8', 'ab000000-0000-0000-0000-000000000001', 'Spring Gala', 'ab-later', 'published', 'volunteer',
   'America/Chicago', current_date + 40, current_date + 40, now() + interval '40 days', now() + interval '40 days 4 hours', null, '1 School Rd', true, current_date + 5),
  ('ab000000-0000-0000-0000-0000000000a9', 'ab000000-0000-0000-0000-000000000001', 'Fair Today', 'ab-fair-day', 'published', 'fair',
   'America/Chicago', (now() at time zone 'America/Chicago')::date, (now() at time zone 'America/Chicago')::date + 1,
   now() - interval '1 hour', now() + interval '30 hours', null, '1 School Rd', true, null),
  ('ab000000-0000-0000-0000-0000000000b1', 'ab000000-0000-0000-0000-000000000001', 'Closed Car Wash', 'ab-closed', 'published', 'volunteer',
   'America/Chicago', current_date + 24, current_date + 24, now() + interval '24 days', now() + interval '24 days 4 hours', null, '1 School Rd', false, null),
  ('ab000000-0000-0000-0000-0000000000b2', 'ab000000-0000-0000-0000-000000000001', 'Today Breakfast', 'ab-today', 'published', 'volunteer',
   'America/Chicago', (now() at time zone 'America/Chicago')::date - 1, (now() at time zone 'America/Chicago')::date + 1,
   now() - interval '1 day', now() + interval '1 day', null, '1 School Rd', true, null),
  ('ab000000-0000-0000-0000-0000000000b3', 'ab000000-0000-0000-0000-000000000001', 'Same Time Popcorn', 'ab-overlap', 'published', 'volunteer',
   'America/Chicago', current_date + 20, current_date + 20, now() + interval '20 days', now() + interval '20 days 8 hours', null, '1 School Rd', true, null),
  ('ab000000-0000-0000-0000-0000000000b4', 'ab000000-0000-0000-0000-000000000001', 'Long Ago Fun Run', 'ab-long-ago', 'published', 'volunteer',
   'America/Chicago', current_date - 15, current_date - 15, now() - interval '15 days', now() - interval '15 days' + interval '4 hours', null, '1 School Rd', true, null),
  ('ab000000-0000-0000-0000-0000000000b5', 'ab000000-0000-0000-0000-000000000001', 'Next Year Gala', 'ab-next-year', 'published', 'volunteer',
   'America/Chicago', current_date + 400, current_date + 400, now() + interval '400 days', now() + interval '400 days 4 hours', null, '1 School Rd', true, null),
  ('ab000000-0000-0000-0000-0000000000c1', 'ab000000-0000-0000-0000-000000000002', 'Riverside Car Wash', 'ab-riverside-wash', 'published', 'volunteer',
   'America/Chicago', current_date + 20, current_date + 20, now() + interval '20 days', now() + interval '20 days 4 hours', null, '9 River Rd', true, null);
insert into public.stations (id, event_id, name, sort_order, signup_kind) values
  ('ab000000-0000-0000-0000-0000000005a1', 'ab000000-0000-0000-0000-0000000000a1', 'Ticket booth', 1, 'shifts'),
  ('ab000000-0000-0000-0000-0000000005a2', 'ab000000-0000-0000-0000-0000000000a2', 'Supplies', 1, 'items'),
  ('ab000000-0000-0000-0000-0000000005a3', 'ab000000-0000-0000-0000-0000000000a3', 'Planning', 1, 'shifts'),
  ('ab000000-0000-0000-0000-0000000005a5', 'ab000000-0000-0000-0000-0000000000a5', 'Rakes', 1, 'shifts'),
  ('ab000000-0000-0000-0000-0000000005a6', 'ab000000-0000-0000-0000-0000000000a6', 'Bakers', 1, 'shifts'),
  ('ab000000-0000-0000-0000-0000000005a7', 'ab000000-0000-0000-0000-0000000000a7', 'Grill', 1, 'shifts'),
  ('ab000000-0000-0000-0000-0000000005a8', 'ab000000-0000-0000-0000-0000000000a8', 'Greeters', 1, 'shifts'),
  ('ab000000-0000-0000-0000-0000000005a9', 'ab000000-0000-0000-0000-0000000000a9', 'Booth', 1, 'shifts'),
  ('ab000000-0000-0000-0000-0000000005b1', 'ab000000-0000-0000-0000-0000000000b1', 'Soap', 1, 'shifts'),
  ('ab000000-0000-0000-0000-0000000005b2', 'ab000000-0000-0000-0000-0000000000b2', 'Pancakes', 1, 'shifts'),
  ('ab000000-0000-0000-0000-0000000005b3', 'ab000000-0000-0000-0000-0000000000b3', 'Popcorn', 1, 'shifts'),
  ('ab000000-0000-0000-0000-0000000005b4', 'ab000000-0000-0000-0000-0000000000b4', 'Water', 1, 'shifts'),
  ('ab000000-0000-0000-0000-0000000005b5', 'ab000000-0000-0000-0000-0000000000b5', 'Tables', 1, 'shifts'),
  ('ab000000-0000-0000-0000-0000000005c1', 'ab000000-0000-0000-0000-0000000000c1', 'Hoses', 1, 'shifts');
insert into public.shifts (id, station_id, event_id, title, starts_at, ends_at, max_capacity, registered_count) values
  ('ab000000-0000-0000-0000-0000000006a1', 'ab000000-0000-0000-0000-0000000005a1', 'ab000000-0000-0000-0000-0000000000a1', 'Early',
   now() + interval '20 days', now() + interval '20 days 2 hours', 4, 1),
  ('ab000000-0000-0000-0000-0000000006a2', 'ab000000-0000-0000-0000-0000000005a1', 'ab000000-0000-0000-0000-0000000000a1', 'Late',
   now() + interval '20 days 4 hours', now() + interval '20 days 6 hours', 3, 0),
  ('ab000000-0000-0000-0000-0000000006a3', 'ab000000-0000-0000-0000-0000000005a3', 'ab000000-0000-0000-0000-0000000000a3', 'Plan',
   now() + interval '25 days', now() + interval '25 days 2 hours', 3, 0),
  ('ab000000-0000-0000-0000-0000000006a5', 'ab000000-0000-0000-0000-0000000005a5', 'ab000000-0000-0000-0000-0000000000a5', 'Rake',
   now() + interval '21 days', now() + interval '21 days 2 hours', 3, 0),
  ('ab000000-0000-0000-0000-0000000006a6', 'ab000000-0000-0000-0000-0000000005a6', 'ab000000-0000-0000-0000-0000000000a6', 'Bake',
   now() + interval '23 days', now() + interval '23 days 2 hours', 2, 2),
  ('ab000000-0000-0000-0000-0000000006a7', 'ab000000-0000-0000-0000-0000000005a7', 'ab000000-0000-0000-0000-0000000000a7', 'Grill',
   now() - interval '3 days', now() - interval '3 days' + interval '2 hours', 3, 0),
  ('ab000000-0000-0000-0000-0000000006a8', 'ab000000-0000-0000-0000-0000000005a8', 'ab000000-0000-0000-0000-0000000000a8', 'Greet',
   now() + interval '40 days', now() + interval '40 days 2 hours', 5, 0),
  ('ab000000-0000-0000-0000-0000000006a9', 'ab000000-0000-0000-0000-0000000005a9', 'ab000000-0000-0000-0000-0000000000a9', 'Booth',
   now() + interval '2 hours', now() + interval '4 hours', 5, 0),
  ('ab000000-0000-0000-0000-0000000006b1', 'ab000000-0000-0000-0000-0000000005b1', 'ab000000-0000-0000-0000-0000000000b1', 'Wash',
   now() + interval '24 days', now() + interval '24 days 2 hours', 5, 0),
  ('ab000000-0000-0000-0000-0000000006b2', 'ab000000-0000-0000-0000-0000000005b2', 'ab000000-0000-0000-0000-0000000000b2', 'Flip',
   now() - interval '3 hours', now() - interval '1 hour', 5, 0),
  ('ab000000-0000-0000-0000-0000000006b3', 'ab000000-0000-0000-0000-0000000005b3', 'ab000000-0000-0000-0000-0000000000b3', 'Pop',
   now() + interval '20 days 1 hour', now() + interval '20 days 3 hours', 5, 0),
  ('ab000000-0000-0000-0000-0000000006b4', 'ab000000-0000-0000-0000-0000000005b4', 'ab000000-0000-0000-0000-0000000000b4', 'Pour',
   now() - interval '15 days', now() - interval '15 days' + interval '2 hours', 5, 1),
  ('ab000000-0000-0000-0000-0000000006b5', 'ab000000-0000-0000-0000-0000000005b5', 'ab000000-0000-0000-0000-0000000000b5', 'Set up',
   now() + interval '400 days', now() + interval '400 days 2 hours', 5, 0),
  ('ab000000-0000-0000-0000-0000000006c1', 'ab000000-0000-0000-0000-0000000005c1', 'ab000000-0000-0000-0000-0000000000c1', 'Hose',
   now() + interval '20 days', now() + interval '20 days 2 hours', 5, 0);
insert into public.station_items (id, station_id, event_id, name, needed) values
  ('ab000000-0000-0000-0000-0000000007a2', 'ab000000-0000-0000-0000-0000000005a2', 'ab000000-0000-0000-0000-0000000000a2', 'Paper bags', 6);
-- The event team on Fall Carnival: a Co-host of that one event, a Volunteer Lead, and a Coordinator.
insert into public.event_staff (event_id, user_id, role) values
  ('ab000000-0000-0000-0000-0000000000a1', '000000ab-0000-0000-0000-000000000003', 'co_host'),
  ('ab000000-0000-0000-0000-0000000000a1', '000000ab-0000-0000-0000-000000000004', 'volunteer_director'),
  ('ab000000-0000-0000-0000-0000000000a1', '000000ab-0000-0000-0000-000000000005', 'section_lead');
-- People who signed up (made-up): a booker with someone they added (a minor), a returning person whose shift
-- was added later by someone typing their email, and someone on last month's event.
insert into public.volunteers (id, event_id, full_name, email, phone, minor, contact_id, created_at) values
  ('ab000000-0000-0000-0000-0000000008a1', 'ab000000-0000-0000-0000-0000000000a1', 'Priya Parent', 'priya@example.com', '+15125550142', false, null,
   (current_date - 2) + time '10:00'),
  ('ab000000-0000-0000-0000-0000000008a2', 'ab000000-0000-0000-0000-0000000000a1', 'Kai P.', 'kai@example.com', '+15125550142', true,
   'ab000000-0000-0000-0000-0000000008a1', (current_date - 2) + time '10:00'),
  ('ab000000-0000-0000-0000-0000000008a3', 'ab000000-0000-0000-0000-0000000000a1', 'Rosa Returning', 'rosa@example.com', '+15125550177', false, null,
   (current_date - 5) + time '10:00'),
  ('ab000000-0000-0000-0000-0000000008b4', 'ab000000-0000-0000-0000-0000000000b4', 'Lena Longago', 'lena@example.com', '+15125550199', false, null,
   (current_date - 20) + time '10:00');
insert into public.volunteer_assignments (id, shift_id, volunteer_id, created_at) values
  ('ab000000-0000-0000-0000-0000000009a1', 'ab000000-0000-0000-0000-0000000006a1', 'ab000000-0000-0000-0000-0000000008a1', (current_date - 2) + time '10:00'),
  ('ab000000-0000-0000-0000-0000000009a2', 'ab000000-0000-0000-0000-0000000006a1', 'ab000000-0000-0000-0000-0000000008a2', (current_date - 2) + time '10:00'),
  ('ab000000-0000-0000-0000-0000000009a3', 'ab000000-0000-0000-0000-0000000006a2', 'ab000000-0000-0000-0000-0000000008a3', (current_date - 1) + time '10:00'),
  ('ab000000-0000-0000-0000-0000000009b4', 'ab000000-0000-0000-0000-0000000006b4', 'ab000000-0000-0000-0000-0000000008b4', (current_date - 20) + time '10:00');

-- Turning on: who may, and what it needs.
set role authenticated;
set request.jwt.claims = '{"sub":"000000ab-0000-0000-0000-000000000003","email":"abone@example.com"}';
do $$
begin
  begin
    perform public.set_org_page('ab000000-0000-0000-0000-000000000001', true, 'Maple Grove PTO', 'hello@maplegrove.example');
    assert false, 'org page: a Co-host of one event turned the page on';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.org_page_summary('ab000000-0000-0000-0000-000000000001');
    assert false, 'org page: a Co-host of one event read the account''s summary';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.organizations set org_page_on = true where id = 'ab000000-0000-0000-0000-000000000001';
    assert not found, 'org page: a Co-host of one event switched the page on directly';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"000000ab-0000-0000-0000-000000000004","email":"ablead@example.com"}';
do $$
begin
  begin
    perform public.set_org_page('ab000000-0000-0000-0000-000000000001', true, 'Maple Grove PTO', 'hello@maplegrove.example');
    assert false, 'org page: a Volunteer Lead turned the page on';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"000000ab-0000-0000-0000-000000000007","email":"abteacher@example.com"}';
do $$
begin
  begin
    perform public.set_org_page('ab000000-0000-0000-0000-000000000003', true, 'Room 12 Conferences', 'tess@example.com');
    assert false, 'org page: a teacher account turned a page on';
  exception when sqlstate 'P0001' then
    assert sqlerrm = 'Teacher accounts don''t have an organization page.', 'org page: the teacher refusal says why: ' || sqlerrm;
  end;
end $$;
set request.jwt.claims = '{"sub":"000000ab-0000-0000-0000-000000000001","email":"abowner@example.com"}';
do $$
declare
  r jsonb;
begin
  -- The account's name is the owner's own name (the old sign-up fallback): turning on asks for the group's name.
  begin
    perform public.set_org_page('ab000000-0000-0000-0000-000000000001', true, null, 'hello@maplegrove.example');
    assert false, 'org page: turned on with a person''s name as the heading';
  exception when sqlstate 'P0001' then
    assert sqlerrm = 'This looks like a person''s name. Enter your group''s name, like Cedar Ridge Boosters.', 'org page: the person-name refusal: ' || sqlerrm;
  end;
  begin
    perform public.set_org_page('ab000000-0000-0000-0000-000000000001', true, '  oren one. ', 'hello@maplegrove.example');
    assert false, 'org page: turned on with an event team member''s name';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    perform public.set_org_page('ab000000-0000-0000-0000-000000000001', true, '   ', 'hello@maplegrove.example');
    assert false, 'org page: turned on with an empty name';
  exception when sqlstate 'P0001' then
    assert sqlerrm = 'Add your group''s name.', 'org page: the empty-name refusal: ' || sqlerrm;
  end;
  begin
    perform public.set_org_page('ab000000-0000-0000-0000-000000000001', true, 'Maple Grove PTO', null);
    assert false, 'org page: turned on with no contact email';
  exception when sqlstate 'P0001' then
    assert sqlerrm = 'Add a contact email to turn on your page.', 'org page: the contact refusal: ' || sqlerrm;
  end;
  begin
    perform public.set_org_page('ab000000-0000-0000-0000-000000000001', true, 'Maple Grove PTO', 'not an email');
    assert false, 'org page: turned on with a broken contact email';
  exception when sqlstate 'P0001' then null;
  end;
  -- Only this account's volunteer events and fairs can be chosen.
  begin
    perform public.set_org_page('ab000000-0000-0000-0000-000000000001', true, 'Maple Grove PTO', 'hello@maplegrove.example',
                                array['ab000000-0000-0000-0000-0000000000a4']::uuid[]);
    assert false, 'org page: a meeting was put on the page';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    perform public.set_org_page('ab000000-0000-0000-0000-000000000001', true, 'Maple Grove PTO', 'hello@maplegrove.example',
                                array['ab000000-0000-0000-0000-0000000000c1']::uuid[]);
    assert false, 'org page: another account''s event was put on the page';
  exception when sqlstate 'P0001' then null;
  end;
  assert (select not org_page_on and slug = 'paula-page-x1y2' and name = 'Paula Page'
            from public.organizations where id = 'ab000000-0000-0000-0000-000000000001'),
         'org page: nothing changed after the refusals';
end $$;
reset role;

-- A Co-host of every event turns it on: name, contact, and the chosen events in one step. The address comes from the
-- group's name (with a random ending), and stays through off and on.
set role authenticated;
set request.jwt.claims = '{"sub":"000000ab-0000-0000-0000-000000000002","email":"abevery@example.com"}';
do $$
declare
  r    jsonb;
  addr text;
begin
  r := public.set_org_page('ab000000-0000-0000-0000-000000000001', true, '  Maple Grove PTO ', 'Hello@MapleGrove.example',
         array['ab000000-0000-0000-0000-0000000000a1', 'ab000000-0000-0000-0000-0000000000a2', 'ab000000-0000-0000-0000-0000000000a3',
               'ab000000-0000-0000-0000-0000000000a6', 'ab000000-0000-0000-0000-0000000000a7', 'ab000000-0000-0000-0000-0000000000a8',
               'ab000000-0000-0000-0000-0000000000a9', 'ab000000-0000-0000-0000-0000000000b1', 'ab000000-0000-0000-0000-0000000000b2',
               'ab000000-0000-0000-0000-0000000000b3', 'ab000000-0000-0000-0000-0000000000b4', 'ab000000-0000-0000-0000-0000000000b5']::uuid[]);
  addr := r ->> 'slug';
  assert (r ->> 'page_on')::boolean and r ->> 'name' = 'Maple Grove PTO' and r ->> 'contact_email' = 'hello@maplegrove.example',
         'org page: turned on with the name and contact: ' || r::text;
  assert addr ~ '^maple-grove-pto-[0-9a-f]{4}$', 'org page: the address comes from the group''s name: ' || coalesce(addr, 'null');
  assert (r ->> 'events_shown')::int = 4, 'org page: four events are listed: ' || r::text;
  assert (select count(*) from public.events where organization_id = 'ab000000-0000-0000-0000-000000000001' and on_org_page) = 12,
         'org page: exactly the chosen events are switched on';
  r := public.set_org_page('ab000000-0000-0000-0000-000000000001', false);
  assert not (r ->> 'page_on')::boolean and r ->> 'slug' = addr, 'org page: off keeps the address';
  r := public.set_org_page('ab000000-0000-0000-0000-000000000001', true, 'Maple Grove Parents', null);
  assert r ->> 'slug' = addr and r ->> 'name' = 'Maple Grove Parents', 'org page: on again keeps the address, even with a new name';
  r := public.set_org_page('ab000000-0000-0000-0000-000000000001', null, 'Maple Grove PTO');
  perform set_config('orgpage.slug', addr, false);
  -- While it's on, the name can't become a person's, even by a direct update.
  begin
    update public.organizations set name = 'Cora Every' where id = 'ab000000-0000-0000-0000-000000000001';
    assert false, 'org page: renamed to a person while the page is on';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    update public.organizations set name = '' where id = 'ab000000-0000-0000-0000-000000000001';
    assert false, 'org page: emptied the name while the page is on';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    perform public.set_org_page('ab000000-0000-0000-0000-000000000001', null, null, '');
    assert false, 'org page: cleared the contact email while the page is on';
  exception when sqlstate 'P0001' then null;
  end;
end $$;
reset role;

-- The public read: only published volunteer events and fairs that are switched on, not over, with room or items
-- (or a day sign-up opens), shifts still to come, no fairs on fair day, within 12 months, and this account's only.
set role anon;
set request.jwt.claims = '';
do $$
declare
  r     jsonb;
  slugs text[];
  ev    jsonb;
begin
  r := public.org_page_listing(current_setting('orgpage.slug'));
  assert r is not null and (r ->> 'page_on')::boolean, 'org page: anyone can read the page by its address';
  select array_agg(x ->> 'slug' order by x ->> 'slug') into slugs from jsonb_array_elements(r -> 'events') x;
  assert slugs = array['ab-book-fair', 'ab-carnival', 'ab-later', 'ab-overlap'],
         'org page: lists open, items-only, and opens-later events, and nothing else: ' || coalesce(slugs::text, 'none');
  assert r -> 'org' ->> 'name' = 'Maple Grove PTO' and r -> 'org' ->> 'contact_email' = 'hello@maplegrove.example',
         'org page: the group''s name and contact email';
  assert array(select jsonb_object_keys(r -> 'org') order by 1) = array['brand_color', 'contact_email', 'logo_path', 'name', 'slug'],
         'org page: only the page''s own account details';
  assert array(select jsonb_object_keys(r) order by 1) = array['events', 'help', 'org', 'page_on'], 'org page: nothing else at the top';
  select x into ev from jsonb_array_elements(r -> 'events') x where x ->> 'slug' = 'ab-carnival';
  assert (ev ->> 'open_spots')::int = 6 and (ev ->> 'items_needed')::int = 0 and ev ->> 'opens_on' is null
         and ev -> 'soonest_shift' ->> 'id' = 'ab000000-0000-0000-0000-0000000006a1' and ev -> 'soonest_shift' ->> 'job' = 'Ticket booth',
         'org page: an event''s open spots and soonest shift: ' || ev::text;
  assert array(select jsonb_object_keys(ev) order by 1)
         = array['ends_on', 'happening_now', 'items_needed', 'kind', 'name', 'open_spots', 'opens_on', 'slug', 'soonest_shift', 'starts_on', 'timezone', 'venue_name'],
         'org page: only these facts about each event';
  select x into ev from jsonb_array_elements(r -> 'events') x where x ->> 'slug' = 'ab-book-fair';
  assert (ev ->> 'items_needed')::int = 6 and (ev ->> 'open_spots')::int = 0 and ev -> 'soonest_shift' = 'null'::jsonb,
         'org page: a fair with only items still needed';
  select x into ev from jsonb_array_elements(r -> 'events') x where x ->> 'slug' = 'ab-later';
  assert (ev ->> 'opens_on')::date = current_date + 5, 'org page: the day sign-up opens';
  -- No names, emails, or phones beyond the page's contact.
  assert r::text not ilike '%priya%' and r::text not ilike '%kai%' and r::text not ilike '%rosa%' and r::text not ilike '%5550142%'
         and r::text not ilike '%abowner%' and r::text not ilike '%Paula%' and r::text not ilike '%Oren%' and r::text not ilike '%@example.com%',
         'org page: no names, emails, or phones come back';

  -- The block on Book Fair's sign-up page, from a device that holds Fall Carnival's early shift: Book Fair itself
  -- is left out, Fall Carnival shows its other shift, and Same Time Popcorn (overlapping it) drops off.
  r := public.org_page_listing(null, 'ab000000-0000-0000-0000-0000000000a2', array['ab000000-0000-0000-0000-0000000006a1']::uuid[]);
  select array_agg(x ->> 'slug' order by x ->> 'slug') into slugs from jsonb_array_elements(r -> 'events') x;
  assert slugs = array['ab-carnival', 'ab-later'], 'org page: the block leaves out its own event and held or overlapping shifts: ' || coalesce(slugs::text, 'none');
  select x into ev from jsonb_array_elements(r -> 'events') x where x ->> 'slug' = 'ab-carnival';
  assert (ev ->> 'open_spots')::int = 3 and ev -> 'soonest_shift' ->> 'id' = 'ab000000-0000-0000-0000-0000000006a2',
         'org page: the block counts only shifts the device doesn''t hold';
  r := public.org_page_listing(current_setting('orgpage.slug'), null, '{}', 2);
  assert jsonb_array_length(r -> 'events') = 2, 'org page: a limit caps the rows';

  -- Another account's address, a teacher account, an address never turned on, and nonsense give nothing.
  assert public.org_page_listing('ab-riverside') is null, 'org page: another account with its page off gives nothing';
  assert public.org_page_listing('ab-teacher') is null, 'org page: a teacher account gives nothing';
  assert public.org_page_listing('no-such-page') is null, 'org page: an unknown address gives nothing';
  assert public.org_page_listing(null, 'ab000000-0000-0000-0000-0000000000c1') is null, 'org page: the block on another account''s off page gives nothing';
  -- The table of help items isn't public, nor is the count.
  begin
    perform 1 from public.org_help_items;
    assert false, 'org page: anon read Help anytime directly';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- A teacher account, even with its page forced on, and a suspended account, give nothing.
update public.organizations set org_page_on = true, org_page_contact_email = 'tess@example.com', org_page_slug_set_at = now(), name = 'Room 12'
 where id = 'ab000000-0000-0000-0000-000000000003';
set role anon;
do $$ begin
  assert public.org_page_listing('ab-teacher') is null, 'org page: a teacher account with its page forced on gives nothing';
end $$;
reset role;
update public.organizations set org_page_on = false, org_page_contact_email = null, org_page_slug_set_at = null
 where id = 'ab000000-0000-0000-0000-000000000003';
update public.organizations set suspended_at = now() where id = 'ab000000-0000-0000-0000-000000000001';
set role anon;
do $$ begin
  assert public.org_page_listing(current_setting('orgpage.slug')) is null, 'org page: a suspended account gives nothing';
end $$;
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"000000ab-0000-0000-0000-000000000001","email":"abowner@example.com"}';
do $$ begin
  begin
    perform public.set_org_page('ab000000-0000-0000-0000-000000000001', true);
    assert false, 'org page: a suspended account changed its page';
  exception when sqlstate 'P0001' then null;
  end;
end $$;
reset role;
update public.organizations set suspended_at = null where id = 'ab000000-0000-0000-0000-000000000001';

-- A closed account: the page gives nothing, can't be changed, and the summary says why.
update public.organizations set closed_at = now() where id = 'ab000000-0000-0000-0000-000000000001';
set role anon;
do $$ begin
  assert public.org_page_listing(current_setting('orgpage.slug')) is null, 'org page: a closed account gives nothing';
  assert public.org_page_listing(null, 'ab000000-0000-0000-0000-0000000000a2') is null, 'org page: a closed account''s block gives nothing';
end $$;
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"000000ab-0000-0000-0000-000000000001","email":"abowner@example.com"}';
do $$ begin
  begin
    perform public.set_org_page('ab000000-0000-0000-0000-000000000001', true);
    assert false, 'org page: a closed account changed its page';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    perform public.set_event_on_org_page('ab000000-0000-0000-0000-0000000000a5', true);
    assert false, 'org page: a closed account switched an event on';
  exception when sqlstate 'P0001' then null;
  end;
  assert public.org_page_summary('ab000000-0000-0000-0000-000000000001') ->> 'blocked' = 'account_closed', 'org page: the summary says it''s closed';
  assert public.event_org_page_status('ab000000-0000-0000-0000-0000000000a1') ->> 'reason' = 'account_closed', 'org page: so does an event''s status';
end $$;
reset role;
update public.organizations set closed_at = null where id = 'ab000000-0000-0000-0000-000000000001';

-- Signed out: none of the organizer functions answer.
set role anon;
set request.jwt.claims = '';
do $$ begin
  begin
    perform public.set_org_page('ab000000-0000-0000-0000-000000000001', false);
    assert false, 'org page: anon called set_org_page';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.set_event_on_org_page('ab000000-0000-0000-0000-0000000000a1', false);
    assert false, 'org page: anon called set_event_on_org_page';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.event_org_page_status('ab000000-0000-0000-0000-0000000000a1');
    assert false, 'org page: anon called event_org_page_status';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.org_page_summary('ab000000-0000-0000-0000-000000000001');
    assert false, 'org page: anon called org_page_summary';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.org_page_logo(current_setting('orgpage.slug'));
    assert false, 'org page: anon called org_page_logo';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Two accounts don't mix: Riverside's host can't read or change Maple Grove's page, its events' status, or its
-- Help anytime, and each account's listing holds only its own events.
set role authenticated;
set request.jwt.claims = '{"sub":"000000ab-0000-0000-0000-000000000006","email":"abother@example.com"}';
do $$ begin
  begin
    perform public.set_org_page('ab000000-0000-0000-0000-000000000001', false);
    assert false, 'org page: another account''s host turned the page off';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.org_page_summary('ab000000-0000-0000-0000-000000000001');
    assert false, 'org page: another account''s host read the summary';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.event_org_page_status('ab000000-0000-0000-0000-0000000000a1');
    assert false, 'org page: another account''s host read an event''s status';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.set_org_page('ab000000-0000-0000-0000-000000000002', true, 'Riverside Band Boosters', 'band@riverside.example',
                                array['ab000000-0000-0000-0000-0000000000a1']::uuid[]);
    assert false, 'org page: another account''s event put on Riverside''s page';
  exception when sqlstate 'P0001' then null;
  end;
  update public.organizations set name = 'Hijacked' where id = 'ab000000-0000-0000-0000-000000000001';
  assert not found, 'org page: another account''s host renamed the page';
end $$;
reset role;
do $$
declare
  slugs text[];
begin
  select array_agg(x ->> 'slug') into slugs from jsonb_array_elements(public.org_page_listing(current_setting('orgpage.slug')) -> 'events') x;
  assert not ('ab-riverside-wash' = any (slugs)), 'org page: another account''s event never shows on this page';
  assert (select name from public.organizations where id = 'ab000000-0000-0000-0000-000000000001') = 'Maple Grove PTO', 'org page: the name didn''t change';
end $$;

-- The Account Host can't rename the page to a person's name by a direct update either (their own, or a team member's).
set role authenticated;
set request.jwt.claims = '{"sub":"000000ab-0000-0000-0000-000000000001","email":"abowner@example.com"}';
do $$ begin
  begin
    update public.organizations set name = 'Paula Page' where id = 'ab000000-0000-0000-0000-000000000001';
    assert false, 'org page: the Account Host renamed the page to their own name';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    update public.organizations set name = 'oren ONE' where id = 'ab000000-0000-0000-0000-000000000001';
    assert false, 'org page: the Account Host renamed the page to a team member''s name';
  exception when sqlstate 'P0001' then null;
  end;
  update public.organizations set name = 'Maple Grove PTO Families' where id = 'ab000000-0000-0000-0000-000000000001';
  assert found, 'org page: the Account Host renames it to another group name';
  update public.organizations set name = 'Maple Grove PTO' where id = 'ab000000-0000-0000-0000-000000000001';
end $$;
reset role;

-- A shift already under way is never offered: the soonest shift and the open spots count only shifts still to start,
-- and an event with one under way says so (happening_now).
insert into public.shifts (id, station_id, event_id, title, starts_at, ends_at, max_capacity, registered_count) values
  ('ab000000-0000-0000-0000-0000000006b6', 'ab000000-0000-0000-0000-0000000005b2', 'ab000000-0000-0000-0000-0000000000b2', 'Serve',
   now() - interval '30 minutes', now() + interval '90 minutes', 5, 0),
  ('ab000000-0000-0000-0000-0000000006a0', 'ab000000-0000-0000-0000-0000000005a1', 'ab000000-0000-0000-0000-0000000000a1', 'Setup',
   now() - interval '30 minutes', now() + interval '90 minutes', 5, 0);
set role anon;
do $$
declare
  r  jsonb;
  ev jsonb;
begin
  r := public.org_page_listing(current_setting('orgpage.slug'));
  select x into ev from jsonb_array_elements(r -> 'events') x where x ->> 'slug' = 'ab-today';
  assert ev is not null and (ev ->> 'happening_now')::boolean and ev -> 'soonest_shift' = 'null'::jsonb and (ev ->> 'open_spots')::int = 0,
         'org page: an event with only a shift under way is listed as happening now, with nothing to sign up for: ' || coalesce(ev::text, 'none');
  select x into ev from jsonb_array_elements(r -> 'events') x where x ->> 'slug' = 'ab-carnival';
  assert (ev ->> 'happening_now')::boolean and ev -> 'soonest_shift' ->> 'id' = 'ab000000-0000-0000-0000-0000000006a1'
         and (ev ->> 'open_spots')::int = 6,
         'org page: a shift under way is never the soonest shift or counted as open: ' || ev::text;
  r := public.org_page_listing(null, 'ab000000-0000-0000-0000-0000000000a2');
  assert not exists (select 1 from jsonb_array_elements(r -> 'events') x where x -> 'soonest_shift' ->> 'id' in
                       ('ab000000-0000-0000-0000-0000000006b6', 'ab000000-0000-0000-0000-0000000006a0')),
         'org page: the block never offers a shift under way';
end $$;
reset role;
delete from public.shifts where id in ('ab000000-0000-0000-0000-0000000006b6', 'ab000000-0000-0000-0000-0000000006a0');

-- The logo's address reads one value, only while the page is on.
update public.organizations set logo_path = 'ab000000-0000-0000-0000-000000000001/logo-1.png' where id = 'ab000000-0000-0000-0000-000000000001';
set role service_role;
do $$ begin
  assert public.org_page_logo(current_setting('orgpage.slug')) = 'ab000000-0000-0000-0000-000000000001/logo-1.png', 'org page: the logo while the page is on';
  assert public.org_page_logo('ab-riverside') is null, 'org page: no logo for a page that''s off';
  assert public.org_page_logo('no-such-page') is null, 'org page: no logo for an unknown address';
end $$;
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"000000ab-0000-0000-0000-000000000001","email":"abowner@example.com"}';
do $$ begin
  begin
    perform public.org_page_logo(current_setting('orgpage.slug'));
    assert false, 'org page: a signed-in person called org_page_logo';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
update public.organizations set logo_path = null where id = 'ab000000-0000-0000-0000-000000000001';

-- Each event's switch. A Co-host of one event, a Volunteer Lead, and a Coordinator can't change it, through the
-- function or directly; a Co-host of every event can, through the function only. Other kinds never go on.
set role authenticated;
set request.jwt.claims = '{"sub":"000000ab-0000-0000-0000-000000000003","email":"abone@example.com"}';
do $$
declare
  r jsonb;
begin
  begin
    perform public.set_event_on_org_page('ab000000-0000-0000-0000-0000000000a1', false);
    assert false, 'org page: a Co-host of one event flipped the switch through the function';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.events set on_org_page = false where id = 'ab000000-0000-0000-0000-0000000000a1';
    assert false, 'org page: a Co-host of one event flipped the switch directly';
  exception when insufficient_privilege then null;
  end;
  -- ...but can still change their event's other details.
  update public.events set venue_name = 'Maple Grove Gym' where id = 'ab000000-0000-0000-0000-0000000000a1';
  assert found, 'org page: a Co-host of one event still edits the event';
  -- Their event's status: read-only, with the Account Host to ask.
  r := public.event_org_page_status('ab000000-0000-0000-0000-0000000000a1');
  assert (r ->> 'on_org_page')::boolean and (r ->> 'listed')::boolean and not (r ->> 'can_change')::boolean
         and (r ->> 'page_on')::boolean and r ->> 'reason' is null
         and r -> 'account_host' ->> 'name' = 'Paula Page' and r -> 'account_host' ->> 'email' = 'abowner@example.com'
         and r ->> 'page_slug' = current_setting('orgpage.slug'),
         'org page: a Co-host of one event sees the switch read-only, and who to ask: ' || r::text;
  begin
    perform public.event_org_page_status('ab000000-0000-0000-0000-0000000000a5');
    assert false, 'org page: a Co-host of one event read another event''s status';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"000000ab-0000-0000-0000-000000000004","email":"ablead@example.com"}';
do $$
begin
  begin
    perform public.set_event_on_org_page('ab000000-0000-0000-0000-0000000000a1', false);
    assert false, 'org page: a Volunteer Lead flipped the switch';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.events set on_org_page = false where id = 'ab000000-0000-0000-0000-0000000000a1';
    assert not found, 'org page: a Volunteer Lead flipped the switch directly';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.event_org_page_status('ab000000-0000-0000-0000-0000000000a1');
    assert false, 'org page: a Volunteer Lead read the event''s page status';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"000000ab-0000-0000-0000-000000000005","email":"abcoord@example.com"}';
do $$
begin
  begin
    perform public.set_event_on_org_page('ab000000-0000-0000-0000-0000000000a1', false);
    assert false, 'org page: a Coordinator flipped the switch';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.events set on_org_page = false where id = 'ab000000-0000-0000-0000-0000000000a1';
    assert not found, 'org page: a Coordinator flipped the switch directly';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"000000ab-0000-0000-0000-000000000006","email":"abother@example.com"}';
do $$
begin
  begin
    perform public.set_event_on_org_page('ab000000-0000-0000-0000-0000000000a1', false);
    assert false, 'org page: another account''s host flipped the switch';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"000000ab-0000-0000-0000-000000000002","email":"abevery@example.com"}';
do $$
declare
  r jsonb;
begin
  r := public.set_event_on_org_page('ab000000-0000-0000-0000-0000000000a5', true);
  assert (r ->> 'on_org_page')::boolean and (r ->> 'listed')::boolean and (r ->> 'can_change')::boolean,
         'org page: a Co-host of every event switches an event on: ' || r::text;
  r := public.set_event_on_org_page('ab000000-0000-0000-0000-0000000000a5', false);
  assert not (r ->> 'on_org_page')::boolean and r ->> 'reason' = 'switched_off', 'org page: and off again, with why';
  begin
    update public.events set on_org_page = true where id = 'ab000000-0000-0000-0000-0000000000a5';
    assert false, 'org page: the switch changed by a direct update, not the function';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.set_event_on_org_page('ab000000-0000-0000-0000-0000000000a4', true);
    assert false, 'org page: a meeting was switched on';
  exception when sqlstate 'P0001' then null;
  end;
  -- Why each one isn't listed.
  assert public.event_org_page_status('ab000000-0000-0000-0000-0000000000a3') ->> 'reason' = 'draft', 'org page: reason draft';
  assert public.event_org_page_status('ab000000-0000-0000-0000-0000000000a4') ->> 'reason' = 'kind', 'org page: reason kind';
  assert public.event_org_page_status('ab000000-0000-0000-0000-0000000000a6') ->> 'reason' = 'full', 'org page: reason full';
  assert public.event_org_page_status('ab000000-0000-0000-0000-0000000000a7') ->> 'reason' = 'over', 'org page: reason over';
  assert public.event_org_page_status('ab000000-0000-0000-0000-0000000000a9') ->> 'reason' = 'fair_day', 'org page: reason fair day';
  assert public.event_org_page_status('ab000000-0000-0000-0000-0000000000b1') ->> 'reason' = 'signup_closed', 'org page: reason closed';
  assert public.event_org_page_status('ab000000-0000-0000-0000-0000000000b2') ->> 'reason' = 'full', 'org page: ended shifts don''t count';
  assert public.event_org_page_status('ab000000-0000-0000-0000-0000000000b5') ->> 'reason' = 'later', 'org page: reason more than a year out';
end $$;
reset role;
-- The database refuses other kinds outright, and changing an event's kind takes it off.
do $$
begin
  begin
    update public.events set on_org_page = true where id = 'ab000000-0000-0000-0000-0000000000a4';
    assert false, 'org page: a meeting was put on the page by the server';
  exception when check_violation then null;
  end;
  update public.events set event_type = 'band_contest' where id = 'ab000000-0000-0000-0000-0000000000b3';
  assert (select not on_org_page from public.events where id = 'ab000000-0000-0000-0000-0000000000b3'),
         'org page: changing an event''s kind takes it off the page';
  update public.events set event_type = 'volunteer' where id = 'ab000000-0000-0000-0000-0000000000b3';
end $$;

-- New events: the Account Host's start on the page (duplicate_event too); other kinds don't; anyone else's start
-- off, waiting for review, until the Account Host chooses.
set role authenticated;
set request.jwt.claims = '{"sub":"000000ab-0000-0000-0000-000000000001","email":"abowner@example.com"}';
do $$
declare
  r   jsonb;
  new_id uuid;
begin
  insert into public.events (organization_id, name, slug, event_type, starts_on, ends_on, window_start, window_end, venue_address, on_org_page)
  values ('ab000000-0000-0000-0000-000000000001', 'Winter Coat Drive', 'ab-coats', 'volunteer', current_date + 50, current_date + 50,
          now() + interval '50 days', now() + interval '50 days 3 hours', '1 School Rd', false)
  returning id into new_id;
  assert (select on_org_page and not org_page_needs_review from public.events where id = new_id),
         'org page: the Account Host''s new volunteer event starts on the page';
  insert into public.events (organization_id, name, slug, event_type, starts_on, ends_on, window_start, window_end, venue_address, on_org_page)
  values ('ab000000-0000-0000-0000-000000000001', 'Budget Meeting', 'ab-budget', 'meeting', current_date + 50, current_date + 50,
          now() + interval '50 days', now() + interval '50 days 1 hour', '1 School Rd', true)
  returning id into new_id;
  assert (select not on_org_page and not org_page_needs_review from public.events where id = new_id),
         'org page: a new meeting never starts on the page';
  r := public.duplicate_event('ab000000-0000-0000-0000-0000000000a1', current_date + 60, 'Fall Carnival Again', gen_random_uuid());
  assert (select on_org_page from public.events where id = (r ->> 'event_id')::uuid), 'org page: a duplicated event starts on the page';
end $$;
reset role;
-- Made by someone who isn't the Account Host or a Co-host of every event (a Co-host of one event, written past the
-- insert policy here): off, waiting for review.
set request.jwt.claims = '{"sub":"000000ab-0000-0000-0000-000000000003","email":"abone@example.com"}';
insert into public.events (id, organization_id, name, slug, event_type, starts_on, ends_on, window_start, window_end, venue_address, on_org_page)
values ('ab000000-0000-0000-0000-0000000000d1', 'ab000000-0000-0000-0000-000000000001', 'Teacher Lunch', 'ab-lunch', 'volunteer',
        current_date + 45, current_date + 45, now() + interval '45 days', now() + interval '45 days 2 hours', '1 School Rd', true);
do $$ begin
  assert (select not on_org_page and org_page_needs_review from public.events where id = 'ab000000-0000-0000-0000-0000000000d1'),
         'org page: someone else''s new event starts off, waiting for review';
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"000000ab-0000-0000-0000-000000000001","email":"abowner@example.com"}';
do $$
declare
  r jsonb;
begin
  r := public.org_page_summary('ab000000-0000-0000-0000-000000000001');
  assert (r ->> 'new_to_review')::int = 1, 'org page: one new event to review: ' || r::text;
  r := public.set_event_on_org_page('ab000000-0000-0000-0000-0000000000d1', false);
  assert not (r ->> 'needs_review')::boolean, 'org page: choosing marks it reviewed';
  r := public.org_page_summary('ab000000-0000-0000-0000-000000000001');
  assert (r ->> 'new_to_review')::int = 0 and r ->> 'blocked' is null, 'org page: nothing left to review';
end $$;
reset role;

-- Help anytime: the Account Host and Co-hosts of every event only, with the checks; an item leaves the page after
-- its end date.
set role authenticated;
set request.jwt.claims = '{"sub":"000000ab-0000-0000-0000-000000000002","email":"abevery@example.com"}';
do $$
declare
  r jsonb;
begin
  insert into public.org_help_items (organization_id, title, note, link, ends_on)
  values ('ab000000-0000-0000-0000-000000000001', '  Classroom wish list ', 'Tissues and markers', 'https://www.amazon.com/hz/wishlist/ls/X1',
          current_date + 10);
  begin
    insert into public.org_help_items (organization_id, title, ends_on) values ('ab000000-0000-0000-0000-000000000001', 'Old', current_date - 2);
    assert false, 'org page: a help item with a past end date';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    insert into public.org_help_items (organization_id, title, ends_on) values ('ab000000-0000-0000-0000-000000000001', 'No end', null);
    assert false, 'org page: a help item with no end date';
  exception when not_null_violation then null;
  end;
  begin
    insert into public.org_help_items (organization_id, title, link, ends_on)
    values ('ab000000-0000-0000-0000-000000000001', 'Plain link', 'http://example.com', current_date + 3);
    assert false, 'org page: a help item with an http link';
  exception when check_violation then null;
  end;
  begin
    insert into public.org_help_items (organization_id, title, link, ends_on)
    values ('ab000000-0000-0000-0000-000000000001', 'Tricky link', 'https://amazon.com@evil.example/list', current_date + 3);
    assert false, 'org page: a help item link with "@" before the first "/"';
  exception when check_violation then null;
  end;
  begin
    insert into public.org_help_items (organization_id, title, link, ends_on)
    values ('ab000000-0000-0000-0000-000000000001', 'Tricky link', 'https://a.b@evil.example', current_date + 3);
    assert false, 'org page: a help item link with "@" in the host';
  exception when check_violation then null;
  end;
  begin
    insert into public.org_help_items (organization_id, title, ends_on)
    values ('ab000000-0000-0000-0000-000000000001', 'Yesterday', (now() at time zone 'America/Chicago')::date - 1);
    assert false, 'org page: a new help item that already ended';
  exception when sqlstate 'P0001' then null;
  end;
  begin
    insert into public.org_help_items (organization_id, title, ends_on) values ('ab000000-0000-0000-0000-000000000001', repeat('x', 81), current_date + 3);
    assert false, 'org page: a help item title over 80 characters';
  exception when check_violation then null;
  end;
  begin
    insert into public.org_help_items (organization_id, title, note, ends_on)
    values ('ab000000-0000-0000-0000-000000000001', 'Long note', repeat('x', 201), current_date + 3);
    assert false, 'org page: a help item note over 200 characters';
  exception when check_violation then null;
  end;
  begin
    insert into public.org_help_items (organization_id, title, ends_on) values ('ab000000-0000-0000-0000-000000000002', 'Not mine', current_date + 3);
    assert false, 'org page: a help item on another account';
  exception when insufficient_privilege then null;
  end;
  r := public.org_page_summary('ab000000-0000-0000-0000-000000000001');
  assert (r ->> 'help_active')::int = 1 and r -> 'help_ending_soonest' ->> 'title' = 'Classroom wish list',
         'org page: the summary has the soonest help item ending: ' || r::text;
end $$;
set request.jwt.claims = '{"sub":"000000ab-0000-0000-0000-000000000003","email":"abone@example.com"}';
do $$ begin
  assert (select count(*) from public.org_help_items) = 0, 'org page: a Co-host of one event can''t see Help anytime';
  update public.org_help_items set title = 'Hijacked';
  assert not found, 'org page: a Co-host of one event can''t change Help anytime';
  delete from public.org_help_items;
  assert not found, 'org page: a Co-host of one event can''t remove Help anytime';
end $$;
set request.jwt.claims = '{"sub":"000000ab-0000-0000-0000-000000000004","email":"ablead@example.com"}';
do $$ begin
  assert (select count(*) from public.org_help_items) = 0, 'org page: a Volunteer Lead can''t see Help anytime';
  begin
    insert into public.org_help_items (organization_id, title, ends_on) values ('ab000000-0000-0000-0000-000000000001', 'Lead item', current_date + 3);
    assert false, 'org page: a Volunteer Lead added a help item';
  exception when insufficient_privilege then null;
  end;
end $$;
set request.jwt.claims = '{"sub":"000000ab-0000-0000-0000-000000000006","email":"abother@example.com"}';
do $$ begin
  assert (select count(*) from public.org_help_items) = 0, 'org page: another account''s host can''t see Help anytime';
end $$;
set request.jwt.claims = '{"sub":"000000ab-0000-0000-0000-000000000007","email":"abteacher@example.com"}';
do $$ begin
  begin
    insert into public.org_help_items (organization_id, title, ends_on) values ('ab000000-0000-0000-0000-000000000003', 'Supplies', current_date + 3);
    assert false, 'org page: a teacher account added a help item';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
-- One that ended yesterday (written as it was then) doesn't show; the one through next week does. "End today" keeps
-- it showing through today.
set session_replication_role = replica;
insert into public.org_help_items (organization_id, title, ends_on)
values ('ab000000-0000-0000-0000-000000000001', 'Yesterday''s raffle', (now() at time zone 'America/Chicago')::date - 1);
set session_replication_role = origin;
set role anon;
do $$
declare
  r jsonb;
begin
  r := public.org_page_listing(current_setting('orgpage.slug'));
  assert jsonb_array_length(r -> 'help') = 1 and r -> 'help' -> 0 ->> 'title' = 'Classroom wish list'
         and r -> 'help' -> 0 ->> 'link' = 'https://www.amazon.com/hz/wishlist/ls/X1',
         'org page: only help items through their end date show: ' || (r -> 'help')::text;
  assert array(select jsonb_object_keys(r -> 'help' -> 0) order by 1) = array['ends_on', 'id', 'link', 'note', 'title'],
         'org page: only these facts about each help item';
end $$;
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"000000ab-0000-0000-0000-000000000001","email":"abowner@example.com"}';
do $$ begin
  update public.org_help_items set ends_on = (now() at time zone 'America/Chicago')::date where title = 'Classroom wish list';
  assert found, 'org page: End today';
end $$;
reset role;
set role anon;
do $$ begin
  assert jsonb_array_length(public.org_page_listing(current_setting('orgpage.slug')) -> 'help') = 1, 'org page: an item ending today shows today';
end $$;
reset role;
-- "Take off the page now": an update may set yesterday (it leaves the page at once), but not earlier; Undo puts the
-- end date back. A link with a path after the host is still fine.
set role authenticated;
set request.jwt.claims = '{"sub":"000000ab-0000-0000-0000-000000000001","email":"abowner@example.com"}';
do $$
declare
  today date := (now() at time zone 'America/Chicago')::date;
begin
  update public.org_help_items set ends_on = today - 1 where title = 'Classroom wish list';
  assert found, 'org page: Take off the page now';
  assert jsonb_array_length(public.org_page_listing(current_setting('orgpage.slug')) -> 'help') = 0, 'org page: taken off at once';
  assert (select count(*) from public.org_help_items where title = 'Classroom wish list') = 1, 'org page: still listed for the organizer';
  begin
    update public.org_help_items set ends_on = today - 2 where title = 'Classroom wish list';
    assert false, 'org page: an end date two days ago';
  exception when sqlstate 'P0001' then null;
  end;
  update public.org_help_items set ends_on = today where title = 'Classroom wish list';
  assert jsonb_array_length(public.org_page_listing(current_setting('orgpage.slug')) -> 'help') = 1, 'org page: Undo shows it again';
  update public.org_help_items set link = 'https://www.amazon.com/hz/wishlist/ls/X1?x=a@b' where title = 'Classroom wish list';
  assert found, 'org page: an "@" after the first "/" is fine';
  update public.org_help_items set link = 'https://www.amazon.com/hz/wishlist/ls/X1' where title = 'Classroom wish list';
end $$;
reset role;

-- The "sign-up closed" note's contact: the page's contact while the page is on, else a typed reply-to, never the
-- creator's sign-in email. Server only.
update public.events set created_by = '000000ab-0000-0000-0000-000000000001' where id = 'ab000000-0000-0000-0000-0000000000b1';
set role authenticated;
set request.jwt.claims = '{"sub":"000000ab-0000-0000-0000-000000000001","email":"abowner@example.com"}';
do $$ begin
  begin
    perform public.signup_closed_contact('ab000000-0000-0000-0000-0000000000b1');
    assert false, 'org page: a signed-in person read the closed note''s contact';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set role anon;
do $$ begin
  begin
    perform public.signup_closed_contact('ab000000-0000-0000-0000-0000000000b1');
    assert false, 'org page: anon read the closed note''s contact directly';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set role service_role;
do $$ begin
  assert public.signup_closed_contact('ab000000-0000-0000-0000-0000000000b1') = 'hello@maplegrove.example',
         'org page: the closed note shows the page''s contact while the page is on';
end $$;
reset role;
update public.organizations set org_page_on = false, org_page_on_since = null where id = 'ab000000-0000-0000-0000-000000000001';
set role service_role;
do $$ begin
  assert public.signup_closed_contact('ab000000-0000-0000-0000-0000000000b1') is null,
         'org page: with the page off and no reply-to, no contact (never the creator''s email)';
end $$;
reset role;
insert into public.event_email_settings (event_id, replies, reply_to) values ('ab000000-0000-0000-0000-0000000000b1', true, null);
set role service_role;
do $$ begin
  assert public.signup_closed_contact('ab000000-0000-0000-0000-0000000000b1') is null,
         'org page: replies on but nothing typed: still not the creator''s email';
end $$;
reset role;
update public.event_email_settings set reply_to = 'carwash@maplegrove.example' where event_id = 'ab000000-0000-0000-0000-0000000000b1';
set role service_role;
do $$ begin
  assert public.signup_closed_contact('ab000000-0000-0000-0000-0000000000b1') = 'carwash@maplegrove.example',
         'org page: a typed reply-to when the page is off';
end $$;
reset role;
update public.organizations set org_page_on = true, org_page_on_since = now() where id = 'ab000000-0000-0000-0000-000000000001';

-- Carrying details over: server only; nothing for unrelated tokens; never someone the booker added; a manage
-- token only from the sign-up that made the person (typing someone else's email gives nothing back); no phone
-- once the event is past its 10-day keep.
set role authenticated;
set request.jwt.claims = '{"sub":"000000ab-0000-0000-0000-000000000001","email":"abowner@example.com"}';
do $$ begin
  begin
    perform * from public.pass_contact(array[gen_random_uuid()], '{}', 'ab000000-0000-0000-0000-0000000000a1');
    assert false, 'org page: a signed-in person called pass_contact';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set role anon;
do $$ begin
  begin
    perform * from public.pass_contact(array[gen_random_uuid()], '{}', 'ab000000-0000-0000-0000-0000000000a1');
    assert false, 'org page: anon called pass_contact';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set role service_role;
do $$
declare
  r record;
  booker_token uuid := (select access_token from public.volunteers where id = 'ab000000-0000-0000-0000-0000000008a1');
  kid_token    uuid := (select access_token from public.volunteers where id = 'ab000000-0000-0000-0000-0000000008a2');
  lena_token   uuid := (select access_token from public.volunteers where id = 'ab000000-0000-0000-0000-0000000008b4');
  booker_shift uuid := (select manage_token from public.volunteer_assignments where id = 'ab000000-0000-0000-0000-0000000009a1');
  kid_shift    uuid := (select manage_token from public.volunteer_assignments where id = 'ab000000-0000-0000-0000-0000000009a2');
  rosa_shift   uuid := (select manage_token from public.volunteer_assignments where id = 'ab000000-0000-0000-0000-0000000009a3');
begin
  assert not exists (select 1 from public.pass_contact(array[gen_random_uuid()], array[gen_random_uuid()], 'ab000000-0000-0000-0000-0000000000a2')),
         'org page: pass_contact gives nothing for unrelated tokens';
  assert not exists (select 1 from public.pass_contact(array[kid_token], array[kid_shift], 'ab000000-0000-0000-0000-0000000000a2')),
         'org page: pass_contact never gives someone the booker added';
  assert not exists (select 1 from public.pass_contact('{}', array[rosa_shift], 'ab000000-0000-0000-0000-0000000000a2')),
         'org page: a shift added to someone else''s email doesn''t hand back their details';
  select * into r from public.pass_contact('{}', array[booker_shift, kid_shift], 'ab000000-0000-0000-0000-0000000000a2');
  assert r.full_name = 'Priya Parent' and r.email = 'priya@example.com' and r.phone = '+15125550142' and not r.minor
         and r.event_id = 'ab000000-0000-0000-0000-0000000000a1' and r.event_slug = 'ab-carnival',
         'org page: pass_contact gives the booker''s own details';
  select * into r from public.pass_contact(array[booker_token, lena_token], '{}', 'ab000000-0000-0000-0000-0000000000a2');
  assert r.full_name = 'Priya Parent', 'org page: the most recent booker comes first';
  select * into r from public.pass_contact(array[lena_token], '{}', 'ab000000-0000-0000-0000-0000000000a2');
  assert r.full_name = 'Lena Longago' and r.phone is null, 'org page: no phone once the event is past its 10-day keep';
end $$;
reset role;
-- Only the same account's sign-ups carry over: on a shared device, Riverside's sign-up never fills in Maple Grove's
-- form (or the other way round).
insert into public.volunteers (id, event_id, full_name, email, phone, minor, contact_id, created_at) values
  ('ab000000-0000-0000-0000-0000000008c1', 'ab000000-0000-0000-0000-0000000000c1', 'Rita Riverside', 'rita@example.com', '+15125550111', false, null,
   now() - interval '1 hour');
set role service_role;
do $$
declare
  r record;
  rita_token   uuid := (select access_token from public.volunteers where id = 'ab000000-0000-0000-0000-0000000008c1');
  booker_token uuid := (select access_token from public.volunteers where id = 'ab000000-0000-0000-0000-0000000008a1');
begin
  assert not exists (select 1 from public.pass_contact(array[rita_token], '{}', 'ab000000-0000-0000-0000-0000000000a2')),
         'org page: another account''s sign-up doesn''t carry over';
  select * into r from public.pass_contact(array[rita_token, booker_token], '{}', 'ab000000-0000-0000-0000-0000000000a2');
  assert r.full_name = 'Priya Parent', 'org page: the same account''s sign-up carries over, even when another''s is newer';
  select * into r from public.pass_contact(array[rita_token, booker_token], '{}', 'ab000000-0000-0000-0000-0000000000c1');
  assert r.full_name = 'Rita Riverside', 'org page: and on the other account''s form, only its own sign-up';
  assert not exists (select 1 from public.pass_contact(array[booker_token], '{}', gen_random_uuid())),
         'org page: an unknown event carries nothing over';
end $$;
reset role;
delete from public.volunteers where id = 'ab000000-0000-0000-0000-0000000008c1';

-- The names-free count: users can't read it or add to it; the server adds one per sign-up.
set role authenticated;
set request.jwt.claims = '{"sub":"000000ab-0000-0000-0000-000000000001","email":"abowner@example.com"}';
do $$ begin
  begin
    perform 1 from public.help_link_signups;
    assert false, 'org page: a host read the sign-up count';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.bump_help_link_signup('ab000000-0000-0000-0000-0000000000a1', 'org_page');
    assert false, 'org page: a host added to the sign-up count';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set role anon;
do $$ begin
  begin
    perform 1 from public.help_link_signups;
    assert false, 'org page: anon read the sign-up count';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.bump_help_link_signup('ab000000-0000-0000-0000-0000000000a1', 'org_page');
    assert false, 'org page: anon added to the sign-up count';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set role service_role;
do $$ begin
  perform public.bump_help_link_signup('ab000000-0000-0000-0000-0000000000a1', 'more_ways');
  perform public.bump_help_link_signup('ab000000-0000-0000-0000-0000000000a2', 'more_ways');
  perform public.bump_help_link_signup('ab000000-0000-0000-0000-0000000000a1', 'direct');
  assert (select signups from public.help_link_signups where organization_id = 'ab000000-0000-0000-0000-000000000001' and source = 'more_ways') = 2,
         'org page: the server counts sign-ups by source';
  assert (select count(*) from public.help_link_signups where organization_id = 'ab000000-0000-0000-0000-000000000001') = 2,
         'org page: one row per day and source';
  -- The confirm step counts on its own.
  perform public.bump_help_link_signup('ab000000-0000-0000-0000-0000000000a1', 'more_ways_confirm');
  perform public.bump_help_link_signup('ab000000-0000-0000-0000-0000000000a1', 'org_page_confirm');
  assert (select count(*) from public.help_link_signups where organization_id = 'ab000000-0000-0000-0000-000000000001') = 4,
         'org page: the confirm step''s sign-ups are counted apart';
  begin
    perform public.bump_help_link_signup('ab000000-0000-0000-0000-0000000000a1', 'email');
    assert false, 'org page: an unknown source was counted';
  exception when sqlstate 'P0001' then null;
  end;
end $$;
reset role;

-- Clean up.
set role service_role;
select set_config('app.cleaning_up', 'on', false);
delete from public.events where organization_id in ('ab000000-0000-0000-0000-000000000001', 'ab000000-0000-0000-0000-000000000002',
                                                    'ab000000-0000-0000-0000-000000000003');
select set_config('app.cleaning_up', 'off', false);
reset role;
delete from public.organizations where id in ('ab000000-0000-0000-0000-000000000001', 'ab000000-0000-0000-0000-000000000002',
                                              'ab000000-0000-0000-0000-000000000003');

-- ---------------------------------------------------------------------------
-- The pricing page (20270211000000_pricing_page.sql): the page switch, the one public read, the admin
-- switches, upgrade suggestions that skip hidden and retired packages, and requests from the page.
-- ---------------------------------------------------------------------------
reset role;
create temp table pricing_before as select code, show_on_website, best_for, recommended, retired_at from public.plan_tiers;
grant select on pricing_before to anon, authenticated, service_role;
update public.plan_tiers set recommended = false;
update public.plan_tiers set show_on_website = false, best_for = null;
update public.plan_tiers set retired_at = null where code in ('schedule', 'volunteer', 'event', 'district');
update public.plan_tiers set price_month_cents = 3000, price_year_cents = 24000 where code = 'volunteer';
update public.plan_tiers set price_month_cents = 700, price_year_cents = 6000, teacher_month_cents = 600, teacher_year_cents = 4800
 where code = 'schedule';
update public.plan_tiers set teacher_year_cents = 99900 where code = 'event'; -- not a teacher-rate package: never shown
update public.site_settings set pricing_page_live = false;
insert into auth.users (id, email, raw_user_meta_data) values
  ('ac000000-0000-0000-0000-000000000001', 'pricehost@example.com', '{"full_name":"Priya Price"}'),
  ('ac000000-0000-0000-0000-000000000002', 'priceco@example.com', '{"full_name":"Cole Price"}'),
  ('ac000000-0000-0000-0000-000000000003', 'priceadmin@example.com', '{"full_name":"Ada Admin"}');
insert into public.platform_admins (user_id) values ('ac000000-0000-0000-0000-000000000003');
insert into public.organizations (id, name, slug, subscription_status, free_until)
values ('ac000000-0000-0000-0000-0000000000a1', 'Price Boosters', 'price-boosters', 'comped', date '2099-01-01');
insert into public.organization_members (organization_id, user_id, role) values
  ('ac000000-0000-0000-0000-0000000000a1', 'ac000000-0000-0000-0000-000000000001', 'owner'),
  ('ac000000-0000-0000-0000-0000000000a1', 'ac000000-0000-0000-0000-000000000002', 'admin');
select set_config('app.package_change', 'on', false);
update public.organizations set package = 'schedule' where id = 'ac000000-0000-0000-0000-0000000000a1';
select set_config('app.package_change', 'off', false);

-- Visitors: no packages table, no settings, and nothing from pricing_page() while the page is off.
set role anon;
set request.jwt.claims = '{}';
do $$
declare ok boolean := false;
begin
  begin
    perform 1 from public.plan_tiers;
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'pricing: a visitor can''t read the packages table';
  ok := false;
  begin
    perform 1 from public.site_settings;
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'pricing: a visitor can''t read site settings';
  assert public.pricing_page() is null, 'pricing: the page is hidden from visitors until it''s switched on';
end $$;

-- A host: still reads packages, but can't read or change site settings, preview the page, or use the admin switches.
set role authenticated;
set request.jwt.claims = '{"sub":"ac000000-0000-0000-0000-000000000001","email":"pricehost@example.com"}';
do $$
declare ok boolean := false;
begin
  assert not exists (select 1 from public.plan_tiers where code = 'volunteer'), 'pricing: a host can''t read package prices, monthly prices, or hidden packages';
  assert public.pricing_page() is null, 'pricing: a host doesn''t get the admin preview';
  begin
    update public.site_settings set pricing_page_live = true;
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'pricing: a host can''t switch the page on directly';
  ok := false;
  begin
    perform public.admin_set_pricing_page(true, null);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'pricing: a host can''t switch the page on';
  ok := false;
  begin
    perform public.admin_set_package_website('volunteer', true, null, true, null);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'pricing: a host can''t show a package';
  ok := false;
  begin
    perform public.admin_set_pass_shown('pass_fair', true, null);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'pricing: a host can''t show a pass';
  ok := false;
  begin
    update public.plan_tiers set show_on_website = true where code = 'volunteer';
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'pricing: a host can''t write website fields directly';
end $$;

-- An admin: going live needs a package card; then shows packages and passes and moves Recommended.
set request.jwt.claims = '{"sub":"ac000000-0000-0000-0000-000000000003","email":"priceadmin@example.com"}';
do $$
declare
  ok boolean := false;
  msg text;
  page jsonb;
begin
  page := public.pricing_page();
  assert page is not null and page ->> 'live' = 'false', 'pricing: an admin previews the hidden page, marked not live';
  assert jsonb_array_length(page -> 'packages') = 0 and jsonb_array_length(page -> 'passes') = 0, 'pricing: nothing shown yet';
  begin
    perform public.admin_set_pricing_page(true, 'Too soon');
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like 'Show at least one package%', 'pricing: the page can''t go live with no package cards';
  -- Free and retired packages never show as a card; neither does one with no kinds of event.
  ok := false;
  begin
    perform public.admin_set_package_website('free', true, null, false, null);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'pricing: Free can''t be a card';
  ok := false;
  begin
    perform public.admin_set_package_website('free_teacher', false, null, true, null);
    perform public.admin_set_package_website('free_teacher', true, null, true, null);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok and not (select recommended from public.plan_tiers where code = 'free_teacher'), 'pricing: Free Teacher can''t be recommended';
  ok := false;
  begin
    perform public.admin_set_package_website('volunteer', true, repeat('x', 121), false, null);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'pricing: "Best for" is 120 characters at most';

  perform public.admin_set_package_website('volunteer', true, E'  Booster clubs\nthat run volunteer events  ', true, 'Launch');
  perform public.admin_set_package_website('schedule', true, null, false, null);
  perform public.admin_set_package_website('event', true, 'Groups that run every kind of event', false, null);
  assert (select best_for from public.plan_tiers where code = 'volunteer') = 'Booster clubs that run volunteer events',
         'pricing: "Best for" is saved on one line';
  assert (select recommended from public.plan_tiers where code = 'volunteer'), 'pricing: an admin marks a package Recommended';
  perform public.admin_set_package_website('event', true, 'Groups that run every kind of event', true, null);
  assert (select array_agg(code) from public.plan_tiers where recommended) = '{event}', 'pricing: Recommended moves; only one package has it';
  assert exists (select 1 from public.admin_log where action = 'package_website_changed' and details ->> 'code' = 'event'
                   and details ->> 'recommended_moved_from' = 'Volunteer Command'),
         'pricing: the log says where Recommended moved from';
  -- Hiding a package takes Recommended off it.
  perform public.admin_set_package_website('volunteer', false, null, true, null);
  assert not (select show_on_website or recommended from public.plan_tiers where code = 'volunteer'), 'pricing: a hidden package isn''t recommended';
  perform public.admin_set_package_website('volunteer', true, 'Booster clubs that run volunteer events', false, null);

  perform public.admin_set_pass_shown('pass_band_contest', true, null);
  perform public.admin_set_pass_shown('pass_fair', true, null);
  perform public.admin_set_pass_shown('pass_fair', false, 'Not yet');
  assert exists (select 1 from public.admin_log where action = 'pass_hidden' and details ->> 'code' = 'pass_fair'), 'pricing: pass switches are logged';
  assert exists (select 1 from public.admin_log where action = 'package_website_changed' and details ->> 'note' = 'Launch'),
         'pricing: package website changes are logged';

  page := public.pricing_page();
  assert (select array_agg(p ->> 'code' order by (p ->> 'sort')::int) from jsonb_array_elements(page -> 'packages') p) = '{schedule,volunteer,event}',
         'pricing: shown packages, smallest first';
  assert (select array_agg(p ->> 'code') from jsonb_array_elements(page -> 'passes') p) = '{pass_band_contest}', 'pricing: only shown passes';
  assert (select p ->> 'event_type' from jsonb_array_elements(page -> 'passes') p) = 'band_contest', 'pricing: a pass says its kind of event';
  assert (select (p ->> 'price_year_cents')::int from jsonb_array_elements(page -> 'packages') p where p ->> 'code' = 'volunteer') = 24000,
         'pricing: the yearly price is public';
  assert (select (p ->> 'teacher_year_cents')::int from jsonb_array_elements(page -> 'packages') p where p ->> 'code' = 'schedule') = 4800,
         'pricing: the teacher yearly rate shows where the package has one';
  assert (select p -> 'teacher_year_cents' from jsonb_array_elements(page -> 'packages') p where p ->> 'code' = 'event') = 'null'::jsonb,
         'pricing: never a teacher price for a package without the teacher rate';
  assert page::text not like '%teacher_month%' and page::text not like '%retired%' and page::text not like '%organization%'
         and page::text not like '%show_on_website%', 'pricing: no teacher monthly prices, retirement, accounts, or switches in the public read';
  assert (select array_agg(p ->> 'code' order by (p ->> 'sort')::int) from jsonb_array_elements(page -> 'free') p) = '{free_teacher,free}',
         'pricing: Free and Free Teacher come as their own lines';
  assert (select count(*) from jsonb_array_elements(page -> 'free') p where p ? 'price_year_cents') = 0, 'pricing: the free lines have no price';

  perform public.admin_set_pricing_page(true, 'January 1');
  assert public.pricing_page() ->> 'live' = 'true', 'pricing: an admin switches the page on';
  assert exists (select 1 from public.admin_log where action = 'pricing_page_live' and details ->> 'note' = 'January 1'), 'pricing: going live is logged';
end $$;

-- Live: visitors get the same shown, public fields.
set role anon;
set request.jwt.claims = '{}';
do $$
declare page jsonb := public.pricing_page();
begin
  assert page ->> 'live' = 'true', 'pricing: a visitor reads the live page';
  assert (select count(*) from jsonb_array_elements(page -> 'packages')) = 3, 'pricing: a visitor sees the shown packages only';
  -- Monthly prices are public now (2026-12-04 decision 3); the teacher monthly price never is.
  assert (select (p ->> 'price_month_cents')::int from jsonb_array_elements(page -> 'packages') p where p ->> 'code' = 'volunteer') = 3000,
         'pricing: a visitor sees a package''s monthly price';
  assert page::text not like '%teacher_month%', 'pricing: a visitor never sees teacher monthly prices';
end $$;
-- A price of 0 isn't a price: it comes back empty, so the page says "Ask us".
reset role;
update public.plan_tiers set price_cents = 0 where code = 'pass_band_contest';
update public.plan_tiers set price_year_cents = 0, teacher_year_cents = 0 where code = 'schedule';
set role anon;
do $$
declare page jsonb := public.pricing_page();
begin
  assert (select p -> 'price_cents' from jsonb_array_elements(page -> 'passes') p where p ->> 'code' = 'pass_band_contest') = 'null'::jsonb,
         'pricing: a $0 pass has no price on the page';
  assert (select p -> 'price_year_cents' = 'null'::jsonb and p -> 'teacher_year_cents' = 'null'::jsonb
            from jsonb_array_elements(page -> 'packages') p where p ->> 'code' = 'schedule'),
         'pricing: a $0 package has no price on the page';
end $$;
reset role;
update public.plan_tiers set price_cents = 15000 where code = 'pass_band_contest';
update public.plan_tiers set price_year_cents = 6000, teacher_year_cents = 4800 where code = 'schedule';

-- Retiring, copying, and hiding the last card.
set role authenticated;
set request.jwt.claims = '{"sub":"ac000000-0000-0000-0000-000000000003","email":"priceadmin@example.com"}';
do $$
declare
  ok boolean := false;
  msg text;
  copy_code text;
begin
  perform public.admin_set_package_website('volunteer', true, 'Booster clubs that run volunteer events', true, null);
  perform public.admin_set_package_retired('volunteer', true, null);
  assert (select not show_on_website and not recommended from public.plan_tiers where code = 'volunteer'),
         'pricing: retiring a package hides it and takes off Recommended';
  assert not exists (select 1 from jsonb_array_elements(public.pricing_page() -> 'packages') p where p ->> 'code' = 'volunteer'),
         'pricing: a retired package is never on the page';
  begin
    perform public.admin_set_package_website('volunteer', true, null, false, null);
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like '%retired%', 'pricing: a retired package can''t be shown';
  perform public.admin_set_package_retired('volunteer', false, null);
  assert not (select show_on_website from public.plan_tiers where code = 'volunteer'), 'pricing: a package brought back stays hidden';

  copy_code := public.admin_create_package('Booster Price Command', 'event', null);
  assert (select not show_on_website and best_for is null and not recommended from public.plan_tiers where code = copy_code),
         'pricing: a copied package starts hidden, with no "Best for" and not recommended';
  perform public.admin_set_package_retired(copy_code, true, null);

  -- The last card on a live page can't be hidden.
  perform public.admin_set_package_website('schedule', false, null, false, null);
  ok := false;
  begin
    perform public.admin_set_package_website('event', false, null, false, null);
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like '%last package on the live pricing page%', 'pricing: the live page keeps at least one card';
  perform public.admin_set_package_website('schedule', true, null, false, null);

  -- Nor retired, nor left with no kinds of event (which takes it off the page too).
  perform public.admin_set_package_website('event', false, null, false, null);
  ok := false;
  begin
    perform public.admin_set_package_retired('schedule', true, null);
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like 'Schedule Command is the last package on the live pricing page%', 'pricing: the last card can''t be retired off a live page';
  assert (select retired_at is null and show_on_website from public.plan_tiers where code = 'schedule'), 'pricing: and it stays as it was';
  ok := false;
  begin
    perform public.admin_update_package('schedule', '{}', '{}', 2, false, false, null);
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like '%needs at least one kind of event%', 'pricing: the last card can''t lose every kind of event';
  perform public.admin_set_package_website('event', true, 'Groups that run every kind of event', false, null);
end $$;
reset role;
do $$
declare ok boolean := false;
begin
  update public.plan_tiers set recommended = true where code = 'event';
  begin
    update public.plan_tiers set recommended = true where code = 'schedule';
  exception when unique_violation then ok := true;
  end;
  assert ok, 'pricing: the database allows one Recommended package';
  ok := false;
  begin
    update public.plan_tiers set best_for = E'Two\nlines' where code = 'schedule';
  exception when check_violation then ok := true;
  end;
  assert ok, 'pricing: "Best for" has no line breaks';
  ok := false;
  begin
    update public.plan_tiers set show_on_website = true where code = 'free';
  exception when check_violation then ok := true;
  end;
  assert ok, 'pricing: the database never shows Free as a card';
end $$;

-- Weekly hours: admin_update_package changes them, and admin_package_impact says who's using them.
set session_replication_role = replica;
insert into public.events (id, organization_id, name, slug, status, event_type, starts_on, ends_on, window_start, window_end, venue_address)
values ('ac000000-0000-0000-0000-0000000000e1', 'ac000000-0000-0000-0000-0000000000a1', 'Spring Conferences', 'price-conf', 'published',
        'conference', current_date + 5, current_date + 30, now() + interval '5 days', now() + interval '30 days', '1 School Rd');
insert into public.conference_settings (event_id, schedule) values ('ac000000-0000-0000-0000-0000000000e1', 'weekly');
set session_replication_role = origin;
set role authenticated;
set request.jwt.claims = '{"sub":"ac000000-0000-0000-0000-000000000001","email":"pricehost@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.admin_update_package('schedule', '{volunteer,meeting,conference}', '{volunteer}', 2, false, false, null, false);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'pricing: a host can''t change weekly hours';
end $$;
set request.jwt.claims = '{"sub":"ac000000-0000-0000-0000-000000000003","email":"priceadmin@example.com"}';
do $$
declare
  t public.plan_tiers;
  impact jsonb;
begin
  select * into t from public.plan_tiers where code = 'schedule';
  impact := public.admin_package_impact('schedule', 'weekly_hours', 'no', null);
  assert impact -> 'affected' -> 0 ->> 'name' = 'Price Boosters' and impact -> 'affected' -> 0 ->> 'detail' = 'Spring Conferences',
         'pricing: turning weekly hours off lists accounts using them';
  assert jsonb_array_length(public.admin_package_impact('schedule', 'weekly_hours', 'yes', null) -> 'affected') = 0,
         'pricing: turning weekly hours on affects nobody';
  perform public.admin_update_package('schedule', t.event_types, t.one_at_a_time, t.max_team, t.event_staff, t.volunteer_history, 'Off', false);
  assert not (select weekly_hours from public.plan_tiers where code = 'schedule'), 'pricing: an admin turns weekly hours off';
  assert (select details -> 'to' ->> 'weekly_hours' from public.admin_log where action = 'package_edited' and details ->> 'note' = 'Off') = 'false',
         'pricing: weekly hours changes are logged';
  perform public.admin_update_package('schedule', t.event_types, t.one_at_a_time, t.max_team, t.event_staff, t.volunteer_history, null);
  assert not (select weekly_hours from public.plan_tiers where code = 'schedule'), 'pricing: leaving weekly hours out keeps them as they are';
  perform public.admin_update_package('schedule', t.event_types, t.one_at_a_time, t.max_team, t.event_staff, t.volunteer_history, null, t.weekly_hours);
end $$;

-- Upgrade suggestions name only shown, unretired packages and passes, and always offer a way forward.
reset role;
do $$
declare msg text;
begin
  -- Shown now: schedule, event. Hidden: volunteer, district. Passes shown: band contest.
  assert public.upgrade_for('volunteer') = 'Event Command', 'pricing: upgrade_for skips a hidden package';
  assert public.upgrade_for(null, 'volunteer_history') = 'Event Command', 'pricing: upgrade_for skips hidden packages for features too';
  msg := public.org_publish_reason('ac000000-0000-0000-0000-0000000000a1', 'band_contest', null);
  assert msg like '%Add a band contest pass or upgrade to Event Command.', 'pricing: a shown pass and package are offered: ' || msg;
  update public.plan_tiers set show_on_website = false where code = 'pass_band_contest';
  msg := public.org_publish_reason('ac000000-0000-0000-0000-0000000000a1', 'band_contest', null);
  assert msg like '%doesn''t include band contests. Upgrade to Event Command.', 'pricing: a hidden pass isn''t offered: ' || msg;
  update public.plan_tiers set show_on_website = false, recommended = false where code = 'event';
  update public.plan_tiers set retired_at = now() where code = 'district';
  assert public.upgrade_for('band_contest') is null, 'pricing: upgrade_for skips retired packages';
  msg := public.org_publish_reason('ac000000-0000-0000-0000-0000000000a1', 'band_contest', null);
  assert msg like '%Write to us about a plan that includes them.' and msg not like '%Upgrade to%', 'pricing: never "Upgrade to ." ' || msg;
  update public.plan_tiers set show_on_website = true where code = 'pass_band_contest';
  msg := public.org_publish_reason('ac000000-0000-0000-0000-0000000000a1', 'band_contest', null);
  assert msg like '%Add a band contest pass or write to us about a plan that includes them.', 'pricing: a pass with no package to offer: ' || msg;
  -- A full team on Schedule Command (2 licenses), with no bigger package shown.
  msg := public.team_add_reason('ac000000-0000-0000-0000-0000000000a1', null, 'third@example.com', false);
  assert msg like 'Your team is full%, or write to us about a package with more licenses.', 'pricing: the full-team message without a bigger package: ' || msg;
  update public.plan_tiers set show_on_website = true where code = 'event';
  msg := public.team_add_reason('ac000000-0000-0000-0000-0000000000a1', null, 'third@example.com', false);
  assert msg like '%, or move to Event Command for more licenses.', 'pricing: the full-team message names a shown package: ' || msg;
  update public.plan_tiers set retired_at = null where code = 'district';
end $$;
-- Weekly hours, one at a time, and volunteer tracking: a package to move to when one is shown, "write to us" when not.
set session_replication_role = replica;
insert into public.events (id, organization_id, name, slug, status, event_type, starts_on, ends_on, window_start, window_end, venue_address)
values ('ac000000-0000-0000-0000-0000000000e2', 'ac000000-0000-0000-0000-0000000000a1', 'Spring Car Wash', 'price-carwash', 'published',
        'volunteer', current_date + 3, current_date + 3, now() + interval '3 days', now() + interval '3 days 4 hours', '1 School Rd');
set session_replication_role = origin;
do $$
declare
  msg text;
  ok boolean := false;
begin
  update public.plan_tiers set weekly_hours = false where code = 'schedule';
  msg := public.org_publish_reason('ac000000-0000-0000-0000-0000000000a1', 'conference', 'ac000000-0000-0000-0000-0000000000e1');
  assert msg = 'Your Schedule Command plan doesn''t include weekly hours. Upgrade to Event Command for them.', 'pricing: weekly hours name a shown package: ' || msg;
  msg := public.org_publish_reason('ac000000-0000-0000-0000-0000000000a1', 'volunteer', null);
  assert msg like '%You can publish this one after Spring Car Wash ends, or upgrade to Event Command.', 'pricing: one at a time names a shown package: ' || msg;
  update public.plan_tiers set show_on_website = false where code = 'event';
  msg := public.org_publish_reason('ac000000-0000-0000-0000-0000000000a1', 'conference', 'ac000000-0000-0000-0000-0000000000e1');
  assert msg = 'Your Schedule Command plan doesn''t include weekly hours. Write to us about a plan that includes them.',
         'pricing: weekly hours with no package to offer: ' || msg;
  msg := public.org_publish_reason('ac000000-0000-0000-0000-0000000000a1', 'volunteer', null);
  assert msg like '%You can publish this one after Spring Car Wash ends.', 'pricing: one at a time with no package to offer: ' || msg;
  -- Volunteer tracking, asked for by the Account Host.
  perform set_config('request.jwt.claims', '{"sub":"ac000000-0000-0000-0000-000000000001","email":"pricehost@example.com"}', true);
  begin
    perform 1 from public.volunteer_report('ac000000-0000-0000-0000-0000000000a1');
  exception when insufficient_privilege then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like '%doesn''t include volunteer tracking. Write to us about a plan that includes it.', 'pricing: volunteer tracking with no package to offer: ' || msg;
  perform set_config('request.jwt.claims', '{}', true);
  update public.plan_tiers set show_on_website = true where code = 'event';
  update public.plan_tiers set weekly_hours = true where code = 'schedule';
end $$;
set session_replication_role = replica;
delete from public.events where id = 'ac000000-0000-0000-0000-0000000000e2';
set session_replication_role = origin;
-- A lapsed plan publishes what Free includes (read from Free, so it follows the admin), and offers a shown pass.
update public.organizations set free_until = current_date - 1 where id = 'ac000000-0000-0000-0000-0000000000a1';
do $$
declare
  msg text;
  free_kinds text[] := (select event_types from public.plan_tiers where code = 'free');
  free_one text[] := (select one_at_a_time from public.plan_tiers where code = 'free');
begin
  msg := public.org_publish_reason('ac000000-0000-0000-0000-0000000000a1', 'band_contest', null);
  assert msg = 'Your Schedule Command plan isn''t active right now, so you can publish parent-teacher conferences only. Add a band contest pass, or write to us to renew it.',
         'pricing: a lapsed plan names Free''s kinds and a shown pass: ' || msg;
  update public.plan_tiers set event_types = '{volunteer,meeting}', one_at_a_time = '{volunteer,meeting}' where code = 'free';
  msg := public.org_publish_reason('ac000000-0000-0000-0000-0000000000a1', 'fair', null);
  assert msg = 'Your Schedule Command plan isn''t active right now, so you can publish volunteer events and meetings only. Write to us to renew it.',
         'pricing: the lapsed message follows Free''s kinds, with no hidden pass offered: ' || msg;
  assert public.event_types_words('{band_contest,fair,meeting}') = 'band contests, school fairs, and meetings', 'pricing: kinds listed with an Oxford comma';
  update public.plan_tiers set event_types = free_kinds, one_at_a_time = free_one where code = 'free';
end $$;
update public.organizations set free_until = date '2099-01-01' where id = 'ac000000-0000-0000-0000-0000000000a1';

-- Requests from the pricing page: written only through submit_pricing_request(), read only by admins.
set role anon;
set request.jwt.claims = '{}';
do $$
declare
  ok boolean := false;
  msg text;
  r jsonb;
begin
  begin
    perform 1 from public.pricing_requests;
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'pricing requests: a visitor can''t read them';
  ok := false;
  begin
    insert into public.pricing_requests (name, email, organization) values ('Spam Bot', 'bot@example.com', 'Spam');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'pricing requests: a visitor can''t write to the table';
  ok := false;
  begin
    perform public.purge_pricing_requests();
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'pricing requests: a visitor can''t purge them';
  ok := false;
  begin
    perform public.pricing_card_count();
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'pricing: a visitor can''t call pricing_card_count()';
  ok := false;
  begin
    perform public.admin_set_pricing_request_handled(gen_random_uuid(), true);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'pricing requests: a visitor can''t mark one handled';
  ok := false;
  begin
    perform public.submit_pricing_request('Bo', 'not-an-email', 'Lakeside PTO', '{volunteer}', null, false, false, null);
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like 'Please enter a valid email%', 'pricing requests: the email is checked';
  ok := false;
  begin
    perform public.submit_pricing_request('Bo Baker', 'bo@example.com', 'Lakeside PTO', '{volunteer}', 'volunteer', false, false, null);
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like 'That package isn''t offered%', 'pricing requests: a hidden package can''t be asked about';
  ok := false;
  begin
    perform public.submit_pricing_request('Bo Baker', 'bo@example.com', 'Lakeside PTO', '{volunteer}', 'booster_price_command', false, false, null);
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like 'That package isn''t offered%', 'pricing requests: a retired package can''t be asked about';
  ok := false;
  begin
    perform public.submit_pricing_request('Bo Baker', 'bo@example.com', 'Lakeside PTO', '{rodeo}', null, false, false, null);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'pricing requests: only known kinds of event';
  r := public.submit_pricing_request(' Bo Baker ', 'Bo@Example.com', 'Lakeside PTO', '{volunteer,band_contest,volunteer}', 'pass_band_contest',
                                     true, true, 'Our spring contest', 'ac000000-0000-0000-0000-0000000000a1');
  assert r ->> 'status' = 'saved' and r ->> 'id' is not null, 'pricing requests: a visitor sends one';
  r := public.submit_pricing_request('Bo Baker', 'bo@example.com', 'Lakeside PTO', '{volunteer}', 'pass_band_contest', false, false, null);
  assert r ->> 'status' = 'duplicate', 'pricing requests: the same email about the same pass within an hour isn''t saved twice';
  r := public.submit_pricing_request('Bo Baker', 'bo@example.com', 'Lakeside PTO', '{volunteer}', 'event', false, false, null);
  assert r ->> 'status' = 'saved', 'pricing requests: a pass and then a package from the same email both go in';
  r := public.submit_pricing_request('Bo Baker', 'bo@example.com', 'Lakeside PTO', '{volunteer}', null, false, false, null);
  assert r ->> 'status' = 'saved', 'pricing requests: and a general question';
  r := public.submit_pricing_request('Bo Baker', 'bo@example.com', 'Lakeside PTO', '{volunteer}', 'schedule', false, false, null);
  assert r ->> 'status' = 'limit' and r ->> 'id' is null, 'pricing requests: three an hour from one email, then a limit';
end $$;
-- Two passes in one request (a cheaper option on the page): every pass is kept, and each must be one the page shows.
reset role;
update public.plan_tiers set show_on_website = true where code = 'pass_fair';
set role anon;
set request.jwt.claims = '{}';
do $$
declare
  ok boolean := false;
  msg text;
  r jsonb;
begin
  begin
    perform public.submit_pricing_request('Tess Two', 'tess@example.com', 'Lakeside PTO', '{fair,band_contest}', 'pass_fair', false, false, null,
                                          null, '{pass_group_event}');
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like 'That pass isn''t offered%', 'pricing requests: a hidden pass can''t ride along with another';
  ok := false;
  begin
    perform public.submit_pricing_request('Tess Two', 'tess@example.com', 'Lakeside PTO', '{fair}', null, false, false, null, null, '{pass_fair}');
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like 'That pass isn''t offered%', 'pricing requests: extra passes only alongside a first choice';
  r := public.submit_pricing_request('Tess Two', 'tess@example.com', 'Lakeside PTO', '{fair,band_contest}', 'pass_fair', false, false, null,
                                     null, '{pass_band_contest,pass_band_contest,pass_fair}');
  assert r ->> 'status' = 'saved', 'pricing requests: two passes in one request';
  r := public.submit_pricing_request('Tess Two', 'tess@example.com', 'Lakeside PTO', '{fair,band_contest}', 'pass_fair', false, false, null,
                                     null, '{pass_band_contest}');
  assert r ->> 'status' = 'duplicate', 'pricing requests: the same two passes again within an hour aren''t saved twice';
  r := public.submit_pricing_request('Tess Two', 'tess@example.com', 'Lakeside PTO', '{fair}', 'pass_fair', false, false, null);
  assert r ->> 'status' = 'saved', 'pricing requests: one of those passes alone is a different request';
end $$;
reset role;
do $$ begin
  assert (select also_plan_codes = '{pass_band_contest}' from public.pricing_requests
           where email = 'tess@example.com' and cardinality(also_plan_codes) > 0),
         'pricing requests: the second pass is stored once, without repeating the first';
end $$;
delete from public.pricing_requests where email = 'tess@example.com';
update public.plan_tiers set show_on_website = false where code = 'pass_fair';
reset role;
do $$ begin
  assert (select count(*) from public.pricing_requests) = 3, 'pricing requests: three saved';
  assert (select name = 'Bo Baker' and email = 'bo@example.com' and event_types = '{band_contest,volunteer}'
                 and not teacher_rate and pay_by_invoice and user_id is null and organization_id is null and account_role is null
            from public.pricing_requests where plan_code = 'pass_band_contest'),
         'pricing requests: tidied, no teacher rate on a pass, and a visitor can''t attach an account';
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"ac000000-0000-0000-0000-000000000001","email":"pricehost@example.com"}';
do $$
declare
  ok boolean := false;
  r jsonb;
  other_org uuid := (select id from public.organizations where id <> 'ac000000-0000-0000-0000-0000000000a1' limit 1);
begin
  assert (select count(*) from public.pricing_requests) = 0, 'pricing requests: a host can''t read them';
  begin
    insert into public.pricing_requests (name, email, organization) values ('Priya Price', 'pricehost@example.com', 'Price Boosters');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'pricing requests: a signed-in person can''t write to the table';
  ok := false;
  begin
    perform public.admin_set_pricing_request_handled(gen_random_uuid(), true);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'pricing requests: a host can''t mark one handled';
  ok := false;
  begin
    perform public.purge_pricing_requests();
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'pricing requests: a host can''t purge them';
  ok := false;
  begin
    perform public.pricing_card_count();
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'pricing: a host can''t call pricing_card_count()';
  r := public.submit_pricing_request('Priya Price', 'pricehost@example.com', 'Price Boosters', '{band_contest}', 'event', true, false, null,
                                     'ac000000-0000-0000-0000-0000000000a1');
  assert r ->> 'status' = 'saved', 'pricing requests: a host sends one';
  r := public.submit_pricing_request('Priya Price', 'other@example.com', 'Someone Else', '{band_contest}', null, false, false, null, other_org);
  assert r ->> 'status' = 'saved', 'pricing requests: a general question';
end $$;
-- A Co-host can send one for the account, but it's marked as not from the Account Host.
set request.jwt.claims = '{"sub":"ac000000-0000-0000-0000-000000000002","email":"priceco@example.com"}';
do $$ begin
  assert public.submit_pricing_request('Cole Price', 'priceco@example.com', 'Price Boosters', '{fair}', 'event', false, false, null,
                                       'ac000000-0000-0000-0000-0000000000a1') ->> 'status' = 'saved',
         'pricing requests: someone on the team who isn''t the Account Host sends one';
end $$;
set role service_role;
do $$ begin
  assert (select user_id = 'ac000000-0000-0000-0000-000000000001' and organization_id = 'ac000000-0000-0000-0000-0000000000a1' and teacher_rate
                 and account_role = 'owner'
            from public.pricing_requests where email = 'pricehost@example.com'),
         'pricing requests: a signed-in person''s own account is attached, with the teacher-rate claim, from the Account Host';
  assert (select organization_id is null and account_role is null from public.pricing_requests where email = 'other@example.com'),
         'pricing requests: an account they aren''t on is never attached';
  assert (select organization_id = 'ac000000-0000-0000-0000-0000000000a1' and account_role = 'admin'
            from public.pricing_requests where email = 'priceco@example.com'),
         'pricing requests: a request from a team member who isn''t the Account Host says so';
end $$;
reset role;
-- More than 30 an hour from everyone: still saved, but quiet (no email each), with one alert.
insert into public.pricing_requests (name, email, organization)
select 'Flood ' || n, 'flood' || n || '@example.com', 'Flood PTO' from generate_series(1, 24) n;
set role anon;
set request.jwt.claims = '{}';
do $$
declare r jsonb;
begin
  r := public.submit_pricing_request('Late Larry', 'larry@example.com', 'Late PTO', '{}', null, false, false, null);
  assert r ->> 'status' = 'quiet' and r ->> 'id' is not null and (r ->> 'alert')::boolean,
         'pricing requests: past the hourly limit, the request is still saved, with one alert';
  r := public.submit_pricing_request('Later Lena', 'lena@example.com', 'Late PTO', '{}', null, false, false, null);
  assert r ->> 'status' = 'quiet' and r ->> 'id' is not null and not (r ->> 'alert')::boolean,
         'pricing requests: and only one alert';
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.pricing_requests where email in ('larry@example.com', 'lena@example.com')) = 2, 'pricing requests: nothing is lost';
end $$;
delete from public.pricing_requests where email like 'flood%' or email in ('larry@example.com', 'lena@example.com');
-- Admins read them and mark them handled; nobody writes them directly.
set role authenticated;
set request.jwt.claims = '{"sub":"ac000000-0000-0000-0000-000000000003","email":"priceadmin@example.com"}';
do $$
declare
  ok boolean := false;
  rid uuid;
begin
  assert (select count(*) from public.pricing_requests) = 6, 'pricing requests: an admin reads them';
  rid := (select id from public.pricing_requests where email = 'bo@example.com' and plan_code = 'pass_band_contest');
  begin
    update public.pricing_requests set handled_at = now() where id = rid;
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'pricing requests: marked handled only through the function';
  perform public.admin_set_pricing_request_handled(rid, true);
  assert (select handled_at is not null and handled_by = auth.uid() from public.pricing_requests where id = rid), 'pricing requests: an admin marks one handled';
  assert exists (select 1 from public.admin_log where action = 'pricing_request_handled' and details ->> 'request' = rid::text), 'pricing requests: handling is logged';
  perform public.admin_set_pricing_request_handled(rid, false);
  assert (select handled_at is null and handled_by is null from public.pricing_requests where id = rid), 'pricing requests: and can reopen it';
end $$;

-- "Ask your Account Host": once a day per person and package, only shown packages, only while the page is live.
set role anon;
set request.jwt.claims = '{}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.record_account_host_ask('event');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'account host asks: a visitor can''t ask';
  ok := false;
  begin
    perform 1 from public.account_host_asks;
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'account host asks: a visitor can''t read them';
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"ac000000-0000-0000-0000-000000000002","email":"priceco@example.com"}';
do $$
declare
  ok boolean := false;
  msg text;
begin
  assert public.record_account_host_ask('event') = 'ok', 'account host asks: a Co-host asks about a package';
  assert public.record_account_host_ask('event') = 'already', 'account host asks: once a day per package';
  assert public.record_account_host_ask('schedule') = 'ok', 'account host asks: another package is its own ask';
  assert public.record_account_host_ask(null) = 'ok' and public.record_account_host_ask('') = 'already',
         'account host asks: packages in general, once a day too';
  begin
    perform public.record_account_host_ask('volunteer');
  exception when sqlstate 'P0001' then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like 'That package isn''t offered%', 'account host asks: never a hidden package';
  ok := false;
  begin
    perform public.record_account_host_ask('free');
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'account host asks: never Free';
  ok := false;
  begin
    perform 1 from public.account_host_asks;
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'account host asks: nobody reads the table directly';
  ok := false;
  begin
    insert into public.account_host_asks (user_id, plan_code, asked_on) values (auth.uid(), 'district', current_date);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'account host asks: nobody writes the table directly';
  -- An email that didn't go out doesn't count.
  perform public.forget_account_host_ask('event');
  assert public.record_account_host_ask('event') = 'ok', 'account host asks: a failed email can be tried again';
end $$;
set request.jwt.claims = '{"sub":"ac000000-0000-0000-0000-000000000003","email":"priceadmin@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.record_account_host_ask('event');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'account host asks: only someone on a team';
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.account_host_asks where user_id = 'ac000000-0000-0000-0000-000000000002') = 3,
         'account host asks: one row per package per day';
end $$;
-- Switched off: the page and the form close to everyone but admins.
do $$ begin
  perform public.admin_set_pricing_page(false, null);
end $$;
set role anon;
set request.jwt.claims = '{}';
do $$
declare ok boolean := false;
begin
  assert public.pricing_page() is null, 'pricing: switched off, the page is hidden again';
  begin
    perform public.submit_pricing_request('Nora New', 'nora@example.com', 'New PTO', '{}', null, false, false, null);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'pricing requests: no requests while the page is off';
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"ac000000-0000-0000-0000-000000000002","email":"priceco@example.com"}';
do $$
declare ok boolean := false;
begin
  begin
    perform public.record_account_host_ask('district');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'account host asks: none while the page is off';
end $$;
reset role;
do $$ begin
  update public.pricing_requests set created_at = now() - interval '13 months' where email = 'bo@example.com';
  assert public.purge_pricing_requests() = 3, 'pricing requests: kept a year';
end $$;

-- Clean up: packages as they were.
delete from public.pricing_requests;
delete from public.account_host_asks;
set session_replication_role = replica;
delete from public.conference_settings where event_id = 'ac000000-0000-0000-0000-0000000000e1';
delete from public.events where id = 'ac000000-0000-0000-0000-0000000000e1';
set session_replication_role = origin;
delete from public.organizations where id = 'ac000000-0000-0000-0000-0000000000a1';
delete from public.platform_admins where user_id = 'ac000000-0000-0000-0000-000000000003';
update public.plan_tiers set recommended = false;
update public.plan_tiers t set retired_at = b.retired_at, show_on_website = b.show_on_website, best_for = b.best_for
  from pricing_before b where b.code = t.code;
update public.plan_tiers t set recommended = b.recommended from pricing_before b where b.code = t.code and b.recommended;
update public.site_settings set pricing_page_live = false;

-- Feedback is deleted a year after it's sent, its screenshot first (20270212000000_privacy_live_fixes.sql).
insert into public.feedback (kind, message, page, sender_hash, screenshot_path, created_at) values
  ('bug', 'Old, with a picture', '/', 'retention-test-1', 'retention-old.png', now() - interval '13 months'),
  ('bug', 'Old, no picture', '/', 'retention-test-2', null, now() - interval '13 months'),
  ('idea', 'Recent, with a picture', '/', 'retention-test-3', 'retention-recent.png', now() - interval '2 months'),
  ('idea', 'Recent, no picture', '/', 'retention-test-4', null, now() - interval '11 months');
set role service_role;
do $$ begin
  assert exists (select 1 from public.feedback_screenshots_due(1000) where path = 'retention-old.png'),
         'feedback: a year-old screenshot is listed for removal from storage';
  assert not exists (select 1 from public.feedback_screenshots_due(1000) where path = 'retention-recent.png'),
         'feedback: a recent screenshot isn''t';
  -- Counted on this test's rows only: other year-old feedback in the database is deleted too.
  assert public.purge_feedback() >= 1, 'feedback: purge_feedback() reports what it deleted';
  assert not exists (select 1 from public.feedback where sender_hash = 'retention-test-2'),
         'feedback: year-old feedback with no screenshot is deleted';
  assert exists (select 1 from public.feedback where message = 'Old, with a picture'),
         'feedback: one whose screenshot is still in storage waits until the file is removed';
  -- What the daily job does once the file is out of storage (src/lib/retention.ts).
  delete from public.feedback where id in (select id from public.feedback_screenshots_due(1000));
  perform public.purge_feedback();
  assert not exists (select 1 from public.feedback where sender_hash in ('retention-test-1', 'retention-test-2')),
         'feedback: and the year-old one whose file was removed is gone';
  assert (select count(*) from public.feedback where sender_hash like 'retention-test-%') = 2, 'feedback: under a year old is kept';
end $$;
reset role;
set role authenticated;
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","email":"host@example.com"}';
do $$ begin
  begin
    perform public.purge_feedback();
    raise exception 'FAIL: a signed-in person deleted feedback';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.feedback_screenshots_due(10);
    raise exception 'FAIL: a signed-in person listed feedback screenshots';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set role anon;
do $$ begin
  begin
    perform public.purge_feedback();
    raise exception 'FAIL: the public deleted feedback';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
delete from public.feedback where sender_hash like 'retention-test-%';

-- ---------------------------------------------------------------------------
-- My events (2026-12-06, built check fixes): a Coordinator's live counts, "Where you left off", hosts' card numbers,
-- Today's check-in numbers, and the plan check for drafts. Counts are made in the database (never past a 1,000-row
-- limit).
-- Fixtures are anchored to midday: the events use a fixed-offset time zone in which it's now about 12:00, so a shift
-- an hour either side of now is always today, whenever the tests run. `me_far_tz` is a time zone whose date differs
-- from UTC's right now (UTC+14 or UTC-12), for the "today in the event's own time zone" cases.
-- ---------------------------------------------------------------------------
select case when h = 12 then 'Etc/GMT' when h > 12 then 'Etc/GMT+' || (h - 12) else 'Etc/GMT-' || (12 - h) end as me_tz,
       case when h >= 10 then 'Etc/GMT-14' else 'Etc/GMT+12' end as me_far_tz,
       (now() at time zone 'UTC')::date as me_utc_day
  from (select extract(hour from now() at time zone 'UTC')::int as h) x \gset
select (now() at time zone :'me_tz')::date as me_day, (now() at time zone :'me_far_tz')::date as me_far_day \gset
-- The two time zones do what the fixtures need.
set me.tz = :'me_tz';
set me.far_tz = :'me_far_tz';
do $$ begin
  assert extract(hour from now() at time zone current_setting('me.tz')) = 12, 'my events fixtures: it''s midday in me_tz';
  assert (now() at time zone current_setting('me.far_tz'))::date <> (now() at time zone 'UTC')::date, 'my events fixtures: me_far_tz is on another day than UTC';
end $$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('ad000000-0000-0000-0000-000000000001', 'mehost@example.com',   '{"full_name":"Mae Host"}'),
  ('ad000000-0000-0000-0000-000000000002', 'mecoord@example.com',  '{"full_name":"Cy Coord"}'),
  ('ad000000-0000-0000-0000-000000000003', 'mecoord2@example.com', '{"full_name":"Cleo Coord"}'),
  ('ad000000-0000-0000-0000-000000000004', 'mecohost@example.com', '{"full_name":"Cam Cohost"}'),
  ('ad000000-0000-0000-0000-000000000005', 'melead@example.com',   '{"full_name":"Lee Lead"}');
set session_replication_role = replica;
insert into public.organizations (id, name, slug, subscription_status, free_until) values
  ('ad000000-0000-0000-0000-0000000000a1', 'My Events Boosters', 'me-boosters', 'comped', current_date + 200),
  ('ad000000-0000-0000-0000-0000000000a2', 'Other Boosters', 'me-other', 'comped', current_date + 200);
insert into public.organization_members (organization_id, user_id, role) values
  ('ad000000-0000-0000-0000-0000000000a1', 'ad000000-0000-0000-0000-000000000001', 'owner'),
  ('ad000000-0000-0000-0000-0000000000a1', 'ad000000-0000-0000-0000-000000000004', 'admin');
-- e1: today, Cy leads Parking; Cleo leads Concessions; Lee is the Volunteer Lead. e2: today, Cy isn't on its team.
-- e3: over 11 days ago, Cy led a job there (a shift dated today, so only the access window can keep it out). e4: today
-- in me_far_tz, whose date isn't UTC's. e5, e6: big events, for counts past 1,000 rows. e7: another account's event.
-- d1, d2, d3: drafts to come. d4: a draft whose date has gone by.
insert into public.events (id, organization_id, name, slug, status, event_type, timezone, starts_on, ends_on, window_start, window_end, venue_address) values
  ('ad000000-0000-0000-0000-0000000000e1', 'ad000000-0000-0000-0000-0000000000a1', 'Carnival', 'me-carnival', 'published', 'volunteer', :'me_tz',
   :'me_day', :'me_day', now() - interval '3 hours', now() + interval '3 hours', '1 School Rd'),
  ('ad000000-0000-0000-0000-0000000000e2', 'ad000000-0000-0000-0000-0000000000a1', 'Concert', 'me-concert', 'published', 'volunteer', :'me_tz',
   :'me_day', :'me_day', now() - interval '3 hours', now() + interval '3 hours', '1 School Rd'),
  ('ad000000-0000-0000-0000-0000000000e3', 'ad000000-0000-0000-0000-0000000000a1', 'Old Fair', 'me-oldfair', 'published', 'volunteer', :'me_tz',
   :'me_day'::date - 11, :'me_day'::date - 11, now() - interval '11 days', now() - interval '11 days' + interval '6 hours', '1 School Rd'),
  ('ad000000-0000-0000-0000-0000000000e4', 'ad000000-0000-0000-0000-0000000000a1', 'Far Fest', 'me-farfest', 'published', 'volunteer', :'me_far_tz',
   :'me_far_day', :'me_far_day', now() - interval '1 day', now() + interval '1 day', '1 School Rd'),
  ('ad000000-0000-0000-0000-0000000000e5', 'ad000000-0000-0000-0000-0000000000a1', 'Big Festival', 'me-bigfest', 'published', 'volunteer', :'me_tz',
   :'me_day', :'me_day'::date + 1, now() - interval '3 hours', now() + interval '1 day', '1 School Rd'),
  ('ad000000-0000-0000-0000-0000000000e6', 'ad000000-0000-0000-0000-0000000000a1', 'Big Fair', 'me-bigfair', 'published', 'fair', :'me_tz',
   :'me_day'::date + 20, :'me_day'::date + 20, now() + interval '20 days', now() + interval '20 days 6 hours', '1 School Rd'),
  ('ad000000-0000-0000-0000-0000000000e7', 'ad000000-0000-0000-0000-0000000000a2', 'Other Day', 'me-otherday', 'published', 'volunteer', :'me_tz',
   :'me_day', :'me_day', now() - interval '3 hours', now() + interval '3 hours', '1 School Rd'),
  ('ad000000-0000-0000-0000-0000000000d1', 'ad000000-0000-0000-0000-0000000000a1', 'Field Day', 'me-fieldday', 'draft', 'volunteer', :'me_tz',
   :'me_day'::date + 60, :'me_day'::date + 60, now() + interval '60 days', now() + interval '60 days 6 hours', '1 School Rd'),
  ('ad000000-0000-0000-0000-0000000000d2', 'ad000000-0000-0000-0000-0000000000a1', 'Gala', 'me-gala', 'draft', 'volunteer', :'me_tz',
   :'me_day'::date + 90, :'me_day'::date + 90, now() + interval '90 days', now() + interval '90 days 6 hours', '1 School Rd'),
  ('ad000000-0000-0000-0000-0000000000d3', 'ad000000-0000-0000-0000-0000000000a1', 'Bake Sale', 'me-bakesale', 'draft', 'volunteer', :'me_tz',
   :'me_day'::date + 30, :'me_day'::date + 30, now() + interval '30 days', now() + interval '30 days 6 hours', '1 School Rd'),
  ('ad000000-0000-0000-0000-0000000000d4', 'ad000000-0000-0000-0000-0000000000a1', 'Spring Swap', 'me-springswap', 'draft', 'volunteer', :'me_tz',
   :'me_day'::date - 2, :'me_day'::date - 2, now() - interval '2 days', now() - interval '2 days' + interval '6 hours', '1 School Rd');
insert into public.event_staff (event_id, user_id, role) values
  ('ad000000-0000-0000-0000-0000000000e1', 'ad000000-0000-0000-0000-000000000002', 'section_lead'),
  ('ad000000-0000-0000-0000-0000000000e1', 'ad000000-0000-0000-0000-000000000003', 'section_lead'),
  ('ad000000-0000-0000-0000-0000000000e1', 'ad000000-0000-0000-0000-000000000005', 'volunteer_director'),
  ('ad000000-0000-0000-0000-0000000000e3', 'ad000000-0000-0000-0000-000000000002', 'section_lead'),
  ('ad000000-0000-0000-0000-0000000000e4', 'ad000000-0000-0000-0000-000000000002', 'section_lead'),
  ('ad000000-0000-0000-0000-0000000000d2', 'ad000000-0000-0000-0000-000000000002', 'section_lead'),
  ('ad000000-0000-0000-0000-0000000000d3', 'ad000000-0000-0000-0000-000000000005', 'volunteer_director');
insert into public.stations (id, event_id, name, showing) values
  ('ad000000-0000-0000-0000-0000000000b1', 'ad000000-0000-0000-0000-0000000000e1', 'Parking', true),
  ('ad000000-0000-0000-0000-0000000000b2', 'ad000000-0000-0000-0000-0000000000e1', 'Concessions', true),
  ('ad000000-0000-0000-0000-0000000000b5', 'ad000000-0000-0000-0000-0000000000e1', 'Hidden job', false),
  ('ad000000-0000-0000-0000-0000000000b3', 'ad000000-0000-0000-0000-0000000000e2', 'Ushers', true),
  ('ad000000-0000-0000-0000-0000000000b4', 'ad000000-0000-0000-0000-0000000000e3', 'Old gate', true),
  ('ad000000-0000-0000-0000-0000000000b6', 'ad000000-0000-0000-0000-0000000000e4', 'Far gate', true),
  ('ad000000-0000-0000-0000-0000000000b7', 'ad000000-0000-0000-0000-0000000000e5', 'Everything', true),
  ('ad000000-0000-0000-0000-0000000000b8', 'ad000000-0000-0000-0000-0000000000e7', 'Theirs', true);
insert into public.station_leads (station_id, user_id, event_id) values
  ('ad000000-0000-0000-0000-0000000000b1', 'ad000000-0000-0000-0000-000000000002', 'ad000000-0000-0000-0000-0000000000e1'),
  ('ad000000-0000-0000-0000-0000000000b2', 'ad000000-0000-0000-0000-000000000003', 'ad000000-0000-0000-0000-0000000000e1'),
  ('ad000000-0000-0000-0000-0000000000b3', 'ad000000-0000-0000-0000-000000000003', 'ad000000-0000-0000-0000-0000000000e2'),
  ('ad000000-0000-0000-0000-0000000000b4', 'ad000000-0000-0000-0000-000000000002', 'ad000000-0000-0000-0000-0000000000e3'),
  ('ad000000-0000-0000-0000-0000000000b6', 'ad000000-0000-0000-0000-000000000002', 'ad000000-0000-0000-0000-0000000000e4');
-- Parking: an early shift (over), the one under way now, a shorter one overlapping it, and one tomorrow (another day).
insert into public.shifts (id, station_id, event_id, title, starts_at, ends_at, max_capacity, registered_count) values
  ('ad000000-0000-0000-0000-0000000005f0', 'ad000000-0000-0000-0000-0000000000b1', 'ad000000-0000-0000-0000-0000000000e1', 'Early',
   (:'me_day'::date + time '08:00') at time zone :'me_tz', (:'me_day'::date + time '09:00') at time zone :'me_tz', 4, 1),
  ('ad000000-0000-0000-0000-0000000005f1', 'ad000000-0000-0000-0000-0000000000b1', 'ad000000-0000-0000-0000-0000000000e1', 'Now',
   now() - interval '1 hour', now() + interval '1 hour', 4, 3),
  ('ad000000-0000-0000-0000-0000000005f5', 'ad000000-0000-0000-0000-0000000000b1', 'ad000000-0000-0000-0000-0000000000e1', 'Overlap',
   now() - interval '30 minutes', now() + interval '30 minutes', 2, 2),
  ('ad000000-0000-0000-0000-0000000005f6', 'ad000000-0000-0000-0000-0000000000b1', 'ad000000-0000-0000-0000-0000000000e1', 'Tomorrow',
   (:'me_day'::date + 1 + time '12:00') at time zone :'me_tz', (:'me_day'::date + 1 + time '13:00') at time zone :'me_tz', 4, 1),
  ('ad000000-0000-0000-0000-0000000005f2', 'ad000000-0000-0000-0000-0000000000b2', 'ad000000-0000-0000-0000-0000000000e1', 'Now',
   now() - interval '1 hour', now() + interval '1 hour', 4, 1),
  ('ad000000-0000-0000-0000-0000000005f7', 'ad000000-0000-0000-0000-0000000000b5', 'ad000000-0000-0000-0000-0000000000e1', 'Hidden',
   now() - interval '1 hour', now() + interval '1 hour', 3, 0),
  ('ad000000-0000-0000-0000-0000000005f3', 'ad000000-0000-0000-0000-0000000000b3', 'ad000000-0000-0000-0000-0000000000e2', 'Now',
   now() - interval '1 hour', now() + interval '1 hour', 4, 1),
  ('ad000000-0000-0000-0000-0000000005f4', 'ad000000-0000-0000-0000-0000000000b4', 'ad000000-0000-0000-0000-0000000000e3', 'Now',
   now() - interval '1 hour', now() + interval '1 hour', 4, 1),
  -- Far Fest: this evening in its own time zone (today there), and the same time on the day it is in UTC.
  ('ad000000-0000-0000-0000-0000000005f8', 'ad000000-0000-0000-0000-0000000000b6', 'ad000000-0000-0000-0000-0000000000e4', 'Evening',
   (:'me_far_day'::date + time '23:00') at time zone :'me_far_tz', (:'me_far_day'::date + time '23:30') at time zone :'me_far_tz', 3, 2),
  ('ad000000-0000-0000-0000-0000000005f9', 'ad000000-0000-0000-0000-0000000000b6', 'ad000000-0000-0000-0000-0000000000e4', 'UTC day',
   (:'me_utc_day'::date + time '23:00') at time zone :'me_far_tz', (:'me_utc_day'::date + time '23:30') at time zone :'me_far_tz', 3, 3),
  ('ad000000-0000-0000-0000-0000000005fa', 'ad000000-0000-0000-0000-0000000000b8', 'ad000000-0000-0000-0000-0000000000e7', 'Theirs',
   now() - interval '1 hour', now() + interval '1 hour', 4, 2);
insert into public.volunteers (id, event_id, full_name, email, phone) values
  ('ad000000-0000-0000-0000-0000000000c1', 'ad000000-0000-0000-0000-0000000000e1', 'Vi One', 'me.v1@example.com', '+15125550901'),
  ('ad000000-0000-0000-0000-0000000000c2', 'ad000000-0000-0000-0000-0000000000e1', 'Vi Two', 'me.v2@example.com', '+15125550902'),
  ('ad000000-0000-0000-0000-0000000000c3', 'ad000000-0000-0000-0000-0000000000e1', 'Vi Three', 'me.v3@example.com', '+15125550903'),
  ('ad000000-0000-0000-0000-0000000000c4', 'ad000000-0000-0000-0000-0000000000e1', 'Vi Four', 'me.v4@example.com', '+15125550904'),
  ('ad000000-0000-0000-0000-0000000000c5', 'ad000000-0000-0000-0000-0000000000e2', 'Vi Five', 'me.v5@example.com', '+15125550905'),
  ('ad000000-0000-0000-0000-0000000000c6', 'ad000000-0000-0000-0000-0000000000e3', 'Vi Six', 'me.v6@example.com', '+15125550906'),
  ('ad000000-0000-0000-0000-0000000000c7', 'ad000000-0000-0000-0000-0000000000e1', 'Vi Seven', 'me.v7@example.com', '+15125550907'),
  ('ad000000-0000-0000-0000-0000000000c8', 'ad000000-0000-0000-0000-0000000000e1', 'Vi Eight', 'me.v8@example.com', '+15125550908'),
  ('ad000000-0000-0000-0000-0000000000c9', 'ad000000-0000-0000-0000-0000000000e4', 'Vi Nine', 'me.v9@example.com', '+15125550909'),
  ('ad000000-0000-0000-0000-0000000000ca', 'ad000000-0000-0000-0000-0000000000e4', 'Vi Ten', 'me.v10@example.com', '+15125550910'),
  ('ad000000-0000-0000-0000-0000000000cb', 'ad000000-0000-0000-0000-0000000000e4', 'Vi Eleven', 'me.v11@example.com', '+15125550911');
insert into public.volunteer_assignments (shift_id, volunteer_id, checked_in_at) values
  ('ad000000-0000-0000-0000-0000000005f0', 'ad000000-0000-0000-0000-0000000000c4', now() - interval '3 hours'),
  ('ad000000-0000-0000-0000-0000000005f1', 'ad000000-0000-0000-0000-0000000000c1', now()),
  ('ad000000-0000-0000-0000-0000000005f1', 'ad000000-0000-0000-0000-0000000000c2', now()),
  ('ad000000-0000-0000-0000-0000000005f1', 'ad000000-0000-0000-0000-0000000000c3', null),
  ('ad000000-0000-0000-0000-0000000005f5', 'ad000000-0000-0000-0000-0000000000c7', now()),
  ('ad000000-0000-0000-0000-0000000005f5', 'ad000000-0000-0000-0000-0000000000c8', null),
  ('ad000000-0000-0000-0000-0000000005f6', 'ad000000-0000-0000-0000-0000000000c1', null),
  ('ad000000-0000-0000-0000-0000000005f2', 'ad000000-0000-0000-0000-0000000000c4', null),
  ('ad000000-0000-0000-0000-0000000005f3', 'ad000000-0000-0000-0000-0000000000c5', now()),
  ('ad000000-0000-0000-0000-0000000005f4', 'ad000000-0000-0000-0000-0000000000c6', now()),
  ('ad000000-0000-0000-0000-0000000005f8', 'ad000000-0000-0000-0000-0000000000c9', null),
  ('ad000000-0000-0000-0000-0000000005f8', 'ad000000-0000-0000-0000-0000000000ca', null),
  ('ad000000-0000-0000-0000-0000000005f9', 'ad000000-0000-0000-0000-0000000000c9', null),
  ('ad000000-0000-0000-0000-0000000005f9', 'ad000000-0000-0000-0000-0000000000ca', null),
  ('ad000000-0000-0000-0000-0000000005f9', 'ad000000-0000-0000-0000-0000000000cb', null);
-- Big Festival: 1,500 shifts (600 under way today, two people each, one of them checked in; 900 tomorrow, one person
-- each) and 1,100 things to bring, one of two claimed. Big Fair: 1,100 booths. All well past the API's 1,000 rows.
insert into public.shifts (id, station_id, event_id, title, starts_at, ends_at, max_capacity, registered_count)
select ('ad000000-0000-0000-0001-' || lpad(n::text, 12, '0'))::uuid, 'ad000000-0000-0000-0000-0000000000b7', 'ad000000-0000-0000-0000-0000000000e5',
       'Shift ' || n,
       case when n <= 600 then now() - interval '1 hour' else (:'me_day'::date + 1 + time '12:00') at time zone :'me_tz' end,
       case when n <= 600 then now() + interval '1 hour' else (:'me_day'::date + 1 + time '13:00') at time zone :'me_tz' end,
       2, case when n <= 600 then 2 else 1 end
  from generate_series(1, 1500) n;
insert into public.volunteers (id, event_id, full_name, email, phone)
select ('ad000000-0000-0000-0002-' || lpad(n::text, 12, '0'))::uuid, 'ad000000-0000-0000-0000-0000000000e5', 'Big ' || n, 'me.big' || n || '@example.com', null
  from generate_series(1, 1200) n;
insert into public.volunteer_assignments (shift_id, volunteer_id, checked_in_at)
select ('ad000000-0000-0000-0001-' || lpad(((n + 1) / 2)::text, 12, '0'))::uuid, ('ad000000-0000-0000-0002-' || lpad(n::text, 12, '0'))::uuid,
       case when n % 2 = 1 then now() end
  from generate_series(1, 1200) n;
insert into public.station_items (station_id, event_id, name, needed, claimed_count)
select 'ad000000-0000-0000-0000-0000000000b7', 'ad000000-0000-0000-0000-0000000000e5', 'Thing ' || n, 2, 1 from generate_series(1, 1100) n;
insert into public.fair_booths (event_id, title) select 'ad000000-0000-0000-0000-0000000000e6', 'Booth ' || n from generate_series(1, 1100) n;
-- Saves: Mae saved Field Day yesterday, Bake Sale 20 days ago, and the past Spring Swap an hour ago; Cam (a Co-host of
-- every event) saved Gala an hour ago; Mae saved the published Carnival a minute ago. Lee (Bake Sale's Volunteer Lead)
-- saved its volunteers two hours ago; Cy (a Coordinator on Gala) saved its jobs ten minutes ago.
insert into public.event_saves (event_id, area, saved_by, saved_at) values
  ('ad000000-0000-0000-0000-0000000000d1', 'volunteers', 'ad000000-0000-0000-0000-000000000001', now() - interval '1 day'),
  ('ad000000-0000-0000-0000-0000000000d3', 'details', 'ad000000-0000-0000-0000-000000000001', now() - interval '20 days'),
  ('ad000000-0000-0000-0000-0000000000d4', 'details', 'ad000000-0000-0000-0000-000000000001', now() - interval '1 hour'),
  ('ad000000-0000-0000-0000-0000000000d2', 'details', 'ad000000-0000-0000-0000-000000000004', now() - interval '1 hour'),
  ('ad000000-0000-0000-0000-0000000000e1', 'details', 'ad000000-0000-0000-0000-000000000001', now() - interval '1 minute'),
  ('ad000000-0000-0000-0000-0000000000d3', 'volunteers', 'ad000000-0000-0000-0000-000000000005', now() - interval '2 hours'),
  ('ad000000-0000-0000-0000-0000000000d2', 'volunteers', 'ad000000-0000-0000-0000-000000000002', now() - interval '10 minutes');
set session_replication_role = origin;

-- my_job_checkins ----------------------------------------------------------
set role authenticated;
-- A Coordinator gets counts for their own jobs only: today's shifts under way, numbers only.
set request.jwt.claims = '{"sub":"ad000000-0000-0000-0000-000000000002","email":"mecoord@example.com"}';
do $$
declare r record;
begin
  assert (select count(*) from public.my_job_checkins('ad000000-0000-0000-0000-0000000000e1')) = 1,
         'my events: a Coordinator gets one row per job they lead (not Concessions, which Cleo leads)';
  select * into r from public.my_job_checkins('ad000000-0000-0000-0000-0000000000e1');
  assert r.station_id = 'ad000000-0000-0000-0000-0000000000b1' and r.checked_in = 3 and r.signed_up = 5,
         format('my events: every shift under way is counted, overlapping ones added together (3 of 5), not the early one or tomorrow''s; got %s of %s', r.checked_in, r.signed_up);
  -- Today in the event's own time zone, not UTC's: this evening's shift there, not the one on UTC's date.
  select * into r from public.my_job_checkins('ad000000-0000-0000-0000-0000000000e4');
  assert r.signed_up = 2 and r.checked_in = 0,
         format('my events: "today" is the event''s own day in a non-UTC time zone (2 signed up); got %s', r.signed_up);
  -- Nothing for other events, even one at the same account on the same day.
  assert not exists (select 1 from public.my_job_checkins('ad000000-0000-0000-0000-0000000000e2')),
         'my events: nothing for an event the Coordinator isn''t on';
  -- Nothing after the 10-day access window, even for a job they led.
  assert not exists (select 1 from public.my_job_checkins('ad000000-0000-0000-0000-0000000000e3')),
         'my events: nothing after the 10-day access window';
end $$;
reset role;
-- The overlap is over: the shift still under way is the only one counted.
update public.shifts set starts_at = now() - interval '2 hours', ends_at = now() - interval '90 minutes' where id = 'ad000000-0000-0000-0000-0000000005f5';
-- An overnight shift that started yesterday and is still under way counts today too.
update public.shifts set starts_at = (:'me_day'::date - 1 + time '22:00') at time zone :'me_tz' where id = 'ad000000-0000-0000-0000-0000000005f1';
set role authenticated;
set request.jwt.claims = '{"sub":"ad000000-0000-0000-0000-000000000002","email":"mecoord@example.com"}';
do $$
declare r record;
begin
  select * into r from public.my_job_checkins('ad000000-0000-0000-0000-0000000000e1');
  assert r.checked_in = 2 and r.signed_up = 3,
         format('my events: an overnight shift still under way is today''s (2 of 3); got %s of %s', r.checked_in, r.signed_up);
end $$;
reset role;
-- Nothing under way at all: the next one today, else today's last one, never another day's.
update public.shifts set starts_at = now() - interval '3 hours', ends_at = now() - interval '2 hours' where id = 'ad000000-0000-0000-0000-0000000005f1';
set role authenticated;
set request.jwt.claims = '{"sub":"ad000000-0000-0000-0000-000000000002","email":"mecoord@example.com"}';
do $$
declare r record;
begin
  select * into r from public.my_job_checkins('ad000000-0000-0000-0000-0000000000e1');
  assert r.signed_up = 2,
         format('my events: with nothing under way, today''s last shift (the overlap, 2), not tomorrow''s; got %s', r.signed_up);
end $$;
reset role;
update public.shifts set starts_at = now() - interval '1 hour', ends_at = now() + interval '1 hour' where id = 'ad000000-0000-0000-0000-0000000005f1';
update public.shifts set starts_at = now() - interval '30 minutes', ends_at = now() + interval '30 minutes' where id = 'ad000000-0000-0000-0000-0000000005f5';
-- The same job 9 days after the event: still within the window, so the rule above is the access window's doing.
update public.events set starts_on = :'me_day'::date - 9, ends_on = :'me_day'::date - 9 where id = 'ad000000-0000-0000-0000-0000000000e3';
set role authenticated;
set request.jwt.claims = '{"sub":"ad000000-0000-0000-0000-000000000002","email":"mecoord@example.com"}';
do $$ begin
  assert (select count(*) from public.my_job_checkins('ad000000-0000-0000-0000-0000000000e3')) = 1,
         'my events: within the 10 days the Coordinator still sees their job''s count';
end $$;
-- Cleo sees Concessions only, at each event she leads.
set request.jwt.claims = '{"sub":"ad000000-0000-0000-0000-000000000003","email":"mecoord2@example.com"}';
do $$ begin
  assert (select station_id from public.my_job_checkins('ad000000-0000-0000-0000-0000000000e1')) = 'ad000000-0000-0000-0000-0000000000b2'
     and (select signed_up from public.my_job_checkins('ad000000-0000-0000-0000-0000000000e1')) = 1,
         'my events: a second Coordinator gets only her own job';
  -- She leads Ushers at the concert, but isn't on its team: no access, no count.
  assert not exists (select 1 from public.my_job_checkins('ad000000-0000-0000-0000-0000000000e2')),
         'my events: leading a job without being on the event''s team gives nothing';
end $$;
-- A host who leads no job gets nothing (their numbers come from my_events_today).
set request.jwt.claims = '{"sub":"ad000000-0000-0000-0000-000000000001","email":"mehost@example.com"}';
do $$ begin
  assert not exists (select 1 from public.my_job_checkins('ad000000-0000-0000-0000-0000000000e1')),
         'my events: no job led, no Coordinator counts';
end $$;

-- my_events_today: a Today card's numbers -----------------------------------
do $$
declare r record;
begin
  select * into r from public.my_events_today(array['ad000000-0000-0000-0000-0000000000e1']::uuid[]);
  -- Today's shifts on jobs volunteers can see: Early, Now, Overlap, and Concessions; not tomorrow's, not the hidden job's.
  assert r.signed_up = 7 and r.checked_in = 4,
         format('my events: Today''s numbers are today''s shifts on showing jobs (4 of 7); got %s of %s', r.checked_in, r.signed_up);
  assert r.short = 2, format('my events: shifts under way with open spots (Now and Concessions, not the full overlap or the hidden job); got %s', r.short);
  assert r.has_shifts and r.ends_at = (select max(ends_at) from public.shifts where id in (
           'ad000000-0000-0000-0000-0000000005f0', 'ad000000-0000-0000-0000-0000000005f1', 'ad000000-0000-0000-0000-0000000005f5', 'ad000000-0000-0000-0000-0000000005f2')),
         'my events: the day ends when today''s last shift does';
  -- Past 1,000 rows: 600 shifts and 1,200 sign-ups today, every one counted.
  select * into r from public.my_events_today(array['ad000000-0000-0000-0000-0000000000e5']::uuid[]);
  assert r.signed_up = 1200 and r.checked_in = 600 and r.short = 0,
         format('my events: Today''s numbers past 1,000 rows (600 of 1,200); got %s of %s, %s short', r.checked_in, r.signed_up, r.short);
  -- Today in the event's own time zone: this evening's shift there, not the one on UTC's date.
  select * into r from public.my_events_today(array['ad000000-0000-0000-0000-0000000000e4']::uuid[]);
  assert r.signed_up = 2, format('my events: Today''s numbers use the event''s own day in a non-UTC time zone (2); got %s', r.signed_up);
  -- Another account's event, asked about by id: left out.
  assert (select count(*) from public.my_events_today(array['ad000000-0000-0000-0000-0000000000e1', 'ad000000-0000-0000-0000-0000000000e7']::uuid[])) = 1,
         'my events: Today''s numbers only for events the caller runs check-in for';
end $$;
-- The Volunteer Lead runs check-in, so gets the numbers; Coordinators don't (they get their own jobs' counts).
set request.jwt.claims = '{"sub":"ad000000-0000-0000-0000-000000000005","email":"melead@example.com"}';
do $$ begin
  assert (select signed_up from public.my_events_today(array['ad000000-0000-0000-0000-0000000000e1']::uuid[])) = 7,
         'my events: a Volunteer Lead gets Today''s numbers for their event';
end $$;
set request.jwt.claims = '{"sub":"ad000000-0000-0000-0000-000000000002","email":"mecoord@example.com"}';
do $$ begin
  assert not exists (select 1 from public.my_events_today(array['ad000000-0000-0000-0000-0000000000e1']::uuid[])),
         'my events: a Coordinator doesn''t get the whole event''s numbers';
  assert not exists (select 1 from public.my_event_counts(array['ad000000-0000-0000-0000-0000000000e1']::uuid[])),
         'my events: a Coordinator doesn''t get the hosts'' card numbers';
end $$;

-- my_event_counts: hosts' card numbers --------------------------------------
set request.jwt.claims = '{"sub":"ad000000-0000-0000-0000-000000000001","email":"mehost@example.com"}';
do $$
declare r record;
begin
  -- Past 1,000 rows: 1,500 shifts, 1,100 things to bring, and 1,100 booths, every one counted.
  select * into r from public.my_event_counts(array['ad000000-0000-0000-0000-0000000000e5']::uuid[]);
  assert r.shifts = 1500 and r.shift_filled = 2100 and r.shift_cap = 3000,
         format('my events: shift spots past 1,000 rows (2,100 of 3,000 in 1,500 shifts); got %s of %s in %s', r.shift_filled, r.shift_cap, r.shifts);
  assert r.items = 1100 and r.items_left = 1100 and r.signups is null,
         format('my events: things to bring past 1,000 rows (1,100 still needed); got %s in %s', r.items_left, r.items);
  select * into r from public.my_event_counts(array['ad000000-0000-0000-0000-0000000000e6']::uuid[]);
  assert r.signups = 1100, format('my events: a fair''s booths past 1,000 rows (1,100); got %s', r.signups);
  -- Only jobs volunteers can see: the hidden job's shift adds no spots.
  select * into r from public.my_event_counts(array['ad000000-0000-0000-0000-0000000000e1']::uuid[]);
  assert r.shifts = 5 and r.shift_cap = 18, format('my events: hidden jobs aren''t counted (5 shifts, 18 spots); got %s, %s', r.shifts, r.shift_cap);
  -- Another account's event, asked about by id: left out.
  assert (select count(*) from public.my_event_counts(array['ad000000-0000-0000-0000-0000000000e1', 'ad000000-0000-0000-0000-0000000000e7']::uuid[])) = 1,
         'my events: card numbers only for the caller''s own events';
  assert not exists (select 1 from public.my_events_today(array['ad000000-0000-0000-0000-0000000000e7']::uuid[])),
         'my events: no Today numbers for another account''s event';
end $$;
-- Someone with no part in the account gets nothing.
set request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000006","email":"stranger@example.com"}';
do $$ begin
  assert not exists (select 1 from public.my_job_checkins('ad000000-0000-0000-0000-0000000000e1')), 'my events: a stranger gets no counts';
  assert not exists (select 1 from public.my_last_draft_save()), 'my events: a stranger has no draft to pick up';
  assert not exists (select 1 from public.my_event_counts(array['ad000000-0000-0000-0000-0000000000e1', 'ad000000-0000-0000-0000-0000000000e6']::uuid[])),
         'my events: a stranger gets no card numbers';
  assert not exists (select 1 from public.my_events_today(array['ad000000-0000-0000-0000-0000000000e1']::uuid[])),
         'my events: a stranger gets no Today numbers';
  -- The plan check answers a stranger only with "not found", never a real reason.
  assert not exists (select 1 from public.my_drafts_publish_blocks(array['ad000000-0000-0000-0000-0000000000d1']::uuid[])
                      where reason <> 'That event wasn''t found.'),
         'my events: a stranger learns nothing from the plan check';
end $$;
reset role;
set role anon;
do $$
declare ok boolean;
begin
  ok := false;
  begin perform 1 from public.my_job_checkins('ad000000-0000-0000-0000-0000000000e1');
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'my events: the public can''t call my_job_checkins';
  ok := false;
  begin perform 1 from public.my_last_draft_save();
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'my events: the public can''t call my_last_draft_save';
  ok := false;
  begin perform 1 from public.my_event_counts(array['ad000000-0000-0000-0000-0000000000e1']::uuid[]);
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'my events: the public can''t call my_event_counts';
  ok := false;
  begin perform 1 from public.my_events_today(array['ad000000-0000-0000-0000-0000000000e1']::uuid[]);
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'my events: the public can''t call my_events_today';
  ok := false;
  begin perform 1 from public.my_drafts_publish_blocks(array['ad000000-0000-0000-0000-0000000000d1']::uuid[]);
  exception when insufficient_privilege then ok := true; end;
  assert ok, 'my events: the public can''t call my_drafts_publish_blocks';
end $$;
reset role;

-- Where you left off: the draft *you* saved last, never a teammate's save, within 14 days, not a past draft.
set role authenticated;
set request.jwt.claims = '{"sub":"ad000000-0000-0000-0000-000000000001","email":"mehost@example.com"}';
do $$ begin
  assert (select event_id from public.my_last_draft_save()) = 'ad000000-0000-0000-0000-0000000000d1'
     and (select area from public.my_last_draft_save()) = 'volunteers',
         'my events: Where you left off is the draft you saved last (not a Co-host''s newer save, a published event, or a draft whose date went by)';
end $$;
set request.jwt.claims = '{"sub":"ad000000-0000-0000-0000-000000000004","email":"mecohost@example.com"}';
do $$ begin
  assert (select event_id from public.my_last_draft_save()) = 'ad000000-0000-0000-0000-0000000000d2',
         'my events: the Co-host''s Where you left off is their own save';
end $$;
-- A Volunteer Lead's own save on a draft they manage is theirs to pick up.
set request.jwt.claims = '{"sub":"ad000000-0000-0000-0000-000000000005","email":"melead@example.com"}';
do $$ begin
  assert (select event_id from public.my_last_draft_save()) = 'ad000000-0000-0000-0000-0000000000d3'
     and (select area from public.my_last_draft_save()) = 'volunteers',
         'my events: a Volunteer Lead''s own save on their draft is Where they left off';
end $$;
-- A Coordinator doesn't manage the draft, so their save isn't offered.
set request.jwt.claims = '{"sub":"ad000000-0000-0000-0000-000000000002","email":"mecoord@example.com"}';
do $$ begin
  assert not exists (select 1 from public.my_last_draft_save()), 'my events: a Coordinator''s save on a draft they don''t manage isn''t offered';
end $$;
reset role;
-- Older than 14 days: nothing.
update public.event_saves set saved_at = now() - interval '15 days' where event_id = 'ad000000-0000-0000-0000-0000000000d1';
set role authenticated;
set request.jwt.claims = '{"sub":"ad000000-0000-0000-0000-000000000001","email":"mehost@example.com"}';
do $$ begin
  assert not exists (select 1 from public.my_last_draft_save()), 'my events: a save older than 14 days isn''t picked up';
end $$;
reset role;
-- Someone who left the account no longer gets their old draft back.
update public.event_saves set saved_at = now() - interval '1 day' where event_id = 'ad000000-0000-0000-0000-0000000000d1';
delete from public.organization_members where user_id = 'ad000000-0000-0000-0000-000000000004';
set role authenticated;
set request.jwt.claims = '{"sub":"ad000000-0000-0000-0000-000000000004","email":"mecohost@example.com"}';
do $$ begin
  assert not exists (select 1 from public.my_last_draft_save()), 'my events: a draft you no longer manage isn''t offered';
end $$;
reset role;
-- Everything this section made, its people too.
delete from public.events where organization_id in ('ad000000-0000-0000-0000-0000000000a1', 'ad000000-0000-0000-0000-0000000000a2');
delete from public.organization_members where organization_id in ('ad000000-0000-0000-0000-0000000000a1', 'ad000000-0000-0000-0000-0000000000a2');
delete from public.organizations where id in ('ad000000-0000-0000-0000-0000000000a1', 'ad000000-0000-0000-0000-0000000000a2');
delete from auth.users where id::text like 'ad000000-0000-0000-0000-00000000000_';
do $$ begin
  assert not exists (select 1 from auth.users where email like 'me%@example.com' and id::text like 'ad000000-%'), 'my events: test people cleaned up';
end $$;

-- ---------------------------------------------------------------------------
-- Sign-up offers (20270214000000_tmea_campaign.sql): the campaign record is admins' only, the page's one public read
-- returns only shown packages in the offer (with monthly prices) while /pricing is hidden, requests go in only
-- through submit_campaign_request() with the server's key (in time by the server's clock, one per email an hour),
-- the admin's decisions are admins' only and logged, invitations may start someone on Free, the campaign goes along
-- to the invitation and the account only with the offer, and each account gets one reminder.
-- ---------------------------------------------------------------------------
reset role;
insert into auth.users (id, email, raw_user_meta_data) values
  ('cc000000-0000-0000-0000-000000000001', 'offerhost@example.com', '{"full_name":"Olive Host"}'),
  ('cc000000-0000-0000-0000-000000000002', 'offeradmin@example.com', '{"full_name":"Odin Admin"}');
insert into public.platform_admins (user_id) values ('cc000000-0000-0000-0000-000000000002');
insert into public.organizations (id, name, slug, subscription_status, free_until, package)
values ('cc000000-0000-0000-0000-0000000000a1', 'Cedar Ridge Band Boosters', 'cedar-ridge-offer', 'comped', current_date + 10, 'event');
insert into public.organization_members (organization_id, user_id, role)
values ('cc000000-0000-0000-0000-0000000000a1', 'cc000000-0000-0000-0000-000000000001', 'owner');
create temp table offer_tiers_before as select code, show_on_website, retired_at, price_month_cents, price_year_cents from public.plan_tiers;
update public.plan_tiers set retired_at = null, show_on_website = true where code in ('volunteer', 'event');
update public.plan_tiers set price_month_cents = 5900, price_year_cents = 49500 where code = 'event';
update public.plan_tiers set price_month_cents = 2500, price_year_cents = 21000 where code = 'volunteer';
update public.plan_tiers set show_on_website = false, recommended = false where code = 'district';
update public.site_settings set pricing_page_live = false;
update public.campaigns
   set packages = '{volunteer,event,district}', offer_ends_on = current_date + 5, free_through = current_date + 60,
       convention_starts_on = current_date + 1, convention_ends_on = current_date + 3, booth = null, call_link = null,
       pdf_path = null, pdf_file_name = null, pdf_bytes = null, pdf_pages = null, digest_sent_through = null
 where key = 'tmea-2027';

-- Visitors: the page's read, and nothing else.
set role anon;
set request.jwt.claims = '{}';
do $$
declare
  page jsonb := public.campaign_page('tmea');
  ok boolean := false;
begin
  assert page is not null, 'offer: the page reads its campaign while /pricing is hidden';
  assert (page ->> 'pricing_live')::boolean = false, 'offer: the page knows /pricing is hidden (its links follow the switch)';
  assert (select count(*) from jsonb_array_elements(page -> 'packages')) = 2, 'offer: only packages in the offer that the website shows';
  assert not exists (select 1 from jsonb_array_elements(page -> 'packages') p where p ->> 'code' = 'district'),
         'offer: a hidden package in the offer stays off the page';
  assert (select (p ->> 'price_month_cents')::int from jsonb_array_elements(page -> 'packages') p where p ->> 'code' = 'event') = 5900,
         'offer: the page has monthly prices';
  assert page -> 'free' ->> 'code' = 'free', 'offer: the page can say what Free includes';
  assert page::text not like '%pdf_path%' and page::text not like '%digest%' and page::text not like '%updated_by%',
         'offer: no storage path, digest, or who changed it';
  assert public.campaign_page('nothing-here') is null, 'offer: no campaign at that address';
  begin
    perform 1 from public.campaigns;
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'offer: a visitor can''t read the campaign record';
  ok := false;
  begin
    perform public.submit_campaign_request('tmea-2027', 'Ana Reyes', 'ana@example.org', 'Cedar Ridge High School', null,
                                           array['band'], 'director', null, false, null, null);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'offer: a visitor can''t write requests straight to the database';
end $$;

-- A host: no campaign record, no admin actions, no direct requests.
set role authenticated;
set request.jwt.claims = '{"sub":"cc000000-0000-0000-0000-000000000001","email":"offerhost@example.com"}';
do $$
declare ok boolean := false;
begin
  assert not exists (select 1 from public.campaigns), 'offer: a host can''t read the campaign record';
  begin
    perform public.admin_save_campaign('tmea-2027', 'TMEA 2027', current_date, current_date + 90, current_date, current_date, 'Austin', null, null, array['event'], null);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'offer: a host can''t change the campaign';
  ok := false;
  begin
    update public.campaigns set booth = '99';
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'offer: a host can''t write the campaign directly';
  ok := false;
  begin
    perform public.admin_set_campaign_pdf('tmea-2027', null, null, null, null);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'offer: a host can''t change the PDF';
  ok := false;
  begin
    perform public.submit_campaign_request('tmea-2027', 'Ana Reyes', 'ana@example.org', 'Cedar Ridge High School', null,
                                           array['band'], 'director', null, false, null, null);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'offer: a signed-in person can''t write requests straight to the database';
  ok := false;
  begin
    perform public.claim_campaign_digest('tmea-2027', true);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'offer: a host can''t read the digest';
  ok := false;
  begin
    perform 1 from public.campaign_reminders_due();
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'offer: a host can''t list reminders';
  ok := false;
  begin
    perform public.admin_give_campaign_offer(gen_random_uuid(), 'cc000000-0000-0000-0000-0000000000a1', 'event');
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'offer: a host can''t give an account the offer';
  ok := false;
  begin
    perform public.finish_campaign_digest('tmea-2027', '{}', true);
  exception when insufficient_privilege then ok := true;
  end;
  assert ok, 'offer: a host can''t mark the digest sent';
end $$;

-- The server: requests, in time by its clock, one card per email an hour, checked answers.
reset role;
set role service_role;
do $$
declare
  r jsonb;
  r2 jsonb;
  ok boolean := false;
begin
  r := public.submit_campaign_request('tmea-2027', ' Ana  Reyes ', 'AReyes@Cedar.example.org', 'Cedar Ridge High School', '(512) 555-0147',
                                      array['band'], 'director', 'event', false, current_date + 60, 'Booth QR code');
  assert r ->> 'status' = 'saved' and (r ->> 'in_time')::boolean, 'offer: a request before the last day is in time';
  assert (r ->> 'free_through')::date = current_date + 60, 'offer: the shown free-through date is saved';
  r2 := public.submit_campaign_request('tmea-2027', 'Ana Reyes', 'areyes@cedar.example.org', 'Cedar Ridge High School', null,
                                       array['band', 'choir'], 'staff', 'volunteer', true, null, null);
  assert r2 ->> 'status' = 'duplicate' and r2 ->> 'id' = r ->> 'id', 'offer: the same email within the hour is the same request';
  -- A second send within the hour updates the answers, never "in time" (Engineer 7, built check).
  assert (select plan_code = 'volunteer' and programs = '{band,choir}' and program_role = 'staff' and says_has_account
                 and phone = '(512) 555-0147' and in_time
            from public.pilot_requests where id = (r ->> 'id')::uuid),
         'offer: a second send keeps the newest package, programs, role, and account answer, and the first phone';
  r2 := public.submit_campaign_request('tmea-2027', 'Ana Reyes', 'areyes@cedar.example.org', 'Cedar Ridge High School', null,
                                       array['band'], 'director', 'event', false, null, null);
  assert (select plan_code = 'event' and program_role = 'director' and not says_has_account from public.pilot_requests where id = (r ->> 'id')::uuid),
         'offer: and a third puts back what was sent last';
  -- "Other school staff" is a role (owner, built check).
  r2 := public.submit_campaign_request('tmea-2027', 'Sam Ortiz', 'sortiz@example.org', 'Lakeside Middle School', null,
                                       array['other'], 'staff', 'event', false, null, null);
  assert r2 ->> 'status' = 'saved', 'offer: other school staff can ask';
  -- In time, for the trial and "doesn't get the offer" invitations below.
  perform public.submit_campaign_request('tmea-2027', 'Tina Park', 'tpark@example.org', 'Westlake High School', null,
                                         array['choir'], 'director', 'event', false, null, null);
  perform public.submit_campaign_request('tmea-2027', 'Nora Diaz', 'ndiaz@example.org', 'Oak Hill High School', null,
                                         array['band'], 'director', 'event', false, null, null);
  r := public.submit_campaign_request('tmea-2027', 'Marcus Bell', 'mbell@example.org', 'Cedar Ridge HS', null,
                                      array['band', 'choir'], 'booster', null, true, current_date + 400, null);
  assert r ->> 'status' = 'saved' and (r ->> 'free_through')::date = current_date + 60,
         'offer: "Not sure yet" is fine, and a shown date past the campaign''s isn''t kept';
  begin
    perform public.submit_campaign_request('tmea-2027', 'Bo', 'bo@example.org', 'Lakeside', null, '{}', 'director', null, false, null, null);
  exception when sqlstate 'P0001' then ok := sqlerrm = 'Choose a program';
  end;
  assert ok, 'offer: a program is needed';
  ok := false;
  begin
    perform public.submit_campaign_request('tmea-2027', 'Bo Lane', 'bo@example.org', 'Lakeside', null, array['band'], 'teacher', null, false, null, null);
  exception when sqlstate 'P0001' then ok := sqlerrm = 'Choose your role';
  end;
  assert ok, 'offer: a role from the list is needed';
  ok := false;
  begin
    perform public.submit_campaign_request('tmea-2027', 'Bo Lane', 'bo@example.org', 'Lakeside', null, array['band'], 'director', 'district', false, null, null);
  exception when sqlstate 'P0001' then ok := sqlerrm like 'That package isn''t in the offer%';
  end;
  assert ok, 'offer: a package hidden from the website can''t be chosen';
  ok := false;
  begin
    perform public.submit_campaign_request('tmea-2027', 'Bo Lane', 'not-an-email', 'Lakeside', null, array['band'], 'director', null, false, null, null);
  exception when sqlstate 'P0001' then ok := sqlerrm like 'Enter an email%';
  end;
  assert ok, 'offer: a real email is needed';
  -- The digest (decision 14): the new requests, at most once an hour while the offer is open; marked only once sent.
  r := public.claim_campaign_digest('tmea-2027', false);
  assert jsonb_array_length(r) = 5, 'offer: the digest has the new requests';
  assert jsonb_array_length(public.claim_campaign_digest('tmea-2027', false)) = 0, 'offer: one digest an hour while the offer is open';
  perform public.finish_campaign_digest('tmea-2027', '{}', false);
  assert jsonb_array_length(public.claim_campaign_digest('tmea-2027', false)) = 5,
         'offer: a digest that couldn''t send leaves its requests for the next one';
  perform public.finish_campaign_digest('tmea-2027', (select array_agg((x ->> 'id')::uuid) from jsonb_array_elements(r) x), true);
  assert jsonb_array_length(public.claim_campaign_digest('tmea-2027', true)) = 0, 'offer: the digest never sends a request twice';
  r2 := public.submit_campaign_request('tmea-2027', 'Quinn Lee', 'qlee@example.org', 'Lakeside Middle School', null,
                                       array['band'], 'booster', null, false, null, null);
  assert jsonb_array_length(public.claim_campaign_digest('tmea-2027', false)) = 0, 'offer: a request within the hour waits for the next digest';
  assert jsonb_array_length(public.claim_campaign_digest('tmea-2027', true)) = 1, 'offer: and is in it';
end $$;
reset role;
do $$ begin
  assert (select times_sent from public.pilot_requests where email = 'areyes@cedar.example.org') = 3, 'offer: each send within the hour is counted on the card';
  assert (select name from public.pilot_requests where email = 'areyes@cedar.example.org') = 'Ana Reyes', 'offer: names are tidied';
end $$;
-- After the last day (Central): still saved, not in time.
update public.campaigns set offer_ends_on = current_date - 1 where key = 'tmea-2027';
set role service_role;
do $$
declare r jsonb;
begin
  r := public.submit_campaign_request('tmea-2027', 'Late Larry', 'late@example.org', 'Hendrickson High School', null,
                                      array['orchestra'], 'director', null, false, null, null);
  assert r ->> 'status' = 'saved' and not (r ->> 'in_time')::boolean, 'offer: a request after the last day is saved but not in time';
  perform public.submit_campaign_request('tmea-2027', 'Late Lucy', 'lucy@example.org', 'Hendrickson High School', null,
                                         array['band'], 'director', 'event', false, null, null);
end $$;
reset role;
update public.campaigns set offer_ends_on = current_date + 5 where key = 'tmea-2027';

-- An admin: the settings' rules, the PDF's folder, the offer decision, Free invitations, and the campaign carried.
set role authenticated;
set request.jwt.claims = '{"sub":"cc000000-0000-0000-0000-000000000002","email":"offeradmin@example.com"}';
do $$
declare
  ok boolean := false;
  ana uuid := (select id from public.pilot_requests where email = 'areyes@cedar.example.org');
  marcus uuid := (select id from public.pilot_requests where email = 'mbell@example.org');
  late uuid := (select id from public.pilot_requests where email = 'late@example.org');
  lucy uuid := (select id from public.pilot_requests where email = 'lucy@example.org');
  tina uuid := (select id from public.pilot_requests where email = 'tpark@example.org');
  nora uuid := (select id from public.pilot_requests where email = 'ndiaz@example.org');
  old text;
  inv uuid;
begin
  assert (select count(*) from public.campaigns) >= 1, 'offer: an admin reads the campaign record';
  begin
    perform public.admin_save_campaign('tmea-2027', 'TMEA 2027', current_date + 5, current_date + 30, current_date + 1, current_date + 3,
                                       'San Antonio', null, null, array['event'], null);
  exception when sqlstate 'P0001' then ok := sqlerrm like 'Free through can only move later%';
  end;
  assert ok, 'offer: free-through can''t move earlier';
  ok := false;
  begin
    perform public.admin_save_campaign('tmea-2027', 'TMEA 2027', current_date + 5, current_date + 60, current_date + 1, current_date + 3,
                                       'San Antonio', null, 'http://example.com/call', array['event'], null);
  exception when sqlstate 'P0001' then ok := sqlerrm like '%https://%';
  end;
  assert ok, 'offer: the call link must be https';
  ok := false;
  begin
    perform public.admin_save_campaign('tmea-2027', 'TMEA 2027', current_date + 5, current_date + 60, current_date + 1, current_date + 3,
                                       'San Antonio', null, null, array['event', 'district'], null);
  exception when sqlstate 'P0001' then ok := sqlerrm like 'Only packages shown on the website%';
  end;
  assert ok, 'offer: only packages shown on the website can be in the offer';
  ok := false;
  begin
    perform public.admin_save_campaign('tmea-2027', 'TMEA 2027', current_date + 5, current_date + 60, current_date + 1, current_date + 3,
                                       'San Antonio', '12345678901', null, array['event'], null);
  exception when sqlstate 'P0001' then ok := sqlerrm like '%10 characters%';
  end;
  assert ok, 'offer: booth numbers are short';
  perform public.admin_save_campaign('tmea-2027', 'TMEA 2027', current_date + 5, current_date + 90, current_date + 1, current_date + 3,
                                     'San Antonio', '1234', 'https://example.com/call', array['event', 'volunteer'], 'Booth assigned');
  assert (select packages from public.campaigns where key = 'tmea-2027') = '{volunteer,event}', 'offer: packages are kept in the website''s order';
  assert exists (select 1 from public.admin_log where action = 'campaign_changed' and details -> 'changes' ? 'booth'
                   and details ->> 'note' = 'Booth assigned'), 'offer: changes are logged';
  ok := false;
  begin
    perform public.admin_set_campaign_pdf('tmea-2027', 'other/00000000-0000-0000-0000-000000000000.pdf', 'x.pdf', 1, 100);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'offer: the PDF must be in the campaign''s folder';
  old := public.admin_set_campaign_pdf('tmea-2027', 'tmea-2027/00000000-0000-0000-0000-000000000001.pdf', 'overview.pdf', 1, 280000);
  assert old is null, 'offer: the first PDF replaces nothing';
  old := public.admin_set_campaign_pdf('tmea-2027', 'tmea-2027/00000000-0000-0000-0000-000000000002.pdf', 'overview-v2.pdf', 2, 300000);
  assert old = 'tmea-2027/00000000-0000-0000-0000-000000000001.pdf', 'offer: replacing the PDF hands back the old file to delete';

  -- The offer decision.
  perform public.admin_set_campaign_offer(late, false, 'After the last day');
  assert (select offer_decision from public.pilot_requests where id = late) = 'not', 'offer: an admin decides a request doesn''t get the offer';
  assert exists (select 1 from public.admin_log where action = 'campaign_offer_not_given' and details ->> 'request' = late::text), 'offer: the decision is logged';

  -- Invitations: Free with no free period, and the campaign carried only with the offer.
  perform public.admin_send_host_invitation('late@example.org', 'Late Larry', null, null, 'free', 'none', null, late);
  perform public.admin_send_host_invitation('areyes@cedar.example.org', 'Ana Reyes', 'Cedar Ridge High School Band', null, 'event', 'comped', current_date + 60, ana);
  ok := false;
  begin
    perform public.admin_send_host_invitation('x@example.org', 'Xavier', null, null, 'event', 'comped', null, null);
  exception when sqlstate 'P0001' then ok := true;
  end;
  assert ok, 'offer: a free period still needs its last day';
  -- Free with no free period is only for the Free packages (Engineer 9, built check).
  ok := false;
  begin
    perform public.admin_send_host_invitation('x@example.org', 'Xavier', null, null, 'event', 'none', null, null);
  exception when sqlstate 'P0001' then ok := sqlerrm like 'With no free period, pick Free%';
  end;
  assert ok, 'offer: a paid package can''t start with no free period';
  ok := false;
  begin
    perform public.admin_invite_host('x@example.org', null, 'event', 'none', null);
  exception when sqlstate 'P0001' then ok := sqlerrm like 'With no free period, pick Free%';
  end;
  assert ok, 'offer: nor through the plain invitation';
  ok := false;
  begin
    perform public.admin_save_host_lead('x@example.org', 'Xavier', null, null, 'event', 'none', null, null, null);
  exception when sqlstate 'P0001' then ok := sqlerrm like 'With no free period, pick Free%';
  end;
  assert ok, 'offer: nor saved for later';
  -- A late request nobody decided doesn't carry the offer (Engineer 1); a trial never does (Engineer 9).
  perform public.admin_send_host_invitation('lucy@example.org', 'Late Lucy', null, null, 'event', 'comped', current_date + 60, lucy);
  perform public.admin_send_host_invitation('tpark@example.org', 'Tina Park', null, null, 'event', 'trialing', current_date + 30, tina);
  -- Deciding "doesn't get the offer" takes the campaign off an invitation that's waiting.
  perform public.admin_send_host_invitation('ndiaz@example.org', 'Nora Diaz', null, null, 'event', 'comped', current_date + 60, nora);
  reset role; -- admins don't read host_invitations directly: look as the test runner, then carry on as the admin
  assert (select campaign from public.host_invitations where email = 'ndiaz@example.org') = 'tmea-2027', 'offer: in time and undecided carries the offer';
  set role authenticated;
  perform public.admin_set_campaign_offer(nora, false, null);

  -- An existing account gets the offer's date (decision 9), and a co-host invitation for another person. "Not sure
  -- yet" needs a package chosen; a bigger package the account already has stays (Engineer 2, built check).
  ok := false;
  begin
    perform public.admin_give_campaign_offer(marcus, 'cc000000-0000-0000-0000-0000000000a1');
  exception when sqlstate 'P0001' then ok := sqlerrm = 'Choose a package to give';
  end;
  assert ok, 'offer: "Not sure yet" needs the admin to choose a package';
  perform public.admin_give_campaign_offer(marcus, 'cc000000-0000-0000-0000-0000000000a1', 'volunteer');
  inv := public.admin_invite_campaign_cohost(late, 'cc000000-0000-0000-0000-0000000000a1');
  assert (select offer_decision = 'cohost' and cohost_organization_id = 'cc000000-0000-0000-0000-0000000000a1' from public.pilot_requests where id = late),
         'offer: the request says they were added as a co-host';
  ok := false;
  begin
    perform public.admin_invite_campaign_cohost(late, 'cc000000-0000-0000-0000-0000000000a1');
  exception when sqlstate 'P0001' then ok := sqlerrm like '%already has an invitation%';
  end;
  assert ok, 'offer: one co-host invitation at a time';
end $$;
reset role;

do $$ begin
  assert (select package from public.organizations where id = 'cc000000-0000-0000-0000-0000000000a1') = 'event',
         'offer: an account on a bigger package keeps it';
  assert (select subscription_status = 'comped' and free_until = current_date + 60 and campaign = 'tmea-2027'
            from public.organizations where id = 'cc000000-0000-0000-0000-0000000000a1'), 'offer: an existing account gets the date and the label';
  assert (select plan_status = 'none' and free_until is null and campaign is null from public.host_invitations where email = 'late@example.org'),
         'offer: an invitation can start someone on Free, and a request without the offer carries no campaign';
  assert (select campaign from public.host_invitations where email = 'areyes@cedar.example.org') = 'tmea-2027',
         'offer: the campaign goes on the invitation';
  assert exists (select 1 from public.invitations where email = 'late@example.org' and as_host and organization_id = 'cc000000-0000-0000-0000-0000000000a1'),
         'offer: an admin invites the person as a co-host on the account';
  assert (select campaign is null from public.host_invitations where email = 'lucy@example.org'),
         'offer: a late request nobody decided doesn''t carry the offer';
  assert (select campaign is null from public.host_invitations where email = 'tpark@example.org'), 'offer: a trial doesn''t carry the offer';
  assert (select campaign is null from public.host_invitations where email = 'ndiaz@example.org'),
         'offer: "doesn''t get the offer" takes the campaign off a waiting invitation';
end $$;
-- An account on Free gets the package they picked (Engineer 2, built check).
do $$ begin
  perform set_config('app.package_change', 'on', true);
  update public.organizations set package = 'free' where id = 'cc000000-0000-0000-0000-0000000000a1';
end $$;
set role authenticated;
set request.jwt.claims = '{"sub":"cc000000-0000-0000-0000-000000000002","email":"offeradmin@example.com"}';
select public.admin_give_campaign_offer((select id from public.pilot_requests where email = 'mbell@example.org'),
                                        'cc000000-0000-0000-0000-0000000000a1', 'event');
reset role;
do $$ begin
  assert (select package from public.organizations where id = 'cc000000-0000-0000-0000-0000000000a1') = 'event',
         'offer: an account on Free moves to the package given';
end $$;
-- One reminder per account, through the daily job.
update public.organizations set free_until = current_date + 10 where id = 'cc000000-0000-0000-0000-0000000000a1';
set role service_role;
do $$ begin
  assert exists (select 1 from public.campaign_reminders_due() where organization_id = 'cc000000-0000-0000-0000-0000000000a1'),
         'offer: a campaign account still free is due its reminder in the month before';
  perform public.mark_campaign_reminder_sent('cc000000-0000-0000-0000-0000000000a1');
  assert not exists (select 1 from public.campaign_reminders_due() where organization_id = 'cc000000-0000-0000-0000-0000000000a1'),
         'offer: and gets it once';
end $$;
reset role;
-- An account on Free has nothing to lose when its free period ends: no reminder (Engineer 2, built check).
do $$ begin
  perform set_config('app.package_change', 'on', true);
  update public.organizations set package = 'free', campaign_reminder_sent_at = null where id = 'cc000000-0000-0000-0000-0000000000a1';
end $$;
set role service_role;
do $$ begin
  assert not exists (select 1 from public.campaign_reminders_due() where organization_id = 'cc000000-0000-0000-0000-0000000000a1'),
         'offer: an account on Free isn''t reminded';
end $$;
reset role;
-- The account gets its date only from the account's invitation; a new account set up from Ana's invitation is labeled.
insert into auth.users (id, email, raw_user_meta_data) values
  ('cc000000-0000-0000-0000-000000000003', 'areyes@cedar.example.org', '{"full_name":"Ana Reyes"}');
set role authenticated;
set request.jwt.claims = '{"sub":"cc000000-0000-0000-0000-000000000003","email":"areyes@cedar.example.org"}';
select 1 from public.create_organization('Cedar Ridge High School Band', 'cedar-ridge-band-offer');
reset role;
do $$ begin
  assert (select campaign = 'tmea-2027' and package = 'event' and subscription_status = 'comped' and free_until = current_date + 60
            from public.organizations where slug = 'cedar-ridge-band-offer'), 'offer: the campaign, package, and date reach the new account';
end $$;
update public.plan_tiers t set show_on_website = b.show_on_website, retired_at = b.retired_at,
       price_month_cents = b.price_month_cents, price_year_cents = b.price_year_cents
  from offer_tiers_before b where b.code = t.code;

-- ---------------------------------------------------------------------------
-- Free's limits once a package or free period has ended (20270215000000_free_limits.sql, owner decisions
-- 2026-12-06): everyone on the team and every invitation already sent keep their access; nobody new joins until
-- the team is within the limit of the package the account is on now. Free and active accounts are unchanged.
-- ---------------------------------------------------------------------------
reset role;
insert into auth.users (id, email, raw_user_meta_data) values
  ('f7000000-0000-0000-0000-000000000001', 'flowner@example.com', '{"full_name":"Fay Owner"}'),
  ('f7000000-0000-0000-0000-000000000002', 'flcohost@example.com', '{"full_name":"Cal Cohost"}'),
  ('f7000000-0000-0000-0000-000000000003', 'fllead@example.com', '{"full_name":"Liv Lead"}'),
  ('f7000000-0000-0000-0000-000000000004', 'flcoord@example.com', '{"full_name":"Cori Coord"}'),
  ('f7000000-0000-0000-0000-000000000005', 'flinvhost@example.com', '{"full_name":"Ivy Invited"}'),
  ('f7000000-0000-0000-0000-000000000006', 'flinvcoord@example.com', '{"full_name":"Ike Invited"}'),
  ('f7000000-0000-0000-0000-000000000007', 'flnew@example.com', '{"full_name":"Nell New"}'),
  ('f7000000-0000-0000-0000-000000000011', 'trowner@example.com', '{"full_name":"Tara Trial"}'),
  ('f7000000-0000-0000-0000-000000000012', 'trcohost@example.com', '{"full_name":"Tom Trialco"}'),
  ('f7000000-0000-0000-0000-000000000013', 'trlead@example.com', '{"full_name":"Tess Triallead"}'),
  ('f7000000-0000-0000-0000-000000000021', 'pdowner@example.com', '{"full_name":"Pia Paid"}'),
  ('f7000000-0000-0000-0000-000000000022', 'pdcohost@example.com', '{"full_name":"Pete Paidco"}'),
  ('f7000000-0000-0000-0000-000000000031', 'frowner@example.com', '{"full_name":"Fern Free"}'),
  ('f7000000-0000-0000-0000-000000000032', 'frcohost@example.com', '{"full_name":"Finn Freeco"}');
-- Each account is set up while its package is active (Event Command for the free period, Volunteer Command for
-- the trial and the paid package), then its package or free period ends.
insert into public.organizations (id, name, slug, subscription_status, free_until) values
  ('f7000000-0000-0000-0000-0000000000a1', 'Ended Offer Band', 'fl-ended-offer', 'comped', date '2099-01-01'),
  ('f7000000-0000-0000-0000-0000000000a2', 'Ended Trial PTO', 'fl-ended-trial', 'trialing', date '2099-01-01'),
  ('f7000000-0000-0000-0000-0000000000a3', 'Lapsed Paid PTO', 'fl-lapsed-paid', 'active', null),
  ('f7000000-0000-0000-0000-0000000000a4', 'Always Free PTO', 'fl-always-free', 'none', null);
do $$ begin
  perform set_config('app.package_change', 'on', true);
  update public.organizations set package = 'event' where id = 'f7000000-0000-0000-0000-0000000000a1';
  update public.organizations set package = 'volunteer' where id in ('f7000000-0000-0000-0000-0000000000a2', 'f7000000-0000-0000-0000-0000000000a3');
  update public.organizations set package = 'free' where id = 'f7000000-0000-0000-0000-0000000000a4';
end $$;
insert into public.organization_members (organization_id, user_id, role) values
  ('f7000000-0000-0000-0000-0000000000a1', 'f7000000-0000-0000-0000-000000000001', 'owner'),
  ('f7000000-0000-0000-0000-0000000000a1', 'f7000000-0000-0000-0000-000000000002', 'admin'),
  ('f7000000-0000-0000-0000-0000000000a2', 'f7000000-0000-0000-0000-000000000011', 'owner'),
  ('f7000000-0000-0000-0000-0000000000a2', 'f7000000-0000-0000-0000-000000000012', 'admin'),
  ('f7000000-0000-0000-0000-0000000000a3', 'f7000000-0000-0000-0000-000000000021', 'owner'),
  ('f7000000-0000-0000-0000-0000000000a3', 'f7000000-0000-0000-0000-000000000022', 'admin'),
  ('f7000000-0000-0000-0000-0000000000a4', 'f7000000-0000-0000-0000-000000000031', 'owner'),
  ('f7000000-0000-0000-0000-0000000000a4', 'f7000000-0000-0000-0000-000000000032', 'admin');
insert into public.events (id, organization_id, name, slug, status, event_type, starts_on, ends_on, window_start, window_end, venue_address, timezone) values
  ('f7000000-0000-0000-0000-0000000000e1', 'f7000000-0000-0000-0000-0000000000a1', 'Spring Clinic', 'fl-spring-clinic', 'draft', 'volunteer',
   current_date + 40, current_date + 40, now() + interval '40 days', now() + interval '40 days 5 hours', '1 Band Hall Rd', 'America/Chicago'),
  ('f7000000-0000-0000-0000-0000000000e2', 'f7000000-0000-0000-0000-0000000000a2', 'Field Day', 'fl-field-day', 'draft', 'volunteer',
   current_date + 40, current_date + 40, now() + interval '40 days', now() + interval '40 days 5 hours', '2 School Rd', 'America/Chicago'),
  ('f7000000-0000-0000-0000-0000000000e3', 'f7000000-0000-0000-0000-0000000000a3', 'Book Fair', 'fl-book-fair', 'draft', 'volunteer',
   current_date + 40, current_date + 40, now() + interval '40 days', now() + interval '40 days 5 hours', '3 School Rd', 'America/Chicago');
insert into public.stations (id, event_id, name) values
  ('f7000000-0000-0000-0000-0000000000b1', 'f7000000-0000-0000-0000-0000000000e1', 'Parking');
insert into public.event_staff (event_id, user_id, role) values
  ('f7000000-0000-0000-0000-0000000000e1', 'f7000000-0000-0000-0000-000000000003', 'volunteer_director'),
  ('f7000000-0000-0000-0000-0000000000e1', 'f7000000-0000-0000-0000-000000000004', 'section_lead'),
  ('f7000000-0000-0000-0000-0000000000e2', 'f7000000-0000-0000-0000-000000000013', 'volunteer_director');
insert into public.invitations (organization_id, email, as_host, invited_by) values
  ('f7000000-0000-0000-0000-0000000000a1', 'flinvhost@example.com', true, 'f7000000-0000-0000-0000-000000000001');
insert into public.invitations (organization_id, event_id, email, role, station_id, invited_by) values
  ('f7000000-0000-0000-0000-0000000000a1', 'f7000000-0000-0000-0000-0000000000e1', 'flinvcoord@example.com', 'section_lead',
   'f7000000-0000-0000-0000-0000000000b1', 'f7000000-0000-0000-0000-000000000001');
-- The free period ended yesterday; the trial too; the paid package was cancelled.
update public.organizations set free_until = current_date - 1 where id in ('f7000000-0000-0000-0000-0000000000a1', 'f7000000-0000-0000-0000-0000000000a2');
update public.organizations set subscription_status = 'canceled' where id = 'f7000000-0000-0000-0000-0000000000a3';
create temp table fl_before as
  select (select count(*) from public.organization_members where organization_id = 'f7000000-0000-0000-0000-0000000000a1') as members,
         (select count(*) from public.event_staff where event_id = 'f7000000-0000-0000-0000-0000000000e1') as staff,
         (select count(*) from public.invitations where organization_id = 'f7000000-0000-0000-0000-0000000000a1' and accepted_at is null) as invites;
grant select on fl_before to authenticated;

-- 1. An ended free period (Event Command, unlimited, while it lasted): 6 licenses in use, Free includes 2.
set role authenticated;
set request.jwt.claims = '{"sub":"f7000000-0000-0000-0000-000000000001","email":"flowner@example.com"}';
do $$
declare
  org uuid := 'f7000000-0000-0000-0000-0000000000a1';
  ev uuid := 'f7000000-0000-0000-0000-0000000000e1';
  me uuid := 'f7000000-0000-0000-0000-000000000001';
  spots jsonb := public.team_spots(org);
  plan jsonb := public.account_plan(org);
  over text := 'Your team uses 6 licenses (4 people and 2 invitations), and the Free package includes 2. Everyone on it keeps their access, and invitations already sent still work. To add someone, write to us about a package with more licenses, or get your team down to 1 license by removing 5 people or invitations.';
  staff_words text := 'You can''t add Volunteer Leads or Coordinators on the Free package. The ones you have keep their access. Write to us about a package that includes them.';
  msg text;
begin
  assert (spots ->> 'used')::int = 6 and (spots ->> 'invited')::int = 2 and (spots ->> 'max')::int = 2 and spots ->> 'plan' = 'Free'
         and (spots ->> 'ended')::boolean and spots ->> 'package_name' = 'Event Command' and not (spots ->> 'event_staff')::boolean
         and (spots ->> 'staff')::int = 3,
         'free limits: an ended free period counts Free''s licenses, and says what ended: ' || spots::text;
  assert public.team_is_full(org), 'free limits: an ended free period over Free''s licenses is full';
  assert (plan ->> 'max_team')::int = 2 and not (plan ->> 'event_staff')::boolean and plan ->> 'own_max_team' is null
         and (plan ->> 'own_event_staff')::boolean and (plan ->> 'team')::int = 6,
         'free limits: account_plan gives the licenses of the package it''s on now: ' || plan::text;
  -- A new co-host of every event, or of one event.
  begin
    insert into public.invitations (organization_id, email, as_host, invited_by) values (org, 'flnew@example.com', true, me);
    raise exception 'FAIL: an ended free period over Free''s licenses invited a new co-host';
  exception when insufficient_privilege then msg := sqlerrm;
  end;
  assert msg = over, 'free limits: the over-the-limit message: ' || msg;
  begin
    insert into public.invitations (event_id, email, role, invited_by) values (ev, 'flnew@example.com', 'co_host', me);
    raise exception 'FAIL: an ended free period invited a new co-host of one event';
  exception when insufficient_privilege then msg := sqlerrm;
  end;
  assert msg = over, 'free limits: a new co-host of one event gets the same message: ' || msg;
  -- A new Volunteer Lead or Coordinator, or someone already on the team in one of those roles.
  begin
    insert into public.invitations (event_id, email, role, invited_by) values (ev, 'flnew@example.com', 'volunteer_director', me);
    raise exception 'FAIL: an ended free period invited a Volunteer Lead';
  exception when insufficient_privilege then msg := sqlerrm;
  end;
  assert msg = staff_words, 'free limits: the Volunteer Leads and Coordinators message: ' || msg;
  begin
    insert into public.invitations (event_id, email, role, invited_by) values (ev, 'flcohost@example.com', 'section_lead', me);
    raise exception 'FAIL: an ended free period made a co-host a Coordinator';
  exception when insufficient_privilege then msg := sqlerrm;
  end;
  assert msg = staff_words, 'free limits: no new Coordinators, even from the team: ' || msg;
  -- Someone already on the team becomes a co-host without a new license (the rule stays).
  insert into public.invitations (organization_id, email, as_host, invited_by) values (org, 'flcoord@example.com', true, me);
  delete from public.invitations where organization_id = org and email = 'flcoord@example.com';
  -- Demo addresses never count.
  insert into public.invitations (organization_id, email, as_host, invited_by) values (org, 'fl-sample@demo.fieldcommandevents.com', true, me);
  delete from public.invitations where organization_id = org and email = 'fl-sample@demo.fieldcommandevents.com';
end $$;
reset role;
do $$ declare ok boolean := false; msg text; begin
  -- Not even the server adds someone new.
  begin
    insert into public.event_staff (event_id, user_id, role)
    values ('f7000000-0000-0000-0000-0000000000e1', 'f7000000-0000-0000-0000-000000000007', 'section_lead');
  exception when insufficient_privilege then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like 'You can''t add Volunteer Leads or Coordinators on the Free package%', 'free limits: no new Coordinator, however they''re added';
  ok := false;
  begin
    insert into public.organization_members (organization_id, user_id, role)
    values ('f7000000-0000-0000-0000-0000000000a1', 'f7000000-0000-0000-0000-000000000007', 'admin');
  exception when insufficient_privilege then ok := true; msg := sqlerrm;
  end;
  assert ok and msg like 'Your team uses 6 licenses%', 'free limits: no new co-host, however they''re added';
  -- Nobody was removed and nothing was cancelled.
  assert (select members from fl_before) = (select count(*) from public.organization_members where organization_id = 'f7000000-0000-0000-0000-0000000000a1')
     and (select staff from fl_before) = (select count(*) from public.event_staff where event_id = 'f7000000-0000-0000-0000-0000000000e1')
     and (select invites from fl_before) = (select count(*) from public.invitations where organization_id = 'f7000000-0000-0000-0000-0000000000a1' and accepted_at is null),
         'free limits: everyone on the team and every open invitation stay';
end $$;
-- The Volunteer Lead still runs volunteers; the co-host still hosts.
set role authenticated;
set request.jwt.claims = '{"sub":"f7000000-0000-0000-0000-000000000003","email":"fllead@example.com"}';
do $$ begin
  assert public.can_manage_volunteers('f7000000-0000-0000-0000-0000000000e1'), 'free limits: the Volunteer Lead keeps their access';
end $$;
set request.jwt.claims = '{"sub":"f7000000-0000-0000-0000-000000000002","email":"flcohost@example.com"}';
do $$ begin
  assert public.is_event_admin('f7000000-0000-0000-0000-0000000000e1'), 'free limits: the co-host keeps their access';
end $$;
-- Invitations sent before still work: the co-host and the Coordinator accept.
reset role;
select set_config('test.fl_host_token', (select token::text from public.invitations where email = 'flinvhost@example.com'), false) \g /dev/null
select set_config('test.fl_coord_token', (select token::text from public.invitations where email = 'flinvcoord@example.com'), false) \g /dev/null
set role authenticated;
set request.jwt.claims = '{"sub":"f7000000-0000-0000-0000-000000000005","email":"flinvhost@example.com"}';
select public.accept_invitation(current_setting('test.fl_host_token')::uuid) \g /dev/null
set request.jwt.claims = '{"sub":"f7000000-0000-0000-0000-000000000006","email":"flinvcoord@example.com"}';
select public.accept_invitation(current_setting('test.fl_coord_token')::uuid) \g /dev/null
reset role;
do $$ begin
  assert exists (select 1 from public.organization_members where organization_id = 'f7000000-0000-0000-0000-0000000000a1'
                                                            and user_id = 'f7000000-0000-0000-0000-000000000005' and role = 'admin'),
         'free limits: a co-host invitation sent before is accepted';
  assert exists (select 1 from public.event_staff where event_id = 'f7000000-0000-0000-0000-0000000000e1'
                                                   and user_id = 'f7000000-0000-0000-0000-000000000006' and role = 'section_lead')
     and exists (select 1 from public.station_leads where station_id = 'f7000000-0000-0000-0000-0000000000b1'
                                                     and user_id = 'f7000000-0000-0000-0000-000000000006'),
         'free limits: a Coordinator invitation sent before is accepted, with its job';
  assert (select count(*) from public.org_team('f7000000-0000-0000-0000-0000000000a1')) = 6, 'free limits: accepting uses no new license';
end $$;

-- 2. An ended trial (Volunteer Command): 3 people, Free includes 2, one Volunteer Lead.
set role authenticated;
set request.jwt.claims = '{"sub":"f7000000-0000-0000-0000-000000000011","email":"trowner@example.com"}';
do $$
declare
  org uuid := 'f7000000-0000-0000-0000-0000000000a2';
  me uuid := 'f7000000-0000-0000-0000-000000000011';
  msg text;
begin
  assert (public.team_spots(org) ->> 'ended')::boolean and (public.team_spots(org) ->> 'max')::int = 2, 'free limits: an ended trial is on Free''s licenses';
  begin
    insert into public.invitations (organization_id, email, as_host, invited_by) values (org, 'trnew@example.com', true, me);
    raise exception 'FAIL: an ended trial over Free''s licenses invited a co-host';
  exception when insufficient_privilege then msg := sqlerrm;
  end;
  assert msg = 'Your team has 3 people, and the Free package includes 2 licenses. Everyone on it keeps their access. To add someone, write to us about a package with more licenses, or get your team down to 1 license by removing 2 people.',
         'free limits: an ended trial''s message, with no invitations: ' || msg;
  begin
    insert into public.invitations (event_id, email, role, invited_by) values ('f7000000-0000-0000-0000-0000000000e2', 'trnew@example.com', 'section_lead', me);
    raise exception 'FAIL: an ended trial invited a Coordinator';
  exception when insufficient_privilege then msg := sqlerrm;
  end;
  assert msg like 'You can''t add Volunteer Leads or Coordinators on the Free package. The ones you have keep their access.%', 'free limits: an ended trial adds no Coordinators: ' || msg;
  assert exists (select 1 from public.event_staff where event_id = 'f7000000-0000-0000-0000-0000000000e2'
                                                   and user_id = 'f7000000-0000-0000-0000-000000000013'),
         'free limits: an ended trial keeps its Volunteer Lead';
end $$;
reset role;

-- 3. A lapsed paid package (Volunteer Command): at the limit, then within it after removing someone.
set role authenticated;
set request.jwt.claims = '{"sub":"f7000000-0000-0000-0000-000000000021","email":"pdowner@example.com"}';
do $$
declare
  org uuid := 'f7000000-0000-0000-0000-0000000000a3';
  me uuid := 'f7000000-0000-0000-0000-000000000021';
  msg text;
begin
  begin
    insert into public.invitations (organization_id, email, as_host, invited_by) values (org, 'pdnew@example.com', true, me);
    raise exception 'FAIL: a lapsed paid package at Free''s limit invited a co-host';
  exception when insufficient_privilege then msg := sqlerrm;
  end;
  assert msg = 'Your team has 2 people, and the Free package includes 2 licenses. Everyone on it keeps their access. To add someone, write to us about a package with more licenses, or get your team down to 1 license by removing 1 person.',
         'free limits: a lapsed package at the limit: ' || msg;
end $$;
reset role;
delete from public.organization_members where organization_id = 'f7000000-0000-0000-0000-0000000000a3' and user_id = 'f7000000-0000-0000-0000-000000000022';
set role authenticated;
do $$
declare
  org uuid := 'f7000000-0000-0000-0000-0000000000a3';
  me uuid := 'f7000000-0000-0000-0000-000000000021';
  msg text;
begin
  -- Within Free's limit, a co-host joins as usual.
  insert into public.invitations (organization_id, email, as_host, invited_by) values (org, 'pdnew@example.com', true, me);
  assert (public.team_spots(org) ->> 'used')::int = 2, 'free limits: within the limit, the invitation uses a license';
  -- Free still has no Volunteer Leads (and no "ones you have" when there are none).
  begin
    insert into public.invitations (event_id, email, role, invited_by) values ('f7000000-0000-0000-0000-0000000000e3', 'pdlead@example.com', 'volunteer_director', me);
    raise exception 'FAIL: a lapsed paid package invited a Volunteer Lead';
  exception when insufficient_privilege then msg := sqlerrm;
  end;
  assert msg = 'You can''t add Volunteer Leads or Coordinators on the Free package. Write to us about a package that includes them.',
         'free limits: the Volunteer Leads message with none on the team: ' || msg;
end $$;
reset role;
-- Paid again: the package's own limits (5 licenses, with Volunteer Leads), as before.
update public.organizations set subscription_status = 'active' where id = 'f7000000-0000-0000-0000-0000000000a3';
set role authenticated;
do $$
declare
  org uuid := 'f7000000-0000-0000-0000-0000000000a3';
  me uuid := 'f7000000-0000-0000-0000-000000000021';
begin
  assert not (public.team_spots(org) ->> 'ended')::boolean and (public.team_spots(org) ->> 'max')::int = 5
         and public.team_spots(org) ->> 'plan' = 'Volunteer Command', 'free limits: an active package keeps its own licenses';
  insert into public.invitations (event_id, email, role, invited_by) values ('f7000000-0000-0000-0000-0000000000e3', 'pdlead@example.com', 'volunteer_director', me);
  assert (public.team_spots(org) ->> 'used')::int = 3, 'free limits: an active package invites a Volunteer Lead';
end $$;
reset role;

-- 4. An account on Free all along: the same rules and words as before.
set role authenticated;
set request.jwt.claims = '{"sub":"f7000000-0000-0000-0000-000000000031","email":"frowner@example.com"}';
do $$
declare
  org uuid := 'f7000000-0000-0000-0000-0000000000a4';
  me uuid := 'f7000000-0000-0000-0000-000000000031';
  msg text;
begin
  assert not (public.team_spots(org) ->> 'ended')::boolean, 'free limits: Free all along hasn''t ended';
  begin
    insert into public.invitations (organization_id, email, as_host, invited_by) values (org, 'frnew@example.com', true, me);
    raise exception 'FAIL: a full Free account invited a co-host';
  exception when insufficient_privilege then msg := sqlerrm;
  end;
  assert msg like 'Your team is full: your Free package includes 2 licenses%', 'free limits: Free''s full-team message is unchanged: ' || msg;
  begin
    insert into public.invitations (organization_id, email, as_host, invited_by) values (org, 'frnew2@example.com', true, me);
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
delete from public.organization_members where organization_id = 'f7000000-0000-0000-0000-0000000000a4' and user_id = 'f7000000-0000-0000-0000-000000000032';
insert into public.events (id, organization_id, name, slug, status, event_type, starts_on, ends_on, window_start, window_end, venue_address, timezone) values
  ('f7000000-0000-0000-0000-0000000000e4', 'f7000000-0000-0000-0000-0000000000a4', 'Fall Conferences', 'fl-free-conf', 'draft', 'conference',
   current_date + 40, current_date + 40, now() + interval '40 days', now() + interval '40 days 5 hours', '4 School Rd', 'America/Chicago');
set role authenticated;
do $$
declare
  org uuid := 'f7000000-0000-0000-0000-0000000000a4';
  me uuid := 'f7000000-0000-0000-0000-000000000031';
  msg text;
begin
  insert into public.invitations (organization_id, email, as_host, invited_by) values (org, 'frnew@example.com', true, me);
  begin
    insert into public.invitations (event_id, email, role, invited_by) values ('f7000000-0000-0000-0000-0000000000e4', 'frlead@example.com', 'volunteer_director', me);
    raise exception 'FAIL: a Free account invited a Volunteer Lead';
  exception when insufficient_privilege then msg := sqlerrm;
  end;
  assert msg like 'Your Free package doesn''t include Volunteer Leads and Coordinators.%', 'free limits: Free''s Volunteer Leads message is unchanged: ' || msg;
end $$;
reset role;
drop table fl_before;

-- The two-week free period reminder (free_period_reminders_due, 20270213000000_pilot_dates.sql) skips accounts from a
-- sign-up offer: they get the offer's own reminder (campaign_reminders_due), so nobody gets two
-- (20270222000000_campaign_reminder_skip.sql).
insert into auth.users (id, email, raw_user_meta_data) values
  ('cc000000-0000-0000-0000-000000000004', 'offerremind@example.com', '{"full_name":"Opal Remind"}');
insert into public.organizations (id, name, slug, subscription_status, free_until, package, campaign)
values ('cc000000-0000-0000-0000-0000000000d1', 'Pecan Grove Band Boosters', 'pecan-grove-offer', 'comped', current_date + 10, 'event', 'tmea-2027');
insert into public.organization_members (organization_id, user_id, role)
values ('cc000000-0000-0000-0000-0000000000d1', 'cc000000-0000-0000-0000-000000000004', 'owner');
set role service_role;
do $$ begin
  assert not exists (select 1 from public.free_period_reminders_due() where organization_id = 'cc000000-0000-0000-0000-0000000000d1'),
         'offer: a campaign account isn''t sent the two-week free period reminder';
  assert exists (select 1 from public.campaign_reminders_due() where organization_id = 'cc000000-0000-0000-0000-0000000000d1'),
         'offer: it gets the offer''s own reminder instead';
end $$;
reset role;
update public.organizations set campaign = null where id = 'cc000000-0000-0000-0000-0000000000d1';
set role service_role;
do $$ begin
  assert exists (select 1 from public.free_period_reminders_due() where organization_id = 'cc000000-0000-0000-0000-0000000000d1'
                   and email = 'offerremind@example.com'),
         'offer: the same account with no campaign is sent the two-week reminder';
end $$;
reset role;
delete from public.organizations where id = 'cc000000-0000-0000-0000-0000000000d1';
delete from auth.users where id = 'cc000000-0000-0000-0000-000000000004';

\echo 'All database security tests passed.'
