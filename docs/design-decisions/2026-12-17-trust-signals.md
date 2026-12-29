# Decisions: trust signals on public sign-up pages and emails (2026-12-17)

Review: docs/design-reviews/2026-12-17-trust-signals.md

| # | Finding | Severity | Decision | Notes |
|---|---|---|---|---|
| 1 | "Nothing else" leaves out emails the app sends | 3 | Take the advice | Each email hint lists what's sent; history groups add "may also thank you or invite you back" |
| 2 | Meeting page says three things about who sees the booking | 3 | Take the advice | One sentence from the account type for both hints; the box is gone from the booking page |
| 3 | Pinned bottom bar gets too tall | 3 | Fix it differently | Owner: the deletion line sits just above the bar, not in it |
| 4 | Director opt-out promise isn't true in the database | 3 | Take the advice | Owner: account clean-up built in this piece. Clean-up clears the account link and deletes accounts with no other role; unconfirmed code accounts go after 7 days; "Don't keep my details" box and a choice link in the email |
| 5 | Printed deletion date goes stale when the event moves | 3 | Fix it differently | Owner: rule plus date on every line. Built with the dates worked out in `src/lib/trust.ts` (same day counts as the clean-ups, guarded by tests), not a database function (see "Built differently" below) |
| 6 | Volunteer history decided at clean-up, not sign-up | 3 | Take the advice | `volunteers.history_ok` is saved at sign-up; only those are copied into the history |
| 7 | Under-18 sign-ups told "deleted" but permission is permanent | 3 | Take the advice | "The permission you gave for Riley is kept as a record." |
| 8 | Info link leaves the form | 3 | Take the advice | Opens in the shared window on form pages; /your-info has "Back to [event]" |
| 9 | Link-preview picture unreadable at chat size | 3 | Take the advice | 52 px group and line, 104 px title, the day; "Event · Group" title; directors' links say "No password needed" |
| 10 | Severity 2 list in the report | 2 | Take the advice | All fixed on the spot, including email records removed with each clean-up |

## Owner choices during design

- Info page: its own short page, /your-info. It doesn't mention the director opt-out (owner, 2026-12-17).
- Whose name shows: the group's (organization) name, also as the email sender "[Group] via [product]".
- Deletion lines: rule plus date ("kept for 10 days after the event ends, then deleted on May 5, 2027").
- Director opt-out: unchecked box, 30 days; the checked text says account access ends with the details.
- The public footer's product promotion is replaced by a "How we handle your info" link.

## Built differently from the mock-ups (owner to confirm at the PR)

1. The "How we handle your info" footer link shows on every event and organization page, so pages with a deletion
   line show the link twice.
2. The booking note hint names the group ("Only Ms. Patel and Oak Hill Elementary's organizers see your note"),
   not "the school's".
3. Teacher accounts say "Ms. Patel and the people helping run this" (no pronoun).
4. The volunteer confirmation email keeps its existing editable footer below the new lines.
5. One-tap "Register with your saved details" has no opt-out box (the choice link in the email covers it).
6. The booking's own manage page still shows its older privacy box.
7. Deletion dates are worked out in the app, not by a database function (finding 5).
8. The new email footer lines are fixed text, not editable on /admin/emails.
9. The volunteer deletion line shows on the review step (just above Confirm sign-up), where the flow ends.
10. The director intro keeps its first sentence ("you can change your answers while registration is open").
11. Keep as is (owner, 2026-12-17): the volunteer phone hint stays "Helpers running your job see it only on the day of
    your shift." Helpers see it from the start of the shift's day, or from 3 hours before a shift that starts before
    3 AM (`shift_phones_open`); the owner chose the simpler wording over naming that case.
