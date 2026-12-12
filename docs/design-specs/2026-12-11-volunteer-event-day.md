# Volunteer event day: the Coordinator page

**Scope (one line):** On event day, a Coordinator on a phone sees who hasn't come first, knows which job they're on,
can tell the page is current, and keeps phone numbers through a late shift.

Issue: [cftrreanor/FieldCommandEvents#394](https://github.com/cftrreanor/FieldCommandEvents/issues/394), from the
Phase 0 findings F4, F5, F6, F11, and F12 (`docs/design-decisions/2026-12-07-mobile-foundation-closed.md`).
Phase: **Build** (design approved by the owner, EV28, 2026-12-12). The section "What to build" at the end is the
approved design and replaces the earlier sections where they differ. Band and choir parts moved to issue 476 (EV22).

## Where this page is

A Coordinator taps "What I lead" on the event page and lands on `/dashboard/events/[eventId]/contest-day`, which shows
`LeadStations` (`src/app/dashboard/events/[eventId]/lead-stations.tsx`) for the jobs they lead. Band contests use the
same component for a Coordinator's volunteer jobs, so they get the same changes.

## What's already built (not redrawn)

- The page refreshes itself every 10 seconds and says "Updates on its own · Updated just now", or "Offline. Showing
  what loaded at 8:41 PM." (`AutoRefresh`). That covers most of F6.
- There's no made-up privacy line on the built page (F12 was about the Phase 0 mock-up). Any privacy line we add uses
  `PHONE_SEEN_BY` from `src/lib/group-signup.ts`.

## Owner decisions so far

- **EV1** (2026-12-11): a Coordinator may tap "Mark as here" for people on their own job's shifts, with Undo.

## The design

1. **On now first.** On event day the page leads with the shift that's on now for the chosen job.
   - "Not here yet" comes first: each person with "Shift started 7:00 PM", and Call, Text, and Mark as here. For an
     under-18, the buttons say "Call parent" and "Text parent", and the number's owner is named.
   - Then "Here", with ✓ for each person. Marking someone shows "Sam Ortiz is marked here." with Undo for about
     10 seconds (the festival Undo pattern).
   - Everyone here: "Everyone on this shift is here".
2. **Between shifts:** "No shift on right now · Next: 9:00 PM, Cleanup (4 volunteers)".
3. **Other shifts** go under the current one: later today in time order, then earlier shifts folded into one line
   each ("7:00–9:00 PM · 8 of 8 came").
4. **Which job (F5).** With more than one job, the job tabs mark the current one (filled, `aria-current`), with
   labels at least 13 px. Each tab notes "2 not here" on event day.
5. **Days (F11).** A multi-day event gets a day choice, set to today. A shift past midnight reads
   "11:00 PM – 1:00 AM (next day)".
6. **Late shifts keep phone numbers (F11, build).** Event day runs from the first day's start to whichever is later:
   the last day's midnight, or one hour after the last shift ends. This is a change to `is_event_day()` with a
   security test.
7. **States (F6):** loading, offline (built), everyone here, nothing on now, before event day (numbers locked, built),
   and after the event.

## Not in scope

- The volunteer desk page (`/volunteers`), band check-in stations, and the public volunteer page.
- Texting everyone at once, broadcast messages, and changing who's on a shift.

## Added by the owner after round 1 (2026-12-11)

"I want to also see screens of checking in a group and helping with something like parking (thinking about band
competitions)." The owner means groups moving along an event's set path, such as choirs at a festival, and band contest
stations. Owner EV2: draw both sides of a band contest's Parking stop (Bands and Volunteers).

- **Band contest, Parking stop:** the Bands side (who's parked, who's due, who's late) and the Volunteers side with
  this page's layout, and the switch between them. Built today on `contest-day/page.tsx`.
- **Festival, a group along its path:** a group (a choir) checked in at one stop of its path, then moving to the next.
  Built today on `event-day/page.tsx` and `day-board.tsx`.

These are mock-ups to look at. Whether they join this piece's build is the owner's call after seeing them.

## Mock-ups to review

Phone 390 in light and dark, desktop 1440, with made-up data: about 10 jobs on the event, the Coordinator leading 2,
30+ shifts, and 50+ volunteers.

### Owner comments, round 3 (2026-12-12)

- "Away, coming back" opens a drawer that asks when the band will be back (30 minutes, 1 hour, 2 hours, or a time
  they pick), with an optional note. The card then shows "Away · back by" that time. If no one marks them back by then,
  the band moves into Late. Building this needs a new column for the return time, an update to the contest-day action
  function, and a security test.
- The "Marked … · Undo" banner stays up for 10 seconds at most, the same as festival check-ins (the owner's limit is
  15). The marked button keeps "tap to undo" afterward.
- The ⋯ contact menu on phones shows no phone numbers (owner, for privacy). It has one row: "Call Sam" on the left
  (outlined) and "Text Sam" on the right (filled, the main action). For an under-18 it says "Call parent" and
  "Text parent", with the parent's name only. Both buttons are still `tel:` and `sms:` links, so the number appears
  once the phone's own app opens. "Copy number" is removed on phones. Tablet and desktop are waiting on the owner.
- Who can check people in (owner confirmed on the canvas): the Account Host, hosts, co-hosts, and Volunteer Leads
  keep checking in any volunteer at the event (`check_in_volunteer` uses `can_manage_volunteers`). EV1 adds
  Coordinators, limited to the jobs they lead. The security tests cover both.
- Leads only one job (owner, corrected on the canvas): no job switch. The Bands / Volunteers switch stays whenever
  the job has duties besides volunteer check-in (it switches between their event duties and volunteer management).
  A volunteer-only job has no switch. The one-page layout in screens 43–44 was dropped.
- Call and Text appear on phones only (owner, 2026-12-12: "we don't do call or text on the tablet and desktop
  viewports"). Tablet and desktop get Show number and Mark as no-show only. The rule is screen width, not device
  type.

## What to build (approved 2026-12-12, EV1–EV28)

Volunteers only (EV22). The approved mock-ups are in `docs/design-specs/2026-12-11-volunteer-event-day/` (phone and
computer, light and dark). Anything the build does differently from them goes to the owner as a question first.

### The page (LeadStations on `/dashboard/events/[eventId]/contest-day`, Volunteers side)

1. **Header:** "Event day" (band contests keep "Contest day"), "Each tap saves right away", then one line
   "Parking · North lot, by the gym · ● Updated just now". Instructions folds with ▶. "Who sees phone numbers ⓘ"
   (`PHONE_SEEN_BY`) stays.
2. **Now card:** the shift on now, header "7:00–8:30 PM · Evening" and "4 of 6 here". After midnight the count line says
   "Ends 1:00 AM". Within 30 minutes of the next shift, with nothing on now, it shows that shift as
   "Starting soon · 9:00 PM" with its rows (and Mark as here works for them).
   - **Not here yet · N** first. Each row: name, "20 min late" (live), Under 18 and guardian chips, then Mark as here
     (filled) and, on phones, Contact. Once the shift has started, a red "No-show" text button sits on the row (phones).
     Tablet and computer use ⋯ (Show number, Mark as no-show).
   - **Here · N**, sorted A to Z, with ✓ and a light ⋯ ("Change to not here yet"; on wide also "Show number").
   - **No-show · N** after Undo ends, with ⋯ (Call, Text on phones; "Change to here").
   - Everyone here: "✓ Everyone's here", plus "· 1 open spot" when one is open.
3. **Tap and Undo (EV11, EV26, EV35):** the tapped button turns into "↶ Undo" in place for 10 seconds, with no
   countdown (no seconds, no bar); taps on it are ignored for the first second. The row stays put until Undo ends, but every count
   (header, section labels, bottom bar, job bar) changes at the tap. The status line reads "✓ Marked as here" or
   "Marked as no-show". Screen readers hear it. The same Undo follows "Change to here" / "Change to not here yet".
4. **Saving and failure:** while saving, the button reads "Saving…" and the other Mark as here buttons dim. After
   8 seconds without saving: "⚠ Not marked as here. Check your signal" (or "Not marked as no-show") with Try again in
   the same fill. Pause the 10-second refresh while a tap is pending; skip a refresh while one is running and slow to
   30 seconds after two slow ones.
5. **Offline (EV12, EV23, EV27):** one line pinned to the top of the screen while offline: phone "Offline since
   7:20 PM. You can't mark people here. You can still call and text.", wide "Offline since 7:20 PM. You can't mark
   people here." Mark as here is dimmed; Contact still works; "Each tap saves right away" hides. Space is kept so a
   focused row isn't under the line. It goes away by itself. (Holding taps offline is issue 475.)
6. **Contact (EV3):** phones only, a drawer with "Call Sam" (left, outlined) and "Text Sam" (right, filled); for an
   under-18 "Call Daniel" / "Text Daniel" with "Daniel Chen, parent or guardian". No number on the screen. No number
   on file: "No number on file" plus "Email Jason" if there's an email. Tablet and computer: ⋯ with Show number (one at
   a time) and Mark as no-show. No Mark as no-show in the phone Contact drawer (it's on the row).
7. **Guardian (EV26):** "✓ Guardian confirmed", or "⚠ Guardian not confirmed" with "Check with the Host before Eli
   starts" under the name and "Call [parent]" first and filled in his Contact drawer. (Whether they belong on the list
   is issue 477.)
8. **Later and earlier shifts:** Later today in time order (no repeated start time on rows; "No one signed up yet ·
   2 open spots" on one line); Earlier today (after midnight "Earlier") folded to "7:00–9:00 PM · 8 of 8 came".
   Times use "noon" and one spacing ("7:00–8:30 PM", "11:00 PM–1:00 AM (next day)").
9. **Jobs (EV7–EV9, EV24):** on phones the bottom bar (DayBar) picks the job: the job's name and status ("◆ 2 not here",
   "✓ All here", "Next 8:00 PM", "Done for today"; on a band job "1 band late · 2 not here"). Five or more jobs: three
   tabs plus More, which names the worst job ("◆ Bake sale") or "◆ 2 jobs need you", and opens a list with "✓ Showing".
   The bar hides from 768 px up and with one job. Tablet and computer (same layout, one column): option A, the job
   switch on top ("Your jobs (5) · ◆ 3 not here in other jobs" with a drawer at 4+), the job panel below. The picked
   tab has no underline. One job: no job switch. The Bands / Volunteers switch stays as built.
10. **Days:** a two-day event has a day picker beside the title, today picked and solid; a shift running past midnight
    shows under the day it started, and the page opens on that day while it's on.
11. **States:** loading (skeleton with the real tab count, "Loading the day" for screen readers), couldn't load
    ("Couldn't load the day" / "Check your signal, then try again." / Try again), after the event ("The event is over.
    Phone numbers are hidden now." for Coordinators only; no tap line or freshness line).
12. **Dark mode:** supporting text stays white (EV27).

### Database (each with grants and security tests)

- **Coordinator marking (EV1):** one function to set a volunteer's status on a shift (here, no-show, not here yet),
  allowed for `can_manage_volunteers(event)` or a Coordinator who leads that shift's job, only inside the event-day
  window. Refused before the shift starts for no-show; refused for another job, another event, after the window, for
  volunteers and anonymous users.
- **No-show (EV4):** `no_show_at` / `no_show_by` on the volunteer's shift, never set together with checked-in; marking
  here clears it. Nothing is sent and the volunteer doesn't see it (EV21). History changes are issue 474.
- **Undo is safe:** Undo and changes send the time and person they expect; if someone else changed it since, they're
  refused and say who.
- **Event-day window (F11):** from a few hours before the first shift to about two hours after the last shift ends,
  not the calendar date, in `is_event_day()` and the page's phase. Tests at 12:20 AM.
- **Phone numbers (EV21):** the roster sends numbers only for shifts from the current one onward, and only inside the
  window.
- **Mark as here from 30 minutes before a shift starts (EV21).**

### Not in this build

Band parking and choir changes (issue 476), holding taps offline (475), guardian rule (477), open spots later today
(478), dark-mode gray (479), volunteer history no-shows (474).
