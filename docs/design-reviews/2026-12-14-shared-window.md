# Design review: one shared window for every pop-up

| | |
|---|---|
| **What was reviewed** | Built pages: a question (Remove the Gold level?), a form (Add a sponsor), Reschedule meeting, "Discard your changes?" in a form and in Reschedule, and the event-day tab bar with More closed and open; phone 390 and laptop 1280 (tab bar at 390 and 900) |
| **Stage** | Screenshots before the PR |
| **Size** | Light check (UX Designer, UI Designer, Content Manager, usability consultant; owner asked for it after the build) |
| **Date** | 2026-12-14 |
| **Not reviewed** | The pages behind the windows; dark mode; a real phone keyboard |

## The consultant's verdict

Build after fixes. The shared window is sound and consistent and protects typed work. Their one big worry, that the
event-day tabs hide which job needs help, came from our stand-in page (it used job names as tabs); the real tab bar holds
event tools, and the real job bar already marks each job ("◆ 2 not here", and More names the job that needs you). So
nothing blocks.

## Blocks people (severity 3–4)

None after checking. Two were rated 3:
- **Tabs show no job status** (UX, UI, consultant): a stand-in artifact, see above. Dropped.
- **Reschedule's main button looks faded** (UX, UI, consultant): the app's one muted "not ready yet" style; tapping it
  says what's missing. Dropped as already decided.

## Should fix (severity 2): fixed in this PR

1. **Focus didn't start on the safe button in every question** (consultant): Remove a sponsor level, Save the new
   times, the team questions, Sign out, Cancel and Reschedule meeting, the needs questions, and Delete job started on the
   title. Each now starts on its way out ("Keep Gold", "Stay signed in", "Keep the meeting", …).
2. **The discard question laid its buttons out differently** (UX, UI, consultant): now the same as any window's
   buttons; on phones Keep editing filled on top, from 820 px one row, Discard on the left and Keep editing on the right.
3. **Discard's line didn't say what it costs** (Content, consultant): "What you typed or chose isn't saved" →
   "What you entered here will be lost."
4. **Keep editing lost your place** (UX): it now goes back to the box you were in.
5. **Reschedule with "Type in a time" unseen** (UX): checked; it fits the box at phone and laptop sizes.

## Polish and out of scope

Issue 502 (Later, 5 of 12): the tab bar's selected-tab contrast, the More list title and "Event page" link,
Reschedule's title and "(optional)" placement, and "No level" wording. Not filed: an Undo after removing a level (the
Sponsors page already has Undo lines), every tab sharing one icon (stand-in only), "Close" smaller than 44 px (it's
44 × 44), and a keyboard-open check (a real-phone check before merging).

Dropped as already decided: the muted "not ready" button (decided.md, Layout); "Close" at the top and "Cancel" at the
bottom of a form, and no Close on a question (SW2, SW3); the More list from the side on tablets (owner, 2026-12-14);
a filled red action in a question versus an outlined red Discard (main action versus second choice).

## What's working well

- Way-out buttons name what you keep ("Keep Gold", "Keep original time"); actions name what they do.
- Questions say who's told before they act ("Nothing is emailed", "We'll email Ava Lopez's family a new invite").
- Discard is asked inside the same window, with Keep editing filled and focused.
- The box-in-the-middle and side-drawer split is easy to predict; phone sheets keep big buttons in thumb reach.

## By role

- **UX Designer:** wanted the discard question not to strand the person, and the "Type in a time" state shown.
- **UI Designer:** layout jumps in the discard question; raised Close size and status text size (Close checked fine).
- **Content Manager:** the discard line, and repeats in the More list title.
- **Consultant:** the only one to catch the focus start not matching what we said; button order across windows.

## Limits

This is an AI review of screenshots, not testing with real people. Before merging, the owner tries it on a real phone
from the Vercel preview, including the keyboard open in Reschedule.
