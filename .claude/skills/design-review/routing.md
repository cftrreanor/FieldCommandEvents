# Who reviews what

Four sizes, smallest that fits (owner, 2026-12-06: docs/design-decisions/2026-12-06-mobile-standards.md rows 6–9):

- **Quick fix** (no panel): Claude checks one or two screenshots against the design-lessons self-check and says so in
  the PR.
- **Light check:** only the roles listed.
- **Built-page check:** UX Designer, UI Designer, Content Manager, and Software Engineer, plus the consultant for a new
  feature. It drops to a light check of what changed when the designer's sign-off and the automatic tests pass.
- **Full panel** (all seven roles plus the consultant): mock-ups of new features and new flows.

Product Manager, Product Owner, and Marketing Manager join for kickoffs, pricing, public pages, and anything that
changes what we promise. The consultant joins any check where a finding is rated 3 or 4.

| Change | Size | Reviewers |
|---|---|---|
| **Quick fix:** wording changes, moving one element, or a fix the owner already decided | Quick fix | No panel; Claude's own screenshot check |
| Mock-ups of a new feature, new page, new flow, or a new event type | Full panel | All seven roles + consultant |
| Built pages of a new feature, page, flow, or event type | Built-page check | UX + UI + Content + Engineer + consultant |
| Built pages of anything smaller | Built-page check | UX + UI + Content + Engineer |
| Built pages after a passing designer sign-off and passing automatic tests | Light check | The roles for what changed |
| Reordering steps, changing what a page leads with, or adding or removing a step | Full panel | All seven roles + consultant |
| **Wording only,** new or not yet decided: in-app labels, buttons, help text, errors, or empty states | Light check | Content Manager |
| **Wording that customers see first:** website, emails, sign-up pages, or pricing and plan names | Light check | Content Manager + Marketing Manager |
| **Visual only:** color, spacing, icons, badges, or dark mode | Light check | UI Designer |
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

A light check becomes a full panel if:
- any reviewer rates a finding 3 or 4 (the consultant joins at once; the owner decides whether the rest of the panel
  joins),
- the change turns out to touch more than one page's flow, or
- the owner asks for one.
