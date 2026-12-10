# Parent-teacher conferences: spacing (SP1)

Spacing standard SP1 (`docs/design-specs/2026-12-09-spacing-standard.md`, issue 429) applied to a parent-teacher conference's pages: the setup steps (new conference, Conference details, Meeting times, Where you'll meet, More options, Publish, just published), the event page (published and on event day), Event settings, the published step pages (Meeting times, Where you'll meet, More options), Your meetings' Reschedule and Cancel windows, the meeting summary, "only the teacher sees these", the families' booking page with "You're booked", and their change-or-cancel page. Spacing only: wording, sizes, order, and behavior unchanged. The organizer pages carry `data-sp1`, so the header bar to the first line is 16 px on phones (32 from 640 px) and the step bar ends 12 px above the title, as on the volunteer pages. Made-up data: Spring conferences at Cedar Ridge Elementary, teacher Elena Rivera (Ms. Rivera), and eight families (Sam Brooks with Maya Brooks, Ava Lopez with Carmen and Diego Lopez, Minh Nguyen, Jacob Reyes, Ella Brooks, Noah Patel, Zoe Kim, Liam Ortiz), all at example.com. The shots are the real pages, served from a stand-in for the database with that data.

Shots: `NN-screen-390.png` is before and `NN-screen-390-after.png` is after (also `-820`, `-1440`, and `-390-dark` for the main screens). Reschedule and Cancel are shot with the window as tall as the window's content. `00-overview.png` puts the main phone screens side by side.

## Scroll saved at 390 px (full height, px)

Pages are the full page height, measured with a short window, so pages shorter than a phone screen count too.

| Screen | Before | After | Saved |
|---|---|---|---|
| 01 Publish step | 872 | 811 | 61 |
| 02 Conference details | 798 | 740 | 58 |
| 03 Meeting times | 1451 | 1373 | 78 |
| 04 Meeting times, nothing set | 1367 | 1293 | 74 |
| 05 Where you'll meet | 1900 | 1820 | 80 |
| 06 Where you'll meet, nothing set | 853 | 813 | 40 |
| 07 More options (weekly hours) | 1088 | 1018 | 70 |
| 08 Publish, not ready | 681 | 629 | 52 |
| 09 Just published | 979 | 907 | 72 |
| 10 Event page, published | 1123 | 1044 | 79 |
| 11 Event page, event day | 1259 | 1180 | 79 |
| 12 Event settings, Details | 1673 | 1625 | 48 |
| 13 Meeting times, published | 1322 | 1252 | 70 |
| 14 Where you'll meet, published | 1727 | 1655 | 72 |
| 15 More options, published | 494 | 454 | 40 |
| 16 Your meetings | 2650 | 2650 | 0 |
| 17 Your meetings, event day | 2806 | 2806 | 0 |
| 18 Meeting summary | 1688 | 1642 | 46 |
| 19 Reschedule (window) | 572 | 568 | 4 |
| 20 Cancel (window) | 499 | 479 | 20 |
| 21 Booking page | 2250 | 2194 | 56 |
| 22 Booking page, event day | 2406 | 2350 | 56 |
| 23 Change or cancel | 1770 | 1572 | 198 |
| 24 Booking page, preview of a draft | 1938 | 1938 | 0 |
| 25 You're booked | 1130 | 1054 | 76 |
| 26 Only the teacher sees these | 454 | 403 | 51 |
| 27 New conference | 822 | 764 | 58 |

Where it comes from: 16 px under the header bar and 12 under the step bar, 8 px from a title's line to its card (was 16), 16 px between fields in a card (was 20), 4 px from a label to its box and from a box to its hint inside the conference steps (was 6), 8 px from a card's heading ("In person", "Video", "Days off") to what it introduces (was 16), 12 px between cards and blocks (was 16), 16 px above the pinned bar (was 24), small text at its own 20 px line height in the amber and blue notes and "Who sees your details" (was 24), and on the event page the same section, header, and Links to share gaps as a volunteer event. The change-or-cancel page saves the most: 16 px under the header (was 32), its card's lines at 24 px (were 28), and its sections 24 apart with 16 + rule + 16 before "Can't make it?" (was 32 + rule + 24).

## Left alone

- Your meetings and the booking form were built to SP1 on 2026-12-10, so their pages don't change. Fixed inside them: "You're booked" lines 4 px apart as its comment said (were 8), 24 px (32 from 640 px) above "Who sees your details" under it, the windows' blocks 12 px apart on phones (were 16), and Cancel's list at 20 px lines
- The booking form's "Your meeting" and "Your family" headings keep 16 px to their first label: each opens with a sub-heading ("Pick a time") or a field, and the form was reviewed as built
- Shared pieces keep their own spacing, as on the volunteer pages: Field (6 px label to box), EventForm (Event settings' Details), VenuePicker, SetupBar, SetupDrawer, the step bar, DayRail ("Run meetings"), and Info's ⓘ lines
- Meetings (the other kind that books times) keep their older setup pages (`conferences/page.tsx`, `StepPage`, `conference-forms.tsx`) and event page as they were: the event page and Event settings follow SP1 for volunteer events and parent-teacher conferences only. The pages both kinds share already followed SP1 (the booking page, Your meetings), so the small fixes there, the meeting summary, "only the teacher sees these", and the change-or-cancel page apply to both
- Page titles at `text-3xl` and up keep their own line height (1.2 or less is already tighter than the standard's 1.25)
- The published step's list rows go from a 56 px floor to 44, but their two lines keep them 56 tall, so nothing moves
- The meeting summary's back link is now 44 px tall like Your meetings'; its row was already 44 tall from the Print button, so nothing moves

## Needs more than spacing (not done)

- On the change-or-cancel page, when the link no longer works, "Book a time" is a short inline link, under 44 px to tap
- On a new conference, "Change the kind of event" under the title is a short link, under 44 px to tap
- On phones, the Event settings tab pills wrap to two rows (owner's choice, docs/design-decisions/2026-11-08-setup-alignment.md, row 1)
- The event page's Conferences card stacks four outline buttons in two rows on phones; a list of rows like "just published" would be shorter, but that's a layout change
