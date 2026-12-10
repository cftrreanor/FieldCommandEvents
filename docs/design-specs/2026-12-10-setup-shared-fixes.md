# Setup shared fixes for conferences and Meetings (2026-12-10)

**Scope in one line (owner, S1):** one event page, plain steps until reached with each status said once, a pinned bar
that doesn't squeeze its status, and Description named on the Event settings row, for parent-teacher conferences and
Meetings (`event_type` "conference" and "meeting"), which share this code.

Phase: **Design** (mock-ups, before the panel). Decisions: `docs/design-decisions/2026-12-10-setup-shared-fixes.md`
(S1–S3). Findings: `docs/design-reviews/2026-12-10-meetings-setup-mockups.md` (1, 6, 8, 9, 14, 15, and the designer's
D4). Mock-ups: `docs/design-reviews/2026-12-10-setup-shared-fixes-mockups/` (README lists every screen; screen numbers
below are its file numbers).

**Interface only.** Same fields, rules, saves, emails, and database. Nothing here adds a migration, an RLS change, or a
security-definer change. Everything else in issue 448 (failed-save reasons, end-before-start, "Publishing…", package
dead ends and "plan"/"package", finding 12, the other small items) stays there. Volunteer events and band contests
don't change (S3; issue 456 brings volunteer events in line later).

## 1. Which pages change

| Page | Code today | Changes |
|---|---|---|
| Event page, published (host) | `page.tsx` full layout with Links to share and the Conferences/Meetings card; `ConferencePublishedView` only with `?published=1` | One layout for both (section 2) |
| Event page, draft and unpublished (host) | `ConferencePublishStep` | Step bar only (section 3); the page itself unchanged |
| Event-day tab bar and side rail | `event-day-nav.tsx` `DayBar`, `DayRail`; `event-day-actions.ts` | On a conference's or meetings event's own event page, the Today card takes their place; everywhere else they stay, renamed "Your meetings" (section 2.4) |
| Step bar | `volunteer-steps.tsx` (`conference` branch only) | "Not yet" until reached; no status in the header (section 3) |
| Pinned bar | `setup-parts.tsx` `SetupBar` | Two buttons on a phone: status on its own line (section 4) |
| Left-out bar words | `conference-steps.tsx` `LiveBar` `problem` | "2 don't fit" becomes "2 meetings don't fit" (section 4) |
| Event settings row | `ConferencePublishedView` rows | "Description, co-hosts, emails, and more" (section 5) |

Non-host team members' view of a conference event page is unchanged (they don't see the bookings card today either).

## 2. One event page (findings 1, 8, D4)

The page a host sees for a published conference or meetings event is the **just-published layout**, every time: right
after publishing and on every return. The full event-page layout (badges, Links to share, the card with four buttons,
the setup-complete rail) is no longer used for these two kinds. Arriving from Publish adds one note at the top; that is
the only difference.

### 2.1 Layout, top to bottom (screens 20, 21, c-20, c-21)

1. `← My events` (44 px link).
2. Event name (h1). Under it, one line: date and place, as `ConferencePublishedView`'s `sub()` gives it today
   ("Wed, Jan 20 · Cedar Ridge High"; weekly "Mon, Nov 30 – Wed, May 26 · Cedar Ridge High"). No second time range, no
   "CST", no badges row (the booking card says the state). The "Last change" line (`SavedBy`) stays under it when there
   is one.
3. **Only on arrival** (`?published=1`): the green note, unchanged: "✓ Published. People can book now" / "Nobody was
   emailed. Share your link when you're ready" ("Families can book now" for conferences). `role="status"`.
4. **Only on event day:** the Today card (2.3).
5. **Booking card**: `Booking open` badge and "Your booking page"; "Copy booking link" (filled; outline on event day,
   when the Today card has the filled button); "QR code" (outline, opens the code and "Download QR code", as today); the
   link written out, breaking only after "/".
   - Phone: the two buttons stack, full width. From 640 px: side by side, their own width.
6. **Your meetings** row (not on event day, when the Today card holds it): "Your meetings", then one line of counts,
   then a thin fullness bar.
   - One day: "4 booked · 2 open times", bar at 67 %. The counts are today's (`conferenceBookedCount` and
     `meetingStarts`), the same numbers as today's card. `role="progressbar"`, `aria-label="Meeting times booked"`.
   - Weekly: "3 booked", no bar (today's weekly card has no total either).
   - No bookings yet: "No one has booked yet" and an empty bar ("0 booked · 6 open times" is also true; the words read
     calmer). Weekly: "No one has booked yet", no bar.
7. **Rows**, one list (each a 44 px+ link with a chevron, named exactly like its step):
   - Meeting times: one day "Wed, Jan 20 · 6 times · 8:30 AM – 11:50 AM"; weekly "Mondays 2:00 PM – 3:30 PM ·
     Wednesdays 2:00 PM – 3:30 PM" (`weeklySummary`).
   - Where you'll meet: "In person, video, or phone call" (`modesLabel`).
   - More options: one day "Contact email"; weekly "Days off and contact email" (as built; finding 12 stays in 448).
   - Event settings: "Description, co-hosts, emails, and more" (section 5).
8. Anything today's full page puts under Links to share for these kinds keeps its place under the booking card: the
   live announcements line and a duplicated event's "not emailed" line. (Neither shows in the mock-ups' data.)

Widths: one centered column, `max-w-3xl` (768 px) at 820 and 1440 (screens 20-820, 20-1440), with the spacing standard's
values (SP1). No side rail at any width.

### 2.2 One booking link

Everywhere on the page, and in the QR code, the link is `{getOrigin()}/e/{slug}/book`: the address every booking email
already uses. `/e/{slug}` still redirects there, so links already shared keep working. Never typed into the page; always
built from the site's own address.

### 2.3 The Today card (event day; screens 22–25, c-22)

Shown first (after the arrival note) when today's rule says it's event day (`isEventDay`, unchanged: issue 449 will
narrow it for weekly events; screen 25 shows how the card reads on a weekly day with nothing booked).

- 2 px brand border, as the side rail has today. Heading "Today" (h2), and on the same line the live line from
  `AutoRefresh status` ("Updates on its own · Updated just now"), which refreshes the page every 30 seconds as today.
- **The person who set the meetings up** (`isConferenceTeacher`; they alone can read who booked):
  - "Now" and the meeting under way: "9:00 AM · Minh Nguyen · Video" (only while one is under way).
  - "Next" and the next booked meeting today: "11:00 AM · Jacob Reyes · In person". The way to meet shows only when
    the event has more than one, as Your meetings does. Conferences show the child's name, as Your meetings does.
  - One line of counts: "4 booked today · 2 open times" (weekly: "2 booked today").
  - One filled button: **Your meetings**. Full width on phones.
  - Nothing booked today (weekly): "Next" names the next booked day: "Mon, Dec 14 · 2:00 PM · Ava Lopez", and the line
    says "No meetings booked today · 3 booked in all".
  - After the last meeting today: no Now or Next; the line says "Today's meetings are done · 4 booked". Button stays.
  - Nobody booked: "No one has booked today". Button stays (it shows the open times).
- **Another Host or Co-host** (screen 23): no names, no button (their Your meetings page has only the count): "4
  meetings booked today. Only the person who set up these meetings sees who booked".
- The Now and Next lines come from the same rule Your meetings already uses (`status` "now" and `nextBooked`). Reading
  them is a read the host can already do; nothing new is stored.

**One name, one way in.** The day's place is called **Your meetings** everywhere: the Today card's button, the phone
tab bar (`DayBar`, today "Run meetings"), the side rail on other pages (`DayRail`, today "Run today's meetings"), and My
events' event-day link (today "Run today's meetings"). The hint stays "Who's next, and mark each one met or a no-show".
On the event page itself, for these two kinds, the side rail and the phone tab bar don't show (the Today card is that
way in, so the page has one). On every other page of the event they stay as today, renamed.

### 2.4 Why this layout (and D4)

- It's the layout the organizer has just seen, so coming back finds the same page (finding 1). It drops two layouts'
  worth of differences: Links to share vs Your booking page, "Copy link" vs "Copy booking link", two link forms.
- D4 (the card's buttons squeezing its summary at 1440) goes away with the card: rows have no side-by-side buttons. At
  1440 the rows are full column width (screen 20-1440 next to before 03).
- On event day the filled button is in the Today card, so the booking card's Copy is an outline: one filled button per
  screen (pattern rule 16).

### 2.5 States

| State | What shows | Screens |
|---|---|---|
| Draft | The Publish step, unchanged except the step bar (section 3) | 35–37 |
| Just published | The one page plus the arrival note | 21, c-21 |
| Published | The one page | 20, c-20 |
| Event day | Today card first; Copy outline; no Your meetings row | 22, c-22 |
| Event day, not the organizer | Today card with the count and who sees names | 23 |
| Weekly | Weekly words in Your meetings and Meeting times | 24, 25 |
| Unpublished with bookings | The Publish step with today's "Unpublished" note and Your meetings row, unchanged except the step bar | 38 |
| Over (after the last day) | The same page, order unchanged; the Today card doesn't show | not drawn |
| Dark | Same tokens; the 2 px brand border uses `border-brand` (light blue in dark, as the rail) | 20, 22, c-22 dark |

## 3. Step status: plain until reached, said once (findings 14, 15; owner S2)

Applies to the step bar when `conference` is set (conferences and Meetings). The volunteer and band bars don't change.

### 3.1 Plain until reached

A required step is **reached** when any of these is true:
- it comes before the step you're on;
- you're on Publish (trying to publish);
- it already holds something saved (Meeting times: a day or weekly hours saved; Where you'll meet: a way to meet
  picked). From today's setup facts; nothing new stored.

| Step | Not reached | Reached |
|---|---|---|
| Done | ✓ green "Done" | ✓ green "Done" |
| Still needs something | Plain: outlined strip, muted "Not yet" | Amber strip, "◆ Add where you'll meet" |
| Optional (More options) | Dashed strip, "Optional" | Same |

So right after step 1, Meeting times and Where you'll meet are plain (screens 30, 31, c-31), and nothing on the page is
amber except what's on the page itself. Skip Meeting times with Next and it turns amber on the next step (33). On Publish
every missing step is amber (35, 36). The screen-reader names follow: "Where you'll meet: Not yet".

In dark mode the plain strip is the outlined `border-field-border` bar, 1.5 px (it was 1 px), so a step still to do
doesn't vanish (31-dark, 35-dark). Measure it at 3:1 against the page in the build; if it falls short, that's finding 36
in issue 448, not a reason to tint it amber.

### 3.2 Each status said once

On phones (under 1024 px) the top of a step page today says the step's status in the header ("Step 2 of 4: Meeting times
· ◆ Add your day and hours") and the pinned bar says it again ("◆ Not saved yet · Add your day and hours"), with "◆ Needs
work: …" between them (before 06, 07, 08).

- **The header names the step and its place, nothing more:** "Step 2 of 4: Meeting times", at every width.
- **The pinned bar is where a step's own status lives** (it's the one save status, K2, always in view on a phone).
- **"◆ Needs work: …" under the strip** names only other steps that are reached and still need something. On Publish
  it leaves out the step the card already names; with one step missing it doesn't show at all (35), with two it names
  the second (36: the card says "Add your day and hours", the line "Needs work: Where you'll meet").
- **The lists say "Now" with the bar's words.** In "See all steps" (32) and the desktop step list (31-1440), the step
  you're on says "Now · Add your day and hours", in the same words as the bar, read from the same place
  (`step-status`). Rule 5's "Now ·" stays; those lists are where every step's status is listed, not a repeat at the top.

**The C3 tension, resolved.** The conference built check made the header repeat the bar's warning (C3) because the
header once said "Done" in green while the bar said "Not saved". This spec keeps C3's point (they never disagree) and
drops the repeat:
- the header has no status, so there's nothing to disagree with;
- the step you're on always has the "Now" strip (brand), never green or amber, whatever its save state;
- every list that does say this step's status reads the bar's own words from `step-status`, so a "Not saved" or
  "Partly saved" in the bar is what the lists say too (34: bar "◆ Everything else is saved / Fix the 3 boxes marked ▲",
  header just the step).

Desktop (1024 and up) keeps the four-across step list under the header, with each step's words under its name; the
header row keeps the Event settings link on the right.

## 4. The pinned bar with two buttons (finding 9)

Today at 390, a bar with two buttons (Cancel and Save) squeezes its words into a column one or two words wide ("◆ 2 /
don't fit / Not / saved / yet", before 09).

**Under 640 px, when the bar has two buttons:**
- The words get their own full-width line on top: the first line and the second joined by " · " ("◆ 2 meetings don't
  fit · Not saved yet"; "◆ Not saved yet · Nothing changes until you save"). At most two lines at 390.
- The buttons share the row under it: the outline one at its own width on the left, the filled one taking the rest.
  Both 44 px tall.
- With the keyboard up, the second part of the words steps aside (`kb-hide`), so it's one line of words and one row of
  buttons (41). The bar still sits on the keyboard (`--pin-bottom`).
- `role="status"` stays on the words only.

**One button, or 640 px and up:** unchanged (words on the left, button on the right; 40-820, 40-1440).

Words: the left-out bar says **"2 meetings don't fit"** (was "2 don't fit"), for both kinds; "meetings" is the noun on
both kinds' pages. The button keeps today's words ("Save and email 2 people", "…2 families").

Built in `SetupBar` (it decides from the action having two buttons, or a `stack` prop the two callers pass: `LiveBar`
with Cancel). Volunteer and band bars that never have two buttons look the same as today; any that do get the same
layout, which only adds room.

## 5. Event settings names Description (finding 6)

The Event settings row on the event page says **"Description, co-hosts, emails, and more"** (was "Co-hosts, emails,
and more"). What's actually in Event settings for these kinds, in its menu's order:
- Event details: name, time zone, **description**, and (conferences) asking for the child's name;
- Team setup: co-hosts;
- Email settings: emails;
- Publishing and more: unpublish, duplicate, delete.

Every word is true, in the menu's order; "and more" covers name, time zone, and publishing. Same words for both kinds.

## 6. Exact words

| Where | Words |
|---|---|
| Arrival note | "✓ Published. People can book now" / "Nobody was emailed. Share your link when you're ready" ("Families" for conferences; unchanged) |
| Booking card | "Booking open", "Your booking page", "Copy booking link", "QR code", "Download QR code", "Booking link copied" (unchanged) |
| Your meetings row | "Your meetings"; "4 booked · 2 open times"; weekly "3 booked"; none "No one has booked yet" |
| Today card | "Today"; "Now"; "Next"; "4 booked today · 2 open times"; "No meetings booked today · 3 booked in all"; "Today's meetings are done · 4 booked"; "No one has booked today"; "Your meetings"; other host: "4 meetings booked today. Only the person who set up these meetings sees who booked" |
| Event-day jobs | "Your meetings" (tab bar, rail, My events); hint "Who's next, and mark each one met or a no-show" |
| Event settings row | "Description, co-hosts, emails, and more" |
| Step bar | "Step 2 of 4: Meeting times"; "Not yet"; "Done"; "Optional"; "◆ Needs work: Where you'll meet"; lists "Now · …" in the bar's words |
| Pinned bar | "◆ 2 meetings don't fit · Not saved yet"; others unchanged |

No exclamation points, Oxford comma, no periods on labels, buttons, or the one-line notes; the product name only from
`src/lib/brand.ts` (none of these lines needs it).

## 7. Accessibility

- Today card: a `section` labeled by its "Today" heading; Now and Next as a description list; the live line is
  `AutoRefresh`'s own. The filled button is a link named "Your meetings".
- Progress bar in the Your meetings row: `role="progressbar"`, values 0–100, `aria-label="Meeting times booked"`; the
  counts are in words beside it (not color alone).
- Step bar: status in words on every step (Done, Not yet, Optional, what it needs), never color alone; the strip links'
  names carry it ("Where you'll meet: Not yet"). The step you're on keeps `aria-current="step"`; its words for screen
  readers are the bar's ("Meeting times: Now · Add your day and hours").
- Pinned bar: 44 px buttons, `role="status"` on the words; stacked order is words, then Cancel, then Save (reading and
  tab order match).
- Every row and button 44 px or taller; nothing scrolls sideways at 390; focus rings unchanged.
- Dark: checked in 20, 22, c-22, 31, 34, 35, 40 dark.

## 8. Departures from earlier decisions

| Earlier | This spec | Why |
|---|---|---|
| Setup pattern rule 18 ("a card named like its step… a bar and two counts, and a button"), and today's event page for these kinds | Rows named like the steps, with Your meetings' bar and two counts in its row | Finding 1: one page, the one the organizer has just seen. Rule 18's bar and counts are kept; the buttons become rows. **Needs the owner's yes** (open question 1) |
| CS4 / built: two layouts (just published vs return) | One | Finding 1, S1 |
| M2: D4 dropped, cards kept matching | The card goes for both kinds | S1 puts D4 in scope; removing the card fixes it for both |
| C3 (header repeats the bar's warning) | Header says no status; lists read the bar's words | Finding 15 and lesson L29; keeps C3's aim (section 3.2) |
| 2026-11-08: amber bars and "2 steps need work" in words | Amber only once reached or on Publish | Owner S2 (pattern rule 5 already updated) |
| Pattern rule 13 ("the pinned bar… stays one line on phones") | Two rows (words, then buttons) when it has two buttons | Finding 9; the offline bar already stacks. Log in the decisions file |
| Event-day jobs "Run today's meetings" / "Run meetings" | "Your meetings" | Finding 8: one name for one place. Words only |
| Desktop setup-complete rail on published events | Not on these two kinds' event page | One tracker; setup is over once it's published, and the page is one column |

## 9. Open questions for the owner

1. **Rows instead of the card with buttons (setup pattern rule 18) for these two kinds?** The one event page uses the
   just-published rows; Your meetings keeps the bar and two counts. **Recommendation: yes**, logged as a departure for
   conferences and Meetings. Volunteer events keep their cards.
2. **Rename the event-day "Run today's meetings" / "Run meetings" to "Your meetings" everywhere, My events included?**
   It's one place with three names today. **Recommendation: yes**, words only.
3. **Tell people on the Details step that Description is in Event settings?** The owner's ask was the row (published
   page). A draft organizer never sees that row; the step bar's Event settings link is the way there. **Recommendation:
   not now**; add it to issue 448 with finding 18 (Event settings on Publish), so the scope stays as asked.

## 10. Lessons self-check (docs/design-lessons.md)

| Lesson | Check |
|---|---|
| L1, L26 | Counts worked out from the sample: 6 times (8:30 to 11:50, 20 min, 10 between, assembly 10:00–10:30), 4 booked, 2 open, 67 %; conference 4 of 10 times (3:00 to 6:45, 15 min, 5 between, dinner 5:00–5:30) |
| L5 | Your meetings is one name for one place; Event settings, Meeting times, Where you'll meet, More options named as their steps |
| L9 | Amber only for reached steps, Publish, unsaved work, and the left-out choice |
| L12 | 44 px targets; status in words on phones; nothing sideways at 390 |
| L13 | One filled button per screen (Copy outline on event day) |
| L15, L18 | Same rows as the just-published page approved in CS4; sibling steps keep one bar |
| L16 | Today card shows names only to the person who set it up, as the database allows; others told who sees them |
| L21, L40 | Bar never covers the last line; keyboard shot 41 |
| L29 | Each status once at the top of a phone screen; no green above an amber blocker (the arrival note shows only on a published page) |
| L34 | Today card's live line says when it was read |
| L37 | Act-on lines at most two lines at 390 |
| L39 | Link written out, site once, breaks after "/" only |
| L44 | Builder differences go to the owner before the built check |

Seen and left (out of scope): the Publish step's subtitle shows a draft's stored placeholder hours ("8:30 AM – 12:00 PM")
before times are saved (36; today's `sub()`), and the conference Details privacy line (filed earlier).
