# Design review: setup shared fixes for conferences and Meetings (mock-ups)

| | |
|---|---|
| **What was reviewed** | Mock-ups in `2026-12-10-setup-shared-fixes-mockups/` (56 screens): the one event page (published, just published, event day, weekly), the step bar's status, the pinned bar with two buttons, and the Event settings row, at 390, 820, 1440, and dark |
| **Stage** | Mock-ups before building |
| **Size** | Mock-up panel (it changes what the event page leads with): UX, UI, Content, Engineer, and the consultant |
| **Date** | 2026-12-10 |
| **Scope** | Owner S1: issue 448's items 1, 2, and 3, and Description on the Event settings row (docs/design-decisions/2026-12-10-setup-shared-fixes.md) |
| **Not reviewed** | Fields inside each step, failed-save and error messages, package limits, the booking page, emails |

## The consultant's verdict

Build after fixes. The event page now leads with the job (copy the link, see who booked, and on the day, who's now and
who's next), and most repeated status is gone from the setup steps. Two things block: the conference "don't fit" shot
promises to email the wrong number of families, and two screens disagree about who can see bookings. The change that
would help most: give each step state one fixed word, color, and icon everywhere. "Now" is never amber; amber always
means "you've been here and it's unfinished"; "Not saved yet" only when something typed would be lost.

## In short

- **2 findings block (severity 3), both with a clear fix, no owner question:** a mock-up slip in the conference counts,
  and untrue words about who sees bookings (the database is settled: the account's Hosts and the event's Co-hosts).
- **Fix in the mock-ups (A):** 19 findings, all inside the four items.
- **Already decided (B):** 3.
- **New behavior, for GitHub issues (C):** 3.
- **Owner questions (D):** 3, the designer's, with the panel's views added.

## Blocks people (severity 3)

### 1. The conference "don't fit" shot says 1 meeting and 2 families · severity 3 · found by 5 of 5 · **fix in the mock-ups**
- **Where:** `c-40-bar-dont-fit-390`
- **What happens:** The card says "1 booked meeting doesn't fit" and names only Liam Ortiz. The bar says "2 meetings
  don't fit" and the button "Save and email 2 families". The teacher can't tell how many families get an email.
- **Who it hurts:** The teacher with a 30-minute lunch, and families who get an email they didn't expect.
- **Standard:** Heuristics 1, 4, and 5
- **Already decided?** The built code takes all of these from one count (the Engineer checked), so only the mock-up is
  wrong.
- **Suggested fix:** Redraw c-40 with one count everywhere ("1 meeting doesn't fit", "Save and email 1 family"), and
  draw "I'll contact them myself" picked.
- **Bucket:** A

### 2. Two screens disagree about who can see bookings · severity 3 · found by 3 of 5 · **untrue words: fix**
- **Where:** `30-details-draft-390` ("Only your account's Hosts and this event's Co-hosts see who booked") against
  `23-event-page-event-day-other-host-390` ("Only the person who set up these meetings sees who booked"). The same
  untrue sentence ships today in `src/app/dashboard/events/[eventId]/conferences/meetings/not-teacher.tsx:20-24` and
  the comment at `src/lib/conference-access.ts:5-7`.
- **What happens:** Screen 23 shows another Host on the account seeing no names. The database says otherwise:
  `supabase/migrations/20261228000000_reschedule_meetings.sql:16-22` ("Who sees and manages bookings: the event's
  hosts and co-hosts") defines `is_conference_teacher` as `is_event_admin`. Another Host sees screen 22, with names.
- **Who it hurts:** The front office covering for a counselor, the PTO president handing off, and families trusting the
  privacy line.
- **Standard:** Heuristics 2 and 4; claims guardrails
- **Suggested fix:** Drop screen 23. One shared "who sees bookings" sentence (in kind-words.ts) for step 1, the
  not-the-teacher page, and the team panel. Fix the code comment. No privacy rule changes.
- **Bucket:** A (untrue words, as in M2)

## Should fix (severity 2)

### Fixes in the mock-ups (A)

**3. "Now" uses the warning style** · 3 of 5 · step status
- **Where:** `31`, `32`, `33-1440` ("◆ Now · …" in amber); `35-1440` (gray "Now")
- **Fix:** The step you're on is navy, "Now", no diamond, everywhere (phone list, 1440 labels, Publish). Amber ◆ only
  for a reached step that still needs something.

**4. "Not saved yet" on a blank step** · 3 of 5 · step status, pinned bar
- **Where:** `31`, `33`, `c-31` (amber "◆ Not saved yet" before anything is typed), against `30` ("Saves as you go")
- **Fix:** In setup, the bar says plainly what the step still needs, in neutral words ("Saves once you add your day and
  hours"). Amber "Not saved yet" only after something typed can't be saved yet, and on live edits (40, 42), where it's
  true.

**5. Step states differ only by color on phones** · UI only
- **Where:** the phone strip on `30`–`36`; green and amber are 1.35:1 apart, about 1.1:1 in dark
- **Fix:** A shape for each state (a ✓ cap on done, ◆ and a pattern on needs work, a taller current segment), and the
  "Needs work" line wherever a segment is amber.
- **Standard:** WCAG 1.4.1, 1.4.11

**6. The pinned bar's top edge changes with the number of buttons** · UI only
- **Fix:** The same 1 px border on every pinned bar, light and dark.

**7. Publish with two steps missing splits them, and its header shows hours that aren't set** · 4 of 5
- **Where:** `36-publish-two-missing-390`
- **Fix:** The card lists both ("2 steps before you can publish", each a link), the main button goes to the first, and
  the separate "Needs work" line drops on Publish. The header says "Day and hours not set yet" until they're saved, as
  the event page already does (`page.tsx:1511`). The header's placeholder hours are today's behavior and untrue, so
  they're fixed here.

**8. The weekly Today card shows on days with no meetings** · 4 of 5 (consultant 1)
- **Where:** `25-event-page-weekly-event-day-390`
- **Fix:** The Today card shows only on a meeting day (the weekly hours, less closed dates). Other days use 24's layout
  with "Next: Mon, Dec 14 · 2:00 PM · Ava Lopez" in the Your meetings row, and Copy booking link stays filled. The
  rest of the "every day is event day" problem stays [issue 449](https://github.com/cftrreanor/FieldCommandEvents/issues/449).

**9. Another Host's event-day page repeats a sentence** · 4 of 5
- **Where:** `23`. Resolved by finding 2: screen 23 goes.

**10. The published page dropped the time zone, hours, and address, and has no way to see the booking page** · 3 of 5
- **Where:** `20`–`22`, `24`, `c-20`–`c-22`, against `02` and `03`
- **Fix:** Hours and time zone on the Meeting times row ("Wed, Jan 20 · 8:30 – 11:50 AM Central"), the room or
  address on Where you'll meet, and a "See booking page" link (new tab) beside Copy booking link and QR code.

**11. The counts come from different places** · Engineer only
- **Where:** `20`–`25`; the event page counts every booking ever, Publish counts upcoming ones
- **Fix:** Upcoming bookings everywhere (`upcomingBookedCount`), and open times from what families can book
  (`conference_open_times`), so past times aren't "open".

**12. "Booking open" stays on when every time is booked or the last time has passed** · Engineer only
- **Fix:** The badge follows the open-times count ("Fully booked", "Booking closed").

**13. Today card states aren't drawn** · Engineer only
- **Fix:** Draw a gap between meetings, after the last meeting, none booked today, Now already marked met or no-show,
  and the event over. Build them as one tested function.

**14. The Today card and the day tab bar are two ways to one place** · Engineer only
- **Fix:** On the event page the tab bar and side rail don't show when the Today card does (the designer's spec says
  so; the build must follow it). Naming is owner question 2.

**15. The two-button bar wraps to three rows at 320 px or 200% zoom** · Engineer only
- **Fix:** Buttons in two equal columns, the Save label allowed to wrap.

**16. The just-published note isn't announced and comes back on reload** · Engineer only
- **Fix:** Add the note after the page loads (announced), then remove `?published=1` from the address.

**17. The whole page reloads every 30 seconds on event day** · Engineer only
- **Fix:** Refresh only the Today card; load the QR code only when opened.

**18. The Unpublished note runs four lines** · 2 of 5 (consultant 1)
- **Where:** `38-unpublished-people-booked-390`
- **Fix:** "Unpublished · New bookings are stopped" and "◆ The 4 people who booked keep their times but get no
  reminders", the rest behind ⓘ.

**19. "Your meetings" on conferences shows a name alone** · Content only
- **Where:** `c-22` ("Minh Nguyen")
- **Fix:** "Minh Nguyen's family", as elsewhere in the app.

**20. The Event settings row hides Unpublish under "and more"** · UX (Content raised the capital)
- **Fix:** "Description, Co-hosts, emails, and unpublish"

**21. The pinned bar on a live room change doesn't say who's told** · 2 of 5
- **Where:** `42-bar-place-changed-390`
- **Fix:** Words only, as M3 decided: the bar says "Nobody is emailed", and the note under the room box stays.
  Emailing people about a new place stays [issue 418](https://github.com/cftrreanor/FieldCommandEvents/issues/418).

### Already decided (B)

- **A step with saved work counts as reached** (Engineer 5): the spec already says so ("or it already holds something
  saved"). The other kinds' step bars drifting is S3 and [issue 456](https://github.com/cftrreanor/FieldCommandEvents/issues/456).
- **Step names against the event page's rows** (UX 10): finding 12 of the Meetings review, left in
  [issue 448](https://github.com/cftrreanor/FieldCommandEvents/issues/448) by S1.
- **"Duplicate event"** (Content, side note): the owner's own name for it (2026-11-20).

### New behavior, for GitHub issues (C)

- **Join a video meeting from the Today card** (consultant 7, UX 3): a "Join video" or room line on the Now row.
- **Cancel on live edits throws away changes without asking** (UX 7, consultant 12): today's behavior on every live
  step.
- **A security test that another Host can read bookings** (Engineer 1): the rule exists; a test would pin it.

### Owner questions (D)

**Q1. Rows instead of the card with buttons** (the designer's question 1; pattern rule 18). Reviewers liked the rows:
"The event page is about the job now" (consultant), "Share, then see who booked, then change setup" (UX). Recommend
yes, for conferences and Meetings, logged as a departure; volunteer events keep their cards.

**Q2. The event-day button's name** (the designer's question 2). The designer proposed "Your meetings" everywhere.
Content and UX found it a noun that no longer says what you do there (today's built page: "Run today's meetings: Who's
next, and mark each one met or a no-show"). Recommend keeping today's "Run today's meetings" on the Today card's
button, with "Mark each one met or a no-show" under it, and renaming nothing.

**Q3. Tell people on Details that Description is in Event settings** (the designer's question 3). Recommend not now:
add it to issue 448.

## Polish (severity 1)

- Desktop step labels: the current one sits 3 px low (UI)
- The kind of event isn't shown on its page any more: add it to the date line (UI, consultant)
- Today card: "Now" stronger than "Next"; "Updated just now" under the heading, not 700 px away (UI, consultant)
- The booking bar's empty track is too faint; give it a name for screen readers (UI, consultant)
- Desktop page is one very wide column: cap it at about 760 px (consultant)
- Partly saved: lead with "◆ 3 boxes to fix", then "Everything else is saved"; ▲ matches the fields (UI, consultant, UX)
- "Needs work: Meeting times" is a link (UX)
- Publish keeps the Event settings link (UI, UX)
- The unselected radio ring is gray, not amber (UI)
- Two green signals on just published; "Published" repeats the badge (UI, Content)
- The booking link breaks at odd points (UI)
- Just published with 0 booked, drawn (UX)
- After the last meeting, drawn (UX; part of 13)
- "Add where you'll meet" up to four times on 35; "Details" and "Event details"; "After you save, Your meetings lists
  them first" (Content)
- Live regions read whole lists; going offline isn't announced (Engineer)
- Time fields open the number keypad (consultant; check, it may be the mock-up's keyboard picture)

Dark mode's white secondary text (UI) is the token's own choice (`globals.css:18`), not a finding.

## What's working well

- The event page leads with one filled "Copy booking link", and on the day the filled button moves to the Today card
- The Today card answers who's now, who's next, and how many are left, from 390 to 1440 and in dark
- Each status is said once in setup (06–08 against 31, 34, 35); the step bar is the one tracker
- Publish, not ready: one card, one missing item, a button named for the fix, "People can't see it yet"
- The two-button bar gives its status a full line, and with the keyboard up the field stays visible
- Buttons say what happens: "Publish and open booking", "Save and email 2 people", "Publish again"
- "Families" on conferences and "people" on Meetings throughout; Oxford comma and no exclamation points hold
- The Event settings row is true: Description, Co-hosts, and emails all open from it

## By role

- **Consultant:** the two blockers; the clearest statement of the one-style-per-state fix; the lost time zone and
  booking-page preview.
- **UX:** Unpublish hidden under "and more"; Cancel with no confirm; step names against event page rows.
- **UI:** color-only states (measured contrast), the pinned bar's border, the pixel-level polish list.
- **Content:** "Minh Nguyen's family"; the verb on the event-day button.
- **Engineer:** the privacy rule from the migration; counts from two places; the badge; the undrawn Today states;
  the reload, refresh, and 320 px problems. Disagreed with no one.

## Acceptance criteria

- Given another Host on the account, when they open the event on event day, then they see names (as screen 22).
- Given a conference with 1 meeting that doesn't fit, then the card, question, bar, and button all say 1.
- Given a weekly event on a day without meeting hours, then there's no Today card and Copy booking link is filled.
- Given step 2 of 4 just opened, then nothing on the screen is amber.
- Given two steps missing on Publish, then the card names both and the header has no hours.

## Limits

This is an AI review, not testing with real people. For the two severity 3 findings, try the event page with two or
three real organizers before launch: one who publishes, and one who covers on the day.
