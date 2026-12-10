# Sign-up start: mock-ups (2026-12-10, round 2)

Spec: `docs/design-specs/2026-12-10-signup-start.md`. Owner decisions SS1–SS4: `docs/design-decisions/2026-12-10-signup-start.md`.

Rendered from real app code: today's sheet (`SignupForm`, `ConfirmStep`) and a throwaway copy of `signup-form.tsx` with
the change drawn in, on git-ignored routes (`/qa/volunteer-signup-built`, `/qa/signup-start?s=…`). Same made-up sample as
the 2026-12-09 shots: Winter Carnival at Cedar Ridge Elementary, Maya Brooks and her son Sam (10). Phone is 390 × 844
(each shot is the whole page; the pinned bar is at its bottom), 2× pixels. "Keyboard" shots: a 300 px keyboard over a
390 × 844 screen (L40). Round 2 redrew every after screen; the changes are listed in the spec's "Round 2 changes" table.

## Before: today's build

| File | Screen |
|---|---|
| B01-today-who-390, -1440 | "Who are you signing up?", its own page before anything else |
| B02-today-after-just-me-390 | After "Just me": "Signing up: Just me · Change who you're signing up", then "How would you like to help?" |
| B03-today-picks-cleared-390 | Picked a shift, then switched to "Only my child or children": "Your pick was cleared because you're not taking a shift." |
| B04-today-review-just-me-390 | Review for one adult: no way to say the shift was for a child, other than "+ Add another person" |
| B05-today-confirm-step-390 | The quick confirm step for one adult with "Signing up your child? Use the full sign-up form" (unchanged; its link lands differently, spec section 4) |

## After (round 2)

| File | Screen | Round 2 |
|---|---|---|
| 10-start-390, -390-dark, -820, -1440 | The first screen: "Signing up: Just me · Change" and "Signing up a child or others? Tap Change" above "How would you like to help?" | Changed |
| 11-choice-open-390, -390-dark, -1440 | The choice opened in place, no outer box, "Keep Just me" | Changed |
| 12-me-and-others-390 | After "Me and others": the line says so | Changed |
| 13-only-child-parent-details-390, 13b-…-keyboard-390 | Only children before picking: the parent's details first | Changed |
| 14-job-list-390 | The job list with the who line | Changed |
| 15-job-page-picked-390 | A job page: "Picked for you" | Changed |
| 16-back-at-start-with-a-pick-390 | Back at the start with a pick: the hint gone, the line stays | Changed |
| 16b-change-who-after-pick-390 | Changed to "Me and others" after picking: picks stay yours | New |
| 16c-only-child-after-pick-390 | Changed to only children after picking: "Your shift goes to your child · Undo" | New |
| 17-details-question-390, -390-dark, -1440 | Your details: "Who's working this shift?", nothing pre-selected | New (replaces 17-details-move-line) |
| 17b-details-question-keyboard-390 | The same with the keyboard open | New (replaces 17b-details-keyboard) |
| 17c-details-question-unanswered-390 | Tried to go on without answering | New |
| 17d-details-my-child-390, -390-dark | "My child": parent's details, "1 shift waiting for your child" | New |
| 17e-details-my-child-two-shifts-390 | "My child" with 2 shifts: which are for the child, Undo | New |
| 17f-details-teen-390 | "I'm under 18 and signing up myself" | New (replaces 25-teen-details) |
| 18-review-just-me-390, -390-dark, -1440 | Review: "· you" on each line, "Give it to your child instead" | Changed |
| 19-given-your-child-390 | From the review with valid details: straight to "Your child", Undo | New (replaces 19-moved-parent-details, 20-moved-child-details) |
| 20-child-too-young-for-moved-390 | The child's age rules out the moved shift: "Keep it as mine" / "Pick another for Sam" | New |
| 21-moved-sams-jobs-390, -390-dark | Sam's jobs with the moved shift "Picked for Sam" | Changed |
| 21b-sams-jobs-moved-ruled-out-390 | Sam's jobs with the ruled-out box at the top | New |
| 22-moved-review-390, -390-dark | "Last step: check everyone and confirm" for Sam, "· Sam" on his line | Changed |
| 24-child-link-390 | From the confirm step's child link: parent's details prefilled, the shift held for the child | Changed |
| 25b-teen-choice-390, -390-dark | A teen opening the choice: "Only my child or children" unavailable, reason inside | Changed |
| 25c-under-13-stop-390, -390-dark | Under 13: "I'm their parent: sign them up here" and the link to send | Changed |
| 25d-parent-takes-over-390 | After the takeover: Sam added from what was typed, the parent's own details next | New |
| 26-group-back-at-start-390 | Back at the start once Sam is added: the group line | Changed |
| 27-shifts-only-start-390 | Shifts-only event: the line above the job list | Changed |
| 28-sheet-every-shift-full-390, 28b-sheet-closed-390 | Every shift full, sign-up closed: as today (issue 460 covers full) | Unchanged |

## Removed in round 2

| File | Why |
|---|---|
| 17-details-move-line-390, -390-dark, 17b-details-keyboard-390 | The move line is replaced by the question (SS2) |
| 19-moved-parent-details-390, 20-moved-child-details-390 | The move goes straight to "Your child" when the parent's details are valid (19) |
| 23-shared-link-job-390, -1440 | Dropped: a plain `?shift=` link keeps today's behavior (SS4) |
| 25-teen-details-390 | Replaced by 17f |
