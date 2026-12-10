# Volunteer sign-up: start on the shifts

**Scope (owner SS1, one line):** the volunteer sign-up drops its separate "Who are you signing up?" page; everyone starts
on the shifts as "Just me", with one line above the shifts for signing up a child or others, and "Add another person"
at the end. Same people, details, age rules, permission, and emails as today.

Phase: **Design** (mock-ups, before the panel). Decision log: `docs/design-decisions/2026-12-10-signup-start.md`.
Mock-ups: `docs/design-reviews/2026-12-10-signup-start-mockups/` (README lists every screen; `B01`–`B05` are today's
build). Rendered from real code: today's components, and a throwaway copy of `signup-form.tsx` with this change, on the
git-ignored route `/qa/signup-start?s=start|link|childlink-link|shifts-start|confirm-step`. Made-up people only: Winter
Carnival at Cedar Ridge Elementary, Maya Brooks and her son Sam (10).

Size: a change to one page's flow, so mock-up panel (UX, UI, Content, Engineer, consultant), light and dark, 390 /
820 / 1440.

**Not in scope:** the other event kinds that still use the older one-page form (`vol` false, for example fair volunteer
shifts) keep their "Who are you signing up?" step (signup-form.tsx 2006–2100, 2188–2193); the quick confirm step's own
screen (only where its child link lands changes); emails, the server, the database, My volunteering.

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

## 2. The change, screen by screen

### 2.1 The first screen (10, 27)

No who page. The sheet opens where "Just me" opens today: "How would you like to help?" on an event with shifts and
items (10), the job list on a shifts-only event (27), or the job's page when there is one job (VS13). Who it's for
starts as "Just me".

Directly under the event heading, above the step's own heading, **the who line**: a tinted box (brand-soft, the same box
as the under-13 message; not amber, it isn't a warning, L9), full width of the column:

- **Signing up your child or others?** (semibold, body size)
- Signing up: **Just me** (small)
- **Choose who first** (outline button, 44 px, on its own row at 390; beside the words from 820 up)

It sits above the step's heading, so it is the first thing under the event name and above the first choice, on every
width (10 at 390, 820, and 1440). It shows while nothing is picked (a shared link's shift doesn't count), on the
booker's first screen and on the job list and job pages they open from it (14, 23).

### 2.2 The choice, opened in place (11)

"Choose who first" opens today's question inside the same box, in place of its two lines: **Who are you signing up?**,
"Up to 7 people in one sign-up.", and today's three cards with today's hints:

| Card | Hint (today's words) |
|---|---|
| Just me (checked) | Your shifts, then your details |
| Me and others | Your shifts, then each person's, up to 6 more |
| Only my child or children | You don't take a shift. Your details, then each child's shifts |

The steps below stay where they are. Tapping a card chooses it and closes the box; tapping "Just me" (already checked)
or Escape closes it unchanged. Nothing is added to the phone's history: opening or closing the box isn't a step.

- **Just me:** closes; nothing else changes.
- **Me and others (12):** closes and stays on this screen. The line becomes today's short line with the plan:
  "Signing up: **Me and others** · your shifts first, then each person's" and "Change who you're signing up". Any picks
  stay as yours, as today. Then today's path: your picks, your details, "Save and add another person".
- **Only my child or children (13):** today's path: "1. Your details (parent or guardian)", "Next: add your child",
  "2. Your child", the child's jobs, "3. Check and confirm". If shifts were picked first, they now **go to the first
  child** instead of being cleared (section 2.5): "Your 2 shifts go to your child. Add your child next."

### 2.3 After a pick (16)

Once something is picked, the box gives way to today's short line, "Signing up: Just me · Change who you're signing up",
above "How would you like to help?", the job list, and the job pages (as today). "Change who you're signing up" opens
the same three cards in place (25b), not a page. Once anyone has been added, the line goes, as today, and the group
line ("1 child added · room for 5 more") takes its place (26).

### 2.4 Your details: the catch (17, 17b)

On "Your details", for "Just me" with at least one shift picked, adults only, before anyone is added, one bordered
line above the heading (two lines at most, L37):

- 1 shift: **Is this shift for your child?** [Move it to your child]
- 2 or more: **Are these shifts for your child?** [Move them to your child]

It goes as soon as "I'm under 18" is checked (25): a teen can't sign up only someone else. Not shown for "Me and others"
(that person chose to add people; Change shifts and Add another person cover it) or with only items picked.

### 2.5 The review: the catch again, beside their own name (18)

In the booker's row, under "Change shifts" and "Change details", with a rule above it, the same line: **Is this shift
for your child?** [Move it to your child]. Same conditions as 2.4. "+ Add another person" stays under the card as today.
This is where the parent sees "Maya Brooks (you) · Concessions · 4:00 – 5:30 PM" before Confirm.

**What "Move it to your child" does** (19–22): the sign-up becomes "Only my child or children", and today's path takes
over without starting over:

1. "1. Your details (parent or guardian)" with what they already typed kept (the same boxes and hints as today's parent
   details; the "I'm under 18" box gives way to today's "You need to be 18 or older to sign up only your child."), and a
   status line: "Your shift goes to your child. Add your child next." (2 or more: "Your 2 shifts go to your child.")
   This replaces today's "Your pick was cleared because you're not taking a shift."
2. "Next: add your child" opens "2. Your child" with "Under 18" checked.
3. "Next: pick Sam's shifts" opens Sam's jobs with the moved shifts already checked ("✓ 1 shift picked").
4. "3. Check and confirm": Sam's row, today's "Permission for Sam" box, "Sign up Sam".

Anything the parent picked to bring stays theirs and shows on their row, as "Take a shift or bring something too" does
today. If Sam's age rules out a moved shift (Cleanup crew is adults only), today's review flag shows on his row ("Cleanup
crew is adults only. Pick another shift for Sam.") and Confirm stays off with "Pick a new shift for anyone flagged above
to confirm." (as VS12). Choosing "Just me" or "Me and others" again before the child is added gives the shifts back to
the parent.

### 2.6 Arriving with a shift (23, 24)

- **A link with a shift** (from "More ways to help" or the organization page, via the full form) opens straight on that
  job's page with the shift checked, the who line above "‹ All jobs" (23). "‹ All jobs" goes to the list. Choosing "Only
  my child or children" sends that shift to the child, as today.
- **"Signing up your child? Use the full sign-up form"** on the quick confirm step opens the full form already on "Only
  my child or children": "1. Your details (parent or guardian)", with "From your link: Concessions, 4:00 – 5:30 PM CST.
  It goes to your child. Add your child next." (24). "Change who you're signing up" is there if they meant themselves too;
  "Take a shift or bring something too" is on the review, as today.
- **"Under 18? Use the full sign-up form"** opens the job's page with the shift checked and "I'm under 18" already
  checked on the details, as today; the who line shows (the choice says "Only my child" isn't for them once they check
  the box themselves, as today).

### 2.7 A teen signing up alone (25, 25b, 25c)

Starts like everyone on the shifts, with the age tags on every job (VS10). On "Your details" they check "I'm under 18":
the move line goes; today's boxes and hints. Reopening the choice shows "Only my child or children" unavailable with
today's "You're under 18, so you need a shift of your own" (25b). Picks their age rules out are flagged on the review
(VS12). Under 13: today's stop, with one added step in the parent's instructions: "Ask them to open this link, tap
"Choose who first," and choose "Only my child or children." They don't need a shift of their own. Shifts can fill up,
so ask soon. Nothing was saved." (25c)

### 2.8 One adult, quickest path

Open the link → pick a shift → "Next: your details" → "Review and confirm" → "Confirm sign-up". One screen and one tap
fewer than today. The quick confirm step for remembered or linked adults is unchanged.

### 2.9 Closed, full, later, items only (28, 28b)

No form, no line: sign-up closed (with who to email), every shift full, and opens-later look exactly as today. An
items-only event never asked who (people added need a shift) and still doesn't.

### 2.10 Back

- The phone's Back from the first screen leaves the page, as from today's who page. The box opening or closing never
  adds a history entry, so Back never "closes" it and never lands on a page that no longer exists.
- Old history entries for the who page (`?step=who`) land on the first screen.
- After "Only my child or children" or "Move it to your child", Back from the parent's details goes to the screen before
  (the review or the job page); the parent's own picking pages don't come back while it's only children (today's rule,
  popstate line 307), so Back from there lands on the parent's details.
- Once someone is added, Back to the first screen shows the group line and no who line (26); who's in the sign-up
  changes on the review (Add another person, Remove Sam, Take a shift or bring something too), as today.

## 3. Words

| Where | Words |
|---|---|
| Who line, nothing picked | Signing up your child or others? / Signing up: Just me / Choose who first |
| Who line, after a pick or a choice | Signing up: Me and others · your shifts first, then each person's / Change who you're signing up |
| Opened | Who are you signing up? / Up to 7 people in one sign-up. / today's three cards and hints |
| Details and review | Is this shift for your child? / Move it to your child (plural: Are these shifts for your child? / Move them to your child) |
| After moving | Your shift goes to your child. Add your child next. (Your 2 shifts go to your child. Add your child next.) |
| Child link arrival | From your link: Concessions, 4:00 PM – 5:30 PM CST. It goes to your child. Add your child next. |
| Under 13 | Ask them to open this link, tap "Choose who first," and choose "Only my child or children." … |

No exclamation points; no periods on the button and link labels; "sign up" the verb, "sign-up" the noun.

## 4. Accessibility

- The who line is a `<div>` before the step's `h2`; "Choose who first" and "Change who you're signing up" are buttons
  with `aria-expanded` and `aria-controls="who-choices"`.
- Opening moves focus to the checked card ("Just me"); a screen reader hears "Who are you signing up?, radio group, Just
  me, checked, 1 of 3". Escape or choosing closes it and focus returns to the line's button (or, for "Only my child or
  children", to the new step's heading, as every step does today).
- "Signing up: …" is a `role="status"` line, so a change is announced ("Signing up: Me and others"). The move's result
  ("Your shift goes to your child…") is the existing `role="status"` note.
- Today's unavailable card stays focusable with its reason outside (L33). 44 px targets throughout; the cards 64 px.
- Keyboard open (13b, 17b): the focused box, its label, and the bar's main button show above a 300 px keyboard; the who
  line and move line sit above the heading, so they scroll away rather than cover anything.

## 5. Departures from earlier decisions

| Earlier decision | Now |
|---|---|
| Privacy page, round 2, decision 1 (2026-12-01): "Before the shifts: 'Who are you signing up?'" as its own step | The question stays before any pick, but as a line above the shifts that opens in place (owner SS1) |
| Same, "a shared shift link carries over to the child" | Kept; a link with a shift now opens on that job's page instead of the who page |
| Round 3: the confirm step's "Signing up your child?" opens the full form at "Who are you signing up?" | It opens the full form already on "Only my child or children", the link's shift going to the child |
| Today's "Your pick was cleared because you're not taking a shift" | Picked shifts go to the first child instead (new behavior, owner SS1's "without starting over") |
| VS5 step list (who → help → list → job → details → review) | help → list → job → details → review, with the who line on the first screens |
| The under-13 message names "choose 'Only my child or children'" | Adds "tap 'Choose who first'" so a parent can find it |
| Spec 2026-12-09, item 1 "Who you're signing up (20), unchanged" | Replaced by this spec |

## 6. Lessons self-check (light and dark, 390 and 1440)

L1 one count (bar, "✓ 1 shift picked", review agree after a move); L2 every state drawn (sections 2.1–2.10); L3 nothing
typed is lost by a move or by Back; L5 one name per thing ("Only my child or children" everywhere); L6 the box and its
button read in dark (10, 11 dark); L9 no amber; L12 44 px; L13 one filled button per bar; L22 nothing red on opening;
L33 reasons outside; L37 the who line and move line are two lines at most; L40 keyboard shots; L41 the move's result
shows at the top of the screen it lands on; L42 age tags shown before picking (VS10). L16: no new personal details.

## 7. Open questions for the owner

1. **Show the "for your child?" line on both Your details and the review, or only one?** It's the safety net for the
   severity 3 risk, so I'd keep both: Your details is the first place a parent is asked about themselves, and the review
   is where they see their own name beside the shift. **Recommendation: both** (each says it once).
2. **Where the confirm step's "Signing up your child?" lands.** Straight on "Only my child or children" (drawn, 24) saves
   a tap and matches what they said; the other choices are one link away. Or land on the job page with the choice open.
   **Recommendation: straight on "Only my child or children".**
3. **Other event kinds** still using the older one-page form (`vol` false, such as fair volunteer shifts) keep their
   "Who are you signing up?" step. **Recommendation:** leave them for now and file an issue (`priority: later`).

## 8. Build notes

- `initialStep`: `startFor("me")` (or the link shift's job page, or `{ kind: "you" }` for the child link); `signing`
  starts as "me" when `asks`. The `who` step leaves the step-through; `?step=who` maps to the first screen.
- `choose("children")` moves `mine` to a held list used by the first `addPerson` (which starts that person as under 18);
  choosing back before anyone is added returns them. Items stay the booker's.
- The child link needs one new query value on the full form (for example `&for=child`), set by `page.tsx`'s `childHref`.
- Tests: the move keeps typed details, carries shifts to the first child, flags age-ruled-out moves on the review, and
  never shows for a teen; the box adds no history entry; Back after a move. No database change, no security test change
  (the server sees the same payload it does for today's "Only my child or children").
