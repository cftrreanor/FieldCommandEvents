# Built-page check: event-day page for Coordinators, volunteer screens (issue 394)

**Scope:** a Coordinator on a phone sees who on their current shift hasn't arrived, marks them here or no-show, and
reaches them (volunteers only, EV22).
**Size:** built-page check. Software Engineer and usability consultant, cold. The designer's sign-off (two rounds) came
first: designer-signoff.md in the built folder.
**Material:** the built shots in docs/design-reviews/2026-12-12-volunteer-event-day-built/ (round 2), the code on
claude/volunteer-event-day. This is an AI review, not testing with real people.

## Blocks people (severity 3)

| # | Finding | Found by | Recommendation |
|---|---|---|---|
| B1 | An under-18 with no adult phone gets "Email Daniel", but the email goes to the teen's own address. The phone rule (never a minor's own number) has no matching email rule | Engineer | Fix: under-18s get only an adult's email; otherwise "No number or email on file". Security test |
| B2 | Two people mark the same person at once: the second sees a red "Not marked as here" next to a green check (shot 38). On the real database the second person instead gets Undo, which would undo the first person's mark | Consultant (3), Engineer (2), designer (N5, 2) | Fix: when the other person's change matches the tap, a calm line, "Angela Brooks marked Sam as here a moment ago", with no Undo. Red only when the changes conflict. Test both |
| B3 | "Guardian not confirmed" says "Check with the Host before Eli starts" with no way to reach the Host, and Mark as here stays the main button | Consultant | The rule is issue 477 (owner, EV26). Add "a way to reach the Host" there and raise it to Now |

## Minor (severity 2)

| # | Finding | Found by | Recommendation |
|---|---|---|---|
| M1 | On a two-day event, Coordinators see Saturday's numbers on Friday; an early setup shift opens all numbers for days | Engineer | Owner question: numbers open per shift, from the start of that shift's day (EV29 applied per day) |
| M2 | The database lets a Coordinator change ended shifts and the previous day's, which the page shows read-only | Engineer | Fix: Coordinators only until 2 hours after the shift ends. Test |
| M3 | Every tap waits for the whole page to re-render; a refresh in flight can make a tap time out on weak signal | Engineer | Fix: no full re-render on a successful tap; time the 8 seconds from sending |
| M4 | On a two-day event, the picked day doesn't move to today if the page stays open overnight | Engineer | Fix: follow today until the person picks a day |
| M5 | A shift dated outside the event's days (a 12:30 AM shift after the last day) has no day button | Engineer | Fix: show it under the day before, like the Now card does |
| M6 | Drawers' bottom buttons sit on the iPhone home bar, and the page behind can scroll | Engineer | Fix: safe-area padding and lock the page while open. Check on a real iPhone |
| M7 | Picking a job from the More drawer may bounce back to the old job | Engineer (unconfirmed) | Fix and add a scripted check |
| M8 | Header says "Updated just now" with a green dot while a save is failing | Consultant | Fix: "Last updated 7:20 PM", no dot, until the next good refresh |
| M9 | A no-show can only change to here, not back to not here yet | Consultant | Fix: add "Change to not here yet" to the No-show row's menu |
| M10 | The phone More slot reads "More / ◆ Bake sale", unlike the other slots | Consultant | Fix: "More / ◆ 1 not here" |
| M11 | Offline marking (keep marks on the phone, send them later) | Consultant | Already issue 475 |
| M12 | A 40-person shift is a very long list with no find-by-name | Engineer | Issue |
| M13 | While one tap saves, other rows lock; wide screens put Contact behind ⋯; the wide bar folds five jobs into "Your jobs"; a no-show's name is muted in light mode | Consultant | Owner already decided each (EV33, EV3, EV26, D4); not reopened |

## Cosmetic (severity 1)

Shot 17 still showed the old countdown (taken before EV35; the code has none: retake). "Everyone's here · 1 open spot"
repeats the header; the offline line is shorter on computers; ◆ before a shift has started; the counts and the kept row
during Undo; the phone Contact drawer has no "Show number"; a light dark-mode scrim at 1440; the loading title says
"Event day" at band contests; the page uses the phone's clock; the window functions answer for any event; the wide ⋯
menu's screen-reader role. Recommendation: one Later issue, except the offline line (same words everywhere) and the
loading title, which are small enough to fix now.

## What's working well

Answer first (who's missing, on top); status never by color alone; plain, calm words; Undo in place; the under-18 phone
rule; the time model past midnight; the pinned offline line; marking is safe in the database (row lock, refusal by
name, retries are no-ops); counts for other jobs carry no names or numbers.

## Designer's wording note

The line before event day: "Phone numbers show from Sat, Apr 24." (or "…from Fri, Apr 23 at 10:00 PM." when earlier),
replacing "Phone numbers unlock on event day (…)".
