# Decisions: visitor check-in on phones, part 2 (2026-12-24)

The organizer's side: the setup steps and the Parent registration page. Same fields, rules, emails, and who sees what,
except where a row says otherwise. Mock-ups were on a canvas the owner commented on, after one panel round.

| # | Question or finding | Decision | Notes |
|---|---|---|---|
| 1 | Publishing didn't open parent registration, unlike other kinds | "Open it on publish" | New behavior. A closing time already past keeps it closed, and Publish says so. Publishing again after unpublishing opens it again |
| 2 | "Send the list to the school" | The school downloads it itself | The front office is a Co-host. The page says who downloaded it last and what's new since |
| 3 | Tabs on Parent registration | None, on any screen size | Rows open settings, link and QR code, and lists in windows; families and import are their own pages |
| 4 | Families as separate cards | One joined list | Each row opens the family's window |
| 5 | Too much data at once | Show only what matters now | The card changes by moment: no families, registering, closed, the day before, the day, after, deleted |
| 6 | Last names split from one box | One name at a time, nothing chosen to start | Only after an import with full names in one box |

Design approved by the owner on 2026-12-24.

## Built differently from the mock-ups

| Where | Built | Why |
|---|---|---|
| Event details | Place name (optional) and address (required) are two boxes | The shared place picker, as every other kind; the mock-up showed one box |
| Jobs and shifts step | The same job form as band contests, so jobs can also take things to bring | It is the shared step page |
| "Your school has a copy" | Undo sits after the words, not at the far right | The shared Undo control |
