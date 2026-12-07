# Mock-up panel: "What do you need help with?" and the Jobs and Items cards

Date: 2026-12-07. Mock-ups: `2026-12-07-volunteer-needs-mockups/` (21 screens, drawn in a separate copy of the branch).
Panel: UX Designer, UI Designer, UX Content Manager, Software Engineer, and the Usability consultant.

## Verdict
Build after fixes. The idea holds up: ask once, show only the steps that fit, and set work aside instead of deleting it. The
items-only path (Details, Items to bring, and Publish) is short and clear. The risk is in changing the answer on a live
event.

## The two open questions
All five reviewers agree:
- **(a)** A fresh event starts with nothing picked. A copy keeps the copied answer.
- **(b)** Switching a live event away from a part people signed up for cancels those sign-ups and emails each person,
  with these safeguards:
  - no per-person untick, so nobody is cancelled silently (all five)
  - a stored email list, built like room_schedule_emails, so a crash or double tap can't double-send or skip anyone (Engineer)
  - a check that the list the organizer saw is still the list (Engineer)
  - a lock on the event row, and switching to the answer it already has does nothing (Engineer)
  - the consultant adds a gentler choice in the same drawer: "Close item sign-up instead"

## Severity 3
1. **Picking a radio opens a destructive drawer (consultant).** Arrow keys select radios as they move, so a keyboard user
   can open "cancel sign-ups" by accident (WCAG 3.2.2). Fix: once jobs or items exist, show "Items to bring · Change".
   "Change" opens one drawer with the choices and what each does, and only its confirm applies anything.
2. **The live switch drawer (UX, Content, UI, Engineer).** It's too long for a phone, the untick is silent, and the counts
   are mixed. Fix:
   - Title: "Switch to people only and cancel 14 item sign-ups?"
   - Line: "9 people signed up to bring 14 items. Their sign-ups are cancelled, and switching back doesn't restore them."
   - "See who" opens the list in place. Buttons stay pinned.
   - Red button: "Cancel sign-ups and email 9 people".
   - "Close item sign-up instead" goes in the same drawer.
   - "You can't undo this" sits beside the red button.
3. **Emails aren't stored (Engineer).** Add `signup_change_emails` (unique key, copied names, status), written in the
   same transaction as the cancel, with grants and security tests.
4. **The list can change while the drawer is open (Engineer).** Pass the count the organizer saw, refuse with "Someone
   just signed up. Look at the list again", and reload.
5. **Set-aside parts can leak (Engineer).** `signup_kind` is used in 29 places. One helper, `station_in_use()`, goes in
   every read: setup facts, totals, check-in, roster, "Needs people", the daily summary, copy, invitations, and reminders.
   Add a security test per public read.
6. **"Remove" next to a faint "Add a note", with no undo (UI 3, consultant 2).** Use 44 px targets at opposite ends of the
   row, navy links, and "Removed Rolls (dozen) · Undo".

## Severity 2
- **Step order (consultant).** Coordinators belong with jobs: Details, Jobs and shifts, Coordinators, Items to bring, Publish.
- **Fitting the first screen (UI).** All three choices must fit above the bar at 390. Use one-line cards on phones, and
  put "Copy one of your events" at the top of the page, so it stays put once a name is typed (consultant).
- **Choice label (Content).** "Items brought" becomes "Items to bring". "People to work shifts" becomes "People to work
  jobs and shifts".
- **"Set aside" (Content).** Use "saved, but hidden" ("Your 9 jobs are hidden, not deleted").
- **Coordinator line in 14 (UX, Content).** Show it only when it matters: "Colin Reyes keeps access as Coordinator for
  Relay races". The Engineer asks for one rule for a set-aside job's Coordinator. The safest is read-only, with "This
  job is set aside".
- **Radio state (UX).** The answer doesn't change until confirmed, and closing the drawer puts it back. Undo is for drafts only.
- **Set-aside home (UX).** One quiet line on the event page: "9 jobs are hidden. Bring them back".
- **Item counts (Content, consultant, UI).** Use one unit. "17 of 25 signed up to bring", then "4 items still need
  someone". Card buttons say what they do: "Edit jobs and shifts" and "Edit items to bring".
- **Items day of (UX, consultant).** Add "See who's bringing what", with a print option, on the Items card.
- **Links to share (UX).** "Sign-up page" with "Parents pick a shift or an item", "Parents pick a shift", or "Parents pick
  an item to bring".
- **One filled button (UI, consultant).** On 08 and 10 the pinned bar holds the one filled button, not a second copy in
  the card. In dark mode Next must not look disabled.
- **Links in notes (UI, consultant).** Show the site name once, as "Recipe (allrecipes.com)", with no mid-word break.
- **Covered items in dark mode (UI).** Keep names at 4.5:1 contrast and dim only the checkbox.
- **Backfill (Engineer).** Count only jobs with a shift, run it as a report first, and change no published page.
- **Draft rules and races (Engineer).** Add tests for a host of another event, re-emptying an answer, and two hosts
  switching at once.

## Severity 1
- Before an answer is picked, the step bar shows "Step 1: Details" with no count.
- The error gets an icon and focus.
- "Needs work" shows only after the organizer has visited the step.
- Remove the repeats on 10 and 11.
- "Open the event page" becomes "See the public event page".
- On the parent page:
  - hide "Sign in"
  - mark Cell phone "(optional)"
  - use "You must be 18 or older to sign up"
- Email footer: "Keep this link private. Anyone who has it can change your sign-ups."
- Reserve space so the form doesn't jump.
- Drawer focus and Escape basics.

## Not in scope
The consultant suggests parents choose how many they'll bring (a −/+ on each item). Today each sign-up brings one, and
screen 17's "× 2" was drawn in error. This is a separate feature for later, if the owner wants it.
