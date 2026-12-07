# Design review: shared phone patterns for every kind of event (mock-ups)

- **Date:** 2026-12-06
- **Level:** Full panel (PM, PO, UX, UI, Content, Marketing, Software Engineer, usability consultant)
- **Material:** mock-ups at `src/app/qa/mobile-foundation/` (throwaway). Screenshots in
  `docs/design-reviews/2026-12-06-mobile-foundation-mockups/`: screens 01–20 at 390, 820, and 1440, plus dark mode. The keyboard-open shots (12, 13) were made by shrinking the window to 390 × 500.
- **Spec under review:** `docs/design-specs/2026-12-06-mobile-foundation.md`
- **Consultant's verdict:** build after fixes. Their one change: "Needs work" should list only what the organizer can act on now, every row should say why with "◆ reason", and open spots should be a separate count.

## What's working well (most reviewers)
- **Layout:** nothing scrolls sideways at 390. Rows wrap, and the filter is two equal buttons.
- **The overview list:** one shape for draft, published, opening later, closed, and "nothing needs work".
- **Tap targets:** everything is 44 px or more. Typing in a −/+ box opens the number pad.
- **The edit drawer:**
  - It comes up from the bottom on phones and from the side on larger screens.
  - Save and Cancel stay pinned at its foot.
  - The row being edited stays visible.
  - The failed-save state is the best-built state in the set.
- **Keyboard-open shots:** the field and its help stay visible above the keyboard.
- **Check-in desk:** the count, then one big "Check in volunteers" button, then "Need help now", all on the first screen.
- **Status:** never shown by color alone. Dark mode reads well on phones.
- **Promises match the app:** the "can't go below sign-ups" floor, the time-change email, and pickers working inside a drawer are all real (Engineer).

## Findings by severity
The number after each title is how many reviewers raised it.

### Severity 3: blocks until the owner decides

**F1. "Needs work" has no rule, and published rows don't say why (8 of 8)**
- **What's wrong:**
  - After publishing, rows in "Needs work · 8" carry no marker. "9 of 16 filled" looks the same as a full job.
  - Before sign-up opens, every job is listed, so the filter cries wolf.
  - The empty-shift state is worded five ways.
- **Fix (consultant, UX, PO):** "Needs work" lists only what the organizer must fix:
  - a job with no shift
  - a thing to bring with no one bringing it
  - (owner's call) a job with no Coordinator

  After publishing, add a separate view, "Open spots · N", with the soonest shift first. Every row gets a reason line: "◆ Needs a shift", "◆ 1 shift with no one yet", "◆ 7 spots open". Unfilled spots don't count before sign-up opens or after it closes. Use one phrase per state.

**F2. On the first phone screen, the main button is in the bottom bar, not the top half (6: UI, PO, UX, consultant, PM, Content)**
- **What's wrong:** "Event name" sits on the halfway line. "Next up" sits in the bar pinned to the bottom.
- **Fix:**
  - On step 1, drop "← My events", shorten the intro to "Boxes marked * are required", and move "Start from one of your events" below the name. That puts the name at about y 330.
  - **Owner:** does the pinned bottom bar count as "main button in the top half"?

**F3. The main button turns into an outline button whenever the step isn't ready (UI)**
- **What's wrong:** On most real screens the eye lands on the filter first, and filled versus outlined is the only "not ready" signal.
- **Fix:** Keep the main button always filled, and put "not ready" in the status text ("◆ 3 jobs need a shift"). Make the selected filter quieter.

**F4. The Coordinator page buries the person who hasn't come (6)**
- **What's wrong:** Arrived people get a green ✓. The missing person gets plain gray text.
- **Fix:**
  - List people not here first: "◆ Not here yet · shift started 7:00 PM", with Call and Text.
  - Show every shift that's on now. Add a "No shift right now · Next: 9:00 PM" state.
  - Label a child's button "Call parent".
  - **Owner:** may a Coordinator tap "Mark as here" (with Undo)? Or should the page say "Ask the volunteer desk to check them in"?

**F5. The job switcher on the Coordinator page doesn't show which job you're on (UI)**
- **What's wrong:** In the bottom bar, the labels are 11 px and no label marks the current job. "Today · Today" appears twice (4 reviewers).
- **Fix:** Mark the current job (filled pill, `aria-current`), make labels at least 13 px, and show the "Today" label once. Past 3 jobs, use a "Your jobs" list.

**F6. Event-day pages give no sign they're up to date (PO, Engineer)**
- **Fix:**
  - Show "Updated 8:45 PM", or "No signal · showing 8:41 PM", using the app's existing auto-refresh.
  - Work out "now" in the event's time zone.
  - Add these states: "Everyone is checked in", "No shifts need help right now", and loading.

**F7. Saving a draft from just a name needs a database change (Engineer, PO)**
- **What's wrong:** Today every event must have dates, times, and an address. The step-1 mock-up also leaves out the real form's start and end times.
- **Fix:**
  - Drafts may have no date, times, or place. Publishing requires them (with a security test).
  - Create the draft's ID once, so a second save doesn't make a second draft.
  - Event-day and privacy windows ignore drafts with no date.
  - Design the Place error with the keyboard open.

**F8. On a real phone, the keyboard can cover the drawer's buttons (Engineer)**
- **What's wrong:** Shrinking the browser window doesn't copy how iPhone Safari and Android Chrome lay the keyboard over the page.
- **Fix:**
  - Move the drawer up by the keyboard's height.
  - Stop the page behind the drawer from scrolling.
  - Test 06 and 13 on a real iPhone and a real Android phone before sign-off.

**F9. Drawers can still lose typed changes (Engineer, PO, UX, UI, consultant)**
- **What's wrong:**
  - Pressing back twice leaves the page.
  - Close leaves a dead back step behind.
  - Cancel discards changes without asking.
  - The unsaved prompt has no Save button.
- **Fix:**
  - Restore the back step when the drawer asks about unsaved changes. Remove it when the drawer closes another way.
  - Cancel asks first.
  - The unsaved prompt reads "◆ Save your changes to this shift?" with [Save shift] [Keep editing] [Discard changes].
  - Warn before leaving the page.

**F10. Every failed save says "Check your connection" (Engineer)**
- **Fix:** Tell the reasons apart:
  - "3 people have signed up since you opened this, so it can't go lower than 3"
  - "Someone else changed this shift"
  - "This shift was deleted"

  Keep typed changes on the phone so they survive a reload.

**F11. A Coordinator loses phone numbers at midnight in the middle of a late shift (Engineer)**
- **What's wrong:** "Event day" is counted by calendar date, so an 11 PM–1 AM shift loses its Call buttons at 12:01.
- **Fix:**
  - Event day runs from the first shift's start to the last shift's end (a privacy-rule change with a security test).
  - Add a Day choice on multi-day events.
  - Show "Ends 1:00 AM (next day)".

**F12. The privacy line on the Coordinator page was made up and doesn't match the rules (Marketing)**
- **Fix:** Use the app's existing line (`PHONE_SEEN_BY`): "Only the people running this event see it. Helpers on the day see it only on event day." Never write new privacy sentences.

### Severity 2
- **F13. The card's buttons should follow the sign-up state (5):**
  - Open: "Copy link"
  - Opens later: "Open sign-up now"
  - Closed: "Open sign-up again"

  "Close sign-up" confirms inside the same drawer ("Close sign-up? Everyone already signed up keeps their spot." [Keep it open] [Close sign-up]), never in a window on top. Check-in and badges come out of the share drawer and go on the page near event day (4). "Sign-up closed" and "Opens Mon, Jan 4" get solid labels.
- **F14. Moving on while a save is failing (Engineer, UX, consultant):**
  - Use one save status for the page.
  - Next asks first: "1 change isn't saved. Retry or leave without it".
  - Show "Saves as you go" until something is saved.
- **F15. The filter and the open job aren't kept in the page address:** coming back resets the list (Engineer, UX, PO). "← Jobs" keeps the filter and the scroll position.
- **F16. The open-job highlight comes and goes (UI, consultant, Engineer):** mark the open job only when the detail sits beside the list (1024 px and up), and always then, with a 4 px navy bar.
- **F17. The bottom bar floats on short pages and sits inside the form card on wide screens (UI):** on short pages it sits flush under the content. On wide screens it goes outside the card. Replace the shadow strip with a 1 px line.
- **F18. Drawer details:**
  - Put the time-change note under the times: "Anyone signed up gets an email if you change the time" (5).
  - Use "Duties (optional)".
  - Typed numbers below the floor get an error when you leave the box: "6 already signed up, so it can't go lower than 6".
  - End time is checked against the start as typed.
- **F19. Things to bring:** list them under their own heading. In the stepper, the item name is the label, with the hint "How many needed".
- **F20. Desk "Need help now":**
  - Rows open the shift (with "Add a walk-up" and "Message volunteers").
  - Count no-shows: "2 open, 1 not here".
  - Drop shifts ending within 30 minutes.
  - Show one "Check in volunteers" button, not two.
- **F21. Phone wording drops the reason:** "Not saved yet · Add a name to save", "Draft saved · only your team sees it", "Next up: Jobs and shifts" (5).
- **F22. "More options" and "Time zone" don't look tappable:** add a chevron and a ▾.
- **F23. Dark-mode side drawer:** use a 50% black backdrop and a 1 px edge.
- **F24. Missing states to draw:**
  - the check-in list itself
  - the Close-sign-up confirm
  - zero jobs
  - loading
  - after the event
  - keyboard open on Place and on Duties
  - a real QR code instead of the fake one
- **F25. Wording:**
  - "Checked in" (not "Arrived" or "here")
  - "Volunteers see changes on the sign-up page as soon as you save"
  - "Saved" as the one status word
  - "Jobs and shifts" everywhere

### Severity 1
- The web address wraps mid-word ("voluntee/r"): break only at "/".
- The disabled "−" is too faint in light mode.
- The job page has three back links: keep one.
- Widen the 1440 list column to 360 px.
- "16 · Needs work · 0": open on All with "✓ Every job is full".
- Step 1 names the kind: "Volunteer event details".
- Success measures (PM):
  - drafts started on a phone and published within 7 days
  - taps from Needs work to a filled shift
  - check-in taps per volunteer

## Past decisions this would change
- **2026-11-02, "peek, don't wrap":** becomes "wrap, never scroll sideways" (owner standard, 2026-12-06).
- **2026-10-30, what the job bar holds:** becomes the short pinned bar (status plus one main button).
- **DESIGN.md status card:** becomes the compact published card.
- **Setup pattern rule 19:** saving starts at step 1.

## Owner decisions
_To be filled in from the owner's answers: see `docs/design-decisions/2026-12-06-mobile-foundation.md`._
