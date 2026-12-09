# Parent-teacher conference setup, phone first

**Scope (owner, 2026-12-08): a teacher can set up parent-teacher conferences on a phone, in the same step pattern as
volunteer events.** Only the setup steps (Details, Meeting times, Where you'll meet, More options when weekly, and
Publish), plus the same step pages once published, which replace today's tabbed setup page. The families' booking page
and the teacher's meetings page are out of scope.

**Rule: interface only (owner, CS1 and CS2, `docs/design-decisions/2026-12-09-conference-setup.md`).** Change how setup
looks and is laid out, never what it does: the same saves, rules, emails (none on a place change), and choices as
today's code. Wording and screen-reader fixes are interface and stay in. New behavior found along the way is filed as
GitHub issues, not drawn.

Phase: **Design** (mock-ups, round 2 after the light check, `docs/design-reviews/2026-12-08-conference-setup-mockups.md`).
Mock-ups: `docs/design-reviews/2026-12-08-conference-setup-mockups/` (`00-overview.png` is the contact sheet).
Throwaway route: `/qa/conference-setup-mockups?s=<state>` (git-ignored; `before-*` renders today's real components).
Made-up teacher (Rosa Delgado), school (Cedar Ridge Elementary), and families only. Every number is worked out from one
sample (`data.ts`) with the app's own `meetingStarts` and `meetingSummary` (L26): one day, 3:00 to 7:00 PM, 15-minute
meetings, 5 minutes between, a dinner break 5:00 to 5:30, so 10 times; every week, Tuesdays and Thursdays 3:30 to 4:30
PM, Mon, Jan 11 to Fri, May 28, so 3 times each day and 6 each week.

## 1. Today, read from the page and the database (L8, E13)

Read from `conferences/page.tsx`, `step-page.tsx`, `conference-forms.tsx`, `times/`, `place/`, `options/`, `actions.ts`,
`load.ts`, the event page's `PublishPanel`, and the newest migrations (by grep: `org_publish_reason` in
`20270211000000_pricing_page.sql`, `org_can_publish` in `20270208000000_cohost_publish_reason.sql`, `book_conference` in
`20261222000000_meetings.sql`, `plan_tiers` in `20261223000000_packages.sql`).

| Step | What it does today (kept exactly) | Problems at 390 (shots 01 to 05) |
|---|---|---|
| Details (`/edit`, shared `EventForm`) | `events.name`, `timezone`, `ask_child_name` | Old step bar with two amber lines; three-line explanations; title "Event details" (volunteer's is "Volunteer event details") |
| Meeting times | `saveMeetingTimes`; draft saves as you go; published shows "Save meeting times", locks the other schedule once anyone booked, names booked meetings the new times leave out with "Email each a link" or "I'll contact each one myself" (default: email, or contact when too few open times), and emails everyone when a one-day date moves | Breaks as stacked boxes with red "Remove Break"; a four-line intro; "Time between meetings" as a dropdown |
| Where you'll meet | `saveMeetingPlace`; draft saves partially until booked; published has "Save"; **no email on a change** | About 30 lines of always-open explaining text; "tick" in the waiting-room error and the Zoom steps |
| More options (weekly) | Days off, booking window, contact email, each saving itself | Three cards that each save, but one bar under the last |
| Publish (event page) | Contact email; the four "When you publish" lines; one-at-a-time block from `org_publish_reason` | Publish button inside the card; the block says "plan" |
| Published (`/conferences?tab=`) | Copy link, QR code, preview, "Your meetings", tabs for each part | Sideways tabs (L12); "← Back to Spring conferences" (L24) |

Unpublishing exists today, in Event settings (`page.tsx`: "Once live, unpublishing is in event settings"), so the
Publish line can say so (K9).

**Stored values a new screen would start showing (E13).** None: every screen shows the fields today's pages show. Two
counts to run read-only before merging, to size the notes already drawn: weekly copies with `waiting_room_confirmed =
false` and a link (shot 41), and accounts whose last conference had a room (shot 40).

## 2. What changes and what stays

**Changes (layout and words only)**
- The volunteer step bar, pinned bar, drawer, Segments, ChoiceRows, and Info (ⓘ) are used for conferences.
- One save status feeds both the step bar and the pinned bar (K2).
- Breaks move into a drawer, listed as rows with Edit.
- Explaining text goes behind ⓘ.
- Publish gets the volunteer Publish shape, with the one filled button in the pinned bar.
- Once published, Meeting times and Where you'll meet open as their own step pages ("← Spring conferences", "Save
  changes") instead of tabs. Each save does exactly what today's tab does.
- Words: "families", "check", "package", one label per field; the waiting-room box says why it matters (K3).

**Stays exactly as today:** the steps and their order, One day / Every week with today's "Paid package" note, every
field and limit, every save and when it happens, partial place saves in a draft, the schedule lock once booked (today's
words: "8 families have booked, so this stays one day", "Need more times? Make a weekly copy"), the left-out choices,
default, and words, the automatic email when a one-day date moves, no email on a place change, the waiting room still
required for video, the contact email on Publish for one day, the QR code, and the booking rules.

## 3. How each step maps to the volunteer pattern

| Pattern rule (`docs/event-setup-pattern.md`) | Conferences | Where drawn |
|---|---|---|
| 1. First screen is step 1 | "Conference details", Step 1 of 4 | 10–14 |
| 3–5. One tracker, words for status | Volunteer step bar with `SETUP_STEPS.meeting`; More options only when weekly (5 steps) | every draft shot |
| 6. Event settings one link away | Same link, same place | every draft shot |
| 7. Back never jumps forward | No back link in a draft; "← Spring conferences" once published | 60–63 |
| 8–9. Same layout, title is the step name | "Conference details" (as "Volunteer event details") | all |
| 10–11. Saves itself, "Not saved yet" | "Saves as you go", "Next: …", outlined until the step has what it needs | 10, 20, 31 |
| 12. Nothing red until a try | Red only after leaving a box empty or pressing Next | 12, 24, 25, 36 |
| 13. Bar never covers the box; keyboard | Errors and boxes above the keyboard; the drawer's overlay covers the pinned bar | 13, 27, 28, 37–39, 43, 52, 63 |
| 14. Publish names the first missing thing | "Add where you'll meet" | 50 |
| 15. "When you publish" | One line plus ⓘ | 51 |
| 16. One main button | The bar's button only | all |
| 18–19. Event page is home | Booking page card, Your meetings, setup rows | 55, 56 |
| 21. Changes after people signed up | "Save changes" and "People who booked see no change until you save" (today's words); no new email offer | 60–63 |

**Where it can't follow, and why** (logged as owner decisions if the reviewers or the owner ask):
- **D1. Details has no date or place.** One day vs weekly and in person vs video decide what's asked, so they stay on
  their own steps (today's layout, decisions 2026-11-07).
- **D2. Published step pages, not live drawers.** A conference has two settings areas, so each opens its own step page
  with a Save bar, doing what today's tab does.
- **D3. The step name stays "Meeting times",** shared with meetings (L5).

## 4. Every state (390 light unless named)

| # | State |
|---|---|
| 01–05 | Today: Details, Meeting times, Where you'll meet, Publish, published Conference setup |
| 10 | Details, empty (shorter: no intro, one-line hints, K10) |
| 11 | Details, filled and saved |
| 12 | Details, name left empty: "▲ Fill this in" under it |
| 13 | Details, keyboard on Event name; both bars "Saving…" |
| 14 | Details with the one-conference-at-a-time line, calm, behind ⓘ |
| 20 | Meeting times, empty: "No times yet" |
| 21 | Filled and saved, 10 times (also dark and 1440) |
| 22 | Saving: both bars "Saving…" |
| 23 | Couldn't save: step bar "Not saved", pinned bar one line "◆ Not saved" with Try again as the main button (K2) |
| 24 | Last meeting before the first: "Pick a time after 3:00 PM"; the pair stays aligned |
| 25 | Next pressed with no day or hours |
| 26 | Add a break drawer, empty; its overlay covers the pinned bar (K7) |
| 27, 28 | Drawer with the keyboard on Name, and the number pad on "How long (minutes)" |
| 29 | A break outside the hours; Starts and How long stay aligned (K7) |
| 30 | Every week: dates stacked, day buttons in one row, "6 times each week", "Mon, Jan 11 – Fri, May 28", "Each Tue and Thu · 3 times · 3:30 PM – 4:25 PM", the times (K8, E10) |
| 31–35 | Where you'll meet: empty; in person and video saved (32, also dark and 1440); in person and phone; saving; couldn't save (K2) |
| 36 | Next pressed with four problems, each under its box; "Fix the 4 boxes marked ▲" (also dark) |
| 37–39 | Keyboard on Room and directions, Meeting link (error above the keyboard), Passcode |
| 40 | Room filled in from the last conference: "◆ From Winter conferences" under the box; step bar "Check the room"; pinned bar "Check the room, then Next saves it" (K2) |
| 41 | A weekly copy: step bar "Copied: check it", pinned bar "Copied · Check it", the waiting room unchecked with its note (K2) |
| 42, 43 | More options; keyboard on the contact email with "Check the email address. It needs an @" |
| 44 | More options, a save failed: one bar for its three saves, "◆ Days off not saved" and Try again (E8) |
| 50 | Publish, not ready |
| 51 | Ready: "When you publish, your booking page goes online. Nobody is emailed, and you can unpublish later" (K9) (also dark and 1440) |
| 52 | Ready, keyboard on the contact email |
| 53 | One conference at a time, shorter: one line plus ⓘ, "Open Winter conferences" outlined, no filled button (K10) |
| 54 | Publishing… |
| 55, 56 | Published: Copy booking link, then "✓ Copied" (announced); "Your meetings" with no new count |
| 60 | Published, room changed: pinned bar "◆ Not saved yet · People who booked see no change until you save", "Save changes"; no email (also dark and 1440) |
| 61 | Saved: "✓ All changes saved" |
| 62 | Published, new hours leave 2 meetings out: today's panel, words, and default ("I'll contact each one myself", since only 1 open time is left); "Every week" locked with today's words; bar "Save, I'll contact 2 people" |
| 63 | Published, new video link, keyboard up; no email offer |

Not drawn (same as the shots named): tablet 820 (the phone layout up to 1023 px), the phone on its side (checked at
build), offline (the shared bar's "Offline"), and the day-off drawer (the break drawer's shape).

**Announced to screen readers (K5).** Anything that appears while editing: the times summary and its chips (a polite
live region on the preview card), the "don't fit" panel (a labeled region, polite), each box's error (tied to its box
with `aria-describedby`, as `FieldProblem` does), both bars' status (`role="status"`), "✓ Copied", and the drawer (a
named dialog: "Add a break").

## 5. Words

Brand voice: no exclamation points, Oxford comma, no periods on labels, hints, or one-line notes. "Families" for who
books, "you" for the teacher, "check" (never "tick", E9), "package" (never "plan"), one label per field, the same on the
draft and the published page. Today's words are kept wherever the rule above keeps the behavior (left-out panel,
schedule lock, "People who booked see no change until you save").

| Where | Words |
|---|---|
| Details | "Conference details"; "Event name" · "Families see it on your booking page"; "Event time zone"; "Families give their child's name" · "One meeting per child"; "Only you and co-hosts see family details ⓘ" |
| One at a time (Details) | "Your Free package publishes one conference at a time. Winter conferences is published until it ends Jan 21 ⓘ" |
| Meeting times | "Your hours become the times families book · Central Time"; One day · "Like fall or spring conferences"; Every week [Paid package] · "The same times each week"; "Conference day", "First meeting starts", "Last meeting ends by", "Meeting length", "Time between meetings", "Breaks", "+ Add a break"; weekly "First day", "Last day", "Weekly hours", "6 times each week", "Each Tue and Thu · 3 times · 3:30 PM – 4:25 PM" |
| Add a break | "Add a break" · "No one books during a break"; "Name (optional)" · "Like Dinner. Families see it as a gap in the times"; "Starts"; "How long (minutes)"; Cancel, "Add break" |
| Where you'll meet | "How will you meet?" · "Check all that work. With more than one, each family picks"; "School", "Address", "Room and directions"; "Meeting link"; "Test the link"; "Passcode (optional)"; "My meeting has a waiting room, so the next family waits until I let them in" · "Without one, a family could join while you're still meeting with another"; ⓘ "Use one meeting link for the whole evening, with its waiting room on" (K3) |
| Errors | "Fill this in"; "Pick a time after 3:00 PM"; "Pick a time between 3:00 PM and 7:00 PM"; "Paste the whole link. It starts with https://"; "Just the passcode, with no spaces"; "Set up your meeting with a waiting room, then check this" (E9, also in `actions.ts:332`); "Check the email address. It needs an @" |
| Pinned bar | "Saves as you go", "Saving…", "✓ Saved", "◆ Not saved" + Try again, "◆ Days off not saved" + Try again, "◆ Not saved yet · Add your day and hours", "◆ Check the room, then Next saves it", "◆ Copied · Check it", "Next: Where you'll meet →" |
| Publish | "◆ Add where you'll meet · Everything else can wait"; "Your booking page"; "Preview the booking page"; "Contact email (optional)"; "When you publish, your booking page goes online. Nobody is emailed, and you can unpublish later ⓘ"; "Publish and open booking" |
| One at a time (Publish) | "One conference at a time"; "Your Free package publishes one at a time. Publish this one after Winter conferences ends Jan 21 ⓘ" (ⓘ: "Your draft is saved, and you can keep setting it up. Need two at once? Write to us at [address]"); "Open Winter conferences"; bar "Can't publish yet · Your draft is saved" |
| Published | "✓ Published. Families can book now" · "Nobody was emailed. Share your link when you're ready"; "Copy booking link" → "✓ Copied"; "QR code"; "Your meetings"; "Meeting times", "Where you'll meet", "Event settings" |
| Published step pages | "← Spring conferences"; "◆ Not saved yet · People who booked see no change until you save", "Save changes"; "✓ All changes saved"; today's left-out panel ("2 booked meetings don't fit these times", "What should happen to these 2 meetings?", "Email each a link to pick a new time", "I'll contact each one myself (their times stay as booked)", "Only 1 open time is left for 2 people, so the first to answer would get it", "Save, I'll contact 2 people") |

**Phone text budget (L37).** Explaining lines at 390, before → after: Details 9 → 3; Meeting times 10 → 3; Where you'll
meet (in person and video) about 30 → 8; Publish 6 → 2; one at a time 4 → 1.

## 6. Copying and "[new date]"

Conferences aren't copied with Copy event today, so no conference text carries "[new date]". The two copies that exist
are drawn as today's behavior with clearer status: "Make a weekly copy" (41: the waiting room must be checked again, as
the copy already sets it false) and the room filled in from the last conference (40).

## 7. Rules families meet, and where they see them (L42)

Unchanged rules; named here for the booking page (out of scope): one meeting per child (or per family with child names
off) in the booking form, the booking window on the calendar (weekly), and the times themselves. The teacher sees the
one-at-a-time rule on Details and Publish (14, 53).

## 8. Build notes

**Shared with volunteer setup (reuse, don't copy):** `SetupSteps` (its volunteer branch opened to conferences by event
type), `SetupBar`, `SetupDrawer`/`DrawerFoot`, `Segments`, `ChoiceRows`, `Info`, the copy button with "✓ Copied",
`enterMoves()`, keyboard insets, `pending-edits` (`useLeaveGuard`), `DateField`, `TimeField` (end times pass `after`),
`NumberInput`, `missing()` on every page's main read.

**Same saves (CS2).** The step pages call today's actions unchanged: `saveMeetingTimes` (with `part`, `reschedule_event`,
the left-out choice and `shownLeftOut`) and `saveMeetingPlace` (with `partial` for drafts). The published pages reuse
today's `SaveCancel` logic under the shared bar. No new action, database function, or email. The one save status (K2)
is the page's own state passed to both bars; More options gathers its three self-saving cards' statuses into one (E8),
naming the part that failed.

**Breadcrumb.** Published step pages show "← Spring conferences" where volunteer step pages put it; the event page shows
"← My events". No "Back to", and never two back links.

**Other kinds unchanged (E4).** Conference words come from `words(kind)` in `src/lib/kind-words.ts` (a conference set).
Meetings keep main's step bar, "people", "Meeting setup", the tabs, and "Event details". Band contests keep main's step
bar and Duplicate event. Volunteer events change nothing. A unit test asserts each kind's words.

**Wording in stored messages.** `actions.ts:332` changes "tick" to "check" (E9), conferences only. The one-at-a-time
message comes from `org_publish_reason`, shared by every kind, and says "plan": see the owner question.

## 9. Lessons applied

| # | Lesson | Where it's covered |
|---|---|---|
| 1 | Scope and size | Top; one round after the light check; one owner question |
| 2 | Know today before drawing (L8, E13) | Section 1, with today's behavior kept row by row |
| 3 | Saves change only their own field (E12, S1) | No save changes in this piece (CS2). Splitting `saveMeetingPlace` is filed as an issue |
| 4 | Changes after families booked (L43, L11) | **Not applied: new behavior (CS2), filed as an issue.** The published pages keep today's "People who booked see no change until you save" and today's left-out choices (60–63) |
| 5 | One family, several children (E15) | No family counts shown (none today); counting is filed with item 4 |
| 6 | Rules shown before families choose (L42) | Section 7 |
| 7 | Phone basics (L12, L21, L37, L40) | No tabs (05 vs 60); weekly dates stacked (30); keyboard shots; text budget in section 5 |
| 8 | One way back (L24, CD4) | Section 8, Breadcrumb |
| 9 | Other kinds unchanged (E4) | Section 8 |
| 10 | Built matches approved (L44) | Section 4: empty, saving, failed, errors, keyboard, dark, 1440 |
| 11 | Words | Section 5 |
| 12 | No Docker or local Supabase | Throwaway pages only |

## 10. Out of scope, filed as GitHub issues

From the light check's behavior findings, left out of the screens by CS1 and CS2: K1 several evenings on Free, K4 the
left-out default, K6 auto-fixing "https://" and spaces, E1 co-hosts and booked names, E2 and E5 emailing families about
a change, E3 unchecking a way to meet someone booked, E4 changing length after booking, E6 counting upcoming bookings and
families, E7 "From Winter conferences" on a shared account. Earlier: Copy event for conferences (5, Later), splitting
`saveMeetingPlace` (E12, 6, Later), and the meetings page redesign (4, Later).

## 11. Owner question

1. **"Plan" in the one-at-a-time message.** It comes from one database message that every kind shares, so fixing it to
   "package" (brand voice) changes the words for volunteer events and band contests too. **Recommendation: fix it for
   every kind,** with a security test for each kind's message. It's wording only. If not, conferences keep "plan" like
   the rest, and shots 14 and 53 change to match.

## 12. Self-check (docs/design-lessons.md)

Pass on every screen, light, dark, and 1440: L1 (numbers from one sample), L2 (every state), L3, L5, L6 and L27 (dark),
L7, L9, L10, L12 (no sideways scroll measured; 44 px targets; status in words), L13, L14 to L18, L21, L24, L29, L30,
L33, L37, L38, L40, L41, L42, L44. Planned at build: L35 (focus ring), L40 on real phones, K5 announcements tested with
VoiceOver and TalkBack. L43 and L11 don't apply (CS2). `npm run lint` and design-lint pass with the mock pages in place.
