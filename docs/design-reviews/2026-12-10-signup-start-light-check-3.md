# Design review: sign-up start, light check of round 3 (mock-ups)

| | |
|---|---|
| **What was reviewed** | Round 3 mock-ups (screens 10 on) in `2026-12-10-signup-start-mockups/`, after SS5–SS8 |
| **Stage** | Mock-ups before building |
| **Size** | Light check by the same five roles: UX, UI, Content, Engineer, consultant |
| **Date** | 2026-12-10 |

## Verdicts

All five: build after fixes. The consultant: "Moving 'who' to one line above the shifts is a clear win over B01 … The
weak spot is status." The change that would help most: every line on screen says only what is true now, from one
state (the who line, the banner, and the bar's ready look).

## Blocks people (severity 3)

### T1. Unchecking a shift on 17e leaves every label saying the parent takes no shift · UX, Engineer (Content at 2)
- After SS7 ("All checked for the child"), unchecking one isn't drawn. The who line ("Only my child or children"), the
  banner ("Your 2 shifts go to your child"), the heading ("parent or guardian"), and 22 ("not taking a shift") all
  stay wrong.
- **Fix:** the moment any box is unchecked, the who line becomes "You and your child", the bar "You: 1 shift · Your
  child: 1 shift", the heading drops "(parent or guardian)", and one line under the list says "You'll work 7:00 – 8:00
  PM yourself". Draw it. **Bucket:** A (follows SS7)

### T2. "Your shift goes to your child · Undo" follows the parent onto later pages · consultant (UX, Content, Engineer at 2)
- It stays on 19, 20, 21, 21b, 21c, where it sits above "Not for Sam: … can't go to Sam", and nobody can tell what
  Undo would throw away.
- **Fix:** the banner and its Undo show only on the page where the move happened (16c, 17d, 24, 25d). Later, the who
  line and bar carry it; an age conflict shows only the warning box. Undo restores exactly the moment of the move.
  **Bucket:** A

### T3. "You're now signed up too" says something is saved when nothing is · Content (consultant at 2)
- **Fix:** "You'll work Carnival games, 4:00 – 6:00 PM · Undo". Keep 19's "Your child" form unchanged on 20b (UI,
  consultant). **Bucket:** A

## Should fix (severity 2): fix in the mock-ups (A)

- **T4. One "not ready" rule** (UI, UX, consultant): the bar button takes the not-ready look whenever tapping would
  stop the person (required boxes empty, an unanswered question, a shift to sort out: 12, 13, 16c, 17b, 17f, 21b,
  25d), stays pressable, and says what's missing.
- **T5. The who line names people** (UX, Content, consultant): before a name, "Your child"; after, names, including
  the parent whenever she has a shift or an item ("You and Sam" on 22b, matching "Confirm sign-up for 2 people").
- **T6. The question** (UX, Content, consultant): name the shift ("Is Concessions, 4:00 – 5:30 PM for you?"), keep both
  "Yes" answers together ("Yes, for me" / "Yes, for me, and I'm under 18" / "No, for my child"), red only after a tap.
  The question stays required (SS5; UX and the consultant would rather default it, already decided).
- **T7. 26b acts in place** (UX, consultant): "Just me" offers "Remove Sam and his shift? · Remove / Keep" there; "Only
  my child" offers "Give your shift to Sam", as 16c does, with Undo.
- **T8. The page doesn't jump under a finger** (UI, consultant, Engineer): on 17d the banner sits below the answers;
  the age check runs when the age box loses focus, with a short line under it, and the full box waits for Sam's jobs.
  Choosing in the who panel applies on click or Enter, not while arrowing (consultant).
- **T9. Ruled-out rows** (UI): one look in both themes (no fill, hairline edge, "Not for Sam" tag); the intro no
  longer says "grayed out".
- **T10. "Filled up" is a warning** (UI), with "Your child: nothing yet · 1 shift to pick" in the bar.
- **T11. 44 px tap areas** (UI) for "Add a child or others", "Change", "Cancel", and Undo.
- **T12. Legend drawn once** (UI, Engineer): "Is this shift for you?" floats inside the card as on 17e.
- **T13. One true phone line** (UX, Content): "Organizers see it, and helpers on event day" (true to `PHONE_SEEN_BY`),
  details behind ⓘ; review footers to "Only organizers see contact details. Deleted 10 days after the event ⓘ".
- **T14. Words** (Content): "Uncheck any you'll work yourself" (brand voice: check, not tick); "Not available when
  you're under 18"; one order for adding others (details first: 12 says "You: nothing yet" and "Next: your details");
  "Parent or guardian, no shift".
- **T15. Spots kept for adults** (Engineer): the moved-shift box words every rule (`whyNot`), not only age.
- **T16. Scale** (Engineer): picks grouped one line per person ("Sam: 2 shifts"); past two people the bar counts.
- **T17. First screen** (consultant): "Work a shift" starts in the top half at 390 (one-line description).
- **Build notes** (Engineer, no mock-up change): drop the `who` step from the Back-button history; the child link
  carries typed details without the address (one page or session storage).

## Tally and lessons

Tally row added. L1 and L7 got "Again in" lines.
