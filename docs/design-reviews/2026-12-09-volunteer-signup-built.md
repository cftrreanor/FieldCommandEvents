# Volunteer sign-up path: light check of the built pages (2026-12-09)

Scope: the parent's volunteer path, phone first (VS1–VS12). Reviewers: engineer and usability consultant, cold, on
`git diff 1ac53343..HEAD` and the shots in `2026-12-09-volunteer-signup-built/`.

Both confirmed that the questions, age and adults-only rules, overlap blocking, "Same shifts as you", permission and
consent, the server request, and emails are unchanged. The pages match the approved mock-ups.

| ID | Sev | Finding | Outcome (dce8c151) |
|---|---|---|---|
| F1 | 3 | The full-shift "#more" link sent the sheet back to the first step | Fixed: non-step history entries ignored; the link scrolls |
| F2 / V1 | 3 | After Confirm, Back took 6–10 taps to leave | Fixed: back to the first entry on confirmation |
| V3 | 2 | After "Only my child", Back reopened the parent's own job page, and picks there were sent | Fixed: those steps go to the parent's details |
| F3 | 2 | Back or Forward onto the review skipped the step checks | Fixed: the review runs today's checks first |
| F4 / V4 | 2 | An added person's job list had no Remove or back link | Fixed: "Remove {name}" |
| F5 | 2 | "Save and pick more" added entries instead of going back | Fixed |
| F6 | 2 | Removing someone left stale entries | Fixed |
| V2 | 2 | The parent's "Change shifts or details" opened only the picks | Fixed: separate links |
| V5 | 2 | "Keep my shift" on a child's shift | Fixed: "Keep Sam's shift" |
| F7 | 2 | A teen alone picks before saying they're under 18 | Owner: keep (VS12) |
| V6, V7, F8, F9 | 1 | "Sign up for more" when closed; a lost period; the first-name hint for under-18s; refresh leftovers | Fixed or covered by F3 |
| — | — | Builder's own: the first history entry saved before Next set up history (Back reloaded) | Fixed |
