# Setup shared fixes for conferences and Meetings (2026-12-10)

**Scope in one line (owner, S1):** one event page, plain steps until reached with each status said once, a pinned bar
that doesn't squeeze its status, and Description named on the Event settings row, for parent-teacher conferences and
Meetings (`event_type` "conference" and "meeting"), which share this code.

Phase: **Design, round 3** (after the round 2 light check). Decisions: `docs/design-decisions/2026-12-10-setup-shared-fixes.md`
(S1–S8). Findings: round 1 from `docs/design-reviews/2026-12-10-meetings-setup-mockups.md` (1, 6, 8, 9, 14, 15, and
the designer's D4); round 2 from the panel report `docs/design-reviews/2026-12-10-setup-shared-fixes-mockups.md`
(findings 1–21 and the polish list, all taken under S7). Mock-ups:
`docs/design-reviews/2026-12-10-setup-shared-fixes-mockups/` (README lists every screen; screen numbers below are its
file numbers).

**Interface only.** Same fields, rules, saves, emails, and database. Nothing here adds a migration, an RLS change, or a
security-definer change. Everything else in issue 448 (failed-save reasons, end-before-start, "Publishing…", package
dead ends and "plan"/"package", the other small items) stays there. Volunteer events and band contests don't change
(S3; issue 456 brings volunteer events in line later). Issue 449 (which days count as event day for weekly events)
stays open, and under S8 this spec no longer changes it (see Round 3). Issues 457 (join
video from the Today card) and 458 (Cancel asks before discarding) are out of scope and not drawn.

## Round 3: interface only (owner S8)

**The rule for this piece:** same fields, rules, saves, emails, database, and who sees what as the live app today. Every
count and status on these pages is one the live page already works out. A change that would break this rule is a
question for the owner, not part of the build. Round 3 overrides anything below that says otherwise.

What S8 takes back out of round 2 (both stay as they work today):
- **R1, counts.** "Booked" and "Open times" stay as the live page counts them (`page.tsx`, "Open times": the day's
  times minus bookings), not `upcomingBookedCount` or `conference_open_times` (2.2's first two bullets are withdrawn).
  The badge: "Booking open" as today; "Fully booked" when that count reaches 0; "Booking closed" once the event's last
  day has passed. Weekly events show no open-times count, as today. Making the counts match what families can book is
  [issue 469](https://github.com/cftrreanor/FieldCommandEvents/issues/469).
- **R2, event day.** A weekly event counts as event day every day of its date range, as today ([issue 449](https://github.com/cftrreanor/FieldCommandEvents/issues/449)), so its
  Today card shows on those days. 2.3's "When it shows" is withdrawn; 24 is drawn before the weekly event's first day.

The light check's other findings, all interface (mock-ups in `round-3/`, four sheets):

| # | Change | Sheet |
|---|---|---|
| R3 | The main action follows the day: after the last meeting, an outline "See today's meetings"; if any aren't marked, "Run today's meetings" stays filled with "1 not marked yet" under it; nobody booked today, Copy booking link is the filled button and Run is an outline | A |
| R4 | Your meetings stays on meeting days, short, under the Today card ("4 booked"; weekly "5 booked · Next after today: Mon, Jan 11") | A |
| R5 | Event over: Your meetings first ("4 meetings · 3 met, 1 no-show"), the booking card one line ("Your booking page · Booking closed · See booking page ↗"), no Copy or QR. After the 30-day deletion: "Meeting details were deleted 30 days after the event" | B |
| R6 | "Open times" means one thing everywhere: the live count. "No one has booked today · 6 open times" (no "left") | A |
| R7 | One phrase per step at every width: "Add your day and hours", "Choose how you'll meet" (step bar, phone "Needs work" line, Publish card, bars) | D |
| R8 | Unpublished: "The 4 people who booked keep their times. Reminders aren't sent while it's unpublished" and "See who booked" (to Your meetings). True today: the daily reminder job sends only for published events (`api/cron/daily`) | C |
| R9 | "Save, I'll contact 1 family" becomes "Save without emailing" (the same action) | D |
| R10 | Two-button bar: Cancel takes its own width, the main button the rest, on one line; under 360 px they stack, main first | D |
| R11 | Booking card buttons: under 400 px each has its own row, so "See booking page ↗" never wraps | A |
| R12 | Now and Next: time and name on line 1, how they meet on line 2 | A |
| R13 | "✓ Met" in green inside the row (No-show in muted words); the Now line dims once marked | A |
| R14 | Published note green; Unpublished note neutral with its warning inside it | C |
| R15 | Every pinned bar has the same top line; with a second line of status, a one-button bar stacks like the two-button bar on phones | D |
| R16 | No change: Next is outlined while a step has nothing saved, as setup pattern rule 11 says; filled once saved | — |
| R17 | "3 boxes to fix" has a 44 px "Go to the first one" link; each press moves to the next box still marked | D |
| R18 | Today card states drawn from what the app already knows: not marked after the last meeting (A); a phone-call meeting shows "Phone call" (A); a meeting running long stays Now until the next one's start time, then Next becomes Now; a booking canceled today drops from Now, Next, and the count when the card updates | A |
| R19 | A new Meeting times step's bar says what the live bar says: "Not saved yet · Add your day and hours" (it saves nothing until the day and hours are in); Where you'll meet: "Not saved yet · Choose how you'll meet" | D |
| R20 | Who sees bookings, wherever it's said (Details, Your meetings): "Only your account's Hosts, this event's Co-hosts, and the people you've chosen to notify see who booked". True today: notification addresses get booking emails with names (`conference-bookings.ts`) | build |

Polish taken: "Published · People can book now"; the year shows when it isn't this year; weekly hours in one line
("Mondays and Wednesdays, 2:00 PM – 3:30 PM") when the days share hours; the phone "Needs work" line says what's
missing; "Nothing else is needed to publish"; the booking card title matches the other card titles; the Today card shows
its time zone and an offline line ("Offline · Showing what was true at 9:02 AM"); the published note goes away when the
page is left or reloaded. Left for the build, as words only: "Liam Ortiz's family" in the "don't fit" list, "After you
save, they show first in Your meetings", and 37's date line keeping "Meetings". Not taken: the hyphen spacing (a font
fallback in today's build too) and time fields cut off at 320 px (shared field, every kind; for an issue).

Checked by Claude against the design-lessons self-check (quick-fix level: fixes the owner already approved). Not
re-reviewed by the panel.

### Canvas comments (owner S9, S10, S11)

- After the last meeting with one not marked: the card asks "Did [name] come to the [time] meeting?" with a filled "Log who came" button
- Your meetings has no progress bar on conferences and Meetings (volunteer events: still open)
- When booking has closed, the booking card is one row: "Your booking page" with "Booking closed" and ↗
- Publish while unpublished: no second "See who booked" link. "Preview the booking page ↗" is a plain link that opens a new tab
- Email is mentioned only when the organizer chooses whether to send one, or when affected people would expect one (L50). Removed from the published note, the ⓘ on Unpublished, "When you publish again", and the Place bar with nobody booked. The unpublished warning says families "keep their times and aren't told it's unpublished". The live conference-publish.tsx lines change to match. The rest of the app is issue 470
- Meeting times (conferences): while Every week is locked because families booked, it shows the lock and the reason only, without the "Paid package" badge (S11)

## Round 2 changes (panel findings, owner S4–S7)

| Finding | What changed |
|---|---|
| 1 | c-40 redrawn with one count: card, bar, and button all say 1 ("1 meeting doesn't fit", "Save and email 1 family"). New c-43: "I'll contact them myself" picked ("Save, I'll contact 1 family") |
| 2 | Screen 23 removed. One shared sentence for who sees bookings, from the database rule (section 5.1), used on step 1, the not-the-teacher page, and the Team setup panel; the `conference-access.ts` comment fixed |
| 3 | The step you're on is navy, "Now", no ◆, at every width (31, 32, 33-1440, 35-1440) |
| 4 | Setup steps nobody has typed into get a neutral bar ("Saves once you add your day and hours"); amber "Not saved yet" only when something typed can't save yet, and on live edits (section 4.2) |
| 5 | Each step state has its own shape on the phone strip, and the "Needs work" line shows wherever a segment is amber (section 3.3) |
| 6 | Every pinned bar has the same 1 px top border, light and dark |
| 7 | Publish lists every missing step, each a link; the main button goes to the first; no separate "Needs work" line on Publish; the header says "Day and hours not set yet" (35, 36) |
| 8 | The Today card shows only on a meeting day. A weekly event's other days use the normal layout, with "Next:" in the Your meetings row and Copy filled (24, 25) |
| 9 | Resolved by 2 |
| 10 | Meeting times row gets the hours and time zone; Where you'll meet gets the room or address; "See booking page" (new tab) joins Copy and QR code |
| 11 | Counts are upcoming bookings (`upcomingBookedCount`) and open times families can still book (`conference_open_times`) |
| 12 | The badge follows the counts: "Booking open", "Fully booked", "Booking closed" (20, 20b, 20c) |
| 13 | Today states drawn: between meetings (26), Now marked met (27), after the last meeting (28), none booked today (29), event over (20c). One tested function (section 2.4) |
| 14 | On the event page the day tab bar and side rail are hidden while the Today card shows (build note, section 2.4) |
| 15 | Two-button bar: two equal columns, the label may wrap (40-320, 22-320) |
| 16 | The just-published note is added after load (announced) and `?published=1` is removed from the address |
| 17 | Only the Today card refreshes; the QR code loads when opened |
| 18 | Unpublished note: two lines, the rest behind ⓘ (38) |
| 19 | Conferences say "Minh Nguyen's family" on the Today card |
| 20 | Event settings row: "Description, Co-hosts, emails, and unpublish" |
| 21 | Live room-change bar: "Not saved yet · Nobody is emailed" (42) |
| S4 | Rows approved as a departure from pattern rule 18 for these two kinds |
| S5 | No rename. Today card button "Run today's meetings", with "Mark each one met or a no-show" under it. Round 1's "Your meetings" rename of the tab bar, rail, and My events is dropped |
| S6 | Details step gets one line: "Add a description for your booking page in Event settings" (30, c-30) |
| Polish | Section 9 lists each item with what changed, or why it's left |

## 1. Which pages change

| Page | Code today | Changes |
|---|---|---|
| Event page, published (host) | `page.tsx` full layout with Links to share and the Conferences/Meetings card; `ConferencePublishedView` only with `?published=1` | One layout for both (section 2) |
| Event page, draft and unpublished (host) | `ConferencePublishStep` | Missing-steps card (section 3.4), Unpublished note (section 2.6), step bar (section 3) |
| Event-day tab bar and side rail | `event-day-nav.tsx` `DayBar`, `DayRail`; `event-day-actions.ts` | Hidden on these kinds' own event page while the Today card shows; unchanged everywhere else, names unchanged (S5) |
| Step bar | `volunteer-steps.tsx` (`conference` branch only) | Plain until reached; navy "Now"; a shape per state; no status in the header (section 3) |
| Pinned bar | `setup-parts.tsx` `SetupBar` | Two buttons on a phone: words on their own line, buttons in two equal columns; one border for all (section 4) |
| Setup bar words | `conference-steps.tsx` `DraftBar`, `LiveBar` | Neutral words on untouched steps; "1 meeting doesn't fit"; "Nobody is emailed" on a live place change (section 4) |
| Details step | `conference-steps.tsx` (Details) | Shared who-sees sentence; the description line (section 5) |
| Not the teacher | `conferences/meetings/not-teacher.tsx` | Shared who-sees sentence (section 5.1) |
| Team setup panel | `edit/page.tsx` (line 614) | Shared who-sees sentence (section 5.1) |
| Event settings row | `ConferencePublishedView` rows | "Description, Co-hosts, emails, and unpublish" (section 6) |

Non-host team members' view of a conference event page is unchanged (they don't see the bookings card today either).

## 2. One event page (round 1 findings 1, 8, D4; round 2 findings 8, 10–14, 16, 17, 19)

The page a host sees for a published conference or meetings event is the **just-published layout**, every time: right
after publishing and on every return. The full event-page layout (badges, Links to share, the card with four buttons,
the setup-complete rail) is no longer used for these two kinds (S4). Arriving from Publish adds one note at the top.

### 2.1 Layout, top to bottom (screens 20, 21, c-20, c-21)

1. `← My events` (44 px link).
2. Event name (h1). Under it, one line: **the kind of event**, then date and place: "Meetings · Wed, Jan 20 · Cedar
   Ridge High", "Parent-teacher conferences · Thu, Feb 11 · Cedar Ridge Elementary" (the kind's label from
   `event-types.ts`). Weekly: "Meetings · Mon, Nov 30 – Wed, May 26 · Cedar Ridge High". No badges row. The "Last change"
   line (`SavedBy`) stays under it when there is one.
3. **Only on arrival**: the published note (section 2.5).
4. **Only on a meeting day:** the Today card (2.3).
5. **Booking card**: the badge (2.2), "Your booking page", then the buttons:
   - "Copy booking link", full width. Filled, except when the Today card shows or booking isn't open (then outline, so
     the screen has one filled button).
   - Under it, two equal columns: "QR code" (opens the code and "Download QR code"; the image is made only then) and
     "See booking page ↗" (opens the booking page in a new tab; its name ends "(opens in a new tab)" for screen
     readers). Labels may wrap to two lines rather than squeeze.
   - The link written out, breaking only after "/" (`<wbr>` after each slash, each part `nowrap`).
   - From 640 px the three buttons sit in one row.
6. **Your meetings** row (not when the Today card shows; the card holds it): "Your meetings", one line of counts, then
   the fullness bar.
   - One day: "4 booked · 2 open times", bar at 67 %. The bar's empty track is `bg-field-border` (visible on the
     card in light and dark); `role="progressbar"`, `aria-label="Times booked"`, `aria-valuetext="4 of 6 times booked"`.
   - No bookings yet: "No one has booked yet · 6 open times" and an empty bar (21b).
   - Fully booked: "6 booked · 0 open times", full bar (20b).
   - Weekly: "3 booked", then "Next: Mon, Dec 14 · 2:00 PM · Ava Lopez" (conferences "…Ava Lopez's family"), no bar
     (a weekly event has no total). None booked: "No one has booked yet".
   - Event over: "No upcoming meetings · 4 past" (20c), no bar.
7. **Rows**, one list (each a 44 px+ link with a chevron, named exactly like its step):
   - Meeting times: "Wed, Jan 20 · 6 times · 8:30 AM – 11:50 AM", and a second line with the time zone: "Central Time".
     Weekly: "Mondays 2:00 PM – 3:30 PM · Wednesdays 2:00 PM – 3:30 PM" (`weeklySummary`), then "Central Time".
   - Where you'll meet: "In person or video" (`modesLabel`), and when in person is one of them, a second line with the
     room ("Room 214, purple hallway, third door on the left"), or the address when there's no room.
   - More options: one day "Contact email"; weekly "Days off and contact email" (as built).
   - Event settings: "Description, Co-hosts, emails, and unpublish" (section 6).
8. Anything today's full page puts under Links to share for these kinds keeps its place under the booking card: the
   live announcements line and a duplicated event's "not emailed" line. (Neither shows in the mock-ups' data.)

Widths: one centered column, **capped at 760 px** (`max-w-[760px]`) at 820 and 1440 (20-820, 20-1440), with the spacing
standard's values (SP1). No side rail at any width.

### 2.2 Counts and the badge (findings 11, 12)

Every number on the page is counted where the data lives, the same way Publish counts:
- **Booked** is upcoming bookings (`upcomingBookedCount` in `conference-access.ts`), not every booking ever. On a
  meeting day, the Today card's "booked today" counts all of today's bookings, past ones included (it's today's list).
- **Open times** are the times families can still book (`conference_open_times`), so a past time is never "open".

| Open times left | Badge | Copy booking link |
|---|---|---|
| 1 or more | "Booking open" (green, as today) | As 2.1 |
| 0, upcoming times all booked | "Fully booked" (neutral) | Outline |
| 0, the last time has passed | "Booking closed" (neutral) | Outline |

Neither "Fully booked" nor "Booking closed" is amber: nothing needs doing (L9).

### 2.3 The Today card (screens 22, 25–29, c-22)

**When it shows:** on a **meeting day**: a one-day event's day, or a weekly event's day of the week that has hours,
less its days off. On a weekly event's other days the page is the normal layout (24), with "Next:" in the Your
meetings row. Everything else about weekly event days (the tab bar and rail showing every day) stays issue 449.

Everyone the database lets see bookings sees the same card (section 5.1). There is no "other host" version.

- 2 px brand border. Heading "Today" (h2). Directly under it, the live line: "Updates on its own · Updated just now"
  (`AutoRefresh status`).
- **Now** (semibold, the larger line): "9:00 AM · Minh Nguyen · Video". **Next** (smaller, muted label): "11:00 AM ·
  Jacob Reyes · In person". The way to meet shows only when the event has more than one. Conferences say "Minh
  Nguyen's family", as elsewhere (finding 19).
- One line of counts: "4 booked today · 2 open times".
- One filled button: **Run today's meetings** (S5), full width on phones, and under it "Mark each one met or a
  no-show".

States, all from one function (2.4):

| State | Now | Next | Count line | Screen |
|---|---|---|---|---|
| A meeting under way | "9:00 AM · Minh Nguyen · Video" | the next booked | "4 booked today · 2 open times" | 22 |
| Under way, already marked | the same, with "Met" or "No-show" after it (in words) | the next booked | same | 27 |
| Between meetings | not shown | the next booked | "4 booked today · 1 open time" | 26 |
| After the last meeting | not shown | not shown | "Today's meetings are done · 3 met, 1 no-show" | 28 |
| No one booked today | not shown | not shown | "No one has booked today · 4 open times left" | 29 |
| Weekly meeting day | "2:00 PM · Ava Lopez · In person" | "2:30 PM · Ella Brooks · Video" | "2 booked today · 1 open time" | 25 |
| Event over (the day after) | no card | | Your meetings row: "No upcoming meetings · 4 past"; badge "Booking closed" | 20c |

The button stays in every state (it's where the open times and the day's list are).

### 2.4 Build notes (findings 13, 14, 16, 17)

- **One tested function.** `todayCard(bookings, times, now)` returns `{ now?, mark?, next?, count }` (or nothing when
  it isn't a meeting day), from the same rule Your meetings already uses (`status` "now" and `nextBooked`). Unit tests
  for each row of the table above, plus a weekly day off and the time zone boundary.
- **One way in.** On these two kinds' own event page, `DayBar` and `DayRail` don't render while the Today card shows.
  On every other page of the event they stay as today, with today's names ("Run meetings" in the tab bar, "Run
  today's meetings" in the rail and My events; S5).
- **Refresh only the card.** The Today card is its own client piece that re-reads every 30 seconds; the rest of the
  page doesn't reload. The QR code image is made only when "QR code" is opened.
- **Arrival.** The published note is added after the page loads inside a live region (so it's announced), then
  `?published=1` is removed with `history.replaceState`, so a reload doesn't bring it back.

### 2.5 The published note (screens 21, 21b, c-21)

A calm note (brand-soft, a navy ✓, not green: the "Booking open" badge is the one green signal): "✓ Published. People
can book now" / "Nobody was emailed. Share your link when you're ready" ("Families can book now" for conferences).
`role="status"`, added after load (2.4).

### 2.6 Unpublished with bookings (screen 38; finding 18)

On the Publish step after unpublishing, the note is two lines:
- An info line: "**Unpublished** · New bookings are stopped", with an ⓘ that opens in place: "Your booking page is
  hidden. Nobody was emailed." and "Publish again and the same link works."
- An amber line (they need to act): "◆ The 4 people who booked keep their times but get no reminders".

Then the card and the Your meetings row as today; pinned bar "Unpublished · 4 booked" with "Publish again".

### 2.7 Why this layout (and D4)

- It's the layout the organizer has just seen, so coming back finds the same page (round 1 finding 1, S4).
- D4 (the card's buttons squeezing its summary at 1440) goes away with the card: rows have no side-by-side buttons.
- One filled button per screen: Copy, or on a meeting day the Today card's button.

### 2.8 States

| State | What shows | Screens |
|---|---|---|
| Draft | The Publish step (section 3.4) | 35–37 |
| Just published | The page plus the published note | 21, c-21; 0 booked 21b |
| Published | The page | 20, c-20 |
| Fully booked | Badge "Fully booked"; Copy outline | 20b |
| Event over | Badge "Booking closed"; "No upcoming meetings · 4 past" | 20c |
| Meeting day | Today card first; Copy outline; no Your meetings row; no tab bar or rail on this page | 22, c-22, 26–29 |
| Weekly | Normal layout with "Next:" on other days; Today card on meeting days | 24, 25 |
| Unpublished with bookings | Section 2.6 | 38 |
| Dark | Same tokens; the 2 px border is `border-brand` (light blue in dark, as the rail) | 20, 22, c-22 dark |
| 320 px | Buttons in two equal columns, labels wrap | 22-320, 40-320 |

## 3. Step status (round 1 findings 14, 15; owner S2; round 2 findings 3, 5, 7)

Applies to the step bar when `conference` is set (conferences and Meetings). The volunteer and band bars don't change.

### 3.1 Plain until reached

A required step is **reached** when any of these is true: it comes before the step you're on; you're on Publish; or it
already holds something saved (Meeting times: a day or weekly hours; Where you'll meet: a way to meet). From today's
setup facts; nothing new stored.

| Step | Not reached | Reached |
|---|---|---|
| The step you're on | **Navy, "Now", no ◆**, whatever its save state | Same |
| Done | ✓ green "Done" | Same |
| Still needs something | Plain: outlined strip, muted "Not yet" | Amber, striped, "◆ Add where you'll meet" |
| Optional (More options) | Dashed outline, "Optional" | Same |

Where you are is never a warning (L9). Amber ◆ only marks a reached step that still needs something.

### 3.2 Each status said once

- **The header names the step and its place, nothing more:** "Step 2 of 4: Meeting times", at every width. Step 1's
  name in the header, the strip, and the lists equals its page title (`setupWords(kind).detailsTitle`: "Event details"
  for Meetings, "Conference details" for conferences), so "Details" and "Event details" no longer both appear.
- **The pinned bar is where a step's own status lives.**
- **"◆ Needs work: …" under the strip** names other steps that are reached and still need something; each step name in
  it is a link to that step. It shows wherever a segment is amber, except on Publish, where the card lists them (3.4).
- **The lists say "Now" and what the step needs**: in "See all steps" (32) and the desktop list (31-1440), the step
  you're on says "Now · Add your day and your hours", navy, read from `step-status`, the same place the bar reads. When
  the bar turns amber (something typed can't save yet, or boxes to fix), the lists use the bar's own words ("Now · Not
  saved yet"), so the two never disagree.
- **The Event settings link** stays on the right of the header row on every step, Publish included.

C3 (the header never disagreeing with the bar) is kept by the header having no status and the lists reading the bar.

### 3.3 A shape for each state (finding 5; WCAG 1.4.1, 1.4.11)

Green and amber are about 1.35:1 apart (1.1:1 in dark), so color can't carry the state on the phone strip:

| State | Segment | Cap at its start |
|---|---|---|
| Now | 12 px tall, solid navy (`bg-brand`; `bg-foreground` in dark) | none |
| Done | 6 px, solid green | a 16 px green circle with a white ✓, ringed in the page color |
| Needs work | 6 px, amber with light diagonal stripes | ◆ in amber on the page color |
| Not yet | 6 px, 1.5 px outline (`border-field-border`) | none |
| Optional | 6 px, 1.5 px dashed outline | none |

The caps sit centered on the segment's left end, inside the 44 px link, clear of the header text. Each segment link's
name carries the state in words ("Where you'll meet: Not yet"). On desktop the labels under the strip carry the same
words, and every label sits on one baseline (the strip is a fixed 12 px band, so the current step's label no longer
sits 3 px low).

### 3.4 Publish when steps are missing (finding 7; screens 35, 36)

- The header's line says the kind, and "Day and hours not set yet" when the times aren't saved ("Meetings · Day and
  hours not set yet"); never a draft's placeholder hours.
- One amber card: "◆ 2 steps before you can publish" (or "1 step"), then one row per missing step: the step's name as
  a link, then what it needs, muted: "Meeting times · Not set yet", "Where you'll meet · Not chosen yet". Then
  "Everything else can wait".
- The pinned bar: "◆ Not ready yet" / "People can't see it yet", one filled button to the **first** missing step,
  named for the job: "Add your day and hours" (or "Choose how you'll meet" when only that is missing).
- No separate "Needs work" line under the strip on Publish.

## 4. The pinned bar (round 1 finding 9; round 2 findings 4, 6, 15, 21)

### 4.1 Layout

- **Every pinned bar has the same 1 px top border** (`border-t border-field-border`), light and dark, whatever its
  buttons.
- **Under 640 px, with two buttons:** the words get their own full-width line on top, the two parts joined by " · "
  ("◆ 1 meeting doesn't fit · Not saved yet"). Under it, the buttons in **two equal columns**; labels may wrap to two
  lines (centered, 44 px or taller), so at 320 px or 200 % zoom it stays two rows (40-320).
- With the keyboard up, the second part of the words steps aside (`kb-hide`): one line of words, one row of buttons
  (41). The bar sits on the keyboard (`--pin-bottom`).
- **One button, or 640 px and up:** words on the left, button on the right (40-820, 40-1440).
- `role="status"` stays on the words only.

### 4.2 Words (finding 4)

During setup, a step's bar says what happens, plainly:

| Step state | Bar words | Tone |
|---|---|---|
| Details (saves as you go) | "Saves as you go" | Neutral |
| Meeting times, nothing typed | "Saves once you add your day and hours" | Neutral |
| Where you'll meet, nothing picked | "Saves once you choose how you'll meet" | Neutral |
| Something typed that can't save yet | "◆ Not saved yet" / what's missing | Amber |
| Partly saved (some boxes wrong) | "◆ 3 boxes to fix" / "Everything else is saved" | Amber; ▲ on the fields, matching |
| Publish, steps missing | "◆ Not ready yet" / "People can't see it yet" | Amber |
| Live edit, not saved | "◆ Not saved yet" / what happens | Amber |

On untouched steps the "Next" button is outline (nothing is ready to save), so no filled button suggests the step is
done.

Live edits:
- Times that leave bookings out: "◆ 1 meeting doesn't fit · Not saved yet"; button "Save and email 1 family" (c-40)
  or, with "I'll contact them myself" picked, "Save, I'll contact 1 family" (c-43). Meetings: "2 meetings don't fit",
  "Save and email 2 people" (40). Card, bar, and button read one count.
- A place change: "◆ Not saved yet · Nobody is emailed", with Cancel and Save changes (42). The note under the room box
  stays. Emailing people about a new place stays issue 418.

Built in `SetupBar` (it decides from the action having two buttons). Volunteer and band bars that never have two
buttons look as today, except the shared border.

## 5. The Details step (round 2 finding 2; owner S6)

### 5.1 One sentence for who sees bookings

The database rule (`supabase/migrations/20261228000000_reschedule_meetings.sql:16-22`, with
`20270128000100_event_cohosts.sql`): `is_conference_teacher` is `is_event_admin`: the account's organization members
(its Hosts) and the event's Co-hosts, a Co-host until 10 days after the event ends. So the one sentence is:

> **"Only your account's Hosts and this event's Co-hosts see who booked"**

- Lives in `kind-words.ts` (`setupWords(kind).whoSees`), the same for both kinds (conferences said "see family
  details"; one sentence, quoted everywhere, L16).
- Used on: the Details step's privacy line (30, c-30); `not-teacher.tsx` (replacing "Only the person who set up these
  meetings can see who booked…", which a later migration made untrue); and the Team setup panel (`edit/page.tsx:614`,
  replacing "Co-hosts share your account: they can see your bookings…", with its reschedule-and-cancel half kept as a
  second sentence).
- The comment at `src/lib/conference-access.ts:5-7` is corrected to say the same (Hosts and Co-hosts, by
  `is_event_admin`, per `20261228000000_reschedule_meetings.sql`).
- No privacy rule changes. The security test that another Host can read bookings already exists
  (`supabase/tests/security_test.sql:5815-5816`).

### 5.2 Where the description goes (S6)

Under the privacy line, one line: **"Add a description for your booking page in Event settings"**, "Event settings" a
link to Event settings' Event details section (44 px target). Same for both kinds.

## 6. Event settings names Description and unpublish (round 1 finding 6; round 2 finding 20)

The Event settings row on the event page says **"Description, Co-hosts, emails, and unpublish"**. What's in Event
settings for these kinds, in its menu's order: Event details (name, time zone, description, and for conferences the
child's name); Team setup (Co-hosts); Email settings; Publishing and more (unpublish, duplicate, delete). "Co-hosts"
keeps the in-app capital. Unpublish is named because it's the one there people come looking for.

## 7. Exact words

| Where | Words |
|---|---|
| Date line | "Meetings · Wed, Jan 20 · Cedar Ridge High"; "Parent-teacher conferences · Thu, Feb 11 · Cedar Ridge Elementary" |
| Published note | "✓ Published. People can book now" / "Nobody was emailed. Share your link when you're ready" ("Families" for conferences) |
| Booking card | "Booking open", "Fully booked", "Booking closed"; "Your booking page"; "Copy booking link"; "QR code"; "See booking page" (screen readers: "(opens in a new tab)"); "Download QR code"; "Booking link copied" |
| Your meetings row | "Your meetings"; "4 booked · 2 open times"; "No one has booked yet · 6 open times"; weekly "3 booked" and "Next: Mon, Dec 14 · 2:00 PM · Ava Lopez"; "No upcoming meetings · 4 past" |
| Rows | "Meeting times" / "Wed, Jan 20 · 6 times · 8:30 AM – 11:50 AM" / "Central Time"; "Where you'll meet" / "In person or video" / the room; "More options" / "Contact email"; "Event settings" / "Description, Co-hosts, emails, and unpublish" |
| Today card | "Today"; "Updates on its own · Updated just now"; "Now"; "Next"; "Met"; "No-show"; "4 booked today · 2 open times"; "Today's meetings are done · 3 met, 1 no-show"; "No one has booked today · 4 open times left"; button "Run today's meetings"; under it "Mark each one met or a no-show" |
| Event-day jobs | Unchanged: "Run meetings" (tab bar), "Run today's meetings" (rail, My events) |
| Who sees | "Only your account's Hosts and this event's Co-hosts see who booked" |
| Details | "Add a description for your booking page in Event settings" |
| Step bar | "Step 2 of 4: Meeting times"; "Now"; "Not yet"; "Done"; "Optional"; "◆ Needs work: Where you'll meet" (links) |
| Publish | "◆ 2 steps before you can publish"; "Meeting times · Not set yet"; "Where you'll meet · Not chosen yet"; "Everything else can wait"; header "Day and hours not set yet"; bar "◆ Not ready yet" / "People can't see it yet" / "Add your day and hours" |
| Unpublished | "Unpublished · New bookings are stopped"; "◆ The 4 people who booked keep their times but get no reminders"; ⓘ "Your booking page is hidden. Nobody was emailed." "Publish again and the same link works." |
| Pinned bar | "Saves as you go"; "Saves once you add your day and hours"; "Saves once you choose how you'll meet"; "◆ 3 boxes to fix" / "Everything else is saved"; "◆ 1 meeting doesn't fit · Not saved yet"; "Save and email 1 family"; "Save, I'll contact 1 family"; "◆ Not saved yet · Nobody is emailed" |

No exclamation points, Oxford comma, no periods on labels, buttons, or one-line notes (the ⓘ's full sentences keep
theirs); the product name only from `src/lib/brand.ts` (none of these lines needs it).

## 8. Accessibility and engineering notes

- Today card: a `section` labeled by its "Today" heading; Now and Next as a description list; "Met"/"No-show" in words.
  The button is a link named "Run today's meetings". **Its live region announces only a change** ("Now: 11:00 AM ·
  Jacob Reyes"), not the whole card every 30 seconds.
- Progress bar: `role="progressbar"`, `aria-label="Times booked"`, `aria-valuetext="4 of 6 times booked"`; counts in
  words beside it.
- Step bar: status in words on every step, a shape per state (3.3), `aria-current="step"` on the step you're on.
- Pinned bar: 44 px buttons, `role="status"` on the words only; order words, Cancel, Save. **Live regions read the
  status line, never a whole list.** Going offline is announced once, through the bar's existing offline status ("◆
  Offline", as `SetupBar` words it today), not by re-reading the page.
- The published note is announced once (2.4).
- "See booking page" says it opens a new tab.
- **Radio rings:** an unselected radio's ring is gray (`border-field-border`), never amber, even in a step that needs
  work (the real radio component; spec only, the mock-ups use it as built).
- **Time fields:** `TimeField` takes "11:00 AM", so it opens the text keyboard (`inputMode="text"`); the number keypad
  in the round 1 keyboard picture was the mock-up's own drawing (`FakeKeyboard`), not the component. Check on a phone
  in the build.
- Every row and button 44 px or taller; nothing scrolls sideways at 320 or 390; focus rings unchanged.
- Dark: checked in 20, 22, c-22, 31, 34, 35, 40 dark.

## 9. Polish (S7)

| Polish item | Done |
|---|---|
| Desktop current label 3 px low | Fixed: the strip is a fixed 12 px band, labels share a baseline (31-1440) |
| Kind of event on its page | Added to the date line |
| "Now" stronger than "Next"; "Updated just now" by the heading | Done (22) |
| Booking bar track faint, unnamed | Track `bg-field-border`; named "Times booked" |
| Desktop column very wide | Capped at 760 px |
| Partly saved order | "◆ 3 boxes to fix" first, "Everything else is saved" second; ▲ on the fields (34) |
| "Needs work" step names | Links |
| Publish keeps Event settings | Yes, the header link shows on Publish |
| Unselected radio ring amber | Spec only (section 8) |
| Two green signals on just published | The note is calm blue with a navy ✓; the badge is the one green |
| Booking link breaks at odd points | Breaks only after "/" |
| Just published with 0 booked | Drawn (21b) |
| After the last meeting | Drawn (28) |
| "Add where you'll meet" four times on 35 | Now once, on the button; the list says "Not chosen yet", the bar "Not ready yet" |
| "Details" and "Event details" | Step 1's label is its page title |
| "After you save, Your meetings lists them first" | **Left.** It's the built left-out card's line (what happens to the people who don't fit). The panel found it unclear but gave no replacement, and the card is outside this spec's changes; noted for issue 448 |
| Live regions and offline | Engineering notes, section 8 |
| Time fields opening the number keypad | Section 8: the mock-up's drawing; check in the build |

## 10. Departures from earlier decisions

| Earlier | This spec | Why |
|---|---|---|
| Setup pattern rule 18 (a card with a bar, two counts, and buttons) | Rows named like the steps; Your meetings keeps the bar and counts | **Approved, S4**, for conferences and Meetings; volunteer events keep their cards |
| CS4 / built: two layouts (just published vs return) | One | Round 1 finding 1, S1 |
| M2: D4 dropped, cards kept matching | The card goes for both kinds | S1 puts D4 in scope |
| C3 (header repeats the bar's warning) | Header says no status; lists read the bar's words | Finding 15 and L29 |
| Pattern rule 11's draft bar "◆ Not saved yet · Add your day and hours" | Neutral "Saves once you add your day and hours" until something is typed | Round 2 finding 4, approved under S7; amber stays for typed-but-unsaved and live edits. Log in the decisions file |
| Pattern rule 13 (pinned bar one line on phones) | Two rows (words, then two equal button columns) with two buttons | Round 1 finding 9, round 2 finding 15 |
| Desktop setup-complete rail on published events | Not on these two kinds' event page | One tracker; one column |
| Built "Only the person who set up…" privacy words | One sentence from the database rule | Round 2 finding 2 (untrue words) |
| Round 1 of this spec: rename the event-day jobs "Your meetings" | Dropped | S5 |
| Finding 10's suggested row "Wed, Jan 20 · 8:30 – 11:50 AM Central" | Time zone on its own second line, "Central Time" | Keeps the first line to one line at 390 with "6 times" in it; spells the zone out as the step does |

## 11. Owner questions

All three of round 1's questions are answered: rows (S4), "Run today's meetings" with no rename (S5), and the Details
line (S6). None are open.

## 12. Lessons self-check (docs/design-lessons.md, round 2)

| Lesson | Check |
|---|---|
| L1, L26 (sharpened) | Counts worked out from one sample. Meetings: 6 times (8:30, 9:00, 9:30, 10:30, 11:00, 11:30; 20 min, 10 between, assembly 10:00–10:30); booked 8:30 Ava, 9:00 Minh, 11:00 Jacob, 11:30 Ella. At 9:10 (22, 27): Now Minh, Next Jacob, 2 open upcoming (9:30, 10:30). At 9:40 (26): no Now, Next Jacob, 1 open (10:30). After 11:50 (28): 3 met, 1 no-show. None booked (29) at 9:20: 4 upcoming open (9:30, 10:30, 11:00, 11:30). Full (20b): 6 of 6. Conference: 10 times (3:00 to 6:30 starts; 15 min, 5 between, dinner 5:00–5:30); booked 3:00 Ava, 3:20 Minh, 4:00 Jacob, 6:30 Liam; at 3:20 Now Minh, Next Jacob, 6 open upcoming. Ending at 6:00 PM leaves only Liam out: **1** on the card, the bar, and the button (c-40, c-43). Weekly Monday (25): 2:00, 2:30, 3:00; Ava and Ella booked, 1 open |
| L5 | One name per place: "Run today's meetings" stays the event-day job (S5); Your meetings is the page; step 1 is named as its title |
| L8 | The who-sees sentence checked against the newest migrations (L16) |
| L9 (sharpened) | Where you are is navy "Now", never amber; untouched steps neutral; amber only for reached steps that need something, typed-but-unsaved, live edits, the left-out choice, and the bookers who get no reminders. "Fully booked" and "Booking closed" neutral |
| L12 | 44 px targets; status in words and shapes on phones; nothing sideways at 320 or 390 |
| L13 | One filled button per screen (Copy, or the Today card's button; Next outline on untouched steps) |
| L15, L18 | Same rows as the just-published page; sibling steps keep one bar with one border |
| L16 (sharpened) | Read `20261228000000_reschedule_meetings.sql` and `20270128000100_event_cohosts.sql`, not the built words: one sentence, quoted on three screens; screen 23 removed |
| L19, L31 | Badge and Today card switch on the counts and the date (20b, 20c) |
| L21, L40 | Bar never covers the last line; keyboard shot 41 |
| L29 | Each status once; on Publish the card is the one list; no green above an amber blocker (the note is calm blue) |
| L30 | Every "Needs work" and missing-step name links to its step |
| L34 | Today card says when it was read, right under its heading; counts from `upcomingBookedCount` and `conference_open_times` |
| L37 | Unpublished note two lines, the rest behind ⓘ; act-on lines at most two lines at 390 |
| L38 | "times" for every count of times; "meetings" for meetings |
| L39 | Link written out, site once, breaks after "/" only; "See booking page" says it opens a new tab |
| L44 | Builder differences go to the owner before the built check |

Seen and left: the left-out card's "After you save, Your meetings lists them first" (section 9).
