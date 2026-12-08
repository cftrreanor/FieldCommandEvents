# Volunteer events: fix it on the spot, and copy that says it copied (spec, 2026-12-08)

**Why (the owner, 2026-12-08):**
1. "If they're building a job or something to bring, and maybe they might have mistyped something, they need to be
   able to edit it right then and there."
2. "When someone clicks 'copy' or 'copy link' give them feedback that something is copied."

**Scope:** one release, volunteer events only. Other kinds of event look and work as they do now (see owner question
Q4 for the one shared part). **Status:** mock-ups, before the panel. **Audit this answers:** every gap in the
2026-12-08 audit (items 1–7 under "Gaps", and every copy button under "Copy buttons"). **Mock-ups:**
`docs/design-reviews/2026-12-08-volunteer-fixes-mockups/` (list in section 6).

---

## 1. The pattern: fix it where it shows

**One rule, used everywhere:** anything just typed or added can be fixed on the line where it shows, with one tap,
without deleting it.

- **The fix sits on the thing's own line, named for what it does.** "Rename" for a name (an item, a job, a list: the
  list heading already says "Rename", so the word is already ours). "Edit" for something with more than one box (a
  Coordinator's name and email, a shift, which already has "Edit"). "Add" or "Edit" for an optional line ("What they
  do", the note, which already work this way). Every link's spoken name says whose it is ("Rename Brownes (1 pan)").
- **Tapping it turns that line into its box, in place.** The box is filled in, has focus, and the cursor sits at the
  end. Under it: **Save** (filled) and **Cancel** (a quiet link). Nothing else on the page moves, and the row is tinted
  while it's open (as a just-added item is now).
- **Enter (Done on a phone) saves; Escape cancels.** Phones only for the keyboard's word (L40); a laptop's Enter saves
  too, since it's a one-box form.
- **While a box is open it counts as unsaved (L3):** the pinned bar says what's open ("◆ Item name not saved / Next
  saves it"), Next becomes an outline (the box's Save is the one filled button, L13), Next saves the box before moving
  on, and leaving the page asks (`useLeaveGuard`). The step bar says "Now · 1 change not saved".
- **States, every time:** Saving… (on the Save button, bar says "Saving…"), Saved (the line returns, with a green
  "✓ Renamed from Brownes (1 pan)" under it, `role="status"`, until the next action), Couldn't save (the box stays
  open, red, with the reason under it and **Try again** in place of Save; the bar says it too, L3), and a problem with
  what's typed (red under the box, said when Save is pressed, never while typing, L22).
- **Not deleting is the point.** Remove stays for removing; it's no longer the way to fix a typo.
- **Drawers stay for big things.** A drawer is only used where the fix already lives in one (a shift's Edit, a
  Coordinator, which is already a drawer). The job's name and "What they do" move out of their drawer into the card.

## 2. Each screen

### 2a. Items to bring (gap 1, the owner's "something to bring")

**Today (01):** a just-added item shows "✓ Added Brownes (1 pan). Set how many you need", then a row with "Add a note"
and "Remove". The name can't be changed; once someone signs up, it can't be removed either.

**After (02):** every item row's links read **Rename · Add a note** (or Edit the note) on the left, **Remove** on the
right. Remove still hides once someone has signed up; Rename never does.

**Renaming (03, keyboard 04):** the row becomes:
- "Item name" (label), the box with the name, then **Save** / Cancel.
- Under that, the row's count stays as it was ("How many needed" with − / +), still working, so nothing is lost.
- Keyboard up (04): the box and Save sit above the pinned bar, which sits on the keyboard at one line ("◆ Item name not
  saved"). The page scrolls under the keyboard to show them (L21, L40).

**Saving (05):** Save reads "Saving…"; the bar says "Saving…".

**Saved (06):** the row shows the new name and "✓ Renamed from Brownes (1 pan)" under it. The count, the note, and
anyone signed up are kept: it's the same item, renamed.

**Couldn't save (07):** the box stays open and red: "▲ Couldn't save: the connection dropped. Your change is still
here", and the button reads **Try again**. The bar: "▲ Couldn't save the item name. Your change is still here." (one
problem, named in the field and in the bar, as L3 asks; the bar's own Try again isn't repeated here).

**Already listed (08):** "Casserole (1 pan) is already on this list" under the box (said on Save). The same check as
Add, case-insensitive, in the database (L4). **Empty:** "Add the item's name".

**Someone already signed up to bring it (09, 10):** published event, Casarole (1 pan), 3 signed up.
- The box opens the same way. Under it: "**3 volunteers signed up to bring it:** Maria Lopez, Ana Reyes, and Kim Tran"
  (everyone named, L11), then a checkbox, **unchecked**: "Email them the new name".
- With the box checked, Save reads **Save and email 3**.
- After saving (10), a note stays at the top until dismissed: "✓ Renamed to Casserole (1 pan). Maria Lopez, Ana Reyes,
  and Kim Tran see the new name on their sign-up and reminder. Nobody was emailed" (or "We emailed Maria Lopez, Ana
  Reyes, and Kim Tran", naming anyone without an email to tell yourself, L11).
- The email (if checked), subject "Maple Street Fall Festival: an item you're bringing has a new name"; body "You
  signed up to bring Casserole (1 pan). It was listed as Casarole (1 pan). Nothing else changed." plus the usual
  sign-up link and footer.
- **Owner question Q1.**

**The list's name** already renames in place ("Rename"); unchanged, and it now matches every other name.

### 2b. Coordinators (gap 2)

**Today (11, 13):** after Save Coordinator, "Jordan Elis coordinates Ticket table. We emailed Jordan". The address
isn't shown, so a typo can't be seen. Inside the drawer, the only action on Jordan is Remove (no confirm, no Undo).

**Before it's sent (prevention):** the drawer's foot names the address: "We'll email Jordan Elis at
jordan.ellis@exmple.com now". Seeing the address before sending catches most typos.

**Right after saving (12):** the note says the address and offers the fix: "✓ Jordan Elis coordinates Ticket table. We
emailed **jordan.ellis@exmple.com**" with **Edit** at its right (spoken "Edit Jordan Elis's name or email").

**In the drawer (14):** the "Now" box lists the person's address under their name, with **Edit** and Remove.

**Edit (15, keyboard 16):** the drawer switches to one job: title "Edit Jordan Elis", sub "Coordinator for Ticket
table · invited"; boxes "Their name" and "Their email" (the same labels as when inviting, L15). Once the email is
changed, a line under it: "**A new email changes the invitation.** The link we sent to jordan.ellis@exmple.com stops
working". The foot: "We'll email Jordan Ellis at jordan.ellis@example.com now", Cancel, **Save and send** (the words
copied Coordinators already use). If only the name changed, the foot says "Nobody is emailed" and the button is
**Save**. Escape, Close, and Cancel go back to the drawer's usual view, nothing changed.

**Sent (17):** the drawer closes; the note: "✓ Fixed. We emailed Jordan Ellis at **jordan.ellis@example.com**", and a
quiet second line "The link sent to jordan.ellis@exmple.com no longer works".

**Saved but not sent (18):** the address is saved, the email failed: "▲ Saved jordan.ellis@example.com, but the email
didn't send. Your changes are kept" with **Send again**. The row says "Jordan Ellis · not emailed yet" until it goes.

**Already accepted (19):** no Edit; "Priya accepted, so her name and email come from her own account". Remove stays.

**The old link (20):** whoever has the email sent to the wrong address and opens it sees today's page, unchanged:
"Invitation not found. This link isn't valid or was canceled. Ask the person who invited you for a new one."

**Owner question Q2.**

### 2c. Jobs and shifts

**The job's name (gap 3; 21 before, 22 after, 23 renaming, 24 keyboard):**
- Today the name's fix hides behind "Add" on the "What they do" line, then a drawer.
- After: **Rename** sits beside the job's name (where the list heading has it). The shift count moves under the name.
  Rename turns the heading into "Job name", the box, Save / Cancel, in the card.
- "What they do: not added yet · **Add**" (or "Edit") now only changes what they do, in place too (25): "What will they
  do? (optional)", the box, Save / Cancel. The old "Change" drawer for both (`JobTextDrawer`) goes.
- More options keeps its "Job name" box (same label).

**Check and save (gap 4; 26 before, 27 after):** a first row, "Job name · Ticket tabel · **Change**", opens 1 of 4,
like the other rows. The headline stays.

**After saving (gap 5; 28–31):**
- After **Save job** (31), the note reads "✓ Saved Ticket tabel · 2 shifts, 6 spots" with **Open it** and **Undo**, and
  the new job's row says "· just added" (tinted).
- After **Save and add another job** (29), the same note sits at the top of 1 of 4, inside the drawer, so the job just
  saved is one tap away. **Open it** closes the drawer and opens that job (asking first if something's been typed for
  the next one: "Leave this new job? You've typed Popcorn cart" with Keep adding / Leave it). **Undo** deletes the job
  and its shifts: "Removed Ticket tabel" with the drawer staying on 1 of 4.
- Undo is refused once anyone has signed up (database, L4; on a published event someone could sign up within seconds):
  "Someone signed up for Ticket tabel, so it stays. Open it to change it".
- Earlier notes (28, 30) said "Saved…" with no way back.

**Shift duties (gap 6; 21 before, 22 after, 32 Add shifts, 33 keyboard):**
- Each shift row shows its duties under the time and volunteers: "Duties: Set up the cash box". A shift without duties
  shows nothing extra.
- Add shifts gets "Duties (optional)" with the hint "For every shift added here. You can change one shift later with
  its Edit". The preview list shows the duties under each shift.

**Pasted job names (gap 7; 34 before, 35 after):**
- Under the box, a live list: "The 5 jobs we'll add", numbered, exactly as they'll be saved (numbers, dashes, and empty
  lines removed by `pastedNames`), so "Tikcet table" is caught before adding. "Fix a name in the box above. Numbers,
  dashes, and empty lines are left out". The list is announced politely as it changes.
- After adding: unchanged ("Added 5 jobs · Undo"); each job then renames in place (2c above).

### 2d. Copy buttons (one shared behavior)

**Today:** three buttons, three ways: a toast near the top while the button is mid-page (36); "Copied" for 2 seconds
that screen readers don't hear; "✓ Copied" that does nothing at all when copying is blocked.

**After, every copy button in volunteer events:** Links to share (37, 38), Copy sign-up link right after publishing
(39, 40), the copied Coordinators' Copy link on Event settings, Team, and the older sign-up page's Copy link.
- **Done (37, 39):** the button's own words change to "✓ Copied" for **5 seconds**, then back. The button keeps its
  width (nothing moves) and keeps focus. Tapping again copies again and restarts the 5 seconds.
- **Heard:** a polite live line says what was copied: "Sign-up page link copied" (or "Invitation link copied").
- **No toast** for these buttons (one message per action).
- **Blocked (38, 40):** right under the button, a box that stays until hidden: "**Couldn't copy the link**", then
  "It's selected below. Press and hold it, then choose Copy" on a phone ("Press Ctrl+C to copy it (⌘C on a Mac)" on a
  computer, by `pointer: coarse`), then the link in a read-only box, already selected, and **Hide**. Said once by the
  live line: "Couldn't copy the link. It's selected below to copy yourself". It replaces today's "Copy this link"
  window for these buttons.
- The volunteer sign-up page's minor box ("A parent or guardian needs to sign you up") already works this way; it moves
  to the shared button and keeps its own follow-up line ("Send it to your parent or guardian").

**Owner question Q4** (whether the shared button reaches other kinds).

## 3. Words (new or changed)

| Where | Words |
|---|---|
| Item row links | Rename · Add a note / Edit the note · Remove |
| Item box | Item name; Save; Cancel; Saving…; Try again |
| Item saved | ✓ Renamed from [old name] |
| Item problems | Add the item's name · [Name] is already on this list · ▲ Couldn't save: the connection dropped. Your change is still here |
| Bar while open | ◆ Item name not saved / Job name not saved / What they do not saved · Next saves it |
| Item with sign-ups | 3 volunteers signed up to bring it: [names] · Email them the new name · Save and email 3 |
| Item renamed note | ✓ Renamed to [new]. [Names] see the new name on their sign-up and reminder. Nobody was emailed |
| Coordinator, before saving | We'll email [Name] at [email] now |
| Coordinator saved | ✓ [Name] coordinates [Job]. We emailed [email] · Edit |
| Coordinator edit | Edit [Name] · Their name · Their email · A new email changes the invitation. The link we sent to [old] stops working · Save and send / Save · Nobody is emailed |
| Coordinator fixed | ✓ Fixed. We emailed [Name] at [email] / The link sent to [old] no longer works |
| Coordinator send failed | ▲ Saved [email], but the email didn't send. Your changes are kept · Send again |
| Coordinator accepted | [First] accepted, so her name and email come from her own account (their, for no pronoun on file: see build note B6) |
| Job card | Rename · What they do: … · Add / Edit · Job name · What will they do? (optional) |
| Check and save | Job name · Change |
| After saving a job | ✓ Saved [Job] · N shifts, M spots · Open it · Undo · "· just added" on the row |
| Undo refused | Someone signed up for [Job], so it stays. Open it to change it |
| Shift row | Duties: … |
| Add shifts | Duties (optional) · For every shift added here. You can change one shift later with its Edit |
| Paste | The N jobs we'll add · Fix a name in the box above. Numbers, dashes, and empty lines are left out |
| Copy | ✓ Copied · (heard) Sign-up page link copied · Couldn't copy the link · It's selected below. Press and hold it, then choose Copy · Press Ctrl+C to copy it (⌘C on a Mac) · Hide |

All follow docs/brand-voice.md: no exclamation points, Oxford comma, no periods on buttons, labels, or incomplete
lines, "volunteers", "check", "item", "canceled".

## 4. Build notes (for the engineer; nothing built yet)

- **B1 Rename an item:** a new `renameThing(eventId, thingId, name, email: boolean, requestId)` in
  `volunteer-steps-actions.ts`, backed by a security-definer function that checks `can_manage_volunteers`, trims,
  refuses empty and a same-list duplicate (case-insensitive), and keeps the item's id, count, note, and claims. With
  `email`, it emails each person who signed up once (claim before sending, L11) and returns anyone without an address.
  Cases in `supabase/tests/security_test.sql`: anon and a volunteer can't rename; a Coordinator of another job can't;
  a duplicate name is refused; claims survive. Reminders and the volunteer's sign-up page must read the item's name
  at send or view time (check; L8).
- **B2 Rename a job / what they do:** `saveJobText` already exists; split the call so each box saves only its own
  field (L3: one field at a time).
- **B3 Fix a Coordinator:** reuse the idea of `fix_copy_invitation_email` for any not-yet-accepted Coordinator
  invitation on a volunteer event (new function, or widen that one): new email gives new `token` and `email_token`, so
  the old link stops working; a name-only change sends nothing; refused once accepted. Then send as `inviteCoordinatorFor`
  does. Tests: accepted refused; the old token no longer finds the invitation; another event's admin refused.
- **B4 Undo a saved job:** delete the job and shifts only if no sign-up exists (database check, L4), with its own test
  (L4: "every path that gives something back runs the same check").
- **B5 Shift duties in Add shifts:** pass `duties` into each `ShiftSpec`; show `s.duties` on the row.
- **B6 Copy:** one `CopyButton` (in `src/components/copy-link.tsx`): words, the 5 seconds, the live line, the inline
  fallback. `CopyLink`, `CopyLinkButton`, `PublishedCard`'s button, and the sign-up page's minor box use it on volunteer
  events. Gating for other kinds waits on Q4. The accepted-Coordinator line needs the person's name from their profile
  and neutral words ("their name and email come from their own account") unless we know otherwise.
- **B7 Open edits:** each open box registers with `track()` / `setPending` like notes do, so the bar, the step bar, Next,
  and leaving all know (L3).

## 5. Owner questions (with my recommendation)

**Q1. Renaming an item someone already signed up to bring: are they told?**
Recommend: allow the rename, show who signed up right under the box, and **don't email by default**, with an
unchecked "Email them the new name" for when the change is more than a typo. Their sign-up page and reminders show the
new name either way. Why: most renames are typo fixes, and an email about "Casarole" becoming "Casserole" is noise;
a real change ("Casserole" to "Salad") is rare and the checkbox covers it.

**Q2. A Coordinator emailed at the wrong address: what happens to the wrong link?**
Recommend: fixing the address sends a fresh invitation to the right one and **stops the old link at once** (it then
shows "Invitation not found"). That's how copied Coordinators already work. Why: the wrong inbox may belong to someone
real; a working link there would let a stranger join the event team.

**Q3. "Save and add another job": a way back to the one just saved.**
Recommend: the "✓ Saved" note at the top of the next "Add a job" screen, with **Open it** and **Undo**, as drawn (29).
Undo works until someone signs up. The alternative, reopening "Check and save" for the saved job, would mean a second
way to edit shifts that already exist.

**Q4. The shared copy button: other kinds of events too?**
Recommend: **yes, everywhere `CopyLink` and `CopyLinkButton` are used** (band contests, festivals, meetings, My team,
the organization page). It changes no layout or words besides the button's own "✓ Copied" for 5 seconds, it fixes
screen-reader and blocked-copy failures that are bugs, not design, and two behaviors for one button would break L5.
If you'd rather keep other kinds exactly as they are, we gate it to volunteer events now and switch the rest on in
their redesigns.

**Q5 (small). Item rows get a third link ("Rename").** Recommend yes, as drawn: it's where people look right after
adding, and "Rename" already means this on the list heading. The other way, tapping the name itself, can't be seen.

## 6. Mock-ups

`docs/design-reviews/2026-12-08-volunteer-fixes-mockups/`. Phone 390 × 844 (2×) first; `-dark` for the main ones;
`-1440` for the main ones; keyboard screens cover the bottom 300 px of a 390 × 844 page (L40). Whole pages are drawn
full length with the pinned bar at their foot. Made-up people and a made-up event (Maple Street Fall Festival).

| # | File | Shows |
|---|---|---|
| 01 | 01-items-before | Today: a just-added item, only Add a note and Remove |
| 02 | 02-items-after | Every row: Rename · Add a note · Remove |
| 03 | 03-items-rename (+dark, 1440) | Renaming in place: box, Save, Cancel; bar "Item name not saved" |
| 04 | 04-items-rename-keyboard | The same with the keyboard up: box and Save above the bar on the keyboard |
| 05 | 05-items-rename-saving | Saving… |
| 06 | 06-items-renamed (+dark) | Saved: new name, "✓ Renamed from Brownes (1 pan)" |
| 07 | 07-items-rename-failed (+dark) | Couldn't save: red box, Try again, bar says it |
| 08 | 08-items-rename-already-listed | "Casserole (1 pan) is already on this list" |
| 09 | 09-items-signed-up-rename (+dark, 1440) | Published, 3 signed up: names shown, unchecked "Email them the new name" |
| 10 | 10-items-signed-up-renamed | The note after: who sees the new name, nobody emailed |
| 11 | 11-coord-saved-before | Today's note: no address |
| 12 | 12-coord-saved-after (+dark, 1440) | Note shows the address, with Edit |
| 13 | 13-coord-drawer-before | Today's drawer: Remove only |
| 14 | 14-coord-drawer-after | Address under the name, Edit and Remove |
| 15 | 15-coord-edit (+dark, 1440) | Edit Jordan Elis: name and email fixed, "the old link stops working", Save and send |
| 16 | 16-coord-edit-keyboard | The same with the keyboard up |
| 17 | 17-coord-fixed-and-sent (+dark) | Fixed, emailed the right address, old link no longer works |
| 18 | 18-coord-send-failed (+dark) | Saved but the email didn't send: Send again |
| 19 | 19-coord-accepted | Accepted: no Edit, why, Remove stays |
| 20 | 20-invite-old-link | What the wrong address sees (today's page) |
| 21 | 21-job-page-before (+1440) | Today: name fix hidden behind "Add"; no duties on shifts |
| 22 | 22-job-page-after (+dark, 1440) | Rename beside the name; duties on each shift |
| 23 | 23-job-rename (+dark) | Renaming the job in the card |
| 24 | 24-job-rename-keyboard | The same with the keyboard up |
| 25 | 25-job-what-they-do-edit | "What they do" edited in place |
| 26 | 26-check-and-save-before | Today: no Job name row |
| 27 | 27-check-and-save-after (+dark, 1440) | Job name row with Change |
| 28 | 28-save-and-add-another-before | Today: "Saved" with no way back |
| 29 | 29-save-and-add-another-after (+dark, 1440) | Saved note in the drawer with Open it and Undo |
| 30 | 30-saved-job-note-before | Today's note after Save job |
| 31 | 31-saved-job-note-after (+dark) | Open it · Undo, the row says "just added" |
| 32 | 32-add-shifts-duties (+dark, 1440) | Add shifts with Duties (optional) and duties in the preview |
| 33 | 33-add-shifts-duties-keyboard | The same with the keyboard up |
| 34 | 34-paste-before | Today: no preview |
| 35 | 35-paste-after (+dark) | "The 5 jobs we'll add": the typo shows before adding |
| 36 | 36-copy-links-before | Today: the toast at the top, the button mid-page unchanged |
| 37 | 37-copy-links-copied (+dark, 1440) | "✓ Copied" on the button itself |
| 38 | 38-copy-links-blocked (+dark, 1440) | Blocked: the link selected under the button, how to copy it |
| 39 | 39-copy-published-copied (+dark, 1440) | Right after publishing: "✓ Copied" |
| 40 | 40-copy-published-blocked (+dark) | Right after publishing, blocked |

## 7. Self-check (docs/design-lessons.md)

Checked on every screen above, light and dark, 390 and 1440.

- **L1, L26 pass:** one sample event. Items: 4 + 3 + 3 + 2 + 1 = 13 spots, 5 items (draft); live: 4 + 3 + 3 + 2 = 12
  spots, 8 signed up (3 + 2 + 3 + 0). Jobs: 5 of 6 have shifts, 4 + 6 + 4 + 4 + 4 = 22 spots; Ticket tabel 2 × 3 = 6.
  Coordinators: 3 of 6 jobs (Setup crew, Ticket table, Bake sale table).
- **L2 pass:** editing, saving, saved, failed, problem, already signed up, already accepted, sent, send failed, copy done
  and blocked are each drawn.
- **L3 pass:** every open box is named in the bar and saved by Next; failed keeps the typing and marks the box.
- **L4 planned:** rename duplicate, Coordinator fix after acceptance, and Undo after a sign-up are database rules with
  tests (B1, B3, B4).
- **L5 pass, with one watch:** Rename for names, Edit for multi-box things. "Edit" now appears for a shift, a
  Coordinator, and the note ("Edit the note"); each sits on its own line with a spoken name. Panel to weigh.
- **L6, L27 pass:** dark screens checked; the empty "Like juice boxes" box reads empty; the tinted row stays readable.
- **L7 pass:** nothing that still works is faded.
- **L8 to check in build:** "see the new name on their sign-up and reminder" depends on reminders reading the name at
  send time (B1). "Comes from her own account" depends on the profile (B6).
- **L9 pass:** amber only for "not saved"; waiting on email is neutral.
- **L10 pass:** Undo refused says why and offers Open it; the old link's page names what to do.
- **L11 pass:** the item email lists everyone before sending and is off by default; the Coordinator fix names the
  address before sending and says the old link stops.
- **L12 pass:** every link and button is 44 px; status in words (✓, ▲, ◆ plus words).
- **L13 pass:** while a box is open its Save is the one filled button and Next is an outline; Remove stays apart.
- **L14 pass:** no emoji (✓ ▲ ◆ are the app's existing text marks).
- **L15, L18 pass:** same step layout; the boxes save by their own Save like the note and list name already do (the
  step's other parts still save themselves).
- **L21, L40 pass in the mock-ups:** with a 300 px cover, the box, its label, and Save sit above the bar on the
  keyboard (04, 16, 24, 33). Real Android and iPhone checks after build.
- **L22 pass:** problems show on Save, not while typing.
- **L29 pass, with one watch:** a failed save shows in the box and in the bar, as L3 requires; the bar has no second
  Try again.
- **L33 pass:** "Saving…" is aria-disabled, focusable; no reasons hidden inside controls.
- **L37 pass:** act-on lines are at most two lines at 390 px, except the item-renamed note (three lines at 390, read
  once and dismissible). Panel to weigh shortening it to "✓ Renamed to Casserole (1 pan). Nobody was emailed".
- **L38 pass:** totals say "spots".
- **L16, L19, L20, L28, L31, L32, L34, L35, L36, L39:** not touched by this change.
- **Not checked yet:** `npm run lint` (no app code changed; the mock-up route is not committed).
