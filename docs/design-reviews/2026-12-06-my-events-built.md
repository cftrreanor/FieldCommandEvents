# Built-page check: My events redesign

- **Date:** 2026-12-06
- **Phase:** Build (the last step before Launch)
- **Level:** Built-page check of a new feature: UX, UI, Content, the Software Engineer (who also read the code), and the usability consultant
- **Material:**
  - Screenshots of the built page: `docs/design-reviews/2026-12-06-my-events-built/`
  - The code on `claude/mobile-redesign`, compared against the round-5 spec and mock-ups
- **Consultant's verdict:** ship after fixes (findings 2–5 below, all severity 2). The one change: always show "Updated 1:35 PM" under the Today numbers, and reload them when the page comes back to the front.

## What's working well (all reviewers)
- **Faithful build:** it matches the approved mock-ups closely at every width, in light and dark.
- **Event-day button:** it sits under the name and date for every role, at y 313–371 on a 390 × 844 phone. Only one button is filled.
- **Today and Coming up:** neither folds, and each event appears once.
- **Offline:** the words are honest and promise no offline check-in. The contrast checks pass.
- **Privacy:** both new database lookups are sound. They return numbers only, or only your own saves; they keep the 10-day helper rule; and they're closed to the public. Security tests cover the main cases.
- **Slow and failed loading:** the title and New event stay on screen, and "Still loading" works while the page is still arriving.

## Drift from the approved design
- **A Co-host of one event has no New event button.** This is correct: they can't create events today. Decision 15 was corrected, and the owner was told.
- **"Offline" instead of "No signal".** Owner decision 20.
- **Copied drafts show "Step 3 of 3: Publish".** That's not in the mock-up, and it contradicts the date warning. See finding 3 (raised by 4 reviewers).
- **The plan notice adds an email line.** It wraps badly on phones (raised by 4 reviewers).
- **Your groups can't fold, and its count is groups, not cards.** Minor.

## Findings

### Severity 3
**1. Numbers can come out wrong on busy or long-running accounts (Engineer)**
- **What's wrong:** Totals, today's check-ins, and sign-up counts fetch rows and count them on the page. The database hands back at most 1,000 rows and drops the rest without an error. Two examples:
  - a group with about 2 years of history
  - a big multi-day festival on event day
- **Fix:** count in the database, and load past events' totals only when Past is opened.

### Severity 2
2. **Today's numbers don't say how old they are (consultant, UX: 2)**
   - "Updated 1:35 PM" shows under the numbers at all times.
   - The numbers reload when the page comes back to the front.
   - Offline keeps "Offline · numbers are from 1:35 PM".
3. **A copied draft's step line contradicts its warning (UI, Content, consultant: 3)**
   - Drop the step line while the date is still last time's, as the mock-up did.
4. **Screen readers aren't told about "Offline" (UX, consultant: 2)**
   - Keep an always-present status area.
5. **Offline leaves other links live (consultant, Engineer: 2)**
   - "◆ 8 shifts short of people right now" shows as plain text while offline.
6. **Too many separate database trips (Engineer)**
   - Run independent lookups together, and batch the plan check for drafts.
   - On event day, refresh every 60 seconds instead of every 30.
7. **Coordinator counts with overlapping shifts (Engineer)**
   - Count every shift that's under way.
8. **"See who came" always opens the volunteer list (Engineer)**
   - Use each kind's own day screen.
9. **"Details is next" on kinds without steps (Engineer)**
   - Use the checklist's next step, or just the event's name.
10. **Past rows say "yet" about events that are over (Content, UI: 2)**
    - "No bands registered", "No booths added", "No volunteers signed up".
11. **States missing from the screenshots (UI)**
    - a draft that's ready to publish
    - a published meeting
    - an archived event
    - the seven-link header at 1024
    - dark shots of offline and loading, and one at 1440

### Severity 1
- **Plan notice email line:** give it its own line, "Or email product@fieldcommandevents.com. We reply within a day."
- **Short offline note under the button:** "Check-in opens when you're back online". This also fixes the three-line wrap at 1440.
- **Organization page count:** "1 event to review", and the menu reads "Menu, 1 event to review". Check that it fits at 1024.
- **◆ draft lines state the problem:** "No registration deadline yet", "Day and hours not set yet", "No volunteer jobs yet".
- **Director rows:** "Times not posted yet" on every row. The email line appears once, the same way on every card.
- **Today card for another account's event:** say whose it is ("for Lakeview Band Boosters"). An event that's already over gets a thin border.
- **Underline:** under the words only, not the ◆.
- **Chevron spacing:** reserve its column so long multi-day dates wrap before it.
- **Engineer edges:**
  - an index for Where you left off
  - a safe fold cookie
  - Oxford comma in "Hosting for"
  - errors that don't always blame the signal
  - Coming up when a director's contest takes a place
  - old contests in Your groups
  - an event-list cap
  - security tests for other days, a non-UTC time zone, and a past draft, anchored to midday
- **Where you left off and the draft row:** use the same step words.

## Owner decisions
See `docs/design-decisions/2026-12-06-my-events.md`, built check.
