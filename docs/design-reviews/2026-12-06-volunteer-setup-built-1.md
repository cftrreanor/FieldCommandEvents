# Built-page check: volunteer event setup, part 1 (steps 1–2 and the Add a job flow)

- **Date:** 2026-12-06
- **Level:** built-page check: Engineer and consultant, plus UX for drift from the mock-ups
- **Material:** commit e0ad5c04; screenshots in `docs/design-reviews/2026-12-06-volunteer-setup-built-1/`
- **Consultant's verdict:** build after fixes. The first change: make step 3 (Publish) stop contradicting itself.

## What's working well
- The phone layout, job list, Needs work filter, shift drawers, confirms, conflict screen, and keyboard positions match the approved mock-ups.
- The Add a job flow is clear: one question per screen, a check-and-save summary, and an honest close confirm.
- Database: double-tap-safe draft creation, autosave refused on a live event, a migration that's safe to run twice, shift versions that ignore sign-ups, and Next 16 conventions.

## Findings
### Severity 3
1. **Step 3 (today's Publish page) contradicts itself** (UX, consultant). It says "Everything your event needs is set up" under "3 jobs won't show", and "Your plan doesn't allow publishing". "Added N jobs · Undo" appears there instead of on Jobs and shifts. It doesn't follow the step pattern.

### Severity 2
2. **Package notice** (UX, consultant): reviewers want the date and a way forward back. The owner chose the shorter wording (decision 14), so this needs the owner. The notice also belongs under the name and date, not between the date and times.
3. **Offline:** the changed row lost "◆ 5 volunteers (was 4) · not saved yet" (UX, consultant).
4. **Pasted jobs waiting:** Next is filled when it should be an outline (UX).
5. **Needs work shows too early** (UX, consultant):
   - on step 1, before step 2 has been visited
   - Place flagged but not the times
   - "or a thing to bring" before that step exists
6. **Step 1's Next looks switched off** (consultant 2, UX 1): keep it filled.
7. **Copy drawer:** it lost the package notice and "New first day". "Brings its details" is vague (consultant).
8. **Past-event chips have no limit:** show the 6 most recent on one line each, with "Show all N". Hide jobs already in the event, and filter as the person types (consultant).
9. **A half-made job is lost if the page closes:** keep it in the browser and offer "Pick up where you left off" (consultant).
10. **Retrying a save can double jobs or shifts:** use request ids, as step 1 does (Engineer).
11. **A double tap on Save shift shows a conflict with yourself** (Engineer).
12. **Daylight-saving days put shifts an hour off** (Engineer).
13. **An unpublished event with people signed up is treated as a draft.** Date changes move their shifts without telling them (Engineer).
14. **The public can read who last changed a shift.** Limit anon's columns, and add a security test (Engineer).

### Severity 1
- Empty Jobs page has no "✓ Saved".
- The main button switches with the filter.
- "not added yet · Change" should say Add.
- More options isn't a link.
- "Change the kind of event" wraps.
- Save failed wording.
- Save shift looks greyed out.
- In dark mode, the amber step is brighter than the current step.
- The arrow on drawer 35.
- Check a long name in the list row.
- Step 1 save has no version check.
- Account Host date emails repeat.
- `crypto.randomUUID` has no fallback.
- `?added=` Undo stays in the URL.
- Queued offline edits show a false conflict.
- add_shifts has no total cap.
- The 500-spot constraint is never validated.
- Security test gaps: anon reading `changed_by`; other roles calling the new functions; non-managers adding a job with shifts; the publish check on other event kinds; a service-role publish link; duplicate ids in reorder.
- Run axe and a screen-reader check before the PR.

## Owner decisions
See `docs/design-decisions/2026-12-06-volunteer-event.md`.
