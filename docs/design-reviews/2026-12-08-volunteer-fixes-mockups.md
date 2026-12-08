# Mock-up panel: volunteer fixes (fix a typo where it shows, and copy feedback), 2026-12-08

UX Designer, UI Designer, UX Content Manager, Software Engineer, and independent consultant, cold, on commit 463df4ae
(`2026-12-08-volunteer-fixes-mockups/`, 40 states). Verdict (consultant): build after fixes. The happy paths are clean;
the weak spots are failure and leave-midway states, screen-reader feedback, and the database rules behind each fix.

## Severity 3 (block until the owner decides)

| # | Finding | Who | Sev |
|---|---------|-----|-----|
| S1 | A fixed Coordinator email that failed to send looks "invited" once the drawer closes; "Cancel" reads as undo though the save happened; the drawer still says the old link "stops working" | UX, consultant, Engineer | 3 |
| S2 | Copy: "✓ Copied" not specified as announced; the blocked-copy fallback ("press and hold") doesn't work for screen-reader users, and focus isn't moved to the link | Consultant, UX, UI, Engineer | 3 |
| S3 | Renaming an item has no database rule: no duplicate check, no length limit, and the whole row is saved (overwrites someone else's count) | Engineer | 3 |
| S4 | Undo of a saved job: today's Undo refuses any job with shifts (the drawn Undo would do nothing), and check-then-delete could wipe a sign-up landing in between | Engineer | 3 |
| S5 | Fixing a Coordinator email needs a database function that changes the link (token) in the same step, or a stranger at the typo address could still accept | Engineer | 3 |
| S6 | "Next saves it" and "Save it first" for the same open box; "Next saves it" on a duplicate name that can't save; other ways out (See all steps, ← All jobs, Back) not covered | Content, UX, UI, consultant | 3 |
| S7 | "Open it" and "Undo" after Save and add another job are small, 40 px apart (Undo deletes a job), and the note pushes the next job's first box below the top half | UI, consultant | 3 |

## Severity 2

| # | Finding | Who |
|---|---------|-----|
| F1 | Fixing a Coordinator later is hidden behind "Change" (means "someone else"); invited rows don't show the email; show it and an "Edit" on the row | UX, consultant, Content ("Fix the email") |
| F2 | A name-only Coordinator fix still says "Save and send" and would kill a working link; "Save" when only the name changes. 17 still shows the old name | UX, consultant |
| F3 | Many links sound the same to screen readers ("Rename", "Change", "Undo"); name each for what it acts on; 44 px targets for row links, Edit/Remove, Close, Cancel | UX, UI, consultant |
| F4 | Two people editing at once and offline/double taps: save only the changed field, a "changed on another device" state, request ids on Save and add another job | Engineer |
| F5 | Pasted job names don't flag ones already in the list; preview rows look tappable; "Add 5 jobs" falls below the fold | UX, UI, consultant |
| F6 | One error style (icon, words, border, announced once); errors and renames said twice (07, 10) | UI, Content, UX, consultant |
| F7 | Pinned bar can hide the focused control (1440, and phones with the keyboard) | UI, consultant |
| F8 | "Close sign-up" sits beside "Copy link"; confirm it asks first or move it | UX, consultant |
| F9 | Wording: "Edit the note"/"Add a note" beside "Rename"; "already on this list" with no next step; the signed-up rename note too long; "What they do not saved"; Coordinator edit helper and failed-send words; "Open it"; duties helper; one copy label ("Copy sign-up link") with phone and computer fallback words | Content, consultant |
| F10 | Shift Edit with Duties not drawn; job rename duplicate/fail states, bad Coordinator email format, and a second editor not drawn | UX |

Plus severity 0–1 polish in the reports (old-link page wording, "3 volunteers signed up", "Items to bring" card heading,
paste cap of 50, a Share button on phones, contrast check on grey labels).

## Owner cut the scope (VF5, VF6), then round 2 and a light check (consultant), commit c45312a9

Verdict: build after fixes. No severity 3 or 4. All folded into the build:

| # | Finding | Sev |
|---|---------|-----|
| C1 | Renaming a live item to a different thing changes what 3 people promised to bring; helper: "For spelling fixes. They'll see the new name, and nobody is emailed. For a different item, add a new one" | 2 |
| C2 | Leaving with a half-typed name saves it; on a live event leaving asks "Save the new name?" (Save name, Don't save); in setup Next saves only if it passes Save's checks; after a failed save the bar says "Try again above" | 2 |
| C3 | Identical "Edit" links to screen readers; spoken names with the row's name, focus to the box and back to Edit | 2 |
| C4 | "Copied" announced, shown at least 3 seconds, no width change | 2 |
| C5 | The blocked-copy box cuts the link off; show the whole link (3 lines at 390) and one-idea wording | 2 |
| C6 | "Copy sign-up link" wraps on Publish; stack full width on phones | 1 |
| C7 | "Edit" jumps beside/under the name and is small; one place, 44 px | 1 |
| C8 | The sign-up count said twice in the live edit box; "3 signed up" on rows | 1 |
| C9 | Error lines mix a period and none; two lines without periods | 1 |
| C10 | The pinned bar can cover the row being edited at 1440 | 1 |
