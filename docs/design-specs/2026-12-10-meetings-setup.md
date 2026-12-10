# Meetings setup, phone first

**Scope (owner, M1 "Match conferences", `docs/design-decisions/2026-12-10-meetings-setup.md`): Meetings (event type
`meeting`) move onto the phone-first setup that parent-teacher conferences got on 2026-12-09.** The volunteer-style step
bar, Details, Meeting times, Where you'll meet, More options (weekly), Publish, and the moment right after publishing;
once published or booked, the same step pages with Save instead of today's tabbed "Meeting setup" page; and the Meetings
card on the event page, with spacing standard SP1. The booking page and Your meetings are out of scope.

**Rule: interface only (as CS1 and CS2).** Same fields, rules, saves, emails, defaults, and choices as today's Meetings
code. Meetings keep their own words: "people" who book, "person" for one, no child's name. New behavior found along the
way is listed in section 10, not drawn.

Phase: **Design**, round 2: the panel's fixes under M2 "Keep it a match" (section 13; report
`docs/design-reviews/2026-12-10-meetings-setup-mockups.md`, handling in `docs/design-decisions/2026-12-10-meetings-setup.md`).
Mock-ups: `docs/design-reviews/2026-12-10-meetings-setup-mockups/`
(`00-overview.png` is the contact sheet; 01 to 09 are today's real pages at 390). Throwaway routes (git-ignored):
`/qa/meetings-setup-mockups?s=<state>` renders copies of the built conference components with Meetings words, and
`/qa/meetings-setup-mockups/ev/<id>` is a copy of the real event page with the three Meetings gates switched on, served
from a fake database. Made-up counselor (Jordan Ellis), school (Cedar Ridge High), and people only.

Sample (L26), worked out with the app's own `meetingStarts` and `meetingSummary`: "College counseling", Wed, Jan 20,
2027, 8:30 AM to 12:00 PM Central, 20-minute meetings, 10 minutes between, a "Senior assembly" break 10:00 for 30
minutes, so 6 times (8:30, 9:00, 9:30, 10:30, 11:00, 11:30; last ends 11:50). Published with 4 booked (Ava Lopez 8:30,
Minh Nguyen 9:00, Jacob Reyes 11:00, Ella Brooks 11:30). Weekly: "Senior check-ins", Mondays and Wednesdays 2:00 to 3:30
PM, 30 minutes, no gap, Mon, Jan 11 to Wed, May 26, 2027, so 3 times a day and 6 each week; days off Jan 18 and Mar 15.

## 1. Today, read from the page and the database (L8, L47)

Read from `conferences/page.tsx`, `times/`, `place/`, `options/`, `step-page.tsx`, `conference-forms.tsx`, `load.ts`,
`edit/page.tsx`, `new/page.tsx`, `_components/event-form.tsx`, the event page (`[eventId]/page.tsx`, `layout.tsx`),
`src/lib/setup-steps.ts`, `src/lib/conferences.ts`, `src/lib/kind-words.ts`, `src/lib/event-types.ts`, and the newest
migrations by grep (`org_publish_reason` in `20270228000000_package_publish_message.sql`, `plan_tiers` in
`20261223000000_packages.sql`, `book_conference` in `20261222000000_meetings.sql`, the footer change in
`20261228000000_reschedule_meetings.sql`). Every decision log on meetings and conferences was read
(2026-11-07-meetings, 2026-11-08-meetings-start, 2026-11-08-meetings-steps, 2026-11-08-setup-alignment,
2026-12-09-conference-setup, 2026-12-10-conference-booking, 2026-12-10-meetings-setup), and all 447 GitHub issues (REST).

| Step | What it does today (kept exactly) | Problems at 390 (shots 01 to 09) |
|---|---|---|
| New (`/new?type=meeting`, `FirstStep` + `EventForm`) | Name, time zone, description; "Save and continue"; trial note when the package lacks meetings | Old step bar preview; three-line intro; "Description" box (shot 01) |
| Details (`/edit`, `EventForm`) | `events.name`, `timezone`, `description`; **no child's name for meetings** (`book_conference`: a meeting never asks) | Long time-zone hint; a privacy note that says "seen only by you and your co-hosts" (`event-form.tsx:231`), no longer true since the footer change (CK1: Hosts on the account and this event's Co-hosts) |
| Meeting times (`StepPage` + `MeetingTimesForm`) | One day / Every week; no "Paid package" badge on Every week ("Meetings always need a plan", `conference-forms.tsx:375`); weekly note when the package has no weekly hours; time between and breaks on this step (2026-11-09) | Stacked break boxes with red "Remove Break"; time between as a dropdown; hint "A single day of meetings." with a period (shot 03) |
| Where you'll meet (`MeetingPlaceForm`) | In person, video, phone; room "Filled in from your last event" from any conference or meeting on the account (`load.ts`); waiting room required for video; **no email on a change** | About 30 lines of open text; "Tick that your meeting…" (`conferences.ts:226`); "Some{w.families}" renders "Somepeople" (`conference-forms.tsx:1101`, missing space) (shot 04) |
| More options (weekly only) | Days off, how far ahead people book, contact email, each saving itself; one-day meetings have no More options and the contact email is on Publish (2026-11-09) | "Optional. Everything here can wait… Skip to Publish" intro; three cards with one bar (shot 05) |
| Publish (event page `PublishPanel`) | Contact email (one day); "When you publish:" four lines from `publishEffects`; package blocks from `org_publish_reason` | Filled "Publish event" inside the card; "Optional: add a co-host…" line; blocks say "plan" (shot 06) |
| Published | `?published=1` shows the same event page; Meetings card with "Change times or place" and "Your meetings"; fullness bar (shots 07, 08) | No "just published" moment; "Change times or place" opens the tabbed page |
| Published or booked setup (`/conferences`) | Tabbed "Meeting setup": Meeting times / Where you'll meet / Days off (weekly) with Save buttons; contact card that saves itself. Meetings stay here because `conferences/page.tsx:70` redirects only non-meetings | Sideways tabs (L12); "← Back to College counseling" (shot 09) |

**Rules shared with conferences** (the same `saveMeetingTimes` and `saveMeetingPlace`): the schedule locks once anyone
booked ("4 people have booked, so this stays one day", "Need more times? Make a weekly copy"); booked meetings a new
schedule leaves out are named with "Email each a link" or "I'll contact each one myself" (default email, or contact
when fewer open times are left: deliberate, closed #423); a moved one-day date emails everyone; a place change emails
nobody (#418 open). The 30-day deletion and "one upcoming meeting per person, by email, plus up to three others" are in
`20261222000000_meetings.sql`.

**Packages (`plan_tiers`).** Free includes conferences only, so a Free account tries meetings (trial note) and can't
publish them. Schedule Command and up include meetings with weekly hours. One-at-a-time applies to conferences (Free) and
volunteer events (Schedule Command), never to meetings in any stock package; only an admin-made package could set it.
`org_publish_reason` still says "plan" in every message except one-at-a-time (CS3 fixed that one).

**Stored values a new screen would start showing (E13).** None. Every screen shows fields today's pages show.

## 2. What changes and what stays

**Changes (layout and words only)**
- Meetings use the built conference parts: `ConferenceDetailsForm`, `ConferenceTimesForm`, `ConferencePlaceForm`,
  `ConferenceOptions`, `ConferencePublishStep` / `ConferencePublished`, `DraftBar` / `LiveBar`, with the volunteer step
  bar (`SetupSteps conference`) and SP1 spacing.
- Breaks in a drawer, listed as rows with Edit; time between as Segments; explaining text behind ⓘ.
- Publish gets the conference Publish shape, with the one filled button in the pinned bar, and a just-published moment.
- Once published or booked, Meeting times, Where you'll meet, and More options open as step pages ("← College
  counseling", "Save changes"), and the tabbed page goes (its redirect covers meetings too).
- The event page's published Meetings card shows Your meetings, Meeting times, Where you'll meet, and More options, as
  the built conference card does (D4 dropped under M2).
- Words: "people", "check", "package", one label per field; the "Somepeople" join fixed; the privacy line made true.

**Stays exactly as today:** four steps for one day and five for weekly, every field and limit, every save and when it
happens, partial place saves in a draft, the room carried from the last meeting or conference, the schedule lock and its
words, the left-out choices, default, and words, the automatic email when a one-day date moves, no email on a place
change, the waiting room required for video, the contact email on Publish for one day and in More options for weekly,
the QR code, the booking rules, no "Paid package" badge on Every week, and the Description staying in Event settings.

## 3. How each step maps to the conference design

| Step | Conference (built) | Meetings | Shots |
|---|---|---|---|
| Details | "Conference details", name, time zone, child's name checkbox, privacy ⓘ | "Event details" (D1), name, time zone, privacy ⓘ; no child's name | 10–15 |
| Meeting times | "Conference day", One day "Like fall or spring conferences", Every week [Paid package] | "Day", One day "A single day of meetings", Every week with no badge; weekly package note in today's words | 20–31 |
| Where you'll meet | "School", "Families come to your room" | "Place name (optional)", "People come to your office or room"; Place picker example "For example, Main Street Office" | 32–40 |
| More options | Weekly: days off, how far ahead, contact | The same; "How far ahead" boxes stack on phones (D3) | 42–44 |
| Publish | Not ready, one at a time, ready, publishing | The same; package blocks for "doesn't include meetings" and "doesn't include weekly hours" | 50–55, 59 |
| Published | "✓ Published. Families can book now" | "✓ Published. People can book now"; More options row shows "Contact email" for one day (CB5) | 56–58 |
| Published step pages | LiveBar, Save changes, left-out panel | The same, with people words | 60–65 |
| Event page | Your meetings and three outline buttons beside the summary | The same (D4 dropped under M2); SP1 | 70–75 |

### Differences from the conference design, and why

- **D1. Title "Event details", not "Meetings details".** "Meeting details" would read as one meeting's details, and the
  event holds many meetings (L5). Today's title is "Event details" too, so nothing new to learn.
- **D2. No child's name, and a different privacy ⓘ.** `book_conference` never asks a child's name for a meeting. The ⓘ
  says what the database does for meetings: "People see only the open times, never who else booked", "Each person books
  one upcoming meeting, by their email, and can add up to three others", "Names, contact details, and notes are deleted
  30 days after each meeting". The visible line "Only your account's Hosts and this event's Co-hosts see who booked"
  matches the Your meetings footer since `20261228000000_reschedule_meetings.sql` (CK1). Conferences' Details line still
  says "Only you and co-hosts see family details" (section 10).
- **D3. "How far ahead people book" stacks on phones.** Conferences never show it on Details or Times, and at 390 the
  two side-by-side selects cut "12 hours ahead" to "12 hours aheac" (seen while checking 44). Stacked below 640 px,
  side by side from 640.
- **D4. Dropped (M2).** The designer had the published Meetings card stack its buttons under the summary, because
  beside it they squeeze the summary at 1440. The owner kept the cards matching; the squeeze is in issue 448 for both
  kinds, so 70 and 71 show it at 1440 as the built conference card does.
- **D5. No "Paid package" badge on Every week.** Today's Meetings code hides it on purpose: every package that has
  meetings has weekly hours, except an admin-made one, which gets today's note in place (31).
- **D6. One-at-a-time is drawn only by reference.** No stock package limits meetings to one at a time, so the block
  isn't shot; if an admin-made package sets it, the conference block shows with "One meetings event at a time".
- **D7. Place words.** Conferences ask for a "School"; meetings ask for a "Place name (optional)" with "Place address"
  and "Room and directions", matching today's Meetings labels in shorter form.
- **D8. Words that differ by kind only:** people/person for families/family, "your office or room", "work phone",
  "organization" in the Zoom steps, and "Like Lunch" in the break hint.

## 4. Every state (390 light unless named)

| # | State | How it's reached |
|---|---|---|
| 01–09 | Today: new, Details, times, place, More options, Publish, event page, event day, tabbed setup | Real pages, fake database |
| 10 | Details, new (390, 820, 1440, 390 dark) | New meeting |
| 11 | Details, filled and saved | Name typed |
| 12 | Name left empty | Focus and leave the name |
| 13 | Keyboard up on Details | Name focused, 300 px keyboard over 390 × 844 |
| 14 | Trying meetings on a package without them | Free account: "You're trying meetings. Publishing them needs a package that includes meetings ⓘ" |
| 15 | Saving | Typing in the name |
| 20 | Meeting times, empty | Nothing set |
| 21 | Filled and saved (390, 820, 1440, dark) | Sample one day |
| 22, 23 | Saving, failed with Try again | Change Meeting length |
| 24 | Last meeting ends before the first starts | "8:00 AM" |
| 25 | Missing after Next | Next with nothing set |
| 26, 27, 28 | Break drawer, keyboard up in it, "Fill this in" on Starts | + Add a break |
| 30 | Every week (390, 1440, dark) | Senior check-ins |
| 31 | Weekly on a package without weekly hours | "Counseling Basics" made-up package |
| 32–37 | Place empty, filled (390, 820, 1440, dark), video only, saving, failed, errors after Next (and dark) | |
| 38, 39 | Keyboard up on the room, and on a bad link with its error | |
| 40 | Room filled from the last event ("From Fall advising…") | |
| 42–44 | More options (weekly), keyboard on the contact email, a failed save | |
| 50–55 | Publish not ready, ready (390, 820, 1440, dark), keyboard on contact, package has no meetings (and dark), package has no weekly hours, publishing | |
| 56–58 | Published (390, 820, 1440, dark), copied, weekly | |
| 59 | Unpublished with people booked: the Publish step with "Your meetings · 4 booked" | |
| 60–65 | Published step pages: place changed (390, 820, 1440, dark), saved, times leave 2 booked out, keyboard on the link, schedule locked, More options for one day | |
| 66 | Today's "someone just booked" refusal (M2, panel 28) | The page loaded before Ella Brooks booked 11:30; ends by 11:30 AM, Save changes |
| 67, 68 | Publish waits for the contact email ("Saving…"), and stops at the box when its save fails (M2, panel 19) | Type the email, then Publish at once |
| 69 | Waiting-room error with "How" open (M2, panel 5) | Next with the box unchecked, then How |
| 70–74 | Event page published (390, 820, 1440, dark), event day (390, 1440, dark), draft opens the Publish step, just published, weekly draft | Copy of the real event page |
| 75 | **Today's behavior, not a design:** a published weekly event on a Thursday (meetings are Mondays and Wednesdays) shows event day and "Run meetings" (390, 1440, dark). Issue 449 | Senior check-ins, Nov 30 to May 26 |

## 5. Words

Brand voice: no exclamation points, Oxford comma, no periods on labels, hints, or one-line notes. "People" for who
books, "person" for one, "you" for the organizer, "check" (never "tick"), "package" (never "plan"), one label per
field, the same on the draft and the published page. Meetings get the conference word set (`words("conference")`:
check, package, Canceling) in place of the main set they use today.

| Where | Words |
|---|---|
| Details | "Event details"; "Change the kind of event"; "Event name" · "People see it on your booking page"; "Event time zone"; "Only your account's Hosts and this event's Co-hosts see who booked ⓘ" |
| Meeting times | "Your hours become the times people book · Central Time"; "When can people meet with you?"; One day · "A single day of meetings"; Every week · "The same times each week"; "Day", "First meeting starts", "Last meeting ends by", "Meeting length", "Time between meetings", "Breaks", "+ Add a break"; "6 times · 8:30 AM – 11:50 AM" · "Wednesday, Jan 20 · the times people can book" |
| Add a break | "Add a break" · "No one books during a break"; "Name (optional)" · "Like Lunch. People see it as a gap in the times"; "Starts"; "How long (minutes)"; Cancel, "Add break" |
| Weekly note | "Your Counseling Basics package doesn't include weekly hours. You can set them up now. To publish them, write to us at [address] about an upgrade." (today's sentence, "plan" → "package") |
| Where you'll meet | "In person, on video, by phone, or any mix"; "How will you meet?" · "Check all that work. With more than one, each person picks"; "People come to your office or room"; "People join your Zoom, Meet, or Teams"; "You call the number each person gives"; "Place name (optional)", "Place address", "Room and directions" · "In each person's confirmation and reminder"; "People wait outside your room ⓘ"; "Meeting link" · "Never on your public page. People get it when they book"; "Use one meeting link for the whole time (8:30 AM – 11:50 AM), with its waiting room or lobby on"; box "The waiting room or lobby is on for this link" · "So the next person waits until you let them in"; "How to turn it on ⓘ"; "People give the number to call when they book ⓘ" |
| More options | "All optional, now or later"; "Days off"; "How far ahead people book" · "At least", "Up to" · "People see these limits when they pick a time"; "Contact email (optional)" · "Shown only when every time is booked, so people can ask about another" |
| Errors | "Fill this in"; "Pick a time after 8:30 AM."; "Paste the whole link. It starts with https://"; "Turn on the waiting room or lobby, then check this box" with "Or uncheck Video"; "Check the email address. It needs an @" |
| Pinned bar | Place draft with problems: "◆ Everything else is saved · Fix the 3 boxes marked ▲" (the partial save); "Saves as you go", "Saving…", "✓ Saved", "◆ Not saved" + Try again, "◆ How far ahead not saved" + Try again, "◆ Not saved yet · Add the event name", "Next: Meeting times →" |
| Publish | "◆ Add where you'll meet · Everything else can wait"; "Your booking page"; "Preview the booking page"; "When you publish, your booking page goes online. Nobody is emailed, and you can unpublish later ⓘ" (ⓘ: "One upcoming meeting per person, and people see only open times", "Each person gets a confirmation…"); "Publish and open booking"; while the contact email saves, bar "Waiting for your contact email · Publishes once it saves"; if it fails, bar "◆ Not published yet · Contact email didn't save" and box "▲ Not saved. Check your connection, then try again"; "Can't publish yet · Your draft is saved"; unpublished with bookings: "Unpublished" · "Your booking page is hidden and new bookings are stopped. The 4 people who booked keep their times, and nobody was emailed. They get no reminder while it's unpublished", "When you publish again, your booking page goes back online. Nobody is emailed", bar "Unpublished · 4 booked" + "Publish again" |
| Package blocks | "Your Free package doesn't include meetings. Upgrade to Schedule Command."; "Your Counseling Basics package doesn't include weekly hours. Upgrade to Schedule Command for them." (both need Q1) |
| Published | "✓ Published. People can book now" · "Nobody was emailed. Share your link when you're ready"; "Copy booking link" → "✓ Copied"; "QR code"; "Your meetings"; rows "Meeting times", "Where you'll meet", "More options", "Event settings" |
| Published step pages | "← College counseling"; Meeting times: "◆ Not saved yet · People who booked see no change until you save", "Cancel", "Save changes", "✓ All changes saved". Where you'll meet with people booked, right under the box that changed: "The 4 people who booked aren't emailed, and their calendar invites keep the old room. Reminders not sent yet get the new one. See the 4 people who booked" ("link" under the link box when the link or passcode changed; the last words link to Your meetings), bar "◆ Not saved yet · Nothing changes until you save", after saving "✓ Saved. The 4 people who booked weren't emailed" + "See the 4 people". Left-out panel: "2 booked meetings don't fit these times", "Email each one a link to pick a new time" · "They keep 11:00 AM and 11:30 AM until they pick", "I'll contact them myself" · "They keep 11:00 AM and 11:30 AM. Nobody is emailed", "After you save, Your meetings lists them first", "Save and email 2 people", bar "◆ 2 don't fit · Not saved yet". Someone just booked: "Ella Brooks booked 11:30 AM after you opened this page, and these times leave it out. Reload to choose what happens to it." with "Reload (loses your changes)" |

**Phone text budget (L37).** Explaining lines at 390, counted from shots 01 to 06 and the mock-ups, before → after (about): Details 8 → 2; Meeting times 9 → 2; Where you'll
meet (in person and video) about 30 → 8; More options 4 → 3; Publish 7 → 2.

## 6. Copying

Meetings aren't copied with Copy event today. "Make a weekly copy" (the locked schedule's link) is today's behavior,
kept as is.

## 7. Rules people meet, and where they see them (L42)

Unchanged from today, on the booking page: one upcoming meeting per email, up to three others, how far ahead (weekly),
the contact email when full, and the times left after breaks and days off.

## 8. Build notes

- Switch the three gates: `layout.tsx` `conference={hasConferences(...)}`; event page `sp1`, the draft/just-published
  early return, and the published buttons use `hasConferences` (the mock's copy changes exactly these three).
- `conferences/page.tsx:70`: drop `!meeting &&` so published or booked meetings go to the step pages; `times/`,
  `place/`, `options/` stop redirecting meetings there; `options/` keeps sending a one-day draft to Publish but shows
  the contact email once published (65).
- `edit/page.tsx` and `new/page.tsx`: meetings use `ConferenceDetailsForm` with the meeting word set and no child's
  name field; Description stays in Event settings (as CB3).
- Words come from `bookingWords("meeting")` and a `kind` prop; no string in the shared parts says "families" unguarded.
- `placeMissing` for meetings: "Choose where you'll meet" → "Add where you'll meet", "Tick that…" → "Check that…".
- The `MeetingTimesForm`, `MeetingPlaceForm`, `DaysOffForm`, `MeetingContactForm`, and the tabbed page are deleted once
  nothing uses them (the "Somepeople" bug goes with them).
- Breadcrumb: "← {event name}" on published step pages, as conferences.
- The server's waiting-room error (`conferences/actions.ts:335`) says "tick" for meetings and "check" for conferences.
  The build changes it to the new words for both: "Turn on the waiting room or lobby, then check this box".
- M2 fixes that land in shared parts (the left-out panel, the place LiveBar words, the waiting-room box and error, the
  video hint, Publish waiting for the contact email, the unpublished Publish step) give conferences the same corrected
  words, with "families" in place of "people". Conferences change in words only (and the Publish wait, a bug fix).
- The place form takes the upcoming booked count and a Your meetings link; with people booked, the note replaces the
  changed box's hint (`role="status"`) and the Saved bar gets a "See the 4 people" outline link (`SetupBar` `action`).
- The waiting-room hours come from `meetingStarts`: first start to last start plus meeting length, never the "Last
  meeting ends by" value.
- Publish waits on the contact email through one shared state (saving, saved, failed) that both the box and the bar
  read; drive it from the save's result, not a `setState` inside an effect (the mock's shortcut fails lint).
- The "someone just booked" refusal returns the reload as `ActionState.link`; render it as a 44 px button in the
  banner that reloads the Meeting times page, and re-read the booked count for the lock line.
- `SetupBar` `draft-saved` needs a partial form: "Everything else is saved · Fix the 3 boxes marked ▲", step bar
  "Partly saved" (37, 39).
- Issues the build leaves open: 418 (email people about a place change), 448 (shared bar and card squeezes), 449
  (weekly event day), 450 (who can read the video link), 451 (keep edits when someone books), 454 (reminders while
  unpublished).

## 9. Lessons applied

| # | Lesson | Where it's covered |
|---|---|---|
| 1 | Know today before drawing (L8, L47) | Section 1, rows kept exactly |
| 2 | Interface only | Section 2; new behavior in section 10 |
| 3 | Changes after people booked (L43) | Today's "People who booked see no change until you save" and left-out panel (60–62); emails on change stay #418 |
| 4 | Rules shown where people choose (L42) | Section 7 |
| 5 | Phone basics (L12, L21, L37, L40) | No tabs (09 vs 60); keyboard shots 13, 27, 38, 39, 43, 52, 63; text budget in section 5; D3 |
| 6 | Same layout as siblings (L15, L18) | Section 3: the conference parts, with differences D1 to D8 |
| 7 | Privacy says who sees it (L16) | D2 |
| 8 | Built matches approved (L44) | Every state in section 4 |
| 9 | No Docker or local Supabase | Fake database and throwaway pages only |

## 10. Out of scope, to file as issues

Already filed, and they apply to Meetings because the code is shared (not refiled): #418 email people when the room,
link, or passcode changes; #419 warn before removing a way to meet someone booked; #421 "From your last event" when the
last room was a colleague's; #422 auto-fix links and passcodes; #441 and #442 (booking page and "8 / 7 times booked");
#447 "Change the kind of event" under 44 px.

New, to file:
- **Pinned bar squeezes its status when the left-out button is long** (62). Now in issue 448 (shared, both kinds), with
  the card squeeze D4 had fixed and the failed-save words ("Not saved. Check your connection, then select Retry" beside
  a "Try again" link, seen in 68).
- **Conferences' Details privacy line is out of date** ("Only you and co-hosts see family details"), since account
  Hosts see bookings too (CK1). Why: conference words, not Meetings.
- **A meetings pass.** `org_publish_reason` offers a "pass" for some kinds; there is none for meetings. Why: pricing.

## 11. Owner questions

1. **"Plan" in the package blocks.** (M2: kept as built for now; in issue 448.) Every `org_publish_reason` message except one-at-a-time still says "plan" ("Your
   Free plan doesn't include meetings", "…doesn't include weekly hours"), and the weekly note on Meeting times says it
   too. They're shared by every kind. **Recommendation: change all of them to "package" for every kind,** as CS3 did for
   one-at-a-time, with a security-test case for each message. Wording only. If not, Meetings keep "plan" in 31, 53, and
   54.
2. ~~Apply D4 to conferences?~~ Answered by M2: no, the cards stay matching and the squeeze is in issue 448.

## 12. Self-check (docs/design-lessons.md)

Pass on every screen, light, dark, and 1440: L1 (numbers from one sample: 6 times, 4 booked, 2 open, 67%), L2 (empty,
saving, failed, errors, booked, blocked), L3, L5 (D1), L6 and L27 (dark shots), L7, L9, L10, L12 (no sideways scroll
measured on every shot; status in words), L13 (one filled button), L14, L15 to L18, L21 (keyboard shots), L29, L30, L33,
L37, L38, L40, L41, L42, L44. Found and fixed in the mock-ups: D3 (cut-off select). D4 dropped (M2). The left-out bar
squeeze is in issue 448. Planned at build: L35 focus ring, L40 on real phones. L11 and L43 as
today (no new emails). `npx eslint` on the mock-up folder: no errors.

## 13. Panel fixes (M2, "Keep it a match")

Only these changed; everything else stays as drawn in round 1, including the shared parts the panel flagged (one event
page, "Needs work", the pinned bar, "plan", Description in Event settings), which are in issue 448. Where a fix lands
in a shared component, conferences get the same corrected words.

| # | Panel finding | What changed | Shots |
|---|---|---|---|
| 1 | 2: unpublished with bookings looked like a fresh draft | A calm "Unpublished" box in Event settings' unpublish words (`edit/page.tsx:406`: hides the page, stops new bookings, times stay booked, nobody emailed); the Publish line says "When you publish again…"; bar "Unpublished · 4 booked" with "Publish again". Your meetings row kept | 59 |
| 2 | 3: a room or link change implied people are told | Above the bar: "The 4 people who booked aren't emailed. Their reminder the day before has the new place ⓘ"; the ⓘ says the calendar invite keeps the old place. Bar "Not saved yet · Nobody is emailed"; after saving "Saved. The 4 people who booked weren't emailed". Emailing them stays issue 418. Meeting times keeps today's line | 60, 61, 63 |
| 3 | 4: the "don't fit" choice contradicted itself | Each option says what it does, as decided 2026-11-08: "Email each one a link to pick a new time · They keep 11:00 AM and 11:30 AM until they pick"; "I'll contact them myself · They keep 11:00 AM and 11:30 AM. Nobody is emailed". "Either way, they stay booked" removed; "Your meetings lists them first after saving" kept. Past three people, "their booked times" | 62 |
| 4 | 5: the waiting-room box had no way forward | Rule kept. The instruction comes first ("Use one meeting link for the whole time, with its waiting room on ⓘ"), the box is "The link has its waiting room on" with the short why kept (K3, CB7) in one voice: "So the next person waits until you let them in. It runs the whole time (…)". Error: "Turn on the waiting room in Zoom, Meet, or Teams, then check this box", then "How ⓘ" (the same Zoom, Meet, and Teams steps) and "Or uncheck Video" (unchecks Video above) | 33, 34, 37, 60, 69 |
| 5 | 19: Publish could beat the contact email's save | Publish waits: the button shows "Saving…" until the email is saved, then publishes. If the save fails, publishing stops, focus goes to the box, and its error adds "Publishing waits for this. Try again, or clear the box" | 67, 68 |
| 6 | 27: the video hint wasn't true | "Never on your public page. People get it when they book" (who else can read it is issue 450) | 33, 34, 39, 60 |
| 7 | 28: "someone just booked" had no screen | Today's refusal drawn as it shows: the form's error box at the top with today's words, the changes kept on the page, nothing saved | 66 |
| 8 | Server "tick" | Build note (section 8): the server error changes to the new words, "check" for both kinds | none |
| 9 | Mock-up slips | Typed text now goes at the end of the room box (820 was scrambled); event-page links show the site's own address (`getOrigin` given the public host), not "localhost"; "At least" and "Up to" stack on 43 (D3) | 33–36, 43, 60, 70–75 |
| 10 | D4 | Dropped: the Meetings card matches the built conference card. D3 kept | 70, 71 |
| 11 | 7: weekly event day | No change (issue 449). Drawn as today's code shows it, labeled as today's behavior | 75 |

**Interpretations.** Item 1: "Publish again" and "When you publish again…" are new button and line words for the
same publish action. Item 2: the note sits above the pinned bar rather than in it, because the bar is already tight
(issue 448); "Cancel" stays (renaming it is in the shared bar issue). Item 4: "Or uncheck Video" is a button that
does what unchecking Video does. Item 5: while waiting the bar still reads "Ready to publish"; only the button changes.

### Light check of the M2 fixes (`docs/design-reviews/2026-12-10-meetings-setup-light-check.md`)

Read before wording: `src/app/api/cron/daily/route.ts` sends one reminder per booking, the day before, only for published
events (`status = 'published'`, `reminded_at` set once), built from the settings when it's sent. Nothing emails people
on a place change (issue 418), and calendar invites already sent aren't updated.

| # | Finding | What changed | Shots |
|---|---|---|---|
| L1 | Live place words weren't true for reminders already sent or calendar invites | One plain note, no ⓘ: "The 4 people who booked aren't emailed, and their calendar invites keep the old place. Reminders not sent yet will have the new one. Tell anyone meeting soon yourself". "link" in place of "place" when only the link or passcode changed (63). The bar says "Nothing changes until you save", so "not emailed" is said once; after saving, "Saved. The 4 people who booked weren't emailed" (the note is gone by then) | 60, 61, 63 |
| L2 | The refusal hid the name, didn't say reloading loses the edits, and the count was old | Today's refusal has the name (`actions.ts:554` builds it from the booking), so it says it: "Ella Brooks booked 11:30 AM after you opened this page, and these times leave it out. Reload to choose what happens to it. Reloading loses your changes here." The lock line reads 4. Behavior unchanged; keeping the edits is issue 451 | 66 |
| L3 | Unpublished didn't say reminders stop | Added: "They get no reminder while it's unpublished" (issue 454) | 59 |
| L4 | 67, 68 said "Ready to publish" while waiting or failed, and named the retry two ways | Bar: "Waiting for your contact email · Publishes once it saves", or "◆ Contact email didn't save · Try again, or clear the box". Publish takes the muted not-ready style (outline) meanwhile, and tapping it goes to the box. The box says "Not saved. Check your connection, then try again", with "try again" as the link. "Saving…" shows once (the step bar); the box's own "Saving…" steps aside while Publish waits | 67, 68 |
| 62 | "Choose above" with an option already chosen; a fragment | Bar "2 don't fit · Not saved yet"; "After you save, Your meetings lists them first" | 62 |
| 37 | "Not saved" when the boxes that passed did save | A draft's partial place save keeps what passed, so the bar says "◆ Everything else is saved · Fix the 3 boxes marked ▲" and the step bar "Partly saved" | 37, 69 |
| Waiting room | Repeated line, Zoom's word, fragments, long help | Instruction once: "Use one meeting link for the whole time (8:30 AM – 12:00 PM), with its waiting room or lobby on". Box: "It's on for this link" · "So the next person waits until you let them in". One trigger, "How to turn it on ⓘ", opens four whole sentences: one meeting from first to last time, then a line each for Zoom, Google Meet, and Microsoft Teams, with no plan limits or setting names. Error: "Turn on the waiting room or lobby, then check this box", with "Or uncheck Video" | 33, 34, 35, 36, 37, 60, 69 |

**Interpretations (light check).** L2: the lock count reads 4 because the build reads the booked count again when the
save is refused; only the count, not the list, so the panel stays as loaded (adding Ella to it is issue 451). The
refusal is four lines on a phone, not two: shorter lost either the name or the warning. L1: "Reminders not sent yet"
assumes the event stays published (L3 says what happens otherwise). The server's waiting-room error (build note,
section 8) takes the new words: "Turn on the waiting room or lobby, then check this box". The 62 bar is still squeezed
(issue 448).

### M3 fixes ("Small fixes, then build")

| # | Finding | Change | Screens |
|---|---|---|---|
| 1 | The live "not emailed" note sat at the bottom, hidden behind the keyboard and bar while typing | The note takes the place of the hint right under the box that changed, so it shows above the keyboard (63): "The 4 people who booked aren't emailed, and their calendar invites keep the old room. Reminders not sent yet get the new one. See the 4 people who booked". Under the link box it says "link" (a passcode change counts as the link). "See the 4 people who booked" links to Your meetings. "Tell anyone meeting soon yourself" is dropped: the link is how they do it. After saving, the bar keeps "Saved. The 4 people who booked weren't emailed" and adds a "See the 4 people" button | 60, 61, 63 |
| 2 | Someone booked mid-edit: no way out but the browser | The refusal ends "Reload to choose what happens to it." with "Reload (loses your changes)", which reloads the Meeting times page. Otherwise as today | 66 |
| 3 | When the contact email failed during Publish, the bar didn't say the event wasn't published | Bar "◆ Not published yet · Contact email didn't save"; the box still says "▲ Not saved. Check your connection, then try again". Publish stays muted and goes to the box | 68 |
| 4 | The waiting-room line said 12:00 PM, but the last meeting ends 11:50 AM; the box label was a fragment | The hours are the real first start to the last meeting's end (8:30 AM – 11:50 AM), worked out from the meeting times, not the "Last meeting ends by" box. Box label: "The waiting room or lobby is on for this link" | 33, 34, 35, 36, 37, 60, 69 |

39 was re-shot too: its bar now shows the light-check partial-save words ("Everything else is saved"), which the old shot
had missed. No other screen changed.

**Interpretations (M3).** In the mock the Reload sits inside the refusal as a link (the shared `FormMessage` link); the
build makes it a full-size (44 px) button in the banner. The room note says "room" because it sits under "Room and
directions". The mock draws the note under the room and link boxes only; the build shows the same note, saying
"place", under the place name or address box when one of those changes, since confirmations and reminders carry them
too. Weekly meetings keep "during your weekly hours" in the waiting-room line. The count in the note and the Saved bar
is people with an upcoming booking (the mock uses 4).

