# Decisions: mobile standards (2026-12-06)

Owner decisions, not from a single review. They set house patterns for phones that later reviews and builds follow.
Hosts and co-hosts plan in short, interrupted bursts on their phones and come back after publishing to fill gaps;
volunteers, Coordinators, Volunteer Leads, parents, and the public use the app on event day outdoors, one-handed, on
weak signal. Every flow, setup included, must be fully doable on a phone, without making desktop worse.

| # | Decision | Decision type | Notes |
|---|---|---|---|
| 1 | **Steppers for small numbers.** Small numbers (volunteers per shift, how many needed, quantities) get −/+ buttons, at least 44 × 44 px, beside the number. The number itself stays a `NumberInput`, so tapping it opens the number pad | Owner decision | The house rule against up/down spinners still holds for the browser's own arrows (`<input type="number">`); it doesn't ban −/+ buttons. CLAUDE.md's NumberInput note updated to say so. One shared stepper built around `NumberInput` |
| 2 | **Drawers.** Bottom drawers on phones and side drawers on tablet and desktop are approved patterns, built as variants of the existing Window component, not a second system. On larger screens the side drawer slides over the page instead of pushing it narrower | Owner decision | Today there are three Window copies (src/app/dashboard/team/team-ui.tsx, src/app/dashboard/events/[eventId]/sponsors/window.tsx, src/app/dashboard/events/[eventId]/rooms/windows.tsx). The drawer work folds them into one shared Window with drawer variants. Not for long multi-step flows; never a drawer on top of a drawer; day-of essentials (assignment, time, place, who to contact) never go in one |
| 3 | **Many items on phones.** A row of tabs or anything that scrolls sideways must not hide items or their status. When a screen has many items (jobs, stations, shifts, volunteers), phones get an overview list showing every item's status, with a "Needs work" filter | Owner decision | Lesson L12 and its self-check line updated in docs/design-lessons.md. A total helps where it fits ("31 of 52 spots filled") |
| 4 | **Mobile specialists.** Two agents, `mobile-ux-designer` (audits and writes specs) and `mobile-engineer` (builds what's approved), in .claude/agents/. Their work goes through the design-review panel like everything else; they are never panel members | Owner decision | Flow as in row 5. Severity 3–4 findings block until the owner decides. The panel's standards gained a "Phones" section so every review catches these, with or without the agents |
| 5 | **Intent matches delivery.** Between design and build: mock-ups made from the real shared parts; a build spec of measurable "done" items and exact words (docs/design-specs/); the engineer's questions before code; an early side-by-side check after the first screen; automatic tests from the spec; the designer's sign-off before the built-page panel; differences on purpose logged here | Owner decision | Written into both agent files ("Handoff") and the design-review skill. TMEA's built check showed the drift this prevents: the package card order, the error summary placement, and an unmocked ended state, all caught only at the end |

## Keeping reviews lean (2026-12-06)

Owner decisions to cut review time and cost. They loosen the 2026-11-20 rules "full panel when unsure", "three widths,
every time", and "the UI Designer and the consultant open every screenshot", on purpose. Problems that block people
(3–4) still bring in the consultant and still wait for the owner.

| # | Decision | Decision type | Notes |
|---|---|---|---|
| 6 | **Quick-fix level, no panel.** Wording changes, a moved element, or a fix the owner already decided: Claude checks one or two screenshots against the design-lessons self-check and says so in the PR | Owner decision | routing.md and SKILL.md step 1 |
| 7 | **Smaller default panels.** Mock-ups of a new feature: full panel. Built pages: UX, UI, Content, and Engineer, plus the consultant for a new feature. Product Manager, Product Owner, and Marketing join for kickoffs, pricing, public pages, and anything that changes a promise. The consultant joins any check with a 3 or 4 | Owner decision | routing.md |
| 8 | **Fewer screenshots.** Only the UI Designer opens every shot. Everyone else, the consultant included, opens each screen at phone and desktop in light plus one dark set. Tablet (820) only when the layout changes at that width or the screen is new | Owner decision | SKILL.md steps 2 and 3 |
| 9 | **Tests and sign-off lighten the final check.** Automatic checks cover measurable things so reviewers don't. When the designer's sign-off and the tests pass, the built-page round is a light check of what changed. Routine checks (wording, screenshot taking, re-checks) run on a lighter model; design, engineering, privacy, and the consultant stay on the strongest. Helper briefs name only the files the job needs | Owner decision | SKILL.md steps 2c and 3 |
| 10 | **Design → Build → Launch.** Every piece of work people see moves through three named phases: Design (mock-ups, owner rounds, panel, decisions), Build (code, checks, push, built screenshots, built-page check), and Launch (the pull request with any database steps, a preview, then the owner merges). Report which phase the work is in, and start the next only when the owner approves | Owner decision | SKILL.md "The three phases" |
