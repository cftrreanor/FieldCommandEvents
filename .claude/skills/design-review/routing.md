# Who reviews what

Four sizes, smallest that fits (owner, 2026-12-06: docs/design-decisions/2026-12-06-mobile-standards.md rows 6–9,
trimmed by docs/design-decisions/2026-12-06-panel-size.md):

- **Quick fix** (no panel): Claude checks one or two screenshots against the design-lessons self-check and says so in
  the PR.
- **Light check:** only the roles listed.
- **Mock-up panel:** UX Designer, UI Designer, Content Manager, Software Engineer, and the consultant. Mock-ups are
  where problems are cheapest to fix, so this is the biggest check.
- **Built-page check:** Software Engineer and the consultant (the consultant compares the build with the approved
  mock-ups). UX, UI, or Content join only when something people see differs from the approved mock-ups.
- **Full panel** (all seven roles plus the consultant): only kickoffs of a brand-new feature.

Product Manager, Product Owner, and Marketing Manager join only for website pages, pricing, plans and what's
included, and a brand-new feature's kickoff. The consultant joins any check where a finding is rated 3 or 4.

**Keep the tally.** After every check, add a row to `docs/design-reviews/reviewer-tally.md`: for each reviewer, how
many findings rated 2 or higher only they raised. A role that adds nothing new in three checks in a row is proposed to
the owner for dropping from that kind of check.

| Change | Size | Reviewers |
|---|---|---|
| **Quick fix:** wording changes, moving one element, a bug people can see on one page, a small visual fix (color, spacing, icon), or a fix the owner already decided | Quick fix | No panel; Claude's own screenshot check against the quick-fix checklist |
| Kickoff of a brand-new feature | Full panel | All seven roles + consultant |
| Mock-ups of a new feature, new page, new flow, or a new event type | Mock-up panel | UX + UI + Content + Engineer + consultant |
| Built pages that match the approved mock-ups | Built-page check | Engineer + consultant |
| Built pages where something people see differs from the approved mock-ups | Built-page check | Engineer + consultant + the roles for what differs (UX, UI, or Content) |
| Reordering steps, changing what a page leads with, or adding or removing a step | Mock-up panel | UX + UI + Content + Engineer + consultant |
| **Wording only,** new or not yet decided: in-app labels, buttons, help text, errors, or empty states | Light check | Content Manager |
| **Wording that customers see first:** website, emails, sign-up pages, or pricing and plan names | Light check | Content Manager + Marketing Manager |
| **Visual only,** across several pages: color, spacing, icons, badges, or dark mode | Light check | UI Designer |
| A layout change with the same steps | Light check | UX Designer + UI Designer |
| Adding one field or setting | Light check | UX Designer + Content Manager + Software Engineer + Product Owner |
| Anything touching children's details, phone numbers, or who can see what | Add to any size | Software Engineer, always |
| Pricing, plans, limits, or what's included | Light check | Product Manager + Marketing Manager + Content Manager |
| A bug fix with no visible change | No panel | Normal code checks only |

## Pairings

Some roles review best as a pair. They still review separately, but their findings are read side
by side in the report.

- **Content Manager + Marketing Manager:** the words people read, and what those words promise
- **UX Designer + UI Designer:** how it flows, and how it looks while flowing
- **Product Owner + Software Engineer:** what "done" means, and what it costs to get there
- **Product Manager + Marketing Manager:** why it exists, and how we'll describe it

## Moving up

A light check becomes a mock-up panel (or, before mock-ups, a full panel) if:
- any reviewer rates a finding 3 or 4 (the consultant joins at once; the owner decides whether the rest of the panel
  joins),
- the change turns out to touch more than one page's flow, or
- the owner asks for one.
