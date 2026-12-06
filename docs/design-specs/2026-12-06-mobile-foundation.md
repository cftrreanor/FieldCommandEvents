# Mobile redesign, Phase 0: the shared foundation (proposal and parts spec, 2026-12-06)

**Status: proposal for the design-review panel, then the owner.** Nothing here is built or decided yet beyond the
owner's 2026-12-06 mobile standards (rows 1–3 of `docs/design-decisions/2026-12-06-mobile-standards.md`). After the
panel reviews the mock-ups and the owner decides on the findings, this file becomes the build spec for the shared parts,
and part 1 is copied into `docs/event-setup-pattern.md`.

**Where the evidence comes from:** the phone audit (`docs/design-reviews/2026-12-06-mobile-audit.md`). Phase 0 covers
only what every kind of event shares. The audit's kind-specific findings (for example the sign-up sheet's length, 2.1)
wait for each kind's own round, starting with volunteer events.

**Mock-ups:** a throwaway page at `/qa/mobile-foundation` (never committed). Screenshots are in
`docs/design-reviews/2026-12-06-mobile-foundation-mockups/`, listed at the end. They use made-up people and the audit's
sample events: Spring Book Fair Night (published, March, 10 jobs plus things to bring, 36 shifts), Field Day 2027 (a
draft with 9 jobs, 3 still needing a shift), and Winter Carnival (event day, 12 jobs, 44 shifts, 8:45 PM). Every number
on the mock-ups is worked out from that one set of sample data.

Contents:
1. Proposed changes to the setup pattern
2. The shared parts: what "done" means
3. Past decisions this would change
4. What I decided, for the owner to confirm
5. Screenshots

---

## 1. Proposed changes to the setup pattern

Each change is written as it would go into `docs/event-setup-pattern.md`. "Before" quotes today's text.

### 1a. Rule 3, "One tracker" (changed)

**Before:** "While setting up, the step bar along the top is the only progress tracker: no checklist panel beside it,
and no second menu on the Details step. [L24]"

**After:** "While setting up, the step bar along the top is the only progress tracker of **steps**: no checklist panel
beside it, and no second menu on the Details step. A step with many items (jobs, stations, rooms, meeting times) has
its own overview list of those items (rule 8a). The list tracks items, not steps, so it isn't a second tracker. [L24]"

Why: the overview list could read as a second checklist. Saying what each one tracks keeps L24 intact.

### 1b. Rule 8a, "Many items get an overview list" (new)

"**A step with many items opens on an overview list,** at every width.
- Each row names one item and gives its status in words: what it still needs ("Needs a shift"), how full it is
  ("10 of 24 filled · 1 shift with no one yet"), or "Full". A second, quieter line holds anything else worth knowing
  ("No Coordinator yet").
- Above the list:
  - a total where it helps ("85 of 144 shift spots filled"), with a bar and one line under it ("59 shift spots open ·
    15 things to bring still needed");
  - a two-way switch: "All jobs · 11" and "Needs work · 8".
- **Needs work** means: before publishing, anything publishing waits for (no shift or thing to bring, a "[new date]"
  left, a change not saved). After publishing, also any open spots.
- Amber and ◆ only for what publishing waits for (L9). Open spots after publishing are said plainly, without amber.
- The list keeps the organizer's own order (it's the order volunteers see). It never scrolls sideways and never hides an
  item.
- **Phones and tablets (under 1024 px):** tapping a row opens that item, with "← All jobs" at the top to go back.
- **Computers (1024 px and up):** the list is a column on the left (about 19rem) with the open item beside it, and the
  open item's row is highlighted.
- This replaces the sideways row of job tabs everywhere."

Why: owner decision 2026-12-06 #3, and audit 1.1 (with 11 jobs the tab row was 1,394 px wide on a 390 px phone, and
even at 1440 only 8 of 11 tabs showed). Using one pattern at every width keeps one thing to learn, and desktop gains a
list of every job's status that it didn't have before.

### 1c. Rule 10, "Steps save themselves" (changed)

**Before:** "Steps save themselves, the same way: a pinned bottom bar says 'Saves as you go' on the left and has 'Next
up: [step]' on the right. One save model across sibling steps. [L18]"

**After:** "Steps save themselves the same way, **step 1 included**:
- The pinned bottom bar has the save state on the left and one button on the right: 'Next up: [step]' while setting
  up, or 'Back to [event]' once published.
- Step 1 saves a draft to the account as soon as it has a name. The draft gets its own address, so leaving and coming
  back lands on it.
- One save model across sibling steps. [L18]"

Why: the standard asks for saving "from the very first step" (audit 1.8). This follows the 2026-10-30 decision ("Save a
draft event to the account as soon as it has a name"; see part 3). Keeping it only on the phone would lose it on
another device and break that decision.

### 1d. Rule 11, "A step with nothing saved says so" (changed)

**Before:** "A step with nothing saved says so ('Not saved yet. Add your day and hours') instead of 'Saves as you go',
and its Next button is lighter until then."

**After:** "A step with nothing saved says so instead of 'Saves as you go'. On phones the bar says '◆ Not saved yet',
and the step's first box says what's needed ('Add a name to save a draft'). On wider screens the bar says it in full.
Its Next button is lighter until then."

### 1e. Rule 13, "The pinned bar" (changed)

**Before:** "The pinned bar never covers the box being typed in, and stays one line on phones. [L21]"

**After:** "**The pinned bar holds two things: the save state and one button.**
- At most 68 px tall on a phone, plus the phone's own bottom safe area.
- Never more than one line at 390 px.
- Everything else lives on the page:
  - Delete goes at the foot of the item it deletes, set apart.
  - Add goes at the top ('+ Add a job').
  - Preview goes in the status card or beside the overview total.
  - A note about what an item needs goes on the item's row and header.
- The page keeps room under its last line equal to the bar's height plus 16 px, and keyboard focus stops above the
  bar (`scroll-padding-bottom` at least the bar's height plus 16 px).
- Editing one item happens in a drawer that carries its own Save (rule 8b), so the bar never needs to hold it. [L21]"

Why: audit 1.4. The job's bar was 196 px tall on a draft and 242 px on a published event, taller than the room the page
kept free above it (208 px), so a box could stop under it.

### 1f. Rule 8b, "Drawers" (new)

"**Edit one thing in a drawer,** built from the shared Window (not a second system).
- **Phones and small tablets (under 820 px):** the drawer slides up from the bottom.
- **820 px and up:** it slides in from the right over the page (28rem wide), and the row being edited stays in view,
  highlighted and marked 'Editing'.
- **Drawers are for:**
  - editing or adding one item (a shift, a thing to bring, a meeting time, a room);
  - details, filters, and 'Share and more';
  - confirming one thing;
  - picking from a list whose items take more than one line.
- **Drawers are never for:**
  - anything with steps (setting up a job, publishing, sign-up, registration);
  - a drawer on top of a drawer;
  - navigation on computers;
  - day-of essentials: a volunteer's assignment, time, place, and who to contact stay on the page.
- **Every drawer closes the same five ways:** its Close button, Escape, a tap outside it, swiping down on its top edge
  (phones), and the phone's or browser's Back button.
- **Nothing typed is lost.** If something in it isn't saved, closing doesn't close. Its foot asks instead: 'Your changes
  to this shift aren't saved' with 'Keep editing' and 'Discard changes'. That question sits in the same drawer, never
  in a second window.
- **A drawer shows no more than the page does.** Each role sees only what it sees on the page."

Why: owner decision 2026-12-06 #2; audit 1.4 ("Edit shift" opened inside the list, with its Save under the bar).

### 1g. Rule 8c, "Small numbers" (new)

"**Small numbers use the −/+ stepper:** '−', the number, '+'.
- Each button is 44 × 44 px, named for what it changes ('Fewer volunteers needed', 'More volunteers needed').
- The number is still a `NumberInput`, so tapping it opens the number pad.
- A button that can't go further stays in place, looks muted, and says why on a line under it: '6 already signed up,
  so it can't go lower than 6'.
- An empty box is not 0. It turns red only after someone leaves it empty, with 'Fill this in'."

Why: owner decision 2026-12-06 #1; audit 1.7.

### 1h. Rule 18a, "After publishing, the work stays on top" (new, after rule 18)

"**Once published, a step's sign-up link, QR code, and publish controls fold into one compact card**, at most 130 px
tall on a phone.
- It holds:
  - the state as a badge ('Sign-up open', 'Sign-up opens Mon, Jan 4', 'Sign-up closed');
  - one line about what that means ('Changes reach volunteers right away');
  - 'Copy link';
  - 'Share and more'.
- 'Share and more' opens a drawer with:
  - the link, 'Copy link', and 'Preview page';
  - the QR code and 'Download QR code';
  - day-of pages ('Volunteer check-in', 'Print volunteer badges');
  - a separate 'Stop new sign-ups' box with 'Close volunteer sign-up…', explained ('Everyone already signed up keeps
    their spot. You can open it again.').
- The separate 'This event is published' notice goes away; its one line is in the card.
- The overview list starts within the first screen at 390 × 844."

Why: audit 1.5. The first job started at 871 px and the first box at 1,193 px. The standard asks that these controls
"stay compact and don't push the main work down". In the mock-up the card is 122 px tall and the first job row starts
at 471 px.

This also changes rule 19 ("a status card with the link to share, Copy link, and Preview, then the settings"): the
status card is now the compact card, with the rest in "Share and more".

### 1i. Rule 18b, "Event day leads with what each role does now" (new)

"**On the event's day, every page opens on what that person does now.**
- **The event page** (Account Host, Co-host, Volunteer Lead, and anyone running the desk):
  - Under the name, 'Today · 8:45 PM'.
  - First comes the check-in card ('68 of 104 checked in', with the filled button 'Check in volunteers').
  - Then 'Need help now': this hour's and the next hour's shifts with open spots, the same list as the desk's. Five
    rows, then 'See all 17 shifts that need help now'.
  - 'Links to share' folds to one line ('Links to share: Event page, Volunteer sign-up') after them.
- **A Coordinator's job:**
  - The title is 'Volunteers at Parking lot'.
  - Then 'Volunteers check in at the volunteer desk. This shows who has arrived.'
  - Then the **Now** shift, outlined, with each person, '✓ Arrived' or 'Not checked in', and a 44 px 'Call'.
  - Then 'Next' shifts ('No one signed up · 6 open spots' when empty).
  - Then 'Earlier shifts (2)', folded.
- **My events:** on the day, the Coordinator's card gets a filled 'Today · See who's here' button too.
- **Public pages:**
  - The event page says 'Today · Happening now' under the date while shifts are under way.
  - It adds 'Already signed up? See your shift' under the volunteer card.
  - My volunteering heads the day 'Today · Sat, Dec 5'.
- These pages hold the day-of essentials themselves (assignment, time, place, who to contact), never in a drawer."

Why: audit 2.2 (the Now shift was two screens down), 2.3 (Links to share above check-in), 2.4, and 2.5. In the
mock-ups, 'Check in volunteers' is at 261 px and the Now shift at 220 px on a 390 × 844 screen.

### 1j. Rule 26a, "With the keyboard open" (new, after rule 26)

"**With the phone's keyboard open:**
- The box being typed in, its label, its error, and any suggestions stay in view above the keyboard.
- The pinned bar stays one line, and the box stops above it.
- A drawer shrinks to fit the screen that's left, with its Save still in view.
- Next or Go on the keyboard moves through the boxes in screen order (`enterKeyHint="next"`, and 'done' on the last).
- Nothing opens its own window over the keyboard.
- Checked at 390 × 500 with the box focused (an imitation), and on a real phone before sign-off."

### 1k. Rule 2, "Ask only what's needed now" (small change)

**After, added:** "On phones the first box is in the top half of the screen at 390 × 844. 'Start from one of your
events' is one line, not a card above the form."

Why: audit 1.8. The name box was at 795 px, behind the bar. In the mock-up it's at 418 px. The audit's help-line fix
(1.8) is in the mock-up too: "Next you'll add jobs and shifts. Boxes marked * are required."

### 1l. "Where the pieces live" table (new rows, once built)

| Piece | Where |
|---|---|
| Window, with its dialog and drawer variants | `src/components/window.tsx` (replaces the three copies) |
| The −/+ stepper | `src/components/stepper.tsx` (around `NumberInput`) |
| The overview list with Needs work | `src/components/overview-list.tsx` |
| The pinned bar | `src/components/autosave.tsx` (`AutosaveBar`, one line) |
| The compact published card and Share and more | `src/components/published-card.tsx` |

And in the checklist for a new kind: "- [ ] Many items: an overview list with Needs work; each item edited in a drawer;
small numbers with the stepper; a compact published card."

---

## 2. The shared parts: what "done" means

Measured at 390 × 844 unless said otherwise. **[Test]** marks items that become automatic tests (Playwright, run
before every push). Words in quotes are exact.

### 2.1 Window (one component, two variants)

Folds the three copies into one:
- `src/app/dashboard/team/team-ui.tsx` (`Window`, `useWindow`);
- `src/app/dashboard/events/[eventId]/sponsors/window.tsx` (`Window`, `ConfirmWindow`);
- `src/app/dashboard/events/[eventId]/rooms/windows.tsx` (`Window`).

The event-day "More" sheet in `src/components/event-day-nav.tsx` is a fourth, hand-made bottom sheet; it moves onto
the drawer variant too.

**Variant `dialog`** (confirms and short questions, today's look):
- [ ] Centered, up to 32rem wide (36rem when `wide`), the question as the title, an outlined way out that names what
  you keep, and the action (red only when it takes something away).
- [ ] On phones the buttons stack, with the safe one nearest the thumb. `row` puts them side by side.
- [ ] Keeps every behavior the copies have today: the title gets focus on opening, focus goes back to the opener on
  closing, and the body scrolls inside the window on short screens with the buttons at its foot.

**Variant `drawer`:**
- [ ] **[Test]** Under 820 px it's a bottom drawer: full width, 24 px top corners, a 40 × 6 px handle, and its top
  edge at least 12 px below the top of the visible screen. On the sample, the Edit shift drawer's top is at 231 px.
- [ ] **[Test]** From 820 px it's a side drawer: 448 px wide (28rem), full height, against the right edge, with a 24 px
  left corner. The page behind isn't pushed narrower.
- [ ] Behind it, the page is dimmed: rgb(7 26 49) at 50% under 820 px, and at 18% from 820 px, so the page beside a
  side drawer stays readable. In dark mode the drawer uses the raised color and the field-border edge, like
  `.team-window` today.
- [ ] **[Test]** From 820 px, the row being edited stays in view beside the drawer. It's highlighted with a 2 px brand
  outline and the brand-soft fill, and says "Editing". At 1440 its first 400 px or more aren't covered (sample: 406 px).
- [ ] Head: the title (for example "Edit shift: 7:00 PM – 9:00 PM") and a "Close" text button, 44 px or more on each
  side.
- [ ] Body scrolls on its own; the head and foot stay put. The foot holds the drawer's buttons: "Cancel" (outline) and
  the action (filled, for example "Save shift"). On phones each button takes half the width; from 820 px they're at the
  right.
- [ ] Opens with a 150 ms slide (up on phones, in from the right on wider screens). No slide when the person has asked
  for reduced motion.
- [ ] **[Test]** Closes with: Close, Escape, a tap outside, the browser's or phone's Back (opening adds a history entry;
  Back removes it and leaves the page where it was), and, on phones, swiping down 80 px or more on the head.
- [ ] **[Test]** Focus goes to the title on opening and stays inside while open. It goes back to the button that
  opened it on closing.
- [ ] **[Test]** With something unsaved, every way of closing shows the question in the drawer's foot instead: "Your
  changes to this shift aren't saved", with "Keep editing" (outline) and "Discard changes" (red outline). Nothing
  closes until one is picked. The words name the thing ("this shift", "this thing to bring").
- [ ] **[Test]** Opening a Window while one is open isn't possible. The shared component refuses it (an error while
  building), and no screen offers it.
- [ ] **[Test]** With the keyboard open (390 × 500, imitated), the drawer fits the visible screen and the focused box
  and the Save button are both in view. Sample: Volunteers needed is at 281–325 px and Save shift at 443–487 px.
- [ ] The page behind doesn't scroll while the drawer is open.
- [ ] A save that fails keeps the drawer open, with the failed box red and its reason under it (L3), and nothing
  typed lost.
- [ ] Never more than the page shows: the drawer's contents are the same data the page already loaded for that role.

States drawn:
- closed (05-job);
- open with a shift (06-drawer, at three widths and dark);
- unsaved changes when closing (14-drawer-unsaved);
- a save that didn't go through (15-drawer-failed): "▲ Not saved. Check your connection, then select Retry. Your
  changes are kept here." in the foot above "Cancel" and "Retry", with the typed changes still in the boxes;
- keyboard open (12-drawer-kbd);
- Share and more in each sign-up state (04, 18, 20).

A save the server refuses (not a dropped connection) shows its reason under the box it's about, with no Retry (L3).

### 2.2 The −/+ stepper

- [ ] **[Test]** "−", the number, "+" in one row. Each button is 44 × 44 px with a 1.5 px field-border edge. The number
  box is 64 px wide, centered, with tabular digits.
- [ ] **[Test]** The number box is `NumberInput`, so it takes digits only and the phone shows the number pad. It's
  never `<input type="number">`.
- [ ] The buttons are named "Fewer [what]" and "More [what]" for screen readers. "Fewer volunteers needed" and "More
  volunteers needed" on shifts. "Fewer needed" and "More needed" on things to bring.
- [ ] **[Test]** At its lowest it stays in place and focusable (`aria-disabled`), looks muted (the disabled color on
  the background color, solid, not dashed), and does nothing. When people have signed up, the line under it says "[N]
  already signed up, so it can't go lower than [N]". The database already refuses going lower; keep its test.
- [ ] Tapping − or + changes the number by 1, with no repeat while held. The number can also be typed.
- [ ] An empty box isn't 0. "−" does nothing while it's empty, and "+" starts it at the lowest allowed. After someone
  leaves it empty it turns red with "Fill this in" under it.
- [ ] A step that saves itself saves a moment after the last tap (the usual 1.2 seconds). A drawer saves with its Save.
- [ ] Used for: "Volunteers needed", "Volunteers per shift", things to bring "How many needed", and any small number
  later.

### 2.3 The overview list

- [ ] **[Test]** Every item on the step is a row. None is hidden, and nothing scrolls sideways at 390, 820, or 1440.
- [ ] **[Test]** Each row is one link, at least 56 px tall. It holds the name (semibold), the status line, an optional
  second line, and a "›". On the sample, rows are 64 px (two lines) or 84 px (three).
- [ ] Status words, worked out once (one helper, L1). For a volunteer job:
  - no shift: "◆ Needs a shift" (amber), or "◆ Needs a thing to bring";
  - draft: "4 shifts · 16 spots";
  - published: "10 of 24 filled · 1 shift with no one yet", or "Full" with ✓ (green);
  - things to bring: "0 of 15 things to bring covered";
  - "[new date]" left: "◆ Add the new date";
  - not saved: "◆ Not saved".

  The second line, muted: "No Coordinator yet" and "Things to bring". Each kind gets its own words ("Needs a room",
  "No times yet").
- [ ] **[Test]** Above it, the total. Published: "85 of 144 shift spots filled", with "59 shift spots open · 15 things to
  bring still needed" under it and an 8 px bar. Draft: the step bar's own words ("3 jobs need a shift or a thing to
  bring"). Shift spots and things to bring are always counted apart (audit 1.3).
- [ ] **[Test]** The switch is two 44 px buttons in one box: "All jobs · 11" and "Needs work · 8". The one picked is
  filled and has `aria-pressed`. The counts match the rows.
- [ ] Needs work, with nothing left: "✓ Nothing needs work. Every job is full." (published), or "✓ Nothing needs work.
  Every job has a shift." (draft).
- [ ] Empty step (no items yet): the existing one line and its button ("No jobs yet", "Add a job"), not an empty list.
- [ ] Under 1024 px, tapping a row opens the item in place of the list, with "← All jobs" (44 px) at the top. Back
  returns to the list with the same filter and scroll position.
- [ ] **[Test]** From 1024 px, the list is a 19rem column on the left and the open item is beside it. The open item's
  row has `aria-current="page"`, the brand-soft fill, and a 4 px brand line on its left edge.
- [ ] Coming from the event page's "See all 21 shifts that need people", the list opens with Needs work picked (audit
  1.2).
- [ ] Stays in the organizer's order. A new job is added at the end, as today.

### 2.4 The pinned bar

- [ ] **[Test]** One line at 390 px: no line wraps in any state. At most 68 px tall (sample: 66 px) plus the
  safe-area inset. A 2 px top edge, the surface color, and a soft shadow. Pinned to the bottom of the screen on phones
  and tablets, and at the foot of the content on computers.
- [ ] **[Test]** Left side, exactly one of:
  - "Saves as you go";
  - "Saving…";
  - "✓ Saved";
  - "▲ Not saved" with a 44 px "Retry" button (red outline), only when trying again can work (L3);
  - "◆ 1 shift not added" (count and thing);
  - "◆ Not saved yet".

  Step 1's first save says "✓ Draft saved" (wider screens: "✓ Draft saved · only your team sees it").
- [ ] **[Test]** Right side, one 44 px button:
  - setting up: "Next up: [step] →" (phones may shorten it: "Next up: Jobs →");
  - published: "Back to [event] →" (phones: "Back to the event →").

  It's filled only when the step is ready and it's the step's main action; otherwise it's an outline. While something
  isn't saved, it still works, and leaving asks first (the existing leave check).
- [ ] Longer explanations go where the problem is, not in the bar:
  - why a save failed: under the failed box;
  - what's not added: on the box with its Add button.
- [ ] **[Test]** Room under the page's last line is at least the bar's height. `scroll-padding-bottom` is at least the
  bar's height plus 16 px: today's 6rem (96 px) is enough for 66 px, and the 13rem rule for the job bar goes away.
  Check: tab to a box just under the bar, and it stops above it.
- [ ] **[Test]** With the keyboard open (390 × 500), the focused box sits wholly above the bar's top edge.
- [ ] On event day the bar sits above the day tab bar (`--day-bar`), as today.
- [ ] Moves out of the volunteer job's bar, at every width:
  - "Delete job" goes to the foot of the job, as a quiet red "Delete job…" with the existing confirm. When it can't be
    deleted, it stays focusable with the reason on its own line: "10 people have signed up for this job, so it can't
    be deleted".
  - "Add another job" is already "+ Add a job" at the top.
  - "Preview the sign-up page" goes beside the overview total (draft) or into Share and more (published).
  - The "Add a shift to this job…" note goes on the job's header and its overview row.

### 2.5 Step 1 saving (before the event exists)

- [ ] **[Test]** At 390 × 844 the first box (Event name) starts at or above 422 px (sample: 418 px). To get there:
  - "Start from one of your events" is one 44 px line under the intro;
  - on phones the form sits on the page with no card edge (a card from 640 px up);
  - the card's own "Event details" heading goes, since the page title says it.
- [ ] The intro says exactly: "Next you'll add jobs and shifts. Boxes marked * are required." Each kind names its own
  next step.
- [ ] The pinned bar from 2.4 replaces "Save and continue". Before a name: "◆ Not saved yet" (wider screens: "◆ Not
  saved yet · Add a name to save a draft"), with "Next up: Jobs and shifts →" as an outline.
- [ ] **[Test]** About 1.2 seconds after a name is typed (and the time zone, which starts filled in), the draft is
  saved to the account: "Saving…", then "✓ Draft saved". The address changes to the new draft's Details step without
  reloading, so Back, refresh, and My events all return to it. Later changes save as on every other step.
- [ ] The other required boxes (date, place) don't block saving the draft. They're needed before "Next up" turns
  filled, and before publishing (2026-10-30).
- [ ] If the first save fails: "▲ Not saved" with "Retry". What's typed is kept on this device until it goes through,
  and the leave check names it.
- [ ] My events shows the new draft at once, as "Draft · Next: Jobs and shifts".
- [ ] A draft saved by mistake can be deleted from Event settings, as today. No extra "discard" button.
- [ ] A database note for the engineer: no new table or rule. It uses the existing create-event action, called once
  with the name. Duplicate drafts from double taps are prevented in the client (one create in flight) and by
  re-using the draft's id after the first save.

### 2.6 The compact published card and Share and more

- [ ] **[Test]** At 390 px: at most 130 px tall (sample: 122 px). The overview list's first row starts within the
  first screen (sample: 471 px).
- [ ] Line 1: the badge and one sentence:
  - open: "Sign-up open" (solid green) and "Changes reach volunteers right away";
  - opens later: "Sign-up opens Mon, Jan 4" (neutral) and "Volunteers can see the shifts, not sign up yet";
  - closed: "Sign-up closed" (neutral) and "Everyone signed up keeps their spot".
- [ ] Line 2: "Copy link" (says "✓ Copied" for 2 seconds) and "Share and more", each an outline at 44 px, side by
  side and half the width each on phones.
- [ ] **[Test]** "Share and more" opens the drawer, in this order:
  1. "Sign-up link" with the address, "Copy link", and "Preview page".
  2. "QR code" with the code and "Download QR code".
  3. "On the day": "Volunteer check-in" and "Print volunteer badges", as 48 px rows.
  4. A separate box. Open: "Stop new sign-ups", "Everyone already signed up keeps their spot. You can open it again.",
     and "Close volunteer sign-up…" (red outline, with today's confirm). Opens later: "Sign-up opens Mon, Jan 4", "It
     opens by itself that day, in the event's time zone. Until then the sign-up page shows the shifts and when to come
     back.", the "Sign-up opens" day box, and "Open sign-up now" (outline, with today's confirm). Closed: "Sign-up is
     closed", "Nobody new can sign up. Everyone already signed up keeps their spot.", and "Open volunteer sign-up"
     (filled: the drawer's one action).
- [ ] No count on the card. The fullness lives once, in the overview total (L1).
- [ ] From 640 px the card is one row: the badge, the sentence, then the two buttons on the right.
- [ ] Only Account Hosts and Co-hosts see the open and close controls (as today). Volunteer Leads see the rest.

---

## 3. Past decisions this would change

| Date | Decision (quoted) | What changes | Why |
|---|---|---|---|
| 2026-11-02, band PR 2 #6 | "Owner: don't wrap; size tabs so the next one peeks in at the edge, a cue to swipe" | Item tabs (jobs, stations) are replaced by the overview list at every width. Other short tab rows (2 to 4 fixed tabs) aren't affected | Already loosened by 2026-12-06 #3: "A row of tabs or anything that scrolls sideways must not hide items or their status." With 11 jobs, 8 tabs were hidden even at 1440 |
| 2026-10-30, volunteer jobs (built) | "Pinned bar: Delete job and Add another job, plus 'Next up: Publish your event'" | The bar holds only the save state and Next. Delete job moves to the job's foot; Add stays as "+ Add a job" at the top. At every width, not only phones (the audit suggested phones only) | One bar at every width is simpler to build and learn. Desktop loses nothing: both actions stay one click away, and Delete moves away from the main action (L13) |
| 2026-10-30, volunteer jobs #8 | "While the open job has no shift or thing to bring, Add another job and Next up are disabled (and look it), with a note" | The note moves to the job's header and overview row. Next up stays lighter until every job is ready (rule 11, unchanged) | The note made the bar wrap |
| 2026-10-30, setup redesign v2 #10 | "Save a draft event to the account as soon as it has a name" | **Kept, and finally applied to step 1.** Not a change, but the audit's suggestion (1.8, "Kept on this phone until you save") would have gone against it | A draft on the account is there on every device; the device only keeps typing while offline |
| DESIGN.md, Setup pages #9 | "Save, Cancel and Update are plain buttons right under the boxes they save" | Editing one item (a shift) saves with the drawer's Save, at its foot. The drawer *is* the box | Under the boxes, inside the drawer, so it reads the same |
| DESIGN.md, Tabs or one page | "A status card sits on top, with the link, Copy link, Preview page, any extra buttons, and the main action in one row and the QR code folded underneath" | The compact card plus "Share and more" | Audit 1.5 |
| DESIGN.md, Event settings | "a row of tabs on phones" (section menu) | Not changed now. The 2026-11-08 setup alignment already wraps it so the open section shows; it has 4 fixed sections, not many items | Flagged only |
| Event setup pattern rule 19 | "a status card with the link to share, Copy link, and Preview, then the settings" | The status card is the compact card; the rest is in Share and more | As above |

Nothing here loosens privacy or needs a database change.

---

## 4. What I decided, for the owner to confirm

1. **Needs work after publishing includes any open spots.** Before publishing it means "publishing waits for this".
   The alternative, only shifts with nobody, would hide half-filled shifts the PTO president wants to fill.
   Open spots are shown without amber (L9); amber stays for what blocks publishing.
2. **The overview list replaces tabs at every width,** as a side column from 1024 px. The audit offered "wrap the tabs"
   for tablet and desktop. One pattern is simpler and shows every job's status on desktop too.
3. **The drawer switches at 820 px,** as the brief and the standard say ("side drawers on tablet and desktop"). A
   portrait iPad (820) gets the side drawer.
4. **Delete job moves to the job's foot at every width,** not only phones.
5. **Step 1 saves the draft to the account once it has a name,** following 2026-10-30, rather than keeping it on the
   phone (the audit's 1.8 wording). The device keeps typing only while a save can't go through.
6. **The pinned bar stays visible with the keyboard open** (it's one line and holds Next), rather than hiding while
   typing.
7. **"Share and more"** as the name for the drawer that holds the QR code, the day-of links, and Close sign-up. Other
   names considered: "More", which says nothing, and "Share", which hides that Close is in there.
8. **"Editing"** marks the row beside a side drawer, so it's said in words, not only by the outline.
9. **Unsaved changes ask inside the drawer's foot,** never in a second window (no drawer on a drawer).

Known gaps carried from today (not part of Phase 0):
- the date and time picker buttons are 42 × 42 px (audit 1.9);
- the computer's day strip links are 40 px tall (`event-day-nav.tsx`).

---

## 5. Screenshots

In `docs/design-reviews/2026-12-06-mobile-foundation-mockups/`. Light at 390, 820, and 1440, plus a dark set at 390
(and dark at 1440 for 02 and 06). Screens 14–20 were added before the panel review so every state is drawn (L2). For each phone screen, the "-first-screen" picture is exactly what fits on 390 × 844;
the full picture shows the whole page with the pinned bar at its foot. Keyboard pictures are **imitated** (390 × 500
with the box focused). A real keyboard needs a real phone.

| # | Screen | State |
|---|---|---|
| 01 | Jobs and shifts overview | Draft, 9 jobs, 3 need a shift; at 1440 the list beside the open job |
| 02 | Jobs and shifts overview | Published, all jobs, with the compact card |
| 03 | Jobs and shifts overview | Published, Needs work picked |
| 04 | Share and more | Drawer open (bottom on phones, side from 820) |
| 05 | A job open | Drawer closed; Delete job at the foot, locked with its reason |
| 06 | Edit shift | Drawer open, with the stepper; the side drawer at 820 and 1440 with the row marked "Editing" |
| 07 | Step 1 | Nothing typed: "◆ Not saved yet" |
| 08 | Step 1 | Draft saved: "✓ Draft saved" |
| 09 | Event day: the event page for the desk | Check-in first, "Need help now", Links to share folded |
| 10 | Event day: a Coordinator's job | Now shift first, Next, Earlier folded |
| 11 | Shared parts board | Stepper states, overview rows, every pinned bar state, card states |
| 12 | Edit shift, keyboard open | Volunteers needed focused; Save in view |
| 13 | Step 1, keyboard open | Time zone focused above the pinned bar |
| 14 | Edit shift | Changes typed, then closed: the drawer's foot asks "Your changes to this shift aren't saved" with "Keep editing" and "Discard changes" |
| 15 | Edit shift | The save didn't go through: the reason and "Retry" in the foot, the typed changes kept |
| 16 | Jobs and shifts overview | Published, every shift full (Fall Cleanup Day, 6 jobs, 88 of 88), Needs work picked: "✓ Nothing needs work. Every job is full." |
| 17 | Compact card, opens later | "Sign-up opens Mon, Jan 4" before anyone can sign up (the Book Fair with nobody signed up: 0 of 144) |
| 18 | Share and more, opens later | The day box and "Open sign-up now" |
| 19 | Compact card, closed | "Sign-up closed", with the Book Fair's sign-ups kept (85 of 144) |
| 20 | Share and more, closed | "Open volunteer sign-up" |

The step bar on screen 01 is a copy of the real one's markup, because the real one reads the page's address, which a
mock-up page can't fake. Its words are the real ones. Every other part is built from the real primitives (`Button`,
`Field`, `Input`, `NumberInput`, `TimeField`, `DateField`, `Badge`, `HeaderBar`, the real `SetupSteps` on step 1, and
the real `DayBar` on event day).
