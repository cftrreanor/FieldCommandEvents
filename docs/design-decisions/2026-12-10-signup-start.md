# Volunteer sign-up: start on the shifts (2026-12-10)

**Scope (owner):** "Let's build the middle path now". The volunteer sign-up page drops the separate "Who are you
signing up?" page. Everyone starts on the shifts as "Just me", with one plain line above the shift list for signing up
a child or others, and "Add another person" at the end. Same people, details, age rules, permission, and emails as
today. Mock-ups and a review first.

**What it changes:** the owner's 2026-11-29 decision 1 (docs/design-decisions/2026-11-29-privacy-page.md:33), "ask
first": "Before the shifts: 'Who are you signing up?' Just me / Me and others / Only my child or children", made because
"a parent skimming '1. Pick your shifts' signs themselves up instead of their child (severity 3)". The choice stays,
but as a line above the shifts instead of a page of its own.

## Owner decisions

| # | Question | Owner's answer |
|---|---|---|
| SS1 | The owner asked what the risk would be of removing the "Who are you signing up?" page and offering "sign up somebody else" at the end. Claude named the risks (a parent taking the child's shift, a child's sign-up asking for different details, age-limited jobs flagged late, groups losing the shared start) and suggested a middle path: start on the shifts as "Just me", one line above the shift list ("Signing up your child or others? Choose who first"), and "Add another person" at the end | "Let's build the middle path now" |
| SS2 | The mock-up panel (docs/design-reviews/2026-12-10-signup-start-mockups.md, finding 1): a parent can still confirm their child's shift as their own. How strong should the check be? | "Ask on Your details": one required question at the top of Your details, "Who's working these shifts?" (Me / My child / I'm under 18 and signing up myself), in place of the "I'm under 18" checkbox; "My child" moves the shifts to the child |
| SS3 | Band contests, festivals, and fairs keep the older form's "Who are you signing up?" page. Change them too? | "Leave them for now": logged as a departure, [issue 461](https://github.com/cftrreanor/FieldCommandEvents/issues/461) |
| SS4 | Findings 2–5 and the severity 2 fixes in the report; today's problems as Later issues | "Take the advice". Filed [issue 459](https://github.com/cftrreanor/FieldCommandEvents/issues/459) (faint jobs a child can't take) and [issue 460](https://github.com/cftrreanor/FieldCommandEvents/issues/460) (every shift full). The designer's question 2 (the confirm step's child link lands on "Only my child or children") is taken as drawn |
