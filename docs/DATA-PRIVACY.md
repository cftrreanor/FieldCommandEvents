# Student data privacy: district packet and Texas agreement exhibits

**Draft for attorney review, October 2026; facts brought up to date December 17, 2026 (trust signals on the sign-up pages).** Facts are taken from the code and database as of
this date. Items marked **[confirm]** need a check outside the code (a vendor setting or a
business decision). Keep this file current: any change to what's collected, who can see it, or
when it's deleted must be reflected here and on the website's Student data privacy page.

- **Part 1** is the packet to send a district's technology or legal team.
- **Part 2** is the draft content for the Texas Student Privacy Alliance's data privacy
  agreement (TX-NDPA, built on the Student Data Privacy Consortium's national template).
- **Part 3** is what to close before signing the first agreement.

---

# Part 1: District packet

## Summary

Field Command Events is a web app that schools, PTOs, and booster clubs use to run events:
contests and festivals, volunteer events, school fairs, family visitor days, and
parent-teacher conferences.

- We collect only what each event needs. Band contests, group festivals, fairs, and meetings ask for no
  student information.
- Student information, where an event needs it, is limited to a child's name and what that event
  needs, like a teacher and grade for a visitor day or a volunteer's age. Most of it is deleted 10 to
  30 days after the event; a few records are kept longer (see "When it's deleted").
- The information belongs to the school or organization running the event. We store it for
  them, use it only to run their event, never sell it, and never show ads.
- Families, volunteers, and visitors don't make accounts and never pay.

## What we collect, by kind of event

Row for row the same as the website's Student data privacy page (src/app/student-data-privacy/page.tsx).

| Event | About students | About adults |
|---|---|---|
| Band contests and group festivals | None, only headcounts | Directors' and assistant directors' names, the head director's email address and phone number, the school's address and contact email, any accessibility or staging needs, and meal orders with an optional meal note |
| Volunteers and sign-ups | Volunteers under 18: their name with the last name cut to its initial (like Maya O.), their age as entered (to match shifts with a minimum age), and their own email address and phone number if whoever signs them up adds them. See the rules below | Volunteers' names, email addresses, and phone numbers, shift check-in times, and what they signed up to bring, and for anyone under 18, the name and email address of whoever signed them up and the words they confirmed |
| School fairs and fundraisers | None | Booth partners' contact name, email address, and phone number |
| Visitor registration and check-in | Each child's name, teacher, and grade | Each adult's first and last name, the registering parent's email address and optional phone number, door check-in times and who checked each adult in, and whether a Host asked the door to send an adult to the front office (yes or no, with who set it and when, and no reason) |
| Parent-teacher conferences | The child's name, the parent's optional note to the teacher, and whether the meeting took place | Up to four parents' names and email addresses, with optional phone numbers, and for phone calls, the number the teacher calls |
| Meetings | None asked for (anyone with the link can book, so a student may book for themselves) | Up to four people's names and email addresses, with optional phone numbers, an optional note about what to talk about, and for phone calls, the number to call |
| Organizer, team, and director sign-in accounts | None | Name, email address, optional phone number, and sign-in history |
| Feedback and requests sent to us | None asked for | Feedback: what you write, the page, your browser, an optional screenshot, and an email address for our reply. If you're signed in, your name and account are included. Requests from our website's pilot sign-up and pricing forms: name, email address, group name, and what you asked about |

**Volunteers under 18** (the list under the website's table, word for word):

- Only an adult can sign up a volunteer under 13. We go by the age entered on the form and don't ask for proof.
- Volunteers 13 to 17 who sign up on their own give a parent or guardian's email and cell phone instead of their own.
- An adult signing up someone under 18 can add that volunteer's own email and phone, or leave them out. A volunteer under 18 who signs up another volunteer under 18 gives that volunteer's own email.
- Whoever signs up someone under 18 confirms they're the parent or guardian, or have a parent or guardian's permission. A teen signing up alone confirms a parent or guardian said yes. We keep a record of that permanently, as proof of permission.

We never collect student ID numbers, dates of birth, home addresses, report-card grades or test
scores, school attendance, or health, discipline, or special education information, and students
never have accounts.

Three optional boxes could invite health details: a band's accessibility or staging needs, a band's
meal note, and a parent's note to a teacher. Each one asks people to leave health details out.

**Under 13 (owner, 2026-11-29 and 2026-12-01; 20270212000000_privacy_live_fixes.sql):** the volunteer
sign-up starts by asking "Who are you signing up?": "Just me", "Me and others", or "Only my child or
children". When the person filling it in says they're under 18, they must give their age; under 13,
the form stops with "A parent or guardian needs to sign you up" and "Ask them to open this link and
choose “Only my child or children.” They don't need a shift of their own. Shifts can fill up, so ask
soon. Nothing was saved.", shows the page's link to pass on, and saves nothing (the server and the
database say "A parent or guardian needs to sign you up. Ask them to open this sign-up page's link and
choose “Only my child or children.”"). Someone under 18 can add other people, but not anyone under 13,
must give the age of anyone under 18 they add and that person's own email (so a friend's shifts and
reminders never reach whoever reads the first teen's inbox), and can't choose "Only my child or
children" once they've ticked "I'm under 18" (they take a shift themselves; the reason shows under
the choice). Someone who arrives with the box already ticked (the quick confirm step's "Under 18?"
link) can still choose it, which clears the box; the quick confirm step also has "Signing up your
child? Use the full sign-up form", which starts at "Who are you signing up?". The check uses what the
form says about the person filling it in, never a record that shares their email. The database
refuses all of these (sign_up_volunteer, sign_up_group), with security tests. An adult can sign up a child of any age from
5 to 17, with or without a shift for themselves ("Only my child or children" skips the adult's own
shifts; a shift picked from a shared link goes to the first child instead); they're the contact,
confirm permission, can see, switch, and cancel the child's shifts with their own link, and get the
child's reminder (folded into the parent's own reminder when they volunteer the same day). At the
permission box the form says "We keep a record of this permanently, as proof of permission."

**The permission words (owner, 2026-12-01):** the form shows one of two versions, and the version
shown is saved word for word in each permission record. An adult signing up anyone under 18, or a
teen whose sign-up includes someone else under 18: "I'm the parent or legal guardian of each volunteer
under 18 in this sign-up, or I have their parent or guardian's permission to sign them up." A teen
signing up with no one else under 18 (alone, or with adults): "My parent or legal guardian has given
me permission to sign up." A teen who adds a friend under 18 sees the first version because it covers
each volunteer under 18, the friend included (the second says nothing about the friend). The attorney
can refine both (src/lib/group-signup.ts, consentWording).

The age is self-reported: someone who unticks "I'm under 18" is treated as an adult
(an honor system the owner accepted, 2026-12-01). Minors can join someone else's sign-up without a
permission record only when the event's team adds them (the walk-up desk, a spreadsheet import).

**A teen who uses a parent's email (20270212000000_privacy_live_fixes.sql):** volunteers are kept one
per email per event. When someone under 18 signs up with an email that someone else on the event
already uses (usually their parent), they get their own volunteer record with no email of its own;
the address is kept on it as contact_email, so their confirmation, reminders, and cancel links go
there, and their own age decides minimum-age shifts and spots held for adults. The other way round
(the teen first, then the parent signs up as an adult), the teen's address moves to contact_email and
the parent gets their own adult record. A teen signing up again who forgets to tick "I'm under 18"
(the name matches their under-18 record at that address) is refused with "Someone under 18 already
signed up with this email and a name like yours. If that's you, tap Change shifts or details, tick
“I'm under 18”, and confirm again. If not, use a different email." rather than made into an adult
record (a parent with the same first name and last initial as their teen uses another email).
Two sign-ups with the same email at the same moment wait for each other. A permission record is
written whenever the form says the person is under 18. Both records are volunteers of the event,
deleted 10 days after it like any other. Shared files, emergency notices, the booker's heads-up when
someone they added switches or cancels, and the organizer's list of who's bringing what all use the
address a teen's own record is reached at.

## Who can see it

Access is enforced by the database itself, not just by the app's screens, and every rule has an
automated test.

- **Families' and children's details (visitor days)** (20270206000000_visitor_adults.sql): the
  event's Hosts and Co-hosts while the details are kept. The door team sees families' names,
  children, phone numbers, and check-ins only from the day before the event through the event day
  (Volunteer Leads), or on the event day (Coordinators), in the event's time zone, and never email
  addresses (the email column isn't readable by signed-in people; Hosts and Co-hosts get addresses
  from a Host/Co-host-only function).
- **Visitor lists and the visitor check-in report (visitor days):** only the event's Hosts and
  Co-hosts can download the visitor list (one row per adult per child, for the school's own visitor
  system), the class list, or the report spreadsheet, or open the report. All are built on the
  server by Host/Co-host-only database functions. A names-free log records who downloaded or
  printed what, when, and how many rows; only Hosts and Co-hosts see it. So the next visitor list
  can show what changed, each adult keeps the name they had in the last download (the "Was"
  column), and adults a family removes after a download are kept by name only until the next
  download (parent_removed_adults, read only through the Host/Co-host function, deleted with
  everything else 30 days after the event). "Our school has a copy" records which Host or Co-host
  confirmed the school saved the report, and when (parent_report_copies, no family names).
- **"Send to the front office" (visitor days):** a yes or no on one adult, with no reason stored.
  Only Hosts and Co-hosts set or clear it, through a database function. Hosts, Co-hosts, and the
  door team at the door (in the window above) see it: the door shows a note asking that adult to
  go to the front office instead of the Check in button, and the database refuses to check them in.
  Hosts and Co-hosts can clear it at the door too ("Let Ben check in"); the door team can't.
- **Conference and meeting bookings, notes, and the number to call for phone calls:** only the teacher or organizer who set them up and the Hosts and Co-hosts on their account (20261228000000_reschedule_meetings.sql), who can reschedule or cancel a meeting, and anyone they choose to get booking emails. Meetings share the conference tables (20261222000000_meetings.sql), with no child.
- **Email notices** (20261230000000_notification_recipients.sql, Event settings → Notifications): the event's Hosts and Co-hosts (is_event_admin) choose who gets booking, registration, and volunteer sign-up emails: the account's Hosts, the event's Co-hosts and Volunteer Leads, and up to five other email addresses. These emails can include a child's name (a conference booking names the child; a volunteer summary names an under-18 volunteer by their name with the last name cut to its initial). When booking emails go to others, the family's privacy note and booking emails say their details go to the people the teacher chose to notify. The same setting can send a daily summary of volunteer sign-ups and cancellations (names and shifts) to the hosts, Volunteer Leads, or addresses they pick. A cancelled sign-up is kept for that summary (the volunteer's name, the shift, and when) in volunteer_dropped_shifts, which only the server can read, and deleted after 7 days. Cancelled items to bring are noted there the same way. A switched shift is noted the same way in volunteer_changes (20270102000000_group_signup.sql), also deleted after 7 days. Each person picks what their summary includes (new bookings, changes, cancellations) in volunteer_digest_prefs; they see only their own choices, and hosts see everyone's on their events.
- **Feedback** (feedback, 20270103000000_feedback.sql): what someone sends from the Feedback button, the page path (private links replaced by ":link"), their browser type, an optional screenshot (private storage), and, for signed-in people, their name, email, and account; others may give an email for a reply. Only platform admins can read it. The GitHub issue made from it (src/app/feedback-actions.ts) holds the message (its first 70 characters also in the title), the page, the kind of feedback, whether the sender was signed in and their role (Account Host or Co-host), their device and browser type ("iPhone · Safari"), and whether there's a screenshot, never a name, email, or the screenshot itself. A copy also goes to our team's email. The form asks people to leave out screens that show families' or children's details. The app's copy is deleted a year after it's sent, the screenshot file first (20270212000000_privacy_live_fixes.sql, src/lib/retention.ts); the GitHub issue and the team email are deleted by hand once we've dealt with them (owner decision 2026-12-01: say it honestly rather than automate it).
- **Requests from the pilot and pricing forms** (pilot_requests, pricing_requests): name, email address, group name, and what they asked about (the pilot form also takes an optional phone number and notes). Only platform admins read them. Deleted a year after they're sent; a pilot request that became an account stays with the account.
- **Requests from a sign-up offer page** (the /tmea page for TMEA 2027; pilot_requests with a campaign, 20270214000000_tmea_campaign.sql): name, email address, school, an optional phone number, the program(s) (band, choir, orchestra, other fine arts), the role (program director, booster lead, or other school staff), the package picked or "Not sure yet", whether they say they already have an account, when it was received and whether that was in time for the offer, the free-through date the page showed, and where the visit came from (like "Booth QR code"). No student information is asked for or kept. Written only by our server (submit_campaign_request), read only by platform admins, and deleted on the same schedule as pilot requests (a year after it's sent unless it became an account). A receipt email goes to the address given right away, and our team gets a summary email (names, emails, schools, programs, and roles) at most once an hour while the offer runs and once a day after. What someone types into the form is kept in that browser tab (sessionStorage) until it's sent or they tap "Start over"; a request that couldn't be sent (no connection) is kept on that device (localStorage, the form's own answers only) until it's sent or they tap "Start over", so closing the tab doesn't lose it. It's never sent to us before they send it.
- **Payments** (billing_orders, billing_payments, billing_profiles, billing_next, tax_certificates, teacher_rate_requests; 20270318000000_stripe_payments.sql, 20270320000000_stripe_orders.sql): off on the live site until the owner turns payments on. What was ordered and paid, the billing ZIP, the card's brand and last 4 digits (never the number: it's typed on Stripe's page), the payer's name and email address, a tax-exemption certificate (private storage), and a teacher's school name and school email. Certificates: the Account Host and platform admins only. Orders, the ZIP, and school emails: our server and platform admins only. Part 3 (20270321000000_stripe_self_serve.sql) adds why someone canceled, if they say (platform admins only), when an event was last published (no name), which payment emails went out, and private "Update card" links, good for 7 days and kept only as a hash: they open Stripe's page and show nothing about the account. Deleted with the account; a certificate file nothing uses is deleted after a day. **[attorney]** how long payment records must be kept after an account closes. Stripe joins the service providers below when payments go live.
- **The booster club overview PDF** (campaign-files, private storage): a file our team uploads for the offer page, with no personal details. Anyone can download it from the page's fixed address, which hands out a link that works for a minute.
- **Permission records for under-18 volunteers** (minor_consents, 20270102000000_group_signup.sql): when someone signs up a minor, the event's name, the booker's name and email, the minor's name with the last name cut to its initial, the time with its time zone, and the exact words they confirmed are kept permanently, as proof of permission, even after the account is closed (no link to the account; a trigger refuses every change or delete). Only the event's Hosts and Co-hosts, and its Volunteer Leads until 10 days after it (can_manage_volunteers), can read them. A minor's age is kept on their volunteer record to check shifts with a minimum age. **[attorney]** how long this record should be kept (owner decision 2026-11-29: say it plainly now, build the rule after).
- **Items to bring (20261231000000_items_to_bring.sql, 20270301000000_private_bring_list.sql):** the public sign-up page shows only how many of each item are still needed ("2 of 4 still needed", "Covered"), never who is bringing it or their note (owner decision II2, 2026-12-10; `20270301000000_private_bring_list.sql` removed the public list of first names and notes). The note box says "Only the event's organizers see this note." Their name, note, email, and phone are seen only by the event's hosts and Volunteer Leads. Item sign-ups are deleted with the volunteer, 10 days after the event.
- **Volunteers' phone numbers and email addresses:** Hosts, Co-hosts, and Volunteer Leads. Coordinators see them on
  event day only (station_roster; a teen's own record shows the address it's reached at, contact_email, under the
  same rule).
- **Someone signed up with no email of their own on the sign-up page** (a parent signing up their child; pass_reaches,
  volunteers.added_on_form, 20270212000000_privacy_live_fixes.sql): whoever signed them up sees, switches, and cancels
  that person's shifts with their own private link (the "Change or cancel" link in their confirmation, or the device
  that made the sign-up), and gets their reminder the day before. Someone added with their own email is reached only by
  their own link, and a teen with their own record at a parent's email has their own link too. People the event's team
  adds with someone (the walk-up desk, a spreadsheet import) are never reached through that person's link or inbox. A
  parent changing their child's shift gets no "your child switched" heads-up about their own change. The sign-up
  doesn't say why a shift doesn't fit someone already on the list (that would tell whoever typed their name about
  shifts they hold), and only the shifts a sign-up books join that device.
- **An organizer's volunteer history** (can_see_volunteer_history, 20270128000200_event_cohosts_fixes.sql): that
  organizer's Hosts and Co-hosts (the account's members), and the Co-hosts and Volunteer Leads of any of its events
  until 10 days after their event. Never other organizers. So a Co-host of one event sees only that event, plus the
  organizer's volunteer history, and only until 10 days after it.
- **Duplicated events (20270207000000_duplicate_event.sql):** duplicating an event never copies volunteers, families,
  children, bands, or bookings. It copies the event's setup, including the contact person for directors
  (event_director_contacts: name, phone, and email), maps and documents, and Coordinators. A Coordinator who isn't
  already on the account's team comes over as a held invitation and gets no access until they accept it.
  Dates typed into the copied text are replaced with "[new date]". The copy's record of where it came from
  (event_copies) keeps counts and ids only: no names, email addresses, or file names (summaries written before this
  rule are cleaned by the same database update). A removed Coordinator's address is kept only while Undo works (10
  minutes): it's cleared whenever that record is read and by the daily clean-up, so it's gone within a day at most, and
  their invitation's link keys aren't kept at all. Changing a copied Coordinator's email gives the invitation new link
  keys, so links in an email to the old address stop working. Invitations waiting to be emailed with a copy are seen
  only by the event's hosts (not Volunteer Leads).
  A copied Coordinator's name is shown only once they accept or when they're already on the account's team
  (otherwise their email address); a Co-host of only the copy sees names only for that event's team.
- **Organization page and "More ways to help" (20270210000000_org_page.sql):** off until the Account Host or a Co-host
  of every event turns it on, and never for teacher accounts or suspended or closed accounts. It lists only the
  account's published volunteer events and fairs that an organizer chose, while they still have open shifts or items
  (or say the day sign-up opens): each event's name, dates, place name, open spots, items still needed, and soonest
  open shift, plus the group's own "Help anytime" notes and links. It shows no volunteer, family, organizer, or team
  member's name, email address, or phone number, except the contact email the organizer typed for the page (the
  group's name can't be a team member's name). The page is read through one database function, and we ask search
  engines not to list it (a "noindex" header and tag; volunteer sign-up pages that show "More ways to help" ask the
  same). When a sign-up is closed, the page points people to that contact email, or to a reply-to
  address the organizer typed, never to the organizer's own sign-in email. Starting a new sign-up from that page or
  another sign-up page can fill in the person's name, email, and phone from a sign-up they made on the same device
  for the same group (their own, never people they added, and never another group's sign-up on a shared device);
  only the server reads it, the page shows the email masked and only the phone's last four digits, and the phone
  isn't offered once that event's 10 days are up. "Forget this device" removes it from the device. The quick confirm
  step books one adult only: without remembered details it asks "I'm 18 or older", and anyone under 18 uses the full
  form.
- **Sign-up counts:** each day we count how many volunteer sign-ups came from "More ways to help", the organization
  page (each with the quick confirm step counted on its own), or directly, per account. Only the day, account, source,
  and number are kept: no names, cookies, IP addresses, or anything stored on the person. The counts are an estimate
  (the source comes from the link, which anyone can edit). Only platform administrators see it.
- **Visiting directors:** see their own registration, never other schools' contact details.
- **The public:** sees only what the organizer publishes, such as the schedule. Families never
  see who else booked or registered.
- **Our staff:** a small number of our team (platform administrators) can see accounts to give
  support, and changes they make are logged (admin_log). They also read feedback and requests sent to us.

## Who else handles it

We don't promise where data is stored: cloud providers can move it, and we can't watch that (owner, 2026-12-18).

| Service provider | What it does | What it receives |
|---|---|---|
| Supabase | Database, sign-in, and file storage | Everything listed above |
| Vercel | Hosts the website and app, with short-term logs | Requests as they pass through; short-term server logs |
| Resend | Sends confirmation and reminder emails | Recipients' addresses and each email's content, which can include a child's name in that family's own confirmation, and in the teacher's booking notice (subjects never name the child) |
| Sentry | Tells us when something breaks. Email addresses, phone numbers, private links, form contents, and any records quoted in an error message are removed first | Technical error details. No user info, cookies, headers, or form contents are collected; email addresses and phone numbers are blanked everywhere; the row values a database error quotes ("Failing row contains (…)", and everything after "Key (", including the key's column list, which can hold brackets of its own) and a database error's details and hint are removed (scrubEvent, src/lib/sentry-options.ts, with a unit test). A name could still appear in other error text, so the page doesn't promise names are removed. |
| Cloudflare Turnstile | The "not a robot" check on public forms, using the visitor's IP address and browser signals | The visitor's IP address and browser signals, for that check only |
| GitHub | Tracks feedback we're working on. It gets what someone wrote, the page, the kind of device, and whether they were signed in, with their role, never their name, email address, or screenshot | The feedback issue described under "Who can see it" |
| Zoom | Only for organizers who connect their Zoom account: a separate meeting for each video booking | The organizer's name, the meeting's time, length, and settings; never a family's, child's, or guest's name or contact details. We keep an encrypted key, the Zoom account's email, and each meeting's link and passcode until 30 days after the meeting |
| Google Calendar and Meet | Only for organizers who connect their Google account: a private calendar event with its own Meet link for each video booking | The organizer's name, the meeting's time and length; never a family's, child's, or guest's name or contact details. We keep an encrypted key, the Google account's email, and each meeting's link until 30 days after the meeting |
| Google Maps Platform | Venue address search for organizers, with no personal information | The address text an organizer types |

The "What it does" column is word for word the website's page.

We don't use advertising, analytics, or tracking services. Our website counts its own visits, with no
names, cookies, or IP addresses (site_metrics: the day, page, source, and count).

## Cookies and IP addresses

- The only cookies keep people signed in (Supabase's sign-in cookies, and fc_next for where to go after
  signing in, 1 hour), remember whether a band director folded away their contest information
  (fc_contest_info), keep the try-it demo on our website working (fc_demo), and let a volunteer's phone
  remember the sign-ups they made for up to 6 months (the volunteer pass, 180 days). When someone taps
  "Book a 30-minute call" on their booth prize page, a cookie sent only to our booking page holds their prize page's
  key for up to 2 hours (booth_call), so their name and email address are filled in and the call adds their entries.
- Your browser also keeps a few small choices on your device, like a closed notice or a folded section
  (localStorage: closed notices, folded sections, the setup guide). Our visitor count keeps a note in
  that browser tab (sessionStorage) so a visit is only counted once, and a sign-up offer's request form (like /tmea)
  keeps what's typed in that tab until it's sent. If a request can't be sent (no connection), the form's own answers
  are kept on that device (localStorage, no sign-in or check tokens) until it's sent or the person taps "Start over".
  These notes aren't sent to us.
- Your IP address is used for the "not a robot" check (sent to Cloudflare), to stop the same form being sent over and over
  (feedback keeps only a scrambled fingerprint; the volunteer quick confirm step keeps it in memory),
  in sign-in security records (Supabase's sign-in audit log), and in short-term hosting logs (Vercel).
  It's never used for ads or tracking.

## How it's protected

- **Encryption:** "Encrypted while it's sent, and stored by our database provider with encryption at
  rest" (HTTPS everywhere; Supabase encrypts stored data).
  **[confirm]** the encryption standard in Supabase's current security documentation.
- **Database privacy rules** on every table, so one organizer can never read another's data, and
  signed-out visitors can't change anything. Checked in our own security review in October 2026
  (docs/SECURITY-REVIEW-2026-10.md: no critical, high, or medium issues in the database). It was our
  own review, not an outside firm's, so the page says "our own".
- **Private links** for families and volunteers use long random keys, not guessable numbers.
- **Files** (maps, packets) are stored privately and opened through links that expire after 60
  seconds (30 minutes on the volunteer badge print page, for a map printed on the back).
- **Abuse limits:** bot protection on public forms, and limits on how often links and
  invitations can be re-sent.
- **Pages can't be embedded** in other sites, and the app sends standard security headers.

## When it's deleted

Deletion runs automatically every day. Row for row the same as the website's page.

| Information | Deleted |
|---|---|
| Families' and children's details from visitor registration and check-in, including check-in times and front-office marks, and the visitor check-in report | 30 days after the event |
| Parent-teacher conference and meeting bookings | 30 days after the conference or meeting, or for weekly hours, 30 days after each meeting, and right away when it's canceled |
| Volunteers' details, including volunteers under 18: names, ages, email addresses, phone numbers, check-in times, and what they signed up to bring | 10 days after the event, or right away when they cancel everything they signed up for (once anyone they signed up has canceled too) |
| A record of the permission given for each volunteer under 18: the volunteer's name with the last name cut to its initial, the event, the name and email address of whoever signed them up, the date and time, and the exact words they confirmed | Kept permanently, as proof of permission |
| Only for organizers with volunteer tracking, and only for volunteers who signed up while it was on: adult volunteers' names, email addresses, and how many shifts they signed up for and checked in to (the organizer's volunteer history) | 2 years after their last event, or right away when the organizer removes them |
| Files shared with an event | 30 days after the event |
| Booth partners' contact details | 15 months after the event |
| Band and group directors' contact details, their accessibility and staging needs, and their meal note | 2 years after the event, so a contest can invite them back, or 30 days after it when the director chooses "Don't keep my details" |
| Feedback sent to us, including any screenshot | 1 year after it's sent. The copies in our issue tracker and team email are deleted by hand once we've dealt with them |
| Requests from our website's pilot sign-up and pricing forms, and from a sign-up offer page like /tmea | 1 year after they're sent. A request that became an account stays with the account |
| Records of the emails we sent | 14 to 180 days after sending, and sooner when the details they were about are deleted (unless the address has a sign-in account) |
| Organizer and team sign-in accounts and their sign-in history | 90 days after the organizer's account is closed |
| Directors' sign-in accounts | With their contact details (above), unless they also help run an event; 7 days after it's made when the director never confirmed their code; or when they ask |
| Totals without names for visitor days: how many families, adults, and children registered, how many adults checked in, and how many were sent to the front office | Kept with the event |
| A closed account and everything in it, except the permission records for volunteers under 18 | 90 days after it's closed |

Details behind the rows: conference bookings
follow `20261211000000_conference_weekly_hours.sql`. A volunteer who cancels their last shift or item is deleted with the cancel (20270309000000_cancel_deletes_volunteer.sql), unless someone they signed up is still signed up; an organizer releasing a no-show keeps the record until the 10-day clean-up. The cancel email is sent from details read before the delete, and the record of emails sent to that address is then removed unless another sign-up, registration, or booking still uses it. Emails waiting to be sent about sign-up changes (signup_change_emails) and room schedules (room_schedule_emails) are deleted with the details they're about, and sent ones after 7 days. Volunteers' shift totals are kept without names.
Band meal notes were added to the 2-year clean-up on 2026-11-29 (purge_band_directors in
20270212000000_privacy_live_fixes.sql, which also clears notes left on registrations cleared before).

Directors' sign-in accounts are deleted with their contact details, 2 years after the event or 30 days
after it if the director chose "Don't keep my details" (on the registration form, or later from the link in
their confirmation email). An account that also has an organizer or team role is kept. A registration
started with a code that was never confirmed is deleted after 7 days, with the account made for it if it was
never signed in to and has no other use (20270308000000_trust_signals.sql).

Every public sign-up page and confirmation email (2026-12-17) shows the event's own deletion date
("kept for 10 days after the event ends, then deleted on May 5, 2027"), and links to a short page, /your-info,
that sums up this table for the people signing up.

The Account Host can also delete an event at any time, which removes everything attached to it
right away. Permission records for volunteers under 18 are kept even then (the website says so too). Emails and calendar invites already sent (to families, volunteers, directors, and
conference teachers, whose invite names the child by first name and last initial and, for phone
calls, gives the number to call) stay in each
recipient's inbox and calendar. Copies an organizer prints, downloads, or copies out of the app, including visitor lists and the
visitor check-in report, are the school's own records, kept under the school's policies. Before a
visitor day's details are deleted, the daily job emails the Account Host and Co-hosts of every
event the morning after the event and a week before deletion, and Co-hosts of just that event
about a week after it (their access ends 10 days after), so the school can save the report. These
emails carry no family names, and they always go: they're records-safety emails, not one of the
notification choices in Email settings.

## Ownership and how we use it

- The school or organization owns the information. We act on their instructions.
- We use it only to run their events: sign-ups, confirmations, reminders, and check-in.
- We never sell it, never use it for advertising, and never send marketing to families,
  students, or volunteers.
- We don't build profiles of students or use student information to train AI models.
- Sponsors (an add-on we switch on per account, 20270201000000_sponsors.sql): organizers can thank their own sponsors
  on the main public page of a band contest, festival, or school fair, never on sign-up or registration pages,
  private links, or emails. We never sell or place sponsors. Logos are stored and served by us, links carry no
  tracking and aren't counted, and no family, student, or volunteer information is shared with sponsors.

## Requests and incidents

- **Access, correction, or deletion:** the school or organization can make changes in the app,
  or email product@fieldcommandevents.com and we'll do it. **[confirm]** the response time to
  promise.
- **Security incidents:** if student information is involved in a breach, we notify the
  district within the time its agreement requires (72 hours in the Texas agreement; **[confirm]**
  with the attorney) and work with them on notifying families.

---

# Part 2: Texas agreement (TX-NDPA) draft exhibits

Plan: sign the Texas Student Privacy Alliance's standard agreement when a district asks, so
districts can say yes quickly. **[confirm]** with the attorney the current version and its
exhibit letters; the outline below follows the national template.

## Exhibit A: Description of services

Field Command Events is a web application for planning and running school events. Organizers
(school staff, PTO and PTA leaders, and booster club volunteers) create events and share sign-up
links. Families, volunteers, and visiting directors sign up without an account. On event day,
the organizer's team checks people in on their own phones. Types of events: band contests;
choir, orchestra, theater, and academic festivals; volunteer events; school fairs and
fundraisers; family visitor days; and parent-teacher conference scheduling.

## Exhibit B: Schedule of data

Check marks show data the service can collect when a district uses the matching kind of event.

| Category | Element | Collected | Notes |
|---|---|---|---|
| Application technology metadata | IP addresses | ✓ | Passed to Cloudflare for bot checks on public forms; limits on repeated form sends; sign-in security records; short-term hosting logs |
| | Browser, device, cookies | ✓ | Cookies only to keep people signed in, remember a display setting, run the demo, fill in a call booked from a booth prize page (2 hours), and let a volunteer's phone remember the sign-ups they made (6 months); no tracking cookies |
| Application use statistics | Meta data on user interaction | | Not collected (no analytics) |
| Assessment | Any | | Not collected |
| Attendance | Student school attendance | | Not collected. Event door check-in times are recorded for adults, and deleted 30 days after the event. |
| Communications | Online communications | ✓ | Emails the service sends (confirmations, reminders, organizer announcements); a parent's optional note to a teacher |
| Conduct | Any | | Not collected |
| Demographics | Date of birth, gender, ethnicity, language, and the like | | Not collected |
| Enrollment | Grade level | ✓ | Visitor days only, entered by the parent |
| | Homeroom or teacher | ✓ | Visitor days only, entered by the parent |
| | Student school, enrollment, ID | | Not collected |
| Parent or guardian contact information | Name, email address, phone number | ✓ | Visitor days and conferences |
| Parent or guardian ID | Any | | Not collected (ID is checked in person at the door, not recorded) |
| Schedule | Student scheduled courses | | Not collected. Conference meeting times only. |
| Special indicator | Disability, health, special education, and the like | | Not collected. The optional boxes where health could come up (a band's accessibility or staging needs and meal note, and a parent's note to a teacher) ask people to leave health details out (Part 3). |
| Student contact information | Address, email address, phone number | ✓ | Under-18 volunteers only: their own email address and phone number, optional, when an adult signing them up adds them. Deleted 10 days after the event. No addresses. |
| Student identifiers | Local, state, or vendor IDs | | Not collected |
| Student in-app performance | Any | | Not collected |
| Student program membership | Band, choir, and other groups | | Group-level only (a band's name and headcounts); no individual students |
| Student name | First and last name | ✓ | Visitor days and conferences: full name. Under-18 volunteers: their name with the last name cut to its initial, so any names before the last name are kept (under 13, signed up only by an adult). |
| Student survey responses | Any | | Not collected |
| Student work | Any | | Not collected |
| Transcript | Any | | Not collected |
| Transportation | Bus routes and the like | | Not collected. Contests record how many buses and trucks a band brings. |
| Other | Conference outcome | ✓ | Whether a scheduled meeting took place (met or no-show), visible only to the teacher who set up the conference |

## Exhibit D: Directive for disposition of data

Default: data is disposed of automatically on the schedule in Part 1. On a district's written
request, or when the agreement ends, we delete all of that district's data from the live
database within **[confirm]** days and confirm in writing. Data in backups expires on the backup
provider's schedule (**[confirm]** Supabase backup retention for the current plan).

## Exhibit E: General offer of privacy terms

Recommended: after the first Texas district signs, sign Exhibit E so other Texas districts can
adopt the same terms without negotiating again.

## Exhibit F: Data security

**[confirm]** with the attorney which framework to name (the template offers several, such as
the NIST Cybersecurity Framework). Controls in place today are listed in Part 1, "How it's
protected." Supporting documents: docs/SECURITY-REVIEW-2026-10.md and
supabase/tests/security_test.sql.

## Subprocessors

Supabase, Vercel, Resend, Sentry, Cloudflare, GitHub (feedback issues, no names, email
addresses, or screenshots), and Google (Maps Platform, no personal information), as described in Part 1.

---

# Part 3: Before signing the first agreement

1. **Records with no automatic deletion yet.** These are about adults, not students, but a
   district may ask for deletion of everything:
   - admin activity log;
   - records of removed team members;
   - names on contest-day activity notes, which go when the event is deleted;
   - unused invitations;
   - Supabase's sign-in audit log.

   **Owner decision (October 2026): no "delete everything" tool for now.** A district's
   deletion request is handled by hand with the developer, case by case, until the
   implications are clear. Decide with the attorney how long Exhibit D should allow for that.
2. **No self-service account deletion.** Today an administrator closes accounts on request. This
   is acceptable if the agreement allows email requests.
3. **Free-text fields** (band "accessibility or staging needs" and meal note, and a parent's note to a
   teacher) could receive health or disability details. ✅ Each now asks people to leave
   students' names (bands) and health details out, and the meal note is cleared with directors'
   details after 2 years (2026-11-29).
4. **Email content at Resend.** Confirmation emails to a family can include their child's name.
   **[confirm]** how long Resend keeps email content, and shorten it if the setting allows.
5. **Service provider agreements.** Accept each provider's data processing agreement (Supabase,
   Vercel, Resend, Sentry, and Cloudflare publish them) and keep copies.
6. **Backups.** **[confirm]** the Supabase plan's backup retention, so Exhibit D states how long
   deleted data can remain in backups.
7. **Insurance.** Many districts ask for cyber liability insurance. **[confirm]** with the
   attorney or an insurance agent.
8. ✅ **Fixed:** visitor-day and conference deletion now counts days in the event's own time
   zone, like volunteers' (database update `20261201000000_retention_event_time_zone.sql`).
