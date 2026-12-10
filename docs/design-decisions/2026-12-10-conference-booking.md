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
| CK4 | Reschedule's main button was built filled before a time is picked (as drawn in mock 46), while Book stays muted (CK2) | "As recommended": muted like Book, the one "not ready" style |
| CK5 | Build differences from the approved mock-ups (built check, 54fe0b7d): a server or security-check error no longer clears the picked time (today's page had this bug); on iPhone a box being typed in scrolls clear of the pinned bar, on the volunteer sign-up sheet too; "Fill in the marked boxes." for every missing box; Book names the day on weekly hours; the sheet's "Now" line wraps; 44 px outside-hours links | "Yes all as recommended" |

## Light check (2026-12-10, consultant and engineer)

Nothing drawn needs new behavior. Fixed in the mock-ups: "Who sees your details" kept under "You're booked"; the note
kept after "That time was just taken", with the times outlined; "Fill in the marked boxes." kept in the bar; no
negative "open" count; the booked card's green fill; the calendar's last-month arrow disabled; no new "No meetings
booked yet." line beside open times; the "Now" line kept with the keyboard up; the security check and a reschedule
error drawn.

## Choices recorded elsewhere, written down here (issue audit, 2026-12-10, lesson L47)

So they aren't proposed again. Owner: "Yes all as recommended."

- **Who sees bookings:** since `20261228000000_reschedule_meetings.sql`, `is_conference_teacher` is `is_event_admin`: the
  Hosts on the account and the event's Co-hosts see and manage bookings, so another host changing times gets the same
  "doesn't fit" question the teacher gets (issue 417 closed). docs/DATA-PRIVACY.md and the Your meetings footer say so (CK1).
- **Free is one conference day on purpose:** several evenings use paid weekly hours (src/lib/pricing.ts; issue 420),
  and weekly hours always use the month calendar, where full days stay visible and greyed (L45 met). A "Full evening"
  day button isn't needed (issue 438 closed).
- **Changed times are already handled:** meetings that no longer fit get "keep them booked and email each a link to
  pick a new time" (2026-11-08-meetings-steps.md), and moving the day sends updated invites. Issue 418 covers only
  room, video link, and passcode changes.
- **"Add to calendar" on the booked screen:** not wanted (CK3).

