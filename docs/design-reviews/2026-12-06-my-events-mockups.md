# Design review: My events redesign (mock-ups, round 4)

- **Date:** 2026-12-06
- **Level:** Built-page-style check of a new feature: UX, UI, Content, Software Engineer, and the usability consultant. PM, PO, and Marketing sat out, since this isn't a kickoff, a pricing change, a public page, or a promise.
- **Material:**
  - Screenshots: `docs/design-reviews/2026-12-06-my-events-mockups/` (100 shots, 20 states)
  - Spec: `docs/design-specs/2026-12-06-my-events.md`
  - Owner decisions so far: `docs/design-decisions/2026-12-06-my-events.md` (rows 1–12)
- **Consultant's verdict:** build after fixes. The one change: when no event is today, show the next event within 7 days in a "Coming up" slot, with its real next action.

## What's working well (all reviewers)
- **The event-day card:** it comes first, holds the one filled button, and stands out in sun and in dark mode.
- **"Where you left off":** one card, one button, and the saved date.
- **Folded sections:** they still flag what's urgent. The consultant and UI Designer call this the best state.
- **Rows:** built the same way on every row and at every width. Nothing scrolls sideways, tap targets are 44 px or more, and status never relies on color alone.
- **Privacy:** each role sees only its own events. Coordinators see only their jobs.
- **The header:** one line at every width. The red dot and "1 to review" tell the same story.

## Findings
The number after each title is how many reviewers raised it.

### Severity 3

**1. The event-day button falls below the top half for Coordinators, Volunteer Leads, and an offline Host (UI, UX: 2)**
- **What's wrong:** It starts at 484–510 px on a 390 × 844 phone. The Host's button sits right on the line.
- **Fix:** On phones, put the button straight under the name and date, with the status lines below it. Shorten the Coordinator's status to one line, drop the "TODAY" label inside the card, and put "No signal" under the card.

**2. With no signal, check-in looks ready but needs signal (consultant, UX, Content, Engineer: 4)**
- **What's wrong:** The app has no offline check-in. "showing 8:41 PM" reads like the current time.
- **Fix:** "No signal · numbers are from 8:41 PM", in the warning style, with "Check-in needs signal. It opens as soon as you're back online." under the button. Promise nothing about opening the page without signal.

**3. Event-day states are missing, and helpers' Today can be folded (UX, UI: 2)**
- **What's wrong:**
  - These states aren't drawn: a Host who coordinates another event today, a Co-host on event day, a director on contest day, two events on one day, and a multi-day event.
  - For helpers, today's event sits in the foldable "Helping run" section.
- **Fix:** One rule. Any event happening today, in any role, goes in Today, which can't be folded, with that role's button.

**4. Helpers lose access 10 days after an event, so their Past list and "You led …" line can't be shown (Engineer)**
- **What's wrong:** This comes from the 2026-11-05 privacy rule.
- **Fix:** Show helpers Past only for those 10 days and drop the "You led" line. Or, if the owner wants history, add a narrow "my own past roles" lookup that returns only the event name, date, and role, with a security test.
- **Owner decides.**

**5. An event a few days away is buried under far-off drafts, and its only button is "Duplicate event" (consultant)**
- **Fix:** When no event is today, the top slot shows the next event within 7 days as "Coming up", with "See open shifts" or "Share sign-up link". Duplicate moves to Past events and the event's own page.
- **Owner decides,** because it adds to the section order decided in row 1.

### Severity 2
- **"Duplicate event" (consultant, UX, UI: 3):**
  - It's loud and shows by a rule nobody can see.
  - Make it a quiet text link on every past event and on the event page.
  - Say why on any row that can't be copied.
- **Empty right-hand box on computer rows (UI, UX, consultant: 3):** drop the column when a row has no action, and show the chevron at every width.
- **The fair icon reads as ⚠ (UI, UX, consultant: 3):** use a flag, booth, or balloon.
- **"17 shifts need help now" (UI, consultant: 2):** make it "◆ 17 shifts short of people right now", and let it tap through to the desk list.
- **Pilot notices (Content, UX, consultant: 3):**
  - Ending soon: "Free pilot through Jan 1, 2027. Your published events keep working after that. Publishing new ones will need a plan."
  - Never place the notice above or between event-day items. Drop the parent-teacher line.
  - Say "needs a plan" once.
- **"Publishing needs a plan" is a dead end (Content, UX: 2):** make it a link: "To publish, you need a plan. Email us about a plan".
- **Draft footers come in three styles (UI):**
  - Use one style for every draft.
  - "Ready to publish" gets an outline "Review and publish" button.
  - ◆ appears once per card, and only when something blocks publishing.
- **The folded Drafts line miscounts (consultant):** "1 ready to publish · 3 in progress".
- **"Where you left off" names a different step than the draft card (consultant, UX: 2):** "Senior Night Dinner · Jobs and shifts is next".
- **Data and speed (Engineer):**
  - The Coordinator's "3 of 4 checked in" needs a new count-only lookup, with a security test.
  - Step lines stay capped at the first 6 drafts, or come from one lookup.
  - "Where you left off" means the draft *you* saved last.
  - The page can't open with no signal unless it was already open.
- **Loading (UX, consultant: 2):** after about 8 seconds, show "Still loading. The signal may be weak." with Try again, plus a couldn't-load state.
- **Screen readers (consultant):** keep each section heading outside its fold button, and make the event name the link.
- **"Join the pilot":**
  - It contradicts "by invitation" (Content, UX: 2).
  - It's outlined on helper and director pages (UI).
  - Add a "Not now".
- **New-account picker (UX, consultant, Content: 3):** add chevrons, keep each card to one line, and put the most common kinds first. Check the claims on it (the 30-day deletion, free for teachers).
- **The No signal line is easy to miss (UI):** give it the warning style, and add "as of 8:41 PM" under the numbers.

### Severity 1
- **Wording:**
  - Drop "Today ·" from the buttons.
  - "Ready: Review and publish".
  - "You lead: Parking lot, Concessions" and "Parking lot: 3 of 4 checked in".
  - "Helping with".
  - "3 of 9 jobs have no shifts".
  - "Next: Change the date in 2 places".
  - "Volunteers can see the shifts but can't sign up yet".
  - Pick one of "Duplicate" and "Copied".
- **Past cards:** a muted date tile with the year.
- **Section headers:** one shape whether open or folded. No Hide button when there's only one section.
- **Badges:** one style, naming the state for every kind.
- **Header:** mark the page you're on.
- **Dark mode:** muted lines stay muted.
- **Dates:** keep each date on one line.
- **Loading:** match the computer layout.
- **Edge cases (Engineer):**
  - A draft whose date has passed goes in Past, labeled "Draft, date passed".
  - Archived events go in Past.
  - Name the account on cards for someone who hosts for two accounts.
  - Load Past only when it's opened, for accounts with 50+ events.

## Owner decisions
See `docs/design-decisions/2026-12-06-my-events.md`, round 4.
