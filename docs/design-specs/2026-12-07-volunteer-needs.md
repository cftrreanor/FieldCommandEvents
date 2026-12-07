# Volunteer event: "What do you need help with?" and the Jobs and Items cards (2026-12-07)

**Status:** Design finished after round 3 (the light check). Ready to build. Read "Round 3" first, then "Round 2". Nothing is built. Owner rows 21, 22, and 24 in
`docs/design-decisions/2026-12-06-volunteer-event.md`. This spec builds on `docs/design-specs/2026-12-06-volunteer-setup.md`
(round 2 and the built part 2), which still holds for everything not named here.

**Mock-ups:** throwaway route `/qa/volunteer-setup?s=n-…` (files `needs.tsx` and `needs-parts.tsx`, plus small changes to
`parts.tsx`, `page.tsx`, and `data.ts`; listed in `.git/info/exclude`, never committed). Screenshots:
`docs/design-reviews/2026-12-07-volunteer-needs-mockups/`, each at 390 full page, `-390-first` (what fits on 390 × 844),
1440, and dark 390 (full and `-first`). The three confirm drawers (14, 16, 17) are shot at the screen size only, as in
earlier rounds.

**Sample data** (made-up people; every number is worked out in `data.ts`, L26):
- **Field Day 2027** (Fri, May 14, 2027, 8:00 AM – 2:00 PM). Draft: 9 jobs, 6 with shifts (17 shifts, 56 spots), 1
  Coordinator (Colin Reyes, Relay races), and Donations: 4 items, 22 needed. Published a week later: 52 of 80 spots
  filled by 41 volunteers; 14 of 22 items signed up to bring by 9 people (named in `FIELD_DAY_ITEM_PEOPLE`).
- **Teacher Appreciation Lunch** (Fri, May 7, 2027, 11:00 AM – 1:00 PM), the items-only event: one list, "Teacher lunch",
  9 items, 25 needed. Published a week later: 17 of 25 signed up to bring by 13 people, 4 items still needed.
- **Winter Carnival 2027**, copied from Winter Carnival (Both).

---

## Round 3 (after the light check and owner rows 29–31): read this first

**This section replaces the Round 2 section and sections 1–8 wherever they disagree.** The light-check report is copied to
`docs/design-reviews/2026-12-07-volunteer-needs-light-check.md`, and owner rows 29–31 are in
`docs/design-decisions/2026-12-06-volunteer-event.md`. Screens keep their numbers. New screens are 29–32. Every screen
was shot again, in the same folder and with the same file names.

### R3-1. The owner's fix (row 31)

"You can't undo this" sits centered under the red button, in normal weight, on 17, 23, 24, and the people-only twin 29,
in light and dark. On phones a red button with this note stacks: red button first (full width, so "Cancel sign-ups and
email 9 people" stays on one line), then the note, then the outline button. From 820 px the buttons sit side by side and
the note is centered under the red one. A confirm without a note (the draft ones, 14 and 16) keeps the two
buttons side by side.

### R3-2. Screens added or redrawn

| # | Screen | What it shows |
|---|---|---|
| 29 `n-change-live-jobs` | The people-only twin: unchecking People on a live event | "Hide jobs and cancel 52 sign-ups?" "41 people signed up for 52 shift spots. Their sign-ups are canceled, and checking People to work jobs and shifts again doesn't restore them." "Each person gets an email naming their shifts. Colin Reyes, Coordinator for Relay races, gets one too and keeps read-only access. The 9 people bringing items aren't emailed." "See the list", "Close shift sign-up instead", "Keep jobs", red "Cancel sign-ups and email 41 people", "You can't undo this" |
| 30 `n-change-live-done` | After confirming the live drawer | The drawer closes, Items to bring is unchecked, and "✓ Item sign-ups canceled. We're emailing 9 people" shows (no Undo). The drawer acts right away, not on Save |
| 31 `n-main-closed` | Items card, item sign-up closed (row 29) | In the card: "◆ Item sign-up is closed. Parents can't pick an item" with **Reopen item sign-up**. There's no separate close switch on the card |
| 32 `n-signup-closed` | Parent page, item sign-up closed | "Item sign-up is closed" / "The organizer isn't taking new items. If you already signed up, you're still on the list". No form and no filled button |
| 24 (redrawn) | The stale list | The new person comes first with a "New" tag (navy chip). Alert: "▲ Someone just signed up. The list below is updated. Check it before you continue" |
| 26 (redrawn) | Print sheet | Columns Item / Bringing / Dropped off. Under each item: "Covered" or "Needs 3 more". One row per person with an empty box, then a blank line with a box for each open spot. Shot in print media, so the Feedback tab and the "Send feedback" line (both `print:hidden`) are gone |
| 13 (redrawn) | Right after publishing, items only | The same Items card as 19, at zero: "9 items · 0 of 25 spots filled" |

### R3-3. Wording changes (all mock-up screens)

- "Tick" becomes "check" everywhere: "Check one or both. You can change this later", "▲ Check at least one to see your
  next step", and "Your other steps show once you check what you need help with". The builder also changes the existing
  `Tick at least one kind of email …` in `src/app/dashboard/notify-actions.ts` (the light check counts two such strings;
  grep the whole `src` folder at build time)
- "canceled", the US spelling, everywhere
- "Hide items and cancel 14 sign-ups?", and "See the list" / "Hide the list"
- Items card and Who's bringing what: "9 items · 17 of 25 spots filled"
- "Show them again" (replacing "Bring them back") on the hidden line (27)
- Draft confirm buttons: "Keep jobs" / "Hide jobs" (14) and "Keep items" / "Hide items" (16)
- "+ Add another group of items" (replacing "+ Add another list"), and the placeholder "Like juice boxes"
- One idea per bullet, with no final period: the draft confirms (14, 16) and When you publish (11). For 14 the bullets
  are "They're hidden, not deleted", "They leave the steps and the sign-up page", "Colin Reyes keeps read-only access as
  Coordinator for Relay races", and "Check People to work jobs and shifts again to show them"
- "Now · Done" (light check, severity 0–1): the builder uses the shared step-bar words from `docs/event-setup-pattern.md`;
  no mock-up change

### R3-4. Build notes (they replace R-B1, R-B3, and R-B4 where they differ)

Each database change is a SQL file the owner runs. The grants go in the same file, with matching cases in
`supabase/tests/security_test.sql`.

| # | Change | Security and behaviour tests |
|---|---|---|
| R3-B1 | **The columns and check.** `events.uses_shifts` and `events.uses_items` (`boolean not null default false`). The "at least one" check applies **only to volunteer events**: `check (event_type <> 'volunteer' or status = 'draft' or uses_shifts or uses_items)` (`event_type` is the existing enum column). **Backfill:** a published volunteer event gets the parts it shows today. One with neither part (no shift jobs and no items) is backfilled as `uses_shifts = true`. Jobs count only when they have a shift. The backfill runs as a report first and changes no published page | A published band contest still saves (the check doesn't touch it). The backfill leaves no published volunteer event with neither part. The report matches the update |
| R3-B2 | **Grants: insert only.** `grant insert (uses_shifts, uses_items) on public.events to authenticated;` with **no update grant**. Every change to an existing event goes through `set_volunteer_needs` (security definer), drafts too, so a second tab or a direct API call can't skip the confirm | A direct `update events set uses_items = false` is refused for a host, both on an event with sign-ups and on a draft. Insert with the values works through `create_volunteer_draft` |
| R3-B3 | **`set_volunteer_needs(p_event uuid, p_shifts boolean, p_items boolean, p_seen_ids uuid[])`.** Hosts and co-hosts only. Steps: (1) `select … for update` on the event row; (2) if the values are unchanged, return and do nothing; (3) "live" means **the event has sign-ups in the part being dropped**, not that it's published. With none, set the values and return (this covers drafts and published events with no sign-ups); (4) `delete from signups where … returning id, email, full_name, item` into a temporary set; (5) compare the returned ids with `p_seen_ids`, and if they differ, **raise** "Someone just signed up. The list below is updated. Check it before you continue" so the whole transaction rolls back (nothing is canceled and nothing is queued), and the page reloads the drawer (24) with the new person first; (6) insert one `signup_change_emails` row per person from that returned set (one `batch` per call), set the values, and commit | A Volunteer Lead, a Coordinator, and a host of another event can't call it. Unchanged values change nothing. A changed id list cancels nothing and queues nothing. Two hosts switching at once: one succeeds, the other sees the stale error or a no-op. Only the dropped part's sign-ups are canceled. Checking again restores the items with no sign-ups |
| R3-B4 | **The public sign-up path** takes `for share` on the event row before inserting, and refuses a part that is hidden (`uses_items = false` / `uses_shifts = false`) or closed (`items_signup_closed` / `shifts_signup_closed`), with "Item sign-up is closed" (or "Shift sign-up is closed") | A sign-up made during a switch is either refused (it waited for the lock and then found the part hidden) or included in the returned set and emailed. It's never canceled silently. A sign-up to a hidden or closed part is refused |
| R3-B5 | **`signup_change_emails`, copying the whole `room_schedule_emails` pattern:** columns as in `supabase/migrations/20270130000000_room_schedule_emails.sql`: `id`, `event_id`, `batch uuid` (one per switch), `kind` (`items_hidden` / `shifts_hidden` / `job_hidden`), `to_email citext`, `greet_name`, `what_changed` (the items or shifts they picked, copied at the time), `status` (`waiting`/`sending`/`sent`/`failed`, default `waiting`), `tries`, `error`, `created_by`, `created_at`, `claimed_at`, `sent_at`, unique `(batch, to_email, kind)`, and the same two indexes. `enable row level security; revoke all … from anon, authenticated; grant all … to service_role;` as rooms does. The sender claims `waiting` rows by setting `sending`, `claimed_at`, and `tries + 1`. The **cron sweep** takes rooms' rule unchanged: retry `failed` rows, `sending` rows claimed more than 10 minutes ago, and `waiting` rows older than 2 minutes, up to rooms' try limit | anon and authenticated can't read or write it. A double tap queues one row per person. A crashed send is retried once by the sweep, not twice |
| R3-B6 | **Quiet daily summary.** The daily "dropped" summary to organizers leaves out sign-ups canceled by `set_volunteer_needs` (it marks them `canceled_reason = 'part_hidden'`). The organizer already chose this, and each person gets their own email | A bulk cancel adds nothing to the next daily summary. A parent's own cancel still shows |
| R3-B7 | **`station_in_use()`**, written inline as a SQL expression (or as an `immutable` SQL function the planner can inline), used **only for public and aggregate reads**: the sign-up page, the org page, the event-page totals, "Needs people", the daily summary, invitations, and reminders. Host edit paths **don't** filter by it, so hosts can still open and edit hidden jobs (and "Show them again" brings them back as they were). A hidden job's Coordinator gets read-only access | One test per public read: anon can't see a hidden station or its shifts. The totals leave hidden ones out. A host can still update a hidden job. The Coordinator can read and can't write |
| R3-B8 | **One `create_volunteer_draft` signature**: drop the old one in the same migration and create the new one with `p_uses_shifts boolean default false, p_uses_items boolean default false`, so PostgREST never sees two overloads | Calling it with the old arguments still works through the defaults. Only one function with that name exists |
| R3-B9 | **Copies carry both boxes and the hidden work.** `copy_group_event_setup` and the copy drawer copy `uses_shifts`, `uses_items`, and every job and item, hidden ones included (they stay hidden in the copy) | A copy of an items-only event is items-only and still has its hidden jobs. A copy never carries sign-ups |
| R3-B10 | **Close and reopen a part:** one host-only security-definer function, `set_part_signup_closed(p_event, p_part text, p_closed boolean)`, sets `items_signup_closed` or `shifts_signup_closed` and emails nobody. It drives "Close item sign-up instead" (17) and "Reopen item sign-up" (31) | A host can close and reopen. A Volunteer Lead and a host of another event can't. Closing keeps the 14 sign-ups and refuses a new one (R3-B4) |
| R3-B11 | **Coordinator email when a job is hidden.** On a live event, each Coordinator of a hidden job gets one row in `signup_change_emails` (kind `job_hidden`): "Relay races is hidden. You can still see it, but you can't change it" | One email per Coordinator. No email when the event has no sign-ups |
| R3-B12 | **Phone optional on items-only events** (row 30): `volunteers.phone` is already nullable. The form drops `required` when the event has no shifts, and reminders skip blank numbers | An items-only sign-up with no phone saves. A shift sign-up without a phone is still refused |

**Renamed:** B4 (publish rules): "no answer" means `not uses_shifts and not uses_items` ("Check what you need help with
before you publish."). "items" means `uses_items and not uses_shifts`, and "people or both" means `uses_shifts`. B6
(emails): the recipients come only from `signup_change_emails`. B7 (steps and counts): `SETUP_STEPS.volunteer` is
filtered by `uses_shifts` / `uses_items`. B8 (event page): the Jobs section shows when `uses_shifts`, Items when
`uses_items`, and the hidden line when a part is off and still has work. B2 is replaced by R3-B1 and R3-B9.

**Extra privacy tests** for "See who's bringing what" (R-B5): a Coordinator of one job can't read the names (they're only
for hosts, co-hosts, and Volunteer Leads), and a host of another event in the same group can't read them either.

---

## Round 2 (after the mock-up panel and owner rows 25–28)

**Round 3 above replaces this where they differ; this replaces sections 1–8.** The panel report is copied to
`docs/design-reviews/2026-12-07-volunteer-needs-mockups.md` and the owner rows to
`docs/design-decisions/2026-12-06-volunteer-event.md` (rows 25–28). Changed screens keep their numbers, new screens start
at 22, and the before-and-after pairs are `r1-vs-r2-01`, `-03`, `-14`, `-17`, `-18`, and `-19` (round 1 on the left).
14, 16, 17, and 23 are also shot at 390 × 1700 (`-390-full`), so the whole drawer and the page behind it show.

### R1. What changed, finding by finding

| Finding (panel report) | What round 2 does | Shot or build note |
|---|---|---|
| Owner row 25: two checkboxes | "What do you need help with? *" holds two checkboxes: **People to work jobs and shifts** ("Volunteers sign up for a time") and **Items to bring** ("People pick something to bring"). Nothing is ticked on a fresh event. The line under the question reads "Tick one or both. You can change this later". The draft saves at name and date, as before | 01, 22 |
| Row 25: at least one to leave Details | Next with no tick shows "▲ Tick at least one to see your next step" in the hint's place (same line, so nothing moves), red borders on both boxes, and focus on the first box | 02; R-B2 |
| Row 25: a copy keeps the copied ticks | "From Winter Carnival. Tick one or both. You can change this later", both ticked | 04 |
| Row 25: the step bar follows the ticks | 3, 4, or 5 steps; a box ticked or unticked updates the bar in place | 03, 05–07, 22 |
| Row 26: live drawer (Sev 3 #2) | Title "Hide items and cancel 14 item sign-ups?". Line "9 people signed up to bring 14 items. Their sign-ups are cancelled, and ticking Items to bring again doesn't restore them." Then "Each person gets an email naming what they picked. The 41 volunteers on shifts aren't emailed." "See who" opens the list in place (name · what they picked). In the same drawer: "Want to keep their sign-ups? Nobody new can pick an item, and nobody is emailed." with **Close item sign-up instead** (or **Close shift sign-up instead**). Pinned: **Keep items** (outline) and red **Cancel sign-ups and email 9 people**, with "You can't undo this" under the red button. No per-person untick | 17, 23, `-full` |
| Row 26 and Sev 3 #4: the list changed | Alert at the top of the same drawer "▲ Someone just signed up. Look at the list again", the list already open, counts and the red button re-worked (10 people, 15 items; Quinn Foster added) | 24; R-B4 |
| Sev 3 #1: radio opens a destructive drawer | Fixed by the checkboxes (consultant's finding, judged): a checkbox changes only on a click, a tap, or Space, never on focus or arrow keys, so tabbing through Details opens nothing. Unticking a box that has jobs or items opens the confirm; the box **stays ticked** until the confirm's own button; Keep, Close, and Escape leave it as it was. The extra "Change" step the consultant drew isn't needed: the checkbox is already one deliberate action on one control | 14, 16, 17; R-B2 |
| Sev 3 #3: emails aren't stored | `signup_change_emails` | R-B4 |
| Sev 3 #5: set-aside parts leak | `station_in_use()` in every read, a security test per public read | R-B3 |
| Sev 3 #6: Remove and Add a note | "Add a note" / "Edit the note" at the left, "Remove" at the right, both navy, 44 px tall. After a remove: "✓ Removed Rolls (dozen) · Undo" where the row was | 09, 28 |
| Row 27 / Sev 2: step order | Details, Jobs and shifts, Coordinators, Items to bring, Publish. Jobs and shifts' Next is "Next: Coordinators" for both shapes | 05, 06 |
| Sev 2: fitting the first screen | The unanswered bar is one line and a sub-line (no strip), and "Or copy one of your events ›" sits at the top, above Event name. At 390 × 844 both boxes end about 690 px down, above the pinned bar (779 px) | 01-first, 22-first |
| Sev 2: choice labels | "Items to bring", "People to work jobs and shifts" | 01 |
| Sev 2: "set aside" | "hidden, not deleted" everywhere: "Hide 9 jobs and 17 shifts?", "They're hidden, not deleted. They leave the steps and the sign-up page", and on 15 "Jobs and shifts hidden. 9 jobs saved, not deleted" | 14, 15, 16, 27 |
| Sev 2: Coordinator line in 14 | Only when a hidden job has one: "Colin Reyes keeps access as Coordinator for Relay races, read-only while it's hidden". One rule: read-only, with "This job is hidden" on their pages | 14; R-B3 |
| Sev 2: radio state, Undo for drafts | Box stays as it was until confirmed. Drafts get the plain confirm (navy button, "Hide …"); 15 shows the result with Undo. Live events have no Undo; the drawer says so | 14, 15, 17 |
| Sev 2: set-aside home | One quiet line where the card would be: "4 items are hidden, not deleted · Bring them back" (or "9 jobs are hidden, not deleted · Bring them back") | 27 |
| Sev 2: item counts | Items card: "9 items · 17 of 25 signed up to bring", tiles "People bringing items" (13) and "Items that still need someone" (4), list "4 items still need someone". One sign-up is one of an item everywhere; 17's "× 2" is gone | 18, 19, 13 |
| Sev 2: card buttons | "Edit jobs and shifts", "Edit items to bring" | 18–20 |
| Sev 2: items on the day | "See who's bringing what" on the Items card opens a page grouped by item, with names, "n of N", "Nobody yet" (◆, warning), "Updated 1:35 PM", "Only the event's team sees these names", and **Print**. The printed sheet says when it was printed, that sign-up is still open so it may change (L28), has a "Here" tick column, and asks to shred it after | 25, 26 |
| Sev 2: Links to share | Rows "Everyone" and "Sign-up page", with "Parents pick a shift or an item" / "Parents pick a shift" / "Parents pick an item to bring". The URL link is now 43 px tall | 18–20 |
| Sev 2: one filled button | 08 and 10: the pinned bar holds the only filled button ("Next: Publish →", "Add an item"); no copy in the card. In dark mode Next is the app's standard filled button (solid light blue with dark text, full contrast), the same as every filled button in dark mode | 08, 10 |
| Sev 2: links in notes | "Recipe (allrecipes.com)": site once, kept on one line | 09, 21 |
| Sev 2: covered items in dark | Item name and "Covered" at full contrast; only the checkbox is dimmed (40%) | 21 dark |
| Sev 2: backfill, races | R-B1, R-B5 | — |
| Sev 1: "Step 1: Details" with no count | "Step 1: Details" and "Your other steps show once you tick what you need help with" | 01, 02 |
| Sev 1: error icon and focus | ▲ and focus on the first box | 02; R-B2 |
| Sev 1: "Needs work" only after a visit | 03 no longer shows "Needs work: Items to bring" for a step not yet opened | r1-vs-r2-03 |
| Sev 1: repeats on 10 and 11 | One status line each; 11's bar says "Draft saved" | 10, 11 |
| Sev 1: "See the public event page" | Done | 11, 13 |
| Sev 1: parent page | No "Sign in", "Cell phone (optional)", "You must be 18 or older to sign up" | 21 |
| Sev 1: email footer | "Keep this link private. Anyone who has it can change your sign-ups." | 12 |
| Sev 1: reserve space | The hint and error share one line with a fixed height; the "See who" list opens inside the scrolling body, so the pinned buttons never move | 02, 23 |
| Sev 1: drawer focus and Escape | The drawer is the shared `Drawer` (a `<dialog>`); Escape already does what Keep does. The build must also put focus on the title when it opens and return it to the checkbox | R-B2 |
| Not in scope: "how many" stepper | Left out (owner row 28) | — |

### R2. Departures from `docs/event-setup-pattern.md` (replaces section 3)

| Pattern rule | What this design does | Why |
|---|---|---|
| 4: "The same shape for every kind" | A volunteer event's steps depend on two checkboxes on Details (3, 4, or 5 steps) | Owner rows 22, 25 |
| 4: step order | Coordinators sits between Jobs and shifts and Items to bring | Owner row 27 |
| 4: "Optional steps are marked Optional" | Items to bring is never marked Optional | It's what the organizer ticked |
| 2: "Ask only what's needed now" | Details asks one more question; needed to leave step 1, not to save | Owner rows 22, 25 |
| 10: "Next up: [step]" | While nothing is ticked, the button says "Next" | The next step isn't known yet |
| Step bar | Before a tick, the bar shows "Step 1: Details" with no count and no strip | Panel Sev 1 |
| 18 and L5: card named like its step | Cards are "Jobs" and "Items"; buttons say "Edit jobs and shifts" / "Edit items to bring" | Owner row 24, panel Sev 2 |
| 18: the card holds the open/closed switch | "Close sign-up" is on the Sign-up page row of Links to share; per-part close ("Close item sign-up") is offered only in the live drawer | One sign-up page covers two cards; owner row 26 |
| Event page shape | No Event day card for an items-only event; a hidden part leaves one quiet line, not a card | No desk check-in for items; panel Sev 2 |
| Live changes | Unticking a part with sign-ups cancels them and emails everyone, with no per-person choice | Owner row 26 |
| New words | "hidden, not deleted" for a part kept but not used; "signed up to bring" for item sign-ups | Grepped: neither is used for anything else |

Each needs logging as an owner decision in `docs/design-decisions/`, and the pattern guide (rule 4, its checklist, and
"Where the pieces live") updated.

### R3. Build notes (replace B1, B3, and B5; the others stand, with "set aside" read as "hidden")

Each is a SQL file the owner runs, with grants in the same file and matching cases in `supabase/tests/security_test.sql`.

| # | Change | Security tests |
|---|---|---|
| R-B1 | **Where the answer lives.** Two columns, `events.uses_shifts boolean not null default false` and `events.uses_items boolean not null default false`. A check allows both false only while `status = 'draft'`. Column grants as the other step-1 columns: `grant insert (uses_shifts, uses_items), update (uses_shifts, uses_items) on public.events to authenticated;`. `create_volunteer_draft` takes both, default false. **Backfill** counts only jobs that have a shift (a job with no shift isn't "people"), runs first as a report (`select` of what each published event would get, for the owner to read), and changes no published page: a published event gets the ticks that show exactly what it shows today | Publishing with neither ticked is refused; a draft can be re-emptied (both false) but a published event can't; a host of another event can't set either; anon can't read a draft's ticks; the backfill report matches the update |
| R-B2 | **Checkbox behaviour.** The box's checked state is the saved value; `onChange` on a box with work behind it opens the confirm instead of changing state (no change on focus). Escape, Close, and Keep leave it; only the confirm's button calls the save. Leaving Details with neither ticked moves focus to the first box and shows the error in the reserved line | (UI, covered by the e2e check) |
| R-B3 | **`station_in_use(station)`**, one stable SQL helper (`signup_kind = 'shifts' and uses_shifts` or `signup_kind = 'items' and uses_items`), used in every read that `signup_kind` reaches today (29 places): setup facts, totals, check-in, roster, "Needs people", the daily summary, copy, invitations, reminders, and the public sign-up page. A hidden job's Coordinator keeps read-only access and sees "This job is hidden" | One per public read: anon can't see a hidden station or its shifts on the sign-up page, org page, or event page; check-in can't check anyone into a hidden shift; the daily summary leaves hidden ones out; a hidden job's Coordinator can read but not write |
| R-B4 | **Changing the ticks: `set_volunteer_needs(p_event, p_shifts boolean, p_items boolean, p_seen_count int)`**, security definer, hosts and co-hosts only. It takes `select … for update` on the event row first. If the ticks are unchanged it returns and does nothing. On a published event, it counts the live sign-ups of the part being dropped; if that differs from `p_seen_count` it raises "Someone just signed up. Look at the list again" and the page reloads the drawer (24). Otherwise, in one transaction: set the ticks, cancel those sign-ups, and insert one row per person into **`signup_change_emails`** (`id`, `event_id`, `email`, `full_name`, `items text[]` copied at the time, `reason`, `status` queued/sent/failed, `created_at`, unique `(event_id, email, reason, change_id)`), built like `room_schedule_emails`, so a crash or double tap can't double-send or skip anyone. The table has RLS on with no policies for `authenticated`/`anon`; `grant select, insert, update on public.signup_change_emails to service_role;`. The sender claims rows (status update with `where status = 'queued'`). Per-part close: `events.items_signup_closed` / `shifts_signup_closed` booleans, set by **Close item sign-up instead** with no emails | A Volunteer Lead or Coordinator can't call it; a host of another event can't; unchanged ticks change nothing; a stale count is refused and nothing is cancelled; two hosts switching at once give one cancel and one email per person; only that part's sign-ups are cancelled; anon/authenticated can't read `signup_change_emails`; ticking again restores the items with no sign-ups; closing item sign-up keeps the 14 sign-ups and refuses a new one |
| R-B5 | **Items card numbers** come from the database (L34): sign-ups (17), needed (25), items still needing someone (4), people bringing items (13, distinct people). "See who's bringing what" is a page for the event's hosts, co-hosts, and Volunteer Leads only, from the same RLS as the roster; Print uses the browser's print with a print style sheet | A Coordinator of one job can't open it; anon can't |

### R4. Measurements at 390 × 844 (round 2)

- 01 unanswered: Event name at 314 px, Date at 400 px, the question at 512 px; both boxes end about 690 px, above the
  pinned bar (top at 779 px). 22 (draft, both ticked, full bar): question at 540 px, boxes end about 715 px.
- 17 live drawer: 546 px tall from 298 px, body 353 px with nothing to scroll; with "See who" open (23) the body
  scrolls inside the drawer and the buttons stay pinned. 24 adds the alert; still pinned.
- No sideways scroll on any screen at 390 or 1440, light or dark; no console errors.
- Touch targets: everything in `main` and the drawers is 44 px or taller, except the three 42 px checkbox labels in
  Details that round 1 had too ("Runs more than one day" and its kin), carried over unchanged.

### R5. Self-check (docs/design-lessons.md), round 2

L1/L26 numbers worked out from `data.ts` (14 sign-ups from 9 people; 17 of 25 from 13); L5 one filled button per
screen (08, 10, 17's red button is the only filled one); L11 emails claimed before sending (R-B4); L13 red only for
taking sign-ups away (17, 23, 24); L22 nothing ticked on a fresh event; L28 the printed list says it may change; L35
the live drawer's main line is three lines at 390.

### R6. Screens changed and new

Changed: 01, 02, 03, 04, 05, 06, 07, 08, 09, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21.
New: 22 `n-details-both` (both ticked), 23 `n-change-live-who` ("See who" open), 24 `n-change-live-stale` (the list
changed), 25 `n-whos-bringing`, 26 `n-whos-print`, 27 `n-main-hidden` (the hidden line), 28 `n-items-removed` (Undo).

---

## 1. Decisions in this design

1. **Where the question sits.** On Details, right under Date and "Runs more than one day" (and the "Or copy one of your
   events" link on a fresh event), above the times. Measured at 390 × 844: Event name at 318 px, Date at 404 px, both in
   the top half (ends at 422), the same as today. The question starts at 564 px.
2. **The default.** A fresh event starts with **nothing picked** (L22: never pick a choice for someone; a suggestion gets
   saved by accident). A copy starts with **the copied event's answer**, and says so: "From Winter Carnival. You can
   change this later". Events made before this change get an answer from what they have (B2).
3. **Saving and moving on.** The draft still saves at name and date (row 6). The answer is needed to leave step 1, not to
   save. Until it's answered, the bar's button says "Next" (the next step isn't known yet). Tapping it with nothing
   picked turns the three choices red with "Pick one to see your next step" under the question, and keeps you on Details.
4. **Which steps show** (one rule, used by the step bar, See all steps, Publish, My events' step count, and the setup
   checklist):

   | Answer | Steps | Count |
   |---|---|---|
   | Not answered yet | Details, Jobs and shifts, Items to bring, Coordinators, Publish | Step 1 of 5 |
   | Both | Details, Jobs and shifts, Items to bring, Coordinators, Publish | of 5 |
   | People to work shifts | Details, Jobs and shifts, Coordinators, Publish | of 4 |
   | Items brought | Details, Items to bring, Publish | of 3 |

   Coordinators run a job, so an items-only event has none.
5. **Items to bring is no longer marked "Optional".** In Both it says "Add an item" (amber ◆) until it has one, like a job
   that needs a shift, and never stops publishing. In Items only it's the step publishing needs. Coordinators stay
   "Optional".
6. **Changing the answer never deletes anything.** Jobs or items that the new answer doesn't use are **set aside**: kept
   exactly as they are, off the steps and off the sign-up page. Switching back brings them back as they were. On a
   draft nobody is told, because nobody has signed up. On a published event, anyone signed up for the part being set
   aside has their sign-up cancelled and is emailed (each one ticked, so the organizer can untick someone they'll tell
   themselves). Adding a part (People only to Both) needs no confirm.
7. **The event page** (once published) shows a **Jobs** card when the event uses jobs and an **Items** card when it uses
   items. The open and close switch for sign-up moves to the sign-up row of Links to share, because one sign-up page
   covers both cards.

## 2. Exact words

### Details (screens 01–04, 15)
- Legend: **What do you need help with? \*** · hint under it: "You can change this later" (a copy: "From Winter Carnival.
  You can change this later")
- Choices (whole rows, 56 px, radio on the left):
  - **People to work shifts** / "Volunteers sign up for jobs and shifts"
  - **Items brought** / "People pick something to bring"
  - **Both** / "Shifts and items, on one sign-up page"
- Error after Next with nothing picked: "Pick one to see your next step" (red, under the legend; the three rows get a red
  edge; focus moves to the first choice). The step bar says "Now · Answer What do you need help with?".
- Bar: fresh "◆ Not saved yet / Add a name and date to save" with **Next →**; saved but unanswered "✓ Draft saved /
  Only your team sees it" with **Next →**; answered "✓ Saved" with **Next: Jobs and shifts →** (People, Both) or
  **Next: Items to bring →** (Items).
- Copied event: the step bar line "Copied from Winter Carnival. Every shift moved to Sat, Dec 4, 2027" (the built-2
  check's fix).

### Step bar and See all steps (05–07)
- Unchanged in shape; only the list of steps changes. "Step 2 of 3: Items to bring · 9 items".
- Items to bring statuses: "Add an item" (◆, empty), "Done" (✓, has one). Publish in Items only, before an item: "Not
  yet".

### Items to bring as step 2, Items only (08, 09)
- Title "Items to bring", line under it "What people bring, like food or supplies" (1 line at 390).
- The list card as built: list name ("Teacher lunch"), "9 items · 25 needed", "Add an item to bring" box with **Add**,
  "From your past events" chips, "▸ Need ideas?", rows "Item / How many needed", each with −/+, "Add a note" or "Edit
  note", and "Remove". Empty list: "No items yet". "+ Add another list" below.
- Bar: "✓ Saved", **Next: Publish →** (an outline while the list is empty, the filled button once it has an item; the
  Add button is the page's own job until then).
- Every "thing" in the built step's words becomes "item" (row 21): "Add an item to bring", "Item", "No items yet",
  "Added Cookies (2 dozen). Set how many you need".

### Publish, Items only (10, 11)
- Blocked: heading "Not ready to publish yet", amber box "◆ Add one item to bring" / "Everything else can wait." with
  **Add an item** (filled, opens step 2 with the Add box focused). Bar: "◆ Not ready to publish yet / Only your team sees
  it" with an outline **Add an item**. When the place or times are missing too, the box names them first, as today:
  "Add where the event happens" / "Then add one item to bring. Everything else can wait."
- Ready: "Ready to publish", "9 items · 25 needed", then "**When you publish,** your sign-up page goes online. Nobody is
  emailed." with ⓘ "About publishing", which opens:
  - "Anyone with the link can see it. It isn't listed anywhere."
  - "Each person who picks an item gets an email with what they're bringing, and a reminder the day before."
  - "You can keep editing everything, and unpublish at any time."
- Sign-up opens: "When you publish" / "People can pick an item right away"; "On a day you pick" / "Until then, people can
  see the items but can't pick one". "Preview the sign-up page". Pinned **Publish and open sign-up** (or **Publish event**
  for a later day).
- Both: Publish's counts line adds items as today ("9 jobs · 22 shifts · 80 spots · 4 items to bring"). With no items
  yet, an amber box like the jobs one: "◆ No items yet" / "Items to bring stays off the sign-up page until it has one. You
  can publish now." with outline **Add an item**. (Not drawn: same shape as built screen 21.)

### The parent's confirmation email, Items only (12)
- Subject "You're signed up: Teacher Appreciation Lunch". Heading "You're signed up for Teacher Appreciation Lunch".
  "Thanks, Jordan. Here's what you're bringing to Cedar Ridge Elementary." The item, day and time, its note (link as
  decided in row 12), and the list's instructions. "We'll send a reminder the day before." Button "View or cancel my
  sign-ups".
- **Fix:** the footer today says "because you signed up to volunteer". For someone who only picked items: "You're
  receiving this because you signed up to bring an item through Field Command Events. This link is just for you; anyone
  you forward it to can view and cancel your sign-ups." (product name from `src/lib/brand.ts`).

### Right after publishing, Items only (13)
- "✓ Published. People can pick an item now" / "Nobody was emailed". The sign-up card as built (Copy sign-up link,
  Share options). Then the **Items** card in its short form: "Items ›", "9 items · 9 still needed", a bar, "0 of 25
  signed up to bring". "Open the event page".
- Both and People only keep the built screen, with the card renamed **Jobs** (and an **Items** card under it for Both:
  "4 items · 4 still needed", "0 of 22 signed up to bring"), replacing the built "N things to bring still needed" line.

### Changing the answer (14–17)
Drafts, on Details (the confirm opens in the drawer; the saved choice stays picked until it's confirmed):
- **Both to Items only, jobs exist (14):** title "Switch to items only?"
  - "Your 9 jobs and 17 shifts are kept, but set aside. They leave the steps and the sign-up page"
  - "Colin Reyes stays the Coordinator for Relay races. Nobody is emailed"
  - "Switch back to Both anytime, and they come back as they are"
  - Buttons: **Keep Both** (outline), **Switch to items only** (filled)
- **Right after (15):** "✓ Switched to items only. 9 jobs set aside · Undo" (Undo switches back), step bar "Step 1 of 3",
  bar **Next: Items to bring →**.
- **Both to People only, items exist (16):** title "Switch to people only?"
  - "Your 4 items (22 needed) are kept, but set aside. Items to bring leaves the steps and the sign-up page"
  - "Nobody is emailed"
  - "Switch back to Both anytime, and they come back as they are"
  - Buttons: **Keep Both**, **Switch to people only**
- No jobs (or no items) to set aside: no confirm; the steps change at once.

Published, with sign-ups, in Event settings, Details (17):
- Title "Switch to people only?"
  - "Items to bring leaves the sign-up page. Your 4 items are set aside"
  - "The 14 item sign-ups from 9 people are cancelled. Switching back doesn't restore them"
  - "The 41 volunteers on shifts aren't emailed"
  - "**Email each of them**" / "Each email names what they picked: “Field Day 2027 doesn't need items anymore. You don't
    need to bring Popsicles (box of 24).”"
  - Nine ticked rows, all on the page (L11), "Jordan Ellis · Popsicles (box of 24) × 2" …
  - Buttons: **Keep Both** (outline), **Switch and email 9 people** (red: it cancels people's sign-ups, L13). The count
    on the button follows the ticks ("Switch and email 8 people"; none ticked: "Switch without emailing").
- Both to Items only on a published event is the same shape: "The 52 shift sign-ups from 41 volunteers are cancelled",
  each volunteer ticked and emailed "Field Day 2027 doesn't need volunteers for shifts anymore. Your Relay races shift
  (8:00 – 10:00 AM) is cancelled.", and each Coordinator of a set-aside job emailed "Relay races is off the sign-up page.
  You're still listed as its Coordinator." Their access doesn't widen or change.
- Nobody else (co-hosts, people on the other part) is emailed.

### The event page (18–20)
- Header as today, with "Sign-up open" beside "Published" (it was only on the card before).
- Links to share, sign-up row: "Volunteers / Sign-up: shifts and items" (Both), "Volunteers / Sign-up: shifts" (People),
  "Items to bring / Sign-up: pick an item to bring" (Items). Copy link · QR code · **Close sign-up** (its confirm as today:
  "Close volunteer sign-up? The sign-up page stops taking new volunteers. Everyone already signed up keeps their spot."; for
  Items only "…stops taking new sign-ups. Everyone already signed up keeps their items.").
- **Jobs** card: "9 jobs · 52 of 80 spots filled", outline **Jobs and shifts** (opens the jobs page), a bar with "65%",
  tiles "Volunteers signed up 41" and "Open spots 28", "Needs people" (the 3 emptiest shifts, "0 / 2"), and "See all 13
  shifts that need people" (opens Jobs and shifts with Needs work picked).
- **Items** card: "4 items · 3 still needed", outline **Items to bring** (opens the items page), a bar "64%", tiles "People
  bringing items 9" and "Signed up to bring 14 of 22", "Still needed" (the 3 emptiest items, "1 / 4"), and "See all 4
  items still needed" when there are more than 3 (Items only: 9 items · 4 still needed, 68%, 13 people, 17 of 25).
- "Still needed" counts items (an item is still needed while fewer have signed up than it needs). Units are "signed up to
  bring", never "still needed", so one word means one thing (L5).
- **Event day** card (volunteer check-in) shows for People and Both only. An items-only event has no desk check-in, so it
  has no Event day card.

### The parent's sign-up page, Items only (21)
- Eyebrow "Sign-up" (not "Volunteer sign-up"), event name, "Fri, May 7, 2027 · 11:00 AM – 1:00 PM · Cedar Ridge
  Elementary".
- "**1. Pick an item to bring**" / "Everyone sees what's still needed". The list's instructions, then each item: checkbox,
  name, "1 of 3 still needed" or "Covered" (a covered item uses the disabled color with the word, never color alone). Notes
  as decided in row 12.
- "**2. Your details**": "Items are brought by adults (18 or older)", Full name, Email ("We'll send the confirmation
  here."), Cell phone (today's privacy line). No "I'm under 18" box: items are picked by adults today.
- **Review and confirm**. One link and one email per person, as in Both.

## 3. Departures from `docs/event-setup-pattern.md` (for the pattern guide)

| Pattern rule | What this design does | Why |
|---|---|---|
| 4: "The same shape for every kind" | A volunteer event's steps depend on an answer on Details (3, 4, or 5 steps) | Owner row 22 |
| 4: "Optional steps are marked Optional" | Items to bring is never marked Optional; in Both it says "Add an item" and still never blocks | It's what the organizer said they need |
| 2: "Ask only what's needed now" | Details asks one more question; it's needed to leave step 1, not to save | Owner row 22; it decides the next step |
| 10: "Next up: [step]" | While unanswered, the button says "Next" with no step name | The next step isn't known yet |
| 18 and L5: "Each area is a card named like its step" | Cards are "Jobs" and "Items"; their buttons keep the step names ("Jobs and shifts", "Items to bring") | Owner row 24 |
| 18: the card holds the open/closed switch | "Close sign-up" moves to the sign-up row of Links to share; "Sign-up open" moves to the header | One sign-up page covers two cards |
| Event page shape | No Event day card for an items-only event | No desk check-in for items |
| New words | "Set aside" for jobs or items kept but not used; "signed up to bring" for units | Grepped: neither is used for anything else |

Each needs logging as an owner decision in `docs/design-decisions/` after the panel, and the pattern guide (rule 4, its
checklist, and "Where the pieces live") updated: `SETUP_STEPS.volunteer` becomes filtered by the event's answer.

## 4. Build notes (database and code)

Each database change is a SQL file the owner runs, with grants in the same file and matching cases in
`supabase/tests/security_test.sql`.

| # | Change | Security tests |
|---|---|---|
| B1 | **Where the answer lives.** `events.volunteer_needs text check (volunteer_needs in ('people', 'items', 'both'))`, empty allowed only while `status = 'draft'`. Column grants as the other step-1 columns have them: `grant insert (volunteer_needs), update (volunteer_needs) on public.events to authenticated;` (`service_role` already has the table). `create_volunteer_draft` takes `p_volunteer_needs default null`. Readable wherever the event row is (no new read policy) | A host saves a draft with no answer; publishing it is refused ("Answer What do you need help with? before you publish."); a value outside the three is refused; a co-host of one event can set it on their draft; anon can't read a draft's answer |
| B2 | **Existing events.** In the same migration: an event with item lists and no shift jobs gets 'items'; shift jobs and no items 'people'; both kinds 'both'; neither 'both'. Copying (`copy_group_event_setup` and the copy drawer) copies the answer | A copy of an items-only event is items-only; the backfill leaves no published event empty |
| B3 | **Set aside is worked out, not stored.** No flag on jobs or items. A station is in use when `signup_kind = 'shifts'` and the answer is people or both, or `signup_kind = 'items'` and the answer is items or both. Every public read (the sign-up page's shift list, `public_item_board()`, the org page's `isItemsOnly`, My events counts, reminders in `src/app/api/cron/daily/route.ts`) skips stations not in use, in the database, not on the page (L4). Switching back shows them again unchanged | Anon reads no shift of a set-aside job and no item of a set-aside list on a published event; the day-before reminder skips a set-aside item; a host still reads and edits set-aside jobs |
| B4 | **Publish rules.** Add a `volunteer_not_ready(event)` check to `events_publish_needs_plan`, after the times and place: no answer → "Answer What do you need help with? before you publish."; 'items' → at least one item on an items list ("Add one item to bring before you publish."); 'people' or 'both' → at least one job with a shift ("Add one job with a shift before you publish."; today this is only on the page, L4). Both never needs an item | Publishing items-only with no item refused with its words; with one item allowed and no shift needed; people-only with no shift refused; both with shifts and no items allowed |
| B5 | **Changing the answer.** A security-definer `set_volunteer_needs(p_event, p_needs, p_notify uuid[])`, for the event's hosts and co-hosts only (as Details is). In one transaction it sets the answer, cancels the sign-ups of the part being set aside (only when published), and claims one email per ticked person (L11: claimed before sending, so two taps don't double up). A trigger refuses any other update of `volunteer_needs` on a published event while the part it sets aside has sign-ups, so a second tab can't skip the confirm. Drafts update directly | A Volunteer Lead or Coordinator can't call it; a host of another event can't; a direct update on a published event with item sign-ups is refused; the function cancels exactly those sign-ups and no shift sign-ups; two calls send one email each; switching back restores the items with no sign-ups |
| B6 | **Emails.** New: the "doesn't need items anymore" and "doesn't need volunteers for shifts anymore" cancellations (words in section 2), and the Coordinator note. Changed: the items-only confirmation footer. Recipients only from B5's list | Covered by B5 |
| B7 | **Steps and counts.** `SETUP_STEPS.volunteer` is filtered by the answer in one helper used by the step bar, `setup-facts.ts`, `setup-checklist.ts`, and My events, so the counts agree (L1). The Coordinators step and the Coordinator drawer aren't reachable on an items-only event (its page says "This event has no jobs, so it has no Coordinators" with **Change what you need help with** to Details, never a dead end, L10) | None (no database change) |
| B8 | **Event page.** `page.tsx`'s volunteers section becomes two sections, `jobs` and `items`, each shown by the answer; totals come from the database (L34), "still needed" counts items with fewer sign-ups than needed; the open/close switch moves to `ShareLinks`' sign-up row | None |
| B9 | **Words.** "Things to bring" becomes "Items to bring" in every place row 21 names, including `SIGNUP_KINDS`, `job-parts.tsx`, `org-page.ts` ("Items to bring", "Pick an item to bring"), `signup-form.tsx`, `more-ways-block.tsx`, `volunteer-totals.ts` ("items to bring covered"), the privacy page line, and `audiences.ts` | None |

Nothing here lets anyone see more than they do today. Set-aside jobs keep their Coordinators, who see only what they saw
before.

## 5. Measurements at 390 × 844

| | Today (built) | New |
|---|---|---|
| Details: Event name / Date | 318 / 404 px | 318 / 404 px (fresh); 342 / 428 px saved (the needs-work line); 388 / 474 px right after a switch (the Done note) |
| Details: the question | n/a | starts at 564 px, three 56 px rows |
| Details page length | not measured | 1,353 px (the question adds its legend, hint, and three rows, about 230 px) |
| Pinned bar | 65 px | 65 px |
| Confirm drawers | n/a | 317 px tall (14, 16); 811 px with nine rows (17), no scrolling inside |
| Publish, Items only, ready | n/a | button pinned (779–844 px) |
| Sideways scrolling | none | none at 390 or 1440 on any screen |
| Tap targets | 44 px except the date and time pickers' 42 px buttons (known gap, audit 1.9) | the same; the share links' address line is 19 px tall, as today's Links to share |

**Explaining text (L35), lines at 390:** Details adds 1 ("You can change this later"). Items to bring: 1. Publish ready: 2
(the ⓘ holds 3 read-once lines). Drafts' confirm drawers: 6 lines in 3 bullets. The published confirm: 6 lines plus the
email's words (2) and the list. Event page cards: none. Sign-up page: 2.

## 6. Self-check (docs/design-lessons.md)

- **L1/L26:** every count comes from `data.ts` (`totals`, `itemFacts`). Field Day live: 52 of 80 spots (row by row from
  `FILLS`), 13 shifts not full, 14 of 22 items from the 9 people listed, 3 items still needed. The lunch: 17 of 25, 4
  still needed, 13 people.
- **L2:** unanswered, tried, answered, copied, empty items step, blocked, ready, just published, live, switch on a draft
  (both directions), just switched, and switch with sign-ups are drawn. Not drawn: the Coordinators page on an
  items-only event (B7's words), Both's Publish with no items (same shape as built 21), and Both to Items only on a
  published event (words in section 2).
- **L3:** the draft saves before the answer; a confirm never drops what was typed in other boxes.
- **L4:** every "can't" here has a database rule in B1–B5 with tests.
- **L5:** "Items to bring" everywhere; "set aside" and "signed up to bring" are new and used for one thing each; "still
  needed" counts items only.
- **L6/L27:** dark set checked; empty boxes read empty; the picked choice is a tint plus ring plus the radio.
- **L8/L11:** each email line is true in today's code or listed in B6; the published confirm lists every recipient, ticked,
  with no scrolling box.
- **L9:** amber only for what needs adding (an item, a shift, the place).
- **L10/L30:** blocked Publish has **Add an item** to the Add box.
- **L13:** one filled button per view; the published switch is red because it cancels sign-ups; draft switches aren't.
- **L22:** nothing picked on a fresh event; red only after Next is tried.
- **L24:** the step bar stays the one tracker.
- **L29:** each list once.
- **L35:** line counts above.

## 7. Wording for the panel to weigh (not owner questions)

- An items-only event's title is still "Volunteer event details" and its badge "Volunteer event". "Event details" may read
  better for a potluck. Kept as is in this round (the kind's name is shared with My events and the website).
- The choice reads "Items brought" (the owner's words) while the step reads "Items to bring".

## 8. Screens

| # | File stem | Screen |
|---|---|---|
| 01 | `01-details-first` | Details, fresh event: the question unanswered |
| 02 | `02-details-tried` | Next tapped with the question unanswered |
| 03 | `03-details-items` | Items brought picked (3 steps) |
| 04 | `04-details-copy` | A copy takes the copied event's answer (Both) |
| 05 | `05-steps-both` | See all steps: Both |
| 06 | `06-steps-people` | See all steps: People only |
| 07 | `07-steps-items` | See all steps: Items only |
| 08 | `08-items-empty` | Items only: Items to bring as step 2, empty |
| 09 | `09-items-filled` | Items only: Items to bring with 9 items |
| 10 | `10-publish-items-blocked` | Items only: Publish, blocked |
| 11 | `11-publish-items-ready` | Items only: Publish, ready, emails opened |
| 12 | `12-email-items` | Items only: the parent's confirmation email |
| 13 | `13-published-items` | Items only: right after publishing |
| 14 | `14-change-items` | Draft: Both to Items only when jobs exist |
| 15 | `15-change-items-done` | Draft: right after switching |
| 16 | `16-change-people` | Draft: Both to People only when items exist |
| 17 | `17-change-live` | Published with sign-ups: Both to People only |
| 18 | `18-main-both` | Event page: Jobs and Items cards |
| 19 | `19-main-items` | Event page: Items only |
| 20 | `20-main-people` | Event page: People only |
| 21 | `21-signup-items` | Parent's sign-up page, items only |

---

## Build checklist (round 3)

1. Migration: R3-B1 columns, the volunteer-only check, and the backfill. Run the report first and get the owner's look
2. Migration: R3-B2 insert-only grants. R3-B8 single `create_volunteer_draft`. R3-B5 `signup_change_emails` with grants
3. Functions: R3-B3 `set_volunteer_needs` (row lock, no-op, `delete … returning`, id compare), R3-B10 close and reopen,
   and the R3-B4 share lock on the public sign-up path
4. R3-B7 `station_in_use()` in public and aggregate reads only. Leave host edit paths unfiltered
5. R3-B6 quiet daily summary, R3-B11 Coordinator email, and the sender plus cron sweep (R3-B5)
6. `supabase/tests/security_test.sql`: every test in R3-B1 to R3-B12, and the two extra privacy tests
7. UI: Details checkboxes (R-B2), step bar filtering (B7), the live drawer with the note centered under the red button
   (R3-1), the after-confirm status (30), the closed states (31, 32), the Items card wording (R3-3), Who's bringing what
   and print (25, 26), and the hidden line (27)
8. Words: grep for "tick", "cancelled", "Things to bring", "signed up to bring", and "Bring them back" across `src`. Check
   everything against `docs/brand-voice.md`
9. Copy (R3-B9) and phone optional (R3-B12)
10. Update `docs/PROJECT-CONTEXT.md` (the feature line and Recent changes) and the pattern guide (R2 departures)
11. Run `npm run lint && npm run typecheck && npm run build && npm run test:db`, and take screenshots for the design review before the PR
