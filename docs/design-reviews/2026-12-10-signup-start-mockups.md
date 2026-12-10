# Design review: volunteer sign-up starts on the shifts (mock-ups)

| | |
|---|---|
| **What was reviewed** | 39 mock-ups in `2026-12-10-signup-start-mockups/`: the start, the who choice in place, picking, Your details, review, moving a shift to a child, a shared shift link, the confirm step's child link, a teen alone, a group back at the start, and full and closed |
| **Stage** | Mock-ups before building |
| **Size** | Mock-up panel (it removes a step): UX, UI, Content, Engineer, and the consultant |
| **Date** | 2026-12-10 |
| **Scope** | Owner SS1 (docs/design-decisions/2026-12-10-signup-start.md) |
| **Not reviewed** | The job list and job pages themselves, detail fields beyond the new lines, emails, the organizer's side |

## The consultant's verdict

Build after fixes. A real improvement: most people now start picking right away, and a parent who picked as
themselves no longer loses the pick. But the question this change had to protect, whether a parent signing up only
their child can end up taking the shift, "still gets a yes": the way out is a quiet link at the same weight as "Change
details", and the screen where the mistake starts says nothing about who the shift is for. The change that would help
most: on Your details, one required question, "Who's working this shift?" (Me / My child / I'm under 18 and signing up
myself), in place of the "I'm under 18" checkbox and the move link, and the shift owner's name everywhere the shift
appears.

## In short

- **5 findings block (severity 3).** One needs the owner (how strong the catch is); four have clear fixes.
- **Fix in the mock-ups (A):** 17 more.
- **Today's behavior, for issues (C):** 2.
- **Owner questions (D):** 2, plus the designer's three, folded in below.

## Blocks people (severity 3)

### 1. A parent can still confirm their child's shift as their own · severity 3 · found by 1 of 5 (consultant), with UX, UI, and Content on the same lines at 2
- **Where:** 15 (job page: just "Picked"), 17 (Your details: "Is this shift for your child? Move it to your child", a one-line link above the heading), 18 (review: the same link under "Maya Brooks (you) · Concessions")
- **What happens:** Maya, from a group-text link, is "Just me" by default. She picks, and Your details asks for *her* details, which she types. The only cue is a small link, repeated on review beside a big pinned "Confirm sign-up". She's booked, Sam isn't, Sam's age is never checked, and the organizer expects the wrong person. This is the severity 3 risk from 2026-11-29 that the old page was built to stop.
- **Who it hurts:** The volunteer parent on a phone, the PTO president in the car line, and the front office (wrong name on the day's list)
- **Standard:** Heuristics 1 and 5; WCAG 2.5.8 (the key action is a link about 24 px tall)
- **Reviewers disagree on how strong the catch should be:**
  - **Consultant:** one required question at the top of Your details, "Who's working this shift?" (Me / My child / I'm
    under 18 and signing up myself). It replaces today's "I'm under 18" checkbox, so adults answer one tap instead of
    reading past a checkbox. "My child" runs the move; nothing is pre-selected for someone who arrived on the default.
  - **UX:** ask once, on review only, inside the person's card, as a 44 px button worded by count; take it off the top
    of Your details because most people are just themselves.
  - **UI and Content:** a button, not a link; "Picked this for your child? Give it to your child instead".
- **Bucket:** D, owner question 1

### 2. Moving a shift to a child who's too young for it isn't designed · severity 3 · found by 3 of 5 (UX, Engineer, consultant)
- **Where:** 19 → 22. The example shift has no age limit.
- **What happens:** The move happens before the child's age is typed. If the shift is 12 and up or adults only, nothing
  says so until review turns Confirm off. The server refuses it either way, so nothing unsafe is saved.
- **Suggested fix:** On the child step, once an age rules the shift out, say so under the age box: "Concessions 4:00–5:30
  PM is for ages 12 and up, so it can't go to Sam" with "Keep it as mine" (switches to Me and others) and "Pick another
  for Sam". The child's job list shows the moved shift first with the reason and the same choices.
- **Bucket:** A

### 3. Back at the start with a child added, the child disappears · severity 3 · found by 5 of 5
- **Where:** 26
- **What happens:** No "Signing up" line, and the bar says "You: 1 shift picked". In child-only mode that's untrue. The
  built page shows the group line here today (Engineer).
- **Suggested fix:** The who line names people in every state ("Signing up: You and Sam B." or "Signing up: Sam B."),
  and the bar lists each person ("Sam: 1 shift"). "You" never shows in child-only mode.
- **Bucket:** A

### 4. Changing who after picking isn't shown · severity 3 · found by 1 of 5 (UX)
- **Where:** 16 ("Change who you're signing up" with a shift picked), against B03 (today clears the picks)
- **What happens:** The move fixes the later steps, but nothing shows what the who control does to picks on the start,
  job list, or a link with a shift.
- **Suggested fix:** Choosing "Only my child or children" with picks never clears them: it moves them, with "Your shift
  goes to your child · Undo". "Me and others" keeps them as the parent's. Draw it.
- **Bucket:** A

### 5. The under-13 stop throws everything away, even when the parent is the one typing · severity 3 · found by 3 of 5 (consultant 3; UX, Content 2)
- **Where:** 25c
- **What happens:** A parent who missed the move and checked "I'm under 18" to enter their 11-year-old is told to find a
  parent, tap "Choose who first", and start over. "Nothing was saved." The link it copies doesn't carry the shift.
- **Suggested fix:** A main button "I'm their parent: sign them up here", which switches to child-only, carries the
  child's name and age, and moves the shift. "Copy link" copies a link that opens child-only with the shift (as 24 does).
  Words: "Nothing was saved. Send this link to a parent or guardian. Your shift comes with it."
- **Bucket:** A

## Should fix (severity 2): fix in the mock-ups (A)

- **One who line, everywhere** (5 of 5): "Signing up: Just me · Change" (44 px), one form on the start, job list, job
  page, and details, naming people once added; "Signing up a child or others?" only while nothing is picked; never
  "Choose who first" (it reads as a required stop, and "first" is wrong after a pick).
- **The who card pushes the first action below the half-way line** (consultant, UI): the one-line who row fixes it.
- **The open choice** (UI, Engineer, UX at 1): no outer box; it closes when an option is tapped, with "Keep Just me" and
  Esc to close; focus goes to the question on open and back to "Change" after, with the new state announced.
- **Moving sends the parent back to step 1** (UX): with valid parent details, the move goes straight to "Your child".
  One step label on every path; no number used twice (Content too).
- **Undo the move, and Back after it** (UX, Engineer): "Undo" in the move note restores the sign-up as it was; Back
  does the same instead of leaving an empty review.
- **What the move covers** (Engineer): all shifts or some (with 2 or more, a checkbox per shift; a kept one makes it Me
  and others); items stay the parent's; it hides once "I'm under 18" is checked or anyone is added.
- **The bar while a shift waits for the child** (consultant, Content, UI): "1 shift waiting for your child", not "No
  one added yet".
- **Help text over two lines** (Content, consultant): one line each, the rest behind ⓘ (parent phone, child email and
  phone, the "You don't take a shift" paragraph said once).
- **Typed details lost following "Signing up your child?" from the confirm step** (UX, Engineer): carry name, email,
  and phone over; the link needs a new address value (`?who=children`).
- **A shared link to one shift** (Engineer, UX, UI): today a plain `?shift=` link is ignored, and the ones that work
  (`?via=more|org`) open the confirm step (`page.tsx:220`, `:226`). Screen 23 is dropped and links keep today's
  behavior.
- **Back from the start leaves the page and loses picks** (Engineer): new with this change, since the start now holds
  picks. Keep it one step into history once anything is picked.
- **Dark mode for the new parts** (UI, Engineer, consultant): 11 dark shows the closed panel; redraw 11, 21, 22, 25b,
  and 25c in dark.
- **Small text actions** (UI): every in-flow action at least 44 px tall (the Engineer says the link style already is;
  check in the build); the move and "Add another child" as outline buttons.
- **The move wording** (Content, UX): by count ("Picked these for your child?"), and in the parent's words, not "move".

## Today's behavior, for issues (C)

- **Jobs a child can't take are too faint to read** (UI 5 and 6): 2.7:1 text and three looks for "not available" in the
  built job list.
- **Every shift full is a dead end** (UX, Content, UI): "See the shifts and items" reads as this event's, and there's no
  organizer contact as on the closed page.

## Owner questions (D)

1. **How strong the catch is** (finding 1): one required "Who's working these shifts?" on Your details in place of the
   "I'm under 18" checkbox (recommended: it stops the mistake at the moment a parent types their own name, and costs
   adults one tap they'd spend on the checkbox anyway), or a button on review only.
2. **Other kinds of events** (Engineer 9, designer question 3): band contests, festivals, and fairs keep today's "Who are
   you signing up?" page. Recommend: keep them as they are, logged as a departure, with an issue to follow.

The designer's other two questions are answered by the fixes: question 1 (both details and review) by owner question 1,
and question 2 (the confirm step's link lands on "Only my child or children") is taken as drawn.

## Polish (severity 1)

Child example name not "Maya O." ("Jordan T."); "room for 6 more"; one name for who sees details ("the people running
this event"); the teen panel drops the repeated "Signing up: Just me" and puts its reason inside the option; "Next: your
details" waits for a pick; the "Under 18" box isn't shown in child-only mode; age boxes use `NumberInput`; one place for
"Remove Sam"; "More ways to help" hidden when empty; desktop Confirm in brand at its natural width; links in dark use
the brand token; "Back to review" says where it goes.

## What's working well

- "Just me" as the default: most people start picking one tap sooner than today (B01 against 10)
- Picks survive a change of mind; today they're cleared (B03)
- Age rules show in place with the reason in the child's name ("Not for Sam: ages 12 and up")
- "From your link: Concessions … It goes to your child" carries intent through a link
- Buttons name the next thing ("Next: add your child", "Sign up Sam"); the server still checks every rule in one call
- Keyboard shots keep the field above the pinned bar; dark mode follows the tokens where it was drawn

## Limits

This is an AI review, not testing with real people. Before launch, have two or three parents sign up a child from a
group-text link on their phones, without being told what to look for.
