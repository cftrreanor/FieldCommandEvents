# Decisions: one Privacy page (2026-11-29)

Review: docs/design-reviews/2026-11-29-privacy-mockups.md (full panel). The attorney's notes arrived 2026-11-29 for the
Student data privacy page; the owner chose to turn that page into one Privacy page at /privacy, each section's plain
promise followed by the attorney's formal wording. Nothing publishes until the attorney approves the combined page.

| # | Question | Decision | Notes |
|---|---|---|---|
| 1 | The approval record for volunteers under 18 is kept forever (severity 3) | Owner: **say it now, ask the attorney** | The page says plainly it's kept as proof of permission; the attorney says how long it should be kept, and that rule is built after |
| 2 | Children aged 5 to 17 can sign themselves up (severity 3) | Owner: **change the form now** | Only an adult can sign up a volunteer under 13; enforced in the form and the database, with a security test. The page says so |
| 3 | How the formal wording shows | Owner: **always open** | All visible, in a tinted box that reads as separate in light and dark; nothing hidden behind a toggle |
| 4 | Untrue lines on today's live page, and everything else | Owner: **fix now, the rest as recommended** | A small PR now makes today's page true (volunteer history, extra email recipients, our staff, feedback, duplicating, Sentry, IP, cookies, meetings, request forms); feedback is deleted after 1 year; every other finding as the reviewers suggested |

## Light check of the live fixes (2026-12-01)

Reviewers: Software Engineer, UX Content Manager, consultant (screenshots in
docs/design-reviews/2026-11-29-privacy-live-fixes/). Owner decisions:

| # | Question | Decision | Notes |
|---|---|---|---|
| 1 | A parent sent by an under-13 child has to take a shift before adding the child (severity 3) | Owner: **parent can sign up just the child** | An adult can sign up only their child without a shift; the child's message says "Ask a parent or guardian to open this link, sign up, and add you", and the parent is shown how to add a child |
| 2 | A teen using a parent's email is filed under the parent's adult record (severity 3; older bug) | Owner: **separate record** | The teen gets their own record, contact email the parent's, with age checks and a permission record |
| 3 | Copies of feedback in the issue tracker and team email aren't deleted automatically | Owner: **say it honestly** | The page says the app copy goes after a year, and the issue-tracker and team-email copies are deleted by hand once dealt with |
| 4 | Everything else | Owner: **all as recommended** | Including the under-13 check using what the form said (not a row that shares an email); "Your shifts aren't held, so ask soon" |
| 5 | Ages are self-reported: someone under 13 who unticks "I'm under 18" is treated as an adult (severity 1) | Owner: **accept the honor system** | No proof of age is asked for. The form says under-13s need a parent or guardian, and anyone who says they're under 18 gives their age; the database checks what the form says |

## Light check, round 2 (2026-12-01)

Reviewers: Software Engineer, UX Content Manager, consultant. Owner decisions:

| # | Question | Decision | Notes |
|---|---|---|---|
| 1 | A parent skimming "1. Pick your shifts" signs themselves up instead of their child (severity 3) | Owner: **ask first** | Before the shifts: "Who are you signing up?" Just me / Me and others / Only my child or children. The third skips the parent's own shifts and goes to their details, then the child's; a shared shift link carries over to the child |
| 2 | Everything else | Owner: **all as recommended** | Including: a parent who signs up only their child can see, cancel, and get the reminder for the child's shift; the form says at the moment of permission that the record is kept permanently; the page and district packet list a child's own optional email and phone; a returning teen who forgets "under 18" isn't made an adult record |

## Light check, round 3 (2026-12-01)

Reviewers: UX Designer, UI Designer, UX Content Manager, Software Engineer, consultant (the new "Who are you signing
up?" step). Owner decisions:

| # | Question | Decision | Notes |
|---|---|---|---|
| 1 | The saved permission words prove the wrong thing (severity 3) | Owner: **two clear versions** | Adult signing up anyone under 18: "I'm the parent or legal guardian of each volunteer under 18 in this sign-up, or I have their parent or guardian's permission to sign them up." Teen signing up alone: "My parent or legal guardian has given me permission to sign up." The attorney can refine them |
| 2 | Everything else | Owner: **all as recommended** | Including: the parent's email and done screen give each child's date, place, "report to", and calendar links; a "Signing up your child?" link on the confirm step; the child's message names "Only my child or children"; a parent can add a shift for themselves without starting over; spreadsheet imports and a teen's friends don't reach a parent's inbox (an under-18 a teen adds needs an email); layout and wording fixes |
