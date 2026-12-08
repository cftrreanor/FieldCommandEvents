# A volunteer job's More options page (phone first)

Phase: **Design** (mock-ups, redrawn after the panel: round 3). Mock-ups: `docs/design-reviews/2026-12-08-more-options-mockups/`
(`00-overview.png` is the contact sheet of round 1's main phone states, `00-overview-2.png` of round 2's, both
redrawn in round 3; `00-overview-3.png` holds round 3's new and changed states). The
throwaway mock route is `/qa/more-options-mockups?s=<state>` (round 2 and 3 states start with `r2-` and `r3-`;
git-ignored). Made-up
people and events only.

**Round 2 (owner answers MO1–MO4, `docs/design-decisions/2026-12-06-volunteer-event.md`, 2026-12-08).** Sections 1–9
stand as round 1 drew them, with the answers folded in. Section 12 adds the new homes for everything a volunteer event
used to need the old page for (MO3), and section 13 lists every link to the old page and where it goes instead. Where
round 2 and round 1 differ, round 2 wins.

**Round 3 (mock-up panel, `docs/design-reviews/2026-12-08-more-options-mockups.md`; owner decisions N5 changed and
P1–P6, 2026-12-08).** Every finding is fixed as the panel suggested, except where the owner decided otherwise. The
sections below are corrected in place; section 16 lists each finding and its fix, the new states (49–61), new
questions, the self-check, and build notes B18–B31. Where rounds differ, round 3 wins.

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
What a list needs is its instructions ("the list's instructions" on the sign-up page) and perhaps a drop-off place; it
also keeps **Adults only (18+)**, which the sign-up page already enforces for lists (N5 changed: shown on the list
and enforced by the database too; adults needed stays dropped for lists). That belongs on Items to bring, not here:
section 12a (MO3, decided).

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
  1. **Where volunteers report (optional)**, one paragraph that grows as it fills (`field-sizing: content`, 1 line
     to start, no new lines: Enter moves on), 200 characters (S11). Help under it: "Like Craft tent or Front office. On
     the sign-up page, in their email, and on My sign-ups". The keyboard's key says Next and moves to Adults needed.
  2. A rule, then the heading **Age rules**.
  3. **Adults only (18+)** checkbox, "No one under 18 can sign up or be added as a walk-up".
  4. **Adults needed per shift (optional)**, `NumberInput` (digits only, 2 characters), "adults" after it, help "Spots
     kept for adults, like adults watching teens. Under-18s can take the rest". The key says Done and closes the
     keyboard. After it, "adult" or "adults" by the number. With Adults only checked, the box stays focusable but
     read-only and muted (`aria-disabled`), **keeps its number**, and the help says "Not used while Adults only is
     checked" (L33; the old "everyone on this job is 18 or older" was false with teens already on the job, S3).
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

**Published, with sign-ups, when an age rule changes** (screens 14, 15, 55; L43). Notices are tinted with no border, so
they never look like a box to type in:
- Adults only checked, with under-18s signed up, before saving: "**3 under 18 are signed up for Face painting.** They
  keep their spots unless you release them. New sign-ups must be 18 or older".
- **After saving, the line stays** under the checkbox until none are left on the job or the rule is unchecked: "**3
  under 18 signed up before this rule** · See who". See who opens the job's Who's signed up, where those rows say
  "Signed up before Adults only" with **Release spot** (the check-in desk's `release_spot`, its confirm) (55).
- Adults needed raised past what a shift's under-18s leave: "**2 shifts already have more under-18s than this
  allows.** They keep their spots unless you release them", then the same lasting line.
- No under-18s affected: no note.

**Published, a place change with people signed up** (screen 13; P1): under the help, "☑ Email the 9 volunteers about
the new place", **checked by default**, "Unchecked, they see it on My sign-ups but aren't told". The email says only
what changed. Name fixes still never email (VF1). Age rules never email.

## 5. Errors (said when the box is left or Save is pressed, never while typing; L3, L22)

| Box | Problem | Words under it |
|---|---|---|
| Where volunteers report | Over 200 characters (typed or pasted; no silent cut; the whole text stays in view) | "▲ 205 characters. Keep it to 200 or fewer" |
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
- Help: "Like Craft tent or Front office. On the sign-up page, in their email, and on My sign-ups"; "No one under 18
  can sign up or be added as a walk-up"; "Spots kept for adults, like adults watching teens. Under-18s can take the
  rest"; "Not used while Adults only is checked"; "What to do, wear, and bring. On the sign-up page and in their email"
  (MO1, N1; screens 21, 22, 24).
- Notes: "3 under 18 are signed up for Face painting. They keep their spots unless you release them. New sign-ups must
  be 18 or older"; "3 under 18 signed up before this rule · See who"; "Email the 9 volunteers about the new place"
  ("about this change" in the drawers); "◆ Check this place. It was saved before this page, and volunteers don't see
  it until you save it here"; "◆ Type the new date over "[new date]"".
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
(the old page's picker), and Adults only (18+) (N5 changed: kept).
- **On the list's card**, under its name and count, two rows like the job page's "What they do" (44 px links, each
  spoken with the list's name): "Instructions: Bring items to the bake sale table by 9:30 AM. Please label… · Change"
  , "Drop off: Bake sale table, by the front doors · Change", and "Age rule: adults only (18+) · Change" ("Age rule:
  none" when unchecked); empty: "Instructions: not added yet · Add" (screen 29). All three open the same drawer.
  The default list with no name of its own shows the rows at the top of its card all the same.
- **The drawer, "Details for Bake sale"** (both rows open it, its box focused): **Instructions (optional)**, several
  lines, 2,000 characters, help "Like when to bring them. On the sign-up page and in their email"; **Where to drop
  off (optional)**, a growing paragraph, 200, help "Shown as "Drop off" next to the list"; then **Age rule**,
  "Adults only (18+)", "No one under 18 can sign up to bring from this list" (N5 changed). Foot: Cancel, **Save**. Keyboard: the
  drawer sits on it with Save in view (31). Too long: "▲ 2,075 characters. Keep it to 2,000 or fewer" (32), Save refuses
  and keeps the drawer open.
- **Saving:** Save in the drawer, draft and published alike (the same as the job page's What they do and every setup
  drawer). While the drawer is open, the step bar says "◆ List details not saved / Save them in the drawer" (L3); every
  way out asks first, with Keep editing.
- **Published** (33, 34): the page has "← Maple Street Fall Festival" and "Sign-up open · Bake sale: 7 of 9 signed
  up" (the card: "3 items · 7 of 9 signed up"; each item "3 of 4"); a change to the instructions or drop-off adds
  "☑ Email the 6 volunteers about this change", checked by default (P1). Checking Adults only with under-18s bringing
  shows the same notes as a job (section 4).
- **"[new date]"** in a list's instructions: the row shows the amber note "◆ Add the new date where it says
  "[new date]"" under it, and the copy's links land on that drawer (`#new-date-instructions`), the box's marker selected.
- **Coordinators** (N2): none can be added to a list; one already set shows "Coordinator: Dana Whitfield · Remove"
  (spoken "Remove Dana Whitfield as Bake sale's Coordinator") (53).

### 12b. A job's Who's signed up, on the published job page (screens 35–37)
- **Where:** its own card right under the job's card on the job page, once the event is published (a draft has no
  sign-ups, rule 17). At 1440 it sits in the right column under the job.
- **Heading** "Who's signed up · 9" (no ⓘ: the panel found it small and unnamed). One line under it says who sees
  numbers, exactly as today's rule (P2): "Hosts and Volunteer Leads see phone numbers any day; Coordinators on event
  day (Sat, Oct 17). An under-18's number is their adult's". At the end: "Volunteers' details are deleted 10 days
  after the event". A Coordinator before event day sees names and no numbers (54).
- **Grouped by shift** ("10:00 AM – 12:00 PM · 4 of 4"), each person a row: name (an under-18's is stored as first
  name and last initial: "Ava L."), "Under 18" tag (words, not color), "Signed up by Grace Lin, parent or guardian",
  and "Call (555) 201-7720" (a 44 px tel link that never breaks across lines) for whoever may see numbers. **An
  under-18's row calls the adult who signed them up, "Call Grace Lin (555) 201-0457", never the teen's own number**
  (P2). **A teen 13–17 who signed up on their own** (Maya C.): "Signed up on their own · no adult's number", and no
  Call link at all (their own number is never shown; there is no adult's to show). New owner question N7.
- **None yet** (36): "No one has signed up yet. People who sign up show here".
- **Long jobs:** a shift with more than 8 people shows 8 and "Show all 11" (N6; 56).
- **Event day** (37, P4): Who's signed up comes **first**, above the job's card, with "Today · 10:05 AM. Tap Check in
  as people arrive". Each shift's heading: "10:00 AM – 12:00 PM · 1 of 4 here" and under it whether its adult is
  there: "✓ Its adult is here", "◆ No adult here yet · 1 needed" (amber only once the shift has started), or "Starts
  later · 1 adult needed". Each row: "Not here yet" and an outline **Check in** (spoken "Check in Marcus Hill"), or
  "✓ Checked in" with Undo, the check-in desk's words and `check_in_volunteer` (`setCheckedIn` in
  `volunteers/actions.ts`), from the day before through the event, as the desk.

### 12c. The daily summary, from the event page (screens 38–42)
Hosts already choose **who** gets it, and each host's own parts, in Event settings → Emails and reminders → Who gets
notifications; that stays. What only the old page had is **your own choices for anyone who manages the event**,
including an event's co-hosts, who can't open Event settings. Its home:
- **Published event page,** a quiet section after the cards, "Emails to you":
  - getting it (38): "Daily summary: new sign-ups, changes, and cancellations · Change" (spoken "Change your daily
    summary"); the line names what's checked;
  - not getting it, a host (42): "You don't get the daily summary · Choose who gets it" (to Event settings, Emails and
    reminders, Who gets notifications);
  - not getting it, an event co-host (41): "You don't get the daily summary. A Host can add you in Event settings, under
    Emails and reminders" (text, no dead link);
  - turned off by you (57): "Daily summary: off · Turn on". Turning it off keeps you on the list with nothing
    checked, so anyone can turn it back on without a Host.
- **Drawer "Your daily summary"** (39): "One email a day, on days with changes", "What it includes": New sign-ups,
  Changes (job or time swaps), Cancellations (44 px rows), foot Cancel, **Save**. Nothing checked and Save (40): the
  foot asks "Turn off your daily summary? You can turn it back on here any time" with Turn it off and **Keep it on**.
- A draft has no section (no emails before publishing).

### 12d. Import volunteers, its own page from Jobs and shifts (screens 43–48)
- **Way in:** on Jobs and shifts' list, under "Preview the sign-up page", a row "Import volunteers from a spreadsheet
  ›" (43), shown once any job has a shift (L10). Draft and published alike; a published event reaches it through "Edit
  jobs and shifts". (The coordinator suggested the event page; this keeps one home that works before publishing too:
  owner question N4.)
- **Page** `/dashboard/events/[eventId]/volunteering/import`: on a draft, the step bar (step 2) and "← Jobs and shifts";
  published, "← Jobs and shifts" and the badge (60, 61). Title "Import volunteers", line "Sign-ups from a spreadsheet,
  added to your shifts". The card holds today's `SpreadsheetImport` (shared with other kinds, words kept), one
  column on phones:
  - pick a file (44): "Pick a spreadsheet file", **Choose file** (full width), "An Excel file (.xlsx) or a .csv file,
    with one row for each person and shift. The first row is the column headings. Download a sample file";
  - matched (45): file name and rows with "Pick a different file", "Which column is which?" (one select per field,
    stacked), **Under 18** required ("Checked against each job's age rules"; choices: a column, or "No one in this file
    is under 18"; it starts at "— Pick one —" when no heading matches, 58), "Ready to import / 12 sign-ups from 12
    rows";
  - **the email box on a draft** is unchecked and can't be checked: "Not before you publish: their links don't work
    yet. To email them, import after publishing" (P5); published, it's checked (60);
  - a required column not picked (46, 58): red with its reason; the summary says "Not checked yet / Once every column
    is picked, each row is checked against your shifts and age rules" (no count it can't know yet);
  - rows that won't import (59): "◆ 2 rows won't be imported" with each row and why, **including age rules** ("Row 4:
    Leo P. is under 18, and Parking is adults only"), and "Download the 2 rows to fix" (a .csv of those rows with a
    Problem column);
  - done (47, 61): "✓ Added 10 sign-ups to 4 jobs" and "No one was emailed: the event isn't published yet" or "8
    volunteers were emailed. 2 had no email address"; the skipped rows stay listed with their download; **Import
    another file** (outline). Undo an import: later (P5, roadmap);
  - no shift yet (48, an old link only): "Add a shift first / Each volunteer you import goes onto one of your shifts"
    and **Add shifts on Jobs and shifts** (no dead end).
- **Bar:** the page's one filled button moves into the pinned bar (L13), always with its count once known: "12
  sign-ups ready · **Import 12 sign-ups**", "10 sign-ups ready · 2 rows won't be imported · **Import 10 sign-ups**";
  with a column missing, "◆ Pick a column for Shift / Then each row is checked" and **Import** (filled, says what's
  missing when tapped early); otherwise an outline "Back to Jobs and shifts" (a logged departure, as MO4).
- No text boxes, so no keyboard state (selects and a file picker use the phone's own pickers).

### 12e. "Report to" and "Drop off" where volunteers see them (MO2, screens 25–27)
One rule, one helper (`reportTo(station)`): a job's place reads "Report to: Craft tent, next to the playground", a
list's reads "Drop off: Bake sale table, by the front doors", wherever the place is shown, **in the same order
everywhere** (panel): name, time, "Where:" (the event's address), "Report to:" or "Drop off:", what they do, and
"Coordinator:" (not "Your lead"):
- **Sign-up page** (25): the address once at the top; each job: name with "Adults only (18+)" when set, "1 adult per
  shift" when set, "Report to:", what they do (three lines, then **Show more**), its shifts ("1 spot left · for an
  adult" when the last spots are kept for adults; L42); each list the same, with its items to pick ("1 left",
  "Covered"). Heading "1. Pick what you'll do"; the pinned bar holds **Next: your details**. A job or list with no
  place shows no line.
- **Confirmation email** (26): one block per shift and per item in that order (the email no longer splits "Where"
  from "Report to"; items get their drop-off place), and in the calendar invite's description.
- **My sign-ups** (27): the same block, now with the address.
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

**One helper builds every link** (S10): `jobHref(event, station, target)` in `src/lib/volunteer-links.ts`, where
`target` is `job`, `more`, `duties`, `list`, `new-date-location`, `new-date-instructions`, `shift`, `coordinators`, or
`import`. Rows 1–9 all call it; it returns today's `?station=` link for band contests and every other kind. Build check:
a test builds each target for a volunteer event and expects no `?station=` or `?more=`, and for a band contest expects
today's links (E4).

## 14. New questions for the owner (round 2; all answered yes 2026-12-08, then N5 changed after the panel: lists keep
Adults only, section 12a)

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

## 16. Round 3: the panel's findings, fixed (owner decisions N5 changed, P1–P6)

### Every finding and its fix

| # | Finding | Fix (screens) |
|---|---|---|
| S1 | A More options save through `updateStation` writes instructions and Adults only too | Its own per-field save, `saveJobOption`, never `updateStation`, with a test that saving the place leaves What they do, Adults only, and adults needed unchanged, and the same for each field (B3, B18; E12) |
| S2 / P1 | A change after people signed up doesn't reach them | "☑ Email the 9 volunteers about the new place" (More options, 13), "… about this change" (What they do drawer, 49; list Details drawer, 34), checked by default, "Unchecked, they see it on My sign-ups but aren't told". Name fixes and age rules never email (B19) |
| S3 | Adults only with teens: false hint, the warning vanishes, no way to see who | "Not used while Adults only is checked" (11); before saving, "3 under 18 are signed up for Face painting. They keep their spots unless you release them. New sign-ups must be 18 or older" (14); after saving, "3 under 18 signed up before this rule · See who", kept until none are left or the rule is unchecked (15); See who lands on Who's signed up with "Signed up before Adults only" and Release spot (55) (L43) |
| S4 | The sign-up page never shows age rules | "Adults only (18+)" on the job or list, "1 adult per shift" under a job's name, and "1 spot left · for an adult" on a shift whose last spots are kept for adults (25; L42, B20) |
| S5 / P5 | Import: Under 18 skipped, no age check, skipped rows vanish, emails before publishing, no undo | Under 18 required ("— Pick one —", or "No one in this file is under 18") (58); every row checked against age rules in the database (59); skipped rows listed before and after with "Download the 2 rows to fix" (59, 47, 61); a draft's email box unchecked and locked with its reason (45, 59); import reached after publishing with emails (60, 61). Undo: later, in `docs/ROADMAP.md` (B21) |
| S6 / P4 | Event day: Who's signed up below setup, no way to check in | Who's signed up first; a Check in button on each row, "Not here yet" / "✓ Checked in" with Undo; each shift heading says whether its adult is here (37; B22) |
| S7 / P3 | Old report-to places would appear at once | Shown to volunteers only once saved on the new More options. Until then: More options shows it with "◆ Check this place …" and the bar's "◆ Place not checked / Volunteers see it once you save" with Save changes (51); the job page's row: "More options · ◆ check where volunteers report" (52). Count them first (B23; E13) |
| S8 / N5 changed | Lists' Adults only is enforced by the sign-up page | Kept: "Age rule" row and the Details drawer's checkbox (28, 30–34), shown on the list on the sign-up page (25), enforced by the database for sign-up, group, and import (B24; E6) |
| S9 / P2 | Phones: who sees them, a teen's own number, the adult's number unreadable | The line says today's rule (35, 54); an under-18's row calls the adult who signed them up (35, 37); a teen on their own shows no number (35; question N7); `station_roster` returns the adult's phone under the same rule (B25) |
| S10 | Ten links still open the old page | Section 13, one helper `jobHref` for all of them, band contests unchanged (B16, B26) |
| S11 | One-line place box hides long text and "[new date]" | A growing paragraph (07, 16, 51); a copy's link lands with "[new date]" selected (16) |

**Severity 2 and below**

| Finding | Fix |
|---|---|
| Two saving styles; closing a drawer or leaving after a failed save doesn't ask | One drawer rule: every drawer, draft or published, has Cancel and **Save**; closing with a change (Cancel, Close, Escape, the phone's Back) asks in the foot "Discard your changes to What they do? They aren't saved" with Discard and **Keep editing** (50). Pages save as you go on a draft and with Save changes once published (MO4, kept); leaving after a failed save asks (section 4) |
| Adults only erases the number; "1 adults" | The number stays, muted; "adult" / "adults" by the number (11, 14) |
| Notices look like text boxes; the ⓘ is small and unnamed | Notices are tinted with no border (14, 15, 55); the ⓘ is gone, its words are the line under the heading (35) |
| The published job card differs between 18 and 35–37 | One `JobCard` for draft and published (17, 18, 35–37) |
| Report to laid out three ways; email splits Where; My sign-ups has no address; items email has no drop-off | One block in one order everywhere (12e; 25–27) |
| Phones break across lines; "Signed up by"; "Arrived / Not checked in"; stale roster; whose adult | Numbers never wrap; "Signed up by Grace Lin, parent or guardian"; "✓ Checked in" / "Not here yet"; the roster refreshes (B22); the adult line on each shift (37) |
| Import: count before Shift is picked, Import losing its count, "paper sheet", no-shifts dead end | "Not checked yet" until every column is picked (46); the button keeps its count (45, 59, 60); "Sign-ups from a spreadsheet"; "Add shifts on Jobs and shifts" (48) |
| Daily summary: off can't be undone by a non-host; Change shown to people who can't save; no off state | Off keeps you on the list with nothing checked: "Daily summary: off · Turn on" (57); the section shows only to people who can save their own choices; "A Host can add you" |
| "7 of 9 items covered" on a 3-item list; Items to bring with nothing to pick; no main button | "Bake sale: 7 of 9 signed up · 3 items", each item "3 of 4"; items picked like shifts ("1 left", "Covered"); **Next: your details** in the pinned bar (25, 28, 33, 38) |
| Long instructions on the sign-up page | Three lines, then Show more (25) |
| Out-of-order saves; screen-reader names | B27, B28 |
| UI's −/+ steppers | Not taken (CLAUDE.md: `NumberInput` only) |
| 0–1: drawer title wraps; Close vs Cancel; Back weight; "Your lead"; "A Host"; dark helper contrast; server limit on What they do | Title "What they do" with the job's name under it (49, 50); Close in the head, Cancel in the foot, as every setup drawer; "Coordinator:"; "A Host"; helper text stays `text-muted` (checked in dark on 14, 34, 37, 55, 59); 2,000 in `saveJobDuties` and the database (B5) |
| Missing states | Items Coordinator with Remove (53), Show all past 8 (56), import after publishing (60, 61), daily summary off (57) |

### A teen 13–17 who signed up on their own (P2, decided here)
The row shows the name ("Maya C."), the Under 18 tag, and "Signed up on their own · no adult's number", and **no Call
link for anyone**: never the teen's own number (P2), and there's no adult's to show. On event day they're checked in
like anyone else, and the shift's adult line covers the shift. Today the sign-up form doesn't ask a teen on their own
for an adult's number, so there is nothing else to show: question N7.

### Round 3 states drawn
Every earlier screen (01–48) was re-captured with these fixes. New states:

| # | File | State |
|---|---|---|
| 49 | `49-what-they-do-published-email` (390, dark) | Published, What they do changed: Email the 9 volunteers |
| 50 | `50-what-they-do-discard-390` | Closing a drawer with a change: Discard or Keep editing |
| 51 | `51-published-check-this-place` (390, dark) | An old place: Check this place, Save changes |
| 52 | `52-job-page-row-check-place-390` | The job page's row for an old place |
| 53 | `53-items-coordinator-remove-390` | A list's existing Coordinator with Remove (N2) |
| 54 | `54-whos-signed-up-coordinator-view-390` | A Coordinator before event day: names, no numbers |
| 55 | `55-whos-signed-up-before-adults-only` (390, dark) | See who: under-18s who signed up before Adults only, Release spot |
| 56 | `56-whos-signed-up-show-all` (390, 1440) | A shift past 8: Show all 11 |
| 57 | `57-daily-summary-off-390` | Daily summary off: Turn on |
| 58 | `58-import-no-under-18-column-390` | No Under 18 column matched: pick one or "No one in this file is under 18" |
| 59 | `59-import-rows-skipped` (390, dark, 1440) | 2 rows won't import (an age rule, no shift), Download the 2 rows to fix |
| 60 | `60-import-after-publishing-390` | Published import, emails on |
| 61 | `61-import-after-publishing-done-390` | Published import done, skipped rows kept |

Changed in place: 07, 11, 13–16 (box, notes, email offer, "[new date]" selected), 17–22, 24 (shared card, drawer title
and help), 25–27 (one block, age rules, Show more, Next), 28–34 (Age rule row and checkbox, counts, email offer), 35–37
(phones, teen on their own, event day first with Check in; 37 now also at 1440), 38–42 (wording), 44–48 (import).

### New questions for the owner (round 3)

| # | Question | Recommendation |
|---|---|---|
| N7 | A teen 13–17 who signs up on their own leaves no adult's number, so their row has nothing to call | **Ask for a parent or guardian's name and cell phone** on the sign-up form when someone says they're under 18 and signs up on their own, stored on their row and deleted with it 10 days after the event; their row then reads "Call Kim Cole (parent or guardian)". Its own small piece, with the privacy page's wording checked. Until then, the row as drawn |
| N8 | Release spot on under-18s who signed up before Adults only: tell them? | **Yes, always email whoever they're reached at** ("Face painting is now adults only, so your spot was released"), with no checkbox: losing a spot quietly is worse than a changed place |

### Self-check, round 3 (`docs/design-lessons.md`, including L42 and L43), run on screens 01–61

| Lesson | Result |
|---|---|
| L1 numbers agree | Pass: Face painting 9 of 11 (4 + 3 + 2), 3 under 18 (Ava L., Leo P., Maya C.) in 14, 15, 35, 55; email offers 9; Bake sale 7 of 9 across 3 items, 6 volunteers bringing; import 12 rows = 10 + 2 skipped, 8 emailed + 2 without email = 10 |
| L2 states | Pass: the panel's missing states drawn (53, 56, 57, 60, 61). Not drawn: tablet, Import at the 1,000-row limit, Release spot's confirm (the desk's) |
| L3 saving | Pass: one drawer rule with the Discard question (50); every way out asks |
| L4 database rules | Planned: B18, B21, B24, B25 with tests |
| L5 words | Pass: "Checked in" / "Not here yet" match the desk; "Coordinator:" everywhere; "Report to" / "Drop off" |
| L6, L27 dark | Pass on 14, 16, 22, 24–28, 32, 34, 35, 37, 39, 41, 44, 46, 49, 51, 55, 59 |
| L8 promises | Pass: "Not used while Adults only is checked" replaces the false line; "Unchecked, they see it on My sign-ups but aren't told" true with B19; "volunteers don't see it until you save it here" true with B23 |
| L9 amber | Pass: amber for not saved, "[new date]", Check this place, a missing column, rows that won't import, and a started shift with no adult; notices that need nothing are tinted, not amber |
| L10 dead ends | Pass: no-shifts import has a way on (48); Turn on for an off summary (57) |
| L12 phones | Pass: Call links never wrap; 44 px Check in and Release spot |
| L13 one filled button | Pass: per-row Check in is an outline; drawers keep one filled (Save, or Keep editing while asking) |
| L15 same layout | Pass: one job card; one place block on sign-up, email, and My sign-ups |
| L16 who sees details | Pass: the line under Who's signed up says who sees numbers and when; teen numbers never shown |
| L21, L40 keyboard | Pass in the mock: 09, 21, 31 unchanged; the growing box keeps its label and help above the bar |
| L22 nothing red too early | Pass: Under 18 starts "— Pick one —", red only once Import is tried (58) |
| L29 once each | Pass: skipped rows listed once in the card; the bar gives the count |
| L30 blockers lead to a box | Pass: "[new date]" lands selected; Check this place lands on its box |
| L33 | Pass: the adults box and the draft email box stay focusable with their reason |
| L37 text budget | Pass: no help over two lines at 390 except the phone rule (three; it replaces the ⓘ) |
| **L42** rule shows where people choose | Pass: Adults only and "1 adult per shift" on the sign-up page in the organizer's words, "1 spot left · for an adult" (25); import says "Checked against each job's age rules" |
| **L43** change after publishing says who it reaches | Pass: place, drop-off, and instructions offer the email (13, 34, 49); "3 under 18 signed up before this rule · See who" stays until dealt with (15, 55) |
| `npm run lint` | Pass (design lint: no new problems) |

Engineering lessons for the build: **E6** (B24, every way in), **E12** (B18), **E13** (B23).

### Round 3 build notes (add to section 8)

| # | Note |
|---|---|
| B18 | **S1.** `saveJobOption` writes one column with one `update … set <column>` in `save_job_option`; `updateStation` is never called from More options or the drawers. A database test saves each of `location`, `adults_only`, `min_adults`, `instructions` alone and checks the other three are unchanged (E12). Out-of-order saves: each save carries a sequence number per field and the page ignores an older reply (B27) |
| B19 | **P1 email.** `save_job_option` (and the list and duties saves) take `p_notify boolean`; when true and the event is published, one "What changed" email per volunteer (or their contact address), queued after the update in the same transaction, saying only the changed field. A test: unchecked sends nothing; a name fix sends nothing |
| B20 | **Sign-up page age rules.** Read `adults_only` and `min_adults` per job and the adult spots still open per shift (the same function `book_group` uses to hold them, E6); "1 spot left · for an adult" when every open spot is held for an adult |
| B21 | **Import.** `import_volunteer` checks Adults only (jobs and lists) and adults needed exactly as `sign_up_volunteer` (one shared check, E6); the screen's check calls the same rule before importing. Skipped rows download as .csv with a Problem column. `p_send_email` is refused before publishing. Under 18 is required when any job or list has an age rule |
| B22 | **Event day roster.** Who's signed up moves above the card from the day before through the event (the desk's window); Check in and Undo call `setCheckedIn` (`volunteers/actions.ts`, `check_in_volunteer`), optimistic with the desk's error words; the roster refreshes every 30 seconds and on focus while open. Release spot calls the desk's `releaseSpot` with its confirm (N8 for the email) |
| B23 | **P3 old places.** A new column `stations.location_checked_at`; set by any More options save of the place (or a new job's first place). The sign-up page, email, My sign-ups, and calendar show a volunteer job's place only when it's set. Before merging, a read-only count of volunteer jobs with a place and no check, by event status (E13) |
| B24 | **N5 changed.** `sign_up_volunteer`, the group sign-up, and `import_volunteer` refuse an under-18 on a list with `adults_only`; security tests for each. Adults needed is ignored for lists (and hidden) |
| B25 | **P2 phones.** `station_roster` adds `adult_phone` (the contact's phone, `volunteers c`) and returns `phone` null for every minor; both follow the existing `show_pii` rule (Hosts and Volunteer Leads any day, a Coordinator on event day). Security tests: a minor's own phone never returned; a Coordinator before event day gets neither |
| B26 | **Links.** `src/lib/volunteer-links.ts` `jobHref`, used by every row of section 13, with the E4 tests there |
| B27 | Saves on weak signal: per-field sequence numbers (B18); the bar shows the latest field's state |
| B28 | Screen readers: Check in, Undo, Release spot, Remove, and every Change name their person or list; a check-in is announced ("Marcus Hill checked in"); the Email box is described by its hint |
| B29 | **One drawer rule** in `SetupDrawer`: a `dirty` prop makes every close ask with the Discard question; used by What they do, list Details, and the daily summary |
| B30 | `docs/ROADMAP.md`: Undo an import is on the volunteer fixes Later list (P5; done in this round's commit) |
| B31 | `docs/PROJECT-CONTEXT.md`: the Jobs and shifts, Items to bring, Import, and sign-up page lines, and Recent changes |
