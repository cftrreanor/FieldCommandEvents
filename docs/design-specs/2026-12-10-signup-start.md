# Volunteer sign-up: start on the shifts

**Scope (owner SS1, one line):** the volunteer sign-up drops its separate "Who are you signing up?" page; everyone starts
on the shifts as "Just me", with one line above the shifts for signing up a child or others, and "Add another person"
at the end. Same people, details, age rules, permission, and emails as today.

Phase: **Design, round 2** (mock-ups redrawn after the panel and owner decisions SS2–SS4). Decision log: `docs/design-decisions/2026-12-10-signup-start.md`.
Mock-ups: `docs/design-reviews/2026-12-10-signup-start-mockups/` (README lists every screen; `B01`–`B05` are today's
build). Rendered from real code: today's components, and a throwaway copy of `signup-form.tsx` with this change, on the
git-ignored route `/qa/signup-start?s=start|childlink-link|teenlink|shifts-start|confirm-step`. Made-up people only: Winter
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
