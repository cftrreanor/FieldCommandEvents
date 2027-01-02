# Settled: what the owner has already decided

Read this before asking the owner anything. If the answer is here, follow it and don't ask. A review finding that
conflicts with a line here is dropped, not raised. To change a line, the owner says so and the line is updated.
Sources are the logs in `docs/design-decisions/` (date-slug and row).

## Words and names

- Say "package", never "plan", in words people see; package names aren't product names ("the Event Command package") (2026-12-06-volunteer-event #8, 2026-12-09-conference-setup CS3, 2026-12-06-free-limits #4).
- "Licenses" replaces "team spots" site-wide; a license is one spot on the team, and spectators and volunteers never need one (2026-12-04-tmea-page #3, 2026-12-06-free-limits).
- Emails and public pages say "organizer", not "the host" (2026-11-02-band-pr2 #14, 2026-11-11-group-festivals).
- In volunteer events, the people signing up are "volunteers", never "parents" (2026-12-06-volunteer-event #32).
- Volunteer events say "Items to bring", "Copy event", and "check"; other kinds keep "Things to bring", "Duplicate event", and their current words until they're redesigned (2026-12-06-volunteer-event #21, #46).
- The volunteer area is "Jobs and shifts" everywhere: step bar, titles, buttons, and links (2026-11-08-setup-alignment #2).
- "Coordinator" for volunteer events; band contests keep "Lead" (2026-12-06-volunteer-event BC3).
- The kind is "Volunteers and sign-ups"; sign-up sheets are volunteer events, one card and one page at /volunteer-events (2026-11-10-positioning #3b).
- Visitor days are "Visitor registration and check-in" everywhere (2026-11-10-positioning #8).
- "Volunteers under 18", not "helpers" or "anyone under 18" (2026-11-09-issues-wording-admin #1).
- Meetings: "times" are openings, "meetings" are what's booked (2026-11-08-meetings-steps #4).
- Festivals *post* the schedule (*publish* is for the event); band contests keep "publish the schedule", always naming "the schedule" (2026-11-11-group-festivals, 2026-11-08-setup-alignment light check #3).
- Band contests: "Volunteer check-in", "Band check-in stop", and "Band check-in order"; "Publish registration" stays the step's name (2026-10-30-band-contest-mockups PR4, setup order).
- Visitor check-in: "Not checked in", never "didn't come"; "Send to the front office" for the stop mark everywhere (2026-11-14-visitor-attendance #5, built).
- No connection reads "Offline", the same word everywhere (2026-12-06-my-events #20).
- Job lists say "Open spots"; the rename button is "Edit" (2026-12-09-volunteer-signup VS7, 2026-12-06-volunteer-event VF6).
- Way out: "Cancel" for a form or drawer; a question names what you keep ("Keep Gold", "Stay signed in"); "Never mind" only when nothing can be named; never "Cancel" on a question (2026-12-14-shared-window SW3).

## Layout and phones

- Every flow, setup included, must be fully doable on a phone without making desktop worse (2026-12-06-mobile-standards).
- Small numbers get −/+ steppers (44 px) beside a NumberInput; no browser spinner arrows (2026-12-06-mobile-standards #1).
- Drawers: bottom on phones, side from 820 px sliding over the page, one shared Window; never a drawer on a drawer; day-of essentials never in one (2026-12-06-mobile-standards #2, 2026-12-06-my-team #6).
- Every pop-up uses the one shared window: from the bottom on phones; from 820 px questions are a small box in the middle, forms and lists the side drawer, wide previews a wide box (2026-12-14-shared-window SW1–SW2).
- Any window with something typed asks "Discard your changes?" before a tap outside, Escape, Back, or Close throws it away; built into the shared window (2026-12-14-shared-window SW5).
- Tab rows and side-scrolling never hide items or status; long lists inside an event get an overview with a "Needs work" filter, but My events has no such filter (2026-12-06-mobile-standards #3, 2026-12-06-my-events #3).
- One pinned bottom bar with one filled main button; "not ready" goes in the status text (2026-12-06-volunteer-event #2, 2026-12-07-mobile-foundation-closed).
- One muted "not ready yet" button style everywhere, Book and Reschedule included (2026-12-10-conference-booking CK2, CK4, 2026-11-08-meetings-start).
- Exception: festival event-day group cards each keep a solid next-tap button (2026-11-11-group-festivals round 2).
- Dark mode has no grey text, no exceptions: placeholders are white in italics ("e.g. …"), disabled is white and shows "off" by a fill and field-border edge, never by fading (owner, 2026-12-15; replaces the 2026-11-11 placeholder exception).
- Dashed means optional or an empty slot only; disabled is solid and muted; locked is solid and muted with a lock (2026-11-08-setup-alignment small items #5).
- Red only for Delete and the final confirm, with dark text on red in dark mode; Unpublish is an outline; one "Remove…" per person (2026-11-08-setup-alignment, 2026-11-10-my-team #6, 2026-10-30-band-contest-mockups light check #4).
- Exception: the "something to review" dot on ☰ is red with a white ring (2026-12-06-my-events #8).
- No red on a box until it's left empty or Next is pressed, and each red box says why; for every form (2026-11-08-meetings-start #2).
- Phone text: what people must act on stays visible and short; read-once explanations go behind an ⓘ that opens in place (no hover); cut repeats (2026-12-06-my-team #1–3, #9).
- Phone header stays on one line; Volunteer tracking moves into ☰ on phones (2026-12-06-my-events #7, #11).
- Our own date and time pickers everywhere; a tap brings up the keyboard and the list or calendar together; any typed time is saved (2026-11-11-date-time-pickers, owner change).
- Keyboard Enter-moves-on is phones only; laptops keep Enter to save. "Save changes" shows only once there's something to save (2026-12-07-keyboard #5, #8, #13).
- Spacing standard: volunteer sign-up first, then volunteer organizer pages and My team; the rest is its own piece (2026-12-09-volunteer-signup SP1).
- Spacing goes by 4s on the ladder in docs/DESIGN.md; the shared parts carry it and `npm run lint` refuses new half steps. Admin follows it; marketing pages are an exception (2026-12-14-spacing-groundwork SP2–SP3).
- Tablet has no footer "Send feedback"; the side Feedback tab is the entry point (2026-11-09-layout-fixes, Keep as is).
- Admin pages don't need 44 px targets or a polish pass; real bugs only (2026-11-11-packages, 2026-11-10-admin-packages-people).

## Event setup, all kinds

- Setup is steps that save themselves, the step bar as the only tracker, Publish last; Event settings has plain labels and holds Unpublish (2026-11-07-meetings, 2026-11-08-setup-alignment #1).
- One event page layout for every kind; conferences and Meetings use rows under the booking card instead (2026-10-30-band-contest-mockups 11-03, 2026-12-10-setup-shared-fixes S4).
- No Publish button until the needed steps are done; show "Not ready to publish yet" with links (2026-11-08-meetings-start #1).
- A draft saves once it has a name and a date; times and place can wait. Start and end times start empty on every new event (2026-12-06-volunteer-event #6, 2026-11-11-group-festivals built).
- Details has a Description box; conferences and Meetings keep it in Event settings, with a line on Details pointing there (2026-11-20-duplicate-event, 2026-12-09-conference-setup CB3, 2026-12-10-setup-shared-fixes S6).
- Drafts of every type are allowed and the package is checked only at publish; the type picker shows the account's package types first, the rest in a collapsed "Interested in more?" (2026-10-30-setup-redesign-mockup-v2 #2).
- Once published, changes that affect people save with a button and say who's affected; Unpublish and Delete say what happens to people booked or signed up (2026-11-08-setup-alignment, 2026-11-11-group-festivals, 2026-12-06-volunteer-event MO4).
- Phone redesigns are interface only: same fields, rules, saves, emails, and who sees what; new behavior becomes an issue (2026-12-09-conference-setup CS1–CS2, 2026-12-09-volunteer-signup VS2, 2026-12-10-setup-shared-fixes S8).
- Duplicate event: kinds with jobs only; meetings, conferences, and visitor events can't be; only the Account Host and Co-hosts of every event can (others see "Ask [Account Host]…") (2026-11-20-duplicate-event).
- A copy brings jobs, shifts, items, maps, and documents; never volunteers, personal details, or sponsors; dates typed in copied text become "[new date]" markers that must be filled before publishing (2026-11-20-duplicate-event built #1, 2026-11-12-sponsors).
- Copied Coordinators are invited at publish, with an optional "Send now"; they can't see the copy until they accept (2026-11-20-duplicate-event).
- Duplicate shows on My events for past events and events within 4 weeks; always in Event settings and New event (2026-11-20-duplicate-event follow-up).

## Volunteer events

- Steps: Details, Jobs and shifts, Coordinators, Items to bring, Publish, shown by Details' two checkboxes "What do you need help with?" (nothing picked, at least one needed) (2026-12-06-volunteer-event #22, #25, #27).
- The event page has a Jobs card and an Items card, each only when used; a closed part's card offers "Reopen", no separate close switch (2026-12-06-volunteer-event #24, #29).
- A volunteer event needs at least one job with a shift to publish; Coordinators are optional and a job without one isn't "Needs work" (2026-10-30-event-setup #5, 2026-12-06-volunteer-event #4).
- No ready-made job or item suggestions except a "Need ideas?" section the person can hide; number defaults are hints only (2026-12-06-volunteer-event #11).
- A job shows to volunteers once it has a shift or an item; no Showing/Hidden switch (2026-10-30-pr3-volunteer-jobs owner changes).
- The job page's back link is always "← All jobs" (2026-12-06-volunteer-event #19).
- Instructions are typed only on the job page ("What they do"); "Where volunteers report" shows on the sign-up page, emails, and My sign-ups (2026-12-06-volunteer-event MO1, MO2).
- Hosts, Co-hosts, and Volunteer Leads can put https links in notes; they show the site name (2026-12-06-volunteer-event #12, #15).
- Unchecking a part people signed up for cancels and emails them; started shifts and check-ins stay (2026-12-06-volunteer-event #26, #44).
- Cell phone is optional on items-only events; events with shifts still ask (2026-12-06-volunteer-event #30).
- Renaming a job or item never emails anyone; changing a place or instructions offers an email, checked to start (2026-12-06-volunteer-event VF1, P1).
- Item lists don't get Coordinators; they keep "Adults only" (enforced) but not "Adults needed" (2026-12-06-volunteer-event N2, N5 changed).
- Adults needed holds shift spots for 18+, applies to people organizers add too, and stays separate from Adults only (2026-11-05-volunteer-shifts, 2026-12-06-volunteer-event MB3).
- Overlapping shifts: a tick box, then up to 30 minutes in 5-minute steps, 15 to start (2026-11-05-volunteer-shifts).
- Spots can't go below the number signed up; a sign-up can add up to 6 others (2026-10-30-setup-redesign-mockup #10, 2026-11-10-positioning #1).
- Who's signed up shows 8 per shift, then "Show all"; on event day it comes first with Check in; ended shifts fold to one line (2026-12-06-volunteer-event N6, P4, BC7).
- Release spot asks first; a teen whose spot is released is always emailed (2026-12-06-volunteer-event C2, N8).
- Import: email is optional; a different person on an email already used is skipped until the import cleanup ships (2026-12-06-volunteer-event BC1, BC5).
- Coordinators view their job but can't edit it; Volunteer Leads edit jobs and shifts but not event details (2026-10-30-setup-redesign-mockup-v2).
- Package-limit wording: "[Event] is using your one published event until [date]. To publish both, change your package." (2026-12-06-volunteer-event #18).
- Event day (Coordinators): the tapped button becomes a plain "↶ Undo" for 10 seconds, with no countdown and no bar; the row stays put and every count moves at the tap (2026-12-11-volunteer-event-day EV11, EV17, EV35).
- Event day: someone else's identical mark shows as a calm note ("Angela Brooks marked Sam as here a moment ago") with no Undo; red only when the changes conflict (2026-12-11-volunteer-event-day EV36).
- Event day: computer layout is the tablet's, one column; no two-column layout (2026-12-11-volunteer-event-day EV24).
- Event day: with no signal, or a save over 8 seconds, taps are held on the phone ("Waiting to send") and send on their own; the pinned line says "Offline since…" or "Weak signal…" with how many taps wait ("2 taps are saved on this phone…"); once the signal is back the line says "Sending 2 taps…", then "✓ Back online. 2 taps sent" (or who wasn't sent); the page copy for an offline reload is kept until event day's numbers close and deleted on sign-out (2026-12-13-event-day-offline EO1, EO2, EO4–EO6).
- Event day: a no-show sends nothing and isn't shown to the volunteer; Mark as here opens 30 minutes before a shift (2026-12-11-volunteer-event-day EV21).

## Volunteer sign-up

- Everyone starts on the shifts as "Just me", with one line above for a child or others and "Add another person" at the end (2026-12-10-signup-start SS1).
- Your details asks "Is this shift for you?" once; "No, for my child" moves every picked shift to the child, with no splitting (2026-12-10-signup-start SS5, SS9).
- A shift too young for the child waits for the parent's choice; the under-13 stop keeps its "sign [child] up here" button (2026-12-10-signup-start SS6, SS8).
- Only an adult signs up a volunteer under 13; ages are on the honor system (2026-11-29-privacy-page #2, light check #5).
- The two permission sentences (adult for others, teen alone) stand until the attorney refines them (2026-11-29-privacy-page round 3 #1).
- The sheet is a step-through with one layout at every width; age limits show to everyone (2026-12-09-volunteer-signup VS4, VS5, VS10).
- With both parts, "Save and pick more" returns to "How would you like to help?"; a part with one job or list goes straight to its page (2026-12-09-volunteer-signup VS8, VS13).
- The pinned bar is hidden on "How would you like to help?" until something is picked (2026-12-10-signup-start SS11).
- The sign-up kiosk runs with no time limit, ended only by the PIN on the device or End kiosk on the Volunteering page (owner, 2026-12-13; 2026-12-13-volunteer-kiosk VK1).
- Kiosk sign-ups get a small "Kiosk" tag per person in the volunteer list (owner, 2026-12-13; VK2).
- The kiosk's Bring something path reuses today's item pages; no new mock-ups (owner, 2026-12-13; VK3).
- No "Needs people" tag on job cards, on the kiosk or any volunteer sign-up page (owner, 2026-12-13; VK4, issue 493; replaces VS6).
- The kiosk's welcome is today's public event page; branding works as today (owner, 2026-12-13; VK5, VK6).
- Start sign-up kiosk and End kiosk sit in the event page's Links to share, Sign-up page row (owner, 2026-12-13; VK9).
- On the kiosk, people are told the sign-up's notes come by email: job and item pages, Your details, Signed up (owner, 2026-12-13; VK7).

## Band contests

- Steps: Event details, Band registration, Jobs and shifts (optional), Publish registration; check-in order and the schedule come after, due two weeks before contest day (2026-10-30-band-contest-mockups setup order, 2026-11-08-setup-alignment).
- Publishing opens registration, one button (2026-10-31-band-pr1 #1, 2026-10-30-band-contest-mockups #11).
- Invitations wait for opening day and go out that morning; once open, the opening day can't move later (2026-11-02-band-pr2 #2, #3).
- Re-sends keep the old link working; links last 7 days, then a code; "Send a reminder" sends a fresh link (2026-10-30-band-contest-mockups #1, light check #5).
- No paste-any-address box; directors come from the list or the spreadsheet import (2026-10-30-band-contest-mockups #2).
- Classifications start empty with format guidance; renaming keeps bands; one in use can't be removed (2026-10-30-band-contest-mockups light check, 2026-10-31-band-pr1 #12).
- No "Paid" tracking per band; the optional payment link stays (2026-10-30-band-contest-mockups, 2026-10-31-band-pr1 #17).
- Withdrawn directors keep the contact, since they may register again (2026-10-31-band-pr1 #13a).
- Check-in stops are set in each job's More options plus the Check-in order tab; job tabs follow the stop order (2026-10-30-band-contest-mockups light check #2, PR4).
- Meals: a number per option the organizer lists; counts lock with the registration deadline (2026-11-06-band-meals).
- Registration should close at least two weeks before contest day, so directors can book buses (2026-11-08-setup-alignment small items #2, 2026-11-20-duplicate-event follow-up).
- A finished contest stays in a director's "Your groups" for 10 days (2026-12-06-my-events #23).

## Festivals

- Steps: Details, Rooms (needed to publish), Registration, Volunteers (optional), Publish; classifications are optional, only the deadline is needed (2026-11-11-group-festivals, mock-up review).
- While registration is open the main action is "Copy the registration link"; "Post the schedule" once it closes; posting always asks first (2026-11-11-group-festivals mock-up review).
- Each room gets a private door link, no sign-in, for that room only, ending the day after the festival (2026-11-11-group-festivals round 2, built).
- Directors change or withdraw until registration closes; shortening dates is refused while groups are on a day that would drop off (2026-11-11-group-festivals round 2, built).
- "Now" comes only from the team's marks; "Not marked", not "Running late" (2026-11-11-group-festivals).

## Conferences and meetings

- Meeting times leads with "One day / Every week" and holds time between meetings and breaks (2026-11-08-meetings-steps #1, 2026-11-09 move).
- Ways to meet: In person, Video, Phone call; video is one pasted link, or a Zoom or Google meeting made for each booking once the organizer connects their account (changed 2026-12-20); never "add it to each invite" (2026-11-08-meetings-steps, 2026-11-07-meetings #1).
- A link for each booking: Zoom and Google Meet, Free Teacher too, pre-picked once connected, each switched on when Zoom or Google approves the app; a late link follows by email, the booking never fails (2026-12-20-video-links K1–K5).
- No family or child name goes to Zoom or Google; every Zoom meeting has a waiting room, a passcode, join-before-host off, and recording off; only the connected organizer sees Start (2026-12-20-video-links V3, V4).
- No link by the day-before reminder: the organizer is emailed and the family is told the organizer will send it; a broken connection shows on My events and by email (2026-12-20-video-links V1, V2).
- Every week locks once someone books; offer "Make a weekly copy"; never suggest canceling people or unpublishing a live conference (2026-11-07-meetings #3, 2026-10-30-setup-redesign-mockup-v2 #1).
- Cut hours: ask once, keep them booked and either email each a link or contact them myself (2026-11-08-meetings-steps light check #1).
- Meetings match conferences as built; shared fixes go to issue 448 (2026-12-10-meetings-setup M2).
- No "Add to calendar" on You're booked; the confirmation email's calendar invite covers it (2026-12-10-conference-booking CK3).
- Hosts on the account and the event's Co-hosts see and manage bookings (2026-12-10-conference-booking CK1).
- Free is one conference day on purpose; several evenings use paid weekly hours (2026-12-10-conference-booking audit).
- While Every week is locked by bookings, show only the lock and reason, no "Paid package" badge (2026-12-10-setup-shared-fixes S11).
- Unpublished: families keep their times and aren't told (2026-12-10-setup-shared-fixes S10).
- Event-day button "Run today's meetings"; once every meeting is past, "Log who came" (2026-12-10-setup-shared-fixes S5, S9).
- Bot check required before launch; bookings limited per device (2026-11-07-meetings).
- Organizers using Google Meet get no calendar invite from us for video bookings: Google's own event (which we make, move, and delete) is already in their calendar, with the Meet link (owner, 2026-12-20).
- The website pages for conferences and meetings mention a meeting for each booking only for providers Zoom or Google has approved (ZOOM_APPROVED / GOOGLE_APPROVED); what we promise is what we send ("We send only a meeting title with your name…"), never what people type into Zoom or Meet themselves (owner, 2026-12-21).

## Visitor check-in

- No walk-ups; they go to the front office. Names are asked in separate first and last boxes (2026-11-14-visitor-attendance).
- The visitor list is one row per adult per child, children's names kept for the school's system (2026-11-14-visitor-attendance #2, round 2).
- Only Hosts and Co-hosts open the report and downloads; Volunteer Leads and the door team see families the day before through event day, never emails (2026-11-14-visitor-attendance round 2 #3).
- The door note is a soft amber note, no red and no lock; Hosts and Co-hosts can undo at the door (2026-11-14-visitor-attendance built).
- Data is kept 30 days and deleted on the last day + 31; names-free totals are kept (2026-11-14-visitor-attendance #10, follow-up).
- Parent registration shows the group's name but no "sign-ups by…" or "No account needed…" lines; what the email and phone are for, and who sees them, sits behind one "Why do we need this?" under the phone. Other public pages follow later (issue 535) (owner, 2026-12-23-visitor-checkin-phone #4, #5).
- Families who didn't register in time go to the front office; the closed page and the door say so (2026-12-23-visitor-checkin-phone #2).
- At the door: the Front office count is for Hosts and Co-hosts only, counts are the number alone, and messages say "internet connection", not "signal" (2026-12-23-visitor-checkin-phone #3, #7, #8).
- Publishing a visitor event opens parent registration too, as volunteer events, band contests, and meetings do (owner, 2026-12-24-visitor-organizer-phone #1).
- The school downloads the visitor list itself, as a Co-host; the organizer never "sends" it (2026-12-24-visitor-organizer-phone #2).
- Parent registration has no tabs: one card with what matters now, rows for the rest, and one joined family list behind a search and "See all" (2026-12-24-visitor-organizer-phone #3 to #5).
- Visitor check-in stays school-focused; a non-school visitor type is not now (2026-10-30-setup-redesign-mockup-v2).

## Team and roles

- Removal ladder: Account Host removes anyone else; co-hosts remove Volunteer Leads and Coordinators; Volunteer Leads remove Coordinators on their events; anyone can leave (2026-11-10-my-team).
- Only the Account Host deletes events and invites or removes co-hosts (2026-11-11-event-cohosts #3, 2026-11-10-my-team #3).
- A co-host of one event does everything on that event except delete it or manage co-hosts, and sees only that event (2026-11-11-event-cohosts).
- Removing an all-events co-host from one event makes them a co-host of each current event, not new ones (2026-11-11-event-cohosts #1, Keep as is).
- An invitation takes a license as soon as it's sent; each person counts once; past helpers free theirs after the event (2026-11-10-my-team #1, #5, 2026-11-11-event-cohosts).
- The Account Host role can be handed to a co-host; it's one-way and the old Account Host stays a co-host (2026-11-10-my-team #8, 2026-11-07-my-team-part-3 #1).
- Removal Undo: only the remover, within 10 minutes (2026-11-07-my-team-part-3 #4).
- Helpers lose access, team, and contacts 10 days after their event; hosts keep everything; organizers can still remove them in those 10 days (2026-11-05-my-team-built #6, 2026-12-06-my-events #14, 2026-12-06-my-team #18).
- On Free after a package or pilot ends: everyone keeps access, nobody new is added until within the limit (2026-12-06-free-limits #1, #2).
- One Invite button for any role; every team tab also offers "From your team"; My team groups by event, with search at 15 people (2026-12-06-my-team #4, #5, 2026-11-11-event-cohosts).
- Coordinators see their Volunteer Lead's name and email, no phone (2026-11-05-my-team-built light check).

## Privacy and who sees what

- Phone numbers: Hosts and Volunteer Leads any day, Coordinators on event day only; for someone under 18, show the adult who signed them up, never the teen's number (2026-11-10-positioning #15, 2026-12-06-volunteer-event P2, C1).
- On the event-day page, a Coordinator gets each shift's numbers from the start of that shift's own day (or 3 hours before it, if earlier) until it ends, so Saturday's stay hidden on Friday (2026-12-11-volunteer-event-day EV29, EV36).
- An under-18 is reached only through an adult, by phone and by email: never their own address, else "No number or email on file" (2026-12-11-volunteer-event-day EV36).
- The public item list shows no names and no notes; the team keeps "See who's bringing what" (2026-12-10-item-invite II2, replaces 2026-12-06-volunteer-event #43).
- Volunteers' details are deleted 10 days after the event; history is kept 2 years only on packages with volunteer tracking (2026-11-10-positioning #5, 2026-11-09-issues-wording-admin #3).
- The under-18 approval record is kept as proof of permission until the attorney sets a period (2026-11-29-privacy-page #1).
- Children's names never go in email subjects (2026-12-11-email-editor).
- People joining from a link never make an account or see ads; organizers sign in and pay after the pilot (2026-11-10-positioning #4).
- One Privacy page at /privacy: plain promise, then the attorney's wording, always open; nothing publishes until the attorney approves (2026-11-29-privacy-page).
- The Privacy Policy at /privacy is the attorney's sections word for word, with the plain facts (what's collected, who sees it, who handles it, when it's deleted) from src/lib/privacy-facts.ts between them, shared with the Data privacy page so the two never disagree; cleared to publish by the owner after a call with the attorney (owner, 2026-12-20).
- The Terms of Service at /terms are the starter draft with the attorney's four changes word for word (safeguards and breach notice in 9, parental consent in 5, the liability carve-outs in 14, public entities in 16(f), and AAA Consumer Rules "where required" in 16(b)); linked in the footer and from the Privacy Policy (owner and attorney, 2026-12-29).; Section 7 names "Zoom or Google" equally, since Google Meet is built (owner, 2026-12-30). Section 8 says packages and passes can be canceled from Account, which shows what comes back; wording only, no attorney needed (owner, 2027-01-01).
- Zoom's app reviewers sign in on the QA site with a passcode, not the live site (owner, 2026-12-20).
- Feedback is deleted after a year; tracker and team-email copies are deleted by hand (2026-11-29-privacy-page light check #3).
- Coordinator lists show a name only once they accept or are already on the team (2026-11-20-duplicate-event built #3).
- Public sign-up pages and their confirmation emails carry trust signals: the group's name, "sign-ups by [product]", "No account needed, no ads, and no spam" ("No password needed" for directors), who sees each field, and the deletion rule plus date ("kept for 10 days after the event ends, then deleted on May 5, 2027"), with a link to /your-info. No product promotion on them (2026-12-17-trust-signals).
- Band directors can choose "Don't keep my details" (unchecked by default): deleted 30 days after the event, account access ending then too. /your-info and the 2-year lines don't mention it (owner, 2026-12-17).
- On pages with a pinned bar, the deletion line sits just above the bar, never inside it (2026-12-17-trust-signals #3).
- The volunteer phone hint says helpers see it "only on the day of your shift", without naming the 3-hours-before case for shifts before 3 AM (owner, 2026-12-17-trust-signals built #11).
- /your-info with an event shows only that person's four answers (what we have, who sees it, when it's deleted, what we email you) on one phone screen, then "How it works for other people at events" closed; with no event, the full page by task. Every link from a public page or email carries the event and role (2026-12-18-your-info-by-event).
- Cancelling deletes right away for every kind: a volunteer who cancels their last shift or item is deleted with it, unless someone they signed up is still on (owner, 2026-12-18-your-info-by-event #2).
- Email hints list every email the person gets and end "No spam or targeted ads." Link previews say "No account needed · Deleted after the event" (history groups "Phone deleted after the event"; directors "No password needed") (owner, 2026-12-18).
- No "stored in the United States" promise anywhere (the info page, the Data privacy page, DATA-PRIVACY.md): with cloud servers, where data sits is hard to watch (owner, 2026-12-18).
- The logo upload hint says flyers and handouts go in Maps and documents; the header logo stays a plain logo, not a link to a full-size image (owner, 2026-12-18).

## Packages, pricing, and limits

- Pilot: schools, PTOs, and booster clubs free through June 30, 2027 (except Schedule Command); everyone else ends February 1, 2027 (moved from January 1; owner, 2026-12-29); the owner updates existing accounts in Admin (2026-12-02-pilot-dates #1–3, #5).
- Supabase's "Confirm email" is on; nothing left for the owner to check (owner's screenshot, 2026-12-29).
- Self sign-up: from February 2, 2027, groups that aren't schools (and Schedule Command) send a request instead, until Stripe is ready (owner, 2026-12-29).
- Sign in: a passkey first, an email link second, a password as a text link; on the sign-up form, a password first with "Use a passkey instead" (owner, 2026-12-28).
- After a pilot ends, an account keeps what it made and publishes one volunteer event at a time, with 1 license (Admin's Packages page, "Free Account"; owner, 2026-12-29).
- Free Teacher (conferences) is always free; accounts get meetings only if their package includes them (2026-12-02-pilot-dates #4, #8).
- "We'll email you before your free period ends", with a reminder two weeks before (2026-12-02-pilot-dates #6).
- Yearly is paid once with no automatic renewal; monthly renews until canceled, invoiced by hand until Stripe monthly (needed before August 1, 2027) (2026-12-04-tmea-page #4, #7, replaces 2026-11-22-pricing-page #1).
- Stripe payments: built in six PRs to the approved v2 mock-ups, off until the admin Card payment and Monthly payment switches go on; every payment rule reads one clock, which the QA date moves ahead only (2026-12-04-stripe-payments #34, #35, B2; build plan 2026-12-16).
- Payments on the live site: the admin switches stay off until part 3 (refunds, card changes, and reminders) and the refund list with canceling an event (2026-12-31-refund-list RL10) are live; Sales tax has its own switch, off until the accountant answers (2026-12-04-stripe-payments, part 2 build notes; Claude's pick, approved with that PR).
- Yearly orders say "Renew by [last day]", not "Next renewal [day]", so nobody expects a second charge (owner, 2026-12-30; changes the v2 mock-ups).
- The page for going from monthly to yearly on the same package names it: "Switch Event Command to yearly" (owner, 2026-12-30).
- When the button charges a saved card, the order page says so above it, and that there's no Stripe page (owner, 2026-12-30).
- Card or bank account only includes no Link (Stripe's wallet), because it brings Klarna; Apple Pay stays (2026-12-04-stripe-payments #30, 2026-12-30).
- A card with several things to do: all the text first, one main button at most, then one list of rows that look the same, with cancel and refund last; never links, buttons, and notes in turn (owner, 2026-12-30).
- Canceling and refunds are self-serve, by the Account Host only: an unused month in full, a year in full for 30 days if nothing was published, then by whole months left after its last event (2026-12-04-stripe-payments #13, #16, #18, B10a; part 3 build notes). Canceling while a charge is unpaid keeps the package through the 14th day, with nothing owed (owner, 2026-12-30).
- Canceling an event: before its first day only, final, and it makes the month, year, or pass refundable; the organizer chooses whether people are emailed, but Co-hosts always are and calendar invites always come off (owner, 2026-12-31-refund-list RL2, RL3, RL7).
- A paid event pass says, right above the pay button and on the draft's Publish step, that you can get a refund until you publish, and after that only by canceling the event (owner, 2027-01-01; 2026-12-31-refund-list).
- Everything paid is canceled or refunded from one window, "Cancel or get a refund", with boxes to check (owner, 2026-12-31-refund-list RL1). It says which events stay live, which replaces the 2026-12-04 rule that payment screens never do, for canceling and refunds only.
- A canceled event's people are deleted on the usual schedule, counted from the day it's canceled (owner, 2026-12-31-refund-list RL9).
- Notes after canceling or refunding are blue, never green (owner, 2026-12-31-refund-list RL4, RL6).
- We're the seller on Stripe: Managed Payments stays off, because tax, receipts, and refunds are ours (from the approved payment design, 2026-12-30).
- Set up payment goes straight to paying when the account has a package that's sold online; otherwise they choose a package first (owner, 2026-12-30).
- Teacher rate is for classroom teachers in their own name, checked by a person (2026-11-22-pricing-page #3).
- Invoices: "Get an invoice" (Stripe Invoicing) for yearly and for passes 30 or more days before the event; net 30, on at once, Free (or a pass stops new registrations) at day 45, one unpaid at a time; monthly is card only (2026-12-04-stripe-payments #29, #36, #37).
- The pricing page stays hidden until the owner's admin switch; links to it follow the switch; once live, every "Get started" opens its request form (2026-11-22-pricing-page #2, follow-up #2, 2026-12-04-tmea-page #6).
- Pricing wording is honest: passes say "for one event", and until passes add licenses the page says a pass doesn't raise the team limit (2026-11-22-pricing-page built #1, follow-up #1).
- New packages copy an existing one, prices "Not set"; Free, Free Teacher, and Event Command can't be retired (2026-11-10-admin-packages-people).
- TMEA offer: free through July 31, 2027 for requests sent from /tmea by February 20, 2027, existing accounts included; each request keeps the date it was shown (2026-12-04-tmea-page #1, #2, #9, #16).
- TMEA booth: prizes are held until closing that day, then go back on the wheel; nothing draws by itself (pick Immediate or Timed winner, then Spin); must be present to win; no browser notifications or reminder emails, only a calendar item; poll results are a CSV only (2026-12-24-tmea-spin S3–S5).
- TMEA drawing: a name can be drawn before the posted time, with no extra "are you sure"; someone drawn who is late or not there is out until the next day's drawing; one kit per person (2026-12-24-tmea-spin).
- Students at our booth stay anonymous: no name, email, school, device ID, or IP address saved or sent to anyone, so no bot check for them (2026-12-24-tmea-spin).
- TMEA booth: "Every spin wins a prize" and "Everyone wins a prize" always end with "while supplies last" (owner, 2026-12-26).
- TMEA: the call we offer is 30 minutes, the same as our booking page (owner, 2026-12-28).
- Sponsors is an add-on a Field Command admin turns on per account; the Organization page is in every package (2026-11-12-sponsors, 2026-11-20-organization-page #4).

## Sponsors and the Organization page

- Sponsors are the organizer's own, paid outside the app; on public event pages only, never sign-up, registration, or emails (2026-11-12-sponsors).
- Sponsor thank-yous aren't ads; keep "we never show ads" with one plain line saying so (2026-11-12-sponsors panel).
- Up to 4 organizer-named levels, set up first on the page; Remove has Undo until the next action (2026-11-12-sponsors, light check).
- The Organization page is for volunteer events and fairs only, off until turned on, run by the Account Host and all-events co-hosts, and lives in the navigation (2026-11-20-organization-page #2, #3, 2026-12-06-my-events #6, #10).
- The Organization page and volunteer pages that link to it aren't listed by search engines (2026-11-20-organization-page built).

## My events

- Sections: Today, Coming up (when nothing is today), Drafts, Published, Past; Today and Coming up can't fold; empty sections hide (2026-12-06-my-events #1, #5, #12, #13, #17).
- Within a section, soonest first; Past is most recent first; "Where you left off" is one card, the latest draft saved within 14 days (2026-12-06-my-events #1, #4, #9).

## Emails

- Mention email only when the organizer chooses whether to send, or people would expect one; no "Nobody is emailed" filler (2026-12-10-setup-shared-fixes S10).
- A try-it draft emails nobody outside the account; published events always send (2026-10-30-pr1-my-events #2, C).
- Each invitation is claimed before sending, so no one gets it twice; emails follow the event's Replies setting (2026-11-02-band-pr2 follow-up, 2026-11-08-meetings-steps final check #3).
- Item-only sign-ups get an all-day calendar invite on the event's first day; taking someone off an item sends a short email (2026-12-10-item-invite II1, II3).
- Names in emails are joined with "and", using the Oxford comma for three or more (2026-12-06-volunteer-event #52).
- Email editor: calendar notes can't be blank; sentences about other people can be (2026-12-11-email-editor EE2).
- Sign-up confirmations come from "[Group] via [product]" and end with which other emails they'll get and the deletion date (2026-12-17-trust-signals).

## Website pages

- Home headline "Events without the clipboards"; the site speaks to any group, school pages stay school-focused (2026-11-10-positioning #1, #2).
- A Sign-up sheets page names frustrations, never competitors (2026-11-10-positioning #3).
- Pay-after-pilot is a gentle note, not on the nose; no $0 price in search data (2026-11-10-positioning #2).
- Pilot wording on public pages switches after February 1 whether or not pricing is on; public pages say "meeting scheduling", not "Schedule Command" (2026-11-22-pricing-page built #2, 2026-12-02-pilot-dates #7).
- Sponsors on the website: only "Can we thank our sponsors?" answered "Ask us when you join" (2026-11-12-sponsors).

## Review process

- One review round, at the mock-up stage; built pages get no second panel, just Claude's check against the approved mock-ups and the owner's look at the Vercel preview (owner, 2026-12-12).
- Start from the smallest review size; at most one follow-up check; only in-scope Now findings come to the owner, the rest go to GitHub issues in one batch (owner, 2026-12-12).
- Review screenshots aren't committed (owner, 2026-12-12).
- No pull request just to log something: a "merged" note or other after-the-fact paperwork rides along in the next real PR, because every PR costs a Vercel deployment (owner, 2026-12-13).
- The kickoff with the full panel stays for brand-new features (owner, 2026-12-12).
- Mock-up panel: UX, UI, Content, Engineer, and the consultant; Product Manager, Product Owner, and Marketing join only for website pages, pricing, and a new feature's kickoff (2026-12-06-panel-size #1, #3).
- A role that adds nothing new in three checks in a row is proposed for dropping (2026-12-06-panel-size #4).
- Quick fixes (wording, moved elements, a visible bug on one page, small visual fixes, already-decided fixes): no panel, Claude checks one or two screenshots (2026-12-06-mobile-standards #6, owner 2026-12-12).
- Work moves Design → Build → Launch; the owner approves twice, the design and then the PR by merging; quick fixes only at the PR (2026-12-06-mobile-standards #10, owner 2026-12-12).
- Mobile agents are never panel members; admin pages get a light check and cosmetic findings wait (2026-12-06-mobile-standards #4, 2026-11-10-admin-packages-people).
- Details as drawn in approved mock-ups aren't proposed again (2026-12-06-my-team issue audit, 2026-12-10-conference-booking audit).
- A change after the owner says "Start the build" is typed by the owner into the build session itself, or the build pauses until it's in; it isn't relayed from another session (2026-12-13-volunteer-kiosk retro).

## Not now / later

- Volunteer event-day piece (Coordinator page, job switcher, up-to-date signs, late-shift phone access) (2026-12-07-mobile-foundation-closed).
- Changes other event kinds would see, "✓ Copied" included, wait for their own redesign (docs/ROADMAP.md Later) (2026-12-06-volunteer-event #46, VF4).
- Edit on the spot while building a job or item: ROADMAP Next, item 2 (2026-12-06-volunteer-event owner request).
- Undo an import, fixing a Coordinator's mistyped email, and Undo after "Save and add another job": roadmap; the import cleanup is its own piece (2026-12-06-volunteer-event P5, VF5, BC5).
- A parent's name and phone for a teen signing up alone: its own small piece (2026-12-06-volunteer-event N7).
- "Notify me", passes lifting the team limit, and an app-wide account picker: later projects (2026-11-20-organization-page, 2026-11-22-pricing-page follow-up #1, 2026-12-04-tmea-page #10, 2026-11-05-my-team-built #5).
- Emailing people about a new room, video link, or passcode: issue 418 (2026-12-10-meetings-setup M3).
- Volunteer step bars' amber on steps not reached: issue 456; "Nobody is emailed" across the rest of the app: issue 470 (2026-12-10-setup-shared-fixes S3, S10).
- Band contests, festivals, and fairs keep the older "Who are you signing up?" page: issue 461 (2026-12-10-signup-start SS3).
- Meetings and conference issues 448–453, 457, 458, and 469; sign-up issues 459 and 460 (2026-12-10-meetings-setup, 2026-12-10-setup-shared-fixes, 2026-12-10-signup-start).
