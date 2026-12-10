# Setup shared fixes: mock-ups (2026-12-10)

Mock-ups for `docs/design-specs/2026-12-10-setup-shared-fixes.md` (scope: owner S1–S7 in
`docs/design-decisions/2026-12-10-setup-shared-fixes.md`). Phase: Design, **round 2** (after the panel report
`../2026-12-10-setup-shared-fixes-mockups.md`; the spec's "Round 2 changes" lists each finding). Meetings ("people") unless the name starts
with `c-` (parent-teacher conferences, "families"). Main shots at 390 px; key screens also at 820, 1440, and 390 dark.
All at 2× pixel density. `00-overview.png` puts five before-and-after pairs side by side (02/20, 04/22, 06/31, 08/35, and 09/40 cropped to
the page end).

## How they were made

- **Before (01–09, c-01, c-03):** copies of today's built screenshots, from
  `../2026-12-10-meetings-setup-built/` (56, 70, 71, 20, 37, 50, 62) and `../2026-12-10-conference-spacing/` (09 and 10
  "after"). Nothing re-drawn.
- **After (20 and up):** a throwaway page (`src/app/qa/setup-shared-fixes-mockups/`, git-ignored, never committed)
  that draws the **real built** step forms and Publish step (`conference-steps.tsx`, `conference-publish.tsx`) with
  made-up data, under a copy of the step bar changed as the spec says, a copy of the pinned bar for the two-button case,
  and the one event page built from the just-published layout with the real Badge, Copy button, and AutoRefresh.
- Made-up people only: College counseling and Senior check-ins at Cedar Ridge High; Spring conferences at Cedar Ridge
  Elementary; Ava Lopez, Minh Nguyen, Jacob Reyes, Ella Brooks, Liam Ortiz. Event-day shots use Thu, Dec 10, 2026, with
  the clock at about 9:10 AM (3:20 PM for the conference); 26 is at 9:40, 28 after 11:50, 29 at 9:20; 25 is a Monday
of the weekly event.
- The throwaway page has no menu button or feedback footer in its header bar (the real header has both).

## Screens

| # | Screen | Widths |
|---|---|---|
| 00 | Overview: before and after for items 1, 1 (event day), 2, 2 (Publish), and 3 | sheet |
| 01 | Before: just published (today's second layout, "…/book" link) | 390 |
| 02, 03 | Before: published event page (Links to share, four buttons, "…/e/college-counsel…") | 390, 1440 (squeezed summary) |
| 04, 05 | Before: event day (Run meetings bar, filled Your meetings, side rail) | 390, 1440 |
| 06 | Before: Meeting times right after step 1: "◆ Needs work: Where you'll meet", status twice at the top | 390 |
| 07 | Before: Where you'll meet partly saved: "◆ Partly saved" in the header and "◆ Everything else is saved" in the bar | 390 |
| 08 | Before: Publish not ready: said three times | 390 |
| 09 | Before: pinned bar with two buttons, status in a sliver | 390 |
| c-01, c-03 | Before: conference just published and event page | 390, 1440 |
| 20 | **Event page, published** (kind in the date line; See booking page; hours, time zone, and room on the rows) | 390, 820, 1440, 390 dark |
| 20b | Fully booked: "Fully booked" badge, Copy outline (new) | 390 |
| 20c | Event over: "Booking closed", "No upcoming meetings · 4 past" (new) | 390 |
| 21 | Just published: the same page with the calm published note | 390, 1440 |
| 21b | Just published with 0 booked (new) | 390 |
| 22 | **Event day**: Today card first, "Run today's meetings" | 390, 320 (new), 820, 1440, 390 dark |
| 24 | Weekly, a day with no meetings: no Today card, "Next:" in Your meetings, Copy filled | 390 |
| 25 | Weekly, a meeting day (Monday): Today card | 390 |
| 26 | Event day between meetings: Next only (new) | 390 |
| 27 | Event day, Now already marked "Met" (new) | 390 |
| 28 | Event day after the last meeting: "3 met, 1 no-show" (new) | 390 |
| 29 | Event day with no one booked today (new) | 390 |
| c-20, c-21, c-22 | Conference: published, just published, event day ("Minh Nguyen's family") | 390, 1440, 390 dark |
| 30 | Details step: shared who-sees sentence and the description line (S6) | 390 |
| c-30 | Conference Details step: the same sentence (was "family details") (new) | 390 |
| 31 | **Meeting times right after step 1**: navy Now, step shapes, neutral bar "Saves once you add your day and hours" | 390, 820, 1440, 390 dark |
| 32 | The same with See all steps open | 390 |
| 33 | Where you'll meet with Meeting times skipped: Meeting times amber and striped, "Needs work" link | 390, 1440 |
| 34 | Where you'll meet partly saved: "◆ 3 boxes to fix" / "Everything else is saved" | 390, 390 dark |
| 35 | **Publish, not ready**: one card, the missing step as a link | 390, 1440, 390 dark |
| 36 | Publish with two steps missing: both in the card, header "Day and hours not set yet" | 390 |
| 37 | Publish, ready | 390 |
| 38 | Unpublished with 4 people booked: two-line note, the rest behind ⓘ | 390 |
| c-31, c-35 | Conference: times after step 1, Publish not ready | 390 |
| 40 | **Pinned bar with two buttons**: words on their own line, two equal button columns | 390, 320 (new), 820, 1440, 390 dark |
| 41 | The same with the keyboard up (second part steps aside) | 390 |
| 42 | Live place change: "Not saved yet · Nobody is emailed" | 390 |
| c-40 | Conference: one count, "1 meeting doesn't fit", "Save and email 1 family" | 390 |
| c-43 | Conference: "I'll contact them myself" picked, "Save, I'll contact 1 family" (new) | 390 |

Item 4 (Event settings names Description) shows on every event-page shot, last row: "Description, Co-hosts, emails,
and unpublish".

## Round 2: what changed in this folder

- **Removed:** 23 (event day for "another Host"; untrue, panel finding 2).
- **New:** 20b, 20c, 21b, 22-320, 26, 27, 28, 29, c-30, 40-320, c-43.
- **Redrawn:** every after shot (20–22, 24, 25, c-20–c-22, 30–38, c-31, c-35, 40–42, c-40) and 00-overview. Before
  shots unchanged.
- Out of scope and not drawn: joining video from the Today card (issue 457) and Cancel asking before discarding
  (issue 458).
- Seen in the shots and left as built: the unselected radio ring in the left-out card is amber (spec section 8 says
  gray; the mock-ups use the real component), and at 320 px the built time field cuts "11:00 AM" short (40-320).
