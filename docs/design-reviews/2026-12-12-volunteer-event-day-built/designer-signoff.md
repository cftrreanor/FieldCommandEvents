# Volunteer event day, designer's sign-off (issue 394)

Scope: the Coordinator's Volunteers page on event day works as approved (spec
`docs/design-specs/2026-12-11-volunteer-event-day.md`, "What to build", EV1–EV28).

**Who wrote this:** `mobile-ux-designer`, step 10 (the author checking its design was delivered). It is not a panel
review; the panel still reviews cold afterward.

**How:** every built shot was put next to its approved mock-up (the same file name in
`docs/design-specs/2026-12-11-volunteer-event-day/`, and the full set the mock-ups came from for the sizes that folder
doesn't keep). Each pair was checked by eye at 390 light and dark, and at 820 and 1440 light. A pixel difference then
found every place a pair differs. Most pairs match to the pixel; the differences below are all of them, apart from
scroll position in the drawer, menu, and scrolled shots (15, 16, 32, 34, 35, 11b) and where the side Feedback tab
lands in a full-page shot.

## Spec items

| # | Item | Result | Notes |
|---|------|--------|-------|
| 1 | Header | Pass | 01, 20, 26 match |
| 2 | Now card | **Fail, small** | D4: the No-show row's name is full strength in light mode (33, 34, 35) |
| 3 | Tap and Undo | Pass | 02, 17 match. (Mock-up 02 shows Undo with a pale fill: that's the pointer still resting on it after the tap. The build is right.) |
| 4 | Saving and failure | Pass | 31 matches. 36 differs in D3, which I accept (below) |
| 5 | Offline | Pass | 11 and 11b match at every size |
| 6 | Contact | Pass | 15, 16, 32, 34, 35 match, phone drawer and wide one-row menu |
| 7 | Guardian | Pass | 07 matches; the line icon is D6, accepted |
| 8 | Later and earlier shifts | Pass | "noon", one spacing, no stray divider on Close out |
| 9 | Jobs | **Fail** | D1 (band tab status), D2 and N3 (Bands / Volunteers switch: look and place), N1 (picked tab in dark mode). D7 accepted |
| 10 | Days | Pass | 06 matches: picker beside the title, Saturday solid |
| 11 | States | **Fail** | D8: loading has no title, back link, or skeleton bottom bar. 37 and 13 match |
| 12 | Dark mode, white supporting text | Pass | every dark pair matches except N1 |

Also on every 820 shot: N2, extra blank space under the page.

## Verdicts on the builder's differences

| # | Verdict | Reason |
|---|---------|--------|
| D1 Parking tab "◆ 2 not here", not "◆ 1 band late · 2 not here" (20, and the wide job switch on 26) | **Fix to match** | The words are in the approved spec (item 9) and mock-ups, so the owner already decided. It only goes to the owner if the builder can't get the band count onto that tab |
| D2 Bands / Volunteers switch is the old small one | **Owner question** | The spec says "stays as built"; the mock-ups (and EV8/EV9) draw the full-size switch with each side's status. The old one is 32 px tall and drops the band status. My recommendation: build the drawn switch. If it stays, raise a GitHub issue for the 32 px targets |
| D3 While saving, the No-show buttons dim too (36) | **Accept** | Nothing can be marked while a tap saves, so No-show is really off too. Dimming a control that won't respond is right (design lesson L7); my mock-up left it bright, which would have been a dead button. Update the spec line to "the other mark buttons dim", and log it once the owner agrees |
| D4 No-show row's name is full strength in light mode | **Fix to match** | Muted name plus the "No-show · 1" heading is how the drawing sets that group apart. Muted in light only: dark stays white (item 12) |
| D5 Undo reads "· 10s" in its first second | **Accept** | Not a difference: the countdown starts at 10, and the shots taken 1.6 s in show "· 9s" like the mock-up |
| D6 Outlined warning icon, not the ⚠ emoji | **Accept** | Line icons are the house rule (L14); same place, size, and color |
| D7 Icons on the wide "Your jobs" drawer rows (10) | **Accept** | One list for phone and wide, and the phone list in the mock-up (09) already has them. The icons add no extra line and match the bottom bar |
| D8 Loading: no title, back link, or bottom bar (14) | **Fix to match**, one part to the owner | Spec item 11 is approved: "Event day" is known before data, so draw it in place of the skeleton block, with a skeleton line for the back link, and add the phone skeleton bottom bar. If the route's loading screen can't know the job count, ask the owner whether two placeholder tabs will do |

Compared with your leaning, I differ on D1 and D8 (fix, not owner: both are already approved), D3 (accept, reason
above), D5 (accept, it isn't a difference), and D7 (accept).

## New state 38, "someone else changed it"

The place and style fit the page: it's the same status line as 31 (warning line icon, red, under the name). Brand voice
passes (no exclamation points or lists). Three changes, so it reads like the other refusals and says what happened to
*your* tap:

1. **Words.** Use the 31 pattern, "what didn't happen, then why", and drop the second sentence, because the refreshed
   row shows the change anyway:
   - Mark as here refused: **"Not marked as here. Angela Brooks changed it a moment ago"**
   - No-show refused: **"Not marked as no-show. Angela Brooks changed it a moment ago"**
   - Change to here / Change to not here yet refused: **"Not changed. Angela Brooks changed it a moment ago"**

   No closing period, the same as the other status lines on the page ("✓ Marked as here", "Not marked as here.
   Check your signal").
2. **Length.** At most two lines at 390 (it is two now; the new words also fit in two).
3. **Behavior.** Keep the line on the person's row after the list refreshes, even if they move to another group, until
   the next tap on that row or 10 seconds. Screen readers hear the same words.

Style: no change. Keep the 14 px semibold red text with the outlined warning icon, as on 31.

## Other differences (not in D1–D8)

- **N1. Dark mode: the picked bottom-bar tab's name is white.** The mock-up has the picked tab in the light brand blue
  (`#9CC3EE`), so the picked tab differs by more than its pill. Every dark phone shot. **Fix to match** (severity 1).
- **N2. Tablet (820): about 80 px of blank space below the footer** on every 820 shot (and the footer sits about 40 px
  lower on 13). It looks like the bottom bar's spacer, which should hide from 768 px up with the bar. **Fix to match**
  (severity 1).
- **N3. Wide (820 and 1440), 20: the Bands / Volunteers switch sits above the job switch, outside the Parking
  panel.** Approved option A (R62, spec item 9) puts the duty tabs inside the job's panel, under "Parking · Stadium
  south lot", so they read as part of Parking, not the whole page. This is about *where* it goes, whatever the owner
  decides on its look in D2. **Fix to match** (severity 2).
- **N4. The built checks (`results.txt`) have no contrast or brand-voice check.** By eye, every pair holds the same
  colors as the mock-ups, which passed AA in both modes, and the words match. Please add the AA contrast and voice
  checks to the shot script before the panel's look, so it isn't only my eye.

## What happens next

Fixes to match: D1, D4, D8 (title, back link, bar), N1, N2, N3, and state 38's words and behavior. To the owner: D2
(which switch), D8's tab count if it can't be known, and confirming D3, D5, D6, and D7 as accepted (then logged in
`docs/design-decisions/`). After the fixes, a re-check of 14, 20, 26, 33, 34, 35, 38, and one dark and one 820 shot,
not the full set.

Still needs a real phone (as the builder noted): the drawer's swipe and back button, the bar over the home
indicator, Call and Text, offline on a real network, and bright sun.
