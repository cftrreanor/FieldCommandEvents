# Review panel size, now that agents design and build

- **Date:** 2026-12-06
- **Asked:** the owner asked how much of the panel is redundant now that agents design and build the work.

| # | Question | Recommendation | Owner decision |
|---|----------|----------------|----------------|
| 1 | Who reviews mock-ups? | A mock-up panel of five: UX, UI, Content, Engineer, and the consultant. The designer and engineer agents know their own reasons and tend to approve their own work; the cold check is what caught the serious problems on My events | Yes |
| 2 | Who reviews built pages? | The Engineer and the consultant. UX, UI, or Content join only for what people see that differs from the approved mock-ups | Yes |
| 3 | When do Product Manager, Product Owner, and Marketing Manager join? | Only for website pages, pricing and plans, and a brand-new feature's kickoff (the only use of the full panel of eight) | Yes |
| 4 | How do we know a role still earns its place? | Keep a tally of findings rated 2 or higher that only one reviewer raised; a role that adds nothing new in three checks in a row is proposed for dropping | Yes |

This replaces the 2026-12-06 mobile-standards rule that built pages get UX, UI, Content, and Engineer, and that mock-ups
of new features get all seven roles plus the consultant. The routing table in `.claude/skills/design-review/routing.md`
has the details.
