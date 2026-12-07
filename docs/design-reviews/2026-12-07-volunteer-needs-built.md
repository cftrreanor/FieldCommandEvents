# Built-page check: "What do you need help with?", the Jobs and Items cards, and the part 2 fixes

Date: 2026-12-07. Build commits 6e0376e2 (part 2 fixes), afc33903, be310500, and d4155a9e (the new feature).
Panel: Usability consultant, Software Engineer, UX Designer, and UX Content Manager.
Screenshots: `2026-12-07-volunteer-needs-built/` and `2026-12-06-volunteer-setup-built-3/`.

## Verdict
Build after fixes. A teacher lunch can be set up and published on a phone without one shift word. The live confirm is
honest and hard to trigger by accident. The database side holds:
- the checkboxes change only through `set_volunteer_needs`
- the cancel is all or nothing and compared with the list on screen
- emails are stored and retried
- hidden and closed parts are refused on every sign-up path
- other event types are untouched

The part 2 fixes are done, with no "fix not done" from the Engineer.

## Owner decisions needed
1. **Past and checked-in shifts (Engineer, 3 on event day).** Unchecking jobs on a live event deletes shifts that
   already happened, including people checked in, and emails them "canceled". Recommendation: cancel and email only
   shifts that haven't started and aren't checked in. The confirm says "12 shifts already happened and stay on the
   record".
2. **First names on the public item list (UX, consultant).** "Coming: Riley, Jordan" isn't in mock 21. It's the
   existing bring list, which has hidden the names of volunteers under 18 since 2026-11-10 (positioning row 16).
   Recommendation: keep it as it is.
3. **The builder's choices marked "To confirm" (decisions rows 37–42).**

## Severity 3
- **Volunteers with no email are canceled silently (Engineer).** The confirm says "2 people have no email. You'll need
  to tell them yourself" and names them.
- **The sign-up page's main button looks switched off (consultant, UX).** "Review and confirm" is gray, like "Save and
  add another person". Make it the full-width filled button, and turn the second into a quiet link. If it waits for a
  pick, say "Pick an item first". This is older than the feature (fix-59).
- **The sign-up page lost the event's hours (Content).** "Fri, May 7, 2027 · 11:00 AM – 1:00 PM CDT".
- **A closed items-only page offers "See the shifts" (UX, Content, consultant).** Name it after what's in it ("See the
  items to bring", "See the shifts and items"), or remove it as the mock did. The same goes for the "date picked" state
  on `e/[slug]/page.tsx`.
- **The cancel confirmation is buried (UX, Content, consultant).** "Item sign-ups canceled. We're emailing 9 people"
  goes at the top of the page and stays until dismissed. Typed but unsaved settings must survive the drawer.

## Severity 2
- **Emails can wait a day (Engineer).** Loop the claim until none are left, use a shorter pause, and send from a route
  with a longer `maxDuration`.
- **Print sheet:** at most 5 blank lines per item, then "+ 55 more spots" (Engineer). Keep only "Only the event's team
  sees this list. Please shred it after the event" (Content).
- **Event page (UX, consultant):**
  - bring back the "Sign-up open" / "Sign-up closed" tag
  - "Close sign-up" goes back to the quiet link color, spaced apart, and is hidden when everything is closed
  - "Open the event page" becomes "Manage this event"
  - on event day, move the Event day card to the top
- **One settings form (consultant, Content):** "Runs more than one day" and "Place" on both forms. "Changes to these
  boxes save right away". Restore the date-change email note, and rename the third tab "Emails and reminders".
- **Copied events:**
  - Details shows "Copied from <event>. Every shift moved to <date>" (UX, Content)
  - the bar on Publish says "Copied: check 4 steps", with the list in the card only (Content, consultant)
- **Can't-publish screens (consultant).** The bar's filled button is "Change your package" or "Email Pat Rivera". The
  other event is a link in the card.
- **Change emails (Content):**
  - items heading "Your item sign-up for Teacher Lunch is canceled", body "The organizer closed item sign-up, so you
    don't need to bring what you picked. The event is still on."
  - shifts heading "Your shifts for Field Day are canceled", body "The organizer stopped taking volunteers for shifts.
    The event is still on."
  - Coordinator: "You can still see {jobs}, but you can't change them." and "These jobs are hidden" for several jobs
  - show the email in a screenshot
- **"Added 3 jobs to Jobs and shifts" (Content).** It went back to the long form on the Items page.
- **Leftover words (Content):**
  - "things" becomes "items" (jobs-step.tsx and dashboard actions.ts)
  - "Duplicate event", "Duplicated" becomes "Copy event", "Copied"

## Severity 0–1
- The quick-uncheck stale path opens the confirm, and the database says "The sign-up list changed. Check it before
  you continue".
- `/my` hides switch options in a closed part.
- The confirm and the success note count the same way.
- Drop or guard the old `register_volunteer`.
- The org page says "sign-up closed", not "full".
- Lock order in the two sign-up paths.
- The step list: "Done" everywhere, and "Optional · 1 of 9 jobs" on Coordinators.
- "Volunteers can pick an item right away".
- "Nobody is emailed" on the copy Publish.
- A link's site is shown once when the text already is the site.
- "Name this list" on an unnamed group.
- The ⓘ stays on the line with its sentence.
- "Save note" is filled while a note is open.
- Items-only Coordinators goes to Details.
- "Not added yet. Press Add or Next to keep it".
- Retake the fix-pair shots that show the QA preview ("Ticked", "Add another list").
