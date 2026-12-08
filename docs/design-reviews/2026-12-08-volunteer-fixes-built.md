# Built-page check: volunteer fixes, 2026-12-08

Engineer and consultant, cold, on commit b1afaaed (`2026-12-08-volunteer-fixes-built/`). Verdict: build after fixes.
Band contests unchanged (both main-vs-now pairs match). The rename functions, permissions, and copy button hold up.

| # | Finding | Who | Sev |
|---|---------|-----|-----|
| B1 | Items to bring, keyboard up: the item's name box isn't scrolled up; the pinned bar cuts through it and Save/Cancel sit under the keyboard (the mock-up had them above). Jobs is fine | Consultant | 3 |
| B2 | The phone's Back on Items to bring drops an open name silently (Jobs handles Back; builder choice VB8 said it can't be held) | Engineer | 2 |
| B3 | Jobs, 1024 px and up: Next with pasted job names waiting skips the open job name | Engineer | 2 |
| B4 | While saving, the bar still says "Item name not saved"; should say "Saving…" | Consultant | 2 |
| B5 | Live item help is three lines and "They" comes first; "The 3 signed up see the new name. Nobody is emailed" | Consultant | 2 |
| B6 | "Save the new name?" has no "Keep editing"; Escape leaves instead of staying | Consultant | 2 |
| B7 | The name box's help lines aren't read to screen readers when there's no error | Consultant | 2 |
| B8 | The "Everyone" row's "Copy link" on the same card still uses the old toast | Consultant | 2 |
| B9 | Older editors: name saved, second step fails, message doesn't say the name was saved | Engineer | 1 |
| B10 | A rename of something deleted at the same moment reads as success | Engineer | 1 |
| B11 | Next right after Save is ignored while the save is in flight | Engineer | 1 |
| B12 | Old name flashes after save; "Fix the name first" stays while typing a good name | Engineer | 1 |
| B13 | iPhone may not select the link in the blocked-copy box (`setSelectionRange`) | Engineer | 1 |
| B14 | `renameThingList` could rename a job by id and skip the job check; 80-character rename vs 120 when adding | Engineer | 1 |
| B15 | Missing tests: deleted-item rename, older job editor path, two renames at once | Engineer | 1 |
| B16 | 1440: the sign-up link shrinks to a few characters; long item names wrap beside Edit (mock-up put Edit under); step-bar marker differs; a blocked Next gives no sign it was tapped | Consultant | 1 |

## Re-check after the fixes (commit a92c1884)

Consultant and Engineer. Every fix works; consultant verdict: ready to ship. No severity 3 or 4. Fixed in a last pass:

| # | Finding | Who | Sev |
|---|---------|-----|-----|
| R1 | Two quick Backs while a name saves each go back two entries | Engineer | 2 |
| R2 | "Save the new name?" off screen: confirm it scrolls into view and takes focus | Consultant | 0–2 |
| R3 | Cancel and Escape still work while saving, then the save lands anyway | Engineer | 1–2 |
| R4 | Renaming something removed earlier says "no permission"; say it was removed | Engineer | 1 |
| R5 | The race test's case 3 depends on timing | Engineer | 1 |
| R6 | "The 1 signed up sees the new name"; "The volunteer who signed up…" | Consultant | 1 |
| R7 | "Copy link" and "Copy sign-up link" side by side; one wording | Consultant | 1 |
| R8 | A second Edit before the refresh can swallow a revert | Engineer | 0–1 |
