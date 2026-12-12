# Volunteer event day, built-page check (issue 394)

Scope: the Coordinator's Volunteers page on event day works as approved (spec
`docs/design-specs/2026-12-11-volunteer-event-day.md`, "What to build", EV1–EV28).

**Who wrote this:** the builder (`mobile-engineer`), as a check against the spec before the designer's sign-off.
Step 10 of the flow, the sign-off itself, is `mobile-ux-designer`'s; this file gives them the pairs and the
differences to start from. It is not a panel review.

How it was shot: the real built components (`VolunteerDay`, `JobBar`, `DayLoadFailed`, the route's `loading.tsx`) on a
throwaway git-ignored route, with the mock-ups' own made-up data (same names, times, and numbers). The page's clock
was set to the mock-ups' times (7:20 PM, 8:40 PM, 12:20 AM, and so on). Taps went through the real server action
to a stand-in database answer, so Saving…, Undo, didn't save, and the refusal are the real code paths. 156 shots:
every state at 390, 820, and 1440, light and dark. `index.txt` pairs each with its approved mock-up; `results.txt`
has the automatic checks.

## Spec items

| # | Item | Result | Shots |
|---|------|--------|-------|
| 1 | Header: title, "Each tap saves right away", job · place · Updated line; Instructions folds; Who sees phone numbers | Pass | 01, 20, 26 |
| 2 | Now card: header and count, "Ends 1:00 AM" after midnight, "Starting soon · 9:00 PM"; Not here yet, Here A to Z, No-show group; "✓ Everyone's here · 1 open spot" | Pass, one small difference (D4) | 01, 03, 04, 05, 26, 33 |
| 3 | Tap and Undo: Undo in place with time left and a bar; row stays, counts move at the tap; "✓ Marked as here" / "Marked as no-show" | Pass, one small difference (D5) | 02, 17 |
| 4 | Saving and failure: "Saving…", other Mark as here buttons dim; after 8 s "Not marked as here. Check your signal" with Try again | Pass, one difference (D3) | 36, 31 |
| 5 | Offline: one pinned line (two lines on a phone, shorter on wide), Mark as here dimmed, Contact works, tap line hidden | Pass | 11, 11b |
| 6 | Contact: phone drawer Call (outlined) / Text (filled); under-18 "Call Daniel" with "Daniel Chen, parent or guardian"; no number shows "No number on file" and "Email Jason"; wide ⋯ with Show number and Mark as no-show | Pass | 15, 16, 32 |
| 7 | Guardian: "Guardian not confirmed", "Check with the Host before Eli starts", Call Joanna first and filled | Pass, one small difference (D6) | 07 |
| 8 | Later and earlier shifts: time order, "No one signed up yet · 2 open spots", Earlier folded, "noon", one spacing | Pass | 01, 05, 07, 20 |
| 9 | Jobs: phone bottom bar with status; 5+ jobs three tabs plus More naming Bake sale, list with "✓ Showing"; wide job switch and "Your jobs (5)" drawer; band job "1 band late · 2 not here"; Bands / Volunteers switch as built | **Fail (part)**: the band job's tab and the switch differ (D1, D2); the rest passes, with one small difference (D7) | 08, 09, 10, 20 |
| 10 | Days: picker beside the title, today picked and solid; past-midnight shift under its own day | Pass | 06, 05 |
| 11 | States: loading skeleton with the real tab count and "Loading the day"; couldn't load; after the event | **Fail (part)**: loading has no skeleton bottom bar and no title (D8); couldn't load and after the event pass | 14, 37, 13 |
| 12 | Dark mode: supporting text stays white | Pass | every `-dark` shot |

## Differences from the approved mock-ups

Each one is a question for the owner (or a fix for the builder) before the panel's look. None was made on purpose
without asking.

- **D1. Band contest Parking tab says "◆ 2 not here", not "◆ 1 band late · 2 not here"** (20, all sizes). The built
  bar shows only the volunteer count for a check-in job. This was already raised at hand-back (Q3). Fix: add the
  band count to that tab's status.
- **D2. Bands / Volunteers switch** (20). The mock-up draws a full-width two-part switch with each side's status
  ("Bands ◆ 1 late", "Volunteers ◆ 2 not here"). The build keeps the existing small switch, which is what spec item 9
  says ("stays as built") and what the mock-up's own caption says ("unchanged"). The drawing and the words disagree,
  so this is a question for the owner: keep the switch as it was, or build the one drawn? The existing switch is
  32 px tall, under the 44 px standard (results.txt); if it stays, that's a GitHub issue to raise.
- **D3. While saving, the other rows' "No-show" buttons dim too** (36). The mock-up dims only the other Mark as here
  buttons; the build dims every mark button on the card while one tap saves (one save at a time). Question: keep
  (nothing can be tapped that would be refused), or leave No-show at full strength as drawn?
- **D4. The No-show row's name is full-strength text in light mode** (33, 34, light). The mock-up shows Sam Ortiz in
  the muted color. Dark mode matches (white in both, item 12). Small; fix in the build if the designer agrees.
- **D5. Undo reads "· 10s" for its first second**, then 9s, 8s… The mock-up shows the moment at 9s; the built shots
  were taken 1.6 seconds in, so they show 9s too. Noted so nobody reads a 10s screenshot as a bug.
- **D6. The warning sign is an outlined line icon**, not a filled ⚠ (07, 31). The design lint requires line icons
  instead of the emoji (docs/design-lessons.md L14). Same place, size, and color.
- **D7. "Your jobs" drawer rows have the job's icon** (09 and 10). The phone More list in the mock-up has the icons
  too (09 matches); the wide drawer in mock-up 10 has none. The build uses the one list for both. Question: keep one
  list (with icons), or drop the icons on wide?
- **D8. Loading** (14). The mock-up shows "← Back to Spring Carnival", "Event day", two skeleton lines, three cards,
  and a skeleton bottom bar with two tabs. The build shows skeleton bars in place of the back link and title, the
  three cards, and no bottom bar. Raised at hand-back (Q7). Fix: draw the back link and title, and a skeleton bar
  with the job count.
- **New state, no mock-up: "Someone else changed it"** (38). The row shows "⚠ Angela Brooks changed this a moment
  ago. The list now shows their change." in red under the name (Angela Brooks is made up). On the real page the list
  then refreshes to their change; in these shots the data is fixed, so Mark as here is still there. Needs the
  designer's look, since no approved picture exists.

Not differences (how the shots were taken): drawers and menus were opened after scrolling the row into the middle
of the screen, so the page behind sits higher than in some mock-ups (15, 16, 32, 34, 35); the 820 and 1440 dark
shots and most 820/1440 states have no mock-up at that size, so `index.txt` names the nearest one.

## Already raised at hand-back, still open

The event-day window (3 hours before the first shift, 2 after the last); the before-window wording; the DayBar
hidden on this page (so the band "Look up times" link isn't on the Volunteers side); two shifts on at once each get a
Now card; the job switch fill doesn't slide; no-shows don't show on the desk; wording for an empty or future day;
taps queuing on a weak signal.

## Still needs a real phone

The Contact drawer's swipe and back button, the bottom bar over the home indicator, Call and Text opening the dialer
and messages, going offline and back on a real network, and contrast in bright sun.
