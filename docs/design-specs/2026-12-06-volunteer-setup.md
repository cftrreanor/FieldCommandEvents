# Volunteer event setup, phone first: mock-ups, rounds 1 and 2 (2026-12-06)

**Status:** Design phase, round 2. Round 1 went to the panel (`docs/design-reviews/2026-12-06-volunteer-setup-mockups.md`)
and the owner decided rows 6–9 (`docs/design-decisions/2026-12-06-volunteer-event.md`), then asked for a guided way to
add a job (row 10, below). A follow-up, **round 2b**, draws owner rows 11 (ideas folded and hideable, notes on things)
and 12 (tappable https links in notes and instructions): R2.2b. **Round 2 comes first in this file and wins wherever round 1's text says otherwise** (saving
"from a name", "plan", "Duplicate", "Next up", the Publish button in the card, and the measurements). Nothing is built.
This piece covers setup only, from "New event" to the moment right after Publish.

**Mock-ups:** a throwaway page at `/qa/volunteer-setup` (never committed). Screenshots are in
`docs/design-reviews/2026-12-06-volunteer-setup-mockups/`. Made-up people and events only. Every number is worked out
from one set of sample data:
- **Field Day 2027** (Cedar Ridge PTO, Fri, May 14, 2027, 8:00 AM – 2:00 PM): a draft left part-way. It has 9 jobs; 6
  have shifts (17 shifts, 56 spots), 3 still need one. It has 4 things to bring (22 needed) and 1 Coordinator.
- **Field Day 2027, ready:** the same draft once every job has shifts (22 shifts, 80 spots in round 2; Setup crew is
  one shift of 12). **Published, a week later:** 52 of 80 spots filled.
- **Winter Carnival 2027:** copied from Winter Carnival. It's a big event: 12 jobs, 44 shifts, 176 spots, 3 things to
  bring, and 2 places that say "[new date]".
- **Fall Festival 2027** (round 2): Cedar Ridge PTO's new two-day event, Fri, Oct 15 – Sat, Oct 16, 2027, 5:00 –
  8:00 PM. Used for the empty jobs step, the Add a job flow, the pasted list, and the two-day drawers. Screen 01 is a
  brand-new account with nothing typed.

The "Today" shots are the real app with the audit's sample data (Field Day there has 4 jobs).

---

## Round 2

Screenshots are in the same folder, `docs/design-reviews/2026-12-06-volunteer-setup-mockups/`, at the same widths (390
full page plus `-first` for what fits on 390 × 844, 1440, dark at 390, and 820 where the layout changes). Keyboard shots
are **imitated** (390 × 500 with the box focused). Screens 01–28 keep their numbers and were all redrawn; 29–53 are new.
Round 2b redrew 15, 37, 46, and 53 and added 54–59. `r1-vs-r2-01`, `-21`, `-23`, `-27`, and `-28` put round 1 and
round 2 side by side at 390; `r2-vs-r2b-46` and `r2-vs-r2b-15` put round 2 and round 2b side by side.

### R2.1 What changed

- **A draft saves once it has a name and a date (row 6).** Step 1 now runs Event name, Date, "Runs more than one day"
  (which adds Last day), times, Place. On a phone the name box is at 318 px and the date box at 404 px, both in the top
  half of 844. The bar says "◆ Not saved yet / Add a name and date to save". Two-day events get a Day choice in Add
  shifts, Edit shift, and the new Add a job flow.
- **Add a job is a short guided flow (row 10).** One question per screen in the drawer, "1 of 4", Back, and one filled
  Next, with a "Not sure? We'll start you with …" on screens 2–4 (screen 1 has none: row 11). Pasting a list is now the secondary link.
- **Next keeps what's typed (row 7).** While text waits, the page's own button is the filled one ("Add 8 jobs", "Add")
  and Next is an outline. The bar says "◆ 8 jobs not added / Next adds them". After Next, the next step says "✓ Added 8
  jobs to Jobs and shifts · Undo".
- **Honest words for email, offline, conflicts, and packages.** Each email line is built from the data. A new
  Coordinator is emailed at once, and the drawer says so. A copy's Coordinators are ticked at Publish. Offline promises
  "this page" only. A conflict shows the current value only. "Package" appears everywhere.
- **Publish's button is pinned in the bar** on every Publish state, so it's always on the first screen. "On a day you
  pick" has a day and a time, and its button reads "Publish event".
- **A published event's Edit shift saves with a button** and says who gets emailed. It can't delete a shift people
  signed up for, and says how many did.

### R2.2 Owner decision row 10: Add a job, step by step

Owner, 2026-12-06: "they don't always know what they need, so how might we make it a step through flow to create a job
and shift as one experience instead of the line add like we did". This becomes the main way to add a job. Pasting a list
stays as a secondary shortcut. (To be logged as row 10 in `docs/design-decisions/2026-12-06-volunteer-event.md` once the
owner confirms the drawn version.)

| # | Screen | Words and behavior |
|---|---|---|
| 05 | Jobs and shifts, no jobs | "No jobs yet" / "A few quick questions set up a job and its shifts", **+ Add a job** (filled), "Have a list already? Paste job names" (link). Bar Next is an outline |
| 46 | 1 of 4 | "What's the job?" name box, then "From your past events" (the account's own job names; hidden when there are none) as 44 px chips. A tapped chip fills the box and shows ✓. "▸ Need ideas?" (folded, closed: R2.2b). "What will they do? (optional)". No "Not sure?" line (row 11) |
| 47 | 2 of 4 | "When do you need help?" Day (Fri, Oct 15 · Sat, Oct 16 · Both days; only when the event runs more than one day), then "The whole event (5:00 – 8:00 PM)", "Just part of it" (opens Start time and End time, TimeField), "Before or after" (setup or cleanup times). "Not sure? We'll start you with the whole event" |
| 48 | 3 of 4 | "How should we split it into shifts?" One shift · 1 hour each · 2 hours each · Custom. The picked choice shows its live preview: "3 shifts: 5–6, 6–7, 7–8 PM". "Not sure? We'll start you with 1-hour shifts" |
| 49 | 4 of 4 | "How many volunteers per shift?" −/+ stepper around NumberInput, "Not sure? Start with 2. You can change it anytime.", running total "3 shifts · 6 spots in all" |
| 50 | Check and save | "Ticket table · 3 shifts · 6 spots", then What they do, When, Shifts, and Volunteers per shift, each with "Change" (back to that screen). **Save job** (filled), "Save and add another job", Back. "Optional, now or later": More options · Add a Coordinator (quiet links: each saves the job, then opens that part of its page) |
| 51 | Closing part-way | In the drawer's foot: "◆ Ticket table isn't saved yet / It saves on the last screen, with its shifts", **Keep going**, "Discard this job" (red outline) |
| 52 | After Save job | The list shows "Ticket table · 3 shifts · 6 spots" and "✓ Saved Ticket table · 3 shifts, 6 spots". Later edits use the job page (08), not the flow |
| 53 | 1 of 4, keyboard open | Name box at 143–187 px, Next at 443–487 px of 500 |
| 36 | Paste job names | The box with 8 names, **Add 8 jobs** (filled), "Add one at a time instead". Bar "◆ 8 jobs not added / Next adds them" |

**Rules:**
- Nothing saves mid-flow. Save job creates the job and its shifts in one call (see R2.6, `addJobWithShifts`).
- No choice is picked for the person (L22). "Not sure?" (screens 2–4) fills in the default when tapped.
- Back keeps every answer.
- On a draft, Save job is the only save. Closing the drawer, Escape, Back, a swipe, or a tap outside asks first (51).
- The drawer is from the bottom under 820 px and from the side from 820 px, as every drawer here.

### R2.2b Owner rows 11 and 12: ideas you can hide, notes on things, and links in notes

Owner, row 11: "I actually don't like the pre-baked suggestions, it can throw off someone's mental model, now if it's in
a 'suggestion' section that is [hideable] I'd be fine with it, but I don't want to tell people how to run their event".
Row 12: a host puts a link (a casserole recipe) in a thing's note or a list's instructions. Both are logged in
`docs/design-decisions/2026-12-06-volunteer-event.md`.

| # | Screen | Words and behavior |
|---|---|---|
| 46 | Add a job, 1 of 4 (redrawn) | "Common jobs" and "Not sure? We'll start you with Setup crew" are gone. Name box, "From your past events" chips, then "▸ Need ideas?" closed. Pair: `r2-vs-r2b-46` |
| 53 | 1 of 4, keyboard open (redrawn) | Name box at 143–187 px, Next at 443–487 px of 500 |
| 54 | Need ideas? opened | Opens in place, in a quiet box: "Some groups use:" Setup crew · Check-in table · Greeters · Parking · Concessions · Cleanup crew (44 px chips; a tap fills the name box, nothing is picked first), then a quiet "Hide ideas" link. The toggle has `aria-expanded` |
| 55 | Ideas hidden, first event | After "Hide ideas", step 1 shows one quiet "Show ideas" link and nothing else. This sample is a first event, so "From your past events" isn't there either |
| 15 | Things to bring (redrawn) | Add box first (typing your own stays), then "From your past events" (Cookies (2 dozen), Brownies (1 pan); Bottled water (case) is left out because the list has it), then "▸ Need ideas?" closed ("Some groups ask for:" Paper plates · Napkins · Ice (bag) · Hand sanitizer · Trash bags). Each row: name, −/+ count, and "Add a note" and "Remove" below. Pair: `r2-vs-r2b-15` |
| 37 | Things to bring after Next added 8 jobs (redrawn) | Fall Festival's empty list, with all three past things as chips and Need ideas? closed |
| 56 | A past thing just added, and a note | Tapping "+ Cookies (2 dozen)" adds it with a count of 1; its row is tinted and its count box has focus; "✓ Added Cookies (2 dozen). Set how many you need" (role=status). Popsicles shows its note "Drop off at the front office by 4 PM" with "Edit note" |
| 57 | Writing a note, keyboard open | "Note for Popsicles (box of 24) (optional)", a 2-line box, the hint "Links starting with https:// can be tapped", **Save note** (outline), Cancel. Box at 308–404 px of 500 |
| 58 | A note with a link (organizer) | Teacher lunch: Casserole (1 pan)'s note box holds "Any recipe works. Here's ours: https://www.allrecipes.com/recipe/23600/worlds-best-lasagna/." with the same hint. Salad (1 bowl)'s saved note "Store-bought is fine. Ideas at http://example.com/salads" stays plain text |
| 59 | The parent's view (volunteer sign-up page) | The only volunteer-side screen in this piece, drawn in the shape of `signup-form.tsx`'s item list. The note under Casserole reads "Any recipe works. Here's ours: **allrecipes.com/recipe/…** (allrecipes.com)." The link opens in a new tab and wraps with the sentence. Its tap target is 45 px tall (inline, 14 px padding above and below), and the trailing period stays text. The list's instructions "… Parking map at www.example.com/parking" and the Salad note's http:// address stay plain text |

**Rules:**
- Ideas start closed on every device that hasn't hidden them; nothing in them is picked. "Hide ideas" keeps them hidden
  on that device (B12), for jobs and things separately. Past jobs and things are the organizer's own words, so they show
  on the main view whenever there are any.
- A chip only fills the box (jobs) or adds the thing with a count of 1 and focuses its count (things). Typing your own
  works as before.
- A note is optional, one per thing, up to 300 characters. It shows to volunteers under the thing's name.
- Only `https://` addresses become links. `http://`, `www.`, `javascript:`, and anything else stay plain text. A link
  shows a shortened address (site plus first path part, then "/…") and the site's name in brackets.

### R2.3 Each panel finding, and where its fix is

| Finding | Fix as drawn | Shown in |
|---|---|---|
| 1 (4) Undated draft | Saves at name and date; times and place wait. Runs more than one day, Last day. Day choice in Add shifts, Edit shift, and the flow | 01, 03, 31, 33, 34, 47; build note B1 |
| 2 (3) Package limits late | Step 1 and the copy drawer: "Spring Book Fair Night is published until Mar 13. You can publish this one after that, or change your package." Co-host: "Your package doesn't include volunteer events yet. You can set this one up now. Dana Whitfield, your Account Host, can change it before you publish." [Email Dana Whitfield] with the address. Coordinators step shows "Not in your package" in the step bar and a calm note, never a dead end | 29, 30, 02, 19 |
| 3 (3) Typed text left behind | Row 7: the Add button is filled while text waits; Next adds it; "Added 8 jobs to Jobs and shifts · Undo" | 36, 15, 37 |
| 4 (3) Email promises | Drawer: "Volunteers see your Coordinator's name and phone number." and "We'll email Priya Patel now" (from the pick). Publish: "Nobody is emailed" on a fresh event (true: Colin was emailed when added, listed behind the ⓘ); a copy says "Volunteers aren't emailed" and asks "Is Colin Reyes still coordinating?" with a tick list, button "Publish and email Colin" | 17, 18, 22, 43 |
| 5 (3) Offline | "◆ Offline / Your changes are on this page only. Keep it open and they save when you're back online"; row "◆ 5 volunteers (was 4) · not saved yet" | 27 |
| 6 (3) Conflict data | "◆ Maria Lopez changed this shift first / It now needs 3 volunteers. Your edits are still here." with "Use Maria's change" and "Save my change" as equal outline buttons | 26; B2 |
| 7 (3) Missing actions | Drawn as the add-shifts, reorder, and paste flows | B3–B5 |
| 8 (3) Published edits email people | Save shift with "12 volunteers get an updated invite when you save". "Can't delete: 4 people signed up / Change its time or volunteers instead". The stepper's floor is the count signed up | 44, 45; B6 |
| 9 Next rule | "Next: Things to bring →" at every width, every step. "Next job that needs work: Setup crew →" inside a job. On a job with no shifts, "+ Add shifts" is filled and Next is an outline | 06, 08, 28 |
| 10 Publish below the fold | Publish button pinned in the bar. "On a day you pick" has Day (DateField) and Time (TimeField), button "Publish event" | 21, 22, 42; B7 |
| 11 Copying | "Copy one of your events", "Copy event", "New first day" (DateField) in the drawer. Rows "◆ Instructions need the new date". Step bar line "Copied from Winter Carnival. Check Things to bring and Coordinators". "Is Colin Reyes still coordinating?" at Publish | 02, 28, 43; B8 |
| 12 Place red too soon | Amber "◆ Needed before you publish" under the box after it's left empty | 03, 04 |
| 13 Same word | "Spots" for totals; "Volunteers per shift" in Add shifts, Edit shift, and the flow; "Start time / End time" in both drawers; "package"; "one-time event pass" | all |
| 14 Long boxes | "3 jobs need a shift / They stay off the sign-up page until they have one. You can publish now." "Spring Book Fair Night is using your one published event / Your package publishes one volunteer event at a time. Publish this one after it ends, or upgrade." The rest behind "Ways to upgrade" ⓘ | 21, 23 |
| 15 Repeat work | "Use these shifts for other jobs too" (Add shifts: "Add 6 shifts to 2 jobs"); "Also coordinates" in the Coordinator drawer; "Top" in Change order; the back link returns to the same filter ("← Needs work") | 35, 18, 13, 08 |
| 16 Picked filter | Solid fill plus ✓ for All jobs / Needs work, Each shift lasts, Day, and the flow's chips | 06, 07, 09, 47 (dark: `-dark`) |
| 17 Drawer starts with a pick | Nobody picked; "Save Coordinator" shows as unavailable with "Pick someone to save" beside it | 17 |
| 18 Small links, names | Add buttons named "Add a Coordinator for Check-in table"; "Preview the sign-up page" is its own 44 px row on the jobs list and Publish | 16, 06, 22 |
| 19 Tall header | One line "◆ Needs work: Jobs and shifts"; the strip's five parts are 44 px links; "See all steps" open | 15, 32 |
| 20 Things to bring | One-line explanation; Add box first; "How many needed" once, as the column heading; navy focus ring | 15, 37 |
| 21 Coordinators words | "1 of 9 jobs has a Coordinator"; "Save Coordinator" | 16, 17 |
| 22 Package and roles | "Your team is full, so you can't invite someone new" (rule behind ⓘ, "Open My team"); team members can still be picked | 39; B9, B10 |
| 23 Saving from step 1 | Build note | B1 |
| 24 Phones | Build note | B11 |
| 25 Blocked names one problem | "Add where the event happens / Then add one job with a shift. Everything else can wait." [Add the place] and "Add shifts to Ticket table" | 20 |
| Severity 1 | Bar sits at the screen's foot on short pages; one page width (1,024 px) at 1440; step statuses at 14 px; under 1,024 px the step bar uses the phone layout (no 820 wrap); ✓ and ◆ on every step status; optional and copied steps dashed, copied ones say "Copied: check it"; dark disabled arrows solid and muted; step 1 rows square like the boxes; "Share options", share said once, the redesign note gone, the link's domain from the brand file; "Until then, people can see the shifts but can't sign up"; "Your sign-up page"; no pronouns for Colin; "Next:" everywhere; "Add a Coordinator"; the pasted list's repeat line gone; plain failure "▲ Couldn't save. Your changes are still here." with **Try again** | 01, 25, 13-dark, 36, 38 |

### R2.4 Screens added in round 2

| # | Screen | Sample |
|---|---|---|
| 29 | Step 1, package limit, Account Host | Cedar Ridge PTO on Schedule Command, Spring Book Fair Night published |
| 30 | Step 1, co-host of every event, Free | Maria Lopez's view; Email Dana Whitfield, dana.host@example.com |
| 31 | Step 1, runs more than one day | Fall Festival 2027, Fri, Oct 15 – Sat, Oct 16, 5:00 – 8:00 PM |
| 32 | See all steps, open | Field Day part-way |
| 33 | Add shifts on a two-day event | Concessions, Sat, Oct 16, 1-hour shifts |
| 34 | Edit shift on a two-day event | Ticket table, Sat, Oct 16, 6:00 – 7:00 PM |
| 35 | Add shifts, also for other jobs | Face painting plus Cleanup crew: "Add 6 shifts to 2 jobs" |
| 36 | Pasted names not added | Fall Festival's 8 names |
| 37 | Things to bring after Next added 8 jobs | Fall Festival, nothing to bring yet |
| 38 | Plain save failure | Relay races 8:00 – 10:00 AM |
| 39 | Your team is full | Volunteer Command, 6 team spots |
| 40 | A job's More options | Face painting: Where volunteers report, Instructions for volunteers, Adults only (18+), Adults needed on each shift (as job-form.tsx) |
| 41 | A very long job name | "Silent auction setup, bid sheet collection, and winner pickup table (gym lobby)": wraps, no sideways scroll |
| 42 | Sign-up opens on a day you pick | Mon, Apr 19, 2027 at 7:00 PM; "Publish event" |
| 43 | Publish a copy | Winter Carnival 2027 with both new dates filled in; Colin Reyes ticked |
| 44 | Published, Edit shift with Save | Setup crew 7:00 – 8:00 AM, 12 of 12 signed up, end time moved to 8:30 |
| 45 | Published, can't delete | Relay races 8:00 – 10:00 AM, 4 of 4 signed up |
| 46–53 | Add a job flow | R2.2 |
| 54–59 | Round 2b: ideas, notes, and links | R2.2b |

### R2.5 Measurements at 390 × 844 (round 1 → round 2)

| | Round 1 | Round 2 |
|---|---|---|
| Step 1: Event name box | 290 px | 318 px (the step strip's parts are now 44 px tap targets) |
| Step 1: Date box | 376 px | 404 px (top half ends at 422) |
| Step 1 with a package line (29, 30): name and date | n/a | 318 and 404 px (the line sits below the date) |
| Pinned bar | 65 px | 65 px; 81 px when the status takes two lines beside "Next: Jobs and shifts"; 137 px offline (status above a full-width Next). Scroll padding raised to 9rem (L21) |
| Publish: main button | 645 px, in the card | pinned in the bar on every Publish state (always 779–844 px) |
| Jobs and shifts page (9 jobs) | 1,321 px | 1,391 px |
| Keyboard open (390 × 500) | screens 10, 18 | Place 360–404 with its line above the bar at 435 (04); Volunteers per shift 291–335 (10); Their email 216–260 (18); job name 143–187 (53). Drawer button at 443–487 in all three drawers |
| Sideways scrolling | none | none at 390, 820, or 1440 (every screen measured) |

**Explaining text (L35), lines at 390:** step 1: 1 (Boxes marked * are required). A job open: 4. Things to bring: 3.
Coordinators: 1. Publish ready: 5; almost: 8 (the amber box is 3 + the counts and When you publish). Each flow screen:
1–3. Over two lines: the package lines on step 1 (29: 3 lines; 30: 4 lines with the button) and the co-host Publish
line (24: 3 lines). These are the report's exact words, which people must act on; the owner can trim them.

### R2.6 Database and actions for the build

Each is a SQL file the owner runs, with matching cases in `supabase/tests/security_test.sql`. New tables grant access in
the same file.

| # | Change | Security tests |
|---|---|---|
| B1 | **Name-and-date drafts (row 6, finding 23).** `events.window_start`, `window_end`, and `venue_address` may be empty while `status = 'draft'`; a check refuses publishing without them, and `publish_gate` says which is missing. `starts_on`/`ends_on` stay required ("Runs more than one day" sets `ends_on`). Step 1 creates the draft once, the first time it has a name and a date, from one call that returns the id; later saves update it. The public link is made from the name at publish time, never from a half-typed name. Name-only drafts can't exist; abandoned drafts follow the existing draft clean-up | A host can save a draft with no times or place; publishing it is refused with the missing field named; a co-host of one event can still read and edit their draft; anon can't read a draft; a second create call with the same request id makes no second event |
| B2 | **Shift versions (finding 6).** `shifts.version int`, `changed_at`, `changed_by`. A trigger bumps them on time, capacity, title, or description changes and ignores `registered_count`. Saves send the version they read; a stale version is refused with who changed it and the current values | A save with an old version is refused; sign-ups don't bump the version; `changed_by` can't be set by the client |
| B3 | **`addShifts(station, shifts[])`** adds without replacing (today's "Add shifts" replaces). Shifts may cross midnight (Winter Carnival cleanup 10:00 PM – 2:00 AM). One limit for spots: 1–500 per shift. "Use these shifts for other jobs too" sends several stations in one call | Adding to a job with shifts keeps them; another event's station is refused; 501 spots refused |
| B4 | **`addJobs(event, names[])`** creates up to 50 jobs at once (the pasted list), and **`addJobWithShifts`** creates one job and its shifts in one transaction (the flow's Save job). Next's "Undo" deletes exactly the jobs it added if nobody has signed up | 51 names refused; a co-host of another event refused; the job and shifts both exist or neither does |
| B5 | **`reorder_stations(event, ids[])`** (security definer) sets `sort_order` for the whole list in one call, including Move to top | Only the event's hosts can call it; ids from another event refused |
| B6 | **Published shift saves (finding 8).** On a published event a changed shift saves only from Save, and emails each person signed up ("updated invite"); the count shown comes from `registered_count`. Capacity can't drop below `registered_count` (already true); deleting a shift with sign-ups is refused (already true) and the drawer says how many | Capacity below sign-ups refused; delete with sign-ups refused |
| B7 | **Sign-up opens at a day and time.** Today it opens at 12:00 AM on the day (`signupOpensClock`). Add the time, kept inside the event's limits and moved with the dates (L19) | A time after the event's start refused; moving the dates moves it |
| B8 | **Copy drawer (finding 11).** "New first day" is required and moves every shift. The drawer is hidden from a co-host of one event (they can't create events). A double tap makes one copy (request id) | A co-host of one event can't copy; two calls with one request id make one copy |
| B9 | **Co-host of one event (finding 22).** When the package stops them publishing, the message names the Account Host ("Dana Whitfield, your Account Host, can change it") instead of "change your package"; "Only the event's host can publish it" becomes "Only this event's hosts can publish it". Their Coordinator drawer lists only the event's own team | A co-host of one event sees only that event's team; the publish message for them names the Account Host |
| B10 | **Who can delete a draft (finding 22).** Event settings names who can delete this draft, in words read from the database's delete rule (check the policy before writing them) | Matches today's delete policy, with a test per role |
| B11 | **Phones (finding 24).** Every drawer traps focus, and the phone's Back closes it (history entry). Test screens 04, 10, 18, and 53 on a real iPhone and Android before sign-off | Automatic tests: Escape and Back close each drawer; focus returns to the button that opened it |

Round 2b (owner rows 11 and 12):

| # | Change | Security tests |
|---|---|---|
| B12 | **Hidden ideas, per device (row 11).** "Hide ideas" and "Show ideas" are remembered in the browser only (`localStorage`, one key each for jobs and things, every read and write in try/catch so a blocked store just shows ideas closed). No database change. The idea lists are fixed words in the code. Past jobs and things come from the account's own earlier events (names only) | None needed (no database change). Unit test: a throwing store still renders "Need ideas?" closed |
| B13 | **A thing's note (rows 11 and 12).** New column `public.station_items.host_note text check (host_note is null or char_length(host_note) <= 300)`. It's named `host_note` so it isn't mixed up with `item_signups.note` (what a volunteer writes, which `public_item_board()` already returns as `note`). In the same migration, add it to the column grants that `20261231000000_items_to_bring.sql` gives: `grant insert (host_note) on public.station_items to authenticated; grant update (host_note) on public.station_items to authenticated;`. Reads need nothing new: `select` on the table is already granted, and the "public read" policy shows rows of published events only. Writing follows the existing "managers write" policy (`can_manage_volunteers`), which today also lets a volunteer director write. Row 12 says hosts and co-hosts; the owner should confirm that volunteer directors may write notes too, or the policy needs a narrower check | In `supabase/tests/security_test.sql`: anon reads `host_note` on a published event's item and gets no row for a draft event's item; a host of the event can set it; a host of another event can't update it (0 rows); 301 characters is refused; a volunteer (no staff role) can't update it |
| B14 | **One shared link helper (row 12).** `src/lib/linkify.tsx` (or similar) turns plain text into React text and `<a>` elements: only `https://` addresses become links, with `target="_blank"` and `rel="noopener noreferrer nofollow ugc"`. It never renders HTML (no `dangerouslySetInnerHTML`). Trailing `.`, `,`, `;`, `:`, `!`, `?`, and closing brackets aren't part of the link. The link text is the site plus its first path part ("allrecipes.com/recipe/…"), followed by the site in brackets, and the link is inline with 14 px padding above and below for a 45 px target. Used for a thing's note (owner list and sign-up page) and for a list's instructions, which today render as plain text at `src/app/e/[slug]/volunteer/signup-form.tsx` line 1050 (`st.instructions`). The confirmation email uses the same rule: the same helper's text pass builds an escaped `<a>` with the same `rel` for HTML mail, and the plain-text mail keeps the full address | Unit tests: `https://…` becomes a link; `http://…`, `www.example.com`, and `javascript:alert(1)` stay plain; a trailing period isn't part of the link; `<b>` in a note shows as text; two links in one note both work; the email's HTML escapes the note |

The package words change in the database messages too ("package", never "plan"), per row 8.

### R2.7 Self-check (docs/design-lessons.md)

- **L1/L26:** every number comes from `data.ts`. Field Day part-way: 9 jobs, 6 with shifts, 17 shifts, 56 spots. Ready:
  22 shifts, 80 spots (Setup crew is now one 7:00 – 8:00 AM shift of 12, so a published shift can have 12 people). The
  published sample has 52 of 80 spots filled, and the list's per-job counts add up to it. Winter Carnival: 12 jobs, 44
  shifts, 176 spots. Fall Festival: 8 pasted jobs; its flow job is 3 shifts × 2 = 6 spots.
- **L2:** empty, first-time, typed-not-added, saved, failed (conflict and plain), offline, blocked, package-limited,
  team full, published, and can't-delete are drawn.
- **L3/L8/L11:** each email line is true in today's code or listed in R2.6; offline promises only "this page".
- **L5:** "package", "spots", "copy", "Next:", "Coordinator" checked across every screen.
- **L6/L27:** dark set checked; empty boxes read empty; the picked filter is a solid fill with ✓.
- **L9:** amber only for what blocks publishing or needs adding (place, shifts, new date, typed text, offline).
- **L10/L30:** each blocker has a button to its box (Add the place, Add shifts to …).
- **L12:** 44 px targets everywhere except the shared date and time pickers' 42 px buttons (known gap, audit 1.9).
- **L13:** one filled button per view; Next turns outline when the page's own job is filled.
- **L21:** scroll padding 9rem covers the tallest bar (137 px offline).
- **L22:** nothing picked for the person; amber only after leaving a box empty.
- **L29:** the copied note is said once (the step bar line), the job list once.
- **L33:** Back on the flow's first screen and Save Coordinator with nobody picked stay focusable, with the reason
  beside them.
- **L35:** line counts in R2.5. Round 2b: our own explaining text is at most 2 lines on each new screen; on 59 the
  Casserole note runs 3 lines at 390, but that's the host's own words.
- **Round 2b:** L22 ideas start closed and nothing is picked; L12 the link's target is 45 px and every chip and quiet
  link is 44 px; L6 the covered thing on 59 uses the disabled color, not a fade (design-lint clean); L13 one filled
  button per view (the note's Save note is an outline next to the bar's Next).

### R2.8 For the light check: changed and new screens

- **Redrawn:** 01–28. The biggest changes are 01, 03, 05, 08, 15, 17, 20–24, 26, 27, and 28.
- **New:** 29–53.
- **Pairs:** `r1-vs-r2-01`, `-21`, `-23`, `-27`, `-28`.
- **Round 2b redrawn:** 15, 37, 46, 53. **New:** 54–59 (59 is the volunteer side). **Pairs:** `r2-vs-r2b-46`, `r2-vs-r2b-15`.

---

# Round 1 (kept for the record; round 2 above wins)

## 1. What's different from today, and why

- **Jobs and shifts opens on a list of every job, with what each one needs.** Today it opens on a sideways row of tabs.
  On a phone most tabs sit off the screen, and the first job's form fills the page. The list shows every job in words
  ("◆ Needs a shift", "3 shifts · 12 spots"). A "Needs work · 3" switch shows only the jobs that need something. On a
  computer the list sits beside the open job. *Why:* the phone audit's top finding (1.1) and your 2026-12-06 rule on
  many items.
- **Shifts are added and changed in a drawer from the bottom of the screen** (from the side on a tablet or computer).
  "+ Add shifts" adds several at once, with a preview ("3 shifts · 6 volunteers in all"). Spots use the −/+ buttons.
  *Why:* today editing a shift opens inside the list, under a pinned bar that's 196 px tall. With a drawer, the job
  stays in view and Save is always in reach.
- **The pinned bar is one short strip: whether it's saved, and one "Next up" button.** It's 65 px tall, down from 196.
  Delete job moves to the job's foot, and Add moves to the top of the list. The button is always filled. When a step
  isn't ready, the words beside it say so (panel finding F3).
- **Step 1 saves a draft as soon as it has a name.** On a phone the name box is at 290 px (today 747 px), and the
  page is 969 px long (today 2,179). Date, times, and place can wait; publishing needs them. "Start from one of your
  events" is one line that opens a drawer of your events, not a card above the form. *Why:* she starts in the car line
  and gets interrupted. Today nothing is kept until "Save and continue".
- **Things to bring and Coordinators become their own short, optional steps.** The steps would be: Details · Jobs and
  shifts · Things to bring (optional) · Coordinators (optional) · Publish. Adding a job no longer starts with "Shifts
  or things to bring?". Handing a job to another parent is one list with an "Add" on each row. *Why:* each step fits
  a short burst, and each one shows where it stands in the step bar. **This is question 2.**
- **Publish is shorter, with one button.** "Ready to publish" shows one line of counts and a two-line "When you
  publish" (the full list is behind an ⓘ). Then comes a choice, "Sign-up opens: when you publish, or on a day you
  pick", and one filled button. The button is at 645 px on a phone, inside the first screen (today 1,055 px, two
  screens down). Explaining text drops from 32 lines to 6.
- **Every state has an honest answer:** a failed save names the reason ("Maria Lopez changed this shift a moment
  ago"). Offline says "Offline · Changes kept here". Closing a drawer with changes asks "Save your changes to this
  shift?" in the drawer itself. A package that can't publish says why before you try, and a co-host gets "Email Dana
  Whitfield" instead of "Email us".
- **Right after Publish, sharing comes first:** "✓ Published. Volunteers can sign up now. Nobody was emailed." Then the
  compact sign-up card, with "Copy sign-up link" as the one filled button, and "Share and more" for the QR code and
  the rest.

## 2. The six best shots

All in `docs/design-reviews/2026-12-06-volunteer-setup-mockups/`.
1. `today-vs-new-01.png`: Step 1 at 390, today and new (the name box moves from 747 px to 290 px).
2. `today-vs-new-02.png`: Jobs and shifts at 390, today's tabs and the new list with Needs work.
3. `today-vs-new-03.png`: Publish at 390, today's long card and the new short one with one button.
4. `09-add-shifts-390.png`: adding several shifts at once in the bottom drawer, with a preview.
5. `28-copied-1440.png`: a big copied event at a computer: 12 jobs beside the open job, "[new date]" flagged.
6. `25-published-390-first.png`: the moment right after Publish.

## 3. Questions only you can answer

1. **Does the pinned bottom bar count as "the main button in the top half" on a phone?** (Panel finding F2.)
   *Recommendation: yes.* The first box is now in the top half (290 px on step 1). The "Next up" button stays pinned at
   the bottom, where a thumb reaches it and where it's always in view, keyboard open or not. Moving it into the top half
   would mean a second Next button, or one that scrolls away.
2. **Five steps instead of three?** The new steps would be Details · Jobs and shifts · Things to bring (optional) ·
   Coordinators (optional) · Publish. *Recommendation: yes.* Each step is short enough for one burst, and the step bar
   shows that the optional ones never block. It departs from today's setup (three steps for volunteer events), so it
   would be logged as a decision. Band contests already have five. The alternative keeps three steps, with things to
   bring as a section of the jobs list and Coordinators on each job.
3. **In a draft, does "a job with no Coordinator" count as Needs work?** (Panel finding F1 left this to you.)
   *Recommendation: no.* Coordinators are optional and never stop publishing, so a draft's Needs work lists only what
   would keep a job off the sign-up page. These are: a job with no shift, and a "[new date]" left in copied text. The
   Coordinators step shows its own count ("1 of 9 jobs have one") instead.

## 4. Past decisions this would change, and database changes

**Past decisions:**

| Date | Decision (quoted) | What changes |
|---|---|---|
| 2026-10-30, volunteer jobs (built) | "Pinned bar: Delete job and Add another job, plus 'Next up: Publish your event'" | The bar holds only the save state and Next. Delete job goes to the job's foot, with its confirm in a drawer. Add goes to "+ Add jobs" under the list |
| 2026-11-02, band PR 2 #6 | "Owner: don't wrap; size tabs so the next one peeks in at the edge, a cue to swipe" | Job tabs are replaced by the list, at every width. Already loosened by 2026-12-06 mobile standards #3 |
| 2026-11-08, setup alignment, and `docs/event-setup-pattern.md` rule 4 | "Details, then the event's own step or steps, then Publish" (volunteer events: Details, Jobs and shifts, Publish) | Two optional steps are added (question 2). The pattern itself allows them, but the volunteer steps change |
| Setup pattern rule 11 | "its Next button is lighter until then" | The Next button is always filled. "Not saved yet" and "◆ 3 jobs need a shift" say what's missing (panel F3) |
| Setup pattern rule 10 and 2026-10-30 setup redesign v2 #10 | "Save a draft event to the account as soon as it has a name" | Kept, and finally applied to step 1 (it needs the database change below) |
| 2026-11-20, "Sign-up opens" (owner decision 2, as written in the code) | "A day is set: one button, and the day is the 'later'" | Kept, and extended. Today two buttons sit side by side ("Publish and open sign-up" and "Publish, open sign-up later"). They become one choice, "When you publish" or "On a day you pick", and one button |
| 2026-11-20, Duplicate event #1 | "New event: 'Start from one of your events' for every kind with jobs" | Kept in the same place. It's a one-line link that opens a drawer of your events, instead of a card with a dropdown. "Duplicate event" still opens the Duplicate page, where you pick the new date |

**Database changes it needs** (each as a SQL file you run, with a matching case in `supabase/tests/security_test.sql`):
1. **Drafts with only a name** (panel F7). Today every event must have dates, times, and an address. Those boxes
   become allowed to be empty on a draft, and publishing refuses an event without them. Pages that work out "event
   day" or the 10-day privacy window must skip a draft with no date.
2. **Telling "someone else changed this" apart from a dropped connection** (panel F10). Shifts have no "last changed"
   time today, so a save can't tell that a co-host changed the same shift a moment earlier. This needs one new column
   on shifts.

Everything else needs no database change:
- adding several jobs at once;
- things to bring as their own step (they're already a kind of job);
- changing the job order (the order is already stored);
- the package messages (the database already writes them).

Nothing here shows anyone more than they see today.

---

## Appendix A. The screens

Each screen has its shots at 390 (full page, plus `-first`: what fits on 390 × 844), at 1440, and dark at 390. Some
also have 820 shots, where the drawer turns into a side drawer or the list moves beside the job. Keyboard shots are
**imitated** (390 × 500 with the box focused); a real keyboard needs a real phone (panel F8).

| # | Screen | State | Who |
|---|---|---|---|
| 01 | Step 1 | Brand-new account, first event, nothing typed: "◆ Not saved yet / Add a name to save" | PTO president, first time |
| 02 | Step 1 | "Start from one of your events" drawer: three events, each with what it brings | Returning organizer |
| 03 | Step 1 | Draft saved, place still empty ("◆ Now · Add a place"; "✓ Draft saved / Only your team sees it") | Stopped mid-step |
| 04 | Step 1, keyboard open | Place left empty: "Add the place before you publish. The draft saves without it" stays above the bar | Phone |
| 05 | Jobs and shifts | No jobs yet: one job per line, "8 jobs: Ticket table, Concessions, Face painting, and 5 more", "Add 8 jobs"; bar says "◆ 8 jobs not added" | First event |
| 06 | Jobs and shifts | Part-way draft, All jobs · 9 (at 1440: the list beside the open job) | Coming back days later |
| 07 | Jobs and shifts | Needs work · 3 picked | Phone |
| 08 | A job | Face painting, no shifts yet: "+ Add shifts", More options, Delete job… | Phone |
| 09 | Add shifts drawer | From 8:00 AM until 2:00 PM, 2 hours, 2 per shift: preview of 3 shifts | Add shifts quickly |
| 10 | Add shifts, keyboard open | Volunteers per shift focused at 291–335 px; "Add 3 shifts" at 443–487 px of 500 | Phone |
| 11 | Edit shift drawer | Change time or spots; the shift is marked "Editing" beside a side drawer | Change a shift |
| 12 | Edit shift | Closing with changes: "◆ Save your changes to this shift?" Save shift / Keep editing / Discard changes (F9) | Interrupted |
| 13 | Change order | Arrows in two fixed columns, named "Move Water station earlier"; "Moved Water station to 2 of 9 · Undo" | Reorder |
| 14 | Delete a job | Confirm in a drawer: "Its 2 shifts go too · Nobody has signed up · This can't be undone" | Delete |
| 15 | Things to bring | 4 things, each with −/+ and its name as the label; "Juice boxes" typed, "◆ Not added yet", bar "◆ 1 thing not added" | Add things to bring |
| 16 | Coordinators | Every job with "Add" or "Change"; "1 of 9 jobs have one" with ⓘ | Hand a job off |
| 17 | Coordinator drawer | Pick from the team, or "Someone new" with name and email | Add a Coordinator |
| 18 | Coordinator drawer, keyboard open | Email focused at 326–370 px; "Send invitation" at 443–487 px | Phone |
| 19 | Coordinators | Package doesn't include them (Schedule Command): calm note, still publishable | Package limit |
| 20 | Publish | Blocked: "◆ Add where the event happens. Then a job with a shift." One button: "Add the place" | Blocked step |
| 21 | Publish | Part-way: "◆ 3 jobs won't show on the sign-up page yet", "Add shifts to Face painting", and Publish still works (as today) | Fix from review |
| 22 | Publish | Ready: counts, two-line "When you publish" with ⓘ, Sign-up opens choice, "Publish and open sign-up" | Ready |
| 23 | Publish | Account Host, package limit: the database's own words, "Email us about a plan", "Open Spring Book Fair Night" | Package limit |
| 24 | Publish | Co-host of every event on Free: the database's words, then "Dana Whitfield, your Account Host, can change the plan", "Email Dana Whitfield" with the address shown | Co-host |
| 25 | Right after Publish | "✓ Published. Volunteers can sign up now." Compact card with "Copy sign-up link" | Hand-off to the next piece |
| 26 | Edit shift | Save refused: "▲ Not saved: Maria Lopez changed this shift a moment ago. She made it 3 volunteers. Your changes are kept here." Keep their change / Save mine instead | Two co-hosts |
| 27 | A job, offline | Bar: "Offline / Changes kept here"; the changed shift says "changed here, not saved yet" | Weak signal |
| 28 | Copied draft | Winter Carnival 2027: "Copied from Winter Carnival. Every shift moved to Sat, Dec 4, 2027." Things to bring and Coordinators "Copied: check it"; Raffle table and Photo booth "◆ Add the new date" | Start from one of your events |

Today's pages for comparison: `today-step1-*`, `today-jobs-*`, `today-publish-*`.

## Appendix B. Where each common job starts, and what it opens

| Job | Starts at | Opens |
|---|---|---|
| Start a volunteer event | My events, New event, then Volunteers and sign-ups (the kind picker is shared by every kind and isn't changed here) | Step 1 |
| Start from one of your events | Step 1, "Or start from one of your events ›" (only when there's one to copy) | Drawer with your events; "Duplicate event" opens today's Duplicate page for the new date |
| Add jobs | Jobs and shifts: the empty step's "One job per line" box; later "+ Add jobs" under the list | Jobs added at the end of the list, each "◆ Needs a shift" |
| Add shifts quickly | A job's "+ Add shifts" | Drawer: From, Until, Each shift lasts, Volunteers per shift (−/+), preview, "Add 3 shifts". "Add one shift with its own times instead" for odd ones |
| Change a shift's spots or time | The shift's "Edit" | Drawer: start, end, Volunteers needed (−/+), Duties (optional), Delete this shift… |
| Reorder jobs | "Change order" above the list | Arrows on each row, Undo after each move, "Done" |
| Delete a job | The job's foot, "Delete job…" | Confirm in a drawer |
| Add things to bring | The Things to bring step | Each thing in a list with −/+; "Add a thing to bring" box and Add |
| Add a Coordinator | The Coordinators step's "Add", or "Coordinator: none yet · Add" on a job | Drawer: team members, or Someone new (name, email) |
| Fix a problem from review | Publish's amber box button ("Add the place", "Add shifts to Face painting") | The exact box: Details with Place focused, or the job with Add shifts open |
| Come back to a draft | My events (built and approved: the draft row and "Where you left off") | The first step that needs work; on Jobs and shifts the step bar's "◆ Now · 3 jobs need a shift" also switches the list to Needs work |
| Publish | Publish step | One button; right after, the event page with the compact card |

## Appendix C. Measurements at 390 × 844

| | Today | New |
|---|---|---|
| Step 1: first box (Event name) | 747 px | 290 px |
| Step 1: page length | 2,179 px | 969 px |
| Pinned bar height | 196 px (job, draft) | 65 px, every step |
| Jobs and shifts: page length | 2,175 px (4 jobs) | 1,321 px (9 jobs) |
| Publish: main button | 1,055 px | 645 px (on the first screen) |
| Publish: page length | 2,247 px | 974 px |
| Sideways scrolling | 4 jobs: tabs scroll | none at 390, 820, or 1440 |
| Drawer, keyboard open (390 × 500) | n/a | the focused box and the drawer's main button both in view (screens 10, 18) |

**Explaining text (L35), lines at 390:** step 1: 14 → 1. A job open: 36 → 4. Publish: 32 → 6. On the jobs list, the
only explaining text is the 2-line total; the rest is one row per job. No paragraph is over two lines, except one: the
package limit (screen 23). It keeps the database's decided words, which run 5 lines at 390. Shortening them would
change the words the database and every other page use, so they stay as they are in this round.

## Appendix D. The panel's recommended fixes, as applied

From `docs/design-reviews/2026-12-06-mobile-foundation-mockups.md`:
- **F1:** Needs work lists only what keeps a job off the sign-up page. Every row says why ("◆ Needs a shift", "◆ Add
  the new date"), with one phrase per state. A job with no Coordinator is question 3.
- **F2:** the name moves up (290 px). "← My events" is dropped from step 1, the intro is "Boxes marked * are required",
  and the start-from link sits below the name. The pinned bar is question 1.
- **F3:** the main button is always filled. The picked filter is a quiet tint, not a fill.
- **F7:** a draft from just a name (needs the database change). Times are on the form. The Place error is drawn with
  the keyboard open.
- **F8:** the drawer fits the screen the keyboard leaves. Real-phone checks of screens 10 and 18 before sign-off.
- **F9:** unsaved changes ask in the drawer's foot, with Save, Keep editing, and Discard.
- **F10:** a refused save says why and keeps what was typed (needs the database change). Offline is its own state.
- **Severity 1–2 items that touch setup:**
  - Next asks when a change isn't saved (F14, in the bar);
  - "Duties (optional)" (F18);
  - things to bring under their own heading, with the item name as the stepper's label (F19);
  - "Not saved yet / Add a name to save" and "Draft saved / Only your team sees it" (F21);
  - a chevron on More options and a ▾ on Time zone (F22);
  - a 1 px edge on the dark side drawer (F23);
  - zero jobs and keyboard on Place drawn (F24);
  - "Saved" and "Jobs and shifts" (F25);
  - the address breaks only at "/";
  - one back link per page;
  - a 360 px list column at 1440;
  - "Volunteer event details" as the step 1 title.
- **Left for later pieces:** F4–F6, F11, and F12 (event day), and F13's sign-up-state buttons beyond the moment after
  Publish.

## Appendix E. Self-check (docs/design-lessons.md), and what's still open

- **Passes:**
  - L1/L26: counts come from one data file. The same draft shows 56 spots on the list and the Publish step, and 74
    once ready.
  - L5: "Jobs and shifts", "Saved", "Offline".
  - L6/L27: dark set checked; empty boxes look empty.
  - L7: nothing faded that works.
  - L10/L30: every blocker has one button to its box.
  - L12: 44 px targets, status in words, no sideways scroll.
  - L13: one filled button per screen. The bar's Next is the only one, except Publish and right after Publish.
  - L17: Publish's button is on the first screen.
  - L20: arrows in fixed columns, named.
  - L21: scroll padding keeps a box and its error above the bar (screen 04).
  - L22: nothing red until tried.
  - L24: the step bar is the only tracker. The jobs list tracks jobs, not steps.
  - L29: each list appears once.
  - L35: line counts above.
- **Known gaps carried from today:** the date and time picker buttons are 42 × 42 px (audit 1.9). They show as 42 in
  every measurement here.
- **Wording to settle:** the Coordinators note says "package" (as My team decided), while the publish limit's decided
  words say "plan". One of the two should win everywhere (L5). That's for the build, not a question now.
- **Not drawn this round:** the kind picker (shared by every kind), loading states, and a job's More options page.
  Those come next round, along with whatever the owner changes.

## Owner decisions after round 2 (rows 13–15)
- The Add a job flow is approved as drawn, with "Both days" in the Day choice.
- **Package limit, one wording everywhere** (step 1, the copy drawer, and Publish): "Spring Book Fair Night is using your one published event. Your package publishes one volunteer event at a time." The step 1 and copy-drawer mock-ups still show the longer words; build from this line.
- Notes and links on things to bring can be written by everyone who can already edit the list (hosts, co-hosts, Volunteer Leads, via `can_manage_volunteers`). B13 needs no narrower policy.
