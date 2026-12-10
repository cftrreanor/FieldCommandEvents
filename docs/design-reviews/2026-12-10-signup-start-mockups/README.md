# Sign-up start: mock-ups (2026-12-10, round 3)

Spec: `docs/design-specs/2026-12-10-signup-start.md`. Owner decisions SS1–SS8: `docs/design-decisions/2026-12-10-signup-start.md`.

Rendered from real app code: today's sheet (`SignupForm`, `ConfirmStep`) and a throwaway copy of `signup-form.tsx` with
the change drawn in, on git-ignored routes (`/qa/volunteer-signup-built`, `/qa/signup-start?s=…`). Same made-up sample as
the 2026-12-09 shots: Winter Carnival at Cedar Ridge Elementary, Maya Brooks and her son Sam (10). Phone is 390 × 844
(each shot is the whole page; the pinned bar is at its bottom), 2× pixels. "Keyboard" shots: a 300 px keyboard over a
390 × 844 screen (L40). Round 2 redrew every after screen; round 3 redrew them again after the light check
(`2026-12-10-signup-start-light-check.md`) and SS5–SS8. Each round's changes are in the spec's "Round 2 changes" and
"Round 3 changes" tables. Round 3 adds scenarios `s=net`, `s=childlink-link-remembered`, and `s=childlink-link-full`.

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

## After (round 3)

| File | Screen | Round 3 |
|---|---|---|
| 10-start-390, -390-dark, -820, -1440 | The first screen: "Signing up: Just me · Add a child or others" above "How would you like to help?"; "Nothing picked yet" and the not-ready "Next: your details" | Changed (R7, R22) |
| 11-choice-open-390, -390-dark, -1440 | The choice opened under the who line, which stays (`aria-expanded`); "Cancel" | Changed (R22, severity 1) |
| 12-me-and-others-390 | After "Me and others" with nothing picked: "You: nothing yet · you can add others next", "Next: add someone" | Changed (R16) |
| 13-only-child-parent-details-390, 13b-…-keyboard-390 | Only children before picking: the parent's details first, short header, no question | Changed (R9, SS5) |
| 14-job-list-390 | The job list: who line, then "‹ Shifts or items" | Changed (R5, severity 1) |
| 15-job-page-picked-390 | A job page: "Picked for you" | Redrawn |
| 16-back-at-start-with-a-pick-390 | Back at the start with a pick | Redrawn |
| 16b-change-who-after-pick-390 | Changed to "Me and others" after picking: "Your pick stays yours. You'll add others after your details" | Changed (severity 1: message drawn) |
| 16c-only-child-after-pick-390 | Changed to only children after picking: one banner with Undo on the right, no question, no "‹ Your picks" | Changed (SS5, R12, R20) |
| 17-details-question-390, -390-dark, -1440 | Your details: "Is this shift for you?" (Yes, for me / No, for my child / Yes, and I'm under 18), nothing chosen, the button in the not-ready style | Changed (SS5, R7, R17) |
| 17b-details-question-keyboard-390 | The same with the keyboard open: status left, button right | Changed (R15) |
| 17c-details-question-unanswered-390 | Tried to go on: "Choose who this shift is for" under the group and in the bar | Changed (SS5, R17, severity 1) |
| 17d-details-my-child-390, -390-dark | From 17c, "No, for my child": Maya's typed details kept, heading changes | Changed (R4) |
| 17e-details-my-child-two-shifts-390 | Two shifts, "No, for my child": both start checked, the checklist after the whole group, "Untick any you'll work yourself" | Changed (SS7) |
| 17f-details-teen-390 | "Yes, and I'm under 18" | Redrawn |
| 18-review-just-me-390, -390-dark, -1440 | Review after "Yes, for me": no "Picked this for your child?"; no "· you" tag for one person; 1440 button on the right | Changed (SS5, R15, severity 1) |
| 18b-review-last-net-390 | The review's last net, drawn for its look: "Picked this for your child? Give it to them" as a text link | New (SS5, R11) |
| 19-your-child-390 | "Your child" after 17d's "Next: your child": who line, "‹ Your details", one banner; "If blank, organizers get your number instead" | New (replaces 19-given-your-child; R5, R6, R12, R22) |
| 20-child-too-young-for-moved-390 | Branch: Sam's age box left at 10; the warning box "Not for Sam: Carnival games, 4:00 – 6:00 PM is for ages 12 and up" with "I'll work it myself" / "Pick another for Sam"; bar "Adding Sam · 1 shift to sort out" | Changed (SS6, R1, R13, R22) |
| 20b-ill-work-it-myself-390 | After "I'll work it myself": "Signing up: You and Sam", "You're now signed up too · Undo" | New (R22) |
| 20c-child-is-18-390 | Age 18: "Sam is 18, so they'll sign up as an adult" with "Change the age" | New (R18) |
| 21-moved-sams-jobs-390, -390-dark | Sam's jobs with Concessions "✓ 1 shift picked"; two-line intro; "Remove Sam" left-aligned | Changed (R5, severity 1) |
| 21b-sams-jobs-moved-ruled-out-390 | Branch: the box at the top; Carnival games in the ruled-out row look; bar "Sam: nothing yet · 1 shift to sort out" | Changed (SS6, R1, R14) |
| 21c-sams-jobs-sort-out-first-390 | Branch: "Review and confirm" tapped while unsorted: back to the box, "Choose what happens to Carnival games first" | New (SS6) |
| 22-moved-review-390, -390-dark | Sam's review: "Last step: check and confirm" on one line, "Remove Sam" left-aligned, "Sign up Sam" not ready until the box is checked | Changed (R7, severity 1) |
| 22b-review-child-only-with-item-390 | Only children with a bake-sale item: the item on Maya's row | New (R21) |
| 24-child-link-390 | From the confirm step's child link: "For your child: Concessions, 4:00 – 5:30 PM. It stays picked if it's still open · Undo"; no question; short header | Changed (SS5, R9, R20, R22) |
| 24b-child-link-remembered-390 | The child link for a remembered person: "Phone ending 0193 · Use a different number" | New (R4) |
| 24c-child-link-shift-filled-390 | The link's shift filled since: "Face painting, 4:00 – 6:00 PM filled up. Pick another for your child after their details" | New (R19) |
| 25b-teen-choice-390, -390-dark | A teen opening the choice: "Only my child or children" with a solid edge, no radio, "Not available: under-18s need a shift of their own" | Changed (R8) |
| 25c-under-13-stop-390, -390-dark | Under 13, with the parent's email and phone already typed: "I'm Sam's parent: sign Sam up here"; "Or send this link…" | Changed (SS8, R22) |
| 25d-parent-takes-over-390 | After the takeover: "Signing up: Sam · Change", "Sam is added with the shift picked. Now add your details · Undo", the typed email and phone carried | Changed (SS8, R5, R12, R24) |
| 26-group-back-at-start-390 | Back at the start with Sam added: "Signing up: You and Sam · Change", picks grouped by person | Changed (R5) |
| 26b-change-with-sam-added-390 | Change with Sam added: choices that would drop someone say why | New (R5; see the spec's departures) |
| 27-shifts-only-start-390 | Shifts-only event: the who line above the job list | Redrawn |
| 28-sheet-every-shift-full-390, 28b-sheet-closed-390 | Every shift full, sign-up closed: as today (issue 460 covers full) | Unchanged |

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
