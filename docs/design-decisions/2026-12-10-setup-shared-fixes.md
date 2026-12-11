# Setup shared fixes for conferences and Meetings (2026-12-10)

**Scope (owner):** "Let's do these issues 1, 2, 3, and the last one of the 15 smaller items", from
[issue 448](https://github.com/cftrreanor/FieldCommandEvents/issues/448) (findings from
docs/design-reviews/2026-12-10-meetings-setup-mockups.md). For parent-teacher conferences and Meetings, which share
these pages:

1. **One event page** (finding 1, and 8 for event day): the event has one layout and one form of the booking link,
   whether you've just published or come back later, with a "Today" card first on event day. Includes the squeezed
   card buttons at 1440 (the designer's D4).
2. **Step status** (findings 14 and 15): steps you haven't reached look plain, and each status is said once at the top
   on phones.
3. **The pinned bar on phones** (finding 9): its status no longer squeezes into a sliver beside two buttons.
4. **Description on the Event settings row** (finding 6): the row names Description, so people can find where it went.

Everything else in issue 448 stays there: failed-save reasons, end-before-start messages, "Publishing…", package dead
ends and "plan"/"package", finding 12 (the contact email's place and the step count), and the other smaller items.
Same fields, rules, saves, and emails as today. Mock-ups and a review first.

## Owner decisions

| # | Question | Owner's answer |
|---|---|---|
| S1 | Which parts of issue 448 to do now? | Items 1, 2, and 3, and the last of the smaller items (Description on the Event settings row), as above |
| S2 | On 2026-11-08 the owner chose amber step bars with "2 steps need work: …" in words (docs/design-decisions/2026-11-08-meetings-start.md:12). Amber also shows on steps not reached yet. How should those look? | "Plain until reached": steps ahead of you look plain ("Not yet"). Amber shows only on a step you've been to that still needs something, or when you try to publish. The 2026-11-08 choice stands for real problems |
| S3 | Volunteer events have their own step bar with the same amber on steps not reached. Change them too? | "Later, as an issue": conferences and Meetings change now; the setup pattern gets the new rule, volunteer events are logged as a short-term departure, and an issue brings them in line ([issue 456](https://github.com/cftrreanor/FieldCommandEvents/issues/456)) |
| S4 | The mock-up panel (docs/design-reviews/2026-12-10-setup-shared-fixes-mockups.md, Q1): the published event page as rows (Meeting times, Where you'll meet, More options, Event settings) under the booking card and Your meetings, instead of setup pattern rule 18's card with four buttons? | "Rows": conferences and Meetings use the rows, logged as a departure from rule 18; volunteer events keep their cards |
| S5 | Q2: the event-day button's name | "Run today's meetings", with "Mark each one met or a no-show" under it; nothing renamed |
| S6 | Q3: should the Details step say where Description is? | "Add it now": one line on Details pointing to Event settings |
| S7 | The panel's two severity 3 findings, about 19 smaller fixes, and 3 new issues | "Show me the list first", then, after the list of 2 blockers, 20 fixes, polish, and 3 issues: "Yes please". Filed [issue 457](https://github.com/cftrreanor/FieldCommandEvents/issues/457) (join video from the Today card, Later) and [issue 458](https://github.com/cftrreanor/FieldCommandEvents/issues/458) (Cancel asks before discarding, scored Next). The third, a test that another Host can read bookings, already exists (supabase/tests/security_test.sql:5815-5816), so it wasn't filed |
| S8 | The round 2 light check (docs/design-reviews/2026-12-10-setup-shared-fixes-light-check.md): R1–R20, and Q1 (fix weekly "event day" here?) | "I am worried about any new intent vs. just mobile interface updates … I want to make sure that I don't inadvertently change processes while I'm just wanting to make the interface more friendly", then "Yes, keep it interface only and fix the other 18". R1 (how open times are counted) and R2 (weekly event day) stay as the live app works and go to issues ([issue 469](https://github.com/cftrreanor/FieldCommandEvents/issues/469) for R1, a comment on [issue 449](https://github.com/cftrreanor/FieldCommandEvents/issues/449) for R2); R3–R20 are fixed in the mock-ups. The spec's top rule: same fields, rules, saves, emails, database, and who sees what as today |
| S9 | Canvas comments on the round 3 mock-ups (2026-12-11) | The event page after the last meeting, with 1 meeting not marked: "If all the meetings are past "Run today's meetings" doesn't make sense", then "Let's make it "Log who came"". The card asks "Did [name] come to the [time] meeting?" with a filled "Log who came" button. "Why is this the only "Your meetings" with a progress bar view? … I'm more concerned about the lack of consistency": the progress bar is taken off Your meetings on conferences and Meetings. This departs from the 2026-11-08 choice. Whether volunteer events also drop theirs is still open. Spacing on the closed and deleted states: the closed booking card becomes one row. Publish while unpublished: the second "See who booked" link is removed. "Preview the booking page" was a boxed row with an arrow; the owner asked "Why isn't it a hyperlinked text?", so it's now a plain link that opens a new tab |
| S10 | "Can we also talk about the amount of times we say "Nobody is emailed" … It's like saying water is gluten free" | "Let's make the changes in the current scope now, but log it as an issue (and a principle) for future building". Email is mentioned only when the organizer chooses whether to send one, or when affected people would expect one. Removed from the published note, the ⓘ on Unpublished, "When you publish again", and the Place bar with nobody booked. The unpublished warning now says families "keep their times and aren't told it's unpublished". Principle: lesson L50, and setup pattern rules 15 and 20. The rest of the app: [issue 470](https://github.com/cftrreanor/FieldCommandEvents/issues/470) |
| S11 | "Why would we have the paid package pill and the lock symbol?" (canvas, conference Meeting times with families booked) | Answered in the thread: the lock means families booked; the pill means weekly hours need a paid package on conferences (Meetings never show it, D5). Showing both made it read as locked for money. Changed: while Every week is locked because people booked, it shows only the lock and the reason, without the "Paid package" badge. The badge still shows when the choice is open. Wording only; who can pick weekly is unchanged |
