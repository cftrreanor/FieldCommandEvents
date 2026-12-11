# Design review: setup shared fixes, light check of round 2 (mock-ups)

| | |
|---|---|
| **What was reviewed** | Round 2 mock-ups (screens 20 on) in `2026-12-10-setup-shared-fixes-mockups/`, after S4–S7 |
| **Stage** | Mock-ups before building |
| **Size** | Light check by the five roles that raised round 1's findings: UX, UI, Content, Engineer, consultant |
| **Date** | 2026-12-10 |
| **Not reviewed** | Fields inside each step, failed-save messages, package limits, the booking page, emails |

## The consultant's verdict

Build after fixes. "A clear step forward": the event page leads with the job, the step bar says where each step stands
with shape and words, and the two-button bar has room for its words. What's left is mostly states not followed all the
way through: the Today card and booking card keep telling the organizer to act once the day is done, nobody booked, or
the event is over. The change that would help most: the main action follows the state of the event.

## Blocks people (severity 3), Engineer only

### R1. Open times, "Fully booked", and the bar count the wrong thing · severity 3 · found by 1 of 5
- **Where:** 20, 20b, 21, 21b, c-20, c-21, and the Today cards; built as total times minus every booking
  (`page.tsx:826-852`, `conference-access.ts:19-25`)
- **What happens:** Some bookings sit outside the list of times on purpose (a meeting kept at 11:00 after the hours
  change, "They keep 11:00", `conferences/actions.ts:187`; a time typed in when rescheduling). After saving 40 with
  "I'll contact them myself", the page would say "4 booked · 0 open times" and "Fully booked" while the booking page
  offers 9:30 and 10:30. Weekly events also count times families can't book yet (24-hour notice).
- **Who it hurts:** The organizer deciding whether to share the link again, and families who'd book.
- **Suggested fix:** Count open times as families see them (the times `conference_open_times` offers), booked as
  upcoming bookings, and set "Booking open", "Fully booked", and "Booking closed" from those counts everywhere
  (including My events). If that needs a small database function for organizers, it grants access in its own file and
  gets a case in security_test.sql.
- **Bucket:** A (it's how the approved counts, round 1 findings 11 and 12, have to be built)

### R2. Weekly events count as "event day" for the whole date range · severity 3 · found by 1 of 5
- **Where:** `event-day-actions.ts:31-32`, `page.tsx:314-315`, `layout.tsx:21-22`
- **What happens:** A Nov 30 – May 26 weekly event is "event day" every day for six months, so the day tab bar,
  30-second refresh, and day layout show on 24's Thursday, and a weekly draft or unpublished event loses its step bar
  while its range is running. Screen 24 can't be built as drawn without fixing it.
- **Already decided?** Today's behavior: [issue 449](https://github.com/cftrreanor/FieldCommandEvents/issues/449)
  (Later). Round 1 finding 8 (approved) needs the same rule for the Today card.
- **Suggested fix:** One "meeting day today" rule (a weekday with hours, not a closed date, published), used by the
  Today card and the day tab bar for conferences and Meetings. That closes issue 449 for these two kinds.
- **Bucket:** D, owner question 1

## Should fix (severity 2): fix in the mock-ups (A)

- **R3. The main action follows the day** (4 of 5): after the last meeting (28) the button becomes an outline "See
  today's meetings" (or stays filled with "1 not marked yet" if any aren't marked); with nobody booked today (29) Copy
  booking link is the filled button; the badge says "Booking closed" once no time can be booked.
- **R4. Your meetings stays on meeting days** (UX, consultant): a short Your meetings row under the Today card ("4
  booked" one day; "12 booked · Next after today: Mon, Dec 14" weekly).
- **R5. Event over leads with results, not sharing** (UX, consultant): Your meetings first ("4 meetings · 3 met, 1
  no-show"), the booking card one line ("Booking closed · See booking page"), no Copy or QR. Draw it after the 30-day
  deletion too (Engineer).
- **R6. "Open times" means one thing** (Content): on event day "N open times left", counted from now.
- **R7. One phrase per step** (Content; UX and consultant at severity 1): "Add your day and hours" and "Choose how you'll
  meet" at every width, in the step bar, Publish card, and buttons.
- **R8. Unpublished: reminders pause, and a way to see who** (Content, UX): "The 4 people who booked keep their times.
  Reminders pause while it's unpublished · See who", once the build confirms reminders start again on publishing.
- **R9. "Save, I'll contact 1 family"** (Content, UI): "Save without emailing".
- **R10. The two-button bar's main label wraps** (UI): Cancel takes its own width, the main button the rest, one line;
  below 360 px they stack, main first. (This replaces round 1's "two equal columns".)
- **R11. "See booking page ↗" wraps** (UI): label and arrow centered together, or each button on its own row under
  400 px.
- **R12. Now and Next break mid-phrase** (UI): time and name on line 1, how they meet on line 2.
- **R13. "Met" looks like a button** (UI): "✓ Met" in green inside the row; the Now line dims once marked.
- **R14. Published and Unpublished notes look alike** (UI): green for published, neutral for unpublished, with its
  warning inside the box.
- **R15. The one-button bar still has no top line, and its status runs three lines** (UI): round 1 finding 6 wasn't
  applied to 30–38. Same border on every pinned bar; status on its own line at 390.
- **R16. Next is filled on step 1 and outline on steps 2–3 for no visible reason** (UI): one rule, checked against the
  setup pattern.
- **R17. "3 boxes to fix" goes to them** (UX; consultant at 1): a 44 px link to the first box, then the next.
- **R18. Today card states a build would guess** (Engineer): not marked after the last meeting, a meeting running long,
  phone-call meetings, and a booking canceled today.
- **R19. "Saves once you add your day and hours" must be true** (UX, consultant): if length and breaks are kept before
  the day is set, say so; if not, say what's lost. Check the code first.
- **R20. Who sees bookings includes notification addresses** (Engineer): people added under "Who gets notifications"
  get booking emails with names (`notify-actions.ts`). The organizer's sentence names them too, as the families' note
  does ("and the people you've chosen to notify").

## Already decided (B)

- **A place change says "Nobody is emailed" with no choice** (UX, consultant, Content): M3 decided words only, and
  emailing about a new place is [issue 418](https://github.com/cftrreanor/FieldCommandEvents/issues/418). The build
  checks whether reminders carry the new place and, if they do, the bar says "Nobody is emailed now. Reminders show the
  new place".
- **Description on the Publish card too** (UX): S6 chose one line on Details.
- **The locked "Every week" option gives two reasons** (consultant): package limits stay in
  [issue 448](https://github.com/cftrreanor/FieldCommandEvents/issues/448).
- **Tab bar and side rail on event day** (Engineer): the spec hides them on the event page while the Today card shows
  (round 1, finding 14).

## New behavior or today's behavior, for issues (C)

- **Time fields cut off at 320 px** (consultant, UI): "11:00 AN" and "10 min" wrapping, in the shared time field
  (today's behavior, every kind).

## Owner questions (D)

1. **R2:** fix "event day" for weekly conferences and Meetings in this piece (closing issue 449 for them)? Recommend yes:
   the Today card needs the rule anyway, and the change is small.

## Polish (severity 1)

Each reviewer's list, to fix in the mock-ups where it's in scope: "Co-hosts" and "no-show" hyphens render with spaces
(a font fallback, also in today's build); 37's date line drops "Meetings"; weekly dates show the year when it isn't this
year and read "Mondays and Wednesdays, 2:00 PM – 3:30 PM"; "Published · People can book now"; "Liam Ortiz's family";
"After you save, they show first in Your meetings"; "Needs work: Meeting times" says what's missing on phones too;
"Everything else can wait" → "Nothing else is needed to publish"; the booking card title matches other card titles; the
Today card at 1440 is capped in width and shows its time zone; "See booking page" says it opens in a new tab; the
Offline state of "Updates on its own" drawn; the arrival note's close rule stated.

## What's working well

- The event page leads with the job, one filled action per state; rows carry real values (date, hours, time zone, room)
- The Today card answers who's now, who's next, and how many, at 320 to 1440 and in dark
- The step bar gives each state a shape and words; no contrast failures (UI measured every token)
- Publish says what's missing once, in one card, with the fix as the button
- Live changes name who's affected and the button says the result ("Save and email 1 family")
- The slot math, event-day counts, met and no-show, and "Nobody is emailed" all match the code (Engineer)
- "Families" and "Minh Nguyen's family" throughout conferences; brand voice holds

## Limits

This is an AI review, not testing with real people. Before launch, try the event page on event day with two or three
real organizers.
