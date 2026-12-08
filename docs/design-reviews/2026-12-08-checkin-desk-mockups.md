# Light check: the volunteer check-in desk on a phone (mock-ups)

2026-12-08. Scope (owner): the check-in desk works on a phone. Mock-ups: `docs/design-reviews/2026-12-08-checkin-desk-mockups/`
(commit d932bcfc). Spec: `docs/design-specs/2026-12-08-checkin-desk.md`. Reviewer: the usability consultant, cold, rating
with docs/priority-rating.md (Reach 1 while check-in use is "Not known").

Verdict: build after small fixes. The jobs list fixes the tabs; search across every job works on a phone.

| # | Finding | H/R/M/B | Total |
|---|---------|---------|-------|
| D1 | Job rows don't say who's late ("1 not here yet", "Starts 2:00 PM", "Everyone's here"); no Needs work filter | 1/1/2/1 | 5 Later (7 if most events) |
| D2 | First Check in is below the first screen: put Not here yet above the jobs list on phones; intro to one line with ⓘ | 1/1/1/2 | 5 Later (7 if most events) |
| D3 | "← Overview" is a small link: a 44 px "← All jobs" button; phone Back returns to all jobs; "All jobs" at 1440 too | 1/1/1/2 | 5 Later |
| D4 | Search results: Here / Undo in one place; job and time wrap; shift state beside the time | 2/1/2/1 | 6 Later |
| D5 | No-match is a dead end: "Clear search", an ✕ in the box, Need help now rows below | 1/1/1/2 | 5 Later |
| D6 | Screen reader: a real search label, announced counts, focus to the job heading, current row marked | 1/1/2/2 | 6 Later |
