# Volunteer events: Edit a name where it shows, and copy that says it copied (spec, 2026-12-08)

**Why (the owner, 2026-12-08):**
1. "If they're building a job or something to bring, and maybe they might have mistyped something, they need to be
   able to edit it right then and there."
2. "When someone clicks 'copy' or 'copy link' give them feedback that something is copied."

**Scope (owner VF5, VF6, after the mock-up panel):** keep it simple. An **Edit** link beside each item name on Items to
bring and beside the job name on the job page; a Job name row in Add a job's "Check and save"; and the new copy
feedback. Volunteer events only; other kinds of event look and work as they do now, their copy buttons included (VF4).
Everything else from round 1 is in "Later" (section 7).

**Status:** mock-ups round 2, after the panel (docs/design-reviews/2026-12-08-volunteer-fixes-mockups.md) and the
owner's decisions VF1–VF6 (docs/design-decisions/2026-12-06-volunteer-event.md). Panel findings folded in: S2, S3, S6,
F3, F6, F7, F8 (it already asks first), and the content notes. **Mock-ups:**
`docs/design-reviews/2026-12-08-volunteer-fixes-mockups/` (list in section 5; round 1's dropped screens are in
`later/`).

---

## 1. The pattern: Edit, where the name shows

- **"Edit" sits right beside the name** (an item's, a job's), on the name's own line. On a narrow phone a long name
  pushes it to the next line, still first under the name. Its tap area is 44 px tall, and its spoken name says whose
  it is: "Edit Casserole (1 pan)", "Edit job name: Ticket tabel" (F3, L12).
- **Tapping it turns the name into its box, in place:** the label ("Item name", "Job name"), the box with the name, the
  cursor at the end, then **Save** (filled) and **Cancel** (a quiet link, 44 px, spoken "Cancel editing Casserole (1
  pan)"). The row is tinted while it's open.
- **Enter (Done on a phone) saves; Escape cancels** and puts the name back.
- **Saving…** on the button. **Saved:** the name is back as text with "✓ Renamed from Brownes (1 pan)" under it
  (`role="status"`) until the next action. That's the only place it's said (F6).
- **One error look (F6):** a red border on the box, then "▲" and the words under it, said once by the field
  (`role="alert"`, `aria-invalid`, `aria-describedby`), shown when Save, Enter, or a way out is tried, never while typing
  (L22). The bar doesn't repeat the error; it says what's waiting.
- **The count while the name is open (decided): tucked away.** The −/+ stepper and the row's links hide, and one quiet
  line keeps the count in words ("1 needed", or "4 needed · 3 volunteers signed up"). The count is kept exactly as it
  was and comes back with the row. One thing at a time, and nothing that looks usable but isn't.

### 1a. Every way out with an Edit box open (S6, L3)

One rule for Next, the step bar and "See all steps" links, "← All jobs", "← [event]" on a published page, a drawer's
Back, and the phone's Back:
- **It saves the open box first, then goes.** The bar says so while it's open: line 1 "◆ Item name not saved" (or "◆
  Job name not saved"), line 2 "Next saves it" (on a published page, which has no Next: "Going back saves it"). The same
  words on every page.
- **If it can't save** (the same name, or empty), it doesn't leave: the field shows its error, focus goes to the box,
  and the bar's line 2 becomes "Fix the name first".
- **If the connection drops,** it doesn't leave: the field says "Couldn't save: the connection dropped. Your change is
  still here", Save reads **Try again**, and the bar keeps "Item name not saved · Next saves it" (Next tries again).
- Next is an outline while a box is open; the box's Save is the one filled button (L13). The step bar says "Now · 1
  change not saved". Closing the tab asks (`useLeaveGuard`).
- **Focus is never under the pinned bar (F7):** the page's `scroll-padding-bottom` is at least the bar's measured height
  plus the keyboard's (`--kb`), at 390 and 1440, so the box and Save always sit above it.

## 2. Items to bring

- **Before (01):** "Add a note" / "Remove" under each row; a typo can only be removed and added again, and once someone
  signs up, not at all.
- **After (02):** each row: the name with **Edit** beside it; the count; then **Add note** (or **Edit note**) on the left
  and **Remove** on the right (Remove still hides once someone has signed up; Edit never does). "Add note" and "Edit
  note" are shortened from "Add a note" and "Edit the note" so they don't read as the name's Edit. The card heading is
  "Items to bring" with "5 items · 13 spots" (a list with its own name shows that name, as today).
- **Editing (03, keyboard 04), saving (05), saved (06):** as section 1.
- **Couldn't save (07):** "▲ Couldn't save: the connection dropped. Your change is still here", Try again.
- **The same name (08):** "▲ Casserole (1 pan) is already on this list. Use a different name"; drawn after Next was
  tried, so the bar says "Fix the name first". **Empty:** "▲ Add the item's name. Use Cancel to keep Brownes (1 pan)".
  **Too long:** the box stops at 100 characters.
- **Someone already signed up (09, 10; owner VF1):** published, 3 signed up. Under the box: "3 volunteers signed up.
  They'll see the new name, and nobody is emailed". A rename **never** emails anyone. After saving (10), only the row
  says "✓ Renamed from Casarole (1 pan)". Rows on a published list say "3 volunteers signed up".

## 3. Jobs and shifts

- **Job page, before (11):** the name can only be fixed through "Add" on the "What they do" line (spoken "Add what
  Ticket tabel volunteers do"), then a drawer.
- **After (12):** **Edit** beside the job's name (spoken "Edit job name: Ticket tabel"); the shift count stays on the
  right. "What they do", the Coordinator line, the shifts, and More options are unchanged.
- **Editing (13, keyboard 14):** "Job name", the box, Save / Cancel, inside the card.
- **The same name (15):** "▲ Bake sale table is already a job here. Use a different name". Empty: "▲ Add the job's
  name. Use Cancel to keep Ticket tabel". Up to 80 characters.
- **Check and save (16 before, 17 after):** a first row, "Job name · Ticket tabel · **Change**" (spoken "Change job
  name"), opens 1 of 4 with the name box, as the other rows open theirs. Each Change row's spoken name names its row
  ("Change what they do", "Change when").

## 4. Copy (volunteer events only)

**Before (18):** "Copy link" on Links to share shows a toast at the top of the screen while the button is mid-page;
"Copy sign-up link" after publishing turns into "✓ Copied" and stays, and does nothing at all when copying is blocked.

**After, one behavior for every volunteer copy button, with one label, "Copy sign-up link", in both places:**
- **Copied (19, 21):** the button's words change to "✓ Copied" for **4 seconds** (at least 3), then back to "Copy
  sign-up link". A second tap copies again and restarts the 4 seconds. The button keeps its width, set by its longer
  words, so the row doesn't shift. Focus stays on the button.
- **Heard:** the button's spoken name stays "Copy sign-up link"; a polite live line says "Sign-up link copied" without
  moving focus. No toast.
- **Blocked (20, 22):** a box opens right under the button:
  - "**Couldn't copy the link. It's selected**" (the live line says this once), then
  - on a phone, "Press and hold it, then choose Copy"; on a computer, "Press Ctrl+C, or Command+C on a Mac" (by
    `pointer: coarse`), then
  - the **full link**, wrapping (never cut off), in a read-only box that **takes focus with the text selected**, and
  - **Hide** (44 × 44 px), which closes the box and puts focus back on the button.
- **"Close sign-up"** sits beside it on Links to share. It already asks first (today's confirm), so a slip doesn't close
  sign-up (F8). Unchanged.

## 5. Mock-ups

`docs/design-reviews/2026-12-08-volunteer-fixes-mockups/`. Phone 390 × 844 (2×) first, then `-dark` and `-1440`;
keyboard screens cover the bottom 300 px of a 390 × 844 page (L40). Whole pages are drawn full length with the pinned
bar at their foot. Made-up people; a made-up event (Maple Street Fall Festival).

| # | File | Shows |
|---|---|---|
| 01 | 01-items-before | Today: a just-added "Brownes (1 pan)", only Add a note and Remove |
| 02 | 02-items-after (+dark, 1440) | Edit beside every item name; Add note / Edit note; Remove |
| 03 | 03-items-edit (+dark, 1440) | Editing in place; count tucked away as "1 needed"; bar "Item name not saved · Next saves it" |
| 04 | 04-items-edit-keyboard | Keyboard up: box and Save above the bar, which sits on the keyboard |
| 05 | 05-items-edit-saving | Saving… |
| 06 | 06-items-edited (+dark) | "✓ Renamed from Brownes (1 pan)" on the row only |
| 07 | 07-items-edit-failed (+dark) | Connection dropped: the error in the field once, Try again |
| 08 | 08-items-edit-same-name (+dark, 1440) | "Already on this list. Use a different name"; bar "Fix the name first" |
| 09 | 09-items-signed-up-edit (+dark, 1440) | Published, 3 signed up: "They'll see the new name, and nobody is emailed"; bar "Going back saves it" |
| 10 | 10-items-signed-up-edited (+dark) | Saved, said once on the row |
| 11 | 11-job-page-before (+1440) | Today: no way to fix the name beside it |
| 12 | 12-job-page-after (+dark, 1440) | Edit beside the job name |
| 13 | 13-job-edit (+dark, 1440) | Editing the job name in the card |
| 14 | 14-job-edit-keyboard | Keyboard up |
| 15 | 15-job-edit-same-name (+dark) | "Bake sale table is already a job here. Use a different name" |
| 16 | 16-check-and-save-before | Today: no Job name row |
| 17 | 17-check-and-save-after (+dark, 1440) | Job name row with Change |
| 18 | 18-copy-links-before | Today: the toast at the top |
| 19 | 19-copy-links-copied (+dark, 1440) | "✓ Copied" on the button, row unchanged |
| 20 | 20-copy-links-blocked (+dark, 1440) | The full link selected and wrapped under the button; phone and computer words |
| 21 | 21-copy-published-copied (+dark, 1440) | Right after publishing: "✓ Copied" |
| 22 | 22-copy-published-blocked (+dark, 1440) | Right after publishing, blocked |

## 6. Build notes

- **B1 Edit an item's name (S3, L4):** one security-definer function, `rename_thing(p_thing uuid, p_name text)`. It
  checks `can_manage_volunteers` for the item's event; trims; allows 1–100 characters; refuses a name already on the
  same list (case-insensitive, trimmed) with "[Name] is already on this list. Use a different name"; updates **only**
  `name` (count, note, and sign-ups untouched); and sends nothing (VF1). **Remove the direct update grant on the item's
  `name`** (a column-level update grant without `name`, or a trigger refusing name changes outside the function), so
  nothing else can change it. Server action `renameThing(eventId, thingId, name)` in `volunteer-steps-actions.ts`.
  Security tests: anon, a volunteer, and another event's organizer refused; a duplicate refused; 101 characters
  refused; a direct `update ... set name` refused; a count changed by a co-host at the same moment survives. Check that
  reminders and the volunteer's sign-up page read the item's name when sent or shown ("They'll see the new name").
- **B2 Edit a job's name:** the same shape, `rename_job(p_job uuid, p_name text)`: event admin; trims; 1–80 characters;
  unique per event (case-insensitive) with "[Name] is already a job here. Use a different name"; updates only `name`;
  the direct update grant on the job's `name` is removed (More options' "Job name" box moves to the same function, and
  the "What they do" drawer saves duties only). Same tests.
- **B3 Open boxes (S6):** each Edit box registers with `track()` / `setPending` (as notes do), so the bar, the step bar,
  Next, the step links, "← All jobs", the published back link, and a drawer's Back all run "save, or stay with 'Fix the
  name first'". One helper for both steps, with a test per way out.
- **B4 Check and save:** add the Job name row to `rowsToCheck` (it goes to step 1); each Change gets
  `aria-label="Change <row>"`.
- **B5 Copy, volunteer events only (VF4):** a **new** component, `VolunteerCopyButton`
  (`src/components/volunteer-copy-button.tsx`): the label "Copy sign-up link" (also its fixed `aria-label`), "✓ Copied"
  for 4 seconds at a kept width, a polite live line "Sign-up link copied", and the blocked box (focus to a read-only
  textarea with the text selected and wrapping; "Couldn't copy the link. It's selected" in a live line; phone or
  computer words; a 44 px Hide that returns focus). **Don't change** `CopyLink` (`src/components/copy-link.tsx`),
  `CopyLinkButton` (`[eventId]/forms.tsx`), `CopyInviteLink`, `copyDialog`, or the toaster.
  - **In scope:** Links to share's Volunteers row, only on a volunteer event (`[eventId]/page.tsx:2139`; the band
    contest's "Get the word out" at 2006 keeps `CopyLink`); "Copy sign-up link" right after publishing (`PublishedCard`,
    `volunteer-publish-parts.tsx`); the older Volunteering page's sign-up link (`volunteering/page.tsx:499`); the public
    sign-up page's "A parent or guardian needs to sign you up" box (`e/[slug]/volunteer/signup-form.tsx`; it keeps its
    own "Copy link" label and follow-up line, since that link is for the parent, and gets the same done and blocked
    behavior).
  - **Out of scope (unchanged):** invitation links (My team, Event Team, copied Coordinators) and every other kind's
    copy buttons.
  - A test checks that a band contest's Copy link still shows the toast and a volunteer event's shows "✓ Copied".

## 7. Later (owner VF5; logged in docs/ROADMAP.md)

Drawn in round 1 and kept in `later/` for when they come back. The panel's S1, S4, S5, and S7 go with them.
- Fixing a Coordinator's mistyped name or email (the old link stops working, and no Edit once accepted: VF2 stands for
  then).
- "Open it" and "Undo" after Save job and Save and add another job (VF3 stands for then).
- A preview of pasted job names before adding.
- Duties on shift rows, and a Duties box in Add shifts.

## 8. Self-check (docs/design-lessons.md)

Every screen above, light and dark, 390 and 1440.
- **L1, L26 pass:** draft items 4 + 3 + 3 + 2 + 1 = 13 spots, 5 items; published 4 + 3 + 3 + 2 = 12 spots and 3 + 2 + 3 +
  0 = 8 signed up ("8 of 12 spots filled"); jobs 5 of 6 with shifts, 4 + 6 + 4 + 4 + 4 = 22 spots; Ticket tabel 2 × 3 = 6.
- **L2 pass:** before, open, saving, saved, failed, same name, already signed up, copied, and blocked are drawn; empty
  and too long are in words (sections 2 and 3).
- **L3 pass (sharper rule):** every way out does the same thing in the same words; "Fix the name first" when it can't
  save (1a).
- **L4 pass (sharper rule), planned:** one database function per fix, saving only the changed field, the direct grant
  removed, each with tests (B1, B2).
- **L5 pass:** "Edit" for the name, "Edit note" for the note, "Change" only on Check and save's rows (that screen's
  word already); one copy label.
- **L6, L27 pass:** dark screens looked at; empty boxes read empty; the red border and tinted row hold in dark.
- **L7, L9 pass:** nothing faded that works; amber only for "not saved".
- **L8 to check in build:** "They'll see the new name" depends on reminders reading the name at send time (B1).
- **L10 pass:** a blocked way out names the fix ("Fix the name first") and focuses the box.
- **L11 pass:** a rename emails nobody, and the screen says so.
- **L12 pass (sharper rule):** Edit, Add note, Remove, Cancel, and Hide are 44 px tall; repeated links say their row's
  name.
- **L13 pass:** while a box is open its Save is the one filled button; Next is an outline.
- **L14 pass:** ✓ ▲ ◆ are the app's existing text marks, not emoji.
- **L15, L18 pass:** same step layout; a box saves with its own Save, as the note and list name already do.
- **L21 (F7) pass:** scroll padding covers the bar and the keyboard; checked at 390 and 1440 in the mock-ups.
- **L22, L29, L35 pass:** one error per problem, in the field, with icon, words, and border, announced once.
- **L33 pass:** Saving… is `aria-disabled` and still focusable.
- **L37 pass:** act-on lines are two lines or fewer at 390 px.
- **L38 pass:** totals say "spots"; "3 volunteers signed up".
- **L40 pass in the mock-ups:** with a 300 px cover the box, label, and Save are above the bar on the keyboard (04, 14),
  and Done saves. Real Android and iPhone checks after build.
- **Not touched:** L16, L17, L19, L20, L24, L25, L28, L30–L32, L34, L36, L39.
- **For the panel to weigh:** the card heading "Items to bring" repeats the page title for a list with no name of its
  own; and "Edit" drops under a long name on a narrow phone (Casserole (1 pan) in 02).
