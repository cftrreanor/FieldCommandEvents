# Design review: sign-up start, light check of round 2 (mock-ups)

| | |
|---|---|
| **What was reviewed** | Round 2 mock-ups (screens 10 on) in `2026-12-10-signup-start-mockups/`, after SS2–SS4 |
| **Stage** | Mock-ups before building |
| **Size** | Light check by the five roles that raised round 1's findings: UX, UI, Content, Engineer, consultant |
| **Date** | 2026-12-10 |
| **Not reviewed** | Other event kinds' sign-up (issue 461), emails, the My volunteering page |

## The consultant's verdict

Build after fixes. Much better than today: the who-choice no longer blocks the first screen, picks are kept (with Undo)
when the choice changes, and the required question on Your details catches most parents who picked for their child as
"Just me". The main test still fails in two places, where a parent who meant every shift for their child can still end
up working one (R1, R2). The change that would help most: a shift whose owner isn't settled stops the flow. It never
counts as picked for the child, never falls back to the parent without a tap, and Review waits until the parent decides.

The Engineer found no database change needed: every path reaches `sign_up_group` the way "Only my child or children"
already does, so age, under 13, adults-only, held spots, 6 others, and permission all stay enforced on the server.

## Blocks people (severity 3)

### R1. A shift ruled out for the child is drawn as picked for him · severity 3 · found by 5 of 5
- **Where:** 21b (and 20)
- **What happens:** The box says Carnival games "can't go to Sam" (ages 12 and up, Sam is 10). Below it the card has
  the picked look and "✓ 1 shift picked", the bar says "Sam: 1 shift picked", and Review is live. Nothing says where the
  shift goes if the box is never answered. The shift's name and times also differ from 18–19 and 22.
- **Suggested fix:** Until the box is answered, the card looks as in 21 ("Not for Sam: ages 12 and up"), the bar says
  "Sam: nothing yet · 1 shift to sort out", and Review scrolls to the box with "Choose what happens to Carnival games
  first". Never give the shift to the parent quietly. The check uses every server rule (age, held spots, overlap), runs
  after the age box loses focus, and its reason comes from the same rule check (Engineer).
- **Bucket:** D, owner question 2

### R2. With two or more shifts, one "My child" answer can still leave the parent working one · severity 3 · consultant
- **Where:** 17e
- **What happens:** After "My child", a nested checklist starts with one shift unchecked ("Unchecked shifts stay
  yours"). A parent who meant all of them for the child and taps Next works the other one. The checklist also splits
  the radio group (UI, Engineer, UX at 1). Content raised the wording at severity 2.
- **Suggested fix:** Separate answers for all and some: "Yes, all mine" / "No, all for my child" / "Some for me, some
  for my child" / "Yes, and I'm under 18", with the checklist only under "Some", after the whole group.
- **Bucket:** D, owner question 3

### R3. "Who" is asked two or three times, and the choices contradict the mode · severity 3 · Content (UX, consultant at 2)
- **Where:** 17, 17c, 16c, 17d, 24, 25b, 18
- **What happens:** "Signing up: Just me", then a required "Who's working this shift?" with nothing selected (an error
  if skipped), then the review asks "Picked this for your child?". In "Only my child or children" mode the question
  still offers "Me" and "I'm under 18" under "Your details (parent or guardian)". On 25b the teen sees two who-questions
  stacked.
- **Suggested fix (everyone agrees on):** no question in child-only mode (the banner and its Undo cover it); the
  review prompt shows only if the question wasn't answered. **Split:** Content and the consultant keep a required
  question, worded as a follow-up ("Is this shift for you?"); UX makes "you" the default with a "Not you?" link, so the
  common path can't hit an error.
- **Already decided?** SS2: "a required 'Who's working these shifts?' … replaces the 'I'm under 18' checkbox".
- **Bucket:** D, owner question 1

## Should fix (severity 2): fix in the mock-ups (A)

- **R4. Typed details survive every switch** (consultant, Engineer): changing the answer (17c→17d, teen and back)
  never clears what was typed; draw it. The confirm step's child link carries name, email, and phone through session
  storage (never the address), and a remembered person shows "Phone ending 0142".
- **R5. The who line keeps "Change" and its place** (UX, UI, consultant, Content): one order on every step (who line
  with Change, back link, at most one banner). 26 says "Signing up: You and Sam · Change", 25d "Signing up: Sam ·
  Change", and "Picked so far" groups picks by person.
- **R6. One Undo** (UX, Content, Engineer at 1): drop "Back: undo giving the shifts to your child" on 19–20.
- **R7. "Not ready" looks one way** (UI): the house solid-muted style on 10, 11, 14, 27, 22, and while a required
  question is unanswered.
- **R8. The unavailable option** (UI, consultant, UX): solid edge, no live radio, "Not available: under-18s need a
  shift of their own", aria-disabled with the reason as its description.
- **R9. Short header after the start screen** (UI): 13, 16c, and 24 use the short header, as 17 does.
- **R10. Tap targets** (UI): Change and each ⓘ get a 44 px tap area.
- **R11. "Give it to your child instead" is a text link** (UI), not a button as heavy as "Add another person".
- **R12. One banner, Undo on the right** (UI, Content): 19, 20, 25d; 25d says "Sam is added with the shift picked. Now
  add your details · Undo".
- **R13. The age box is a warning box** (UI): warning fill and edge, equal buttons side by side.
- **R14. Ruled-out rows keep readable text** (UI): muted text, a different fill, no chevron, not faded.
- **R15. The bar keeps its layout with the keyboard open** (UI; UX, consultant at 1), and the 1440 review's button
  sits on the right (UI; others at 1).
- **R16. "Me and others" with nothing picked** (UX): one rule. The bar says "You: nothing yet · you can add others
  next" and the button "Next: add someone".
- **R17. The required question is a real form error** (Engineer): fieldset, legend, native radios, an error line under
  the group, focus to the first radio. One source of truth for the answer, so arrow keys never leave stray state.
- **R18. An 18-year-old "child"** (Engineer): an age of 18 or more turns them into an added adult ("Sam is 18, so
  they'll sign up as an adult"); under 5 shows today's message.
- **R19. The `?who=children&shift=` link works** (Engineer): the full form takes any open `?shift=`; `who` is read only
  as "children" and then removed from the address. A filled shift says so.
- **R20. "‹ Your picks" in child-only mode** (Engineer): the link and the phone's Back agree.
- **R21. Items stay with the parent** (Engineer): in child-only mode a bake-sale item shows on the parent's review row.
- **R22. Words** (Content): "Add a child or others" (no "Tap"); "Cancel" for "Keep Just me"; 25c "I'm Sam's parent:
  sign Sam up here" and "Or send this link to a parent or guardian. It includes the shift you picked. Nothing is saved
  yet"; 24 "For your child: Concessions, 4:00–5:30 PM · Undo"; 19 "If blank, organizers get your number instead";
  "I'll work it myself" (which switches to Me and others, with "You're now signed up too · Undo"); 15/24 "It stays
  picked if it's still open" (nothing is held, Engineer).
- **R23. The story matches** (UX, UI, consultant): one moved shift, with one name and time, from 15 to 22.
- **R24. The takeover carries the teen's parent fields** (Engineer): the parent email and phone the teen typed fill
  the parent's details on 25c → 25d.

## Owner question 4 (Engineer, severity 2)

The under-13 stop's "I'm Sam's parent: sign Sam up here" is a big button in front of an 11-year-old. The server rule
isn't bypassed: it sends a new adult booker, as "Only my child or children" already does today, with the parent's own
details and the permission box required. The Engineer asks that keeping it be the owner's call.

## Severity 1 (fixed with the A list)

Footer wording in one pattern; one form of "We'll send the confirmation here"; "organizers" in the privacy lines; 17c
bar "Choose who's working this shift"; 14 back link "‹ Shifts or items"; the 21 intro in two lines; one dark link
colour; one radio grey; "Remove Sam" aligned the same on 21 and 22; the 22 heading on one line; 16b drawn with its "picks
stay yours" message; Change gets aria-expanded and focus moves to the choices and back.

## Not changed here

Refresh still drops picks and typed details (today's behavior, Engineer E16). The keep-picks issue nearest it is
[issue 425](https://github.com/cftrreanor/FieldCommandEvents/issues/425); no new issue.

## Reports

Reviewer reports are in the session scratchpad (`sst/r2-*.md`); this file is the record.
