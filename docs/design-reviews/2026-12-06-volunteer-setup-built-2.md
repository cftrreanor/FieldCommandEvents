# Built-page check: volunteer setup, part 2 and the part 1 fixes

Date: 2026-12-07. Build commit 316c70e9 on claude/mobile-redesign.
Panel: Usability consultant, Software Engineer, UX Designer, and UX Content Manager.
Screenshots: `2026-12-06-volunteer-setup-built-2/`.

## Verdict
Part 2 matches the approved mock-ups closely, and the part 1 fixes that were sampled are done. Publishing is clear and safe,
and the link helper turns only https:// addresses into links. Four findings block release, and every reviewer recommends
building after fixes.

## Blocking (severity 3–4)
1. **Invited Coordinators vanish (Engineer, 4).** Part 2 added `invitations.invitee_name` but only granted insert on it. The
   page's read is refused and the error is ignored, so invited-but-not-joined Coordinators disappear from Coordinators, from
   the Publish counts, and from the copy ticks. Confirmed on the local database (`has_column_privilege` = false).
   Fix: grant select on the column, add a security test, and log the loader's error.
2. **Sign-up opening time is ignored outside the database (Engineer, 3).** Pages, badges, the published screen, and the
   calendar reminder decide "open" from the day alone. Parents can fill in the form and then get refused. Fix: use the
   full date and time everywhere, show "Opens Mon, Apr 19 at 7:00 PM Central Time", and add a test that the page agrees
   with the database.
3. **A typed note is lost while the bar says "Saved" (consultant, 3).** Notes, list names, and renames save only on their
   own button. Next, See all steps, or leaving the page throws them away. Fix: Next saves open notes, like un-added
   things, and the bar never says "Saved" while one is open.
4. **Things to bring on a published event is a dead end (UX 3, consultant 2).** There's no step bar, back link, or button.
   Fix: "← <event name>" at the top, as on published job pages, and "Back to event" in the bar.

## Severity 2
- **Copied events (all three design roles):** "Copied: check it" replaced "Copied from Winter Carnival. Check …". The
  moved-date line and the totals are gone. Every step shows as unchecked while Publish says "Ready". Fix: "Copied from
  <event>. Every shift moved to <date>." and "Copied: check Details, Things to bring, and Coordinators", with one rule
  for the step bar and the Ready card. Mark only steps that actually had something copied.
- **Past-event chips on phones (UX, consultant):** one row, about 3, then "Show all N". Keep 6 at 820 px and up.
- **Links in a new tab (consultant):** add the hidden ", opens in a new tab", read the site name once, and don't break
  the label mid-word.
- **Parent sign-up line (consultant):** "Pick any shifts that don't overlap. You can also bring something; everyone sees
  what's still needed"
- **Coordinator drawer:** "The Coordinator sees who signs up for this job". Errors go under their own field, with focus
  moved there. The ⓘ icons go back to dark blue with a 44 px target.
- **Coordinator email wording (Content):** subject "You're the Coordinator for {jobs} at {event}". Body "You'll see who
  signs up, and their phone numbers, on event day." Then "Volunteers will see your name and phone number on the
  sign-up page."
- **Error messages (Content):** "Couldn't publish. Reload the page, or ask a Host to publish." / "Couldn't change the
  Coordinator. Reload the page and try again." / "Enter a number from 1 to 500" / an end period on "That's your own
  email…". "Saved, but the email didn't go. Try again from My team." with no raw system text.
- **Published screen (UX):** add Things to bring ("N things · M still needed") and Coordinators cards.
- **Publish blocked (UX, Content, consultant):** heading and button "Add the place and times". Shorten a long job name in
  the link.
- **Old opening time blocks moving the event (Engineer):** `reschedule_event` and the trigger conflict. Limit the check to
  the first day, and copy the time with the day.
- **Coordinator Save (Engineer):** email only when the row is new. Add before removing. "Also coordinates" adds and
  never removes other people.
- **Emails linkify everything (Engineer):** make linking opt-in, only for job instructions and thing notes.
- **Date-move email (Engineer):** send from the date first told to the final date, skip it if they match, set
  `maxDuration`, and wrap the send.
- **Test gaps (Engineer):** add cases for every item above that touches the database.

## Severity 1
- "Emailed X" comes from the address bar. Read it from the database.
- A link's closing ")" is dropped.
- `publishVolunteer` saves picks before the publish succeeds, and a lost race says "Only hosts…" instead of "Already published".
- `removeThing` needs a database check against claimed things.
- Lists and things have no request id.
- An expired invitation gets jobs added but no new email.
- The list title repeats the page title.
- "You can publish now" appears twice.
- The Account Host's package line needs a "Change your package" outline button.
- The publish bar should have a button in the blocked states.
- The day-pick error and the blank time need fixing.
- "Now · 1 thing not added".
- "No Coordinator yet" in both places.
- "Coordinator · Relay races" in the drawer.
- Small wording: "At least 2, because that many have signed up", "Added 3 jobs", and "Edit the note".

## What's working well
- Hosts, co-hosts, and Volunteer Leads can write notes. Coordinators can't, and the tests prove it.
- A second tap on Publish emails nobody, and a second invite doesn't email twice.
- Migrations are safe to run twice, with grants in the same files.
- The package and co-host wording matches the owner's decision.
- Dark mode reads clearly.
