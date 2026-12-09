# Project context

One page on what Field Command Events is and how it works today, for anyone (or any Claude chat or project) who
needs the current picture fast. **Updated with every pull request that changes what people see or do.** When this
page and an older note disagree, this page and the files it points to are right.

Last updated: 2026-12-06 (PR: My events redesign)

## What it is

- **Product:** Field Command Events (the name lives only in `src/lib/brand.ts`)
- **Tagline:** *Every detail organized. Every organizer supported.*
- **Who it's for:** schools first (band and choir directors, PTOs and booster clubs, teachers, principals, and
  districts), and also congregations, clubs, nonprofits, and community groups
- **The promise:** organizers have an account; everyone they invite (volunteers, parents, directors, families)
  joins from a link with no account and no ads. Real people answer support, with a reply within a day
- **Where:** Melissa, Texas. Website and app at fieldcommandevents.com
- **Stage:** a free pilot. Schools, PTOs, and booster clubs are free through June 30, 2027 (every package except
  Schedule Command); Schedule Command on its own, and other groups, through January 1, 2027; Free Teacher is always
  free (`docs/design-decisions/2026-12-02-pilot-dates.md`). Nobody can buy a plan in the app yet (Stripe is next;
  see `docs/ROADMAP.md`)

## Kinds of event

Each kind has its own setup steps, event-day screens, and public pages. Labels and blurbs: `src/lib/event-types.ts`.

| Kind (stored as) | What it does |
|---|---|
| Band contest (`band_contest`) | Director registration, performance order and finals (with a finalist reveal), contest-day check-in stops from parking to the gate, push the schedule back, a live order for spectators |
| Choir, orchestra, or group festival (`group_event`) | Groups register (performers, chaperones, buses, availability), rooms and a schedule builder with per-day order, door links for each room, Arrived / In / Done marks, families and directors follow each room live |
| Volunteers and sign-ups (`volunteer`) | Set up in steps, phone first (drawers and pinned bars sit on the phone keyboard with the main button in view, also with the phone on its side, and its Next goes through the boxes in order, to an empty box that's needed first; a laptop's Enter is unchanged): step 1 is the event details (saved as a draft from the first change, with times and place able to wait until publishing), with "What do you need help with?": two checkboxes, People to work jobs and shifts and Items to bring, nothing checked on a fresh event (a copy keeps its own), at least one needed to move on, and the steps following them (Details, Jobs and shifts, Coordinators, Items to bring, Publish; an items-only event is Details, Items to bring, Publish); unchecking a part hides its jobs or items ("hidden, not deleted", with Undo on a draft), and on a live event with sign-ups cancels them and emails each person ("You can't undo this", or "Close item sign-up instead"; shifts that have started and anyone checked in stay on the record and aren't emailed ("2 shifts, 4 people"), people with no email are named with their cell phone in the drawer and its list, and "Item sign-ups canceled" stays at the top until dismissed, still naming who to tell yourself; a change email that fails three times is flagged in the admin Activity log); then Jobs and shifts (paste a list of jobs, a guided "Add a job" flow for duties, shifts, and volunteers, add the same shifts to several jobs at once, change order, edit a shift with an explicit Save that warns when someone else changed it first, "Edit" beside a job's name on its page to fix a typo in place, and a "Job name" row with Change on Add a job's Check and save), Items to bring (never marked Optional; past-event picks, "Edit" beside each item's name to fix a typo in place, even after people signed up (they see the new name; nobody is emailed), a note per item whose https:// links can be tapped on the sign-up page and in the confirmation email; Next saves an open note or list name and adds items typed and not added; a published event's list has "← <event name>" and "Back to event"), optional Coordinators (pick someone on the team or invite someone new by email, "Also coordinates" for more jobs), and Publish (an items-only event needs one item; blocked, almost ready, and ready, sign-up opening when you publish or on a day and time you pick, the full day and time said on every page, badge, reminder, and settings ("Opens Mon, Apr 19 at 7:00 PM Central Time"), a copy's Coordinators to email, the button pinned in the bar), then a "Published" screen with the sign-up link to copy (a volunteer event's "Copy sign-up link" turns into "✓ Copied" for a few seconds, and if the phone or browser blocks copying, the whole link opens selected under the button with how to copy it); the published event page has a Jobs card and an Items card, each only when used ("Edit jobs and shifts", "Edit items to bring", "See who's bringing what" with a print sheet), a quiet "N items are hidden, not deleted · Show them again" line for an unchecked part, "Item sign-up is closed" with Reopen, and the Sign-up page row of Links to share ("Volunteers pick a shift or an item") with Close sign-up; items-only sign-up pages ask for the cell phone as optional; a published event's jobs stay on the same Jobs and shifts page with its sign-up badge and spots filled; public sign-up (phone first on a volunteer event, one step at a time with the main button pinned at the bottom and the phone's Back going back a step without losing picks: who you're signing up, "How would you like to help?" (Work a shift or Bring something, with what's picked so far), one list of jobs with no tabs (hours, open spots, "Needs people" when under half full, age limits such as "Ages 12 and up" or "Adults only (18+)" shown to everyone, a job someone can't take saying why, full jobs folded away), a job's own page with its shifts and items, your details, each added person's details and jobs ("Same shifts as you"), and Last step: check and confirm; the event page has one volunteer card with the open spots and items still needed, or "Volunteer sign-up opens …", closed, "You're signed up" with Go to My volunteering, or "Volunteer sign-up isn't open" with who to contact when the organizer switched it off; family members and under-18 helpers too; only an adult can sign up a volunteer under 13: someone under 18 who gives an age under 13 sees "A parent or guardian needs to sign you up" with the page's link to pass on, and nothing is saved; the form first asks "Who are you signing up?": Just me, Me and others, or Only my child or children, where a parent gives only their details as the contact, then each child and their shifts (a shift from a shared link goes to the first child), can see, switch, and cancel the child's shifts with their own link, and gets the child's reminder, and their email and done screen give each child's day, time, where to report, and calendar links; "Take a shift or bring something too" on that review adds the parent's own shift without starting over; the quick confirm step has "Signing up your child? Use the full sign-up form"; the permission box shows one of two versions, saved word for word: an adult's ("I'm the parent or legal guardian of each volunteer under 18 in this sign-up…") or a teen's alone ("My parent or legal guardian has given me permission to sign up."); a teen who adds someone under 18 gives that person's own email; people the team adds at the walk-up desk or by import never reach the booker's link or inbox; a teen who uses a parent's email gets their own record, reached at that email, and a returning teen who forgets "I'm under 18" is refused rather than made an adult record), an optional "Sign-up opens" day (sign-up opens by itself that day, in the event's time zone; until then the public sign-up page shows the shifts read-only with spots left and a calendar reminder, the pages say "Volunteer sign-up opens Mon, Jan 4", and the organizer can open it now), each job's More options page (where volunteers report, shown as "Report to:" once saved or checked, Adults only, and Adults needed per shift; it saves as you type on a draft, and on a live event with Save changes and an offer to email the volunteers about a new place, saying who signed up before a new age rule), a list's details on Items to bring (instructions, where to drop off, Adults only; an old list Coordinator shows with Remove), Who's signed up on a published job's page (phone numbers per the phone rule, an under-18's number being their adult's; on the desk's days it comes first with Check in; Release spot for an under-18 who signed up before an age rule, which emails them), Emails to you on the published event page (your own daily summary, on or off), Import volunteers from a spreadsheet (Under 18 required, or "No one in this file is under 18", parent or guardian columns, rows checked against age rules, "Download the rows to fix"; for now a second person on the same email, in the file or already signed up, is skipped with "Leo Park uses the same email as Dana Park. Add them one at a time for now"; the rest of the import cleanup is its own later piece), and "Report to:" and "Drop-off:" in one block (when, Where, Report to, what they do, Coordinator) on the sign-up page, the confirmation email and calendar invite, and My sign-ups; old links to the former job page land on the new pages (band contests and other kinds keep theirs); reminders, a check-in desk with walk-ups that works on a phone (Not here yet first, then a list of jobs, each saying "1 not here yet", "Starts 2:00 PM", "Everyone checked in so far · next shift 2:00 PM", "Everyone has checked in", or "Shifts are over, 4 of 5 checked in" with its open spots, a "Needs work" filter past five jobs, a job's shifts one tap away with "← All jobs" in place of the event link at the top and the phone's Back returning; the list beside the job on a computer; search across every job with a count, Clear search, and Need help now when no one matches; one job opens straight on its shifts), volunteer badges |
| Visitor registration and check-in (`school_visit`) | Parents register each child, teacher, and grade, with first and last name boxes for each adult; photo ID reminder; door check-in, each adult separately. Hosts and Co-hosts check names the app split (choosing from the likely splits; particles like van and de la stay with the last name), download a visitor list for the school's visitor system (one row per adult per child; new, corrected with the old name, and removed since the last download) and a class list, can mark an adult "Send to the front office" (the door shows an amber note instead of Check in; Hosts and Co-hosts can undo it there), and print or download the visitor check-in report, final after the event, then confirm "Our school has a copy" (undo until the deletion date). Volunteer Leads see families only from the day before through the event day (Coordinators on event day), never email addresses. Emails remind Hosts to save the report (morning after; Co-hosts of one event by day 7; a week before deletion). Families' and children's details and the report kept for 30 days after the event and deleted the next day (one date everywhere); names-free totals kept and shown on Parent Registration and the report afterward |
| School fair or fundraiser (`fair`) | Booths and partners by zone, partner check-in, a public "What's at the event" page, volunteer shifts with Coordinators (with the same optional "Sign-up opens" day, before fair day) |
| Parent-teacher conferences (`conference`) | Families book, change, or cancel a time; reminders; the teacher's meetings page. Free for teachers. Set up phone first in steps (Details, Meeting times, Where you'll meet, More options for weekly hours, Publish) with the volunteer step bar; once published or booked, the same step pages with Save in place of the old tabbed setup page |
| Meetings (`meeting`) | Advisers, counselors, coaches, and club officers set their hours (one day or every week); anyone with the link books |

Every kind set up in steps follows `docs/event-setup-pattern.md` (one step bar, the same step pages, saving,
publishing, and words).

Volunteers can be added to band contests and festivals too (the "Jobs and shifts" or "Volunteers" area).

**Duplicate event** (every kind with jobs; the Account Host and Co-hosts of every event): a new draft on new dates
from New event ("Start from one of your events"), Event settings, Publishing and more, or a quiet Duplicate link on My events'
Past events. Meetings and visitor events can't be duplicated. Details, jobs, shifts,
items to bring, maps and documents, and contest or festival registration setup come over, every date moved by the
same number of days; never volunteers, bands, groups, or anyone's details. Every screen counts what comes over the same
way ("2 Coordinators (1 asked again)", "1 map or document"). A contest close to its day is warned before copying by
the two-week rule (registration should close two weeks before contest day), the same rule Band registration's deadline
box names. Dates typed into copied text (descriptions, job names, locations, and instructions, shifts, items to bring,
map and document names, information for directors, meal details and options, the contact for directors, rooms, zones)
are left as "[new date]"; grades, scores, times, links, numbers after "ages", "size", "table", "room", or "#", and a
piece called "March" after a grade or a count stay. Each box holding one has an amber border with its note under it. Each place is counted under the page where it's fixed
(map and document names under Maps and documents), with a ◆ on each Jobs and shifts tab that has one; the publish card
lists every place once, each step's Next goes to the next place, and publishing waits until none is left (checked in
the database too). Text that "[new date]" would push past its limit comes over whole and is listed to change by hand (its box always
shows, a job's Location included).
Copied steps say "Copied: check it" until opened. Coordinators come over as invitations in Team setup's Pending list,
emailed when the organizer publishes (checked in the publish window, which every Publish button on a never-published
copy opens) or with "Send invitation now" ("Not emailed yet · sent when you publish" waits with a neutral clock);
after publishing, the banner says only what happened to the event, and the amber card below Links to share names anyone
not emailed and lets the organizer send, change the email of, or remove each one ("Ana Silva removed. Undo", also at the top of Team
setup's Coordinators tab). Changing an email gives the invitation new link keys, so the old email's links stop working. People already
on the team who led a job are put straight on it. Drafts made by duplicating say "Copied from [event]" on My events
until published. Every event has a Description box on Details. Decisions: `docs/design-decisions/2026-11-20-duplicate-event.md`

**Organization page (organizer side):** one public page per account for its volunteer events and fairs, plus "Help
anytime" ways to help. Off until turned on from Account or the header's Organization page link. Only the Account Host and
Co-hosts of every event can open it: turning on asks for the group's name (a person's name is refused), a contact
email, and which events show (nothing ticked to start; new events created after that start on); the preview is the
real page (its parts, the group's color and logo, only the ticked events that would show today) with "Turn on page"
inside. While on: Copy link and Preview, the name and contact each saved when you leave the box, a "Show on
organization page" switch per event with why any event isn't listed (locked ones look locked), "1 new event to review"
for events a Co-host of one event made (the count shows on the header's Organization page link, with a red dot on ☰ when that link is inside the menu, and first on the Account card, with a Review link), Help anytime
(title, note, link made secure without tracking parts, end date, "Take off the page now" with Undo, ended ones kept to
show again, Remove with Undo), and Turn off. Someone who runs more than one account gets one card per account, each
naming its group, and the page picks the account (?org=). Each event's switch is also in Event settings, Publishing and more, and on the Publish step (read-only for
a Co-host of one event, with who to ask). Decisions: `docs/design-decisions/2026-11-20-organization-page.md`

**Organization page (public side):** `/o/[address]` shows the group's name and logo on its color, "Coming up" by month
(only months with events; the first two open, later ones folded rows that open when tapped), each row with a date tile,
the kind ("Volunteer event", "Fair or fundraiser", "Items to bring"), when and where, open spots, and one button; "Today"
and "Volunteer sign-up opens Mon, Jan 4" where true, "Happening now" in place of the button when its shifts are under way,
and "You're signed up · See your shift" on events this device holds; then Help anytime ("Open on amazon.com", new tab)
and the contact. Not listed by search engines (a noindex header; sign-up pages showing "More ways to help" ask the same);
when off, "This page isn't available" (404). On each volunteer sign-up page, while the page
is on: "Can't make this one? More ways to help from [Org]" (up to 3, soonest first, Help anytime filling a spare slot)
below the form, right under the note when every shift is full or sign-up is closed (shifts read-only behind "See the
shifts"), and "More from [Org]" after signing up; shifts already under way are left out. Tapping a shift there opens a
confirm step: details this device remembers for that group (email masked, phone shown as "Phone ending 0142"), or only
the missing fields plus a required "I'm 18 or older" with "Under 18? Use the full sign-up form", one Confirm button,
"Forget this device" under the privacy note (it asks first), and "just filled up. Nothing was saved." with the nearest
open shift if it filled. The full form from these links says "Signing up as…" and uses the remembered phone. Every
public event and organization page has one footer line: the product name and tagline

**My events** (`/dashboard`, phone first; spec `docs/design-specs/2026-12-06-my-events.md`, decisions
`docs/design-decisions/2026-12-06-my-events.md`): one list of every event the person is part of, in any role, each
event once. Sections in order, each shown only when it has something: **Today** (every event on today, any role, with
one big button for the day: "Check in volunteers", "See who's checked in" with a Coordinator's own jobs counted live
for every shift under way, "See your day" for directors; "x of y checked in" with "Updated 1:35 PM" under it, reloading
every minute and when the page comes back to the front, "Day 3 of 5", "◆ 8 shifts short of people right now"; another
account's event says whose it is, "for Lakeview Band Boosters"; ones already over drop below with a thin border as "See
who came", to the kind's own day screen), else **Coming up** (up to 3 events in the next 7 days,
"See open shifts" or "Share sign-up link"), **Where you left off** (the draft you saved last, within 14 days),
**Drafts** ("Step 2 of 3: Jobs and shifts", a ◆ line saying what's missing such as "No registration deadline yet", and
one Next link, "Ready: Review and publish"; a copy still on last time's date shows only "Still has last time's date"), **Published** (a neutral sign-up or registration badge and the fill bar), **Helping with**, **Your
groups** (directors; "Times not posted yet", kept until 10 days after each contest), and **Past events** (folded to
start, its numbers load when it's opened; a quiet Duplicate link; past rows say "No bands registered", never "yet").
Every number is counted in the database, so big accounts' totals stay right past 1,000 rows. Drafts, Published, Helping with,
and Past fold with Hide and Show (remembered on this device; with one section, no folding) and show one line folded.
Helpers and directors get "Run your own event" with "Not now" (folds for 30 days). A brand-new account sees the kinds
of event to start instead of New event. Loading shows placeholder rows ("Still loading. The signal may be weak." with
Try again after 8 seconds); offline says "Offline · numbers are from 1:35 PM" (announced to screen readers), links that need a connection turn to
plain text, and check-in waits ("Check-in opens when you're back online").

**My team** (phone first, 2026-12-07, PR pending): one Invite button for every role the person may invite (the
Account Host: co-host of every event or one event, Volunteer Lead, Coordinator; others fewer), kept when the team is
full (its drawer says why and lists open invitations). The license count is one line with an ⓘ and a bar that turns
amber when full; a full or over-the-limit team gets one calm note with "What you can do" (opens by itself on a device's
first visit after the package ended). "Needs you" lists jobs left without a Coordinator and expired invitations. Hosts,
then Event teams (cards that fold; big teams open the two soonest, with Find someone at 15+, which searches Past events too), Past events, and Removed
or left recently. People, invitations, Remove, Leave, and every confirm open in one drawer (bottom on phones, side from
820 px). Remove lists each of the person's events as a checkbox (the one you came from checked); afterwards the drawer
says what was removed with Undo for 10 minutes. A Coordinator or Volunteer Lead can also be removed during the 10 days
after their event (Past events), which ends their access right away. Closing a half-filled invitation asks "Discard
this invitation?" in the drawer. Volunteer Leads, co-hosts of one event, and Coordinators see their events (up to 10
days after) with who to ask and "Leave this event…"; leaving says plainly whether they could be invited back.

**Organizer header** (every dashboard page): one row at every width. Links in order of need, as the width allows: My
events (always), Volunteer tracking (from 640 px), Organization page with "1 event to review" (from 768 px, Account Host and
Co-hosts of every event), then My team, My volunteering, Account, and Sign out (from 1024 px, no ☰). Anything that
doesn't fit is in ☰ (with Send feedback); a red dot on ☰ when the review count is inside it. The page you're on is
underlined and marked for screen readers

## Add-ons and packages

- **Packages** (names and prices are set on the admin Packages page, so check the app for current ones): Free,
  Free Teacher, Volunteer Command, Event Command, Schedule Command, and District Command, plus one-time event
  passes. Each package says which kinds of event it includes, its licenses (each person who signs in to help run
  events uses one; volunteers, families, spectators, and visiting directors never need one: "licenses" replaced
  "team spots" everywhere, 2026-12-04), and whether Volunteer tracking is in it. Packages have yearly and monthly
  prices: yearly is one payment that never renews; monthly renews each month until canceled (the owner invoices
  monthly by hand until Stripe monthly is ready, a must-have before August 1, 2027).
  An account gets meetings only if its package includes them.
  When a paid package, pilot, trial, or free period (such as TMEA 2027) ends, the account is on Free for everything:
  publishing and the team (2026-12-06). Everyone on the team and every invitation already sent keep their access, and
  nobody new joins (no co-host, Volunteer Lead, Coordinator, or invitation) until the team is within Free's licenses.
  The Account page shows "Your package: Free", one quiet line about what ended, "Licenses: 6 in use, and the Free package
  includes 2", and a note linking to My team when over; My team, event team setup, and adding a Coordinator from a job
  say the same in one calm blue note, with the way forward (a package with more licenses first, then the exact number
  to remove) and a warning that a removed Volunteer Lead or Coordinator can't be added back on Free.
- **Pricing page, admin side** (admin Packages page): a site-level "Pricing page: Hidden / Live" switch with
  "Preview the page" (going live confirms and lists what changes across the site; it can't go live with no package
  card); per package "Show on website", "Best for" (blank means the page writes one), and one "Recommended"; "Show
  on website" per pass (a pass Free already includes shows "Not used on the page" instead); an editable "Weekly
  hours" row. Website switches save at once with Undo. Passes are named by
  kind of event ("Band contest pass") everywhere in admin. Requests from the page's buttons are listed at
  /admin/pricing-requests (count in the admin menu) to mark handled, each showing everything asked about (a request
  can hold two passes, or a package and a pass), the account's current package, what the package asked about
  leaves out, and "Not the Account Host" when someone else on the team sent it; the owner applies the package from the
  account's page and sends the invoice by hand (net 30, starts when sent). Decisions:
  `docs/design-decisions/2026-11-22-pricing-page.md`
- **Pricing page, public side** (/pricing, only once switched on; admins preview it at /pricing/preview, in the
  words for after the pilot unless they ask for today's or another period still to come): "Packages and prices" with "What are you running?" (tick
  the kinds you run; the packages that include them are marked and named, with cheaper package-and-pass choices and
  "Lowest price that includes what you picked" for a package, or "Lowest price for one of each" ("for one band
  contest" when one kind is picked) when passes are used, with "for one event" on every pass, yearly and one-time
  prices kept apart, a reason line and "Ask about [package] and a pass" on a dearer option, and under pass options
  what a pass doesn't change, from the package data ("Your licenses stay at 2. Volunteer Leads need
  Volunteer Command or above."); picks stay in the address;
  "Running just one event? Passes start at …" under the choice; on phones the matching cards move to the top), a card per package
  (yearly and monthly prices, "Save $X a year", the classroom teacher rate with "Who qualifies", Best for, which kinds it covers, Includes,
  Recommended with a reason, and "Ask about [package]"), Every package includes, Free options, passes ("Get a
  [kind] pass", works with Free), a compare table (two packages side by side on phones), Sponsors, and questions.
  The buttons lead to a short request form (/pricing/ask; signed-in people aren't asked their name, email, or group
  again; "You're asking about: …" names every pass in a two-pass request; an Account Host is warned when a package
  leaves out kinds they have now, and on a group's account the teacher rate is a separate account) or, for someone on a team who isn't the Account Host, "Ask your Account Host", which emails them (an
  optional note, once a day per package). Only admins can read package prices before they're shown. While the
  page is live, "Prices" shows in the marketing pages' header, menu, footer, and sitemap, the home page's pilot
  pricing lines and cost answer point to it (from the page's data), and a kind's page with a shown pass says what
  it costs. The pilot words follow two dates: through January 1, 2027 every page says "Free for schools, PTOs, and
  booster clubs through June 30, 2027" and, on a line of its own, that other groups, and anyone who only needs
  meeting scheduling, are free through January 1, 2027 (only the pricing page names Schedule Command); the meetings
  page leads with its own date. From January 2 the school line stays with "Join the pilot", other groups are pointed
  to the packages (linked while the page is live) or told to send the form for prices, the home page adds "Were you
  in the pilot as another group?", the pricing page says schools, PTOs, and booster clubs can still join on every
  package but Schedule Command, and the meetings page says meeting scheduling is a paid package now, with "Get
  started". The conferences page says "Start free" and "Free for classroom teachers" in every period. Pages promise
  "we'll email you before your free period ends": the daily job emails each account's Account Host 14 days before
  its free pilot or trial ends (not Free Teacher, and not sign-up offer accounts, which get the offer's own
  reminder), once per date; its wording is on the admin Emails page. After June 30, 2027 every page does, whether or not the page is live; once
  it's also live, every "Get started" (and "Start free" on conferences) opens the pricing request form, and while
  it's hidden the page's own form stays, called a "Get started request" in the owner's email and admin lists. The
  admin preview can show the words for each period still to come
- **Sign-up offers: the /tmea page for TMEA 2027** (not in the main menu; kept out of search while the offer runs;
  booth QR code `/tmea?source=booth`): "Events without the clipboards" for fine arts programs and booster clubs, with
  the offer on the first phone screen ("Request your account by February 20, 2027, and use your package free through
  July 31, 2027", one "Request your free account" button, and what happens after July 31: Free, from Free's own
  data), "Find us at booth [number]" through the convention's last day, the packages in the offer (yearly and monthly
  prices, "Save $X a year", "Pay yearly and save X%" only when true for every card, licenses, "Choose [package]"),
  Sponsors with the sponsor promise, "Book a 15-minute call" and the booster club overview PDF (each gone until set),
  and a closing band. Requests count from the day the page went live through 11:59 PM Central on February 20, by the
  server's clock; after that the page shows a calm ended line and "Request an account". Links to /pricing follow its
  switch. The request form (/tmea/request) asks name, email, school, optional phone, program(s), role (Program
  director, Booster lead, or Other school staff), package or "Not sure yet", and "I already have an account" (existing accounts get the
  same date); it keeps what's typed in the tab until sent ("Start over"), keeps a request that couldn't go out on the
  device until it's sent ("Your request hasn't been sent yet"), sends it when the connection returns after a fresh
  bot check, shows the problems at the top ("Fix the 5 answers marked below"), and has sending, no connection,
  couldn't send, and double-tap states; on the live site without bot-check keys it says "Requests are paused for a
  moment" and sends nothing; the sent page says "in time for the offer" and "if the offer applies", and a receipt
  email goes out right away. Admin, People and accounts, "Sign-up offers": what the page shows today, previews for
  before, during, and after, settings (offer's last day, free-through date that only moves later, packages in the
  offer, convention dates and city, booth number, call link), the PDF upload, the booth QR code (copy, download), counts
  (page visits, booth scans, requests, waiting, invited, set up), and a change log. Pipeline and Accounts have a
  "TMEA 2027" label and filter; requests show "Already has an account" (email on a team) and "School has an account" (cleaned names,
  booster leads match every program, the same email is one card), a role filter, "Give the offer / Don't give the
  offer" with a "Gets the offer" or "No offer" badge and "Change", "Give [account] the offer" (moves it to the package
  picked, which the admin chooses when it's "Not sure yet"), "Add as a co-host on [account]", and ready-made notes; the invite panel is filled in from the
  request (package, Competition Command included, the date it was shown, phone) and can start someone on Free with no
  free period; the campaign goes request → invitation → account. The owner gets a digest of new requests, grouped by role: hourly
  during the offer window when there are new ones, daily otherwise, never one email per request. The booth QR code
  is always built from the live address (a test copy says to download it from the live site). Admin shows offer
  accounts as "TMEA 2027 (free)", and pilot banners skip them. Accounts from the offer see "Free through July 31, 2027, from the TMEA 2027 offer" and what
  Free includes, calm in July and August, and get one reminder on June 1; once it ends, the Account page shows "Your
  package: Free" with Free's contents and "Want Event Command back?". A new offer (another convention) still needs code:
  a page route like /tmea and its row in the database. Decisions:
  `docs/design-decisions/2026-12-04-tmea-page.md`
- **Sponsors add-on** (an admin switches it on per account): band contests, festivals, and fairs thank their own
  sponsors on the main public event page only (a "Presented by" line, a thank-you section by level, and one line on
  the day). Never on sign-up, registration, or director pages, or in emails. Decisions:
  `docs/design-decisions/2026-11-12-sponsors.md`

## People and permissions

In the app the permission names stay **Host**, **Co-host**, and **Account Host**; the website calls the person the
"organizer".

- **Account Host:** owns the account; the only one who can delete events or manage co-hosts
- **Co-host:** of every event, or of just one event (sees only that one)
- **Volunteer Lead:** runs an event's volunteers (sign-ups, shifts, check-in, badges, and maps for the badges)
- **Section Lead** and **Station Coordinator:** run part of the day (their section's roster, or their station)
- **Directors** (band contests and festivals), **volunteers**, **parents and families:** join from links, no
  account needed (directors can save their details)
- **Field Command admins:** the admin dashboard (pilot pipeline, accounts, packages, emails) and demo mode. Inviting a
  host, or changing an account's plan, suggests the last free day for the package (Schedule Command: January 1,
  2027; Free Teacher: no end date, with no pilot status to pick; every other package: June 30, 2027, which is for
  schools, PTOs, and booster clubs, so the admin sets January 1, 2027 for other groups); the admin can change it.
  The hint follows the calendar, and a date already past is never filled in (the admin picks a trial or a package)

## Demo mode (admins)

An admin can view any event in each of its roles (Host, Volunteer Lead, Coordinator, Volunteer, Parent, a band or
group director, or a teacher and families for conferences), from Event settings, then More. The first time, the
event fills with made-up sample data for its kind:

- Every kind except conferences and meetings: three jobs with shifts and a dozen volunteers
- Band contests: six bands. Festivals: five groups and three rooms
- Fairs: eight booths across four zones
- School visits: 400 families (one to three children each, 14 teachers from Pre-K to 5th grade); one is the
  owner's own name, for demoing a license check at the door
- Conferences and meetings: about two of every three times booked
- Band contests, festivals, and fairs with the Sponsors add-on: nine sponsors with logos at four levels

Sample people are never emailed, and "Back to me" or "Remove demo people" takes it all back off.

## How we work

- **House rules for building:** `CLAUDE.md` (and `AGENTS.md`)
- **Words:** `docs/brand-voice.md` (no exclamation points, the Oxford comma, "organizer" for the role)
- **Design:** mock-ups, then the design review panel, then the owner's decisions, then building
  (`.claude/skills/design-review`). Decisions are logged in `docs/design-decisions/`; repeat findings in
  `docs/design-lessons.md`; the look in `docs/DESIGN.md`
- **Privacy:** rules live in the database and every rule has a security test (`supabase/tests/security_test.sql`).
  Deletion schedule and the district packet: `docs/DATA-PRIVACY.md`, row for row the same as the website's Data privacy
  page (`/student-data-privacy`). Feedback is deleted a year after it's sent (screenshots too; the issue-tracker and team-email copies by hand); a band's meal note goes
  with the directors' details after 2 years; Sentry alerts drop the row values a database error quotes
- **Shipping:** each change is a pull request. After merging, the owner runs any new database update (a file in
  `supabase/migrations/`) in the Supabase SQL Editor (`docs/SETUP-GUIDE.md`)
- **Stack:** Next.js on Vercel, Supabase (database, sign-in, and file storage), Resend for email, Sentry for error
  alerts, Cloudflare Turnstile on public forms

## Recent changes (newest first)

Keep the last ten or so; older ones are in git history and `docs/design-decisions/`.

- 2026-12-10 (branch claude/mobile-redesign, PR pending): Spacing standard SP1 applied to the organizer pages of a volunteer event: the event page, the setup steps (details, jobs and shifts, more options, items, coordinators, publish, and just published), Event settings, the check-in desk, the Coordinator view, and announcements. Same gaps as the sign-up pages: 16 px under the header on phones, 12 px between blocks, 24 px between sections, one padding per card, and 44 px tap areas on inline links. About 270 px less scrolling on the event page at phone width and 40 to 90 px on the others (`docs/design-reviews/2026-12-10-volunteer-host-spacing/`). The "← My events" and "← Back to …" links on these pages are now 44 px tall, so they're easier to tap. Other event kinds, wording, sizes, order, and behavior unchanged
- 2026-12-09 (branch claude/mobile-redesign, PR pending): Spacing standard SP1 (`docs/design-specs/2026-12-09-spacing-standard.md`) applied to the volunteer sign-up pages, the public volunteer card, and My volunteering: tighter, consistent gaps from the header to the first question, between sections, and above the pinned bar (now measured, not a fixed 144 px); links inside sentences stay inline with a 44 px tap area; "What you're bringing" no longer has double padding. Wording, sizes, and behavior unchanged.
- 2026-12-09 (branch claude/mobile-redesign, PR pending): Volunteer sign-up redesigned phone first, as approved (spec `docs/design-specs/2026-12-09-volunteer-signup.md`, decisions VS1–VS11). The sign-up sheet steps through who, how you'd like to help, one job list (no job tabs), a job's page, details, and review, each step its own Back; picks stay in the form until Confirm. Jobs show "Needs people" when under half full and their age limits to everyone. The event page shows one volunteer card with open spots, and "Volunteer sign-up isn't open" when the organizer switched it off. The done screen gives one block per person with 44 px calendar buttons. My volunteering cards get 44 px Call, Text, Email, Google, and Apple / Outlook buttons, a "Today" day heading, Directions, "Cancel your Concessions shift?" with the time and "Cancel shift" / "Keep my shift", and "Keep this time" under Switch. Same questions, rules, saves, and emails as before; no database update
- 2026-12-09 (PR pending): Conference setup, phone first (spec 2026-12-08, owner CS1–CS4). Parent-teacher conferences use the volunteer step bar with each step's save status beside its name. Conference details: name, time zone, and "Families give their child's name". Meeting times: schedule rows, Time between meetings as buttons, breaks as rows with Edit and a drawer, and the times families can book in their own card. Where you'll meet: In person, Video, and Phone call sections, each problem under its box, and the room from the last conference marked "From Winter conferences". Publish: the first thing missing, "One conference at a time", or the booking page with its contact email and "Publish and open booking" in the pinned bar; right after publishing, the copy link, QR code, Your meetings, and links to each step. A published conference (or one with families booked) opens the same step pages with "Save changes" and today's left-out choices, instead of the tabbed setup page. Words: "check" (not "tick") and "package" for conferences. Saves, rules, and emails are unchanged. Meetings keep their old setup. Database update `20270228000000_package_publish_message.sql`: the one-at-a-time message says "package" for every kind
- 2026-12-08 (PR pending): My team built-check fixes. Removing someone shows "Colin Reyes removed" with Undo in the same drawer; Remove has a checkbox per event; a Coordinator or Volunteer Lead can be removed during the 10 days after their event (Past events), ending their access right away; closing a half-typed invitation asks "Discard this invitation?"; a second Resend within 30 seconds sends nothing and says "Sent a moment ago"; an email that didn't go out is titled "Email didn't go out"; "remove 4 more to make room for someone new"; "license" throughout; a confirm's back link sits above its title; the event's team page is called "Team setup" everywhere. Re-check fixes: Undo puts a co-host of one event back on that event only (not every event); search finds people on Past events too; after Done, "Colin Reyes removed · Undo" sits where their row was; Send with something missing moves to it and says "Choose an event to send this invitation"; Undo names who was told ("We've let Colin and Lena Okafor know Colin is back"); the license line is one line ("35 licenses in use · Event Command package", "3 of 5 licenses · Volunteer Command package"); a long drawer title on a phone on its side wraps instead of ending in "…". Database update `20270227000000_my_team.sql` (renamed from 20270225 to run after More options; not yet merged)
- 2026-12-08 (PR pending): The volunteer check-in desk works on a phone. The job tabs are gone: on a phone, Overview shows Not here yet first, then "Jobs · 6", one row per job saying what to act on ("1 not here yet", "Starts 2:00 PM", "Everyone checked in so far · next shift 2:00 PM", "Everyone has checked in", "Shifts are over, 4 of 5 checked in") and its open spots, with a "Needs work" filter when there are more than five jobs. Tapping a job shows its shifts, and the link at the top of the page becomes "← All jobs" (otherwise "← Maple Street Fall Festival", like the other volunteer pages); the phone's Back goes back to all jobs. On a computer the jobs list sits beside the chosen job, "All jobs" first. The intro is one line with an ⓘ for walk-ups. Search says how many match across every job, keeps Check in and Here in one place on every row, shows each shift's state ("Now", "Ended", "Starts 11:00 AM"), and with no match offers Clear search and the Need help now rows. One job opens straight on its shifts (owner CD1–CD5)
- 2026-12-08 (PR pending): Ended shifts fold to one line on the check-in desk and Who's signed up ("9:00 – 10:00 AM · Ended · 4 of 4 checked in"; tap to open, Hide to fold again); the desk's search still finds people in them. On event day, Who's signed up has "Find someone by name or phone", which opens the desk with its search box ready (only for people who can use the desk) (owner BC7)
- 2026-12-08 (PR pending): More options, built-check fixes. Phone numbers on the check-in desk, a Coordinator's station panel, the old job page, and Who's signed up never show an under-18's own number: the adult's, labeled ("Grace Lin, parent or guardian: (555) 201-0457"). After a save that offers an email (a new place, list details, What they do), the bar or a line says "Saved · Emailing 6 volunteers about the change" or "Saved · No one was emailed"; the offer shows only on a published event and counts email addresses. Release spot names who gets the email, says what happened ("Spot released · Grace Lin was emailed"), and works only on a published event. Published Items to bring shows "3 items · 7 of 9 signed up", "Item | Signed up" with "3 of 4", and See who's bringing what. "Coordinator:" in emails, invites, and My sign-ups for volunteer events only; other kinds keep "Lead:" and "Your lead:". A copied event keeps a checked place unless it holds "[new date]". "Event day · Today" badge, "✓ 1 of 1 adult here", "Who sees phone numbers ⓘ", "1 spot left" on the sign-up page, Emails to you as a card, the age messages naming the job and time. Import stopgap: a second person on the same email is skipped, not merged; the rest of the import cleanup is split out (owner BC5). Same database update `20270226000000_volunteer_more_options.sql`
- 2026-12-08 (PR pending): Volunteer events: More options. Each job has a More options page (Where volunteers report, Adults only, Adults needed per shift), reached from its job page; a list's details (instructions, drop-off, Adults only) are on Items to bring; a published job's page has Who's signed up (Check in on the desk's days, Release spot); the published event page has Emails to you (your daily summary); Jobs and shifts has Import volunteers from a spreadsheet. Volunteers see "Report to:" and "Drop-off:" on the sign-up page, in their email, and on My sign-ups, in one order. A place saved before this update stays out of sight until the organizer checks it ("◆ Check this place"). Old job-page links redirect for volunteer events only; band contests are unchanged. Database update `20270226000000_volunteer_more_options.sql`
- 2026-12-08 (PR 389): Volunteer fixes. An "Edit" link beside each item's name on Items to bring and beside a job's name on its page fixes a typo right there (Save, Cancel; "✓ Renamed from …"); the same name twice on a list, or two jobs with one name, is refused ("Already on this list" / "Use a different name"). On a list people already signed up for, it says "The 3 volunteers who signed up see the new name. Nobody is emailed"; reminders and the sign-up page show the new name. Next, the phone's Back, and the other ways out save an open name, or stay with "Fix the name first"; on a published event, leaving asks "Save the new name?" (Save name, Don't save, Keep editing). Job names can be renamed up to 120 characters, the same as adding. Add a job's Check and save has a Job name row. The "What they do" drawer changes only what they do. Volunteer events only: the copy buttons ("Copy link" in both Links to share rows, "Copy sign-up link" elsewhere) say "✓ Copied" on the button for 4 seconds (no toast), and when copying is blocked the whole link opens selected under the button; other kinds' copy buttons are unchanged. Database update `20270224000000_volunteer_rename.sql`
- 2026-12-07 (PR pending): My team build finished. Dates read the way the approved screens write them ("Invited Mon, Nov 30", "until Tue, Jan 5, 2027"); in Invite, the phone keyboard's key says Send and sends (with no role chosen it closes the keyboard and says "Choose a role"); an Undo note leaves when its 10 minutes end, and offers Undo for someone still on another event even when the team is full; tapping Invite or Resend twice sends one email. Screenshots of every state, loading and failed included, with the keyboard up on the Invite drawers
- 2026-12-07 (PR pending): My team rebuilt phone first (owner decision 16). Invite in a drawer for every role you may invite, "Needs you" at the top, event teams as cards that fold, Past events and Removed or left recently folded, the license line with an ⓘ, and calm notes when full or over with "What you can do". Helpers see their events up to 10 days after they end, with who to ask; leaving on Free says "Your account is on the Free package, which doesn't include Coordinators, so you can't be invited back." Database update `20270227000000_my_team.sql`
- 2026-12-07 (PR 388): Phone keyboard fix, quick-check fixes. Enter at a laptop works as before (it saves Event settings again); the new keyboard Next is for phones only. When something needed is still empty, the keyboard's key says Next and goes to it (Copy one of your events goes to the first day). The box being typed in keeps its own button and help above the pinned bar ("Add 2 jobs"), and scrolling drawers fade at their edges instead of cutting a line. With the phone on its side, a drawer scrolls as a whole with its buttons pinned. "Save changes" shows only when there's something to save; focus rings appear at once; "Not saved yet" keeps its reason while typing; the band bar stays one line; Items to bring says "Press Add or Next: Publish to keep it". Change job saves once however fast Enter is pressed
- 2026-12-07 (PR 388): The phone keyboard no longer hides the way forward (owner report from an Android phone). Drawers (Add a job, Add shifts, Edit shift, a job's name, Coordinator, Copy one of your events) sit right on the keyboard with their main button in view, and Add a job keeps its question ("When do you need help?") pinned while its boxes scroll. Pinned bars on every step page, Event settings, and other kinds' save bars sit on the keyboard at one line ("✓ Draft saved", "◆ Not saved yet"); the event-day tab bar steps aside while typing. The keyboard's Next goes through the boxes in order (the job name goes to "What will they do?", then on to 2 of 4; Coordinator's email says Send and saves; a time box takes the time and moves on); on full pages the last box's Done closes the keyboard, and on the public sign-up page Go moves through the boxes and the last presses "Review and confirm" instead of sending early. "From your past events" still hides when nothing matches (owner decision 3)
- 2026-12-07 (PR 387): Volunteer event Details fix. Letters typed in the Place search box stay, and suggestions show again (each letter was being wiped). The page no longer re-renders twice a letter, and on a new event, checking a box after the first save no longer reloads the form and empties what was typed. The place still saves by itself when picked, typed by hand, or cleared
- 2026-12-07 (PR pending): Volunteer setup merged with pilot dates, the TMEA page, and Free's limits. The Coordinators step says "licenses" ("Your Free package includes 2 licenses, and an invitation uses one as soon as it's sent") and names the package the account is on now, so an account on Free after its package or free period ended sees "Your Free package doesn't include Coordinators"
- 2026-12-07 (PR pending): Volunteer needs re-check fixes (owner row 53). After canceling sign-ups, the message at the top names everyone who couldn't be emailed, with their cell phone ("Kai Rivers (512-555-0199) and Lane Ortiz have no email, so tell them yourself"), and the drawer's list shows each one's phone. The confirm says "Shifts that have started, and anyone checked in, stay on the record: 2 shifts, 4 people. They aren't emailed". A changed list says "The sign-up list changed. The list below is updated. Check it before you continue". Emails: the item cancel says "The organizer stopped taking items, so you don't need to bring what you picked"; the shifts one matches, says "Some of your shifts for X are canceled" when some stay, and gives each shift's times with the zone ("8:00 AM – 10:00 AM CDT"); a Coordinator's email names only jobs that were showing ("Your job is hidden: Field Day 2027", "The Relay races job is hidden"). The daily sweep sends every page it has time for, and an email out of tries shows in the admin Activity log ("Couldn't email 2 people about canceled sign-ups for …"). "Close sign-up" is underlined like the QR code link beside it; Publish says "Until then, volunteers can see …". Other kinds keep their words through one helper, with a test. Database update `20270223000000_volunteer_needs_recheck_fixes.sql`
- 2026-12-07 (PR pending): Volunteer needs built-check fixes (owner rows 43–45). Unchecking jobs on a live event cancels and emails only shifts that haven't started and people not checked in; the confirm says "N shifts already happened and stay on the record" and names anyone with no email ("You'll need to tell them yourself"); the done note sits at the top until dismissed; emails go out in one go. The public item list says "Bringing: Riley, Jordan". The sign-up page shows the event's hours, "Review and confirm" is the full-width button ("Pick an item first" until something is picked), and items-only pages never say "shifts" ("See the items to bring"; a closed event page says "Item sign-up is closed"). Event page: "Sign-up open"/"Sign-up closed" tag, a quiet "Close sign-up" link, and the Event day card on top on the day. Settings: "Runs more than one day", "First day"/"Last day", "Place", "Changes to these boxes save right away", the "Emails and reminders" tab, and "Copied from <event>. Every shift moved to <date>". "Copy event"/"Copied", never "Duplicate". Change emails say "The event is still on". The print sheet shows at most 5 blank lines per item, then "+ N more spots". Database update `20270221000000_volunteer_needs_fixes.sql`
- 2026-12-07 (PR pending): The volunteer setup release stays volunteer-only (owner decision 46). Band contests, fairs, group events, meetings, and conferences look and work as before: "Duplicate event", "tick", "Email settings", "Start date"/"End date", "Things to bring", and the old step bar. The volunteer-only words and the shared bar wait for those kinds' own redesign (docs/ROADMAP.md, Later).
- 2026-12-07 (PR pending): Volunteer events ask "What do you need help with?" on Details: two checkboxes (People to work jobs and shifts, Items to bring), nothing checked on a fresh event, a copy keeps its checks, and the step bar follows them (an items-only event is Details, Items to bring, Publish, and publishes with one item). Unchecking hides that part ("hidden, not deleted", Undo on a draft); on a live event with sign-ups a drawer cancels them and emails each person (and each Coordinator of a hidden job), or offers "Close item sign-up instead"; if someone signs up while it's open, the list comes back with them first. The event page has Jobs and Items cards, "See who's bringing what" with print, the hidden line with "Show them again", "Item sign-up is closed" with Reopen, and the Sign-up page row in Links to share. Items to bring: "+ Add another group of items", "Removed … · Undo". Words: "check", never "tick"; "canceled". Database update `20270220000000_volunteer_needs.sql` (run its report query first)
- 2026-12-07: Mobile redesign Phase 0 (shared phone patterns) closed as its own project. Its patterns live on in the volunteer setup redesign and docs/event-setup-pattern.md; its event-day findings move to the volunteer event-day piece (docs/design-decisions/2026-12-07-mobile-foundation-closed.md).
- 2026-12-07 (PR pending): Volunteer setup, part 2 check fixes and the new name "Items to bring" (owner rows 21 and 23) everywhere people see it: the step bar, step pages, the parent's sign-up page ("Pick an item to bring"), emails, and the copy drawer. Invited Coordinators show again; sign-up opening uses the day and time everywhere, matching the database; Next saves open notes and list names, and the bar never says "Saved" while one is open; published Items to bring has "← <event name>" and "Back to event"; a copy says "Copied from <event>. Every shift moved to <date>." and "Copied: check Details, Items to bring, and Coordinators" with the step bar's rule; past picks show one row on phones; links say they open in a new tab; the Coordinator drawer puts errors under their field and says "Now: No Coordinator yet"; the Coordinator email says "You're the Coordinator for {jobs} at {event}"; Publish blocked says "Add the place and times" with a button in the bar; the Account Host gets a "Change your package" button; only job instructions and item notes become links in emails; the date-move email waits for the final date; volunteer events call the people signing up "volunteers", never "parents" (owner decision 32). Database update `20270219000000_volunteer_setup_fixes.sql`
- 2026-12-07 (PR pending): Volunteer event setup redesign, part 2, with part 1's check fixes: optional steps Things to bring and Coordinators, a Publish step with its states and "On a day you pick" (day and time), the screen right after publishing, the copy drawer ("New first day", the package line), and published events on the new Jobs and shifts page. Fixes: one package line ("… is using your one published event until Mar 13. To publish both, change your package") on step 1, the copy drawer, and Publish; "← All jobs" always; a second tap on Save shift is ignored ("Saving…"); offline edits show "◆ 5 volunteers (was 4) · not saved yet"; a half-made job is kept in this browser ("Pick up where you left off"); past job picks show the six most recent with "Show all"; Needs work flags missing times too. Database update `20270218000000_volunteer_setup_part2.sql` (thing notes, invitation jobs, sign-up opening time)
- 2026-12-07 (PR pending): The two-week "free period ends" email skips TMEA 2027 offer accounts, which get the
  offer's own June 1 reminder instead, so nobody gets two. Database update `20270222000000_campaign_reminder_skip.sql`
- 2026-12-06 (PR pending): Volunteer event setup redesign, part 1: step 1 (details) saves a draft as you type ("Draft saved", "Couldn't save · Try again", offline), times and place can wait (◆ Needed before you publish), the package line from decision 14 with who can change it, and "Or copy one of your events"; step 2 Jobs and shifts with All jobs and Needs work, paste a list of jobs (Undo), the guided Add a job flow, Add shifts to several jobs, Change order, Edit shift with a "changed this shift first" check, and deletes refused while people are signed up; the shared step bar on phones shows the current step, "◆ Needs work", and See all steps. Database update `20270217000000_volunteer_setup_part1.sql`
- 2026-12-06 (PR pending): Free's limits once a package or free period ends: an account on Free after a paid package,
  pilot, trial, or sign-up offer ends follows Free's licenses and has no new Volunteer Leads or Coordinators. Nobody is
  removed and invitations already sent still work; the Account page, My team, and event team setup say what the limit
  is, that everyone keeps their access, and how to make room. Light check fixes: one calm note style, tap-to-email
  links, the exact number to remove, "Make a team member a co-host", and the removal warning
- 2026-12-06 (PR pending): /tmea built-page check fixes: "Other school staff" role, an hourly digest during the offer
  window, a request kept on the device until it's sent, the form paused on the live site without bot-check keys, the
  ended account page showing Free, giving the offer applies the package, one shared package card on /tmea and
  /pricing, a stronger focus ring site-wide (red on fields with a problem), "package" wording, admin offer badges,
  stacked admin tables on phones, and the QR code from the live address
- 2026-12-06 (PR pending): My events built-check fixes: counts made in the database (right past 1,000 rows; Past's numbers load when it's opened); "Updated 1:35 PM" under Today's numbers, reloading every minute and on return; copied drafts drop the step line; offline links turn to plain text and are announced; "See who came" goes to each kind's day screen; ◆ draft lines say what's missing; past rows drop "yet"; "1 event to review"; the plan notice's email on its own line; whose event it is on Today; Oxford comma in "Hosting for". Database update `20270216000000_my_events.sql` (now five lookups)
- 2026-12-06 (PR pending): My events redesign, phone first: Today, Coming up, Where you left off, Drafts, Published, Helping with, Your groups, and Past events, each event once, empty sections hidden, Hide and Show folding remembered on the device; one big day button with live check-in counts (a Coordinator sees only the jobs they lead); a draft's step and one Next link; past events fold with a quiet Duplicate link; loading, offline ("Offline · numbers are from …", also on auto-refreshing pages), and didn't-load states. Organizer header on one row at every width with the Organization page link and its review count, a red dot on ☰, and the current page marked. Database update `20270216000000_my_events.sql`
- 2026-12-04 (PR pending): Pilot dates wording check (owner decisions 6-8). Public pages say "meeting scheduling",
  not "Schedule Command" (the pricing page still names it); the meetings page leads with its own date and, from
  January 2, 2027, says it's a paid package; conferences say "Start free" and "Free for classroom teachers" in every
  period; ", when the pilot ends" only where the school date stands alone; from January 2 the home page has a "Were
  you in the pilot as another group?" card, school examples on the form, and "Not a school, PTO, or booster club?
  Send this form anyway" under it, and the pricing page says schools can still join. "We'll talk with you before
  anything changes" is now "we'll email you before your free period ends", and a new reminder email (admin Emails,
  "Free period ends in two weeks") goes to each Account Host 14 days before their free pilot or trial ends. Admin:
  the invite and plan hints follow the calendar with the year, no past date is filled in, Free Teacher hides the
  pilot status ("Free through (optional)"), and the date box has its own row. Database update
  `20270213000000_pilot_dates.sql` (still to run) also adds the reminder log
- 2026-12-04 (PR pending): The /tmea page for TMEA 2027 and its sign-up offer: the page, its request form and receipt
  email, Admin "Sign-up offers" (settings, previews, QR code, counts), TMEA labels, filters, warnings, and actions in
  the pipeline and Accounts, the invite panel filled in from the request (Competition Command and Free allowed), the
  package screen and notices for offer accounts, the June 1 reminder, and the owner's digest. Site-wide: "licenses"
  replaces "team spots" (app, admin, and database messages), monthly prices and "Pay yearly and save" on /pricing (with
  a Monthly row in the compare table and "What's a license?"), and "Nothing renews or charges on its own" reworded for
  yearly only everywhere. /tmea is counted in Site visits, with booth scans. Database update
  `20270214000000_tmea_campaign.sql`
- 2026-12-02 (PR pending): Two pilot dates (owner decisions 2026-12-02). The website says "Free for schools, PTOs, and booster clubs through June 30, 2027" everywhere, with a line that other groups and Schedule Command on its own are free through January 1, 2027; from January 2 other groups are pointed to the packages, the meetings page and the pricing page switch their words, and after June 30, 2027 the after-pilot words take over. Free Teacher is always free (the conferences page's search title, the teacher's dashboard line, and the conference settings line no longer say "during the pilot"). Admin: inviting a host or changing a plan suggests the last free day for the package (Schedule Command January 1, 2027; Free Teacher none, and its invitation can leave the date blank; others June 30, 2027, with a hint who that's for); the pricing switch and preview name each period. Database update `20270213000000_pilot_dates.sql`: a new account's fallback plan follows its package. Existing accounts don't change
- 2026-12-01 (PR pending, with the 2026-11-29 change): light check round 3. Two permission versions, saved as shown (an adult signing up anyone under 18, or a teen adding someone under 18: "I'm the parent or legal guardian of each volunteer under 18 in this sign-up, or I have their parent or guardian's permission to sign them up."; a teen with no one else under 18: "My parent or legal guardian has given me permission to sign up."). "Only my child or children": numbered steps ("1. Your details (parent or guardian)", "2. Your child", "3. Check and confirm"), "Sign up Riley" button, "Take a shift or bring something too" on the review, the email and done screen list each child's day, time, "Report to", and calendar links, "Change or cancel their shifts", reminder subject "Tomorrow: Riley's shift at …", folded into the parent's own reminder when both volunteer that day, and no "your child switched" heads-up for the parent's own change. "Who are you signing up?" is a radio group ("Up to 7 people in one sign-up.", "From your link: …"), and the child-only choice says why it isn't for someone who ticked "I'm under 18", outside the card. The quick confirm step adds "Signing up your child? Use the full sign-up form". Under-13 message names "Only my child or children". A teen adding someone under 18 gives their own email; walk-ups and imports aren't reached through the booker's link or reminders; a sign-up adds only its own new shifts to the device; refusals don't reveal shifts someone already on the list holds; a parent switching a child's shift sees the child's name in errors. "Save and add another person" leads on "Me and others"; progress counts only saved people ("Adding your first child · room for 6"); "Back to your details" until the review; shorter left-aligned fine print; "grayed"; "cell phone"; My volunteering puts "Switch to another time" before a quieter "Cancel this shift" and shows "For Riley E." in body color. Data privacy page and `docs/DATA-PRIVACY.md`: the two-version rule, a teen's added under-18 gives an email, the permission record's date and time, "kept even then" on event deletion, only the time in bold in deletion rows. Same database update `20270212000000_privacy_live_fixes.sql`
- 2026-12-01 (PR pending, with the 2026-11-29 change): light check round 2. The volunteer sign-up asks "Who are you signing up?" first (Just me, Me and others, Only my child or children; one tap, remembered on going back; not for under-18s); "Only my child or children" skips the parent's shifts and carries a shared link's shift to the first child, the done screen says "Riley's signed up", and the email says "You signed up Riley for …". A parent who signed up a child with no email of their own sees, switches, and cancels that shift with their own link and device and gets the child's reminder ("For Riley E." on My volunteering). A returning teen who forgets "I'm under 18" is refused; two sign-ups with one email wait for each other. The permission box says the record is kept permanently; phone hints say "Only the people running this event see it. Helpers on the day see it only on event day."; the under-13 message says "Ask a parent or guardian to open this link and add you. They don't need a shift of their own. Shifts can fill up, so ask soon. Nothing was saved."; review links are 44 px ("Change shifts", "Change details"). Shared files, emergency emails, booker heads-ups, and the items list reach a teen's contact address. Data privacy page and `docs/DATA-PRIVACY.md`: a child's own optional email and phone listed, names "cut to the last initial" and ages "as entered", phone and email addresses seen by Coordinators on event day only, periods on full-sentence bullets. Same database update `20270212000000_privacy_live_fixes.sql`
- 2026-12-01 (PR pending, with the 2026-11-29 change): light check fixes. A parent can sign up just their child (no shift for themselves; a line on the sign-up page says how); the under-13 message says "Ask a parent or guardian to open this link, sign up, and add you. Your shifts aren't held, so ask soon. Nothing has been sent." and shows only after leaving the age box; a teen who uses a parent's email gets their own volunteer record (own age for shift ages and adult holds, own permission record, emails to that address), whichever signs up first; minors can't be added on the public companions path; Sentry drops everything after "Key ("; the Data privacy page and `docs/DATA-PRIVACY.md` reworded (grouped "Who can see it", rules for volunteers under 18, sign-in account and totals rows, feedback copies deleted by hand, plainer cookie words). Same database update `20270212000000_privacy_live_fixes.sql`
- 2026-11-29 (PR pending): Data privacy page made true today (owner decisions 2026-11-29): exact "Last updated" date, volunteer history and email notice recipients, our staff, feedback and pilot/pricing requests, GitHub, duplicating, Sentry, cookies and IP addresses, meetings, things to bring, permission records for volunteers under 18 (kept permanently), and directors' sign-in accounts; only an adult can sign up a volunteer under 13 (form and database); feedback deleted after 1 year with a hint to leave families' details out of screenshots; band meal notes in the 2-year clean-up with a no-health-details hint. Database update `20270212000000_privacy_live_fixes.sql`

- 2026-11-23 (PR pending): Pricing page, follow-up check fixes: a pass's team line from the package data, one request form for every "Get started" once the page is live after the pilot ("Get started request" in admin), two-pass requests stored and listed, "visitor check-in" and "visiting directors" wording, "Were you in the pilot?" from Free's data, a pass line on event pages, "Not used on the page" for a pass Free includes, and "Paid package" in place of "Premium" on weekly hours

- 2026-11-22 (PR pending): Pricing page, final check fixes: honest cheapest-option lines ("for one event", "Lowest price for one of each"), website pilot words switch after January 1, 2027, package prices readable by admins only, limits on request and Account Host emails, and the account's current package and "Not the Account Host" on each request
- 2026-11-22 (PR pending): Pricing page, public side: /pricing (hidden until switched on), the request form, Ask your Account Host, "Prices" links while it's live, after-pilot words that follow January 1, 2027, and "weekly hours" in place of "premium" on the conferences page
- 2026-11-22 (PR pending): Pricing page, admin side: the Pricing page Hidden / Live switch with a confirm that lists what changes, Show on website, Best for, and Recommended for packages, Show on website for passes, an editable Weekly hours row, Undo on each website switch, passes named by kind of event, "One at a time" no longer amber, and a Pricing requests list to mark handled
- 2026-11-21 (PR pending): Organization page, public side: the page at /o/[address], "More ways to help" on volunteer sign-up pages (below the form, at the top when full or closed, "More from [Org]" after signing up), and a confirm step that carries remembered details over; "Sign up for more" is now "Add another shift here"
- 2026-11-21 (PR pending): Organization page, fixes from the built-page check: the confirm step asks "I'm 18 or older"; the group's color reaches 4.5:1 in dark mode on every event page; the turn-on preview is the real page; search engines are asked not to list the page or sign-up pages showing "More ways to help"; details carry over only within one group; started shifts are left out; "Take off the page now" with Undo; one card per account; clearer wording throughout
- 2026-11-21 (PR pending): Organization page, organizer screens: a new Organization page (from Account and My events) to turn the page on with a group name, contact email, and the events to show (with a preview), then manage each event's "Show on organization page" switch, new events to review, Help anytime, and turning it off; the same switch in Event settings and on the Publish step, where "When you publish" now says people find the event from your organization page when it's shown
- 2026-11-20 (PR pending): Volunteer sign-up can open on a set day (volunteer events and fairs): an optional "Sign-up opens" date on the Jobs and shifts step, the Publish step, Volunteer Setup, and Event settings' Publishing. Sign-up opens by itself that day in the event's time zone (no background job); before then the sign-up page, the event page, My events, the step bar, and Links to share say "Sign-up opens Mon, Jan 4", sign-ups, things to bring, and shift switches are refused, and the organizer can open it now. Duplicating moves the day, or leaves it blank if it would be past. After the light check: before the day the public sign-up page lists the shifts and things to bring read-only (no details form or buttons) with "Add a reminder to my calendar"; the day is set on the Publish step (not the Jobs step) and in Event settings, which has "Open sign-up now"; Clear on a live event asks first; a fair's day comes before fair day; moving the event's dates moves the day (or clears it, keeping sign-up closed); unpublishing or closing sign-up clears it
- 2026-11-20 (PR pending): Duplicate event: a new draft from any event with jobs, on new dates, from New event, My events (past and soon events), or Event settings; dates typed into copied text become "[new date]" and hold back publishing until filled in; Coordinators come over as invitations sent when you publish (or Send now); replaces "Start from a previous contest" and the festival copy. Also across the app: a Description box on every event's Details, confirm windows start on "Never mind" with one phone layout, capitals after "Now ·" and "Next:", and a Co-host of one event sees the real reason on Event settings' Publishing card
- 2026-11-19 (PR pending): Event details: on a multi-day event the times read "Daily start time" and "Daily end time" (the hours each day, which is how shifts and the event page use them), not first-day start and last-day end
- 2026-11-14 (PR pending): Visitor check-in follow-up fixes: one deletion date everywhere, kept totals after deletion, "Our school has a copy" can be undone, "Saved:" left where a checked name was, the safe choice first in the download warning, and "Let Ben check in" as a button
- 2026-11-14 (PR pending): Visitor check-in fixes from the built-page check: name choices with particles kept in the last name, one download button that follows what's changed, a soft amber door note with Let Ben check in for Hosts, report groups with the front office first, and "Our school has a copy"
- 2026-11-14 (PR pending): Visitor check-in report, visitor list, and front-office mark
- 2026-11-14: This page
- 2026-11-12 (PR 372): School visit demos fill with 400 sample families
- 2026-11-12 (PR 371): Volunteer Leads can add a map for the back of volunteer badges, on the badge page
- 2026-11-12 (PR 370): Demo mode adds sample sponsors when the add-on is on; sample fair booths name only made-up
  businesses
- 2026-11-12 (PR 369): Fix: a volunteer job's first change (like a band check-in stop) never saved
- 2026-11-12 (PR 368): Sponsors add-on for band contests, festivals, and fairs
- 2026-11-11 (PR 367): Festival update: per-day schedules, door links for each room, Arrived / In / Done, live room
  pages, and director emails for schedule changes

## Open questions and what's next

See `docs/ROADMAP.md`. The biggest: how someone gets a plan after the pilot (self-serve checkout, a request form, or
"ask your Account Host"), then Stripe, the privacy policy and terms pages, and the data privacy agreements.
