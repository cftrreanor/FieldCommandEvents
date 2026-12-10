# Sign-up start: mock-ups (2026-12-10, round 5)

Spec: `docs/design-specs/2026-12-10-signup-start.md`. Owner decisions SS1–SS9 (SS9 replaces SS7): `docs/design-decisions/2026-12-10-signup-start.md`.

Rendered from real app code: today's sheet (`SignupForm`, `ConfirmStep`) and a throwaway copy of `signup-form.tsx` with
the change drawn in, on git-ignored routes (`/qa/volunteer-signup-built`, `/qa/signup-start?s=…`). Same made-up sample as
the 2026-12-09 shots: Winter Carnival at Cedar Ridge Elementary, Maya Brooks and her son Sam (10). Phone is 390 × 844
(each shot is the whole page; the pinned bar is at its bottom), 2× pixels. "Keyboard" shots: a 300 px keyboard over a
390 × 844 screen (L40). Round 2 redrew every after screen; round 3 redrew them again after the light check
(`2026-12-10-signup-start-light-check.md`) and SS5–SS8. Each round's changes are in the spec's "Round 2 changes" and
"Round 3 changes" tables, and round 4 (light check 3, T1–T17, and SS9: smaller, no splitting) is in "Round 4
changes". Round 4 reshot every after screen; none added or removed. Round 5 (light check 4) reshot them again and removed
18b; its changes are in "Round 5 changes". For a short story-order walkthrough, see `OWNER.md`. Round 3 adds scenarios `s=net`, `s=childlink-link-remembered`, and `s=childlink-link-full`.

**One story (R23).** The main story moves **Concessions, 4:00 – 5:30 PM** on every screen from 15 to 22, 24, and
25. The ruled-out branch (20, 20b, 21b, 21c) is its own story: Maya picked **Carnival games, 4:00 – 6:00 PM** (ages
12 and up), and every screen in that branch says that name and time. Its row on Sam's job list shows the job's hours
(4:00–8:00 PM, both its shifts), as every job row does.

## Before: today's build

| File | Screen |
|---|---|
| B01-today-who-390, -1440 | "Who are you signing up?", its own page before anything else |
| B02-today-after-just-me-390 | After "Just me": "Signing up: Just me · Change who you're signing up", then "How would you like to help?" |
| B03-today-picks-cleared-390 | Picked a shift, then switched to "Only my child or children": "Your pick was cleared because you're not taking a shift." |
| B04-today-review-just-me-390 | Review for one adult: no way to say the shift was for a child, other than "+ Add another person" |
| B05-today-confirm-step-390 | The quick confirm step for one adult with "Signing up your child? Use the full sign-up form" (unchanged; its link lands differently, spec section 4) |

## After (round 5)

The "Round 4" column says what round 4 changed; round 5 reshot every screen here with the words and fixes in the
spec's "Round 5 changes" table (notably 17–17f answers, 21b–21c's three buttons, 25c's "Text this to a parent", and 26b's
"Remove your shift").

| File | Screen | Round 4 |
|---|---|---|
| 10-start-390, -390-dark, -820, -1440 | The first screen: "Signing up: Just me · Add a child or others", "How would you like to help?" with "You can do both. Start with either."; "Work a shift" in the top half | Changed (T17) |
| 11-choice-open-390, -390-dark, -1440 | The choice opened under the who line; "Cancel" with a 44 px target | Changed (T11) |
| 12-me-and-others-390 | "Me and others" with nothing picked: "You: no shift yet (that's OK)", "Next: your details" (ready) | Changed (T14) |
| 13-only-child-parent-details-390, 13b-…-keyboard-390 | Only children before picking: the parent's details; the button not ready while boxes are empty | Changed (T4, T13) |
| 14-job-list-390 | The job list | Redrawn |
| 15-job-page-picked-390 | A job page: "Picked for you" | Redrawn |
| 16-back-at-start-with-a-pick-390 | Back at the start with a pick | Redrawn |
| 16b-change-who-after-pick-390 | Changed to "Me and others" after picking | Redrawn |
| 16c-only-child-after-pick-390 | Changed to only children after picking: "Signing up: Your child", the banner with Undo (its own page) | Changed (T2, T5) |
| 17-details-question-390, -390-dark, -1440 | "Is Concessions, 4:00 – 5:30 PM for you?": Yes, for me (18 or older) / Yes, for me (under 18) / No, for my child; legend inside the card | Changed (T6, T12) |
| 17b-details-question-keyboard-390 | The same with the keyboard open | Changed (T6) |
| 17c-details-question-unanswered-390 | Tried to go on: "Choose who this shift is for" | Changed (T6) |
| 17d-details-my-child-390, -390-dark | "No, for my child": "Signing up: Your child or children", the banner below the answers | Changed (T2, T5, T8) |
| 17e-details-my-child-two-shifts-390 | "Are these 2 shifts for you?" with both listed; "No, for my child": "Your 2 shifts go to your child · Undo", no checklist | Changed (SS9) |
| 17f-details-teen-390 | "Yes, for me (under 18)" | Changed (T6) |
| 18-review-just-me-390, -390-dark, -1440 | Review for one adult: footer "Organizers see contact details, and helpers on event day. Deleted 10 days after the event ⓘ" | Changed (T13) |
| 19-your-child-390 | "Your child": "Signing up: Sam", no banner (the move is in the who line and bar) | Changed (T2, T5) |
| 20-child-too-young-for-moved-390 | Branch: age left at 10: one short line "Carnival games is for ages 12 and up. You'll choose what happens to it on the next step."; no box | Changed (T8, T15) |
| 20b-ill-work-it-myself-390 | Branch: after "I'll work it myself" on Sam's jobs: "You and Sam", "You'll work Carnival games, 4:00 – 6:00 PM · Undo" | Changed (T3; now on Sam's jobs, see the spec's departures) |
| 20c-child-is-18-390 | Age 18: "Sam is 18, so they'll sign up as an adult" | Redrawn |
| 21-moved-sams-jobs-390, -390-dark | Sam's jobs: ruled-out rows with no fill, hairline edge, "Not for Sam" tag; no banner | Changed (T2, T9) |
| 21b-sams-jobs-moved-ruled-out-390 | Branch: the warning box at the top with "I'll work it myself", "Let it go and pick another for Sam", and "Let it go"; "Review and confirm" not ready | Changed (T4, T9, T15) |
| 21c-sams-jobs-sort-out-first-390 | Branch: "Choose what happens to Carnival games first" | Changed (T4, T9) |
| 22-moved-review-390, -390-dark | Sam's review: "Parent or guardian, no shift", the named permission line, "Confirm sign-up for Sam" | Changed (T13, T14) |
| 22b-review-child-only-with-item-390 | Only children with an item: "Signing up: You and Sam" | Changed (T5, T13) |
| 24-child-link-390 | From the child link: "Signing up: Your child", its banner with Undo | Changed (T5) |
| 24b-child-link-remembered-390 | Remembered person: "Phone ending 0193", "Organizers see it, and helpers on event day ⓘ" | Changed (T13) |
| 24c-child-link-shift-filled-390 | The link's shift filled: a warning box; bar "Your child: nothing yet · 1 shift to pick" | Changed (T10) |
| 25b-teen-choice-390, -390-dark | A teen opening the choice: "Not available when you're under 18" | Changed (T14) |
| 25c-under-13-stop-390, -390-dark | Under 13: "I'm Sam's parent: sign Sam up here", then "Text this to a parent" and "Copy link" | Changed in round 5 |
| 25d-parent-takes-over-390 | After the takeover: "Signing up: Sam", the banner with Undo; button not ready while boxes are empty | Changed (T4, T5) |
| 26-group-back-at-start-390 | Back at the start with Sam added: "Picked so far" one line per person | Changed (T16) |
| 26b-change-with-sam-added-390 | Change with Sam added: "Just me · Not available while Sam is added" with "Remove Sam" under it; "Only my child or children" with "Remove your shift" (round 5) | Changed (T7) |
| 27-shifts-only-start-390 | Shifts-only event | Redrawn |
| 28-sheet-every-shift-full-390, 28b-sheet-closed-390 | Every shift full, sign-up closed: as today | Unchanged |

## Removed in round 5

| File | Why |
|---|---|
| 18b-review-last-net-390 | The question is required, so the review's "Picked this for your child?" net never shows |

## Removed in round 4

None. 17e stays, redrawn without its checklist (SS9).

## Removed in round 3

| File | Why |
|---|---|
| 19-given-your-child-390 | The review's move now shows only when the question wasn't answered (SS5), which no step-through path reaches; its look is 18b, and "Your child" is 19-your-child |

## Removed in round 2

| File | Why |
|---|---|
| 17-details-move-line-390, -390-dark, 17b-details-keyboard-390 | The move line is replaced by the question (SS2) |
| 19-moved-parent-details-390, 20-moved-child-details-390 | The move goes straight to "Your child" when the parent's details are valid |
| 23-shared-link-job-390, -1440 | Dropped: a plain `?shift=` link keeps today's behavior (SS4) |
| 25-teen-details-390 | Replaced by 17f |
