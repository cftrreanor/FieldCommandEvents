# Design review: event-day page for Coordinators, volunteer screens (light check)

| | |
|---|---|
| **What was reviewed** | Redrawn volunteer screens (01–11, 11b, 13–17, 20 and 26 Volunteers side, 31, 32), 120 shots at 390, 820, and 1440, light and dark |
| **Stage** | Mock-ups before building, after owner decisions EV11–EV25 |
| **Size** | Light check, interface only (owner, 2026-12-12): UX Designer, UI Designer, Content Manager, usability consultant |
| **Date** | 2026-12-12 |
| **Not reviewed** | Band and choir screens (issue 476), the before-event page (12), history, setup, how it's built |

## The consultant's verdict

Build after fixes. The core loop works on a phone outdoors: see who's missing, tap once, reach them. Three things to fix
before building: a second tap can land on Undo, wider screens hide other jobs' problems that the phone shows, and
"Guardian not confirmed" gives no guidance. The change that would help most: stop a second tap from undoing the
first.

## Blocks people (severity 3)

### 1. Counts disagree for the 10 seconds after a tap · found by 4 of 4
- **Where:** 02 and 17, all widths. Header "5 of 6 here", sections "Not here yet · 2" and "Here · 4", bar "1 not here"
- **Fix:** Every count changes at the moment of the tap; the row stays put but is counted where it's going
- **Decision:** _pending_

### 2. A second tap lands on Undo and reverses the mark · found by 2 of 4 (consultant, UI)
- **Where:** 02 and 17. Undo appears in the button's exact spot (owner's choice, EV11)
- **Fix:** Keep Undo in place, but ignore taps on it for the first second, and show the time left ("Undo · 8s")
- **Decision:** _pending_

### 3. Tablet and computer hide other jobs' status behind "Your jobs (5)" · found by 4 of 4
- **Where:** 08 at 820 and 1440. The phone's More shows "◆ 1 not here"; the wide bar shows nothing for the other jobs
- **Fix:** "Your jobs (5) · ◆ 3 not here in other jobs"
- **Decision:** _pending_

### 4. "Guardian not confirmed" says nothing about what to do · found by 4 of 4
- **Where:** 07, Eli Brandt. Mark as here sits enabled next to it
- **Fix:** One line under the name ("Check with the Host before Eli starts"), Call parent first in his Contact sheet. The
  rule itself is issue 477
- **Decision:** _pending_

## Should fix (severity 2)

- **No-show is hidden inside "Contact" on phones** (4 of 4): once the shift has started, a small "No-show" text button
  on the row beside Contact
- **Between shifts, the next shift's buttons sit under "Later today"** (3 of 4): within 30 minutes, it becomes the Now
  card, "Starting soon · 9:00 PM"
- **"Didn't save" doesn't say what** (4 of 4): "Not marked as here. Check your signal" with Try again, and a ⚠ icon
- **After midnight, "Ends next day" is wrong** (2): "Ends 1:00 AM"; "Done for today" instead of "Shifts over"
- **Offline line** (3): plain words and one punctuation style, "Offline since 7:20 PM. You can't mark people here until
  you're back online. You can still call and text."
- **"Everyone's here" worded three ways; 26's "4 of 4" hides an open spot** (3): "✓ Everyone's here · 1 open spot"
- **Dark mode: secondary text is as bright as names** (UI): muted gray for secondary text
- **Undo gone: where a no-show sits, and how to fix a mark later, isn't drawn** (consultant, UX): draw the No-show group
  and the ⋯ on Here rows
- **Rows repeat "Shift started 7:00 PM"** (consultant, Content): "20 min late" instead
- **A failed first load isn't drawn** (consultant): "Couldn't load the day · Try again"
- **More tab "◆ 1 not here" doesn't say which job** (UI)
- **"1 late · 2 not here" on a Parking tab doesn't say who** (Content): "1 band late · 2 not here"
- **Open spots later today don't stand out** (UX): outside this page's job; issue
- Run against owner decisions, recommend keep: Contact on phones and ⋯ on wide (EV3); the switch styles (EV8, EV9)

## Polish (severity 1)

Close out card divider past its corners (07); "now." alone on a line (13); Here list order (03); skeleton bar shows 3
tabs (14); "noon" for 12:00 PM; ⋯ menu covers part of the next row on wide; index.txt describes 03 wrongly; "Marked as
here" / "Marked as no-show" wording; "Call Daniel" with the parent's name.

## What's working well

- Mark as here first and big; the first one in the top half on most phone screens
- Undo in place with no jump; offline line pinned, Contact still works offline
- Status always a word plus a shape; dark mode holds up
- Phone bottom bar shows every job's status; "No number on file" with Email; numbers hidden after the event

## Limits

This is an AI review, not testing with real people. Try the Undo and the counts with two or three real people on a
phone outdoors before launch.
