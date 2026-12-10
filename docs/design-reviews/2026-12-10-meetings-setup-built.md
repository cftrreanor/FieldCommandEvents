# Meetings setup: built-page check (2026-12-10)

An AI review, not testing with real people. Reviewers: Software Engineer and the consultant, each cold, comparing the
built pages (`2026-12-10-meetings-setup-built/`) with the approved mock-ups. Reports kept outside the repo.

**Verdicts:** consultant "ship after fixes"; Engineer, nothing that blocks (no severity 3 or 4).

## Found and fixed (ed2abbd2)

| Finding | Found by | Fix |
|---|---|---|
| A room copied from the last event showed "✓ Saved" where the mock-up says "Not saved yet · Check the room" (40) | Consultant, 3 | The copied room isn't saved until the box is touched; the bar and header say "Check the room" until then |
| Step bar showed "Where you'll meet" as Done (21, 24, 30) | Consultant, 2 | Test data, not a bug; re-shot from drafts with no place |
| "4 people who booked" counted past meetings on some pages | Engineer, 2 | One upcoming count everywhere (`upcomingBookedCount`) |
| Pressing Publish while the email saves lost keyboard focus | Engineer, 2 | One button that changes state |
| Publish could wait forever if the email save hung | Engineer, 2 | After 10 seconds, the email box's failed state and "Not published yet" |
| The waiting-room help lost Zoom's 40-minute limit and "join before host" | Engineer, 2 | Two lines back in "How to turn it on" (a difference from the approved words, for the owner) |
| The conference privacy line said "Only you and co-hosts" | Engineer, 2 | "Only your account's Hosts and this event's Co-hosts see family details" |
| Reload could leave Save stuck; "Everything else is saved" while saving; the "not emailed" note twice; "try again" wrap; a hover tint in a shot | Engineer and consultant, 1 | Fixed |

## Left as approved or scheduled (issue 448)

"Fill in Last meeting ends by" when the end is before the start (24), break −/+ buttons, the address box width, the
event page's 12:00 PM header, the pinned bar squeeze (62), and the narrow card summary at 1440 (70, 71).

## Differences from the approved mock-ups, for the owner

Listed in `2026-12-10-meetings-setup-built/README.md`: Reload as a 44 px button (66); "plan" from the database (53, 54;
issue 448); two added Zoom lines (69); the conference privacy line (c-10); checking In person saves right away, as
conferences do; a video-only event no longer asked to "Check the room", and no duplicate "Saved" toast after a place
change (both kinds); Meetings' Event settings get SP1 spacing; the place refusal names who can change it.
