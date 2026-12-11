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
| SS5 | Light check (docs/design-reviews/2026-12-10-signup-start-light-check.md, R3): "who" is asked on the who line, a required question, and again on the review. How should it be asked? | "Ask once, reworded": the question stays required, worded as a follow-up, "Is this shift for you?" (Yes, for me / No, for my child / Yes, and I'm under 18). No question in "Only my child or children" mode; the review's "Picked this for your child?" shows only if the question wasn't answered |
| SS6 | R1: a shift moved to a child who is too young for it. What happens until the parent chooses "I'll work it myself" or "Pick another for Sam"? | "Wait for their choice": grayed for the child, the bar says "1 shift to sort out", and Review goes back to the choice. Nobody gets the shift quietly |
| SS7 | R2: two or more shifts answered "for my child", with one left as the parent's | "All checked for the child": one "for my child" answer; every shift starts checked for the child, and the parent unticks any they'll work. The checklist sits after the whole group of answers |
| SS8 | Owner question 4: keep the under-13 stop's "I'm Sam's parent: sign Sam up here" button? | "Keep the button": the parent's own details and the permission box stay required; the child's shift and the parent email and phone the child typed carry over |
| SS9 | Round 3 light check (docs/design-reviews/2026-12-10-signup-start-light-check-3.md) found three severity 3s, all in the shift hand-off. The owner asked why this came up now and what is crucial. Claude named the three essentials (a parent can't end up on their child's shift; the child's age rules apply before confirming; nothing picked or typed is lost) and proposed cutting the hand-off down: "No, for my child" sends all picked shifts to the child, no checklist to split them; a parent who also wants a shift adds it at review with "Add another person"; Undo shows only on the page where the answer was given | "Yes". This replaces SS7's checklist (no splitting shifts between parent and child). T1 falls away; T2 and T3 are fixed as proposed |
| SS10 | Round 5 mock-ups (docs/design-reviews/2026-12-10-signup-start-mockups/OWNER.md, 12 screens) shown for approval before building | "Yes": approved to build |
| SS11 | After launch, on "How would you like to help?" with nothing picked, the bar at the bottom showed "Nothing picked yet" and "Next: your details" | "The sticky footer 'up next' shouldn't be showing on this screen at all": the bar is hidden there until something is picked; it comes back once a shift or item is picked, so "Next: your details" is there when needed |

The severity 2 and 1 fixes R4–R24 in the light-check report are made in the mock-ups as listed (bucket A).
