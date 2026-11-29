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
