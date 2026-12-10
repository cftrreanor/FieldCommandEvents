# Design review: Meetings setup, phone first (mock-ups)

| | |
|---|---|
| **What was reviewed** | Mock-ups of a Meetings event's setup: Event details, Meeting times (one day and every week), Where you'll meet, More options (weekly), Publish, the moment after publishing, the step pages once people have booked, and the organizer's event page (draft, published, event day). Empty, saving, failed, errors, keyboard up, package blocks, unpublished with people booked, and changes after booking. Phone (390), tablet (820) for the main screens, desktop (1440), and dark |
| **Stage** | Mock-ups before building (phase: Design) |
| **Size** | Mock-up panel: UX Designer, UI Designer, UX Content Manager, Software Engineer, and the independent usability consultant, each cold and on their own |
| **Date** | 2026-12-10 |
| **Scope** | Owner decision M1, "Match conferences": Meetings move onto the phone-first setup that parent-teacher conferences got on 2026-12-09, with Meetings' own words, plus the event page and spacing. Interface only: same fields, rules, saves, and emails as today |
| **Not reviewed** | The booking page people use, Your meetings, emails, pricing and what packages include, and other kinds of events |

Every finding rated 2 or higher was checked against what's already been decided (design lesson L47): the decision
logs, the setup pattern, the conference spec and its approved and built screenshots, the design lessons, the code, the
database updates, and all 447 GitHub issues with their comments. Most issue comments were written by Claude, so only
lines that say the owner chose something count as the owner's decisions.

## The consultant's verdict

**Build after fixes.** The flow is shorter, calmer, and much better at showing consequences than today's pages, and
the "2 booked meetings don't fit" panel is the best screen in the set. Before building: give the unpublished event
with bookings its own honest status, give a way forward when a video link has no waiting room, settle on one published
event page, and decide where the Description lives. **The one change that would help most:** make status honest
everywhere. Steps the organizer hasn't started say "Not yet", not "Needs work"; failures say why and that the work is
kept; unpublished looks unpublished.

## In short

- **40 findings rated 2 or higher**, after merging. Seven are rated 3 (blocks people).
- **21 are fixes in the mock-ups** (words and layout, within interface only).
- **12 are already decided.** Five of those give a real new reason, so they come back as owner questions.
- **5 are new behavior**, for GitHub issues: 4 new to file, 1 already filed. Two more issues come out of fixes in the
  mock-ups: one already filed (emailing people when the place changes) and one new to file (video with no waiting room).
- **2 are owner questions** as they stand: both about the event page.
- **4 owner questions in all**, including the designer's two open questions from the spec.
- **Most fixes land in parts conferences share.** Conference pages are already built, so these fixes change them too.
  The list is in "Conference pages these fixes change". Owner question 2 asks whether that's OK.

## Blocks people (severity 3)

Nothing here gets built until the owner decides.

### 1. The event has two different home pages, with two different links · severity 3 (consultant 2) · found by 4 of 5 · **owner question 1**
- **Where:** `56-published-*`, `73-event-page-just-published-390` compared with `70-event-page-published-*`, `71-event-page-event-day-*`
- **What happens:** Right after publishing, the organizer sees a big "Copy booking link" button, a "Your meetings" row, and
  a list of rows for each setup area. Come back later and the same event has a different layout: an "Event settings"
  button, a "Links to share" card with small "Copy link" and "QR code" text links, and a Meetings card with four equal
  buttons, a fullness bar, and two number tiles. The link changes too: it ends in "/book" in one and not in the other
  (both work).
- **Who it hurts:** The PTO president, who publishes in one sitting and comes back hours later to share the link, and
  can't find the button she remembers. The organizer at a laptop, who wonders which link is right.
- **Standard:** Heuristic 4 (consistency), heuristic 6 (recognition rather than recall), "interruption-proof"
- **Suggested fix (UX, UI, Engineer, consultant):** one event page. Keep the just-published layout, add "4 of 6 times
  booked" to the Your meetings row, show "Published. People can book now" only on arrival, and show one link everywhere.
- **Already decided?** Partly. Built conferences have exactly these two layouts today: the just-published page was
  approved with the conference mock-ups (CS4), and the event page follows the setup pattern's rules 18 and 19 ("a card
  named like its step, showing how full it is… and a button"). The spacing work on conferences flagged it too: "a list
  of rows like 'just published' would be shorter, but that's a layout change". Changing it changes conferences.
- **Where decided:** docs/design-decisions/2026-12-09-conference-setup.md:31 (CS4); docs/event-setup-pattern.md:72–73; docs/design-reviews/2026-12-10-conference-spacing/README.md (last line)
- **Bucket:** D, owner question 1. It also answers the designer's open question about stacking the card's buttons.
- **Decision:** _Take the advice / Fix it differently / Keep as is (reason)_

### 2. An unpublished event with bookings looks like a fresh draft · severity 3 · found by 4 of 5 · **fix in the mock-ups**
- **Where:** `59-unpublished-people-booked-390`
- **What happens:** After unpublishing, the page is the first-time Publish step: "Ready to publish", "When you publish,
  your booking page goes online. Nobody is emailed". Only a "Your meetings · 4 booked" row hints that anything happened.
  Nothing says the booking page is offline or what happened to the 4 people.
- **Who it hurts:** The organizer and the teacher, who can't tell whether they unpublished on purpose or whether students
  still expect a meeting. The person who booked, who opens a page that's gone.
- **Standard:** Heuristic 1 (visibility of system status), heuristic 5 (error prevention)
- **Suggested fix:** Say what today's app actually does, in the words Event settings already uses when unpublishing
  ("Unpublishing hides the page and stops new bookings. Their times stay booked, and nobody is emailed"). A line at the
  top: "Unpublished · your booking page is hidden. The 4 people who booked keep their times. Nobody was emailed". Pinned
  bar status "Unpublished · 4 booked", button "Publish again". Keep the Your meetings row. Words only: nothing changes
  what unpublishing does.
- **Already decided?** No conflict. The built conference page adds the Your meetings row for this state but no status
  line (built check C1).
- **Where decided:** src/app/dashboard/events/[eventId]/edit/page.tsx:406 (today's unpublish words); docs/design-reviews/2026-12-09-conference-setup-built.md:10 (C1)
- **Bucket:** A. **Changes conferences too** (the shared Publish step).
- **Decision:** _Take the advice / Fix it differently / Keep as is (reason)_

### 3. Changing the room after people booked doesn't say whether they're told · severity 3 (consultant 2) · found by 4 of 5 · **fix the words**
- **Where:** `60-live-place-changed-*`, `61-live-place-saved-390`, `63-live-link-keyboard-390`, pinned bar
- **What happens:** The bar says "People who booked see no change until you save", which reads as "they'll see it once
  you save". After saving, only "All changes saved". Today nobody is emailed when the room, link, or passcode changes.
  The reminder the day before is written when it's sent, so it has the new place. The calendar invite people already
  have keeps the old one.
- **Who it hurts:** The counselor who moves rooms or swaps a Zoom link and thinks students were told. Students and parents,
  who open the calendar entry and go to the old room or a dead link.
- **Standard:** Heuristic 1, heuristic 5, "promise only what the app does" (lesson L8), lesson L43
- **Suggested fix:** Keep today's behavior and say it. Before saving, one line above the buttons: "The 4 people booked
  aren't emailed. Their reminder the day before has the new place ⓘ". The ⓘ adds: "The calendar invite they already
  have keeps the old one. Tell them yourself if it's soon". After saving: "Saved. The 4 people booked weren't emailed".
  "Cancel" becomes "Discard changes", so it can't read as canceling meetings.
- **Already decided?** No email on a place change is today's behavior, kept on purpose (CS2). The conference spec also
  kept today's bar words, but CS2's own rule says wording fixes are in scope. Emailing people is already an open issue.
- **Where decided:** docs/design-decisions/2026-12-09-conference-setup.md:25–27 (CS2 rule); issue #418 (open, "email families when the room, video link, or passcode changes")
- **Bucket:** A for the words; the email itself is issue #418, already filed. **Changes conferences too.**
- **Decision:** _Take the advice / Fix it differently / Keep as is (reason)_

### 4. The "2 booked meetings don't fit" choice contradicts itself · severity 3 · found by 2 of 5 · **fix the words**
- **Where:** `62-live-times-left-out-390`, the amber choice card
- **What happens:** Option 1 says "Email each a link to pick a new time". Option 2 says "(their times stay as booked)".
  Then "Either way, they stay booked". The organizer can't tell whether option 1 cancels Jacob's 11:00 time or keeps it
  until he picks a new one.
- **Who it hurts:** The organizer at a laptop and the PTO president, who must know what Jacob and Ella will get before
  pressing "Save and email 2 people". A wrong guess sends a family to a time that no longer exists.
- **Standard:** Heuristic 1, heuristic 5, "same thing, same word"
- **Suggested fix:** Say what the owner decided on 2026-11-08 ("keep them booked and email each a link to pick a new
  time, or keep them booked and contact them myself"): option 1 "Email them a link to pick a new time" with "They keep
  11:00 and 11:30 until they pick"; option 2 "I'll contact them myself" with "They keep 11:00 and 11:30. Nobody is
  emailed". Drop "Either way…". Keep today's pre-picked answer and its reason.
- **Already decided?** The behavior and the pre-picked answer are decided and stay. Only the words change.
- **Where decided:** docs/design-decisions/2026-11-08-meetings-steps.md:25; issue #423 (closed: the pre-picked answer is deliberate)
- **Bucket:** A. **Changes conferences too** (the shared panel).
- **Decision:** _Take the advice / Fix it differently / Keep as is (reason)_

### 5. The waiting-room box gives no way forward when you can't check it · severity 3 · found by 3 of 5 · **fix in the mock-ups**
- **Where:** `33-place-filled-saved-*`, `34-place-video-only-390`, `37-place-errors-*`, `60-live-place-changed-*`
- **What happens:** For video, the organizer must check "My meeting has a waiting room…". The explanation runs 5 to 6
  lines on a phone, switches from "I" to "you", and a separate line under it says the same thing again. If they can't
  check it, the error "Set up your meeting with a waiting room, then check this" doesn't say how. A counselor on a
  school account with no waiting room can only check a box that isn't true, or drop video.
- **Who it hurts:** The teacher on a district account they can't change, stuck mid-lunch. Families, if the box is checked
  falsely and two of them join each other's private meeting.
- **Standard:** Heuristic 9 (help users recover), heuristic 10 (help), phone text budget (lesson L37)
- **Suggested fix:** Keep the rule. Instruction first, box short: "Use one meeting link for the whole time, with its
  waiting room on ⓘ", then the box "My meeting link has a waiting room turned on *". Keep one short line that says why
  (the conference review asked for the why to stay visible). Error: "Turn on the waiting room in Zoom, Meet, or Teams,
  then check this box · How ⓘ · Or uncheck Video". The "How" opens the Zoom and Meet steps the page already has.
- **Already decided?** The rule is the owner's (2026-11-07 row 1: "When Video is on, the organizer pastes one link, with
  the waiting-room guide"). The conference review asked that the box say why it matters (K3), and the built conferences
  added "It runs the whole time" (CB7). The fix keeps both.
- **Where decided:** docs/design-decisions/2026-11-07-meetings.md:11; docs/design-reviews/2026-12-08-conference-setup-mockups.md:15 (K3); docs/design-decisions/2026-12-09-conference-setup.md:44 (CB7)
- **Bucket:** A. Offering video without a waiting room (for example, a link for each meeting) would be new behavior: a
  new issue to file, related to issue #412. **Changes conferences too.**
- **Decision:** _Take the advice / Fix it differently / Keep as is (reason)_

### 6. Description is gone from Event details · severity 3 (consultant: 1 once it shows where it went) · found by 1 of 5 · **already decided, owner question 4**
- **Where:** `10-details-new-*`, `11-details-filled-saved-390` compared with `01-before-new-meeting-390`, `02-before-details-390`
- **What happens:** Today's Details step has "Description (optional), shown on your public page". The new step doesn't,
  and nothing in the 88 screens shows where it went. It still exists in Event settings, and the booking page still shows
  it.
- **Who it hurts:** The counselor who writes "Bring your transcript and your list of colleges". The student who books with
  less to go on.
- **Standard:** Heuristic 2 (match with the real world), the scope's "same fields"
- **Suggested fix:** Put it back on Event details, or show where it lives: "Co-hosts, description, emails, and more" on
  the Event settings row.
- **Already decided?** Yes, for conferences: "Description stays in Event settings" (CB3, owner approved 2026-12-09), and
  the Meetings spec follows it. But an earlier owner decision says "Details always has a Description box" for every event
  (2026-11-20). The two conflict, and meetings rely on the description more than conferences do.
- **Where decided:** docs/design-decisions/2026-12-09-conference-setup.md:40 (CB3); docs/design-decisions/2026-11-20-duplicate-event.md:83; docs/design-specs/2026-12-10-meetings-setup.md:79
- **Bucket:** B, with a real new reason: owner question 4.
- **Decision:** _Take the advice / Fix it differently / Keep as is (reason)_

### 7. A weekly event shows "Event day" every day of the semester · severity 3 · found by 1 of 5 · **new behavior: new issue**
- **Where:** `71-event-page-event-day-*` (drawn for one day only); no weekly published event page is drawn
- **What happens:** The event page treats every day between the first and last day as event day. For "Senior
  check-ins" (Jan 11 to May 26), every day, weekends and days off included, shows "Today · Event day", the pinned "Run
  meetings" bar, and a page that reloads itself every 30 seconds.
- **Who it hurts:** The organizer and the front office, who learn to ignore a signal that's always on. Phone users, whose
  data and battery go to a page that reloads all semester.
- **Standard:** Heuristic 1, "alerts that cry wolf" (lesson L9)
- **Suggested fix:** For weekly hours, event day means today is one of the weekly days and not a day off; other days show
  "Next meetings: Mon, Jan 25".
- **Already decided?** No. It's how today's code works for weekly meetings and weekly conferences, and no issue covers it.
- **Where decided:** src/app/dashboard/events/[eventId]/page.tsx:316 (today's rule)
- **Bucket:** C, new issue to file: it changes a shared rule, conferences included. Meanwhile, draw the weekly published
  event page as it will really look, so the owner sees it before building.
- **Decision:** _Take the advice / Fix it differently / Keep as is (reason)_

## Should fix (severity 2)

Each is listed with how many of the 5 reviewers raised it and its bucket (A fix in the mock-ups, B already decided,
C new behavior, D owner question). "Conferences too" means the fix is in parts conferences share.

### Owner questions

**8. On event day, the day's job is buried, and it has two names** · 5 of 5 · D, owner question 1 · conferences too
- **Where:** `71-event-page-event-day-*`
- **What happens:** On the day, the phone page still leads with links, the address, and setup buttons. "Who's next" sits
  behind a small "Run meetings" bar at the bottom, a filled "Your meetings" button, and (on desktop) a side card: three
  ways in, two names.
- **Suggested fix:** A "Today" card at the top at every width ("Next: 9:00 AM · Jacob Reyes · In person" and one "Run
  today's meetings" button), one name for that place everywhere.
- **Already decided?** Volunteer events already moved their Event day card to the top on the day (owner row 45, setup
  pattern rule 18), so there's a precedent. Part of the event page question.
- **Where decided:** docs/event-setup-pattern.md:79

### Fixes in the mock-ups (A)

**9. The pinned bar squeezes its status into a sliver when it has two buttons** · 5 of 5 · A · conferences too
- **Where:** `62-live-times-left-out-390` ("◆ 2 / don't fit / Choose / above" over four lines), `60-live-place-changed-390` and dark
- **Suggested fix:** On phones, the status gets its own full-width line above the two buttons, or shortens to one line
  ("2 meetings need a choice"). The designer listed this as out of scope only because the bar is shared with conferences
  (built conferences do the same). Owner question 2 covers fixing it for both.
- **Where decided:** docs/design-specs/2026-12-10-meetings-setup.md:222–224 (deferred because shared, never filed)

**10. A failed save doesn't say why, or that the work is still there** · 5 of 5 · A · conferences too
- **Where:** `23-times-failed-390`, `36-place-failed-390`, `44-more-options-failed-390`
- **Suggested fix:** One line: "◆ Couldn't save · Check your connection", button "Try again", announced to screen
  readers. Name the part that failed on every page, as 44 does ("Couldn't save how far ahead people can book"). The shared
  save code already has the connection line; the mock-ups drop it. Keeps the decided one-line bar (K2, pattern rule 13).

**11. "Last meeting ends before the first" gives three different instructions** · 5 of 5 · A · conferences too
- **Where:** `24-times-end-before-start-390`
- **Suggested fix:** Field: "▲ Pick a time after 8:30 AM" (icon, no period, like every other error). Bar: "Fix Last
  meeting ends by". Preview: "Your last meeting ends before the first one starts".

**13. A package that can't publish is a dead end, shown in calm blue** · 4 of 5 · A (the words go to owner question 3)
- **Where:** `53-publish-package-no-meetings-*`, `54-publish-package-no-weekly-390`, `31-times-weekly-not-in-package-390`, `14-details-trying-package-390`
- **Suggested fix:** Amber warning panel with ◆ in both places, as on the times step. A main button "Email us about an
  upgrade" (opens an email with the event's name) with the address shown as text beside it (lesson L10), and "Back to My
  events". On 54, a link to Meeting times to switch to one day, which the package does include. The weekly note on
  Meeting times becomes one line with the details behind ⓘ.

**17. Break drawer: "Starts" isn't marked required, and minutes have no −/+** · 3 of 5 · A · conferences too
- **Where:** `26-times-break-drawer-390`, `27-times-break-keyboard-390`, `28-times-break-error-390`
- **Suggested fix:** "Starts *". Minutes get 44 × 44 −/+ buttons in 5-minute steps (5 to 240) around the number box,
  which still opens the number pad. This is the owner's rule for small numbers (mobile standards row 1).

**18. "Event settings" is missing on the Publish step** · 3 of 5 · A · conferences and volunteer events too
- **Where:** `51-publish-ready-*`, `72-…`, `74-…`; on the event page, `56`, `70`
- **Suggested fix:** The same top-right "Event settings" link on the Publish step as on every other step (setup pattern
  rule 6). On the event page, one treatment (settled with owner question 1).
- **Where decided:** docs/event-setup-pattern.md:35; docs/design-decisions/2026-11-08-setup-alignment.md:17

**19. Publishing can beat the contact email's save** · 3 of 5 · A · conferences too (it happens on built conferences today)
- **Where:** `51-publish-ready-*`, `52-publish-contact-keyboard-390`, `43-more-options-email-keyboard-390`
- **Suggested fix:** Publish waits for the email box to finish saving and shows "Saving…" meanwhile. If the save fails,
  publishing stops at the box's own error. While typing, the box says "Saves when you finish", not an amber "Not saved".
  Keep the "Saved" note above the pinned bar.

**20. "Publishing…" is hard to read, and the status beside it doesn't change** · 3 of 5 · A · conferences too
- **Where:** `55-publish-publishing-390`
- **Suggested fix:** Keep the navy button with a small spinner and "Publishing…"; the bar's status says "Publishing…".

**21. The event page gives two time ranges and a stray period** · 3 of 5 · A · conferences too
- **Where:** `70-event-page-published-*`, `71-event-page-event-day-*`
- **Suggested fix:** One range (the conference Publish step dropped its second range for the same reason, built check
  C5). Drop "CST" beside "All times are Central Time" and the period on "People book from your booking link." Keep the
  fullness bar and its two counts: the setup pattern asks for them (rule 18).

**22. The booking link is shown two ways, and the site address is typed into the page** · 3 of 5 · A · conferences too
- **Where:** `56`, `57`, `58` (…/college-counseling/book) compared with `70`, `71` (…/college-counseling)
- **Suggested fix:** One booking link everywhere, built from the site's own address, never a typed one.

**23. "Next" looks three different ways before a step is ready** · 2 of 5 · A · conferences too
- **Where:** grey on `10`, `12`, `14`; outlined on `20`, `24`, `25`, `32`, `37`, `39`, `40`, `43`
- **Suggested fix:** The one shared "not ready yet" style on every step, as the owner chose (2026-11-08, and again CK2
  "Keep it muted").
- **Where decided:** docs/design-decisions/2026-11-08-meetings-steps.md:14; docs/design-decisions/2026-12-10-conference-booking.md:15 (CK2)

**24. Some phone targets are under 44 px** · 2 of 5 · A · conferences and volunteer events too
- **Where:** ⓘ buttons, the break and day-off "Edit", the drawer's "Close", the weekday buttons on `30`, `31`
- **Suggested fix:** 44 × 44 tap areas for ⓘ (lesson L37 asks for this), Edit, and Close; whole break and day-off rows
  tappable. Weekday buttons at 44 px still fit in one row at 390 (the approved conference layout keeps one row).
- **Already decided:** "See all steps", "Event settings", "Copy link", and "QR code" are already 44 px tall in the code;
  the mock-ups only draw the words (setup alignment, small items row 6).
- **Where decided:** docs/design-decisions/2026-11-08-setup-alignment.md:61

**25. "People wait outside your room ⓘ" reads like a setting with no control** · 2 of 5 · A · conferences too
- **Where:** `33`, `36`, `37`, `40`, `60`, `63`, In person section
- **Suggested fix:** Fold it into the room's hint ("In each person's confirmation and reminder ⓘ"), or cut it.

**31. The "don't fit" list has no limit** · 1 of 5 · A · conferences too
- **Where:** `62-live-times-left-out-390`
- **Suggested fix:** Show the first 5 names, then "and 35 more · Your meetings lists them first".

**36. In dark mode, the steps still to do almost vanish from the step bar** · 1 of 5 · A · conferences and volunteer events too
- **Where:** `10-…-390-dark`, `21-…-dark`, `30-…-dark`, `33-…-dark`, `37-…-dark`
- **Suggested fix:** Outline unfinished and optional segments in the lighter field-border color, so they reach 3:1.

**39. One day and every week name the same things differently** · 1 of 5 · A · conferences too
- **Where:** `21` compared with `30`; `26`
- **Suggested fix:** Weekly "From" / "To" become "First meeting starts" / "Last meeting ends by"; the break's length reads
  "Length" with "min", like Meeting length.

**40. "+ Add different hours" doesn't say what it adds** · 1 of 5 · A · conferences too
- **Where:** `30-times-every-week-*`, `31`
- **Suggested fix:** "+ Add hours for other days".

### Already decided (B)

**12. The contact email moves, the step count changes, and "More options" appears after publishing** · 4 of 5 · B, part goes to owner question 2
- **Where:** `21` ("Step 2 of 4") compared with `30` ("Step 2 of 5"); contact email on `51` (one day) and `42` (weekly); `56`, `65` ("More options" holding only the contact email)
- **Decided:** The owner put the one-day contact email on Publish: "One-day More options was a whole step for one
  optional box · Owner: fold it into Publish". The setup pattern makes it a rule (rule 4). The built conferences added a
  "More options" row once published (CB5, owner approved).
- **New reason?** Partly: after publishing, a one-day organizer finds "More options" holding one field they never saw
  during setup. Owner question 2 asks whether to call that row "Contact email" for one-day events.
- **Where decided:** docs/design-decisions/2026-11-08-meetings-steps.md:64; docs/event-setup-pattern.md:24–25; docs/design-decisions/2026-12-09-conference-setup.md:42 (CB5)

**14. Steps not opened yet are flagged "Needs work" in amber** · 3 of 5 · B, owner question 2 · volunteer events and conferences too
- **Where:** `11`, `15`, `20`, `21-*`, `30-*` ("◆ Needs work: Meeting times, Where you'll meet" right after step 1)
- **Decided:** "Phone step bars hide what needs work · Take the advice · Amber bars, and '2 steps need work: …' in
  words" (owner, 2026-11-08), and setup pattern rule 5. Built this way for volunteer events and conferences.
- **New reason?** Yes. Three reviewers found it, and it breaks lesson L9 ("warnings are earned: amber means you need to
  act"). The same amber diamond means "you made a mistake" and "you haven't got here yet".
- **Where decided:** docs/design-decisions/2026-11-08-meetings-start.md:12; docs/event-setup-pattern.md:32–34; src/components/volunteer-steps.tsx:195, 267

**15. The same status is said three or four times at the top of a phone screen** · 3 of 5 · B, owner question 2 · conferences too
- **Where:** `20`, `25`, `32`, `40`, `50`
- **Decided:** The conference built check made the step bar repeat the pinned bar's warning on purpose, so they never
  disagree ("Fixed: header repeats the bar's warning", C3).
- **New reason?** Yes: on phones the repeats push the first field down, and lesson L29 says "each status sentence appears
  once per screen". The two rules pull against each other.
- **Where decided:** docs/design-reviews/2026-12-09-conference-setup-built.md:12 (C3); docs/design-lessons.md:416–417 (L29)

**16. A room filled in from a past event has no way to confirm it** · 3 of 5 · B
- **Where:** `40-place-room-from-last-390`
- **Decided:** "Not built: 'Next saves it' for a room filled from the last conference… Each needs new behavior; the bar
  says 'Check the room' instead" (CB8, owner approved 2026-12-09). A "Keep this room" button that saves would be the
  same new behavior.
- **New reason?** No. A words-only help is fine: say what clears it today ("Edit it if it's changed"), since editing the
  box is what clears "Check the room".
- **Where decided:** docs/design-decisions/2026-12-09-conference-setup.md:45 (CB8)

**26. Nothing shows where to unpublish** · 1 of 5 · B
- **Where:** `51-publish-ready-*` ("you can unpublish later"), `56-*`, `70-*`
- **Decided:** "Unpublish and Delete live only in Event settings" (setup pattern rule 20), and the conference Publish
  line says you can unpublish (K9). A words-only pointer ("…unpublish later in Event settings") stays open if wanted.
- **Where decided:** docs/event-setup-pattern.md:82; docs/design-specs/2026-12-08-conference-setup.md:37–38

**30. Emailing many left-out people happens inside the save** · 1 of 5 · B
- **Where:** `62-live-times-left-out-390`
- **Decided:** "Long email lists sent inside the save · Later · Fine at today's sizes (no one is emailed twice if it
  stops); batch when weekly events grow". The engineer's quick safeguard (more time for those pages) is a build note,
  not a design change.
- **Where decided:** docs/design-decisions/2026-11-08-meetings-steps.md:42

**33. The selected "Time between meetings" option is solid black** · 1 of 5 · B, owner question 2 · volunteer events and conferences too
- **Where:** `20`, `21-*`, `22–28`, `30–31`, `62`, `64`
- **Decided:** It's the shared option buttons built for volunteer setup and used on built conferences, so the approved
  pictures are the decision. **New reason:** the design rules say selected controls are deep blue, and the weekday
  buttons on the same card are blue.
- **Where decided:** src/components/setup-parts.tsx:105; docs/DESIGN.md:77

**34. "Publish" looks like every "Next"** · 1 of 5 · B
- **Where:** `51-publish-ready-*`, `59`, `72`, `74`
- **Decided:** One filled button, in the pinned bar (setup pattern rule 16; the conference Publish shape, CS4; the owner
  moved the Publish card's button to an outline on 2026-11-08). No new reason strong enough to reopen.
- **Where decided:** docs/event-setup-pattern.md:66; docs/design-decisions/2026-11-08-setup-alignment.md:18

**35. The main button sits at the bottom on phones** · 1 of 5 · B
- **Where:** every step at 390
- **Decided:** "Does a short pinned bottom bar with the one filled 'Next' button count as the main action being within
  reach? · Yes" (owner). The first field still belongs in the top half (fixed by 15).
- **Where decided:** docs/design-decisions/2026-12-06-volunteer-event.md:13

**37. The Publish step doesn't show what people will get** · 1 of 5 · B
- **Where:** `51-publish-ready-*`, `72`, `74`
- **Decided:** The approved conference Publish step is one summary line and "Preview the booking page" (CS4), and the
  owner chose a preview before publishing on 2026-11-08. A full review list would undo the phone text budget. The Event
  settings link part is fixed in 18.
- **Where decided:** docs/design-specs/2026-12-08-conference-setup.md:115; docs/design-decisions/2026-11-08-meetings-steps.md:14

**38. "Fill this in" doesn't say what to fill in** · 1 of 5 · B
- **Where:** `12`, `25`, `28`, `37`
- **Decided:** The owner chose "Fill this in" as the words for every form: "each red box says why underneath ('Fill this
  in' or 'Check this answer'). Applies to every form", and setup pattern rule 12. Screen readers read the box's label
  with its error, so it isn't a new reason.
- **Where decided:** docs/design-decisions/2026-11-08-meetings-start.md:8; docs/event-setup-pattern.md:51–52

### New behavior, for GitHub issues (C)

**27. The video link and passcode can be read by the event's staff, not only the organizer** · 1 of 5 · C, new issue · conferences too
- **Where:** `33-place-filled-saved-*`, hint "Only people who book get it, never your public page"
- **What happens:** Hosts, Co-hosts, and any event staff can read the link and passcode. The public page never shows it.
- **Meanwhile (A, words):** make the hint true: "Never on your public page. People get it when they book".

**28. "Someone just booked" while editing times has no screen** · 1 of 5 · C, new issue
- **Where:** `62`, `64`
- **What happens:** The save is refused with "reload the page…", and reloading loses what the organizer typed. Adding the
  new names to the panel in place needs the save to send them back: new behavior.
- **Meanwhile (A):** draw today's refusal so the builder doesn't guess.

**29. A weekly save is two writes that can half-finish** · 1 of 5 · C, new issue
- **Where:** `30-times-every-week-*`, `22-times-saving-390`
- **What happens:** On a weak signal, the weekly hours can save while the first and last days don't. Making them save
  together is a database change.

**32. "Room from your last event" can be a colleague's room** · 1 of 5 · C, already filed: issue #421
- **Where:** `40-place-room-from-last-390`

(Finding 7, the weekly "event day", is also in C.)

## Polish (severity 1)

- Show breaks as a muted gap in the times preview (UX)
- After saving a live change, offer "Back to College counseling"; show the same bar on every live page (UX, UI)
- The setup header lacks the ☰ menu that the event page has (UI, consultant); built conference setup shots lack it too
- Times break in the middle ("10:30 / AM"); keep each time on one line (UI)
- "Co-hosts" displays as "Co - hosts" (UI, consultant)
- An ⓘ wraps onto a line by itself (UI)
- Time chips look tappable but aren't (UI)
- Long address and link boxes cut off on phones; let them grow to two lines (UI)
- Checked boxes look different from one box to the next (UI)
- "Saved" under the contact email half hides behind the pinned bar (UI)
- On desktop, buttons and fields stretch the full width (UI)
- Mock-up slips: "past the front de (blue door)sk" on 820, "localhost" links, "At least" and "Up to" side by side on 43 (UI, consultant)
- "Copy booking link" and "QR code" named differently on the event page; "Show QR code" (Content)
- Summary lines in mixed formats (Content)
- "Everything else can wait" is vague (Content)
- "Saving…" shown twice on 15 (Content)
- "Fix the 3 boxes marked ▲" could mean the checkboxes (Content)
- Break wording ("No breaks", "Like Lunch") (Content)
- "How will you meet?" help is wordy (Content)
- Contact email help ends on "another" (Content)
- The server's waiting-room error still says "tick" for meetings; change it with this build (Engineer)
- "Test the link" opens only https links, and says why when it's off (Engineer)
- Desktop step label "Now · Done" reads as two statuses (consultant)

## What's working well

Keep these:
- **The "2 booked meetings don't fit" panel** (`62`): it names the people and times, gives a clear choice, and the button
  says exactly what happens. Every reviewer singled it out. Use the same pattern for place changes (3).
- **The schedule lock with a way out** (`64`): "4 people have booked, so this stays one day · Need more times? Make a
  weekly copy". Every reviewer.
- **The live preview of bookable times** (`21`, `30`): "6 times · 8:30 AM – 11:50 AM" shows the effect of each setting,
  using the app's own times math (Engineer). Every reviewer.
- **The Publish step when not ready** (`50`): names the one missing thing, says "Everything else can wait", and the
  button goes straight there (UX).
- **"Nobody is emailed, and you can unpublish later"**, then "Published. People can book now": calm, specific, and true
  (UX, Content, consultant).
- **Early package warnings** (`14`, `31`) before the organizer invests time, with "Your draft is saved" (UX, Engineer,
  consultant).
- **Errors only after a try**, each with ▲ and words, and the bar's count "Fix the 3 boxes marked ▲" (UI, consultant).
- **Keyboard-open screens** (`13`, `27`, `38`, `39`, `43`, `52`, `63`): the box and its error stay above the keyboard and
  bar (UI, Engineer, consultant).
- **The break drawer** (`26`–`28`): short, one job, Cancel and Close (UX, UI, Engineer).
- **Breaks and days off as rows with Edit**, instead of today's stacked boxes with red Remove buttons (consultant).
- **Read-once explanations behind ⓘ**: a big cut from today's walls of text (consultant).
- **The video link error** (`39`): "Paste the whole link. It starts with https://" (Content, consultant).
- **Task words on buttons and steps**: "Next: Where you'll meet", "Publish and open booking", "Save and email 2 people"
  (Content).
- **Saves as you go during setup, Save changes once live** (consultant), and the save status always in the same spot (UI).
- **The just-published layout** (`56`, `73`): a clear order, then one big Copy button (UI, consultant).
- **Reusing last term's room** (`40`): just needs honest words (UX, consultant).
- **Same actions, same rules**: every form posts to today's saves, so the risk is the interface, not the data. The
  privacy line matches the database (Engineer).
- **Dark mode** follows the "no grey text" rule, and the step bar says each state in words (UI, consultant).

## By role

**UX Designer.** Headline: the event has two home pages (3), an unpublished event looks new (3), and a room change
doesn't say who's told (3). Only the UX Designer raised that nothing shows where to unpublish (26, already decided).

**UI Designer.** Headline: the two event-page layouts (3), plus 16 at severity 2, mostly consistency. Only the UI
Designer raised the black selected option (33), Publish looking like Next (34), the pinned button and the top-half rule
(35), and the faint dark-mode step bar (36). Opened all 88 shots.

**UX Content Manager.** Headline: the "don't fit" choice contradicts itself (3), the one place a misread email reaches
real families. Only Content raised "Fill this in" (38), the one-day and weekly labels (39), and "+ Add different hours"
(40). Content and the consultant disagree on one word: Content wants the waiting-room explanation behind ⓘ, while the
conference review asked for the why to stay visible. Recommendation: one short visible line, the rest behind ⓘ (5).

**Software Engineer.** Headline: most of the risk is in what the drawings imply but today's code doesn't do. A room change
tells nobody (3), and a weekly event is "event day" all semester (3). The Engineer raised the most findings only they
found: 7 (the weekly event day, staff reading the video link, someone booking while editing, the two-write weekly save,
emails inside the save, the uncapped list, and a colleague's room).

**Independent usability consultant.** Headline: build after fixes; make status honest everywhere. Only the consultant
raised the missing Description (6, severity 3) and the Publish step not showing what people get (37). The consultant
rated the two event pages and the room change at 2 where UX rated them 3, saying both are about consistency and status,
not a blocked task.

## Conference pages these fixes change

Conference setup was built on 2026-12-09 from the same parts, so these fixes change the conference pages too: 2
(unpublished status), 3 (room-change words), 4 (the "don't fit" words), 5 (waiting room), 9 (pinned bar), 10 (failed
save), 11 (end-before-start), 17 (break drawer), 19 (contact email before publish, a live problem on conferences now), 20
(Publishing…), 21 and 22 (event page range and link), 23 (Next style), 24 (targets), 25, 31, 39, and 40. 14, 15, 18, 24,
33, and 36 are in the step bar or option buttons that volunteer events share as well. Owner question 1 (the event page)
changes conferences too. Owner question 2 asks whether to apply all of these to the shared parts. If yes, the conference
pages get re-shot and a light check before the pull request.

## Sorted by bucket

**A. Fix in the mock-ups (21):** 2, 3, 4, 5, 9, 10, 11, 13, 17, 18, 19, 20, 21, 22, 23, 24, 25, 31, 36, 39, 40.

**B. Already decided (12):** 6 (CB3; conflicts with 2026-11-20, owner question 4), 12 (one-day contact email on Publish;
CB5; owner question 2 for the row name), 14 (amber "needs work", 2026-11-08; owner question 2), 15 (C3; owner question 2),
16 (CB8), 26 (Unpublish in Event settings), 30 (emails in the save, Later), 33 (shared option buttons; owner question 2),
34 (one filled button), 35 (pinned bar counts as in reach), 37 (approved Publish shape), 38 ("Fill this in").

**C. New behavior, for issues (5):**
- New, to file: 7 weekly "event day" every day; 27 video link readable by event staff; 28 new bookings merged into the
  "don't fit" panel; 29 weekly hours saved in one write.
- Already filed: 32 (issue #421).
- Also from the fixes above: emailing people when the room, link, or passcode changes is issue #418 (from 3, already
  filed); video when your tool has no waiting room (from 5) is new, to file, related to #412. The designer's own list in
  the spec adds two more to file: Conferences' out-of-date privacy line, and a meetings pass (pricing).

**D. Owner questions (2 findings, 4 questions in all):** 1 and 8 (owner question 1). Owner questions 2, 3, and 4 come
from B findings with a new reason and from the designer's spec. The questions, with options and recommendations, go to
the owner separately.
1. One event page for Meetings and conferences? (findings 1, 8, 21, 22; answers the designer's stacking question)
2. Shared setup parts: "Not yet" instead of amber "Needs work", status said once, "Contact email" as the one-day row
   name, and apply the shared fixes to conferences (and volunteer events where the step bar is shared)? (findings 9, 12,
   14, 15, 33, and the conference list above)
3. "Package", never "plan", in every publish-block message for every kind, plus clearer package words? (the designer's
   question 1; finding 13's words)
4. Description: keep it in Event settings and name it there, or back on Event details? (finding 6)

## Acceptance criteria

There was no Product Owner on this panel. These come from the findings in buckets A and C's interim fixes:
- Given a Meetings event with 4 people booked is unpublished, when the organizer opens it, then the page says it's
  unpublished, that the booking page is hidden, that the 4 people keep their times, and that nobody was emailed.
- Given people have booked, when the organizer changes the room, link, or passcode, then before and after saving the
  screen says the people booked aren't emailed and where they'll see the change.
- Given new hours leave 2 meetings out, when the organizer reads either choice, then it says what Jacob and Ella keep
  and whether they're emailed, and nothing on the card contradicts it.
- Given Video is checked and the box is unchecked, when the organizer presses Next, then the error says how to turn on a
  waiting room and offers unchecking Video.
- Given a save fails, then the pinned bar says it couldn't save, why, and offers Try again, on one line at 390.
- Given the organizer types a contact email and taps Publish at once, then the email is saved (or its error shown) before
  the event goes live.
- Given the pinned bar has two buttons at 390, then its status reads on at most two full-width lines.

## Limits

This is an AI review, not testing with real people. For anything rated 3, try it with two or three real people from the
six groups before launch. A counselor or adviser unpublishing and reopening, changing a room after booking, and setting
up video on a school account would be the most useful.

Each reviewer listed the shots they opened. The UI Designer and the consultant opened all 88. The UX Designer opened 59
and missed the dark shot of Event details, Where you'll meet with errors, and the package block, plus keyboard, saving,
and copied states. Content and the Engineer each opened about 45 and saw the rest on the contact sheet only, and each
missed some dark shots (Every week, Where you'll meet, the event page). Static mock-ups: contrast, keyboard order, and
screen-reader announcements were judged by eye. Run axe and a screen reader on the built pages.
