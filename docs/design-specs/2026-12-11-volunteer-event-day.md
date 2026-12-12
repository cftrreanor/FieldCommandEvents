# Volunteer event day: the Coordinator page

**Scope (one line):** On event day, a Coordinator on a phone sees who hasn't come first, knows which job they're on,
can tell the page is current, and keeps phone numbers through a late shift.

Issue: [cftrreanor/FieldCommandEvents#394](https://github.com/cftrreanor/FieldCommandEvents/issues/394), from the
Phase 0 findings F4, F5, F6, F11, and F12 (`docs/design-decisions/2026-12-07-mobile-foundation-closed.md`).
Phase: **Design** (mock-ups).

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
- Call and Text show only on touch screens (`(pointer: coarse)`), on the owner's ask to show them only where the device
  can call; a page can't detect calling directly. Computers get Show number and Mark as no-show only. Show number
  appears whenever the pointer is fine, including a narrow computer window that gets the drawer. Touch tablets get
  Call, Text, and Show number.
