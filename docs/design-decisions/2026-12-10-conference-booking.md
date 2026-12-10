# Conference booking page and Your meetings, phone first (2026-12-10)

Spec: `docs/design-specs/2026-12-10-conference-booking-and-meetings.md`. Mock-ups:
`docs/design-reviews/2026-12-10-conference-booking-mockups/`.

**Scope (owner):** a phone-first update of the families' booking page (through "You're booked") and the teacher's Your
meetings page. Interface only, as with conference setup (CS1–CS2) and volunteer sign-up: the same fields, rules, saves,
emails, defaults, and choices. The change-or-cancel page, the meetings summary, and emails are out of scope.

## Owner decisions

| # | Question | Owner's answer |
|---|---|---|
| CK1 | Your meetings' footer says "Only you and your co-hosts can see these families and their notes", but since 20261228000000_reschedule_meetings.sql the Hosts on the account and the event's Co-hosts can all see and manage bookings. The "Only the teacher who set up this conference…" view is also outdated, and shows only if the access check errors | "Fix wording here": the footer names the Hosts on the account and the event's Co-hosts, and docs/DATA-PRIVACY.md drops its outdated "Other hosts on the same account see how many times are booked" line. Removing the not-teacher view changes behavior, so it's filed as an issue |
| CK2 | Should the pinned Book button keep today's muted "not ready yet" look until a time, name, and email are in (the designer drew it solid)? | "Keep it muted": the one "not ready" button style (decisions 2026-11-08) stays |
| CK3 | "Add to calendar" on the You're booked screen (issue 437)? Recommended on 2026-11-07 (2026-11-07-meetings.md line 18) but never built | Not wanted: "we avoided this because we have a calendar invite sent to them". Every family gets a calendar invite with the confirmation email. Supersedes the 2026-11-07 line; issue 437 closed |

## Light check (2026-12-10, consultant and engineer)

Nothing drawn needs new behavior. Fixed in the mock-ups: "Who sees your details" kept under "You're booked"; the note
kept after "That time was just taken", with the times outlined; "Fill in the marked boxes." kept in the bar; no
negative "open" count; the booked card's green fill; the calendar's last-month arrow disabled; no new "No meetings
booked yet." line beside open times; the "Now" line kept with the keyboard up; the security check and a reschedule
error drawn.
