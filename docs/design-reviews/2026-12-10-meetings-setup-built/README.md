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
  `c-62` don't fit, `c-66` someone just booked, `c-37` partly saved and the waiting-room words, `c-69` how to turn
  it on, `c-67` publish waiting for the contact email, `c-68` the contact email didn't save. 59–62 from the real
  pages, the rest from the throwaway page.

## Where the build differs from the mock-ups

1. **66, c-66 (someone just booked):** "Reload (loses your changes)" is a 44 px outline button under the message,
   not a link inside the sentence. The brief asked for a Reload button, and it's a page-sized action on a phone.
2. **40 (room from last time):** checking In person saves right away, so after a moment the bar says "✓ Saved"
   instead of "Not saved yet · Check the room"; the room box keeps its orange edge and "From Fall advising" note
   until it's touched. This is how the step already saves (the same for conferences); the mock-up showed the moment
   before the save.
3. **53, 54 (package doesn't include it):** the message says "plan" ("Your Free plan doesn't include meetings"),
   because it comes from the database (org_publish_reason). Changing it needs a database update, issue 448, out of
   scope.
4. **62 at 390:** the bar's left side wraps to four short lines ("2 don't fit · Not saved yet") next to the two
   buttons. The mock-up does the same; noted because it's tight.
5. **70, 71 at 1440:** the Meetings card's summary wraps into a narrow column beside the four buttons. The mock-up
   shows the same (it's today's event page card); left as approved.
6. **Data, not design:** 56 and 73 show "4 booked" under Your meetings, and 58 shows the "Run meetings" bar, because
   the made-up published events already have bookings and Senior check-ins started Nov 30. 51 shows an empty
   contact email and 72 the same page (the mock-ups showed it filled on 72). 30 has no "Needs work" line because the
   made-up weekly draft already has its place.
7. **34 (video only):** the step bar says "Done". While building it, the step bar said "◆ Check the room" for a
   video-only draft when an earlier event had a room. Fixed so it asks to check the room only when In person is
   checked (this also applies to conferences).
8. **61, c-61 (live place saved):** no "Saved." toast on top of the bar that says it was saved and who wasn't
   emailed (the mock-up has none). Before, a live place save showed both. Applies to conferences too.

## Shared fixes that apply to conferences ("families")

Unpublished state, the honest place/link note, the "don't fit" words, the waiting-room words and hours, publish
waiting for the contact email, partly-saved words, the someone-booked Reload button, and "check" instead of "tick".
Nothing else about conferences changed. Volunteer events and band contests are unchanged.

## Seen and left as they were (not in this build)

- "Save and email 1 person" on a conference's don't-fit bar says "person", not "family" (today's words, c-62).
- If a place save is refused by the database's rules, the message says "Only the conference's host can change it."
  for meetings too (today's words; not in the spec).
