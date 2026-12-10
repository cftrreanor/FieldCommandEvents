# Setup shared fixes: mock-ups (2026-12-10)

Mock-ups for `docs/design-specs/2026-12-10-setup-shared-fixes.md` (scope: owner S1–S3 in
`docs/design-decisions/2026-12-10-setup-shared-fixes.md`). Phase: Design. Meetings ("people") unless the name starts
with `c-` (parent-teacher conferences, "families"). Main shots at 390 px; key screens also at 820, 1440, and 390 dark.
All at 2× pixel density. `00-overview.png` puts five before-and-after pairs side by side.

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
  the clock at about 9:10 AM (3:30 PM for the conference).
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
| 20 | **Event page, published** (come back later) | 390, 820, 1440, 390 dark |
| 21 | Event page, just published (the same page with the arrival note) | 390, 1440 |
| 22 | Event page, event day: Today card first | 390, 820, 1440, 390 dark |
| 23 | Event day, another Host on the account (no names) | 390 |
| 24 | Event page, weekly | 390 |
| 25 | Weekly, a day with no meetings today (today's "event day" rule, issue 449) | 390 |
| c-20, c-21, c-22 | Conference: published, just published, event day | 390, 1440, 390 dark |
| 30 | Details step on a draft, come back to: later steps plain "Not yet" | 390 |
| 31 | **Meeting times right after step 1**: no status in the header, Where you'll meet plain | 390, 820, 1440, 390 dark |
| 32 | The same with See all steps open | 390 |
| 33 | Where you'll meet with Meeting times skipped: Meeting times amber (reached) | 390, 1440 |
| 34 | Where you'll meet partly saved: status only in the bar | 390, 390 dark |
| 35 | **Publish, not ready** (trying to publish: amber strip, no extra line) | 390, 1440, 390 dark |
| 36 | Publish with two steps missing: the card names one, the line names the other | 390 |
| 37 | Publish, ready | 390 |
| 38 | Unpublished with 4 people booked | 390 |
| c-31, c-35 | Conference: times after step 1, Publish not ready | 390 |
| 40 | **Pinned bar with two buttons**: status on its own line | 390, 820, 1440, 390 dark |
| 41 | The same with the keyboard up (second line steps aside) | 390 |
| 42 | Live place change: Cancel and Save changes | 390 |
| c-40 | Conference: "Save and email 2 families" | 390 |

Item 4 (Event settings names Description) shows on every event-page shot (20–25, c-20–c-22), last row.
