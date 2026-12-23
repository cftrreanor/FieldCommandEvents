# Decisions: visitor check-in on phones, part 1 (2026-12-23)

Family registration and door check-in, the first event kind in the phone redesign. Interface only: same fields, rules,
saves, emails, and who sees what. Part 2 (Parent Registration and the setup steps) comes later. Mock-ups were on a
canvas the owner commented on, after one panel round (UX, UI, Engineer).

| # | Question or finding | Decision | Notes |
|---|---|---|---|
| 1 | Photo ID checkbox | "I'll bring my photo ID" | The full rule sits right above it |
| 2 | Late families told to check in at the door, which turns them away | Send them to the front office | Closed page and door say the same |
| 3 | Front office count on a phone parents can see | Hosts and Co-hosts only | Door staff still see the note on the person's row |
| 4 | "sign-ups by…" and "No account needed…" above the form | Remove | Owner: "they are here to sign up, not be advertised to". Changes 2026-12-17-trust-signals for this page |
| 5 | Hints under email and phone | One "Why do we need this?" ⓘ line under the phone | Who sees the phone number is one tap away. Changes 2026-12-17-trust-signals for this page |
| 6 | Why we ask for a phone | General: "in case [group] needs to contact you" | |
| 7 | Counts at the door | The number alone, no "adults" | Only adults register |
| 8 | "Signal" in messages | "Internet connection" | Other pages: issue 536 |
| 9 | A double tap undoes a check-in; another phone's check-in can be undone | Undo ignores its first second and never offers to undo someone else's tap | Engineer review |
| 10 | Rows move while several phones check people in | A listed family stays until the search or filter changes | Engineer review |
| 11 | Register looks switched off | Keep as is | Settled style; the bar says what's still needed |

Design approved by the owner on 2026-12-23. Other public pages get 4 and 5 later (issue 535).
