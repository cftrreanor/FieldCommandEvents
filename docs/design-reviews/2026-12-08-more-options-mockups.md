# Mock-up panel: a volunteer job's More options, and new homes for what only the old job page had

2026-12-08. Mock-ups: `docs/design-reviews/2026-12-08-more-options-mockups/` (01–23 round 1, 24–48 round 2). Spec:
`docs/design-specs/2026-12-08-volunteer-more-options.md`. Owner decisions so far: MO1–MO4 and N1–N6 in
`docs/design-decisions/2026-12-06-volunteer-event.md`.

Panel (mock-up panel; routing.md): UX Designer, UI Designer, UX Content Manager, Software Engineer, and the usability
consultant, each cold. Verdict: build after fixes. More options itself is short, phone-first, and clear about saving;
the weak spot is what happens after publishing (changes and age rules don't reach the people already signed up).

## Severity 4 (blocks)

| # | Finding | Raised by |
|---|---------|-----------|
| S1 | Saving More options through today's job save (`updateStation`) writes the instructions and Adults only too, so a place-only save would erase "What they do" (also when two organizers edit at once). Needs its own save that changes only the field that changed, with a test that instructions survive | Engineer |

## Severity 3 (block until the owner decides)

| # | Finding | Raised by |
|---|---------|-----------|
| S2 | Changing where volunteers report (or drop off, or what they do) after people signed up doesn't reach them: their email has the old place. The job page says nothing; the items drawer says "nobody is emailed" | Consultant, Content |
| S3 | Adults only with teens already signed up: the hint says "everyone on this job is 18 or older" (false), the warning vanishes after saving, and there's no way to see who they are | Consultant, UX, Content, Engineer (2) |
| S4 | The sign-up page never shows age rules: a 15-year-old picks "1 spot left" and is turned away later | Consultant, UX, Content |
| S5 | Import: an "Under 18" column defaults to "Not in my spreadsheet", and the database import doesn't check age rules, so teens land on adults-only jobs; skipped rows vanish after import; volunteers can be emailed before the event is published; no undo | Consultant, UX, Engineer |
| S6 | Event day: Who's signed up sits below the job setup, and "Arrived / Not checked in" offer no way to check someone in | UX (UI 2) |
| S7 | Old "report to" places from jobs made before the redesign (and carried by copies) would appear on live sign-up pages at once | Engineer |
| S8 | **Correction to N5:** the sign-up page *does* stop under-18s picking items from a list marked Adults only (`signup-form.tsx`), though the database doesn't. Removing the checkbox would leave that setting stuck on | Engineer |
| S9 | Phone numbers on Who's signed up: hosts and Volunteer Leads already see them any day (only Coordinators wait for event day), a teen's own phone is shown, and the parent's phone isn't stored where the roster can read it | Engineer |
| S10 | Ten links still open the old page for a volunteer event (job page, event page, team page, setup checklist, new-job redirect, copy "[new date]" links, `?more=`); band contests must keep theirs | Engineer |
| S11 | Where volunteers report is a one-line box: long text and a copied event's "[new date]" are hidden past the edge | UI, UX, Consultant, Content (2) |

## Severity 2

- Two saving styles on one job (drawers need Save; More options saves as you go); closing a drawer or leaving after a
  failed save doesn't ask (UI, UX, Consultant, Content, Engineer)
- Checking Adults only erases the adults-needed number (UX, Engineer); "1 adults" (Content, 1)
- Notices look like text boxes (UI); the ⓘ on Who's signed up is small and unnamed (UI, UX, Content)
- The published job card shows different controls in 18 and 35–37 (UI, UX)
- Report to / Drop-off laid out differently on the sign-up page, email, and My sign-ups; the email splits "Where" from
  "Report to"; My sign-ups has no address; the items email has no drop-off place (UI, UX, Content, Consultant, Engineer)
- Phone numbers break across lines (UI, Consultant); "Signed up by" should say parent or guardian (Content);
  "Arrived" vs "Not checked in" (Content); the roster goes stale on event day (Engineer); whether a shift has its adult
  (Consultant)
- Import: the count before a Shift column is picked, "Import" losing its count, "paper sheet" overpromising, the
  no-shifts dead end (UI, UX, Content, Consultant)
- Daily summary: turning it off can't be undone by a non-host; "Change" shown to people who can't save; no "off" state
  (Consultant, UX, Engineer)
- "7 of 9 items covered" on a 3-item list (Content); Items to bring on "Pick your shifts" with nothing to pick (Content);
  no main button drawn on Pick your shifts (UI)
- Long instructions make the sign-up page very long: 3 lines and "Show more" (Engineer)
- Out-of-order saves on weak signal (Engineer); screen-reader names and announcements (UX, Consultant, Content)
- UI's −/+ steppers on adults needed: not taken (CLAUDE.md: number fields are `NumberInput`, a type-in box without
  arrows)

Severity 0–1: drawer title wrap and Close vs Cancel, red vs amber, Back button weight, card heights, mixed control
styles, dark helper text contrast, "Drop-off" as a noun, "Your lead" vs "Coordinator", "A Host", help text wording, the
server's 2,000 limit on What they do, missing states (items Coordinators with Remove, Show all, import after publish).

## Owner decisions

Answered 2026-12-08: N5 (changed) and P1–P6 in docs/design-decisions/2026-12-06-volunteer-event.md.

## Round 3 light check (consultant), commit d6a4d1d4

Verdict: build after fixes. The round 1–2 fixes work (no save erases another field, age rules shown before anyone picks,
one Report to / Drop-off layout, the event-day roster first with check-in, the missing states drawn).

| # | Finding | Severity |
|---|---------|----------|
| C1 | Import has one "Cell phone" column, so a typed-up sheet's Under 18 row stores and shows the teen's own number (breaks P2). Add optional "Parent or guardian name" and "Parent or guardian phone" columns, never keep a teen's own number, draw the imported teen's row | 3 |
| C2 | "Release spot" removes a teen and emails with one tap: no confirm, no undo | 3 |
| C3 | "1 adult per shift" on the sign-up page reads as a cap: "1 spot per shift kept for an adult (18+)" | 2 |
| C4 | What a teen sees after picking an adults-only spot, once they say they're under 18, isn't drawn | 2 |
| C5 | Import's email checkbox before publishing looks usable: replace it with one line | 2 |
| C6 | A skipped import row gives no hint of the right shift name | 2 |
| C7 | Screen-reader names for repeated buttons; focus after Check in; announcements | 2 |
| C8 | At 1440 on event day the job list shows spots filled, not who's here or a missing adult | 2 |
| C9 | The Coordinator view (54) shows Edit, Change, Add shifts, and Delete job | 2 |
| C10 | "Drop off:" not yet "Drop-off:" (fix not done); small wording and mock-data fixes (58, 56, 11, 14, 26, 34, 36, 55) | 1 |
