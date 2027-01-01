# Decisions: Cancel or get a refund, and canceling an event (2026-12-31)

Scope: one window on Account lists everything that's paid for, with what comes back, and lets the organizer cancel an
event that's in the way. **Design approved by the owner, 2026-12-31. Built 2027-01-01**, in its own PR after part 3 (PR 560).

Mock-ups: `docs/design-reviews/2026-12-31-refund-list/source/refund.html` (redraw: `node` the `shoot.js` beside it).
Reviewed by UX, UI, Content, Engineer, and the consultant ("build after fixes"); the fixes people see are drawn in.

## Owner's decisions

| # | What | Decision |
|---|---|---|
| RL1 | Name | One row, "Cancel or get a refund", replaces the separate cancel and refund rows |
| RL2 | A canceled event | Canceling it before its first day makes its month, year, or pass refundable, even if it was already published. Unpublishing or deleting doesn't. An event that has started can't be canceled for a refund |
| RL3 | Who's told | The organizer chooses whether to email people; on to start, with an optional note. Calendar invites we emailed come off either way, which takes a short calendar email. People without an email address are named |
| RL4 | After the event is canceled | Back on the list with a blue note, never green: "You can now get an additional $135.31 back for this month". Only the extra amount; no "additional" when nothing else comes back |
| RL5 | Window closed before finishing | A blue reminder on Account: "Finish your refund" (primary) and "Cancel your refund" (secondary), which clears the reminder and keeps the package. The refund stays available from the list |
| RL6 | After canceling or a refund | The window closes, with a blue note on Account. Good news (Restart monthly) stays green |
| RL7 | Co-hosts | Always emailed when their event is canceled, whatever RL3 says |
| RL8 | Event settings | The same "Cancel event" window there, without the refund lines |
| RL9 | People's details | Deleted on the usual schedule (volunteers 10 days, families 30), counted from the day it's canceled |
| RL10 | Its own PR | After PR 560. The payment switches stay off on the live site until both are live |

## For the build (from the Engineer's review)

- New event status `canceled` (its own migration, before any that uses it), with who and when. Only one database function
  sets it, under a lock, checking the first day in the event's time zone, and it's final for every role. Duplicate for a rerun.
- Refund rules skip a publish record only when its event was canceled that way: monthly, yearly's 30 days, and passes.
  Return every event in the way, with the amount if they're canceled. Tests in `security_test.sql`.
- Several refunds in one confirm are one transaction, a year paid ahead first; refuse all if an amount changed. A repeat
  of the same request returns the first result.
- Emails: queue one row per invite inside the cancel, copying what's needed; one worded email per person, then calendar
  cancellations for their other invites. A canceled event isn't a try-it draft, so `sendEmail` mustn't hold these after
  the move to Free. New wording per kind, on the admin emails list. Directors only ever had a calendar download.
- These don't check the status today: `/my`, `/cal/[token]`, the family and band calendar files, a family's registration
  page, check-in functions, the volunteer digest, and a running kiosk. Release Zoom and Meet meetings.
- The total and buttons stay pinned at the bottom of the window, unpinned while the reason box is in use.
- Terms (`src/app/terms/page.tsx`) said fees are non-refundable; reworded 2027-01-01.

## Differences from the mock-ups, and what they didn't cover (for the owner, with the PR)

1. The cancel window says "Its page will say it's canceled" instead of "Its page comes down": anyone who opens an old
   link (the event, a registration, a booking) reads that it's canceled, its planned date, and who to contact.
2. Volunteer Leads and Coordinators are told as well as Co-hosts.
3. Whoever has the event's booked meetings on their calendar gets one short calendar email for each booking.
4. Booths and partners aren't emailed. The window says so, with how many there are.
5. An event that was published once and then unpublished can be canceled too.
6. A canceled event has its own page for its hosts and team: when it was canceled, whether people were emailed, the
   lists until they're deleted, a copy to run it again, and Delete. In My events it's under Past events, "Canceled".
7. Once monthly is canceled with no refund, canceling the event later doesn't bring the month back, unless they restart
   monthly first. The window offers the event first, before they agree.
8. A next payment saved on a card still has its own "Cancel this payment" row; the window says to cancel that one first.
9. With the email off, a volunteer added by import who never got an invite may still get the short calendar email.

**Terms:** Section 8 now points to Account for canceling and what comes back (owner, 2027-01-01).
