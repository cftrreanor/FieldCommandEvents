# Design review: sign-up start, short check of round 4 (mock-ups)

| | |
|---|---|
| **What was reviewed** | Round 4 mock-ups (after SS9: the hand-off cut down) |
| **Stage** | Mock-ups before building |
| **Size** | Short light check: UX, Content, consultant |
| **Date** | 2026-12-10 |

## Verdicts

All three: build after fixes. UX: "Nothing blocks." The consultant and Content each found one severity 3, both fixed by
wording.

## Blocks people (severity 3)

- **U1. A teen can answer as an adult with one natural tap** (consultant): "Yes, for me" sits above "Yes, for me, and
  I'm under 18". **Fix:** "Yes, for me (18 or older)" / "Yes, for me (under 18)" / "No, for my child". (Today's "I'm
  under 18" checkbox has the same risk; this is no worse, and the fix makes it better.) **Bucket:** A
- **U2. The privacy lines contradict each other** (Content; consultant at 2): one sentence everywhere, true to
  `PHONE_SEEN_BY`: "Organizers see contact details, and helpers on event day. Deleted 10 days after the event ⓘ"; the
  permission note says what is kept ("We keep your check, as proof of permission"). **Bucket:** A

## Should fix (severity 2)

- **Already decided (B):** splitting several shifts between parent and child (UX, consultant): SS9 says no split; the
  parent adds their own shift at review. The required question (UX, consultant): SS5.
- **A, fix in the mock-ups:**
  - Drop 18b: the question is required, so the review's second net never shows (consultant, UX).
  - 26b "Only my child": put "Remove your shift" under its reason, as "Just me" has "Remove Sam" (UX, consultant).
  - "Pick another for Sam" → "Let it go and pick another for Sam", and add "Let it go" (UX, consultant).
  - Under 13 on a phone: "Text this to a parent" (share sheet) first, "Copy link" second, no raw link (consultant).
  - Ready look: 12 says "You: no shift yet (that's OK)" so the ready button makes sense (consultant).
  - First screen: "Work a shift" in the top half on an 844 px phone (consultant).
  - Words (Content): one back
    label "‹ Shifts and items"; "Signing up: your child or children" before a name; one items line ("Items to bring go
    under your name. Add them on the review step"); 24 "Not held yet: it's saved when you confirm"; a named permission
    line ("I'm Sam's parent or legal guardian, or I have their permission to sign Sam up"); 20c "Sam is 18, so Sam signs
    up as an adult: full name, and no permission needed".
  - Severity 1 lists from the three reports.
- **Not taken:** a "No, for someone else" answer (Content): it would add hand-off paths that SS9 cut; signing up
  another adult stays with "Add a child or others" at the top and "Add another person" at review.

## Next

Fixes go to the designer; then the owner sees the mock-ups for approval. No further review round.
