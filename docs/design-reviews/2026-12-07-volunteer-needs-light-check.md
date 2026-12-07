# Light check: "What do you need help with?" round 2

Date: 2026-12-07. Reviewers: the Usability consultant, Software Engineer, and UX Content Manager.

## Verdict
The redraw works. With two checkboxes, the question can't trigger the cancel drawer by accident. The live drawer is short
and honest, and every person is emailed. The consultant and the Content Manager found nothing above severity 2.
The Engineer found three gaps in the database notes. All three are build-note fixes, not design changes.

## Severity 3–4 (Engineer, build notes)
1. **The migration would fail (4).** The "at least one box" check must apply only to volunteer events. A published
   volunteer event with neither part is backfilled as jobs and shifts. Add a test that a published band contest still saves.
2. **A direct update could skip the confirm (3).** Grant insert only on `uses_shifts` and `uses_items`. Every change to an
   existing event goes through `set_volunteer_needs`. Test that a direct update on an event with sign-ups is refused.
3. **A sign-up mid-switch could be canceled silently (3).**
   - Build the email rows from `delete … returning`.
   - Compare the ids the organizer saw, and roll back if they differ.
   - The public sign-up takes a share lock and refuses a hidden or closed part.
   - Test that a mid-switch sign-up is refused or emailed.

## Severity 2
- **Closed-part state (consultant, Engineer).** Draw it: "Item sign-up is closed. Parents can't pick an item" and
  "Reopen item sign-up" on the Items card, a closed note on the parent page, and one host-only function with tests.
- **After confirming (consultant).** Close the drawer, uncheck the box, and show "Item sign-ups canceled. We're emailing 9
  people". The drawer acts right away, not on Save.
- **Stale list (consultant, Content).** Put the new person first with a "New" tag. "Someone just signed up. The list
  below is updated. Check it before you continue".
- **Item counts (consultant).** "9 items · 17 of 25 spots filled".
- **"Tick" becomes "Check" (Content).** US spelling "canceled", including the two existing "Tick at least" strings in src.
- **Engineer notes:**
  - "Live" means the event has sign-ups, not that it's published.
  - Copy `room_schedule_emails` fully (sending, claimed_at, tries, and the cron sweep).
  - Keep the daily "dropped" summary quiet during a bulk cancel.
  - Inline `station_in_use()`, use it for public and aggregate reads only, and let hosts still edit hidden jobs.

## Severity 0–1
- "Hide items and cancel 14 sign-ups?" and "See the list" / "Hide the list"
- "Show them again" (not "Bring them back")
- "Now · Done"
- One idea per bullet, with no final period
- Screen 13 matches 19
- "Add another group of items"
- "Like juice boxes"
- "Keep jobs" / "Hide jobs"
- Print sheet:
  - columns
  - "Bringing"
  - "Dropped off"
  - blank lines for open spots
  - no Feedback tab or "Send feedback" link
- Partly filled items marked "Needs 3 more"
- Single `create_volunteer_draft` signature
- Copies carry both boxes and hidden work
- Coordinator emails when a job is hidden
- B4 and B6–B8 renamed to the two columns
- Two more privacy tests on "See who's bringing what"

## The designer's two questions
All three reviewers agree with the designer:
1. **No separate close switch on the Items card for now.** Once a part is closed, the card shows it and offers reopen.
2. **Cell phone optional on items-only events.** `volunteers.phone` is already nullable. Reminders skip blank numbers.
