# The volunteer check-in desk, phone first

**Scope (owner, 2026-12-08): the check-in desk works on a phone.** Everything else noticed along the way is in
"Out of scope" (section 9), each with a priority score, for the owner to pick from.

Phase: **Design** (mock-ups, round 1). Mock-ups: `docs/design-reviews/2026-12-08-checkin-desk-mockups/`
(`00-overview.png` is the contact sheet). The throwaway mock route is `/qa/checkin-desk-mockups?s=<state>`
(git-ignored). "Before" is the real `Desk` component with made-up rows; the rest is a copy of it with only the tabs
replaced. Made-up people and events only.

## 1. The problem

The desk (`src/app/dashboard/events/[eventId]/volunteers/page.tsx` and `desk.tsx`, opened from "Check in volunteers"
and from Who's signed up's "Find someone by name or phone" link, `#find`) has a row of folder tabs: "Overview · Who's
not here yet", then one tab per job ("Face painting · 5 of 7 here"). With more than two jobs the tabs run off the side
of a 390 px phone (screen 01: "Ticket table" is cut, and four more jobs are out of sight). That breaks the phone
standard "nothing hidden sideways" (`.claude/skills/design-review/standards.md`, L12).

## 2. What changes and what stays

**Changes (only what the tabs force):**

| Today | Drawn |
|---|---|
| A row of tabs: Overview, then a tab per job | **No tabs.** On phones, Overview holds a **"Jobs · 6" list**: one row per job, its name (wrapping, never cut) and "5 of 7 here · 1 open spot", with a chevron. Tap a row to open that job |
| Overview's 2-column tiles (name cut to one line: "Bake sale table and lem…") | **Replaced by the same Jobs list** (the tiles and the tabs did the same job twice). Same facts: here of signed up, open spots on shifts not over |
| Back to Overview: tap the Overview tab | **"← Overview" in the pinned bar,** beside the count, while a job is open. One tap, and it stays in reach however far down a long job you scroll |
| Which job you're on: the highlighted tab | **The job's name as a heading** at the top of its view, with the same line as its row ("Face painting / 5 of 7 here · 1 open spot") |
| 1440: the same tab row | **Two columns, like Jobs and shifts:** the list on the left (Overview first, "Who's not here yet · 4", then every job), the chosen view on the right. The chosen row has a bar on its left edge and a tinted background, and the heading on the right names it. No "← Overview" link at 1440 (the Overview row is always there) |
| One job: two tabs (Overview, the job) | **No list:** the job's shifts show straight away, under the count and search (owner question Q2) |
| Search with no match: "…Open their sign-up's tab." | "No one matches that. To add a walk-up, clear the search and pick their job." (the tab is gone) |
| Search results: a list with no count | Adds one line above the list: "7 people match, across every job" (announced as a status), so it's plain the search isn't limited to the job you were on |

**Stays exactly as built:** the page title, its intro, and "Updates on its own"; the pinned bar with the count
("17 / 31 checked in") and the search box (at the top, searching every job by name, phone, or email); every shift card
(time, Now, Ended, title, "1 of 3 here · 3/4 filled"), the folded ended shift line (owner BC7), Check in, ✓ Here with
Undo, Release spot with its confirm, + Add walk-up and its form; phone rows by the roster rule (an under-18's number is
their adult's); Not here yet and Need help now on Overview, in the same order, words, and buttons (a Need help now row
still opens its job); "Check-in and walk-ups turn on the day before…"; the auto refresh.

**Getting around, in taps:**
- Overview → a job: 1 (its row). From the search results, a person's row works as today.
- A job → Overview: 1 ("← Overview" in the pinned bar; the phone's Back button too, build note B3).
- A job → another job: 2 ("← Overview", then its row). At 1440: 1 (its row on the left).

## 3. Every state (390 light unless named)

| # | State | File(s) |
|---|---|---|
| 01 | Today's desk with 6 jobs: the tabs run off the side, the tiles cut a long name | `01-before-tabs-overflow-390` |
| 02 | Overview on event day: Jobs · 6, Not here yet (4), Need help now (2) | `02-overview-390`, `-390-dark`, `-820`, `-1440` |
| 03 | Face painting picked: its heading, the folded 9:00–10:00 AM shift (ended, 4 of 4), the Now shift (1 of 3 here, 1 open spot, + Add walk-up) | `03-job-picked-390`, `-390-dark`, `-820`, `-1440` |
| 04 | The first screen (390 × 844) of Overview: all 6 jobs and their "N of M here" in view. This is the "picker": it doesn't open or close, it's always the list | `04-first-screen-jobs-list-390` |
| 05 | Search "ma": 7 people across 5 jobs, each row naming its job and shift time | `05-search-across-jobs-390`, `-1440` |
| 06 | Search with no match | `06-search-no-match-390` |
| 07 | Arriving from `#find`: the search box has focus, the pinned bar sits at the top, the keyboard covers the bottom 300 px; the box and the jobs list show above it | `07-from-find-keyboard-390` |
| 08 | One job only: no list, no "← Overview"; its shifts show at once | `08-one-job-390`, `-390-dark` |

The numbers are worked out from the sample rows (`src/app/qa/checkin-desk-mockups/data.ts`): 31 signed up, 17 here;
4 not here yet on shifts that have started; 2 shifts now with an open spot. Every row, heading, and the 1440 list
agree (L1, L26).

Not drawn, unchanged by this piece: before the desk's days (read-only rows, "turn on the day before"), before event
day (Overview's note instead of Not here yet), the walk-up form open, Release spot's confirm, and a job with no one
signed up yet (its row and heading say "No one signed up yet").

## 4. Words

| Where | Words |
|---|---|
| Phone Overview, list heading | Jobs · 6 |
| A job's row and its heading's line | 5 of 7 here · 1 open spot (no open spots: "5 of 7 here"; nobody yet: "No one signed up yet") |
| 1440 list, first row | Overview / Who's not here yet · 4 (before event day: "Who's not here yet") |
| Pinned bar, a job open (phones and tablets) | ← Overview |
| Search, a count above the results | 7 people match, across every job (1: "1 person matches, across every job") |
| Search, no match | No one matches that. To add a walk-up, clear the search and pick their job. |

Brand voice checked: no exclamation points, no periods on the heading, labels, or row lines, sentence case, "and"
not "&" in new words. "Job" is the setup's word for what the desk called a "sign-up" or "station" (L5); the new words
use "job".

## 5. Phone text budget (L37)

No new explaining text. Lines at 390, before → after: the intro, 3 → 3 (out of scope, item O2); Not here yet's line,
2 → 2; Need help now's line, 2 → 2; the no-match line, 2 → 2. New: "Jobs · 6" (1 line, a heading) and the search
count (1 line). The tiles' 3 lines each became the rows' 2 lines each.

## 6. Build notes

- **B1.** In `desk.tsx`, remove `TabButton` and the `folder-tabs` import, and add a `JobList` used in two places:
  inside Overview on phones (`lg:hidden`) and as the left column at `lg` (with the Overview row first). One helper,
  `jobLine(station)`, writes "5 of 7 here · 1 open spot" for both the row and the job's heading (L1). Rows are
  buttons, at least 56 px tall, the name wrapping (`overflow-wrap:anywhere`), never truncated.
- **B2.** "← Overview" sits in the pinned bar's count row (`lg:hidden`), a 44 px button, only while a job is open and
  the search is empty, and not with one job.
- **B3.** Picking a job pushes `#job-<id>` (history `pushState`), so the phone's Back button returns to Overview
  (L24: Back goes back) and a refresh keeps the job open. `#find` keeps working as today. Picking scrolls to the top of
  the desk (the pinned bar at the top) and moves focus to the job's heading (`tabIndex={-1}`); going back to Overview
  puts focus on that job's row.
- **B4.** At `lg`: `grid-cols-[20rem_minmax(0,1fr)]`, the left list `sticky` under the pinned bar. The chosen row
  has `aria-current="true"`, a 4 px brand bar on its left edge, and `bg-brand-soft`; check its contrast in dark mode.
  The nav is labeled "Overview and jobs".
- **B5.** One job (`stations.length === 1`): render its view straight away, no list or Overview (Q2). Its heading and
  line still show, and the count stays the event's.
- **B6.** Search is unchanged (every job; name, phone, email; results replace what's below the pinned bar at every
  width), plus the count line (`role="status"`) and the new no-match words.
- **B7.** The Need help now rows keep opening their job, through the same pick (B3).
- **B8.** Screenshots before the PR: the states above at 390 light and dark, 820, and 1440, plus `#find` with a 300 px
  keyboard over 390 × 844 (L40); `npm run lint` (small-control) passes. Update `docs/PROJECT-CONTEXT.md` (the
  volunteers line's "check-in desk" and Recent changes).

## 7. Departures from the event setup pattern

None. The desk isn't a setup step; it borrows the job list's shape from Jobs and shifts (list on phones with a way
back, list beside the job at 1440). Its back link says "← Overview", not "← All jobs", because that's where it goes
(Overview holds more than the list) (L33).

## 8. Questions for the owner (at most two)

**Q1. On phones, does the Jobs list stay at the top of Overview?** The list takes the place of today's tiles, but it's
about 70 px taller, so "Not here yet" now starts just below the first screen (849 px down; today 778 px, just inside
it). The other way round, Not here yet first, puts four or more tall rows above the list, and switching jobs gets slow.
*Recommendation: keep the list first, as drawn.* It matches today's order, the search is pinned at the top for the
desk's main job, and Not here yet is one short scroll.

**Q2. With only one job, skip Overview and show its shifts straight away?** Today a one-job desk still has two tabs.
Drawn, it has no list and no "← Overview": the shifts are the page. The same people in "Not here yet" show in the Now
shift with Check in and Release spot, and its open spots show with + Add walk-up, so nothing is lost.
*Recommendation: yes, as drawn.*

## 9. Out of scope (notes for issues; scores per `docs/priority-rating.md`)

Reach can't be scored from `docs/feature-usage.md`: "Event-day check-in and Who's signed up" is listed as "Not known".
The scores below use Reach 2 (some events) for the owner to correct.

| # | What | Harm | Reach | Mistakes | Blocking | Total | Priority |
|---|---|---|---|---|---|---|---|
| O1 | A search result's line ("Bake sale table and lemonade stand · 10:00 AM …") and a Need help now row cut a long job name or the shift time on one line | 1 | 2 | 1 | 1 | 5 | Later |
| O2 | The page intro is 3 lines at 390 (L37 budget is 2) | 1 | 2 | 1 | 1 | 5 | Later |
| O3 | A shift card mixes units: "1 of 3 here · 3/4 filled" (L38: one unit, "spots") | 1 | 2 | 1 | 1 | 5 | Later |
| O4 | The desk still says "sign-up" or "station" for a job ("No shifts in this sign-up", "This station is adults only… Try another sign-up") (L5) | 1 | 2 | 1 | 1 | 5 | Later |
| O5 | The walk-up button says "Add & check in" (house style: "and") | 1 | 2 | 1 | 1 | 5 | Later |
| O6 | No "Needs work" filter on the desk's job list (phone standard); Not here yet and Need help now do that job today | 1 | 2 | 1 | 1 | 5 | Later |

## 10. Self-check (`docs/design-lessons.md`), run on screens 01–08, light and dark, 390 and 1440

- **L1, L26** Pass: every count agrees across the rows, headings, 1440 list, and pinned bar (31 / 17 / 4 / 2).
- **L2** Pass for this piece: event day, a job, search, no match, `#find`, one job; the unchanged states listed in
  section 3.
- **L3, L18, L21** Pass: nothing saves differently; the pinned bar covers nothing (07: the focused box shows above
  the keyboard).
- **L5** Pass for the new words ("job"); old "sign-up"/"station" words are O4.
- **L6, L7** Pass: the dark screens (02, 03, 08) read clearly; nothing is faded.
- **L10, L33** Pass: every row leads to a job with people; "← Overview" names where it goes.
- **L12** Pass: no sideways row; every job and its status show at 390 (04); rows and "← Overview" are at least 44 px;
  names wrap. The 1440 chosen row is a bar plus tint, and the heading beside it names the job in words. The "Needs
  work" filter is O6.
- **L13** Pass: Check in stays the only filled button in each row.
- **L14** Pass: no emoji (line chevrons).
- **L15** Pass: the list-then-job shape and the 1440 two columns match Jobs and shifts.
- **L24** Pass: the phone's Back returns to Overview (B3); the desk has no step bar.
- **L37** Pass: no new explaining text; line counts in section 5. The intro's 3 lines are O2.
- **L38** The new row line uses "here" and "open spot(s)"; the shift card's mix is O3.
- **L40** Pass: `#find` checked with a 300 px keyboard over 390 × 844.
- L4, L8, L9, L11, L16, L17, L19, L20, L22, L23, L25, L27–L32, L34–L36, L39, L42–L44: not touched by this change.
- `npm run lint` passes on the mock-up pages.

## 11. Built (2026-12-08)

Built with the light check's D1–D6 and owner decisions CD1–CD3. Screenshots and mock-vs-built pairs:
`docs/design-reviews/2026-12-08-checkin-desk-built/`. Owner follow-ups CD4 (the top link is the breadcrumb: "← All jobs"
while a job is open on phones and tablets, "← <event name>" otherwise; nothing in the pinned bar) and CD5 (the leads "Everyone
checked in so far · next shift 2:00 PM", "Everyone has checked in", "Shifts are over, 4 of 5 checked in"). Builder choices
CB1–CB14 are in
`docs/design-decisions/2026-12-06-volunteer-event.md` for the owner to confirm. No database change.

Self-check (`docs/design-lessons.md`) on the built screens, light and dark, 390, 820, and 1440:
- **L1, L26** Pass: a job's row and heading share one line; Not here yet (4), "Needs work · 3", "All jobs · Who's not
  here yet · 4", and 17 / 31 agree.
- **L10** Pass: no match offers Clear search and the Need help now rows; a filtered list with nothing left says so with
  "Show all jobs".
- **L12** Pass: the top "← All jobs" and event links, Clear search, the ✕, and the filter buttons are 44 px; status in words with an icon;
  nothing sideways; names wrap; "1 open spot" and a time range never split.
- **L21** Pass: scroll padding follows the pinned bar's measured height; a row focused just under the bar stops below
  it (bar bottom 109 px, row top 117 px).
- **L24** Pass: the phone's Back and the top "← All jobs" return to all jobs, with focus on the job's row; Forward reopens it.
- **L37** Pass: the intro is one line at 390 with the walk-up note behind "About walk-ups" ⓘ.
- **L40** Pass: `#find` with a 300 px keyboard over 390 × 844: the box, its count, and Not here yet show above it.
- **L44** Pass: every pair opened; each difference is a D/CD decision or a CB row.
- L6, L7, L13, L14, L15: pass (dark 02, 03, 08; one filled button per row; line icons).

Engineering self-check (`docs/engineering-lessons.md`): E6 the leads use the desk's own Not here yet rule, from the
page's `started`/`over` worked out in the event's time zone; E10 only the hash moves (`pushState` on the same route), so
the auto refresh keeps the same page; E9 the bar's ResizeObserver sets a style, never state, and the address store changes only on a pick or Back, not while typing; E14 no new reader of phones (rows still come from `station_roster`). E1–E5,
E7–E8, E12–E13, E15: no database or save change.
