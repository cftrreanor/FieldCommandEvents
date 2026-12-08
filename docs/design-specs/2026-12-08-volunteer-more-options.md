# A volunteer job's More options page (phone first)

Phase: **Design** (mock-ups, before the panel). Mock-ups: `docs/design-reviews/2026-12-08-more-options-mockups/`
(`00-overview.png` is the contact sheet of the main phone states). The throwaway mock route is
`/qa/more-options-mockups?s=<state>` (git-ignored). Made-up people and events only.

## 1. The problem

Owner report, 2026-12-08, from an Android phone. On a volunteer event, a job's page (Jobs and shifts, `jobs-step.tsx`)
has a row "More options · instructions, place, age rules ›". It links to `?station=<id>`, which opens the **old** job
page (`volunteering/page.tsx` + `job-form.tsx`): job tabs that run off the screen, "What do volunteers sign up for?",
a Job name box, the shifts again, Coordinators checkboxes, Delete job, Add another job, and "Next up: Back to the
event" (screen 01). It isn't built for phones and repeats most of the new job page. The round 2 spec
(`2026-12-06-volunteer-setup.md`) left this page "Not drawn this round".

## 2. What today's More options holds, and where each part goes

Read from `job-form.tsx`, `forms.tsx`, `actions.ts` (`updateStation`), and the sign-up page.

| Today (old page, volunteer event) | Same data on the new job page? | Decision |
|---|---|---|
| Job name box | Yes: the name with Edit beside it (`rename_job`) | **Dropped** |
| Shifts kind ("What do volunteers sign up for?") and the shifts list | Yes: Shifts, + Add shifts, Edit shift; items have their own step | **Dropped** |
| Coordinators checkboxes | Yes: "Coordinator: … · Add/Change" leads to the Coordinators step | **Dropped** |
| Instructions for volunteers (multi-line, 2,000 characters) | **Yes, the same column.** "What they do" on the job page saves `stations.instructions` (`saveJobDuties`) | **Dropped here; the job page's "What they do" becomes the one box** (multi-line drawer, owner question 1) |
| Location ("Where volunteers report for this job", 200) | No. Hidden today for volunteer jobs unless it already holds text or a "[new date]"; the sign-up page hides it for volunteer events, but the email and My sign-ups still print "Report to:" | **Moves here, always shown**, as "Where volunteers report (optional)" (owner question 2) |
| Adults only (18+) | No | **Moves here** |
| Adults needed per shift (`NumberInput`, 1–50, no more than the biggest shift) | No | **Moves here** |
| Delete job, Add another job, Preview, Next up | Yes (Delete job… on the job page, + Add a job on the list, Preview on the list, Next in the bar) | **Dropped** |
| Band check-in stop | Band contests only | Out of scope: band contests and other kinds keep the old page unchanged |

Also found, worth fixing in the same build:
- **"What they do" loses line breaks.** Its drawer is a one-line `<input>` over the same column the old page filled
  with a multi-line box, so changing "What they do" on a job with several lines of instructions joins them into one.
  It also has no length limit on screen or in `saveJobDuties` (the old box had 2,000).
- **"Report to" says two things.** For a volunteer event the sign-up page hides a job's place, but the confirmation
  email (`volunteer-emails.ts`) and My sign-ups (`/my`) still show "Report to: …" when one is saved. One rule, used by all
  three (build note B4).

**Jobs with items to bring.** They don't reach this page. The Jobs and shifts list leaves items lists out (they're the
Items to bring step), so the `?station=` link for an items job in `jobs-step.tsx` can't be reached. Items lists still
reach the **old** page from four side doors: the event page's "Add one" for a published empty list, the setup
checklist's first empty job, a copy's "[new date]" link for a list's instructions, and the team page's job links.
What a list needs is its instructions ("the list's instructions" on the sign-up page) and perhaps a drop-off place; it has
no age rules (items are picked by adults). That belongs on Items to bring, not here (owner question 3). No items state
is drawn.

**What else lives only on the old page for a volunteer event** (so it can't simply be switched off): a job's "Who's
signed up" list, the daily summary email setting, and Import volunteers from a spreadsheet (owner question 4).

## 3. The page

Route: `/dashboard/events/[eventId]/volunteering/more?job=<id>` (a page of its own, so the phone's Back returns to
the job). Layout follows the step page (`event-setup-pattern.md` rule 8): on a draft, the step bar (step 2, Jobs and
shifts, "Now"), then "← Face painting", the title, one line, the card at the step bar's width, and the pinned bar.

- **Title:** "More options" (the same words as the row that leads here, rule 9). Line under it on a draft:
  "Face painting · all optional, now or later". Published: the "Sign-up open" badge and "Face painting · 9 of 11 spots
  filled" (as on the live jobs page).
- **Way back to the job:** "← Face painting" at the top (44 px), and on a draft the bar's filled "Back to Face
  painting". Neither goes forward; the step bar stays the way around the steps (rule 7). The phone's Back does the same.
- **Card:**
  1. **Where volunteers report (optional)**, one line, 200 characters. Help under it: "Like Craft tent or Front office.
     On the sign-up page and in their email". The keyboard's key says Next and moves to Adults needed.
  2. A rule, then the heading **Age rules**.
  3. **Adults only (18+)** checkbox, "No one under 18 can sign up or be added as a walk-up".
  4. **Adults needed per shift (optional)**, `NumberInput` (digits only, 2 characters), "adults" after it, help "Spots
     kept for adults, like adults watching teens. Under-18s can take the rest". The key says Done and closes the
     keyboard. With Adults only checked, the box stays focusable but read-only and muted (`aria-disabled`), emptied, and
     the reason replaces the help: "Not needed: everyone on this job is 18 or older" (L33). Unchecking brings back the
     number it had.
- Explaining text: today's More options has 9 lines of help at 390 px (the adults-needed hint alone is 5); this page
  has 6, none over two lines (L37). "People already signed up keep their spots" moves to where it's acted on (the
  published note below).

### What the job page's row says (screens 02, 17, 18, 19)
- Nothing set: "More options · where volunteers report and age rules".
- Something set, in what's set: "More options · Craft tent, next to the playground · 1 adult per shift", or
  "… · adults only (18+)". The place wraps; it's never cut mid-word.
- A copy's "[new date]" in the place: "More options · ◆ add the new date in Where volunteers report" (amber, the
  only amber on the row), and the job's status says "◆ Add the new date" as today.
- A "[new date]" in What they do shows on the job page itself, under the line, with Change (screen 20).

## 4. Saving

**Draft: saves as you go** (rule 10, the same model as the job page).
- The place saves 900 ms after the last letter and when the box is left; the checkbox and the number save on change
  (the number when the box is left or Done is pressed).
- **One field at a time:** each save sends only the field that changed, so two co-hosts don't undo each other (L3).
- Bar, left: "Saves as you go" → "Saving…" → "✓ Saved". Right: filled **Back to Face painting** (screens 03–05).
- **Failed** (screen 06): "▲ Couldn't save. Check your connection" with **Try again** (only for a dropped connection);
  Back becomes an outline. Leaving by any way out (← Face painting, the bar's Back, the step bar, the phone's Back) first
  tries the save, then asks "Leave before it saves?" with **Keep editing** and Leave anyway; Escape keeps editing (L3).
- **Can't save until fixed** (screens 07, 08): the bar says "◆ Where volunteers report not saved / Fix it to save" (or
  "Adults needed not saved"), the box is red with its reason under it, and Back asks the same question.
- Offline: the shared "Offline" bar words; the change waits on the page and saves when back online.

**Published: Save button** (rule 21: changes reach people already signed up, and the page goes live at once).
- Nothing changed (screen 12): no Save shown (L18), the bar holds an outline "Back to Face painting".
- Changed (screen 13): "◆ 1 change not saved / Volunteers see it once you save" and filled **Save changes**. Leaving asks
  "Leave without saving?" with Keep editing.
- Saved (screen 15): "✓ Saved", Back as an outline.

**Published, with sign-ups, when an age rule changes** (screen 14). Right under the checkbox, before saving, in a
plain box (not amber: nothing has to be done):
- Adults only checked, with under-18s signed up: "**3 volunteers under 18 are signed up.** They keep their spots, and
  nobody is emailed". (True today: `book_group` checks new sign-ups only.)
- Adults needed raised on a shift that already has more under-18s than the rest of its spots: "**2 shifts already have
  more under-18s than this allows.** They keep their spots, and nobody is emailed".
- No under-18s affected: no note. The note goes once the change is saved or undone.

## 5. Errors (said when the box is left or Save is pressed, never while typing; L3, L22)

| Box | Problem | Words under it |
|---|---|---|
| Where volunteers report | Over 200 characters (typed or pasted; no silent cut) | "▲ 205 characters. Keep it to 200 or fewer" |
| Adults needed per shift | More than the biggest shift's spots | "▲ Face painting's biggest shift has 4 spots. Use 4 or fewer" |
| Adults needed per shift | 0 | Treated as blank (no rule), as today |
| What they do (drawer, job page) | Over 2,000 characters | "▲ 2,140 characters. Keep it to 2,000 or fewer" (screen 22) |
| Any | The job was deleted in another tab | "This job was deleted. Back to all jobs" with the link |

## 6. Every state drawn

All at 390 light; dark and 1440 where listed. The keyboard is drawn as a 300 px cover over a 390 × 844 page (L40).

| # | File | State |
|---|---|---|
| 01 | `01-before-390` | Today's page, for comparison |
| 02 | `02-job-page-row-empty-390` | Job page, row with nothing set |
| 03 | `03-empty` (390, dark, 1440) | Draft, nothing set, "Saves as you go" |
| 04 | `04-filled-saved` (390, dark, 1440) | Draft, filled, "✓ Saved" |
| 05 | `05-saving-390` | Saving… |
| 06 | `06-failed` (390, dark) | Failed to save, Try again |
| 07 | `07-place-too-long` (390, dark) | Place over 200 |
| 08 | `08-adults-too-many-390` | Adults needed over the biggest shift |
| 09 | `09-place-keyboard-390` | Keyboard on the place (box, label, help, and bar above it) |
| 10 | `10-adults-keyboard-390` | Number pad on Adults needed |
| 11 | `11-adults-only` (390, dark) | Adults only checked, number box muted with its reason |
| 12 | `12-published` (390, 1440) | Published, nothing changed: no Save |
| 13 | `13-published-changed-390` | Published, place changed: Save changes |
| 14 | `14-published-signups-age-rule` (390, dark, 1440) | Published with under-18s signed up, Adults only checked |
| 15 | `15-published-saved-390` | Published, saved |
| 16 | `16-copy-new-date-place` (390, dark) | A copy's "[new date]" in the place, amber box and note; step bar "Add the new date" |
| 17 | `17-job-page-row-set` (390, dark, 1440) | Job page, row once things are set |
| 18 | `18-job-page-published-390` | Live job page, row "… · adults only (18+)" |
| 19 | `19-job-page-row-new-date-390` | Job page, row pointing to the "[new date]" |
| 20 | `20-job-page-new-date-what-they-do-390` | "[new date]" in What they do, on the job page |
| 21 | `21-what-they-do-keyboard-390` | What they do drawer, multi-line, keyboard up |
| 22 | `22-what-they-do-too-long` (390, dark) | What they do over 2,000 |
| 23 | `23-loading` (390, dark) | Loading: step bar, then the title and card shapes, "Loading…" for screen readers |

Not drawn: tablet (820 px; the page is one centered column at every width, like the step pages), offline (shared bar
words), the job-deleted error.

## 7. Words

- Labels: "Where volunteers report (optional)", "Age rules", "Adults only (18+)", "Adults needed per shift (optional)"
  (matches "Volunteers per shift"), "What they do (optional)".
- Buttons: "Back to Face painting", "Save changes", "Try again", "Keep editing", "Leave anyway".
- Help: "Like Craft tent or Front office. On the sign-up page and in their email"; "No one under 18 can sign up or be
  added as a walk-up"; "Spots kept for adults, like adults watching teens. Under-18s can take the rest"; "Not needed:
  everyone on this job is 18 or older"; "What to do, wear, and bring. Volunteers see it when they sign up".
- Notes: "3 volunteers under 18 are signed up. They keep their spots, and nobody is emailed".
- House style: no exclamation points, Oxford comma, no periods on labels, buttons, or incomplete lines; "volunteers",
  never "parents"; "organizer" for the role; "sign-up" as the noun.

## 8. Build notes

| # | Note |
|---|---|
| B1 | **Route.** New `volunteering/more/page.tsx` (`?job=<id>`), volunteer events only; any other kind, an items list, or a check-in stop redirects to the old `?station=` page (E4). A missing job calls `missing()`. Band contests and other kinds keep `?station=` unchanged |
| B2 | **Links in.** The job page's row goes to `more?job=`. For a volunteer event's job with shifts, `?station=<id>` redirects to `?job=<id>` (the new job page), and `?station=<id>#new-date-location` to `more?job=<id>#new-date-location`; repoint the event page's "Add a shift" (`page.tsx` ~1049, ~1189), `setup-checklist.ts` `jobsStep`, `duplicate-words.ts` `newDateSpotHref`, and `team-roles.tsx` the same way. "[new date]" in instructions goes to `?job=<id>#new-date-instructions`, which opens the What they do drawer |
| B3 | **Saving.** One action `saveJobOption(eventId, jobId, field, value, seen)` that updates only that field (`location`, `adults_only`, or `min_adults`), through a security-definer function `save_job_option` that checks what the screen checks: place ≤ 200, adults needed 1–50 and no more than the biggest shift (today only in the app), and the job belongs to the event and is a volunteer job. Published: the Save sends the changed fields in one call. Returns the under-18 count it affected for the note. Security tests: a co-host saves; anon can't; 201 characters refused; adults needed over the biggest shift refused; another event's job refused (L4, E8) |
| B4 | **Report to: one rule.** A volunteer job's place shows on the sign-up page, the confirmation email, My sign-ups, and the calendar file, or on none (owner question 2) |
| B5 | **What they do.** The drawer's box becomes a `Textarea` (4 rows, `enterKeyHint` stays Enter for new lines; Save is the drawer's button), with the 2,000 limit on screen, in `saveJobDuties`, and in the database. The job page line shows two lines then "…" |
| B6 | **Under-18 count** for the published note: a security-definer read counting `volunteers.minor` on the job's shifts (counts only, no names) |
| B7 | **Row words** come from one helper (`moreOptionsLine(job)`) used by the job page; the jobs-step loader reads `location`, `adults_only`, `min_adults` |
| B8 | **Keyboard:** `enterMoves()` on the form; pinned bar at `bottom-[var(--pin-bottom,0px)]`; check with a 300 px cover, on its side, and Enter at 1024 px unchanged (L40) |
| B9 | **Words to change elsewhere:** the Check and save screen's "Instructions, place, and age rules are in the job's More options, now or later" becomes "Where volunteers report and age rules are in the job's More options, now or later" |
| B10 | `docs/PROJECT-CONTEXT.md`: the Jobs and shifts line and a Recent changes line |

## 9. Departures from the event setup pattern

- The bar's right button is "Back to Face painting", not "Next up": More options is a page inside the Jobs and
  shifts step, not a step. Needs the owner's yes (question 5).

## 10. Questions for the owner

1. **One box for instructions.** "What they do" on the job page and "Instructions for volunteers" in More options are
   the same text today, so the page would show it twice. **Recommendation:** keep it only on the job page as "What they
   do", with a multi-line box and help "What to do, wear, and bring". (Other choice: keep it here as "Instructions for
   volunteers" and make the job page line read-only with a link here.)
2. **Where volunteers report.** Today a volunteer job's place is hidden from the form and the sign-up page, but still
   printed in emails if saved. **Recommendation:** bring it back as an optional box shown on the sign-up page, the email,
   and My sign-ups (useful for a festival with a Craft tent and a Bake sale table). (Other choice: drop it; old saved
   places stay out of the emails too.)
3. **Items to bring lists.** Their instructions can only be edited on the old page. **Recommendation:** leave lists on
   the old page for now and give Items to bring a "Note for everyone bringing items" per list in its own small design.
4. **What only the old page has** (a job's Who's signed up, the daily summary setting, and Import volunteers).
   **Recommendation:** keep the old page reachable for those, not from the job page, until each has a home: Who's signed
   up on the published job page, the daily summary in Event settings, and Import on the event page. Draw those next.
5. **The bar says "Back to Face painting"** instead of "Next up". **Recommendation:** yes, log it as a departure.
6. **Published pages save with Save changes,** while the draft saves as you go. **Recommendation:** yes, as rule 21 and
   the live Edit shift drawer already do.

## 11. Self-check (`docs/design-lessons.md`), run on the screens

| Lesson | Result |
|---|---|
| L1 numbers agree | Pass: 3 shifts of 4, 4, and 3 = 11 spots; 9 filled (4 + 3 + 2); biggest shift 4 in the error; live jobs page total is its own sample |
| L2 states | Pass, except tablet, offline, and job-deleted (listed as not drawn) |
| L3 saving | Pass: Saving, Saved, failed with Try again, can't-save named in the bar; every way out listed in section 4 |
| L4 database rules | Planned: B3 with tests |
| L5 words | Pass: one label per field; "Adults needed per shift" matches "Volunteers per shift"; "What they do" one name |
| L6, L27 dark | Pass on 03, 04, 06, 07, 11, 14, 16, 17, 22, 23. Watch: the muted number box in dark is close to an empty box; its reason line says why |
| L7 nothing faded that works | Pass |
| L8 promises | Pass if B3, B4, B6 are built: "They keep their spots, and nobody is emailed" is true today; "On the sign-up page and in their email" needs B4 |
| L9 amber | Pass: amber only for unsaved, can't save, and "[new date]"; the under-18 note is plain |
| L10 dead ends | Pass: every state has a way back |
| L12 phones | Pass: 44 px targets, no sideways scroll (today's tabs did scroll, screen 01) |
| L13 one filled button | Pass: one per screen, in the bar (Back on a draft, Save changes when published and changed) |
| L15, L18 same layout and save | Pass for the draft; the published Save is departure question 6 |
| L21 pinned bar | Pass: the bar sits on the keyboard, boxes and help above it (09, 10, 21) |
| L29 once each | Pass: the "[new date]" note is on the box only; the row points to it |
| L30 blockers lead to a box | Pass: the row and step bar lead to the box (B2 for the side doors) |
| L33 unavailable stays focusable | Pass: the adults box is `aria-disabled`, reason outside |
| L37 text budget | Pass: 6 lines of help vs 9 today, none over two lines |
| L40 keyboard | Pass in the mock: 300 px cover; on its side and a real phone still to do |
| L11, L16, L19, L20, L28, L31, L32, L34, L36, L38, L39 | Not touched by this page |
| `npm run lint` | Pass (design lint: no new problems) |
