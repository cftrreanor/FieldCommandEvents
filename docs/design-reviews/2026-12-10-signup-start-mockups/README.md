# Sign-up start: mock-ups (2026-12-10)

Spec: `docs/design-specs/2026-12-10-signup-start.md`. Owner decision SS1: `docs/design-decisions/2026-12-10-signup-start.md`.

Rendered from real app code: today's sheet (`SignupForm`, `ConfirmStep`) and a throwaway copy of `signup-form.tsx` with
the change drawn in, on git-ignored routes (`/qa/volunteer-signup-built`, `/qa/signup-start?s=…`). Same made-up sample as
the 2026-12-09 shots: Winter Carnival at Cedar Ridge Elementary, Maya Brooks and her son Sam (10). Phone is 390 × 844
(each shot is the whole page; the pinned bar is at its bottom), 2× pixels. "Keyboard" shots: a 300 px keyboard over a
390 × 844 screen (L40). The under-13 shot shows the mock-up server's address where the real page shows its own link.

## Before: today's build

| File | Screen |
|---|---|
| B01-today-who-390, -1440 | "Who are you signing up?", its own page before anything else |
| B02-today-after-just-me-390 | After "Just me": "Signing up: Just me · Change who you're signing up", then "How would you like to help?" |
| B03-today-picks-cleared-390 | Picked a shift, then switched to "Only my child or children": "Your pick was cleared because you're not taking a shift." |
| B04-today-review-just-me-390 | Review for one adult: no way to say the shift was for a child, other than "+ Add another person" |
| B05-today-confirm-step-390 | The quick confirm step for one adult with "Signing up your child? Use the full sign-up form" (unchanged; its link lands differently, spec section 4) |

## After

| File | Screen |
|---|---|
| 10-start-390, -390-dark, -820, -1440 | The first screen: the who line above "How would you like to help?" |
| 11-choice-open-390, -390-dark, -1440 | "Choose who first" opened in place: today's three choices, "Just me" checked and focused |
| 12-me-and-others-390 | After "Me and others": the line says so and what comes next; still on the same screen |
| 13-only-child-parent-details-390, 13b-…-keyboard-390 | After "Only my child or children" before picking: today's parent details first |
| 14-job-list-390 | "Work a shift": the job list, the line still above it (nothing picked yet) |
| 15-job-page-picked-390 | A job page with a shift checked |
| 16-back-at-start-with-a-pick-390 | Back at the start after "Save and pick more": the line turns into today's short "Signing up: Just me · Change who you're signing up" |
| 17-details-move-line-390, -390-dark, 17b-details-keyboard-390 | Your details: "Is this shift for your child? Move it to your child" above the boxes |
| 18-review-just-me-390, -390-dark, -1440 | Review: the same line inside your row |
| 19-moved-parent-details-390 | After "Move it to your child": today's parent details, "Your shift goes to your child. Add your child next." |
| 20-moved-child-details-390 | "2. Your child", Under 18 already checked |
| 21-moved-sams-jobs-390 | Sam's jobs, with the moved shift already picked ("✓ 1 shift picked") |
| 22-moved-review-390 | "3. Check and confirm" for Sam only, permission box, "Sign up Sam" |
| 23-shared-link-job-390, -1440 | A link with a shift: lands on that job's page with the shift checked and the who line above |
| 24-child-link-390 | From the confirm step's "Signing up your child?": straight to the parent's details, the link's shift held for the child |
| 25-teen-details-390 | A teen alone: "I'm under 18" checked, the move line gone |
| 25b-teen-choice-390 | A teen reopening the choice: "Only my child or children" unavailable with today's reason |
| 25c-under-13-stop-390 | Under 13: today's stop, with "tap 'Choose who first'" added to the parent's instructions |
| 26-group-back-at-start-390 | Back at the start once Sam is added: no who line (the group decides on the review) |
| 27-shifts-only-start-390 | An event with only shifts: the line above the job list, the first screen |
| 28-sheet-every-shift-full-390, 28b-sheet-closed-390 | Every shift full, sign-up closed: no form and no line, as today |
