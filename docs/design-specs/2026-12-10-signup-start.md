# Volunteer sign-up: start on the shifts

**Scope (owner SS1, one line):** the volunteer sign-up drops its separate "Who are you signing up?" page; everyone starts
on the shifts as "Just me", with one line above the shifts for signing up a child or others, and "Add another person"
at the end. Same people, details, age rules, permission, and emails as today.

Phase: **Design, round 3** (mock-ups redrawn after the light check and owner decisions SS5–SS8; round 2 followed the panel and SS2–SS4). Decision log: `docs/design-decisions/2026-12-10-signup-start.md`.
Mock-ups: `docs/design-reviews/2026-12-10-signup-start-mockups/` (README lists every screen; `B01`–`B05` are today's
build). Rendered from real code: today's components, and a throwaway copy of `signup-form.tsx` with this change, on the
git-ignored route `/qa/signup-start?s=start|childlink-link|childlink-link-remembered|childlink-link-full|net|teenlink|shifts-start|confirm-step`. Made-up people only: Winter
Carnival at Cedar Ridge Elementary, Maya Brooks and her son Sam (10).

Size: a change to one page's flow, so mock-up panel (UX, UI, Content, Engineer, consultant), light and dark, 390 /
820 / 1440.

**Not in scope:** the other event kinds that still use the older one-page form (`vol` false, for example fair volunteer
shifts) keep their "Who are you signing up?" step (signup-form.tsx 2006–2100, 2188–2193; owner SS3, issue 461); the
quick confirm step's own screen (only where its child link lands changes); faint unavailable jobs (issue 459) and the
every-shift-full screen (issue 460), which are today's problems and are not redesigned here; emails, the server, the
database, My volunteering.

## 1. Today (the code on `claude/signup-start` at `a25b9e4c`)

- The step-through (`signup-form.tsx`, volunteer events) opens on `{ kind: "who" }` whenever sign-up is open and the
  event has shifts (`asks`, line 181; `initialStep`, 204). The who page (876–961) has the three choices; one tap moves on.
- After a choice, "Signing up: Just me · Change who you're signing up" (`signingLine`, 815–824) sits above "How would
  you like to help?", the booker's job list, and the parent's details. It goes back to the who page, only until anyone
  is added.
- "Only my child or children" goes to "1. Your details (parent or guardian)" (`startFor`, 198), then "2. Your child",
  then the child's jobs, then "3. Check and confirm". Picks made before choosing it are **cleared**: "Your pick was
  cleared because you're not taking a shift." (`choose`, 475–492; shot B03). A shared link's shift goes to the first
  child (`addPerson`, 459–465).
- The review (1532–1700) has "+ Add another person" (outline), which turns "Just me" into "Me and others". A parent who
  picked as themselves can't say the shifts were for their child there: they'd have to remove their own shifts and add
  the child, or start over.
- The quick confirm step for one adult (`confirm-step.tsx`, from another event's "More ways to help" or the organization
  page) has "Signing up your child? Use the full sign-up form" (privacy-page decisions, round 3), which opens the full
  form on the who page with "From your link: Concessions, 4:00 – 5:30 PM. It stays picked whichever you choose."
- A shift reaches the full form only from those links (`page.tsx` 218–224: `wanted` needs `via`); there it starts checked.

## Round 2 changes

Panel report: `docs/design-reviews/2026-12-10-signup-start-mockups.md`. Owner decisions: SS2 (the question on Your
details), SS3 (other kinds keep their page), SS4 (take the advice on findings 2–5, every severity 2 item, and the polish
list).

| Finding | What changed |
|---|---|
| 1 (sev 3), SS2: a parent who picked as "Just me" can skim past the move line | One required question at the top of Your details, "Who's working this shift?" (Me / My child / I'm under 18 and signing up myself). Nothing pre-selected on the default "Just me"; "Me" pre-selected only if they chose "Just me" in the open choice. Replaces the "I'm under 18" checkbox there. The move line is gone (17, 17c, 17d, 17e, 17f) |
| SS2: 2+ shifts, only some for the child | "My child" with 2+ shifts asks "Which shifts are for your child?" with a box per shift; a kept shift makes it "Me and others"; items always stay the parent's (17e) |
| SS2: the review's catch | Kept as a 44 px outline button in the parent's row, by count: "Picked this for your child?" [Give it to your child instead] / "Picked these…" [Give them to your child instead] (18) |
| SS2: whose shift is it | Every shift line on the review ends with its owner ("Concessions · 4:00 – 5:30 PM · you", "… · Sam") (18, 22); a picked row on a job page says "Picked for you" or "Picked for Sam" (15, 21) |
| 2: a moved shift the child's age rules out | Shows under the child's age box as soon as it's typed: "Carnival games 4:00 – 6:00 PM is for ages 12 and up, so it can't go to Sam" [Keep it as mine] [Pick another for Sam] (20); the same at the top of Sam's job list (21b) |
| 3: the who line doesn't say who | Names people in every state: "Just me", "You and Sam", "Sam"; the bar lists each person ("You: 1 shift · Sam: 1 shift"); never "You" when only children are signing up (21, 22) |
| 4: changing who after picking | Moves picks, never clears them, with "Undo" in the note ("Your shift goes to your child · Undo") (16b, 16c) |
| 5: under 13 is a dead end for the parent standing there | "I'm their parent: sign them up here" (filled) switches to the parent path on the same screen, the typed name and age becoming the child (25c, 25d); the link to send carries `?who=children&shift=…` |
| One who line, not a box plus a line | Everywhere: "Signing up: Just me · Change" (Change is a 44 px link). Under it, only while nothing is picked, a muted "Signing up a child or others? Tap Change". "Choose who first" is gone (10, 14, 16) |
| The open choice was a box in a box | No outer box: heading, "Up to 7 people in one sign-up", three cards, "Keep Just me". Closes on choosing, on "Keep …", or Esc (11) |
| The move went to the parent's details again | When the parent's details are already valid, the review's button goes straight to "Your child" (19) |
| Step numbers reused across paths | No numbers: "Your details (parent or guardian)", "Your child", "Sam's shifts", "Last step: check and confirm" |
| Undo / Back after a move | Both restore the snapshot from before the move (who, picks, step); Back on "Your child" says "Back: undo giving the shifts to your child" (19, 20) |
| The bar after a move | "1 shift waiting for your child" until the child is added (17d) |
| Help text ran to three lines | One line each, the rest behind an ⓘ (email, phone, child's email, child's phone) |
| The confirm step's child link lost typed details | Carries name, email, and phone to the full form (`?who=children`), prefilled (24) |
| Screen 23 (a plain `?shift=` landing on the job page) | Dropped. Today's link behavior stays (page.tsx 220, 226: a plain `?shift=` is ignored; `via=more|org` opens the confirm step) |
| Back from the start leaves the page with picks | Once anything is picked, the phone's Back from the first screen stays in the page (section 2.10) |
| Dark coverage | Dark shots for 10, 11, 17, 17d, 18, 21, 22, 25b, 25c |
| Small targets, mixed button styles | 44 px for every action; the move and "+ Add another child" are outline buttons |
| "room for 6 more" for the first child | "Adding your first child · up to 6 children" (20) |

## Round 3 changes

Light check: `docs/design-reviews/2026-12-10-signup-start-light-check.md` (R1–R24, severity 1 list). Owner decisions
SS5–SS8 settle R1–R3 and owner question 4. Where this table and section 2 below disagree, this table wins: section 2 is
round 2's text, kept for the reasoning, with the round 3 words in section 3.

| Finding or decision | What changed (screens) |
|---|---|
| SS5, R3: ask once, reworded | The question is "Is this shift for you?" ("Are these shifts for you?" for 2+): **Yes, for me** / **No, for my child** / **Yes, and I'm under 18**, still required, nothing chosen on the default "Just me" ("Yes, for me" chosen if they picked "Just me" or "Me and others" themselves on the who line). No question when "Only my child or children" was chosen on the who line or came from the child link: the banner and its Undo say where the shift goes (13, 16c, 24). After "No, for my child" the question stays, answered, so it can be changed (17d, 17e). The review's "Picked this for your child?" shows only when the question wasn't answered; every step-through path passes the question, so it doesn't show on 18, and 18b draws its look |
| SS6, R1: wait for the parent's choice | A moved shift the child can't take is worked out once the age box is left, from every rule the server checks (`blockedFor`: age, adults-only, spots held for adults, overlap), never while typing. Until "I'll work it myself" or "Pick another for Sam" is chosen it counts nowhere: the row has the ruled-out look ("Not for Sam: ages 12 and up"), the bar says "Adding Sam · 1 shift to sort out" (20) or "Sam: nothing yet · 1 shift to sort out" (21b), and "Review and confirm" goes back to the box with "Choose what happens to Carnival games first" (21c). "Next: pick Sam's shifts" still goes on (the box is at the top of Sam's jobs too). Nobody gets the shift quietly |
| SS7, R2: one "for my child" answer (superseded by SS9 in round 4: no checklist) | One "No, for my child"; with 2+ shifts, "Which shifts are for your child?" sits after the whole radio group (outside the fieldset), every shift checked, "Untick any you'll work yourself". An unticked shift stays the parent's and makes it "Me and others" (17e) |
| SS8, R24: keep the takeover | "I'm Sam's parent: sign Sam up here" stays. The parent email and phone the teen typed fill the parent's details; the name boxes are empty; the permission box stays required on the review (25c, 25d) |
| R4: typed details survive | Changing the answer never clears what was typed (17c → 17d). The child link's details come from session storage (never the address); a remembered person shows "Phone ending 0193 · Use a different number" (24b; the sample data's number) |
| R5: the who line keeps its place and link | One order on every step: the who line, then the back link, then at most one banner. The line names people and always has its link ("Signing up: Sam · Change" on 19–22 and 25d, "You and Sam · Change" on 20b and 26). "Picked so far" groups picks by person (26). With people added, Change opens the same choice; a choice that would drop someone says why (26b) |
| R6: one Undo | "Back: undo giving the shifts to your child" is gone; "‹ Your details" goes back one step (19, 20) |
| R7: "not ready" looks one way | The house muted button (solid muted fill, readable words, 1.5 px edge, still pressable; a tap says what's missing): "Next: your details" with nothing picked (10, 11, 14, 27), the main button while the question is unanswered (17, 17f), and Confirm until the permission box is checked (22, 22b). Empty detail boxes keep today's filled button (L13) |
| R8: the unavailable option | Solid hairline edge on the page fill, no radio, title in full text, "Not available: under-18s need a shift of their own" under it, `aria-disabled` with that line as its description (25b) |
| R9: short header after the start screen | The full header only on the start screen ("How would you like to help?", or a shifts-only event's job list) and the closed/full screens; 13, 16c, and 24 are short |
| R10: tap targets | Change and "Add a child or others" have a 44 px hit area with side padding; each ⓘ is already a 44 × 44 px button (InfoButton), drawn the same |
| R11: the review's move is a text link | "Picked this for your child? Give it to them" in the row's own link style (18b) |
| R12: one banner, Undo on the right | One banner per step, Undo a 44 px button on its right that wraps as a whole (16c, 19, 20b, 24, 25d). The group count moved to the bar ("Adding Sam") |
| R13: the box is a warning box | Warning fill, warning edge with a thick left edge, a bold lead ("Not for Sam:"), two equal buttons (20, 21b, 21c; see departures for their layout) |
| R14: ruled-out rows stay readable | Muted text at full strength on the page fill, hairline edge, no chevron, no fading (21, 21b) |
| R15: the bar keeps its layout | With the keyboard up the status stays left and the button right (17b). At 1440 the review's Confirm is on the right, its hint on the left (18-1440) |
| R16: "Me and others" with nothing picked | Ready, not muted: "You: nothing yet · you can add others next" and "Next: add someone", which opens your details with "Save and add another person" (12) |
| R17: a real form error | `fieldset` and `legend`, native radios (one radio look), `aria-invalid` on them, the error line under the group linked by `aria-describedby`, focus to the first radio and scrolled clear of the bar (17c). One `answer` state: arrow keys only change the answer; the child is created at "Next: your child" |
| R18: an 18-year-old "child" | On leaving the age box, 18 or more makes them an added adult: "Sam is 18, so they'll sign up as an adult" with "Change the age"; the name label becomes "Full name" (20c). Under 5 shows today's "Please enter an age from 5 to 17 for anyone under 18." under the box (not drawn) |
| R19: the `?who=children&shift=` link | The full form takes any open `?shift=`; `who` is read only as "children" and removed from the address. A filled shift says so: "Face painting, 4:00 – 6:00 PM filled up. Pick another for your child after their details" (24c) |
| R20: "‹ Your picks" in child-only mode | Not shown; the phone's Back agrees (it can't open the parent's picking pages in that mode). The waiting shift is changed on Sam's shifts (13, 16c, 24) |
| R21: items stay with the parent | In child-only mode a bake-sale item shows on the parent's review row, under "Parent or guardian, not taking a shift" (22b) |
| R22: words | "Add a child or others" (the who line's link while "Just me"); "Cancel"; "I'm Sam's parent: sign Sam up here"; "Or send this link to a parent or guardian. It includes the shift you picked. Nothing is saved yet."; "For your child: Concessions, 4:00 – 5:30 PM. It stays picked if it's still open · Undo"; "If blank, organizers get your number instead"; "I'll work it myself" with "You're now signed up too · Undo" |
| R23: one story | Concessions, 4:00 – 5:30 PM is the moved shift on every main-story screen (15–19, 21, 22, 24, 25); the ruled-out branch is Carnival games, 4:00 – 6:00 PM on all of its screens (20, 20b, 21b, 21c). See the mock-up README |
| Severity 1 | Bar words in one pattern ("Nothing picked yet", "1 shift picked"; named: "You: 1 shift · Sam: nothing yet"; "Your child: 1 shift"); "We'll send the confirmation here" without a period everywhere; "organizers" in the phone hint and the review's privacy line; 17c "Choose who this shift is for"; "‹ Shifts or items"; Sam's intro in two lines; one dark link colour (the brand #9CC3EE); one radio look; "Remove Sam" left-aligned on 21 and 22; "Last step: check and confirm" on one line; 16b drawn with "Your pick stays yours. You'll add others after your details"; Change has `aria-expanded`, the choice opens under the line with focus on its heading, and Cancel, Esc, or a choice returns focus to the link; the "· you" tag only when more than one person signs up |

## Round 5 changes

Light check 4: `docs/design-reviews/2026-12-10-signup-start-light-check-4.md` (U1, U2, the Should-fix A list), plus the
severity 1 lists of its three reports where they add no new path. Not taken, as decided: splitting shifts (SS9), a
"No, for someone else" answer, and an optional question (SS5). This table wins over the earlier ones. 18b is removed (the
question is required, so the review's second net never shows; build the review without it); no screen added.

| Finding | What changed (screens) |
|---|---|
| U1: a teen could answer as an adult | **Yes, for me (18 or older)** / **Yes, for me (under 18)** / **No, for my child** (17–17f, 25b, 25c) |
| U2: one true privacy line | Review footer "Organizers see contact details, and helpers on event day. Deleted 10 days after the event ⓘ" (18, 22, 22b); the phone hint stays "Organizers see it, and helpers on event day ⓘ". Permission note "We keep your check, as proof of permission." |
| Drop 18b | Screen and PNG removed; the review has no "Picked this for your child?" net |
| 26b "Only my child" | "Remove your shift" under its reason, as "Just me" has "Remove Sam"; both are indented under their reason. Removing the shift (and any items) chooses "Only my child or children" |
| The ruled-out box | Three stacked buttons: "I'll work it myself", "Let it go and pick another for Sam", "Let it go" (drops the shift and stays on Sam's jobs) (21b, 21c) |
| Under 13 on a phone | "Text this to a parent" (the phone's share sheet) first, "Copy link" second; the raw address is no longer shown (25c) |
| The ready look on 12 | "You: no shift yet (that's OK)" beside the ready "Next: your details" (12) |
| First screen | Unchanged from round 4: "Work a shift" starts in the top half at 390 × 844 (10) |
| Words | "‹ Shifts and items"; "Signing up: Your child or children" before a name (16c, 17d, 17e, 24, 24c); one items line "Items to bring go under your name. Add them on the review step." (21, 21b, 20b); 24 "For your child: Concessions, 4:00 – 5:30 PM. Not held yet: it's saved when you confirm."; the named permission line "I'm Sam's parent or legal guardian, or I have their permission to sign Sam up." (22, 22b); 20c "Sam is 18, so Sam signs up as an adult: full name, and no permission needed." |
| Severity 1 (UX, Content, consultant) | Bar "Adding Sam · 1 shift" (19, 20c); "1 shift needs a choice" for a shift still to sort out (20, 21b, 21c); the keyboard bar "1 shift picked" (17b); one review button pattern "Confirm sign-up" / "Confirm sign-up for Sam" / "Confirm sign-up for 2 people"; no "· Sam" after a shift in its own card (22, 22b); "Sam's shifts" (first name only); "Or pick a job" in sentence case; the unavailable "Same shifts as you" row at muted-text strength, not faded (20b); "Just me" hint "What you'll do, then your details" (11); the under-13 hint keeps only "A parent or guardian needs to sign you up." (17f, 25b); banners end every sentence with a period ("Your shift stays yours. You'll add others after your details." on 16b); 25d's banner says where the email and phone came from ("Check the email and phone Sam typed, and add your name."); 24c "Pick another shift for your child on the next step."; the who line's link hides while the choice is open (11) |

## Round 4 changes

Light check 3: `docs/design-reviews/2026-12-10-signup-start-light-check-3.md` (T1–T17). Owner decision SS9 replaces
SS7: smaller and simpler, no splitting. Where this table disagrees with the round 3 table or section 2, this table wins.
No screen was added or removed; 17e is redrawn without its checklist, and 20b moved to Sam's jobs (see departures).

| Finding or decision | What changed (screens) |
|---|---|
| SS9 (replaces SS7), T1 no longer applies | "No, for my child" sends every picked shift to the child. The 17e checklist ("Which shifts are for your child?") is gone; 17e shows two shifts both going to the child, with "Your 2 shifts go to your child · Undo". A parent who also wants a shift adds herself on the review with "+ Add another person" |
| T2: the banner stays on its page | "…goes to your child · Undo" shows only on the page where the answer was given (16c, 17d, 17e, 24, 25d). Later pages carry the move in the who line and the bar only (19, 21, 22); an age conflict shows only the warning box (21b) |
| T3: nothing saved is claimed | "You'll work Carnival games, 4:00 – 6:00 PM · Undo" (20b). 19's "Your child" form is unchanged |
| T4: one not-ready rule | The bar button takes the muted not-ready look whenever tapping would stop the person, and stays pressable and says what's missing: empty required boxes (13, 17d, 17e, 19), an unanswered question (17, 17b, 17f), a shift to sort out (21b, 21c), and permission (22). 12 stays ready (see departures) |
| T5: the who line names people | "Your child" before a name (16c, 17d, 24), then names: "Sam" (19–22, 25d), "You and Sam" whenever Maya has a shift or an item (20b, 22b, 26) |
| T6: the question | Names the shift: "Is Concessions, 4:00 – 5:30 PM for you?"; for 2+ "Are these 2 shifts for you?" with the shifts listed under it. Order: **Yes, for me** / **Yes, for me, and I'm under 18** / **No, for my child**. Still required; red only after a tap (17c) |
| T7 (owner: keep it simple) | On 26b, "Just me" says "Not available while Sam is added" with a "Remove Sam" button right under it, which removes Sam and closes the choice. No other hand-off machinery |
| T8: nothing jumps under a finger | On 17d the banner sits below the answers. On "Your child", leaving the age box shows one short line under it: "Carnival games is for ages 12 and up. You'll choose what happens to it on the next step." (20); the full box waits for Sam's jobs (21b). The who choices apply on click or Enter (they are buttons, so arrowing never chooses) |
| T9: ruled-out rows | No fill, hairline edge, no chevron, a "Not for Sam" tag beside the job name next to its rule tag ("Ages 12 and up"); the intro says "Sam is 10, so some jobs say "Not for Sam."" (21, 21b) |
| T10: "filled up" is a warning | Warning box (warning fill, thick left edge); bar "Your child: nothing yet · 1 shift to pick" (24c) |
| T11: 44 px tap areas | Every text-link button ("Add a child or others", "Change", "Cancel", "Undo") is at least 44 × 44 px |
| T12: legend drawn once | Reshot: the question's legend sits inside its card on every screen (17–17f, 25b) |
| T13: one true phone line | Phone hint "Organizers see it, and helpers on event day" with the details behind ⓘ, also for a remembered phone (24b). Review footer "Only organizers see contact details. Deleted 10 days after the event ⓘ"; the ⓘ holds the item and retention lines, including "except the permission record" when anyone is under 18 (18, 22, 22b) |
| T14: words | "Not available when you're under 18" (25b); 12 says "You: nothing yet" and "Next: your details"; "Parent or guardian, no shift" (22, 22b). "Uncheck…" no longer appears: the checklist is gone (SS9) |
| T15: every rule in the box | The box and the short line word each rule: "is for ages 12 and up", "is for adults only", "has only spots kept for adults left", "is at the same time as Sam's … shift" |
| T16: scale | "Picked so far" is one line per person ("You: Concessions · 4:00 – 5:30 PM", "Sam: 2 shifts") (26, 26b). Past two people the bar counts ("3 people · 4 shifts"; not drawn) |
| T17: first screen | "You can do both. Start with either." on one line; "Work a shift" starts at 231 px of 844 at 390 (10, 12) |

## 2. The design, screen by screen (round 2)

### 2.1 The first screen (10, 27)

No who page. The sheet opens on "How would you like to help?" (10), or the job list on a shifts-only event (27), as
"Just me". Above the step's heading, one line, the same on every screen that has it:

- Signing up: **Just me** · [Change]
- (only while nothing is picked) Signing up a child or others? Tap Change (small, muted)

No tinted box. 820 and 1440 the same, in the page column.

### 2.2 The choice, opened in place (11, 12, 25b)

"Change" replaces the line with the choice, no outer box: **Who are you signing up?** (h2), "Up to 7 people in one
sign-up", today's three cards and hints, and a "Keep Just me" link under them ("Keep {current}"). An option that isn't
open to them shows its reason inside its card (25b: "You're under 18, so you need a shift of your own").

- Choosing a card closes it. "Keep …" or Esc closes it unchanged. No history entry either way.
- **Just me / Me and others:** the line reads the choice ("Me and others" also sets "Me" on the details question) (12).
- **Only my child or children, nothing picked:** today's path, parent details first (13).
- **Only my child or children, after picking:** the picks move to the first child, with Undo (16c, then 2.5).

### 2.3 After a pick (14, 15, 16, 16b)

The hint under the line goes; "Signing up: Just me · Change" stays (16). Picked rows on a job page say "Picked for you"
(15). "Next: your details" stays off until something is picked, with "Pick a shift or an item first" (not for "Me and
others", whose people bring their own picks). Changing who after picking moves the picks, never clears them: to "Me and
others", they stay yours (16b); to only children, they wait for the first child (16c).

### 2.4 Your details: the question (17, 17b, 17c, 17d, 17e, 17f)

When the booker has picked at least one shift and no one is added yet, the first thing on Your details is a required
radio group, **Who's working this shift?** ("these shifts?" for 2+):

- **Me**: today's details. The sign-up stays "Just me".
- **My child**: with one shift, the heading becomes "Your details (parent or guardian)" with "You're the contact for each
  child you add", the note "Your shift goes to your child · Undo", the bar "1 shift waiting for your child", and the
  button "Next: your child" (17d). With 2+ shifts, "Which shifts are for your child?" lists each with a box, all checked
  first; "Unchecked shifts stay yours" (17e). Kept shifts make it "Me and others".
- **I'm under 18 and signing up myself**: today's teen details (17f), the who line's choice says why "Only my child"
  isn't open (25b).

Nothing is pre-selected on the default "Just me"; "Me" is pre-selected if they chose "Just me" in the open choice. Going
on without answering shows "Choose who's working this shift" under the group, and the bar says "Answer the question at
the top" (17c). Nothing is red before they try (L22). With only items picked, or for "Me and others" with no own shift,
there's no question and today's "I'm under 18" box stays.

### 2.5 The review (18, 19, 22)

Every shift line names its owner ("· you", "· Sam"). In the booker's row, when the sign-up is "Just me", adult, with
shifts: "Picked this for your child?" and a full-width 44 px outline button **Give it to your child instead** ("Picked
these… / Give them to your child instead"). With one shift and valid details it goes straight to "Your child" (19);
with 2+ it goes to Your details with "My child" chosen and every shift checked, so some can be kept. Heading "Last step:
check and confirm" ("check everyone and confirm" with others). Items stay the parent's.

### 2.6 The moved shift the child can't take (20, 21b)

As soon as the child's age is typed, under the age box: "Carnival games 4:00 – 6:00 PM is for ages 12 and up, so it
can't go to Sam" with **Keep it as mine** (it goes back to the parent, the sign-up becomes "Me and others") and **Pick
another for Sam** (opens Sam's jobs). The same box sits at the top of Sam's job list (21b). The review flag (VS12) stays
as the last net.

### 2.7 Arriving from a link (24, 25c, 25d)

- **The confirm step's "Signing up your child?"** opens the full form with `?who=children&shift=…`: the parent's details
  prefilled from what they typed (24), "From your link: Concessions, 4:00 – 5:30 PM CST. It goes to your child".
- **A plain `?shift=`** is ignored, as today (page.tsx 220, 226); `via=more|org` opens the confirm step. Round 1's
  screen 23 is dropped.
- **Under 13** (25c): "A parent or guardian needs to sign you up", a filled **I'm their parent: sign them up here**, then
  "Nothing was saved. Send this link to a parent or guardian. Your shift comes with it." and the link with "Copy link".
  The button (25d) switches to the parent path: the typed name and age become the child's, the email and phone stay as
  the parent's, the note "Sam's shift goes to Sam. Now your own details", and empty parent name boxes with nothing red.

### 2.8 One adult, quickest path

Open → pick → "Next: your details" → "Me" → "Review and confirm" → "Confirm sign-up". One tap more than round 1 (the
question), still one screen fewer than today.

### 2.9 Closed, full, items only (28, 28b)

As today. Issues 459 and 460 cover today's faint unavailable jobs and the every-shift-full screen.

### 2.10 Back and Undo

- Back from the first screen leaves the page while nothing is picked. Once anything is picked, it stays in the page
  (a history entry is pushed on the first pick; Back from the first screen asks nothing and lands on the same screen
  with picks kept, then a second Back leaves). Not drawn.
- The open choice never adds a history entry.
- "Undo" and Back after a move both restore the snapshot taken just before it: who, picks, the question's answer, the
  step. Back on "Your child" right after a move reads "Back: undo giving the shifts to your child".
- Once anyone is added, the line gives way to the group line (26), as today.

## 3. Words

| Where | Words |
|---|---|
| Who line | Signing up: Just me · Change (You and Sam / Sam / Me and others) |
| Hint, nothing picked | Signing up a child or others? Tap Change |
| Open choice | Who are you signing up? / Up to 7 people in one sign-up / Keep Just me |
| Details question | Who's working this shift? / Me / My child / I'm under 18 and signing up myself |
| 2+ shifts | Which shifts are for your child? / Unchecked shifts stay yours |
| Unanswered | Choose who's working this shift (bar: Answer the question at the top) |
| After a move | Your shift goes to your child · Undo (Your 2 shifts go to your child) |
| Bar | You: 1 shift · Sam: 1 shift / 1 shift waiting for your child |
| Review | Picked this for your child? / Give it to your child instead; lines end "· you" / "· Sam" |
| Job page | Picked for you / Picked for Sam |
| Ruled out | {Shift} is for ages 12 and up, so it can't go to Sam / Keep it as mine / Pick another for Sam |
| Under 13 | A parent or guardian needs to sign you up / I'm their parent: sign them up here / Nothing was saved. Send this link to a parent or guardian. Your shift comes with it. |
| Group line | Adding your first child · up to 6 children |

No exclamation points; no periods on buttons, labels, or incomplete lines; "sign up" the verb, "sign-up" the noun.

### Words changed in round 3

| Where | Words |
|---|---|
| Who line | Signing up: Just me · Add a child or others / Signing up: You and Sam · Change / Signing up: Sam · Change |
| Open choice | Cancel; unavailable: "Not available: under-18s need a shift of their own", "Not available: remove Sam on the last step first", "Not available: you have a shift of your own" |
| Details question | Is this shift for you? (Are these shifts for you?) / Yes, for me / No, for my child / Yes, and I'm under 18 |
| 2+ shifts | Which shifts are for your child? / Untick any you'll work yourself |
| Unanswered | Choose who this shift is for (the same in the bar) |
| Bar | Nothing picked yet / 1 shift picked / You: nothing yet · you can add others next / Your child: 1 shift / Sam: nothing yet · 1 shift to sort out |
| Ruled out | Not for Sam: Carnival games, 4:00 – 6:00 PM is for ages 12 and up / I'll work it myself / Pick another for Sam / Choose what happens to Carnival games first / You're now signed up too · Undo |
| 18 or older | Sam is 18, so they'll sign up as an adult. / Change the age |
| Review net | Picked this for your child? Give it to them |
| Child link | For your child: Concessions, 4:00 – 5:30 PM. It stays picked if it's still open · Undo / …filled up. Pick another for your child after their details |
| Under 13 | I'm Sam's parent: sign Sam up here / Or send this link to a parent or guardian. It includes the shift you picked. Nothing is saved yet. |
| Takeover | Sam is added with the shift picked. Now add your details · Undo |
| Child's phone | If blank, organizers get your number instead |

## 4. Accessibility

- **Change** is a button, `aria-expanded`, `aria-controls="who-choices"`. Opening moves focus to the h2 "Who are you
  signing up?" (`tabIndex=-1`), so a screen reader hears the question, then "radio group, 3 options". Choosing, "Keep …",
  or Esc closes it and returns focus to Change; choosing "Only my child or children" moves focus to the new step's
  heading, as every step does.
- The who line is `role="status"`, so "Signing up: You and Sam" is announced when it changes. Move notes ("Your shift
  goes to your child") use the existing status note; Undo is a button inside it, and after Undo focus goes back to the
  control that started the move.
- The details question is a `role="radiogroup"` with `aria-labelledby` its heading and `aria-required`; the unanswered
  error is linked with `aria-describedby` and focus moves to the group when they try to go on (as other errors do).
- The ruled-out box is `role="status"` when it appears; its two buttons are 44 px.
- 44 px targets throughout; ⓘ buttons are 44 px with the panel's text read on open (InfoButton).
- Keyboard open (13b, 17b): the focused box, its label, and the bar's button show above a 300 px keyboard.

## 5. Departures

| Earlier decision or suggested fix | Now |
|---|---|
| Privacy page round 2, decision 1: "Who are you signing up?" as its own step | A line above the shifts that opens in place (SS1) |
| Round 3: the confirm step's child link opens the who page | Opens the full form on "Only my child or children", prefilled (24) |
| Today's "Your pick was cleared" | Picks move, with Undo (SS1, SS4) |
| VS5 step list | help → list → job → details → review; the who line on the first screens |
| Spec 2026-12-09 item 1 | Replaced by this spec |
| Other kinds (`vol` false) | Keep their who page, owner SS3, issue 461 |
| Panel: "one place for Remove Sam" | Not taken: both the review and Sam's list keep Remove, because owner VB5 approved Remove on the list |
| Panel: "room for 6 more" for the first child | Not literal: the form allows 6 children in all, so the first child reads "Adding your first child · up to 6 children" |
| Panel: the question whenever the booker is on Your details | Only when the booker has picked a shift. With only items (or "Me and others" with no own shift) there's no shift to ask about, so today's "I'm under 18" box stays |
| Panel: the review's move goes straight to "Your child" | Straight there with one shift; with 2+ it goes to Your details with "My child" chosen and every shift checked, so the parent can keep some |
| Panel: the child link skips to "Your child" | Lands on the parent's details, prefilled, so they can check them; one tap on |

## 6. Lessons self-check (light and dark, 390 and 1440)

L1 one count: bar, "✓ 1 shift picked", owner tags, and review agree after a move and after Undo (17d, 21, 22). L2 every
state drawn: open, picked, changed, moved, ruled out, unanswered, teen, under 13, takeover, child link, group. L3 nothing
typed is lost: a move, Undo, the takeover, and the child link all keep typed details. L5 one name per thing: "Only my
child or children" in the choice, "My child" in the question (a different question, said once each). L6 dark: links
use the readable dark brand (#9cc3ee), the selected card reads (17d dark). L9 no amber. L12 44 px: Change, Undo, ⓘ, Keep,
the ruled-out buttons, the review button. L13 one filled button per screen (25c's filled takeover with Copy link as
outline). L22 nothing red until tried (17 vs 17c; 25d remounts the boxes). L33 reasons beside the thing (inside the
unavailable card, under the age box). L37 one line of help, the rest behind ⓘ. L40 keyboard shots 13b, 17b. L41 a move's
result shows at the top of the screen it lands on (19, 25d). L42 age tags before picking. L16 no new personal details.
Brand name only from brand.ts; no exclamation points; Oxford comma.

**Round 3 self-check** (every round 3 screen opened at 390, the dark shots, and 1440): L1 the bar, the row marks, and
the review agree, and a shift to sort out counts nowhere (20, 21b, 21c); L2 unanswered, answered, switched, ruled out,
sorted, 18, filled link, remembered, and the review's net are drawn; L3 typed details survive every switch (17d, 25d);
L5 "Only my child or children" on the who line, "No, for my child" in the question, each said once; L6 one dark link
colour, dark shots for 10, 11, 17, 17d, 18, 21, 22, 25b, 25c; L7 ruled-out rows and the unavailable option are not
faded; L9 amber only on the box that blocks Review; L12 44 px for the who link, Undo, the box buttons, and ⓘ; L13 one
filled button per screen (the takeover's in 25c; the bar's is gone there); L22 nothing red until tried (17 vs 17c,
20 vs 21c); L29 one error per problem (the box's line, not the bar, on 21c); L33 every unavailable choice says why
beside it; L40 keyboard shots 13b, 17b; L41 every move's banner is at the top of the screen it lands on.

## 7. Open questions for the owner

None blocking. One to confirm: the details question adds one tap for every adult with a shift (2.8). It's what SS2
asked for; noted so it isn't a surprise in the timing check.

## 8. Build notes

- `initialStep`: `startFor("me")`, or `{ kind: "you" }` for `?who=children`; the `who` step leaves the step-through;
  `?step=who` maps to the first screen. `page.tsx` passes `who=children` and its `shift` through (a plain `?shift=` stays
  ignored).
- Typed details from the confirm step travel in session storage keyed to the event, not the URL (privacy); the link only
  says `who=children`.
- State: `answer` (me / child / teen / none), `carry` (shifts waiting for the first child), and a `snap` taken before
  each move for Undo and Back. `choose("children")` moves picks to `carry`; the first `addPerson` takes them and starts
  that person as under 18; choosing back before anyone is added returns them.
- Back-from-start: push one history entry on the first pick; popstate on the first screen with picks stays put.
- Tests: the question is required and not pre-selected on the default; partial moves; the ruled-out box and both its
  buttons; Undo and Back restore the snapshot; the takeover keeps email and phone; the child link prefills; picks never
  cleared. No database change and no security test change: the server sees the same payload as today's "Only my child or
  children".

## Designer's departures (round 3)

| What | Why |
|---|---|
| R13 asked for two equal buttons side by side; on a phone they are equal and stacked full width, side by side from 640 px | At 390 px inside the card, "Pick another for Sam" and "I'll work it myself" wrap onto two lines side by side; stacked keeps one layout on 20 and 21b with each button on one line |
| R22's "Add a child or others" is the who line's link while the sign-up is "Just me"; once anyone else is in it, the link reads "Change" (R5) | The light check asked for both words. "Add a child or others" says what the link is for when that's the only reason to use it, and replaces the second "Tap Change" line; "Change" stays wherever people are already named |
| Change with people added (26b) needed a behavior the report didn't give | It opens the same choice. "Me and others" from only children is today's "Take a shift or bring something too". A choice that would drop someone or someone's shift is shown as not available, with why ("Not available: remove Sam on the last step first"), rather than removing anyone from here |
| R18 adds a "Change the age" link beside "Sam is 18, so they'll sign up as an adult" | Once 18 turns them into an adult the age box goes away; without the link a mistyped age (81 for 8) couldn't be fixed on that screen |
| R16's "Next: add someone" opens your details first | Your details are needed before anyone is added (today's order); that screen's button is "Save and add another person" |
| 18b is drawn with a mock-up switch (`s=net`) | SS5 keeps the review's prompt only for an unanswered question, and no step-through path reaches the review that way today; the screen shows its look (R11) in case a later path does |
| R7 for empty detail boxes | The muted "not ready" look is used for the pick, the question, and permission. A form with only empty boxes keeps today's filled button that says what's missing when tapped (L13, data-solid), as R7 named only those cases |
| Not drawn: the under-5 message, Change opened with Sam added in child-only mode, and Back/Forward | Under 5 reuses today's server message under the age box; the others follow from 26b and section 2.10 |
| Still "the people running this event" in two places | The remembered phone's note (24b) and the child's phone ⓘ come from the shared `PHONE_SEEN_BY` words in `src/lib/group-signup.ts`, which these mock-ups don't change; the build should say "organizers" there too |

## Designer's departures (round 4)

| What | Why |
|---|---|
| T4 listed 12; its "Next: your details" stays ready | On "Me and others" with nothing picked, tapping goes on to your details (R16), so nothing stops the person. Empty detail boxes now take the not-ready look (T4), replacing round 3's R7 departure |
| 20b is drawn on Sam's jobs, not on "Your child" | T8 moved the box (and with it "I'll work it myself") to Sam's jobs; "Your child" keeps 19's form with the short line only, as T3 asked |
| T7: no "Give your shift to Sam" on "Only my child" in 26b | The owner asked to keep it simple and add no hand-off machinery; it still says "Not available: you have a shift of your own" |
| T9's row keeps the rule tag beside "Not for Sam" and drops the separate reason line | The rule tag ("Ages 12 and up") was already on the row; a third line repeated it |
| T13's footer says "Phone numbers deleted 10 days after the event" when the organizer keeps history | "Deleted" alone would be untrue there: adults' names, emails, and shift counts are kept for 2 years. The sample event doesn't keep history, so the shots show "Deleted 10 days after the event" |
| T16's counting bar is not drawn | Fewer screens: it needs a three-person sign-up, and the words are in the table above |
| Still "the people running this event" inside two ⓘ panels | Both come from the shared `PHONE_SEEN_BY` in `src/lib/group-signup.ts`, which these mock-ups don't change; the build should say "organizers" there too |

## Designer's departures (round 5)

| What | Why |
|---|---|
| The who value is "Your child or children" with a capital, not "your child or children" | Every other who value starts with a capital ("Just me", "Sam", "You and Sam") |
| Content's "Pick another job for Sam" is not used | The light check's A list asked for "Let it go and pick another for Sam" plus "Let it go"; the A list wins |
| The named permission line is mock-up words only | The saved permission words come from the server (`consentWording`); the build adds a named version there, so the words saved match the words shown |
| The bar still wraps on 21b ("Sam: nothing yet · 1 shift needs a choice") | UX asked for a shorter line and Content for clearer words; the clearer words were kept |
| Not changed: "Save and add another person" vs "…another child" (20b, 21) | Each follows who is signing up ("Me and others" vs "Only my child or children"), as today |
| Not changed (severity 1 items that need new paths or a layout change): a "Done" button in the who choice; "Next: your details" on 26 after details were given; one add link on the review (18); a teen adding a friend under "Me and others"; Confirm's place at 1440; 28/28b as today | Kept out to avoid new paths and states before the owner sees it; listed here for the build |
| 25d's source note is in the banner, not a separate line | One banner per step (R12); it names where the email and phone came from |

