# A volunteer job's More options page (phone first)

Phase: **Design** (mock-ups, before the panel). Mock-ups: `docs/design-reviews/2026-12-08-more-options-mockups/`
(`00-overview.png` is the contact sheet of round 1's main phone states, `00-overview-2.png` of round 2's). The
throwaway mock route is `/qa/more-options-mockups?s=<state>` (round 2 states start with `r2-`; git-ignored). Made-up
people and events only.

**Round 2 (owner answers MO1–MO4, `docs/design-decisions/2026-12-06-volunteer-event.md`, 2026-12-08).** Sections 1–9
stand as round 1 drew them, with the answers folded in. Section 12 adds the new homes for everything a volunteer event
used to need the old page for (MO3), and section 13 lists every link to the old page and where it goes instead. Where
round 2 and round 1 differ, round 2 wins.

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
| Instructions for volunteers (multi-line, 2,000 characters) | **Yes, the same column.** "What they do" on the job page saves `stations.instructions` (`saveJobDuties`) | **Dropped here; the job page's "What they do" is the one box**, several lines, help "What to do, wear, and bring" (MO1, decided) |
| Location ("Where volunteers report for this job", 200) | No. Hidden today for volunteer jobs unless it already holds text or a "[new date]"; the sign-up page hides it for volunteer events, but the email and My sign-ups still print "Report to:" | **Moves here, always shown**, as "Where volunteers report (optional)", and shown to volunteers on the sign-up page, the confirmation email, and My sign-ups by one rule (MO2, decided) |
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
no age rules (they never applied to items: N5). That belongs on Items to bring, not here: section 12a (MO3, decided).

**What else lives only on the old page for a volunteer event** (so it can't simply be switched off): a job's "Who's
signed up" list, the daily summary email setting, and Import volunteers from a spreadsheet. All move now (MO3): section 12.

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
  everyone on this job is 18 or older"; "What to do, wear, and bring" (MO1; screens 21, 22, 24).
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
| B5 | **What they do.** The drawer's box becomes a `Textarea` (4 rows, `enterKeyHint` stays Enter for new lines; Save is the drawer's button), with the 2,000 limit on screen, in `saveJobDuties`, and in the database. The job page line shows two lines then "…". The help is exactly "What to do, wear, and bring" (MO1); it makes no promise about where volunteers see it until question N1 is answered |
| B6 | **Under-18 count** for the published note: a security-definer read counting `volunteers.minor` on the job's shifts (counts only, no names) |
| B7 | **Row words** come from one helper (`moreOptionsLine(job)`) used by the job page; the jobs-step loader reads `location`, `adults_only`, `min_adults` |
| B8 | **Keyboard:** `enterMoves()` on the form; pinned bar at `bottom-[var(--pin-bottom,0px)]`; check with a 300 px cover, on its side, and Enter at 1024 px unchanged (L40) |
| B9 | **Words to change elsewhere:** the Check and save screen's "Instructions, place, and age rules are in the job's More options, now or later" becomes "Where volunteers report and age rules are in the job's More options, now or later" |
| B10 | `docs/PROJECT-CONTEXT.md`: the Jobs and shifts line and a Recent changes line |

## 9. Departures from the event setup pattern

- **Logged (MO4):** the bar's right button is "Back to Face painting", not "Next up": More options is a page inside
  the Jobs and shifts step, not a step. The same holds for Import volunteers ("Back to Jobs and shifts", section 12d).
- **Logged (MO4):** published, the page saves with "Save changes", shown only after a change; the draft saves as you go.

## 10. Questions for the owner (round 1, all answered 2026-12-08)

| # | Question | Answer |
|---|---|---|
| 1 | One box for instructions | **MO1:** job page only, "What they do", several lines, help "What to do, wear, and bring" |
| 2 | Where volunteers report | **MO2:** shown everywhere by one rule: sign-up page, confirmation email, My sign-ups |
| 3 | Items to bring lists | **MO3:** move now (not the recommendation): section 12a |
| 4 | What only the old page has | **MO3:** move all now: sections 12b–12d |
| 5 | "Back to Face painting" in the bar | **MO4:** yes, a logged departure |
| 6 | Save changes once published | **MO4:** yes, as drawn |

Round 2's new questions are in section 14.

## 11. Self-check, round 1 (`docs/design-lessons.md`), run on the screens (round 2's is section 15)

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

## 12. Round 2: new homes for what only the old page had (MO3)

Every home follows `docs/event-setup-pattern.md`: on a draft, inside its step with the step bar; once published, the
way back to the event ("← Maple Street Fall Festival") in place of the step bar; one filled button, in the pinned bar
or the drawer's foot; drawers on the keyboard (L40).

### 12a. Items to bring: a list's details (screens 28–34)
What a list had only on the old page: its instructions (`stations.instructions`, shown above its items on the sign-up
page and in My sign-ups), where to drop off (`stations.location`, shown as "Drop off:" in My sign-ups), its Coordinators
(the old page's picker), and the age rules (they never applied to items: teens 13–17 can sign up to bring; N5).
- **On the list's card**, under its name and count, two rows like the job page's "What they do" (44 px links, each
  spoken with the list's name): "Instructions: Bring items to the bake sale table by 9:30 AM. Please label… · Change"
  and "Drop off: Bake sale table, by the front doors · Change"; empty: "Instructions: not added yet · Add" (screen 29).
  The default list with no name of its own shows the rows at the top of its card all the same.
- **The drawer, "Details for Bake sale"** (both rows open it, its box focused): **Instructions (optional)**, several
  lines, 2,000 characters, help "For everyone bringing items from this list, like when to bring them"; **Where to drop
  off (optional)**, one line, 200, help "On the sign-up page and in their email". Foot: Cancel, **Save**. Keyboard: the
  drawer sits on it with Save in view (31). Too long: "▲ 2,075 characters. Keep it to 2,000 or fewer" (32), Save refuses
  and keeps the drawer open.
- **Saving:** Save in the drawer, draft and published alike (the same as the job page's What they do and every setup
  drawer). While the drawer is open, the step bar says "◆ List details not saved / Save them in the drawer" (L3); every
  way out asks first, with Keep editing.
- **Published** (33, 34): the page has "← Maple Street Fall Festival" and "Sign-up open · 7 of 9 items covered"; the
  drawer starts with a plain note when anyone is bringing from the list: "**6 volunteers are bringing items.** They see
  the change on My sign-ups, and nobody is emailed".
- **"[new date]"** in a list's instructions: the row shows the amber note "◆ Add the new date where it says
  "[new date]"" under it, and the copy's links land on that drawer (`#new-date-instructions`), the box's marker selected.
- Coordinators and age rules for lists: owner questions N2 and N5.

### 12b. A job's Who's signed up, on the published job page (screens 35–37)
- **Where:** its own card right under the job's card on the job page, once the event is published (a draft has no
  sign-ups, rule 17). At 1440 it sits in the right column under the job.
- **Heading** "Who's signed up · 9" with an ⓘ (44 px, "About who sees these names") that opens in place: "Your team and
  this job's Coordinator see these names. Volunteers' details are deleted 10 days after the event" (the old page's
  privacy line, L16, L37), plus the package's history line where it applies.
- **One line under it:** "Phone numbers show on event day (Sat, Oct 17)"; on the day, "Today · phone numbers show for
  event day".
- **Grouped by shift** ("10:00 AM – 12:00 PM · 4 of 4"), each person a row: name, "Under 18" tag (words, not color),
  "Signed up by Grace Lin" when someone else signed them up, and on the right "Not checked in" or "✓ Arrived". On event
  day each row has "Call (555) 201-0457" (a 44 px tel link; an under-18's is their adult's: "Call Grace Lin …").
- **None yet** (36): "No one has signed up yet. People who sign up show here".
- **Long jobs:** a shift with more than 8 people shows 8 and "Show all 14" (owner question N6).
- Read-only, as today; checking in stays on Volunteer check-in.

### 12c. The daily summary, from the event page (screens 38–42)
Hosts already choose **who** gets it, and each host's own parts, in Event settings → Emails and reminders → Who gets
notifications; that stays. What only the old page had is **your own choices for anyone who manages the event**,
including an event's co-hosts, who can't open Event settings. Its home:
- **Published event page,** a quiet section after the cards, "Emails to you":
  - getting it (38): "Daily summary: new sign-ups, changes, and cancellations · Change" (spoken "Change your daily
    summary"); the line names what's checked;
  - not getting it, a host (42): "You don't get the daily summary · Choose who gets it" (to Event settings, Emails and
    reminders, Who gets notifications);
  - not getting it, an event co-host (41): "You don't get the daily summary. A host can add you in Event settings, under
    Emails and reminders" (text, no dead link).
- **Drawer "Your daily summary"** (39): "One email a day, on days with changes", "What it includes": New sign-ups,
  Changes (job or time swaps), Cancellations (44 px rows), foot Cancel, **Save**. Nothing checked and Save (40): the
  foot asks "Turn off your daily summary? With nothing checked, you won't get these emails for this event" with **Keep
  it on** and Turn it off.
- A draft has no section (no emails before publishing).

### 12d. Import volunteers, its own page from Jobs and shifts (screens 43–48)
- **Way in:** on Jobs and shifts' list, under "Preview the sign-up page", a row "Import volunteers from a spreadsheet
  ›" (43), shown once any job has a shift (L10). Draft and published alike; a published event reaches it through "Edit
  jobs and shifts". (The coordinator suggested the event page; this keeps one home that works before publishing too:
  owner question N4.)
- **Page** `/dashboard/events/[eventId]/volunteering/import`: on a draft, the step bar (step 2) and "← Jobs and shifts";
  published, "← Jobs and shifts" and the badge. Title "Import volunteers", line "Sign-ups from a paper sheet or another
  site, added to your shifts". The card holds today's `SpreadsheetImport` (shared with other kinds, words kept), one
  column on phones:
  - pick a file (44): "Pick a spreadsheet file", **Choose file** (full width), "An Excel file (.xlsx) or a .csv file,
    with one row for each person and shift. The first row is the column headings. Download a sample file";
  - matched (45): file name and rows with "Pick a different file", "Which column is which?" (one select per field,
    stacked), "Ready to import / 12 sign-ups from 12 rows", the email checkbox (checked, as today);
  - problems (46): a required column not picked is red with "▲ Pick the column that says which shift"; "◆ 2 rows won't
    be imported" lists each row and why;
  - done (47): "✓ Added 12 sign-ups to 4 jobs / 9 volunteers were emailed. 3 had no email address", **Import another
    file** (outline);
  - no shift yet (48, an old link only): "Add a shift first / Each volunteer you import goes onto one of your shifts".
- **Bar:** the page's one filled button moves into the pinned bar (L13): "12 sign-ups ready · **Import 12 sign-ups**";
  with problems, "◆ Pick a column for Shift / Then 10 sign-ups are ready" and **Import** (filled, says what's missing
  when tapped early); otherwise an outline "Back to Jobs and shifts" (a logged departure, as MO4).
- No text boxes, so no keyboard state (selects and a file picker use the phone's own pickers).

### 12e. "Report to" and "Drop off" where volunteers see them (MO2, screens 25–27)
One rule, one helper (`reportTo(station)`): a job's place reads "Report to: Craft tent, next to the playground", a
list's reads "Drop off: Bake sale table, by the front doors", wherever the place is shown:
- **Sign-up page** (25): under the job's name, before its shifts; under a list's name, before its instructions. A job or
  list with none shows no line.
- **Confirmation email** (26): on the shift's line ("Sat, Oct 17, 2027 · 12:00 – 2:00 PM · Report to: …"), as today,
  and in the calendar invite's description.
- **My sign-ups** (27): "Report to:" on the shift's card; "Drop off:" on the item's line, as today.
- The sign-up page stops hiding it for volunteer events (`page.tsx` line ~129).

### 12f. What the old page also shows that already has a home
The published status card (sign-up link, Copy, Preview, QR code, Close or Open sign-up, Sign-up opens): the event
page's Links to share. Volunteer check-in: the event page. Print volunteer badges: Event settings. Nothing moves.

## 13. Every link that reaches the old page for a volunteer event, and where it goes instead

| # | Link today | Where | Goes instead |
|---|---|---|---|
| 1 | More options row | `jobs-step.tsx` ~853 | `volunteering/more?job=<id>` |
| 2 | An items job in the list, and "Open its items to bring" | `jobs-step.tsx` ~502, ~643 (can't be reached: lists are filtered out) | Removed |
| 3 | "Add a shift" / "Add one" for a published job or list nobody can sign up for | event `page.tsx` ~1049 and ~1189 | A job: `volunteering?job=<id>` (Add shifts focused); a list: `things#list-<id>` (its Add box focused) |
| 4 | Publish panel's empty-job links (`jobsHref`) | event `page.tsx` ~1630, ~1676, ~1763 | Same as 3 |
| 5 | Setup checklist's "Add volunteer jobs and shifts" | `setup-checklist.ts` ~154 | `volunteering?job=<first empty>` |
| 6 | A copy's "[new date]" places | `duplicate-words.ts` `newDateSpotHref` ~217 | Place: `volunteering/more?job=<id>#new-date-location`; job instructions: `volunteering?job=<id>#new-date-instructions` (opens What they do); a list's: `things#new-date-instructions-<id>`; a shift's description: `volunteering?job=<id>` with Edit shift open |
| 7 | Team page's "No Coordinator yet" job links | `team/team-roles.tsx` ~770 | `coordinators?job=<id>` |
| 8 | A new job's `goTo` after "+ Add a job" on the old page | `actions.ts` ~556 (`openTab`) | Unused once the old page is gone for volunteer events; kept for other kinds |
| 9 | Old bookmarks and emailed links: `volunteering?station=<id>`, `?station=new`, `?station=import` | — | A server redirect for volunteer events only: a job → `?job=<id>` (with `#new-date-location` → `more?job=`), a list → `things#list-<id>`, `new` → `volunteering` (Add a job open), `import` → `volunteering/import` |
| 10 | Inside the old page (tabs, + Add a job, Add another job) | `volunteering/page.tsx` | Gone with it for volunteer events; band contests and other kinds keep every one |

Build check: a test lists every `?station=` link built for a volunteer event and expects none (E4: other kinds keep
theirs, with a test that they do).

## 14. New questions for the owner (round 2)

| # | Question | Recommendation |
|---|---|---|
| N1 | "What they do" isn't on the sign-up page today for jobs with shifts (only in the email and My sign-ups). Show it there? | **Yes,** under the job's name and its "Report to" line, two lines then "More" (drawn in 25). Then the drawer's help can add "Shown on the sign-up page and in their email" |
| N2 | Items lists can have Coordinators today, set only on the old page, and an items-only event has no Coordinators step | **Stop offering them for lists.** A list that already has one shows "Coordinator: Dana Whitfield · Remove" on its card, so it can be cleared; nothing new is added |
| N3 | The daily summary's home | **The published event page's "Emails to you"** for everyone who manages the event (an event's co-hosts can't open Event settings); hosts keep choosing who gets it in Event settings |
| N4 | Import volunteers' home | **Jobs and shifts** (works before and after publishing, next to the shifts it fills), not the event page |
| N5 | Adults only and adults needed saved on an items list | **Drop them** for lists. They never applied to items: anyone 13 to 17 can sign up to bring items (an adult signs up anyone under 13), whatever the list's setting; saved values are ignored |
| N6 | Long shifts in Who's signed up | **Show 8 per shift, then "Show all 14"** |

## 15. Self-check, round 2 (`docs/design-lessons.md`), run on screens 21–48

| Lesson | Result |
|---|---|
| L1 numbers agree | Pass: Face painting 9 of 11 (4 + 3 + 2 names in Who's signed up), 3 under 18 (Ava, Leo, Sam: round 1 screen 14's "3 volunteers under 18"); Bake sale 3 items, 4 + 3 + 2 = 9 needed, 3 + 2 + 2 = 7 covered; import 12 rows, 12 ready, or 10 with 2 refused; 9 emailed + 3 without email = 12 |
| L2 states | Pass: each home has empty, filled, error, published or event day, and keyboard where it has a text box. Not drawn: tablet, the long-shift "Show all" (N6), Import at the 1,000-row limit |
| L3 saving | Pass: drawers say "not saved" in the step bar while open; every way out asks with Keep editing |
| L4 database rules | Planned: list instructions 2,000 and drop-off 200 in the same `save_job_option`-style function (B11); import is unchanged |
| L5 words | Pass: "Report to" (jobs) and "Drop off" (lists) everywhere, as My sign-ups already says; "New sign-ups", not "New bookings", on a volunteer event (B13) |
| L6, L27 dark | Pass on 22, 24, 25, 26, 27, 28, 32, 34, 35, 37, 39, 41, 44, 46. The drawn email is an imitation of mail in dark |
| L8 promises | Fixed in the mocks: round 1's "Volunteers see it when they sign up" under What they do was untrue (the sign-up page doesn't show it), now "What to do, wear, and bring" until N1. A draft line "Only you see these choices" under the daily summary was cut: hosts see each person's choices in Event settings. "They see the change on My sign-ups, and nobody is emailed" is true today |
| L9 amber | Pass: amber only for not saved, a column to pick, and rows that won't import |
| L10 dead ends | Pass: the import row shows only with a shift; the co-host's daily summary line is text, not a dead link; every old link has a new home (section 13) |
| L12 phones | Pass: 44 px rows and links, Under 18 in words, no sideways scroll; rosters are a list per shift |
| L13 one filled button | Pass: Import's button moved from the card to the bar; drawers have one Save |
| L15 same layout | Pass: list detail rows look like the job page's rows; Import is laid out like More options |
| L16 who sees details | Pass: Who's signed up's ⓘ names who sees names and when they're deleted; phones only on event day |
| L21, L40 keyboard | Pass in the mock: drawers sit on the keyboard with Save in view (21, 31) |
| L29 once each | Pass: rows that won't import are listed once, in the card; the bar gives the count only |
| L30 blockers lead to a box | Pass with section 13: every "[new date]" link lands on its box |
| L33 | Pass: Import tapped early stays filled and says what's missing |
| L37 text budget | Pass: no help over two lines at 390; the privacy line sits behind the ⓘ |
| L38 one unit | Pass: "spots" for shifts, "items covered" for a list |
| L11, L19, L20, L28, L31, L32, L34, L36, L39 | Not touched |
| `npm run lint` | Pass (design lint: no new problems) |

### Round 2 states drawn

| # | File | State |
|---|---|---|
| 21, 22 | `21-what-they-do-keyboard`, `22-what-they-do-too-long` (390, dark) | Redrawn: help "What to do, wear, and bring" |
| 24 | `24-what-they-do-drawer` (390, dark, 1440) | What they do drawer, several lines |
| 25 | `25-signup-page-report-to` (390, dark, 1440) | Sign-up page: Report to, What they do (N1), Drop off |
| 26 | `26-confirmation-email-report-to` (390, dark) | Confirmation email |
| 27 | `27-my-signups-report-to` (390, dark) | My sign-ups |
| 28 | `28-items-list-details` (390, dark, 1440) | Items to bring, list rows filled |
| 29 | `29-items-list-details-empty-390` | Rows empty (Add) |
| 30 | `30-items-list-details-drawer` (390, 1440) | Drawer, empty |
| 31 | `31-items-list-details-keyboard-390` | Drawer with the keyboard up |
| 32 | `32-items-list-details-too-long` (390, dark) | Instructions too long |
| 33 | `33-items-published-390` | Published Items to bring |
| 34 | `34-items-published-details-drawer` (390, dark) | Published drawer with the "6 volunteers are bringing items" note |
| 35 | `35-whos-signed-up` (390, dark, 1440) | Published job, Who's signed up |
| 36 | `36-whos-signed-up-none-390` | No one yet |
| 37 | `37-whos-signed-up-event-day` (390, dark) | Event day: Call links and Arrived |
| 38 | `38-daily-summary-row-390` | Event page, "Emails to you" |
| 39 | `39-daily-summary-drawer` (390, dark, 1440) | The drawer |
| 40 | `40-daily-summary-turn-off-390` | Nothing checked: Turn it off? |
| 41 | `41-daily-summary-not-getting` (390, dark) | Not getting it, an event co-host |
| 42 | `42-daily-summary-not-getting-host-390` | Not getting it, a host |
| 43 | `43-import-row-390` | Jobs and shifts with the Import row |
| 44 | `44-import-pick-file` (390, dark, 1440) | Pick a file |
| 45 | `45-import-ready` (390, 1440) | Matched, ready |
| 46 | `46-import-problems` (390, dark) | Column missing and rows refused |
| 47 | `47-import-done-390` | Done |
| 48 | `48-import-no-shifts-390` | No shift yet |

### Round 2 build notes (add to section 8)

| # | Note |
|---|---|
| B11 | **List details.** `saveListDetails(eventId, listId, instructions, location)` through a security-definer function that checks the list is an items list on a volunteer event, instructions ≤ 2,000, location ≤ 200, and saves only what changed; security tests as B3. `loadVolunteerSetup` reads `location` for lists. The Items to bring card gets the two rows and the drawer (`SetupDrawer`, `onEnter` = Save) |
| B12 | **Who's signed up.** The published job page loads its roster with the same read and rules as `JobSignups`/`RosterList` today (hosts, co-hosts, the job's Coordinator; phones on event day), drawn as section 12b. Reuse `VolunteerTags` |
| B13 | **Daily summary.** The event page's "Emails to you" uses `saveMyDigestPrefs` and `DigestChoices` as `DigestCard` does today, in a `SetupDrawer`. Volunteer words come from the kind helper: "New sign-ups", "Changes (job or time swaps)" (other kinds keep "New bookings", "Changes (station or time swaps)"; E4 test) |
| B14 | **Import.** New `volunteering/import/page.tsx` (volunteer events; other kinds keep their tab) wrapping `SpreadsheetImport` with `importVolunteers`; the Import button moves to the pinned bar through a prop on the shared component (`barAction`), other kinds unchanged |
| B15 | **Report to.** One helper for the sign-up page, `volunteer-emails.ts`, `/my`, and the calendar file; remove the volunteer-only `location: null` on the sign-up page |
| B16 | **The old page, volunteer events.** Once 12a–12d ship, `volunteering/page.tsx` redirects every `?station=` and `?more=` for a volunteer event (section 13, row 9); band contests and other kinds keep it unchanged, with a test |
| B17 | `docs/PROJECT-CONTEXT.md`: the Jobs and shifts, Items to bring, event page, and Import lines, and Recent changes |
