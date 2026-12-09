# Conference setup: light check of the built pages (2026-12-09)

Scope: the teacher's conference setup, phone first, interface only (CS1–CS4). Reviewers: engineer and usability
consultant, cold, on `git diff 618880c7..HEAD` and the shots in `2026-12-09-conference-setup-built/`.

Both confirmed saves, rules, emails, and meetings are unchanged, and the migration changes only "plan" to "package".

| ID | Sev | Finding | Outcome (35ec5bb9) |
|---|---|---|---|
| F1 / C1 | 3 | Unpublished conference with families booked lost its way to Your meetings (today's page had it) | Fixed: Your meetings row on the Publish step when booked |
| F2 | 2 | Live forms lost today's Cancel | Fixed: Cancel beside Save changes |
| C2 | 2 | Contact email error shown twice | Fixed |
| C3 | 2 | Step bar "Done" while the bar says "Not saved" | Fixed: header repeats the bar's warning |
| C4 | 2 | Required boxes unmarked in a draft | Fixed: marked, partial save unchanged |
| C5 | 2 | Two time ranges on Publish | Fixed: hours dropped from the subtitle once times exist |
| C6 | 2 | "Fill in the marked boxes." under the pinned bar | Fixed: off on these pages |
| C7 | 1–2 | Failed-save shots without Try again | Re-shot |
| C8 | 1 | Meetings got "check" in a shared error | Fixed: meetings keep "tick" |
| C9 | 1 | Square error outline in the break drawer | Fixed |
| F3 | 1 | Live one-day save calls reschedule with unchanged values | No change: moves nothing, emails nobody |
| F4, C10 | 1 | Description off Details; "Free for teachers." line gone from step 1 | Owner to confirm (builder differences) |
