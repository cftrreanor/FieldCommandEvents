# Parent-teacher conference setup, phone first

**Scope (owner, 2026-12-08): a teacher can set up parent-teacher conferences on a phone, in the same step pattern as
volunteer events.** Only the setup steps (Details, Meeting times, Where you'll meet, More options when weekly, and
Publish), plus the published versions of those same step pages, because a change after families booked happens there.
The families' booking page and the teacher's meetings page are out of scope. Everything else noticed is in section 11
with a priority score.

Phase: **Design** (mock-ups, round 1). Mock-ups: `docs/design-reviews/2026-12-08-conference-setup-mockups/`
(`00-overview.png` is the contact sheet). Throwaway route: `/qa/conference-setup-mockups?s=<state>` (git-ignored; the
`before-*` states render today's real components with made-up data). Made-up teacher (Rosa Delgado), school (Cedar
Ridge Elementary), and families only. Every number on the screens is worked out from one sample (`data.ts`) with the
app's own `meetingStarts` and `meetingSummary` (L26): 3:00 to 7:00 PM, 15-minute meetings, 5 minutes between, a
dinner break 5:00 to 5:30, which makes 10 times; once published, 8 meetings booked by 7 families (the Nguyen twins are
two meetings, one family), 6 of them in person and 1 (Lopez) on video.

Review size: **light check** (UX, UI, Content, Engineer, consultant), then the owner. One round of pictures.

## 1. Today, read from the page and the database (L8, E13)

Read from `conferences/page.tsx`, `step-page.tsx`, `conference-forms.tsx`, `times/`, `place/`, `options/`, `actions.ts`,
`load.ts`, the event page's `PublishPanel`, `setup-checklist.ts`, and the newest migrations (found by grep:
`org_publish_reason` in `20270211000000_pricing_page.sql`, `org_can_publish` in `20270208000000_cohost_publish_reason.sql`,
`book_conference` in `20261222000000_meetings.sql`, `plan_tiers` in `20261223000000_packages.sql`).

| Step | What it saves today | Problems at 390 (shots 01 to 05) |
|---|---|---|
| Details (`/edit`, shared `EventForm`) | `events.name`, `timezone`, `ask_child_name`; hidden placeholder dates (a week out, 3 to 7 PM) | Old step bar with two amber lines; "Ask **parents** for their child's name" with a three-line explanation; two privacy paragraphs; title "Event details" (volunteer's is "Volunteer event details") |
| Meeting times (`/conferences/times`) | `saveMeetingTimes`: schedule, weekly hours, length, gap, breaks, `times_saved_at`, and the event's day and window through `reschedule_event` | Breaks as stacked boxes with red "Remove Break" (title case, red for a non-destructive row); "e.g. Dinner" placeholder that looks typed (L27); a four-line intro; "Time between meetings" as a dropdown |
| Where you'll meet (`/conferences/place`) | `saveMeetingPlace`: **every** place field at once (modes, `venue_*` on `events`, `room`, `video_link`, `video_passcode`, `waiting_room_confirmed`) | About 30 lines of always-open explaining text (waiting-room guide, phone tips, link help); "tick" in the Zoom steps and in the waiting-room error; "Your school" legend vs "School" label |
| More options (weekly only) | contact email, days off, booking window (`part=extras`) | Three cards that each save themselves, but the bar sits only under the last |
| Publish (the event page draft) | — | No pinned bar; Publish button inside the card; "When you publish:" list of four lines always open; the one-at-a-time block says "Your Free **plan**" and offers "write to us" plus a link that leaves the page |
| Published editing (`/conferences?tab=`) | Save buttons | Sideways folder tabs (L12); "← Back to Spring conferences" (L24); no offer to tell families about a new room or link (L43) |

**Stored values a new screen would start showing (E13).** Counts to run read-only before the build merges, by event
status: (a) conference events whose `times_saved_at` is null but whose placeholder `starts_on`/`window_*` would show on
Publish's subtitle (the new subtitle reads the day only once times are saved); (b) `conference_settings.room` set on
events where in person isn't a chosen mode (old rows from before several ways to meet; the new page shows the room only
with In person checked, as today); (c) weekly copies with `waiting_room_confirmed = false` and a link (they show the new
"Copied: check it" note); (d) bookings with a null `meeting_mode` (old rows: the email offer counts them as in person,
the default before modes). No conference text is copied with "[new date]" today (see section 6).

## 2. What changes and what stays

**Changes**
- The shared volunteer step bar, pinned bar, drawer, Segments, ChoiceRows, and Info (ⓘ) are used for conferences.
- Breaks move into a drawer ("Add a break"), listed as rows with Edit.
- Explaining text goes behind ⓘ (waiting room, phone calls, waiting outside your room, privacy).
- Publish gets the volunteer Publish shape: the pinned bar holds the one filled button.
- Once published, the same step pages open from the event page ("← Spring conferences"), with "Save changes", and
  replace the tabbed Conference setup page.
- A change to the room or video link after families booked offers to email exactly the families it reaches.
- Words: "families", "check", "package", "canceled", one label per field.

**Stays as is:** the steps and their order, one day vs every week (and "Paid package" on Every week), every field
and limit, partial saves in the draft place step, the "doesn't fit these times" choice and its rules, the automatic
email when a one-day conference's day moves, "Make a weekly copy", the contact email on Publish for one day, the QR
code, and the booking rules.

## 3. How each step maps to the volunteer pattern

| Pattern rule (`docs/event-setup-pattern.md`) | Conferences | Where drawn |
|---|---|---|
| 1. First screen is step 1 | "Conference details", Step 1 of 4 | 10–14 |
| 3–5. One tracker, words for status | The volunteer step bar with `SETUP_STEPS.meeting`, More options skipped on one day (4 steps) | every draft shot |
| 6. Event settings one link away | Same link, same place | every draft shot |
| 7. Back never jumps forward | No back link while a draft; "← Spring conferences" once published | 60–63 |
| 8–9. Same layout, title is the step name | Step pages share `StepPage`; Details is "Conference details" (as volunteer's "Volunteer event details") | all |
| 10–11. Saves itself, "Not saved yet" | Pinned bar "Saves as you go", "Next: …"; Next is outlined until the step has what it needs | 10, 20, 31 |
| 12. Nothing red until a try | Red only after leaving a box empty or pressing Next | 12, 24, 25, 36 |
| 13. Pinned bar never covers the box; keyboard | Bars and drawers sit on the keyboard; the box, its error, and its offer show above | 13, 27, 28, 37–39, 43, 52, 63 |
| 14. Publish names the first missing thing | "Add where you'll meet" in the card; the button in the bar | 50 |
| 15. "When you publish" | One line plus ⓘ: online, nobody emailed, the confirmation and reminder, unpublish | 51 |
| 16. One main button | The bar's button only; cards use outlines | all |
| 18–19. Event page is home | Published: Booking page card with Copy booking link, Meetings card, setup rows | 55, 56 |
| 21. Changes after people signed up | "Save changes", says why only once changed, offers the email | 60–63 |

**Where it can't follow, and why** (each needs the owner's OK, logged in `docs/design-decisions/`):
- **D1. Details has no date or place.** The day and hours belong on Meeting times, and the place on Where you'll meet,
  because one-day vs weekly and in person vs video decide what's asked (today's rule, decisions 2026-11-07).
- **D2. Published step pages, not a live drawer.** Volunteer events edit live jobs in drawers on the event page; a
  conference has only two settings areas, so each opens its own step page with a Save bar. Same words and bar.
- **D3. The step name stays "Meeting times".** It's shared with meetings; renaming only for conferences would split
  one step into two names (L5).

## 4. Every state (all at 390 light unless named)

| # | State |
|---|---|
| 01–05 | Today: Details, Meeting times, Where you'll meet, Publish (with the one-at-a-time block), published Conference setup |
| 10 | Details, empty: "Not saved yet · Add the event name", Next outlined |
| 11 | Details, filled and saved |
| 12 | Details, name left empty: red box, "▲ Fill this in" under it |
| 13 | Details, keyboard up on Event name, "Saving…" |
| 14 | Details with the one-conference-at-a-time line (calm, behind ⓘ for the rest) |
| 20 | Meeting times, empty: "No times yet", "Not saved yet · Add your day and hours" |
| 21 | Meeting times, filled and saved: 10 times as chips that wrap (also dark, and 1440 with the times beside the form) |
| 22, 23 | Saving…; Couldn't save, with Try again |
| 24 | Last meeting ends before the first starts: "Pick a time after 3:00 PM" |
| 25 | Next pressed with no day or hours: "Fill this in" under each, bar "Add your conference day" |
| 26 | Add a break drawer, empty |
| 27, 28 | The drawer with the keyboard on Name, and the number pad on Minutes; "Add break" stays in view |
| 29 | A break outside the hours: "Pick a time between 3:00 PM and 7:00 PM" |
| 30 | Every week (paid): first and last day, the day buttons in one row of seven, hours; the step bar grows to 5 steps |
| 31 | Where you'll meet, empty |
| 32 | In person and video, filled and saved (also dark and 1440) |
| 33 | In person and phone call |
| 34, 35 | Saving…; Couldn't save |
| 36 | Next pressed with problems: room empty, link without https, passcode with a space, waiting room unchecked; each error under its box; bar "Fix the 4 boxes marked ▲" (also dark) |
| 37–39 | Keyboard on Room and directions, on Meeting link (with its error above the keyboard), and on Passcode |
| 40 | Room filled in from the last conference: "◆ From Winter conferences. Check it, then Next saves it" |
| 41 | A weekly copy's Where you'll meet: "Copied: check it", waiting room unchecked with the reason |
| 42, 43 | More options (weekly): days off, booking window, contact email; keyboard on the email with "Check the email address. It needs an @" |
| 50 | Publish, not ready: "◆ Add where you'll meet · Everything else can wait", bar button "Add where you'll meet" |
| 51 | Ready: "Your booking page", preview, contact email, "When you publish…" with ⓘ, bar "Publish and open booking" (also dark and 1440) |
| 52 | Ready, keyboard on the contact email |
| 53 | One conference at a time: calm card, "Open Winter conferences" outlined, the support address shown, no filled button |
| 54 | Publishing… |
| 55, 56 | Published: "✓ Published. Families can book now · Nobody was emailed", "Copy booking link", then "✓ Copied" on the button (announced) |
| 60 | Published, room changed: "Email the 6 families meeting in person about the new room", checked, naming them; bar "1 change not saved · Families see it once you save", "Save changes" (also dark and 1440) |
| 61 | Saved: "✓ Saved. Emailing 6 families about the new room: …" where the offer was, and in the bar |
| 62 | Published times leave 2 meetings out: who, the choice, and why calling is picked (1 open time for 2 families); "One day" locked with a lock and the reason; bar "Save, I'll call them" |
| 63 | Published, new video link, keyboard up: "Email the family meeting on video about the new link · To the family of Ava Lopez", above the keyboard |

Not drawn (no change from the shots named): tablet 820 (the phone layout up to 1023 px, as volunteer setup), the
phone on its side (L40 check at build), offline (the shared bar's "Offline" state), and the day-off drawer (the same
drawer as breaks, with Day off and Through (optional)).

## 5. Words

Brand voice: no exclamation points, Oxford comma, no periods on labels, hints, or one-line notes. "Families" for who
books, "teacher" in our own notes only (the screens say "you"), "check" (never "tick"), "canceled", "package" (never
"plan"), "Copy event" where copying is named. One label per field, the same on the draft and the published page.

| Where | Words |
|---|---|
| Details | "Conference details"; "Free for teachers. Next, you set your day and hours"; "Event name" · "Like Spring conferences. Families see it on your booking page"; "Event time zone" · "Every time families see uses this zone"; "Families give their child's name" · "One meeting per child. Unchecked, one meeting per family"; "Only you and co-hosts see family details ⓘ" (ⓘ: "Families see only the open times, never who else booked. Children's names and parents' notes are deleted 30 days after the conference.") |
| One at a time (Details) | "Your Free package publishes one conference at a time. Winter conferences is published until it ends Jan 21 ⓘ" (ⓘ: "You can set this one up now and publish it once Winter conferences ends. Need two at once? Write to us at [address]") |
| Meeting times | "Your hours become the times families book · Central Time"; "When can families meet with you?" One day · "Like fall or spring conferences"; Every week [Paid package] · "The same times each week"; "Conference day", "First meeting starts", "Last meeting ends by", "Meeting length", "Time between meetings" (None, 5 min, 10 min, 15 min), "Breaks" · "No breaks. No one books during a break", "+ Add a break"; preview "10 times · 3:00 PM – 6:45 PM" · "Thursday, February 11 · the times families can book" |
| Add a break drawer | "Add a break" · "No one books during a break"; "Name (optional)" · "Like Dinner. Families see it as a gap in the times"; "Starts", "Minutes"; Cancel, "Add break" |
| Where you'll meet | "In person, on video, by phone, or any mix"; "How will you meet?" · "Check all that work. With more than one, each family picks"; In person · "Families come to your room"; Video · "Families join your Zoom, Meet, or Teams"; Phone call · "You call the number each family gives"; "School", "Address", "Room and directions" · "In each family's confirmation and reminder"; "Families wait outside your room ⓘ"; "Meeting link" · "Only families who book get it, never your public page"; "Test the link"; "Passcode (optional)" · "Shown next to the link, if your meeting needs one"; "My meeting has a waiting room, open 3:00 PM – 7:00 PM"; "Set up one meeting with a waiting room ⓘ"; "Families give the number to call when they book ⓘ" |
| Errors (under the box) | "Fill this in"; "Pick a time after 3:00 PM"; "Pick a time between 3:00 PM and 7:00 PM"; "Paste the whole link. It starts with https://"; "Just the passcode, with no spaces"; "Check this once your waiting room is on"; "Check the email address. It needs an @" |
| Pinned bar | "Saves as you go", "Saving…", "✓ Saved", "▲ Couldn't save. Check your connection · Try again", "◆ Not saved yet · Add your day and hours", "◆ 1 break not added · Next adds it", "◆ Not saved · Fix the 4 boxes marked ▲", "Next: Where you'll meet →" |
| Publish | "◆ Add where you'll meet · Everything else can wait"; bar "◆ Not ready yet · Families can't see it yet" + "Add where you'll meet"; "Your booking page"; "Preview the booking page"; "Contact email (optional)" · "Shown only when every time is booked, so families can ask about another"; "When you publish, your booking page goes online. Nobody is emailed ⓘ" (ⓘ: anyone with the link can book, it isn't listed; one meeting per child, families see only open times; a confirmation with the room or video link and a reminder the day before; keep editing and unpublish any time); bar "Ready to publish" + "Publish and open booking" |
| One at a time (Publish) | "One conference at a time"; "Your Free package publishes one parent-teacher conference at a time, and Winter conferences is published. You can publish this one after Winter conferences ends Jan 21"; "Need two at once? Write to us at [address]"; "Open Winter conferences"; bar "Can't publish yet · Your draft is saved" |
| Published | "✓ Published. Families can book now" · "Nobody was emailed. Share your link when you're ready"; "Booking open"; "Copy booking link" → "✓ Copied"; "QR code"; "Meetings · 0 of 10 times booked"; rows "Meeting times", "Where you'll meet", "Event settings · Co-hosts, emails, and more" |
| Published step pages | "← Spring conferences"; "Booking open · 8 meetings booked · 7 families"; "Email the 6 families meeting in person about the new room" · "To the families of …" · "Unchecked, they see it on their booking and in the reminder the day before"; bar "◆ 1 change not saved · Families see it once you save" + "Save changes"; after "✓ Saved. Emailing 6 families about the new room: …"; "One day. Families have booked, so this stays one day" · "Need more times? Make a weekly copy"; "2 booked meetings don't fit these times", "What happens to them?", "Email each family a link to pick a new time", "I'll call them myself. Their times stay as booked", "Only 1 open time is left for 2 families, so emailing a link would leave one without a time"; bar "◆ 2 meetings don't fit · Choose above" and "Save, I'll call them" (with the email choice, "Save and email 2 families") |

**Phone text budget (L37).** Explaining lines at 390 (not labels or values), before → after: Details 9 → 4; Meeting
times 10 → 3; Where you'll meet (in person and video) about 30 → 7; Publish 6 → 2. Every removed fact is behind an ⓘ
or in the action's own confirm.

## 6. Copying, "[new date]", and the one-at-a-time rule

- Conferences can't be copied with Copy event today (`DUPLICABLE` is the kinds with jobs), so no conference text
  carries "[new date]". The two copies that exist are drawn: "Make a weekly copy" (41: the waiting room must be checked
  again, as the copy already sets it false) and the room filled in from the last conference (40: called out until it's
  saved, so it's never published unseen). Copy event for conferences is an out-of-scope issue (section 11).
- The one-at-a-time rule shows on Details as a calm line (14), and on Publish in place of the button (53). Its words
  come from `org_publish_reason`, which says "plan" today: the build changes that message to "package" for every kind
  (one function, newest version in `20270211000000_pricing_page.sql`, E11).

## 7. Rules families meet, and where they see them before choosing (L42)

| Setup choice | Limits families how | Where they see it (booking page, out of scope: named only) |
|---|---|---|
| Families give their child's name | One meeting per child; off, one per family (the first parent's email) | The booking form's child and parent boxes; "Already booked? Use the link in your confirmation email to change or cancel" (today) |
| Booking window (weekly) | Book at least / up to | The calendar shows only bookable days; the spec asks the booking page to say both limits above the calendar (issue, section 11) |
| Meeting length, breaks, waiting room | Which times exist | The time list itself |
| One conference at a time | The teacher only | Details and Publish (14, 53) |

## 8. Changes after families booked (L43, L11, E15)

- Never before publishing: drafts have no email offer (draft shots 20–43 have none), and a published page offers it
  only while someone is booked.
- **Room or address change:** "Email the N families meeting in person about the new room", checked, listing them on
  screen. Only bookings in person (or old bookings with no way saved) count.
- **Video link or passcode change:** the same, for families meeting on video.
- **Times that leave meetings out:** today's choice (email a link to rebook, or I'll call them), with the families
  named and the button saying which.
- **Day moves (one day):** unchanged: every family is emailed an updated invite, said before saving.
- **Counting families:** a family is the parents on a booking. Two bookings are one family only when their parent
  emails are the same set (the Nguyen twins); never merged by one shared email alone. Each email names every child
  booked under it, so no child is dropped. Counts on screen say "8 meetings booked · 7 families".
- The result shows where the offer was and in the bar (61), from the rows queued (L11, L41).

## 9. Build notes

**Shared with volunteer setup (reuse, don't copy):** `SetupSteps` (the volunteer branch, opened to `kind: "meeting"`
for conferences only, see E4 below), `SetupBar`, `SetupDrawer`/`DrawerFoot`, `Segments`, `ChoiceRows`, `Info`,
`VolunteerCopyButton` (for "Copy booking link" / "✓ Copied" with its fallback), `PublishedCard` shape, `enterMoves()`,
the keyboard inset rules, `required-fields`, `pending-edits` (`useLeaveGuard`), `DateField`, `TimeField` (end times pass
`after`), `NumberInput`, `missing()` on every page's main read.

**Saves split (E12, S1).** Today `saveMeetingPlace` writes every place field and the event's venue in one update, and
`saveMeetingTimes` writes length, gap, breaks, and the schedule together. Split:
1. `save_conference_place_field(event, field, value)`: one of modes, room, video link, passcode, waiting room; the
   venue through its own call. Draft: as you go, one field at a time. Published: "Save changes" sends only changed
   fields, plus the email choice, in one call that queues the emails (E2, E3).
2. Times: day and hours (with `reschedule_event`), length, gap, and breaks each save alone; a break saves when the
   drawer's "Add break" is pressed. Published: one "Save changes" with the left-out choice, as today.
3. A test saves each field alone and checks every other is unchanged.

**Other kinds unchanged (E4).** Conference wording comes from `words(kind)` in `src/lib/kind-words.ts` (a new
`CONFERENCE` set); the volunteer step bar opens to conferences only by event type, not by `kind: "meeting"`. Meetings
keep main's step bar, "people", "Meeting setup", the tabbed published page, and "Event details". Band contests and
festivals keep main's step bar and Duplicate event. Volunteer events change nothing. A unit test asserts meetings,
band contests, and volunteer events keep their words, and the `org_publish_reason` "package" change gets a security
test for each kind's message.

**Database.** No new table. The email offer uses the existing booking emails, queued from stored rows; the database
refuses a published place change that would email without listing the bookings it reaches (a security test).

**Keyboard (L40).** Every text box: Event name, break name, break minutes, school search, address, room, link,
passcode, contact email. Next moves through them in order; the last does Next (draft) or closes the keyboard
(published). Checked on its side and at 1024 px.

## 10. Lessons applied

| # | Lesson | Where it's covered |
|---|---|---|
| 1 | Scope and size (one line, one round, light check, at most 3 questions) | Top of this spec; section 11; section 12 |
| 2 | Know today before drawing (L8, E13) | Section 1: page and newest migrations read; the stored-value counts to run |
| 3 | Saves change only their own field (E12, S1); draft saves as you go, published uses Save changes | Section 9, "Saves split"; shots 21–23 vs 60–62 |
| 4 | Changes after families booked (L43, L11): who, whether told, checked offer, on screen, never before publishing | Section 8; shots 60, 61, 62, 63 |
| 5 | One family, several children (E15) | Section 8 "Counting families"; the sample's twins; "8 meetings booked · 7 families" |
| 6 | Rules shown before families choose (L42) | Section 7 |
| 7 | Phone basics (L12, L21, L37, L40) | No tabs (05 vs 60); day buttons in one row of seven (30); keyboard shots 13, 27, 28, 37–39, 43, 52, 63 with errors above the keyboard (38, 43); line counts in section 5 |
| 8 | One way back (L24, CD4) | Draft: step bar only; published: "← Spring conferences" in the volunteer place (60–63); "← My events" on the event page (55) |
| 9 | Other kinds unchanged (E4) | Section 9 "Other kinds unchanged" |
| 10 | Built matches approved (L44) | Section 4 lists every state; empty, saving, failed, errors, keyboard, dark, 1440 drawn |
| 11 | Words | Section 5 |
| 12 | No Docker or local Supabase | Throwaway pages only; nothing ran against a database |

## 11. Out of scope (each becomes a GitHub issue; Reach for conferences is "Not known" in `docs/feature-usage.md`, so it scores 1 until the owner says)

| Item | Harm | Reach | Mistakes | Blocking | Total | Priority |
|---|---|---|---|---|---|---|
| Copy event for conferences (copy fall's setup to spring) | 1 | 1 | 1 | 2 | 5 | Later |
| Booking page says both booking-window limits above the calendar (L42) | 2 | 1 | 2 | 1 | 6 | Later |
| "Families give their child's name" off: one meeting per first parent's email, so two parents booking separately for two children are refused (E15) | 2 | 1 | 2 | 2 | 7 | Next |
| The meetings page (out of scope) still uses tabs and old words | 1 | 1 | 1 | 1 | 4 | Later |
| Meetings (`meeting`) get the same redesign | 1 | 1 | 1 | 1 | 4 | Later |
| Old `conference_settings.room` on events without In person, shown nowhere today (E13 count first) | 1 | 1 | 1 | 1 | 4 | Later |

## 12. Owner questions (at most three)

1. **Published editing moves to the step pages.** Once published, Meeting times and Where you'll meet open as their
   own pages from the event page, with "Save changes" (60–62), replacing today's Conference setup page with sideways
   tabs (05). **Recommendation: yes.** It's the volunteer pattern, removes the tabs, and gives the email offer a place.
2. **Who is offered the email after a change.** A new room is offered to families meeting in person only, a new link
   to families on video only, checked by default (60, 63). **Recommendation: yes,** so nobody gets an email about a
   room they'll never walk into; a day move keeps emailing everyone automatically, as today.
3. **Every week for a Free teacher.** Today a Free teacher can pick Every week (marked "Paid package"), set it up, and
   only learns at Publish it can't go live. **Recommendation: keep it as is in this piece** (the scope is phones, not
   packages) and log locking it with a reason as a Later issue.

## 13. Self-check (docs/design-lessons.md), on every screen in light, dark, and 1440

Pass: L1 (counts from one sample, worked out), L2 (empty, filled, saving, failed, errors, blocked, published, copied),
L3 (failed and unsaved states; the drawer asks before discarding as volunteer's does, not drawn), L5 ("families",
"package", "check" throughout; "Booking open" one name), L6 and L27 (dark shots: empty boxes read empty, outlines
readable), L7 (only Test the link is muted, with no link yet), L9 (amber only for what blocks; one at a time is calm),
L10 (every blocker has its fix), L12 (no sideways scroll measured on every shot; 44 px targets; status in words),
L13 (one filled button, in the bar; the can't-publish bar has none), L14, L15, L16 (privacy line on Details), L17,
L18, L21 (scroll padding measured at build), L24, L29 (each status once: the card and the bar no longer repeat "Ready
to publish" or "Not ready"), L30, L33, L37, L38, L40, L41, L42, L43, L44.
Planned at build, not drawable: L4 and E-rules (database tests), L11 and L34 (queued-row counts), L35 (focus ring),
L40 on a real Android phone and iPhone. Not applicable: L19, L20, L25, L28, L31, L32, L36, L39.
`npm run lint` passes with the mock pages in place.
