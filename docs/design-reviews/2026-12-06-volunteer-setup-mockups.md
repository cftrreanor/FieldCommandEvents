# Design review: volunteer event setup (mock-ups, round 1)

- **Date:** 2026-12-06
- **Level:** Mock-up panel: UX, UI, Content, Software Engineer, and the usability consultant
- **Material:**
  - Screenshots: `docs/design-reviews/2026-12-06-volunteer-setup-mockups/` (28 states)
  - Spec: `docs/design-specs/2026-12-06-volunteer-setup.md`
  - Owner decisions: `docs/design-decisions/2026-12-06-volunteer-event.md` (rows 1–5)
- **Consultant's verdict:** build after fixes. The first change: show plan limits on step 1 and when copying an event, so nobody builds a 44-shift event they can't publish.
- This is an AI review, not testing with real people. Before launch, have two or three organizers set up an event on a phone.

## What's working well (all reviewers)
- **The job list:** every job with its status in words, plus the Needs work filter. It scales to 12 jobs and 44 shifts.
- **Shortcuts:** pasting a list of jobs, and "Add 3 shifts" with a live preview.
- **Safe changes:** delete, unsaved changes, two people editing, and reorder with Undo are all handled inside the drawer.
- **Honest publishing:** a blocked event gets one next action, and "almost ready" says you can publish now.
- **Phone basics:**
  - 44 px targets
  - the box being typed in stays above the keyboard
  - one calm look across every step and drawer
  - dark mode contrast passes
- **Already true in the database (Engineer):** the floor on spots, no deleting what has sign-ups, the publish rules, the copy rules, and the package messages.

## Findings
The number after each title is how many reviewers raised it.

### Severity 4
**1. A draft with no date can't be saved, and shifts need a day (Engineer)**
- **What's wrong:**
  - The database requires an event's dates, times, and place.
  - Shifts are stored as real dates and times, so "8:00–10:00 AM" can't be saved without a day.
  - Making dates optional touches access rules (a co-host of one event would lose their draft), data clean-up, copying, and about 470 places in the code.
  - Two-day events also need a Day box for shifts, and a way to say the event runs more than one day.
- **Fix (owner):** either make undated drafts work, which is a large change (about a week), or save a draft once it has a **name and a date**, with times and place able to wait (a small change).

### Severity 3
**2. Plan limits show up only at the last step (UX, consultant, Content: 3)**
- **Fix:** show one line on step 1 and in the copy drawer:
  - For the Account Host: "Spring Book Fair Night is published until Mar 13. You can publish this one after that, or change your plan."
  - For a co-host: "… Dana Whitfield, your Account Host, can change it before you publish." with an [Email Dana Whitfield] button.
  - Steps the plan doesn't include show that in the step bar, instead of opening on a dead-end page.

**3. Typed jobs or things can be left behind by Next (UX, UI, consultant: 3)**
- **Fix (owner):** either Next adds what's typed, showing "Added 8 jobs · Undo", or Next asks first. While text is waiting, "Add 8 jobs" becomes the filled button.

**4. The email promises contradict each other (Content, UX, consultant, Engineer: 4)**
- **What's true:** a newly invited Coordinator is emailed right away. Copied Coordinators are held until publish, and the host ticks who gets an invitation.
- **Fix:**
  - The Coordinator drawer says "We'll email Lena Ortiz now" and "Volunteers see your Coordinator's name and phone number."
  - Publish lists who gets an email, with the tick list for a copy.
  - "Nobody is emailed" appears only when it's true.
  - Every line is built from data.

**5. Offline doesn't say where changes are (consultant, UX, Content, UI: 4)**
- **What's true:** the app has no offline queue, so closing the page loses the change.
- **Fix:** "◆ Offline · Your changes are on this page only. Keep it open and they save when you're back online". The row shows "5 volunteers (was 4) · not saved yet".

**6. "Someone else changed this shift" has no data behind it (Engineer)**
- **Fix:** add a version number, the time, and who changed each shift. A trigger ignores sign-up counts. Show the current values, and don't promise the previous one. Use plain wording:
  - "Maria Lopez changed this shift first. It now needs 3 volunteers. Your edits are still here."
  - Buttons: "Use Maria's change" and "Save my change", with equal weight.

**7. Three actions the mock-ups rely on don't exist (Engineer)**
- **What's wrong:**
  - The existing "Add shifts" action replaces a job's shifts instead of adding to them.
  - Nothing reorders jobs.
  - Nothing creates many jobs at once.
- **Fix:**
  - New actions that add shifts (allowing shifts past midnight), reorder jobs, and add jobs in bulk (up to 50).
  - One limit for spots (500).

**8. Changing a shift on a published event emails volunteers (Engineer)**
- **What's wrong:** saving as you type must stay for drafts only.
- **Fix:** a published event's Edit shift has a Save button that says "12 volunteers get an updated invite when you save". Delete states use real counts, including "Can't delete: 4 people signed up".

### Severity 2
9. **Next has no single rule (consultant, UI, Content, UX: 4).**
   - Next always goes to the next step, as "Next: Things to bring →" at every width.
   - Inside a job that needs work, show "Next job that needs work: Setup crew →".
   - On a job with no shifts, "+ Add shifts" is the filled button.
10. **Publish's button falls below the first screen (UX, UI, consultant: 3).**
    - Pin the publish button in the bar.
    - Draw "On a day you pick" with a date and time.
    - Use "Publish event" when sign-up opens later.
11. **Copying an event (Engineer, Content, UX, consultant).**
    - The drawer needs a "New first day" box. It is hidden from a co-host of one event, and a double tap is safe.
    - Use "Copy" everywhere: "Copy one of your events" and "Copy event".
    - The job row reads "Instructions need the new date", and the step bar reads "Copied from Winter Carnival. Check Things to bring and Coordinators".
    - "Is Colin still coordinating?"
12. **The Place box turns red before anything is wrong (UI, UX, consultant: 3).** Show "◆ Needed before you publish" after leaving it empty, in amber.
13. **Same thing, same word (Content, consultant, UX: 3).**
    - "Spots" for totals, and "Volunteers per shift" on both shift drawers.
    - "Start time / End time".
    - One word for plan or package: an owner decision.
    - "one-time event pass".
14. **Long boxes on Publish and the plan limit (UI, Content, UX: 3).**
    - "3 jobs need a shift / They stay off the sign-up page until they have one. You can publish now."
    - "Spring Book Fair Night is using your one published event / Your plan publishes one volunteer event at a time. Publish this one after it ends, or upgrade." The rest goes behind the ⓘ.
15. **Big events mean repeat work (UX, consultant: 2).**
    - "Use these shifts for other jobs too"
    - "Also coordinates: ☐ Setup crew ☐ Cleanup crew"
    - "Move to top"
    - Keep the Needs work filter on when going back.
16. **The selected filter is hard to see, especially in dark mode (UI, consultant: 2).** Use a solid fill plus ✓, and the same for "Each shift lasts".
17. **The Coordinator drawer starts with a person picked (consultant).** Start with nothing picked.
18. **Small links and screen-reader names (UI, consultant).**
    - Make "Add Coordinator" a real button.
    - Give "Preview the sign-up page" its own 44 px row.
    - Name the buttons "Add a Coordinator for Check-in table".
19. **The step header is tall on steps 3 and 4 (UI).** One line: "◆ Needs work: Jobs and shifts". Make the step bar tappable, and draw "See all steps" open (UX).
20. **Things to bring (Content, UI).**
    - A one-line explanation.
    - "How many needed" once.
    - The Add box at the top.
    - A navy focus ring.
21. **Coordinators wording (Content).** "1 of 9 jobs has a Coordinator" and "Save Coordinator".
22. **Package and roles (Engineer).**
    - Draw "Your team is full".
    - A co-host of one event can't publish today: fix its message.
    - Say who can delete a draft.
    - A co-host of one event sees only the event's own team.
23. **Saving from step 1 (Engineer).**
    - Create the draft once, and don't make a link from "Fi".
    - Abandoned name-only drafts need cleaning up.
24. **Phones (Engineer).** Test the real keyboard on iPhone and Android. Drawers need a focus trap, and Back closes them.
25. **Publish-blocked names only one problem (Content).** "Then add one job with a shift. Everything else can wait." Add a link to each.

### Severity 1
- The bar's position on short pages, one page width at 1440, 14 px status words, and the 820 wrap.
- The step bar shows ✓ and ◆, not color alone. Copied steps stay dashed.
- Dark mode's disabled arrows. Pill shapes on step 1.
- Published: say "share" once, and use "Share options". Remove the "next piece of the redesign" note. Take the product name from the brand file.
- "Until then, people can see the shifts but can't sign up". "Your sign-up page". No pronouns for Colin.
- Use "Next:" everywhere. Step 1's button names the step "Jobs and shifts". Use "Add a Coordinator".
- Pasted job list: drop the repeat line.
- Draw a plain save failure: "Couldn't save. Your changes are still here. Try again".

## Screenshots opened
- **UI Designer and consultant:** every shot except `today-*`.
- **Content:** every state at 390 and 1440, plus dark.
- **UX:** most states at 390, and about half at 1440.
- **Engineer:** code and database only.

## Owner decisions
See `docs/design-decisions/2026-12-06-volunteer-event.md`.
