# Setup guide (no coding needed)

Do these in order. **Only steps 1–4 are needed now.** The rest come later, and
there's no reason to pay for anything yet: every service below has a free tier
that covers building and piloting.

Use one email address for all of them, ideally a new one for the business
(e.g. a free Gmail like `yourproduct.team@gmail.com`), so you can hand the business
off or bring in help later without sharing your personal inbox.

> 🔒 **Golden rule for keys and passwords:** never paste a *secret* key into a chat,
> email, or GitHub. When I need one in the project, you'll put it into Vercel's
> settings screen yourself.

---

## 1. GitHub: where the code lives ✅ already done
You already have an account (`cftrreanor`) and a repository (`3ds`). That's where
I'm saving the code.
- Turn on two-factor authentication: GitHub → your photo (top right) → **Settings →
  Password and authentication → Enable two-factor authentication**.
- Optional: rename the repo once you pick a product name (**Settings → General →
  Repository name**). Tell me if you do.

## 2. Supabase: the database and logins
1. Go to **supabase.com** → **Start your project** → **Continue with GitHub**.
2. **New project**:
   - Name: `fieldcommand`
   - Database password: click **Generate**, then **save it in a password manager**
   - Region: **East US** or **Central US** (closest to Texas)
   - Plan: **Free**
3. Wait ~2 minutes for it to finish.
4. Go to **Project Settings → API Keys** and keep the tab open for step 4.

5. **Load the database design:**
   - On GitHub, open `supabase/migrations/` and click the `.sql` file inside.
   - Click the **Copy raw file** button (two overlapping squares, top right of the file).
   - In Supabase, click **SQL Editor** (left sidebar) → **+ New query** → paste → **Run**.
   - You should see *"Success. No rows returned."* Under **Table Editor** you'll now
     see tables like `events`, `shifts` and `volunteers`, each marked as protected by RLS.
   - If you get an error instead, copy the red message and send it to me.

## 3. Vercel: puts the website on the internet
1. Go to **vercel.com** → **Sign Up** → **Continue with GitHub** → choose the
   **Hobby** (free) plan.
2. **Add New → Project** → find **3ds** → **Import**.
   If you don't see it, click **Adjust GitHub App Permissions** and allow the repo.
3. Leave everything as is and click **Deploy**. After a minute you'll get a
   link like `3ds-xyz.vercel.app` with the landing page.

> Note: Vercel's free Hobby plan is for non-commercial use. Switch to **Pro
> ($20/mo)** when you start charging customers, not before.

## 4. Connect Supabase to Vercel
In Vercel: your project → **Settings → Environment Variables**. Add these three,
copying values from the Supabase tab from step 2:

| Name | Where to find it in Supabase |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project Settings → Data API → Project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | API Keys → **Publishable key** |
| `SUPABASE_SECRET_KEY` | API Keys → **Secret key** (click to reveal) ⚠️ secret |

Then **Deployments → ⋯ → Redeploy**.

Finally, in Supabase → **Authentication → URL Configuration**, set **Site URL**
to your Vercel link and add `https://YOUR-LINK.vercel.app/auth/callback` under
**Redirect URLs**.

## Applying database updates
When a change adds a new file to `supabase/migrations/`, run **only that new file** in
Supabase's **SQL Editor**, exactly like step 2.5. Files run in name order, oldest
first, and each runs once. Running an old one again will error (harmless, but confusing).

| File | What it does | Status |
|---|---|---|
| `20261004000000_core_schema.sql` | All tables and privacy rules | ✅ run |
| `20261004010000_drafts_without_plan.sql` | Draft events are free; publishing needs a plan | ✅ run |
| `20261004020000_event_fixes_and_venue_location.sql` | Fixes "no permission" when creating an event; stores map location | ✅ run |
| `20261004030000_team_invitations_and_editing.sql` | Team invitations, station leads, moving shifts when the date changes | ✅ run |
| `20261004040000_volunteer_signup.sql` | Unique public links for events | ✅ run |
| `20261004050000_volunteer_passes_and_calendar.sql` | No-login volunteer access, calendar invites | ✅ run |
| `20261004060000_bands.sql` | Band registration window, performance order, public schedule | ✅ run |
| `20261005000000_warm_up_duration.sql` | Warm-up length per band (15-minute steps) | ✅ run |
| `20261005010000_ready_position.sql` | Ready position minutes, set per event | ✅ run |
| `20261005020000_breaks_and_finals.sql` | Schedule breaks and a finals round | ✅ run |
| `20261006000000_director_contest_info.sql` | Registration deadline, info and host contact for band directors | ✅ run |
| `20261007000000_director_contact_phone.sql` | Host phone unlocks for directors only the day before and on contest day | ✅ run |
| `20261008000000_finals_ready_position.sql` | Separate ready position for finals | ✅ run |
| `20261009000000_finalists_revealed.sql` | Finals in three stages: schedule, saved finalists, revealed | ✅ run |
| `20261010000000_schedule_updated_at.sql` | "The schedule has been updated" banner | ✅ run |
| `20261011000000_station_leads.sql` | More than one Coordinator per station | ✅ run |
| `20261012000000_co_hosts.sql` | Co-hosts: invite someone to run events with you | ✅ run |
| `20261013000000_lead_permissions.sql` | Leads see band names and status, not contact details | ✅ run |
| `20261014000000_contest_day.sql` | Contest day: ordered check-in stations, parking spots, one-tap stops, notes, undo | ✅ run |
| `20261015000000_push_schedule_back.sql` | Contest day: "Push the schedule back" button | ✅ run |
| `20261016000000_live_status.sql` | Contest day: live status for directors and the public schedule | ✅ run |
| `20261017000000_tap_toggles.sql` | Contest day: tap a done step again to undo it | ✅ run |
| `20261018000000_pilot_requests.sql` | "Join the pilot" requests from the home page | ✅ run |
| `20261019000000_team_emails.sql` | Team: emailed invitations with one-tap accept, and a list of removed members | ✅ run |
| `20261021000000_walk_ups.sql` | Volunteer check-in: add walk-up volunteers (name + phone), even to a full shift | ✅ run |
| `20261022000000_volunteer_groups.sql` | Volunteer signup: add someone else (a spouse, a student), minors kept to first name + last initial, name-only walk-ups | ✅ run |
| `20261023000000_adults_only_stations.sql` | Stations: an "Adults only (18+)" setting | ✅ run |
| `20261024000000_event_files.sql` | Maps & documents: share PDFs and images with the public, directors, volunteers or the team (also creates the private `event-files` storage bucket) | ✅ run |
| `20261025000000_event_file_uploader.sql` | Maps & documents: who uploaded each file, and when | ✅ run |
| `20261026000000_demo_mode.sql` | Demo mode: Field Command Events admins can view an event as each role | ✅ run |
| `20261027000000_band_invitations.sql` | Band registration: invite directors from your past events; they register in one tap with their saved band | ✅ run |
| `20261028000000_admin_dashboard.sql` | Admin dashboard: set each organization's plan and the last day of its free pilot; admin activity log | ✅ run |
| `20261029000000_event_types.sql` | Event types: a band contest, or a volunteer-only event (no bands) | ✅ run |
| `20261030000000_school_visits.sql` | School visitor events: parents register (child, teacher, grade), are reminded to bring a photo ID, and are checked in at the door; children's details deleted 30 days after the event | ✅ run |
| `20261031000000_parent_adults.sql` | Parent registration: how many adults are coming on each registration | ✅ run |
| `20261101000000_parent_other_adults.sql` | Parent registration: name the other adults coming for the same children (spouse, grandparent); each adult is checked in on their own at the door; hosts can set a date and time when registration closes on its own | ✅ run |
| `20261102000000_parent_walk_ins.sql` | Parent registration: say whether parents who didn't register can still come with a photo ID | ✅ run |
| `20261103000000_group_events.sql` | Group events: a fourth kind of event; groups register (no trucks), rooms at one address, each group's path and times, posted schedule by room | ✅ run |
| `20261104000000_group_event_day.sql` | Group events on the day: the team checks each group in ("Arrived") and marks each room done; directors see their group's progress | ✅ run |
| `20261105000000_security_fixes.sql` | Security fixes: people join a team only by accepting an invitation; hosts can't register a band in someone else's name; Coordinators see children's details on event day only; registering again with a parent's email no longer replaces their registration (parents change it from their own link) | ✅ run |
| `20261106000000_host_invitations.sql` | Hosts by invitation: only emails you invite (Admin → Pilot requests → "Approve as host") can set up an organization; directors, team members, volunteers and parents are unaffected | ✅ run |
| `20261107000000_volunteer_retention.sql` | Volunteers' names and contact details (under-18 helpers too) are deleted 10 days after the event, by the daily job; shift totals stay | ✅ run |
| `20261108000000_admin_crm.sql` | Admin dashboard as a CRM: pilot pipeline stages (new → contacted → invited → set up → active), private notes and follow-ups, a log of emails sent, and sign-in history | ✅ run |
| `20261109000000_admin_emails.sql` | Admin emails: write to hosts, people and pilot requests from the admin dashboard, and save email templates with merge fields like {{first_name}} | ✅ run |
| `20261110000000_company_name.sql` | The database's own messages use the company name "Field Command Events" (for example "Hosting on Field Command Events is by invitation") | ✅ run |
| `20261111000000_site_banners.sql` | Company banners: short notices from you at the top of the site for hosts (by plan), directors, event teams or visitors; people can close them (except urgent ones) | ✅ run |
| `20261112000000_event_banners.sql` | Event banners: hosts and Volunteer Leads post day-of messages (band switch, delay, emergency) that show on the pages of the people they're for, and can end them early | ✅ run |
| `20261113000000_fairs.sql` | School fairs and fundraisers: a new kind of event with booths and community partners by zone, a partner check-in on the day, a public "What's at the event" list, and zones for volunteer stations | ✅ |
| `20261114000000_demo_sample_data.sql` | Demo mode fills a practice event with sample data for its kind (volunteers incl. students, bands or groups and rooms, parents, booths) and takes it back off with the demo people | ✅ |
| `20261115000000_pilot_event_types.sql` | The homepage pilot form saves which kinds of event each person wants to plan and host | ✅ |
| `20261116000000_volunteer_reminders.sql` | Volunteers get a reminder email the day before their shifts (station, time, where to report, their lead) | ✅ |
| `20261117000000_data_retention.sql` | The privacy policy's deletion schedule, run by the daily job: you can close an account (Admin → account → Close account) and it's deleted 90 days later; pilot requests that never became an account go after 1 year; directors' details 2 years after the event (band name and headcounts stay); fair booth contacts after 15 months; uploaded files 30 days after the event | ✅ run |
| `20261118000000_spreadsheet_imports.sql` | Import from a spreadsheet (.csv or Excel): band and group directors' details are saved for them to review and register (and removed after the event), volunteers are added to their shifts, and parent registrations are added to the check-in list | ✅ run |
| `20261119000000_parent_registration_starts_closed.sql` | Parent registration starts closed: publishing a school visitor event no longer opens it; the host opens it on the Parent check-in page | ✅ run |
| `20261120000000_station_setup_steps.sql` | Stations & shifts, step by step: each station shows whether "1. Station details" has been saved (needed before the Volunteering page opens) | ✅ run |
| `20261121000000_fair_zones.sql` | Booths & Partners, zones first: a fair's zones are made in "1. Zones" (rename or delete one and its booths follow), then booths go into them. Zones fairs already use are copied in | ✅ run |
| `20261122000000_conferences.sql` | Parent-teacher conferences, a free kind of event for teachers: meeting times (length, gap, breaks) and where they meet (room, a video link with a waiting room, or the family's choice). Conferences publish without a paid plan, one at a time per account, once they're set up; they're one day and can't switch to another kind | ✅ run |
| `20261123000000_conference_meeting_place.sql` | Conferences: the school's address is asked in Conference Setup (step 2) for in-person meetings instead of when the conference is created, and teachers can choose “I'll send it myself” for the video link instead of pasting it | ✅ run |
| `20261124000000_conference_bookings.sql` | Parent-teacher conferences, part 2: families book a meeting time (only open times are shown; one family per time, one meeting per child), every parent on a booking is emailed with a calendar invite, and families change or cancel from their link. Bookings are deleted 30 days after the conference | ✅ run |
| `20261125000000_conference_booking_privacy.sql` | Conference bookings are seen only by the teacher (the people on their own account), not the event's team, so the privacy promise to families holds | ✅ run |
| `20261126000000_conference_demo.sql` | Demo mode for parent-teacher conferences: “Demo this event” fills about two of every three meeting times with sample families (never emailed), and Remove demo people takes them back off | ✅ run |
| `20261127000000_teacher_accounts.sql` | Free teacher accounts: a teacher signs up on their own (no invitation) and can host parent-teacher conferences only. Adds the account kind and school to each account | ✅ run |
| `20261128000000_teacher_admin.sql` | Admin tools for free teacher accounts: a "Teacher (free)" pipeline stage (every teacher sign-up gets a card, including ones already signed up), Upgrade to full account, and Suspend (takes the account's events offline and stops it publishing) | ✅ run |
| `20261129000000_security_hardening.sql` | Security fixes from the penetration test: the same team invitation can be re-sent at most once every 5 minutes, and one account at most 40 invitation emails an hour, so invitations can't be used to flood someone's inbox; visitors who aren't signed in have no permission to change anything in the database directly | ✅ run |
| `20261130000000_conference_outcomes.sql` | Parent-teacher conferences: once a meeting has started, the teacher marks it **Met** or **No-show** on Your meetings (only the teacher sees it, and it's deleted with the booking 30 days after the conference) | ✅ run |
| `20261201000000_retention_event_time_zone.sql` | Children's details from visitor days and conferences are deleted 30 days after the event counted in the event's own time zone, not the server's (no longer a few hours early for evening events) | ✅ run |
| `20261202000000_banner_teacher_filter.sql` | Banners can be aimed at **free teacher accounts** only, or at **everyone except free teacher accounts** | ✅ run |
| `20261203000000_event_saves.sql` | **"Saved by" lines**: each part of an event page shows which host, co-host, or Volunteer Lead last saved it, and when (only when more than one person runs the event) | ✅ run |
| `20261204000000_pilot_end.sql` | **The pilot ends January 1, 2027**: pilot accounts still on the old end date (June 30, 2027) move to January 1, 2027. Dates you set by hand for one account stay as they are. Since December 2026 there are two pilot dates: see `20270213000000_pilot_dates.sql` below | ✅ run |
| `20261205000000_org_logo.sql` | **Volunteer badges**: a logo for your account (uploaded in Maps & documents) printed on every event's volunteer badges | ✅ run |
| `20261206000000_org_brand_color.sql` | **Your color**: your account's color (taken from your logo, or picked by you) for the band behind the event name on public event pages, buttons, links, and badges | ✅ run |
| `20261207000000_director_withdraw.sql` | **Withdraw a band**: band directors can withdraw after registration closes or times are posted (the band is marked withdrawn on the schedule, and the organizer is emailed) | ✅ run |
| `20261208000000_pending_band_registrations.sql` | **Register first, confirm after**: directors who aren't signed in fill in the band registration form, then confirm with a code we email them | ✅ run |
| `20261209000000_conference_teacher_only.sql` | **Conference bookings, teacher only**: only the teacher who set up a conference sees its bookings and families' notes; other hosts on the account see how many times are booked | ✅ run |
| `20261210000000_conference_bookings_follow_day.sql` | **Conference meetings follow the day**: when a conference's day changes, booked meetings move to the new day at the same time (families are emailed an updated invite), and meetings left on an old day by earlier changes are put back on the conference's day | ✅ run |
| `20261211000000_conference_weekly_hours.sql` | **Conference weekly hours and phone calls (part 1, the database)**: teachers can offer the same times every week (a premium feature that needs a plan to publish), with days off, notice, and how far ahead families can book; phone calls where the teacher calls the family; one upcoming meeting per child; children's details deleted 30 days after each weekly meeting. | ✅ run |
| `20261212000000_event_email_settings.sql` | **Emails from the organizer**: event emails show the organizer's name, and each event's Event settings page has an Email replies step (replies go to the organizer's email to start, for conferences the teacher's, or another email, or nowhere). The reply email is only visible to Hosts. | ✅ run |
| `20261213000000_conference_meeting_modes.sql` | **Several ways to meet**: teachers tick any mix of in person, video, and phone calls, and each family picks one when they book. Families can switch to a phone call when they change their meeting. | ✅ run |
| `20261214000000_explicit_table_grants.sql` | **Table access written down**: Supabase stops giving new tables access automatically on October 30, 2026. This spells out the access every table already has, so rebuilding the database from these files still works. Nothing changes on the live site. | ✅ run |
| `20261215000000_qa_outbox.sql` | **QA outbox**: a place for the QA site to keep the emails it would have sent (docs/QA-SETUP.md). The live site never writes to it, and only the server can read it. | ✅ run |
| `20261216000000_qa_comments.sql` | **QA comments**: where the QA site keeps comments left on its pages, their replies, and screenshots (docs/QA-SETUP.md). The live site never uses it, and only the server can read it. | ✅ run |
| `20261217000000_site_metrics.sql` | **Site visits**: daily counts of visits to the marketing pages, where visitors came from, which sections they reach, which buttons and links they click, and how many start and send the pilot form (Admin → Site visits). No cookies and nothing about who visited. Only the server can read it. | ✅ run |
| `20261218000000_account_activation.sql` | **Accounts switched on by you**: a host who accepts your invitation starts on the free pilot plan right away (no need to set it by hand). Teacher accounts need your invitation too, and teachers ask through the pilot form. Closing an account takes its events offline at once. | ✅ run |
| `20261219000000_conference_child_optional.sql` | **Child's name optional at conferences**: on Edit event details, a teacher can turn off "Ask parents for their child's name". The booking page then doesn't ask for it, and each family books one meeting by the first parent's email. | ✅ run |
| `20261220000000_event_show_brand.sql` | **Logo on or off per event**: on Edit event details (conferences too), a host can hide the account's logo and color on one event. They stay on every other event. | ✅ run |
| `20261221000000_volunteer_history.sql` | **Volunteer history**: before an event's volunteers are deleted (10 days after), each adult's name, email, and shifts signed up and checked in are kept for the account, for 2 years after their last event. Hosts and Volunteer Leads see it from Volunteer tracking at the top of the dashboard. Phone numbers and under-18 helpers are still deleted. | ✅ run |
| `20261222000000_meetings.sql` | **Meetings**: a new kind of event in the New event picker. It works like parent-teacher conferences (one day or weekly hours; in person, video, or phone; reminders and a link to change or cancel), but anyone can book and there's never a child's name. Each person brings up to three others. Publishing needs an active plan. | ✅ run |
| `20261223000000_packages.sql` | **Packages and event passes**: every account gets a package (Free, Schedule Command, Volunteer Command, Event Command, or District Command) and a rate, set from the admin account page. Packages decide which kinds of events can be published, the team size, and volunteer tracking (an account that had it keeps its history and spreadsheet after a downgrade; others see a preview with how to upgrade, and no download). One-time event passes cover one event the package doesn't include. Pilot, trial, and paid accounts start on Event Command, so nothing changes for them; free teacher accounts start on Free. | ✅ run |
| `20261224000000_invitation_plan.sql` | **Pick a package and pilot length when inviting a host**: on a pilot request's Host invitation box you choose their package (Free teacher plan, Schedule Command, Volunteer Command, or Event Command), a free pilot or trial, and the last free day. They start on exactly that when they set up their account, and it's noted in admin activity as "Set from host invitation". Invitations without choices work as before. Hosts still can't change their own package or free period. | ✅ run |
| `20261225000000_invite_host_panel.sql` | **Invite a host from one panel**: the Pipeline page's "Invite a host" button opens a panel where you enter their name, email, organization and phone (optional), package, free pilot or trial, last free day, and welcome email. Sending adds their card under Invited and emails them in one step. When they set up, the card moves to Set up and shows their organization. Run `20261224000000_invitation_plan.sql` first. | ✅ run |
| `20261226000000_host_leads.sql` | **Save and invite later**: the Invite a host panel can save someone as a lead (a card under **Lead**, the renamed first column of the Pipeline) with their package, pilot dates, and welcome email, without inviting or emailing them. They can't set up an account until you send the invitation from their card. | ✅ run |
| `20261227000000_system_emails.sql` | **System emails**: a place to keep your own wording for the emails the app sends on its own (Admin → **System emails**). Until you save a change, every email uses its original wording. | ✅ run |
| `20261228000000_reschedule_meetings.sql` | **Reschedule meetings**: hosts and co-hosts can see the bookings for conferences and meetings, and move a meeting to an open time or a time they type in (on the event's days, without overlapping another meeting). Families get an updated calendar invite, with your note if you add one. Families' privacy note now says the teacher and their co-hosts see their details. | ✅ run |
| `20261229000000_one_tap_host_invites_and_passcode.sql` | **One-tap host invitations and meeting passcodes**: the button in a host invitation email signs the new host straight in and opens account setup (for 7 days; after that they sign in the normal way). Teachers can add a Zoom or other meeting passcode, shown next to the link in families' emails, calendar invites, and their meeting page. | ✅ run |
| `20261230000000_notification_recipients.sql` | **Who gets notifications**: under Event settings → Email settings, hosts pick who gets each kind of email about an event (booking emails with calendar invites, band or group registrations and withdrawals, and a daily summary of volunteer sign-ups): hosts, co-hosts, Volunteer Leads, and up to five other addresses. Until they pick, bookings and withdrawals go where they do today, and the new emails go to no one. | ✅ run |
| `20261231000000_items_to_bring.sql` | **Items to bring**: any volunteer station can be a list of things to bring (sides, desserts, drinks) instead of time slots, with how many of each you need (a station can switch between the two until it has shifts or items). People sign up for shifts and items on the same page, add a short note ("Brownies"), and see who else is bringing what (first names only). Item sign-ups are in the confirmation email, the day-before reminder, "My sign-ups", and the daily summary. | ✅ run |
| `20270101000000_email_sender_person.sql` | **Emails come from a person**: event emails show as from a person and who they're with, like "Becca Smith, Cedar Ridge Band Boosters via Field Command Events". Under Event settings → Email settings, hosts pick which of the account's hosts or co-hosts emails come from (the event's creator to start). Only the account's hosts can be picked. | ✅ run |
| `20270102000000_group_signup.sql` | **Signing up a group**: one person can sign up themselves and up to 6 others, each on their own shifts. Shifts can be adults only or have a minimum age, and a minor's age is kept so it can be checked. A guardian's confirmation for each minor is kept permanently and can't be changed. Volunteers can switch a shift with their own link. Each person picks what their daily volunteer summary includes. | ✅ run |
| `20270213000000_pilot_dates.sql` | **Two pilot dates**: a new account's free pilot follows its package when the invitation didn't set one: Schedule Command through January 1, 2027, Free Teacher with no end date, and every other package through June 30, 2027 (for schools, PTOs, and booster clubs; for another group, set January 1, 2027 on the invitation). An invitation on Free Teacher can leave the date blank. Accounts you already have don't change: update them in Admin, on each account's page | Not run yet |
| `20270315000000_other_groups_date.sql` | **Other groups' pilot date is February 1, 2027** (it was January 1): a new Schedule Command account with no date on its invitation is free through February 1. Accounts and invitations you already have don't change: set February 1 on each one in Admin | ✅ run |
| `20270316000000_self_sign_up.sql` | **Self sign-up** (people create their own account from the website, the TMEA page, or a prize page): the on/off switch in Admin → Self sign-up, which starts **off**; sign-ups waiting on their email, deleted after 7 days if nobody finishes; 3 more drawing entries for a TMEA account's first event; and fewer invitations a day from a brand-new account for its first 14 days. It needs Supabase's **Confirm email** on, which it is (checked 2026-12-29); the switch checks by itself | ✅ run |
| `20270317000000_package_choice_and_passkeys.sql` | **Changing packages, and passkeys**: an Account Host can change their own package during a pilot, or ask for one after it; and the on/off switch for passkeys, which starts **off** (see "Passkeys" below). Run it **before** merging: the sign-up form needs it | ✅ run |
| `20270103000000_feedback.sql` | **Feedback from any page**: a place to keep what people send from the Feedback button (the message, page, browser, and an optional screenshot in a private folder). Only our server saves it and only platform admins can read it, in Admin → Feedback. | ✅ run |

## Pilot requests

People who fill in "Join the pilot" on the home page are saved in the database, and each request
is emailed to the support address in `src/lib/brand.ts` (you can reply straight to the person).
This works as soon as `20261018000000_pilot_requests.sql` has been run.

Seeing the list of requests inside the app is a later step: see *Make yourself a Field Command Events
admin* under **Later** below.

## Test data (fake bands and volunteers)
To try features without making real accounts, fill a test event with fake data:

1. On GitHub, open `supabase/test-data/add-test-data.sql` → **Copy raw file**.
2. Supabase → **SQL Editor → + New query** → paste.
3. Near the top, replace `my-test-event` with your event's link name (the part
   after `/e/` in its public link) → **Run**.

You get 12 bands and 40 volunteers signed up for shifts (one shift full). If the
event has no shifts yet, three sample stations with three shifts each are added.
All fake emails are Resend test addresses (`...@resend.dev`): emails to them show
as *Delivered* in Resend, but nobody receives them. The bands are listed under your
own account, so you can also see the director's view.

To clear it, do the same with `supabase/test-data/remove-test-data.sql`. It only
removes the fake records; anything real is left alone.

## Email (Resend) ✅
Sign-in emails are sent by **Resend** from `no-reply@fieldcommandevents.com`.

- Domain `fieldcommandevents.com` (bought in Vercel) is verified in Resend, with
  DNS records added in Vercel, including `_dmarc` TXT `v=DMARC1; p=none;`.
- Supabase → Authentication → **SMTP Settings**: custom SMTP on, host
  `smtp.resend.com`, port `465`, username `resend`, password = a Resend API key with
  *Sending access* to the domain.
- Supabase → Authentication → **Rate Limits**: emails per hour raised to 100.

**Sign-in links that work on any device.** Supabase → Authentication → **Emails** →
for both **Magic Link** and **Confirm signup**, the body is:

```html
<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#14213d">
  <p style="font-size:18px;font-weight:bold;margin:0 0 16px">Field Command Events</p>
  <p style="font-size:16px;line-height:24px;margin:0 0 24px">Tap the button below to sign in. The link works once and expires in 1 hour.</p>
  <p style="margin:0 0 24px">
    <a href="{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email"
       style="background:#1d3a6e;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:6px;font-weight:bold;display:inline-block">Sign in</a>
  </p>
  <p style="font-size:13px;line-height:20px;color:#5b6478;margin:0">If you didn't ask for this, you can ignore this email.</p>
</div>
```

Subject: `Your Field Command Events sign-in link`.

**App emails (volunteer confirmations).** Resend → API Keys → a second key named
`Field Command Events app` with *Sending access* to the domain. Vercel → Environment
Variables → `RESEND_API_KEY` (Sensitive) → Redeploy.

**Web addresses.** Supabase → Authentication → **URL Configuration**:
- Site URL: `https://fieldcommandevents.com`
- Redirect URLs: `https://fieldcommandevents.com/**`, `https://www.fieldcommandevents.com/**`,
  `https://fieldcommand-xi.vercel.app/**`, `https://fieldcommand-*.vercel.app/**`

## Google Maps venue search
Lets hosts type "Panther Stadium" and pick the right place. Without this key the
form simply shows plain venue name and address boxes.

1. Go to **console.cloud.google.com** and sign in with a Google account (ideally the
   business one).
2. At the top, click the project picker → **New project** → name it `Field Command Events` →
   **Create**, then make sure it's selected.
3. **Billing:** Google requires a card on file, even though our usage fits
   comfortably in the free monthly allowance. Left menu → **Billing** → link or
   create a billing account.
4. **Turn on the API:** search the top bar for **Places API (New)** → **Enable**.
   (Pick the one that says *New*.)
5. **Create the key:** left menu → **APIs & Services → Credentials → + Create
   credentials → API key**. Copy it.
6. **Lock the key down:** click the new key → under **API restrictions** choose
   **Restrict key** → tick **Places API (New)** only → **Save**. Leave
   *Application restrictions* as **None**; our server makes the calls, not browsers.
7. **Safety net:** **Billing → Budgets & alerts → Create budget** of **$5** with
   email alerts, so you're told long before any real cost.
8. In **Vercel → Settings → Environment Variables**, add `GOOGLE_MAPS_API_KEY` with
   the key (turn on **Sensitive**), then **Deployments → ⋯ → Redeploy**.

## Zoom: a meeting for each family
Lets organizers connect their own Zoom account, so the app makes a separate meeting for each conference or meeting
booking (docs/design-specs/2026-12-20-video-links.md). It stays switched off until the keys below are in Vercel.
Until Zoom approves the app, only people you add as testers can connect; everyone else keeps "One link for everyone".
Zoom's pages change often, so the names below may differ a little.

1. **A secret for the stored keys (once, shared with Google later):** make a long random password of 32+ letters and
   numbers (passwordsgenerator.net or your password manager). In **Vercel → Settings → Environment Variables**, add
   `VIDEO_TOKEN_KEY` with it (turn on **Sensitive**). Never change or delete it once people have connected: if it's
   lost, everyone has to connect again.
2. **Make the app:** sign in at **marketplace.zoom.us** with the business Zoom account → **Develop → Build App** →
   **General App** → **User-managed** → name it Field Command Events.
3. **Basic information → OAuth:** set the **Redirect URL** to `https://fieldcommandevents.com/api/video/zoom/callback`
   and add the same address to the **OAuth Allow List**.
4. **Scopes:** add only these: `meeting:write:meeting`, `meeting:update:meeting`, `meeting:delete:meeting`,
   `meeting:read:meeting` (for **Start on Zoom**, which asks Zoom for the meeting's host link), and `user:read:user`.
   Nothing that reads email, recordings, or other people. Adding a scope later means everyone connected reconnects
   once (**Account → Video accounts → Disconnect**, then **Connect**).
5. **Removal notice:** Zoom tells us when someone removes the app from inside Zoom, so we delete their key. On the
   **Production** tab, **Basic information → OAuth information**, set **Deauthorization URL** to
   `https://www.fieldcommandevents.com/api/video/zoom/deauthorize` (with **www**: Zoom doesn't follow the plain
   address's forward). Then copy the **Secret Token** from **Features → Access** and add it in Vercel as
   `ZOOM_WEBHOOK_SECRET` (**Sensitive**), and redeploy. No Event subscription is needed (the Development tab has no
   "app deauthorized" event), and Zoom only sends these once the app is published. Done 2026-12-20.
6. In **Vercel → Settings → Environment Variables**, add `ZOOM_CLIENT_ID` and `ZOOM_CLIENT_SECRET` (from **Basic
   information → App Credentials**), each **Sensitive**, and `ZOOM_TESTERS`: the emails people sign in to
   Field Command Events with, separated by commas. Until Zoom approves the app, only they see "Connect Zoom". Then
   **Deployments → ⋯ → Redeploy**.
7. **Testing before approval:** there's no tester list in Zoom. While the app is in **Development**, only you and
   people in your own Zoom account can connect it, using the **Development** Client ID and secret (step 6). Test from
   Field Command Events (**Account → Video accounts → Connect Zoom**). Zoom's **Add app now** button works too: it
   comes back through the same Connect step.
8. **Every few minutes, make the meetings that are due.** When Zoom is slow at the moment someone books, the link
   follows a few minutes later. A job in Supabase calls the site every 5 minutes to do that. In **Supabase → SQL
   Editor**, run this once, putting your `CRON_SECRET` (the daily job's password, from your password manager) where
   it says, in the SQL Editor only, never in chat:
   ```sql
   create extension if not exists pg_cron;
   create extension if not exists pg_net;
   select vault.create_secret('PASTE-CRON_SECRET-HERE', 'cron_secret');
   select cron.schedule('video-meetings', '*/5 * * * *', $$
     select net.http_get(
       url := 'https://www.fieldcommandevents.com/api/cron/video',
       headers := jsonb_build_object('Authorization', 'Bearer ' ||
         (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')));
   $$);
   ```
   To check it: **Supabase → Integrations → Cron** lists `video-meetings` with each run. The same job sends the booth's
   end-of-day email during a convention, so it has to be running then, even without Zoom. The daily job also runs it
   once a day as a backup.
9. **Approval:** everything Zoom's reviewers ask for is in `docs/ZOOM-REVIEW.md`: the Production tab's settings, the
   pages and links, the test plan, the security answers, and the test login. Submit from the **Production** tab.
   Zoom reviews it, usually in a few weeks. Once it's approved, add `ZOOM_APPROVED` with the value `true` in Vercel,
   make sure `ZOOM_CLIENT_ID` and `ZOOM_CLIENT_SECRET` are the **Production** pair, and redeploy: then every organizer
   can connect.

## Google Meet: a meeting for each family
The same as Zoom, with Google: an organizer connects their Google account, and each video booking gets a private
event in their Google Calendar with its own Meet link (no guests, so everyone asks to join and the organizer lets them
in). Switched off until the keys below are in Vercel; until Google verifies the app, only testers can connect.

1. **A Google Cloud project:** sign in at **console.cloud.google.com** with the business Google account → project menu →
   **New project** → name it Field Command Events.
2. **Turn on the Calendar API:** **APIs & Services → Library**, search **Google Calendar API**, **Enable**.
3. **Branding** (**Google Auth Platform → Branding**, or "OAuth consent screen"): app name Field Command Events, support
   email product@fieldcommandevents.com, the square logo (`docs/zoom-listing/app-icon-512.png`), home page
   `https://www.fieldcommandevents.com`, privacy policy `https://www.fieldcommandevents.com/privacy`, terms
   `https://www.fieldcommandevents.com/terms`, and **Authorized domain** `fieldcommandevents.com`.
4. **Audience:** **External**, left in **Testing**. Under **Test users**, add the Google accounts you'll test with (up
   to 100).
5. **Data access → Add scopes:** `openid`, `.../auth/userinfo.email`, and `.../auth/calendar.events`. Nothing else. If it
   asks why: "To make, move, and delete one private calendar event with a Google Meet link for each video booking an
   organizer receives, and nothing else in their calendar."
6. **Clients → Create client → Web application**, named Field Command Events. **Authorized redirect URIs:**
   `https://fieldcommandevents.com/api/video/google/callback`, `https://www.fieldcommandevents.com/api/video/google/callback`,
   and for QA `https://qa.fieldcommandevents.com/api/video/google/callback`. Copy the **Client ID** and **Client secret**
   (in your password manager only).
7. **Vercel → Settings → Environment Variables:** `GOOGLE_OAUTH_CLIENT_ID` and `GOOGLE_OAUTH_CLIENT_SECRET` (each
   **Sensitive**), and `GOOGLE_TESTERS`: the emails people sign in to Field Command Events with, comma-separated. Then
   **Redeploy**. Testers now see Google under **Account → Video accounts**, and "A Google Meet meeting for each family" on
   **Where you'll meet**.
8. **While it's in Testing,** Google ends each connection after 7 days: testers reconnect weekly (the app emails them
   and shows "Reconnect Google" when it stops working).
9. **Verification (before everyone can use it):** Google checks apps that ask for calendar access. You'll need: the
   domain verified in **Google Search Console**, the privacy policy saying our use of Google data follows the "Google API
   Services User Data Policy, including the Limited Use requirements" (a sentence for the attorney), and a short video
   showing the Google sign-in and a meeting being made. Then **Audience → Publish app** and submit for verification. It
   usually takes a few weeks. Once verified, add `GOOGLE_APPROVED` = `true` in Vercel and redeploy.

## Daily job (parent ID reminders and clean-up)
Once a day Vercel runs a small job (set up in `vercel.json`, nothing to click). It emails
parents the day before a school visitor event to remind them to bring their photo ID, and
deletes parent registrations 30 days after their event. It needs a password so no one else
can run it:

1. Make up a long random password: for example, open **passwordsgenerator.net** (or your
   password manager) and make one of 32+ letters and numbers. Don't paste it anywhere else.
2. In **Vercel → Settings → Environment Variables**, add `CRON_SECRET` with that password
   (turn on **Sensitive**), then **Deployments → ⋯ → Redeploy**.
3. To check it's running: **Vercel → Settings → Cron Jobs** lists `/api/cron/daily`, and
   its **View logs** shows each day's run.

## Error alerts (Sentry) ✅
Set up: Sentry organization `field-command-events-llc`, project `field-command-events`, and
`NEXT_PUBLIC_SENTRY_DSN` in Vercel. Step 5 (readable alerts) isn't done yet; it's optional.

Sentry emails you when something breaks on the site: a page that crashes, an email
that fails to send, or the daily job failing or not running. The code is already in
place. It stays switched off until you add the key below.

**What Sentry sees:** the error message, the page address, and the line of code. It
never gets anyone's details. Names typed into forms, cookies, and sign-ins aren't
sent, email addresses are replaced with `[email]`, and the private part of manage
links and volunteer passes is replaced with `[token]`.

1. Go to **sentry.io** → **Get started**, and sign up with the business Google account.
   When asked where to store data, pick **United States**. The free **Developer** plan is enough.
2. **Create a project:** choose **Next.js** → under *Set your alert frequency* pick
   **Alert me on every new issue** → name it `field-command-events` → **Create Project**.
   Sentry then shows setup instructions; skip them (the code is done).
3. **Copy the DSN:** **Settings → Projects → field-command-events → Client Keys (DSN)** →
   copy the **DSN** (it starts with `https://` and ends in a number).
4. In **Vercel → Settings → Environment Variables**, add `NEXT_PUBLIC_SENTRY_DSN` with
   the DSN, then **Deployments → ⋯ → Redeploy**.
5. **Readable alerts (recommended):** so each alert points at the real line of code,
   Sentry needs to receive a map of the code with each build.
   - Sentry → **Settings → Auth Tokens** (under *Organization*) → **Create New Token** → copy it.
   - In Vercel add three variables: `SENTRY_AUTH_TOKEN` with the token (turn on
     **Sensitive**), `SENTRY_ORG` with your organization's short name (it's in Sentry's
     address bar: `https://<short-name>.sentry.io`), and `SENTRY_PROJECT` with
     `field-command-events`. Then **Redeploy**.
6. **Check it's connected:** the day after you redeploy, Sentry → **Crons** lists
   `daily-job` with a green check. If the daily job ever fails or doesn't run, Sentry
   opens an issue and emails you.

Alert emails go to the address you signed up with. To add someone, use
**Settings → Members**; to change what emails you get, use **User Settings → Notifications**.

## Bot protection (Cloudflare Turnstile) ✅
Set up: Cloudflare Turnstile widget with both keys in Vercel (October 2026).

A free "I'm not a robot" check on the public forms: volunteer sign-up, parent
registration, conference booking, the pilot form, and "Email me my link". Most people
never see it; Cloudflare only shows a checkbox when something looks off. It stops
scripts from filling a teacher's conference times with fake bookings or using the
forms to send emails to people who didn't ask. It's on whenever both keys below are in Vercel.

1. Go to **dash.cloudflare.com** and sign up for a free account with the business email.
   You don't need to move your domain to Cloudflare.
2. In the left menu, open **Turnstile** → **Add widget**.
   - **Widget name:** `Field Command Events`
   - **Hostnames:** add `fieldcommandevents.com`, `www.fieldcommandevents.com`, and
     `vercel.app` (so the preview sites work too)
   - **Widget mode:** **Managed**
   - Leave the rest as is → **Create**.
3. Cloudflare shows two keys. In **Vercel → Settings → Environment Variables**, add both:
   - `NEXT_PUBLIC_TURNSTILE_SITE_KEY` = the **Site Key** (type **Config**; it's shown to browsers)
   - `TURNSTILE_SECRET_KEY` = the **Secret Key** (type **Secret**)
4. **Deployments → ⋯ → Redeploy.**
5. **Check it:** open a public volunteer sign-up page and sign up as a test. It should go
   through as usual. In Cloudflare → **Turnstile**, the widget's numbers start counting.

If Cloudflare is ever unreachable, the forms keep working (and Sentry sends an alert), so
families are never locked out on event day. To turn it off, delete either key and redeploy.

---

## Passkeys (sign in with a face or fingerprint)

Supabase, our sign-in service, makes and keeps the passkeys. It calls them experimental, so they have their own off
switch. Do this after the update above is run and the change is live:

1. In Supabase, open **Authentication**, then **Passkeys**, and turn on **Enable Passkey authentication**.
2. Fill in:
   - Relying Party Display Name: `Field Command Events`
   - Relying Party ID: `fieldcommandevents.com`
   - Relying Party Origins: `https://www.fieldcommandevents.com,https://fieldcommandevents.com`
3. Save.
4. On www.fieldcommandevents.com, open **Admin**, then **Self sign-up**, and tap **Turn on passkeys**. It checks steps 1
   to 3 by itself and says what's missing.
5. Try it on your own phone: open **Account**, tap **Set up a passkey**, sign out, and sign back in with it.

Don't change the Relying Party ID later: every passkey people have made would stop working. Passkeys only work on the
real site, so preview links never show them. If anything goes wrong, tap **Turn off passkeys**, which hides them everywhere:
passwords and email links keep working. To stop passkeys people already made from working too, also turn them off in
Supabase (step 1).

## Feedback button (GitHub issues)
Every page has a **Feedback** button on its right edge. Anyone can use it, signed in or
not. Each message:
1. is saved, and shows up in **Admin → Feedback** (with its screenshot, if any),
2. emails the support inbox and every platform admin right away,
3. sends the person a "We got your feedback" copy, if we have their email, and
4. opens a GitHub issue labeled `feedback` plus `bug`, `idea`, or `question`. The issue has
   the message, the page, and the person's role, but never their name, email, or screenshot.

Steps 1 to 3 work as soon as the `20270103000000_feedback.sql` update is run. Step 4 needs a
GitHub key that can only create issues in this one repository:

1. On GitHub, open your profile picture → **Settings** → **Developer settings** →
   **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
   - **Token name:** `Field Command feedback`
   - **Expiration:** 1 year (put a reminder in your calendar to make a new one)
   - **Repository access:** **Only select repositories** → pick **3ds**
   - **Permissions** → **Repository permissions** → **Issues** → **Read and write**.
     Leave everything else as **No access**.
   - **Generate token**, then copy it. GitHub shows it only once.
2. In **Vercel → Settings → Environment Variables**, add
   `GITHUB_FEEDBACK_TOKEN` = the token (type **Secret**). Don't paste it anywhere else,
   including chats.
3. **Deployments → ⋯ → Redeploy.**
4. **Check it:** send yourself feedback from any page. Within a minute you should get the
   email, and a new issue should appear on GitHub under **Issues**.

If the key expires or is removed, feedback still saves and emails you; the email says the
GitHub issue wasn't created. The `feedback`, `bug`, `idea`, and `question` labels are created
the first time; if GitHub refuses, the issue opens without them.

---

## QA site (for reviewing pages and copy)
A private copy of the platform with its own test data, for Becca and you to click
through and review. Every email it would send goes to its Outbox instead. Setup
steps: [docs/QA-SETUP.md](QA-SETUP.md).

## Later: set up when we reach that phase

### Make yourself a Field Command Events admin (whenever you're ready)
Until you do this, pilot requests still arrive by email; you just won't see the list in the app.
In the Supabase **SQL Editor**, paste this, put the email you sign in with between the quotes,
and click **Run**:

```sql
insert into public.platform_admins (user_id)
select id from auth.users where email = 'the-email-you-sign-in-with@example.com';
```

It should say "1 row". Your dashboard then shows a **Field Command Events admin** box at the top. It opens
the admin dashboard (`/admin`), laid out like a CRM with a sidebar: Home (what's due today and
which accounts need attention), Follow-ups, Accounts (each host organization's health, plan and
the last day of its free pilot), People (anyone with an account: roles, sign-ins and the emails
we sent them), Pipeline (pilot requests as a board you drag cards across) and Activity. Any
account, person or pilot request can have private notes; give a note a date to make it a
follow-up. Each of those pages also has an **Email** box: write to them (or start from one of
your **Email templates**), and the email lands on their timeline; replies go to the support
address. Only admins can see any of it: hosts, volunteers and directors can't.

Being an admin also turns on **demo mode** (needs `20261026000000_demo_mode.sql`). Open any event
and scroll to **Demo this event** at the bottom. Tap a role (Host, Volunteer Lead, Coordinator,
Director, Volunteer, Parent) and this browser signs in as a made-up demo person in that role. A bar
across the top lets you switch roles with one tap. When you're done:

- Tap **Back to me**. It signs you out and emails a sign-in link to your own address.
- On your own account, tap **Remove demo people** on the event, so the demo band, volunteer and team
  members don't show up in its lists.

Demo people really are on the event while you demo, and as Host you can do anything a host can
(including emailing the event's bands and volunteers), so use a practice event. Demo people
themselves never get emails.


### 6. Sentry: tells us when something breaks
Moved up: see **Error alerts (Sentry)** above.

### 7. PostHog: shows how people use the product (Phase 5)
posthog.com → sign up → **US Cloud**. Free tier. We'll turn off session recording
on volunteer pages to respect privacy.

### 8. Stripe: takes payments (Phase 5)
stripe.com → sign up. Building in **Test mode** costs nothing. Activating real
payments asks for business details (EIN or SSN, bank account), so set up your
business entity (an LLC is common) before this step. Talk to an accountant.

### 9. Domain name
Once you've picked a name: buy it at Cloudflare, Namecheap or directly in Vercel
(~$10–15/yr). Check that the name isn't already trademarked (search
**tmsearch.uspto.gov**) first.
