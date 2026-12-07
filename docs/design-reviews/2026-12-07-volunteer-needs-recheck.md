# Re-check: volunteer needs, after the built-check fixes (2026-12-07)

Engineer and independent consultant, reviewing cold, on commit 078b2b0c (screens in
`2026-12-07-volunteer-needs-built-2/`). Brief: every fix promised shows up and works; band contests are unchanged
(main-vs-now pairs identical; database rules for other kinds behave as before). Verdict: ready after fixes.

## Findings

| # | Finding | Who | Sev |
|---|---------|-----|-----|
| 1 | Names of people with no email vanish after the confirm; their sign-ups are gone, so nobody can say who to call. Fix: keep "Kai Rivers and Lane Ortiz have no email, so tell them yourself" (with phone if known) in the message that stays until dismissed | Both | 3 |
| 2 | "N shifts already happened and stay on the record" is wrong for a running shift or an early check-in, and never mentions checked-in people. Fix: "Shifts that have started, and anyone checked in, stay on the record: 2 shifts, 4 people. They aren't emailed" | Consultant (Engineer at 1) | 2 |
| 3 | Item cancel email says "The organizer closed item sign-up", but "Close … instead" means sign-ups stay. Fix: "The organizer stopped taking items, so you don't need to bring what you picked. The event is still on." | Consultant | 2 |
| 4 | Daily sweep sends only one page of 200, and rows that fail 3 times are dropped silently. Fix: loop pages; flag out-of-tries rows | Engineer | 2 |
| 5 | Volunteer-only wording gated in about 40 places with no test for other kinds. Fix: one `words(kind)` helper and a test that band, fair, and group keep their words | Engineer | 2 |
| 6 | A check-in landing mid-cancel can be deleted. Fix: re-check `checked_in_at is null and starts_at > now()` in the delete | Engineer | 1 |
| 7 | Job names containing ", " split into two jobs in the Coordinator email. Fix: join with a newline | Engineer | 1 |
| 8 | Coordinator email names jobs that were already hidden. Fix: filter to showing jobs | Engineer | 1 |
| 9 | Stale-list text says "Someone just signed up" even for a check-in: "The sign-up list changed. The list below is updated. Check it before you continue"; shifts email heading "Some of your shifts for X are canceled" when some stay | Engineer | 1 |
| 10 | "Close sign-up" lost its underline and doesn't look tappable | Consultant | 1 |
| 11 | One-job Coordinator email: "Relay races is hidden". Fix: subject "Your job is hidden: Field Day 2027", heading "The Relay races job is hidden" | Consultant | 1 |
| 12 | Publish: "Until then, people can see the items…" → "volunteers" | Consultant | 1 |
| 13 | The who's-bringing-what page opens for other kinds by typed link; phone over 40 characters gets a generic message ("Please enter a 10-digit cell phone number.") | Engineer | 0–1 |
| 14 | Time zone select wraps at 390; check the time zone in the QA shift email line | Consultant | 0–1 |
