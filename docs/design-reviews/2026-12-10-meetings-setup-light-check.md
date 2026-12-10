# Meetings setup: light check of the M2 fixes (2026-12-10)

An AI review, not testing with real people. Reviewers: UX Designer, Content Manager, Software Engineer, and the
consultant (the roles that raised the fixed findings), each cold, on the changed screens only (33, 34, 37, 43, 59–63,
66–71, 75, with 21 and 51 for comparison). Reports kept outside the repo.

**Consultant's verdict:** build after fixes. "Handle the 66 conflict on the page itself."

## Blocks people (severity 3)

| # | Finding | Found by | Handling |
|---|---|---|---|
| L1 | Place or link changed after people booked (60, 61, 63): "Their reminder the day before has the new place" isn't true for anyone whose reminder already went out (meeting today or tomorrow), calendar invites keep the old room or link, and a changed video link sends people to a dead link | 4 of 4 | Words made true (M2). Emailing them is issue 418 |
| L2 | Someone booked while editing (66): "reload the page" alongside "your changes aren't saved yet"; it doesn't say reloading loses them, says "Someone may have" when we know who, and shows an old count | 3 of 4 (Engineer 2) | Words made true and the count fixed (M2). Keeping the edits and showing 62's choice in place is new behavior: issue 451 |
| L3 | Unpublished with bookings (59): the 4 people get no reminder while it's unpublished, and the screen doesn't say so | Engineer | Words made true (M2). Reminders and calling meetings off: issue 454 |
| L4 | Contact email failed (68): "Ready to publish" and an active-looking Publish beside "Publishing waits for this"; the error says "select Retry" and the link says "Try again" | 3 of 4 (consultant 3) | Fixed (M2): the bar and button say it's waiting, one name for the action |

## Should fix (severity 2)

| Finding | Handling |
|---|---|
| "Saving…" said three times on 67 | Fixed: once |
| 62: "Choose above" when an option is already chosen; "Your meetings lists them first after saving" | Fixed words |
| 37: "Not saved" when the boxes filled in correctly did save | Fixed words, true to the code |
| Waiting-room box: repeats the line above, Zoom's word, fragment help; "How" (69) is about 20 lines, no Teams steps, Zoom limits can go out of date | Fixed: shorter, one voice, plain "How to turn it on", a line for Teams, no plan details |
| Live place: "nobody is emailed" said twice; the line says "place" when only the link changed | Fixed |
| Unchecking a way to meet while people booked that way | Already filed: issue 419 |
| Contact email on both More options and Publish | Already decided (CB5); in issue 448 |
| Two end times on the event page; one place with three names on event day; summary one word per line at 1440; pinned bar squeezed | Shared with conferences: issue 448 (M2) |
| People left out keep their old times with no deadline | Already decided (2026-11-08 meetings steps) |
| Unpublished has no way to call the meetings off | Issue 454 |

Severity 1 polish (counts repeated on the event page, "Fill this in", "Not saved" while typing, last save wins when two
organizers edit, "tick" on the server) is in the reviewers' reports; "tick" is already a build note.

## What's working well

"Save and email 2 people" (62), the unpublished banner (59), Cancel and Save on published pages, Publish waiting for the
contact email (67), and "Or uncheck Video" as a way out.
