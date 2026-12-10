# Meetings setup: as built (2026-12-10)

Screenshots of the built Meetings setup, for the review before the PR goes out. Same numbers and names as the
approved mock-ups in `../2026-12-10-meetings-setup-mockups/` (screens 10 and up; 01–09 there are today's pages, and 75
is today's behavior, kept). Main screens at 390, 820, 1440, and 390 dark; states at 390. `00-overview.png` puts the
main screens side by side.

Spec: `docs/design-specs/2026-12-10-meetings-setup.md`. Decisions: `docs/design-decisions/2026-12-10-meetings-setup.md`.

## How they were shot

- Made-up data only: College counseling and Senior check-ins at Cedar Ridge High, counselor Jordan Ellis, people with
  example.com emails. A stand-in database served those rows; no real data, no Docker, no local Supabase.
- From the real pages: 10–12, 20, 21, 24–26, 28, 30, 32–34, 37, 40, 42, 50, 51, 56–62, 64, 65, 69, 70–75.
- From a throwaway page that draws the real built components (`src/app/qa/meetings-setup-built/`, never committed),
  for what needs a save to be slow, fail, or be refused, the phone keyboard, or a package the stand-in database
  doesn't have: 13, 14, 15, 22, 23, 27, 31, 35, 36, 38, 39, 43, 44, 52–55, 63, 66, 67, 68. That page has no menu
  button in its header (the real header shows one).
- Conferences, where the shared fixes show (390): `c-59` unpublished, `c-60`/`c-61` place note and the saved bar,
  `c-62` don't fit, `c-66` someone just booked, `c-10` the details step's privacy line, `c-37` partly saved and the waiting-room words, `c-69` how to turn
  it on, `c-67` publish waiting for the contact email, `c-68` the contact email didn't save. 59–62 from the real
  pages, the rest from the throwaway page.

## Where the build differs from the mock-ups

1. **66, c-66 (someone just booked):** "Reload (loses your changes)" is a 44 px outline button under the message,
   not a link inside the sentence. The brief asked for a Reload button, and it's a page-sized action on a phone.
   Pressing it keeps the Save bar on screen while the page reloads; if the person stays (another question on the page
   stopped the reload), the button works again after a few seconds.
2. **53, 54 (package doesn't include it):** the message says "plan" ("Your Free plan doesn't include meetings"),
   because it comes from the database (org_publish_reason). Changing it needs a database update, issue 448, out of
   scope.
3. **69, c-69 (how to turn on the waiting room):** two lines added after the Zoom line, beyond the approved four
   sentences: "Free Zoom meetings end after 40 minutes, so use a paid or school account for a longer time." and
   "Turn off "join before host" so nobody starts the meeting without you." Today's page had them (engineer 4).
4. **62 at 390:** the bar's left side wraps to four short lines ("2 don't fit · Not saved yet") next to the two
   buttons. The mock-up does the same; left as approved.
5. **70, 71 at 1440:** the Meetings card's summary wraps into a narrow column beside the four buttons. The mock-up
   shows the same (it's today's event page card); left as approved.
6. **Data, not design:** 56 and 73 show "4 booked" under Your meetings, and 58 shows the "Run meetings" bar, because
   the made-up published events already have bookings and Senior check-ins started Nov 30. 51 shows an empty
   contact email and 72 the same page (the mock-ups showed it filled on 72).
7. **c-10 (conference details):** the privacy line now says "Only your account's Hosts and this event's Co-hosts see
   family details" (was "Only you and co-hosts see family details"), the same truth as meetings (engineer 5).

Matching the mock-ups now, after the built check:

- **40 (room from last time):** the bar and the step header keep "◆ Not saved yet · Check the room" until the room
  box is typed in, or tapped into and left. Until then, the rest of the step saves (how they meet, the place) but the
  copied room doesn't, so "Not saved yet" is true of it; it saves the moment it's checked, and only then does the bar
  say "✓ Saved".
- **21, 24, 30:** "Where you'll meet" shows "◆ Add where you'll meet" (Needs work). It was the made-up data (the
  drafts first shot already had a place), not a bug; re-shot from drafts with times and no place.
- **34 (video only):** the step bar says "Done": the room from last time is asked about only when In person is
  checked (it used to say "Check the room" for video only; conferences too).
- **61, c-61:** no "Saved." toast on top of the bar that says it was saved and who wasn't emailed (conferences too).
- **66:** no tint on "15 min" (it was the pointer resting there in the capture).
- **68, c-68:** "try again" stays in the sentence's line, still 44 px tall to tap.

Not visible in a still, changed after the built check (engineer findings):

- The booked counts on the steps (the Unpublished note and bar, 59; the lock line, 64; the place note, 60; and the
  count a refused save sends back, 66) count only meetings still to come, as Where you'll meet always did. Whether a
  step is locked still counts every booking, as the database's rules do.
- Pressing Publish while the contact email saves keeps it the one button: muted and aria-disabled while it waits
  (67), so keyboard focus stays on it. If the save hasn't come back after 10 seconds, the email box shows its failed
  state ("Not saved. Check your connection, then try again") and the bar says "Not published yet" (68).
- "Everything else is saved" (37) shows only once a save is back; while one is on its way, the bar says Saving….
- Changing more than one of the place, room, and link on a live event says the full "aren't emailed" note once,
  under the first; the others say only "Their calendar invites keep the old link too".

## Shared fixes that apply to conferences ("families")

Unpublished state, the honest place/link note, the "don't fit" words, the waiting-room words and hours, publish
waiting for the contact email, partly-saved words, the someone-booked Reload button, and "check" instead of "tick".
After the built check, also for conferences: the room from last time asked about only for in person and held until
checked, no toast over the saved bar, counts of meetings still to come, the one Publish button and its 10-second
limit, Saving… before "Everything else is saved", the note said once, the two Zoom lines, and the privacy line (c-10).
Volunteer events and band contests are unchanged.

## Seen and left as they were (not in this build)

- "Save and email 1 person" on a conference's don't-fit bar says "person", not "family" (today's words, c-62).
