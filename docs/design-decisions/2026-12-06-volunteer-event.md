# Volunteer event redesign (phone first): owner decisions

- **Date:** 2026-12-06

| # | Question | Recommendation | Owner decision |
|---|----------|----------------|----------------|
| 1 | Redesign the whole volunteer event (setup, after publishing, event day, the volunteer's side) at once or in pieces? | In pieces, each through Design → Build → Launch; the designer folds in the 2026-12-06 shared phone patterns panel's recommended fixes as the starting point | All of it, in pieces. Start with event setup |

## Setup, round 1 (mock-ups `docs/design-reviews/2026-12-06-volunteer-setup-mockups/`, spec `docs/design-specs/2026-12-06-volunteer-setup.md`)

| # | Question | Designer's recommendation | Owner decision |
|---|----------|---------------------------|----------------|
| 2 | Does a short pinned bottom bar with the one filled "Next" button count as the main action being within reach (shared phone patterns finding F2)? | Yes: the first box sits in the top half, and the pinned Next stays in thumb reach and above the keyboard | Yes |
| 3 | Five volunteer steps (Details · Jobs and shifts · Things to bring · Coordinators · Publish) instead of three | Yes: each fits a short burst; the optional steps never block. A departure from setup pattern rule 4 and the 2026-11-08 setup alignment, for volunteer events | Yes |
| 4 | In a draft, does a job with no Coordinator count as Needs work (finding F1)? | No: Coordinators are optional; the Coordinators step shows its own count ("1 of 9 jobs have one") | No |
| 5 | Every other change in round 1, including the two database changes (a draft can be saved without dates, times, or address; shifts record when they were last changed) | As drawn | Agreed |

## Setup panel check (docs/design-reviews/2026-12-06-volunteer-setup-mockups.md)

| # | Question | Recommendation | Owner decision |
|---|----------|----------------|----------------|
| 6 | Undated drafts aren't possible today (shifts are real dates; about a week of risky change) | A draft saves once it has a name and a date; times and place can wait. Replaces "without dates" in row 5; the shift-change record (row 5) stays | Yes |
| 7 | Jobs or things typed but not added when Next is tapped | Next adds them and shows "Added 8 jobs · Undo"; while text waits, the Add button is the filled one | Yes |
| 8 | "Plan" or "package" | "Package" everywhere, app and database messages, matching the Free limits decisions; recorded in docs/brand-voice.md (with "spots" and "copy") | Yes |
| 9 | Every other finding (severity 1–3), including plan limits on step 1 and in the copy drawer, honest email lines from data, honest offline words, shift versions, the new add-shifts, reorder, and bulk-jobs actions, Save with the email count on a published event, one rule for Next, a pinned Publish button | Fix all as the report recommends | Yes |

## During round 2 (same day)

| # | Question | Recommendation | Owner decision |
|---|----------|----------------|----------------|
| 10 | Organizers often don't know what a job needs, so the one-line job box doesn't help them | A guided flow that makes a job and its shifts together, inside the drawer, one question per screen: the job (with suggestions), when help is needed, how to split it into shifts (live preview), and volunteers per shift (default 2), then a review with "Save job" and "Save and add another job". Each screen has a "Not sure?" default. Pasting a list of job names stays as a secondary shortcut | Owner asked for it; mock-ups in round 2 |
| 11 | Ready-made suggestions (common jobs, common things to bring) | Owner: don't tell people how to run their event; pre-baked suggestions can throw off someone's mental model. Only in a separate "Need ideas?" section that people can hide; it starts closed and stays hidden once hidden (on that device). The person's own past jobs and things are their words, so they may show as before. "Not sure? We'll start you with Setup crew" goes; number defaults (shift length, volunteers per shift) stay as hints, not picked for them | Owner decision; drawn in round 2 follow-up |
| 12 | A host puts a link (say, a casserole recipe) in a thing's note or a list's instructions | Make https links tappable there and in the confirmation email: the site's name shows beside the link ("(allrecipes.com)"), it opens in a new tab, marked nofollow/ugc for search engines; anything that isn't https stays plain text; only hosts and co-hosts can write them, with a length limit | Yes, in this round |

## After round 2 (same day)

| # | Question | Recommendation | Owner decision |
|---|----------|----------------|----------------|
| 13 | Approve the guided Add a job flow as drawn (row 10, with row 11's hidden ideas), including "Both days" in the Day choice for two-day events | Yes | Yes |
| 14 | The package limit was worded two ways (step 1 and the copy drawer vs Publish) | One wording everywhere, Publish's: "Spring Book Fair Night is using your one published event. Your package publishes one volunteer event at a time." Step 1 and the copy drawer mock-ups still show the longer words; the build uses this one | Yes |
| 15 | Who can write notes and links on things to bring (row 12 said hosts and co-hosts) | Everyone who can already edit the list: hosts, co-hosts, and Volunteer Leads (`can_manage_volunteers`); no narrower check | Yes |
| 16 | Approve the volunteer setup design and move to Build | Yes, in two parts: steps 1–2 with the Add a job flow, then things to bring, Coordinators, and Publish; each gets the built-page check and screenshots before a PR | Yes |

## Built-page check, part 1 (docs/design-reviews/2026-12-06-volunteer-setup-built-1.md; 2026-12-07)

| # | Question | Recommendation | Owner decision |
|---|----------|----------------|----------------|
| 17 | Step 3 is today's Publish page for now, and it contradicts itself (severity 3) | Fix every finding from the check now, build part 2 (Things to bring, Coordinators, the new Publish), and send both parts out in one PR, so nobody sees the in-between Publish page | Yes |
| 18 | Package-limit wording (replaces row 14): reviewers found the short line lost when the limit lifts and what to do | "Spring Book Fair Night is using your one published event until Mar 13. To publish both, change your package." with "change your package" as a link (for a co-host, the Account Host variant from the spec) | Yes |
| 19 | The job page's back link reads "← Needs work", which looks like a warning | Owner: "← All jobs", always, back to the full list ("Next job that needs work" covers working through the filter) | "All jobs" |
| 20 | Every other finding (severity 1–2) from the check | Fix all as the report recommends | Yes |
| 21 | A better name for "Things to bring" (food, supplies, donated goods, and things lent) | "Items to bring": plain, pairs with "Jobs and shifts", covers lent things, and avoids "donation" sounding like money | "Items to bring" |
| 22 | Should jobs and items be separate flows? | One event, but ask on Details: "What do you need help with?" People to work shifts, Items brought, or Both. The step bar shows only the steps that fit (items only: Details, Items to bring, Publish). Parents still get one link and one email. Mock it up and review it before building, and ship it in this release. This departs from docs/event-setup-pattern.md, which is updated to match | "Yes, add the up-front question in the event details setup page" |
| 23 | The built-page check for part 2 (report: docs/design-reviews/2026-12-06-volunteer-setup-built-2.md) found 4 blocking problems and many smaller ones | Fix everything as the report recommends, with the new name, then a short re-check, then one PR. Owner approved the plan that listed these steps when answering rows 21–22 | Yes (with rows 21–22) |
| 24 | What the event's main page shows for a volunteer event | Owner: two cards, one for "Jobs" and one for "Items", each showing only when the event uses it (per row 22) | "On the event main page there would be two cards - one for jobs and one for items" |
| 25 | How a fresh event starts "What do you need help with?" (mock-up panel, docs/design-reviews/2026-12-07-volunteer-needs-mockups.md) | Nothing picked, with three single-choice answers | Owner: nothing picked, but as **two checkboxes** instead of a single choice ("Get the job done with two selectors rather than one"): People to work jobs and shifts, and Items to bring. At least one is needed to move on, and both can be changed later |
| 26 | A published event drops a part people signed up for | Cancel those sign-ups and email every one of them, with no silent untick, a stored email list, a stale-list check, and "Close item sign-up instead" offered in the same drawer | Yes |
| 27 | Step order | Details, Jobs and shifts, Coordinators, Items to bring, Publish (Coordinators run jobs) | Yes |
| 28 | Every other finding from the mock-up panel | Fix all as the report recommends, redraw, short check, then build into the same release | Yes |
| 29 | Close item (or shift) sign-up on the Items card too? (light check, docs/design-reviews/2026-12-07-volunteer-needs-light-check.md) | No separate switch for now. Once a part is closed, its card says so and offers "Reopen item sign-up" | Yes |
| 30 | Cell phone for parents on items-only events | Optional, with "Cell phone (optional)". Events with shifts keep asking for it | Yes |
| 31 | Every finding from the light check, then build | Fix all, the designer finishes the spec, and the builder builds after the current fixes | Yes. Owner adds: "You can't undo this" goes centered under the red button, in normal weight, not bold |
| 32 | Who the people signing up are called in volunteer events | Owner: "volunteers", never "parents", in every word people see for this event type (for example "Volunteers pick a shift or an item", "Volunteers can't pick an item") | "Instead of using nouns like parents say volunteers in this event type" |

## Build departures: "What do you need help with?" and the Jobs and Items cards (spec `docs/design-specs/2026-12-07-volunteer-needs.md`)

The pattern departures in the spec's R2 table are logged here as decided by rows 22 and 24–27, and are now in
`docs/event-setup-pattern.md` (rules 4, 18, and 21, "Where the pieces live", and the checklist). The builder's own
departures are listed after them for the owner to confirm.

| # | Question | Recommendation | Owner decision |
|---|----------|----------------|----------------|
| 33 | Pattern rule 4 ("the same shape for every kind", "Optional steps are marked Optional", step order) | A volunteer event shows 3, 4, or 5 steps by its two checkboxes, Coordinators after Jobs and shifts, and Items to bring never marked Optional | Yes (rows 22, 25, 27) |
| 34 | Pattern rules 2 and 10 (ask only what's needed; "Next up: [step]") | Details asks one more question, needed to leave step 1, not to save; while nothing is checked, the button says "Next" and the bar "Step 1: Details" with no count | Yes (rows 22, 25) |
| 35 | Pattern rule 18 (cards named like their step, holding the open/closed switch) and the event page's shape | Cards "Jobs" and "Items", buttons "Edit jobs and shifts" and "Edit items to bring", "Close sign-up" on the Sign-up page row of Links to share, a hidden part as one quiet line, and no Event day card for an items-only event | Yes (rows 24, 26, 29) |
| 36 | Pattern rule 21 (changes that affect people are explicit) | Unchecking a part with sign-ups cancels them all and emails everyone, with no per-person choice; the drawer acts right away, not on Save | Yes (row 26) |
| 37 | Builder: "insert only" for the two columns (R3-B2) | The table-level update grant on events can't be narrowed per column, so a trigger refuses any change to them except through `set_volunteer_needs` (and copies), with the same tests | Yes (owner, with rows 44–45) |
| 38 | Builder: publish rule for People or Both (B4's "Add one job with a shift") | Stays a check on the Publish page, as before, not a new database rule: the existing tests expect the package check to answer first, and the page already blocks it | Yes (owner, with rows 44–45) |
| 39 | Builder: phone for a shift sign-up (R3-B12) | Required by the sign-up form and its server action when the sign-up has a shift or adds someone; the database no longer requires it, so an items-only sign-up with no phone saves | Yes (owner, with rows 44–45) |
| 40 | Builder: the emails' sweep (R3-B5) | The app's cron runs once a day, so the sweep is daily (rooms have no sweep to copy); each email is tried up to 3 times | Yes (owner, with rows 44–45) |
| 41 | Builder: words the spec didn't give | Items draft Undo note "Items to bring hidden. 4 items saved, not deleted"; after "Close item sign-up instead", "Item sign-up closed. Everyone keeps their sign-up, and nobody was emailed"; the sign-up page's shift twin "Shift sign-up is closed" / "The organizer isn't taking new shift sign-ups. If you already signed up, you're still on the list"; Publish with nothing checked "Check what you need help with" / "It's on Details. Then this page names what's next." with "Go to Details" | Yes (owner, with rows 44–45) |
| 42 | Builder: where the boxes sit in Event settings | In the When section of Event settings, Details, under the dates. They save on their own (the drawer acts right away), never with the form's Save | Yes (owner, with rows 44–45) |
| 43 | The public item list's "Coming: Riley, Jordan" | Owner: the wording is wrong; they're bringing something, not coming. Use "Bringing: Riley, Jordan" (names kept, still hidden for volunteers under 18) | "I don't like the coming for people that have signed up, it's more that they are bringing something" |
| 44 | Unchecking jobs while a published event is underway (built check, docs/design-reviews/2026-12-07-volunteer-needs-built.md) | Cancel and email only shifts that haven't started and aren't checked in; past shifts and check-ins stay on the record, and the confirm says how many | Yes |
| 45 | Every other finding from the built check, then a short re-check, then ask about GitHub | Fix all as the report recommends (including naming volunteers with no email on the confirm) | Yes |
| 46 | Shared changes that reach other kinds of events ("Copy event" wording, "check" not "tick", Event settings labels, shared step bar, bottom bar, and drawer polish) | Keep this release volunteer-only: gate or undo anything other kinds would see, and list the rest in docs/ROADMAP.md (Later) for when those kinds are redesigned | Owner: "Let's just stick with the volunteer event for now, and log other things as something to do when we get to those event types" |

## Built-check fixes: the builder's choices (rows 47–52, for rows 43–45, `docs/design-reviews/2026-12-07-volunteer-needs-built.md`)

The fixes follow the report's words. Where the report left a choice, the builder's pick is below for the owner to
confirm.

| # | Question | Recommendation | Owner decision |
|---|----------|----------------|----------------|
| 47 | "Restore the date-change email note" | The earlier wording wasn't in the history, so the note when shifts move with the dates now ends "People already signed up get an email about the change." | Owner: "Approve all six" (2026-12-07) |
| 48 | "Nobody is emailed" on a copy's Publish | Says "Nobody is emailed." only when no Coordinator is checked; otherwise "Nobody is emailed but the Coordinators you check." so it stays true | Owner: "Approve all six" (2026-12-07) |
| 49 | Which shifts "already happened" (row 44) | A shift that has started stays, and so does anyone checked in early for a later one. The confirm counts both as "N shifts already happened and stay on the record" | Owner: "Approve all six" (2026-12-07) |
| 50 | The event page when every part in use is closed | Instead of "Sign up to bring an item", a quiet card "Item sign-up is closed" (or "Volunteer sign-up is closed") with "See the items to bring", like the sign-up page | Owner: "Approve all six" (2026-12-07) |
| 51 | Where the emails send from (Engineer, severity 2) | From Event settings' own action, which now runs for up to 300 seconds and claims 50 at a time until the batch is done; the daily sweep picks up anything left | Owner: "Approve all six" (2026-12-07) |
| 52 | Coordinator emails naming several jobs | "Relay races and Sack race" (with the Oxford comma for three or more), not the stored "Relay races, Sack race" | Owner: "Approve all six" (2026-12-07) |
| 53 | Re-check findings (no-email names vanish after confirm, severity 3, and 13 smaller) | Fix all before pictures | Owner: "Fix all of it" (2026-12-07) |

### Decision 46: what the builder gated or undid

Checked against `origin/main` with `git diff`, and by comparing a band contest, a fair, and a group event page by page
on both builds (390 wide; the text matched apart from the port, and the band contest's setup page and Event settings
matched to the pixel: `docs/design-reviews/2026-12-07-volunteer-needs-built-2/band-*`).

- **Gated to volunteer events** (other kinds get main's words or layout): "Copy event" / "Copied" (Duplicate event,
  Duplicated); "check" / "Check" (tick); "Emails and reminders" (Email settings); "Runs more than one day", "First day",
  "Last day", and the description hint on Event settings; the sign-up time box next to the opening day; "Items to bring"
  on job pages, totals, and the org page ("Things to bring" for band contests, group events, and fairs); the sign-up
  form's new words and layout; the dashboard's "Sign-up opens" day format; a copy's publish window counting today; the
  Copied: check line; the US "Canceling" on copied Coordinators.
- **Gated by drawing main's version**: the step bar. Volunteer events get the redesigned bar; every other kind draws
  `src/components/setup-steps-main.tsx`, main's file as it was.
- **Undone** (back to main's file): the Account admin page, band withdraw, conference actions, forms and summary,
  delete event, pilot form, school administrators, parent-teacher conferences, `src/lib/conferences.ts`, and the
  "Duplicating" line on the student data privacy page. The privacy page keeps "Items to bring", since it describes the
  volunteer item list.
- **Left as is**: links in emails for job instructions and item notes (main links nothing), and changes only volunteer
  events reach (their own pages, drawers, and pinned bar).
- **Copy feedback** (2026-12-08): "when someone clicks 'copy' or 'copy link' give them feedback that something is
  copied - build that in the volunteer fix PR."

## Volunteer fixes mock-ups, owner answers (2026-12-08)
Spec: docs/design-specs/2026-12-08-volunteer-fixes.md.

| # | Question | Recommended | Owner |
|---|----------|-------------|-------|
| VF1 | Renaming an item volunteers already signed up to bring: are they told? | Offer an unchecked "Email them the new name" | Never email. The new name just shows on their page and reminders |
| VF2 | Fixing a Coordinator's mistyped email: the link sent to the wrong address | Stops working; a fresh invitation goes to the right address; no Edit after accepting | As recommended |
| VF3 | After "Save and add another job": "✓ Saved …" with Open it and Undo (Undo until someone signs up) | As drawn | As drawn |
| VF4 | The new "✓ Copied" copy button in other event kinds too? | Everywhere | Volunteer events only for now; log it for when the next event type or function gets its turn |
| VF5 | Scope after the mock-up panel: keep it simple? | Edit for item and job names, plus copy feedback; the extras wait | Simple: Edit for names, plus copy. Asked "Why can't we just have an 'edit' button that allows them to re-type the job or item name?" |
| VF6 | The button's word | "Edit" | Edit |

Dropped for now (to docs/ROADMAP.md): fixing a Coordinator's mistyped email, Undo after "Save and add another job",
the pasted-names preview, and duties on shift rows and when adding shifts. The panel's severity 3 findings S1, S4, S5,
and S7 were about these and go with them. S2 (copy for screen readers), S3 (a database rule for renaming an item), and
S6 (one rule for an open box on every way out) stay, fixed as the panel suggested; the owner was told 2026-12-08.

## Builder choices, volunteer fixes (2026-12-08)
Built from docs/design-specs/2026-12-08-volunteer-fixes.md with light check C1–C10. Screenshots:
docs/design-reviews/2026-12-08-volunteer-fixes-built/.

| # | Choice | Why | Owner |
|---|--------|-----|-------|
| VB1 | "Edit" sits just right of the name, top-aligned, 8 px from "Edit note" below it; a long name wraps beside it | One place on every row (C7), and the name never pushes Edit off a phone | Changed (owner, 2026-12-08): when the name and Edit don't fit on one line, Edit drops under the name, as drawn |
| VB2 | On a published event, the bar's second line reads "Going back asks first" while a name is open | The spec's "Next saves it" isn't true there: leaving asks "Save the new name?" | Yes (owner, 2026-12-08) |
| VB3 | The bar says "Item name not saved" (or "Job name not saved"), not "1 change not saved" | Says which box, matching the mock-ups | Yes (owner, 2026-12-08) |
| VB4 | A job can't be renamed to another job's name in the same event; an item list's name doesn't count | Item lists live in the same table as jobs but are a different thing to people | Yes (owner, 2026-12-08) |
| VB5 | Job names can be up to 120 characters when added but 80 when renamed | 80 is the box's limit in the spec; older names stay as they are until edited | Changed (owner, 2026-12-08): renaming allows 120 characters, the same as adding |
| VB6 | The "What they do" drawer now holds the duties only, titled "What Ticket table volunteers do" | The name has its own Edit now, so two places to rename would be one too many | Yes (owner, 2026-12-08) |
| VB7 | The parent's copy button on the volunteer sign-up page says "Link copied", then "Send it to your parent or guardian." shows under it | The next step appears once it applies | Yes (owner, 2026-12-08) |
| VB8 | The phone's Back button on Items to bring (a real page change) can't be held to ask first; closing the tab still asks | Browsers don't allow holding it there; on a job page it's held | Changed (owner, 2026-12-08): the phone's Back on Items to bring saves or asks, the same as the job page |
| VB9 | Opening a drawer (a note, duties) while a name is open isn't treated as leaving | The name box stays open behind it and nothing is lost | Yes (owner, 2026-12-08) |
| VB10 | The older all-items editor and the older station editor rename through the same database rule for volunteer events | One rule for renaming, whichever page it's done from | Yes (owner, 2026-12-08) |
| VB11 | The keyboard mock-up page (git-ignored) was moved out of the project, not deleted, because it broke lint | The brief allowed removing it; moving keeps a copy | Yes (owner, 2026-12-08) |
| VF7 | Fix the built-page check findings B1–B16 (docs/design-reviews/2026-12-08-volunteer-fixes-built.md), then a quick look | Fix all | Fix all |

### Builder choices while fixing B1–B16 (2026-12-08)

| # | Choice | Why | Owner |
|---|--------|-----|-------|
| VB12 | The "For spelling fixes. For a different item, add a new one" line is dropped, not put behind an ⓘ. A live item's box says "The 3 signed up see the new name. Nobody is emailed", then "4 needed · 3 signed up" | Two lines (L37); an ⓘ would add a third tap target for a line people rarely need | Yes (owner, 2026-12-08) |
| VB13 | Edit drops under the name when both don't fit on a line on the job page's heading too, not only on Items to bring | The same rule in both places (VB1 as changed) | Yes (owner, 2026-12-08) |
| VB14 | Renaming something another organizer removed a moment before says "Couldn't save: this item was just removed / Reload the page" | Plainer than "no permission", which isn't what happened | Yes (owner, 2026-12-08) |
| VB15 | The step bar marks the step you're on with ◆ in amber whenever something on it isn't saved (volunteer events' step bar only) | Items and Jobs looked different only because Jobs also needed work (B16) | Yes (owner, 2026-12-08) |
| VB16 | Back is held with one extra history entry while a name is open on Items to bring; once the name closes, the next Back steps over it. Leaving by Next takes its place | One Back is still one step; nothing needs the browser to allow more | Yes (owner, 2026-12-08) |
| VB17 | While a name is open, the page gets the keyboard's height of room under it, so the last row of a long list can rise above an iPhone keyboard | Without it the end of the page can't scroll clear of the keyboard (B1) | Yes (owner, 2026-12-08) |
| VB18 | When an older editor saved the new name but not the rest, its error starts "The new name is saved. The rest wasn't:" | Says what happened, so a retry isn't a surprise (B9) | Yes (owner, 2026-12-08) |
| VB19 | A blocked Next shows the name's error again (said again, box focused and scrolled clear); the bar gets no extra flash | The box is where the fix is; one sign is enough (B16) | Yes (owner, 2026-12-08) |
| VB20 | In Links to share on a volunteer event, Copy link, QR code, and Close sign-up go under the link when they don't fit beside it, at every width | The link stays readable at 1440 (B16); other kinds keep one line | Yes (owner, 2026-12-08) |
| VB21 | Jobs with pasted names waiting and a job name open: the bar says "2 jobs not added · Job name not saved" and "Next saves the name and adds them" | Says both things Next does (B3) | Yes (owner, 2026-12-08) |

### Builder choices while fixing the re-check, R1–R8 (2026-12-08)

| # | Choice | Why | Owner |
|---|--------|-----|-------|
| VB22 | The Publish card, the volunteering page, and the Published screen keep "Copy sign-up link" as their words; only the two Links to share rows say "Copy link" | Those places have no row heading saying which link it is | Yes (owner, 2026-12-08) |
| VB23 | Something that isn't there (removed earlier or meanwhile) says "It was removed a moment ago. Reload the page" even when it was removed long ago | One message for both; the reload shows what's there now | Yes (owner, 2026-12-08) |
| VB24 | A second Back while "Save the new name?" shows keeps the question up and is otherwise ignored | The person is already being asked; going back twice would skip a page | Yes (owner, 2026-12-08) |
| VB25 | When "Save the new name?" appears with its box scrolled away, the page centers the question; the box's label can sit above the top edge | The question and its three choices are what needs answering | Yes (owner, 2026-12-08) |

### A job's More options, phone first (owner, 2026-12-08)

The owner reported that a volunteer job's "More options" opened the old job page, not built for phones. Mock-ups round 1:
docs/design-reviews/2026-12-08-more-options-mockups/, spec docs/design-specs/2026-12-08-volunteer-more-options.md.

| # | Question | Decision | Owner |
|---|----------|----------|-------|
| MO1 | Where instructions for volunteers are typed | Job page only: one box, "What they do", several lines, help "What to do, wear, and bring". Not on More options | Yes (owner, 2026-12-08) |
| MO2 | Where volunteers see "Where volunteers report" | Everywhere, one rule: the sign-up page, the confirmation email, and My sign-ups | Yes (owner, 2026-12-08) |
| MO3 | What only the old page has for volunteer events (Items to bring lists' settings, a job's Who's signed up, the daily summary setting, Import volunteers) | Move them all now, in this piece of work, so a volunteer event no longer needs the old page | Yes (owner, 2026-12-08) |
| MO4 | Saving on More options | As drawn: saves as you go before publishing; once published, "Save changes" appears after a change (as Edit shift). The bar's button says "Back to Face painting", not "Next up" (a logged departure from the setup pattern) | Yes (owner, 2026-12-08) |

Round 2 questions (mock-ups 24–48):

| # | Question | Decision | Owner |
|---|----------|----------|-------|
| N1 | "What they do" on the sign-up page for shift jobs (today only items lists show it) | Show it for shift jobs too | Yes (owner, 2026-12-08) |
| N2 | Coordinators for Items to bring lists (only the old page offered them) | Stop offering them; any existing ones show with Remove | Yes (owner, 2026-12-08) |
| N3 | Home of your own daily summary switch | "Emails to you" on the event's main page, for every organizer of the event; hosts still choose who gets it in Event settings | Yes (owner, 2026-12-08, after asking what it meant) |
| N4 | Where Import volunteers is reached | From Jobs and shifts | Yes (owner, 2026-12-08) |
| N5 | Adults only and adults needed on Items to bring lists | Drop them for lists. They never applied to items (teens 13–17 can sign up to bring; an adult signs up anyone under 13), so nothing changes for families | Yes (owner, 2026-12-08, after asking how a minor signing up would work) |
| N6 | Who's signed up, long shifts | 8 people per shift, then "Show all" | Yes (owner, 2026-12-08) |

Mock-up panel (docs/design-reviews/2026-12-08-more-options-mockups.md):

| # | Question | Decision | Owner |
|---|----------|----------|-------|
| N5 (changed) | Adults only on Items to bring lists, after the correction that the sign-up page does enforce it (S8) | Keep it, working properly: "Adults only (18+)" in the list's Details drawer, shown on the list on the sign-up page, and enforced by the database too. Replaces N5 above, which was answered on Claude's wrong explanation. Adults needed per shift stays dropped for lists | Yes (owner, 2026-12-08) |
| P1 | Telling volunteers about a change after they signed up (S2): place, drop-off spot, or instructions | Offer "Email the 6 volunteers about this change", checked by default; unchecked saves without emailing. Name fixes still never email (VF1) | Yes (owner, 2026-12-08) |
| P2 | Phone numbers for someone under 18 on Who's signed up (S9) | Show the adult who signed them up ("Call Grace Lin"), never the teen's own number. Who sees numbers and when stays as today (Hosts and Volunteer Leads any day, Coordinators on event day), and the help line says so | Yes (owner, 2026-12-08) |
| P3 | Old "report to" places from before the redesign (S7) | An organizer checks first: an old place shows to volunteers only once saved on the new More options page; until then More options shows it with "Check this place". Count them during the build | Yes (owner, 2026-12-08) |
| P4 | Event day on Who's signed up (S6) | Who's signed up first on event day, with a Check in button on each row now (not left to the event-day piece) | Yes (owner, 2026-12-08) |
| P5 | Undo an import (S5) | Later (roadmap); this piece checks age rules, lists skipped rows with a download, sends no emails before publishing, and reaches import after publishing | Yes (owner, 2026-12-08) |
| P6 | Everything else the panel raised (S1, S3, S4, S5's rest, S10, S11, and the severity 2 and below) | Fix as the panel suggested, redraw, then a quick check by the consultant. UI's −/+ steppers not taken (NumberInput rule) | Yes (owner, 2026-12-08) |

Round 3 questions (mock-ups 49–61, commit d6a4d1d4):

| # | Question | Decision | Owner |
|---|----------|----------|-------|
| N7 | A teen 13–17 who signs up alone leaves no adult's number | Yes, as its own small piece after this one: ask for a parent or guardian's name and cell phone when someone under 18 signs up alone, deleted with their details 10 days after the event, with a privacy-wording check. Until then the row reads "Signed up on their own · no adult's number" | Yes (owner, 2026-12-08) |
| N8 | Telling a teen whose spot is released after Adults only | Always email them, no checkbox | Yes (owner, 2026-12-08) |

Correction: Claude told the owner a teen's details are deleted 30 days after the event; it's 10 days (PHONE_DAYS).

Round 3 light check (docs/design-reviews/2026-12-08-more-options-mockups.md, C1–C10):

| # | Question | Decision | Owner |
|---|----------|----------|-------|
| C1 | Imported under-18 rows and phone numbers | Two optional import columns, "Parent or guardian name" and "Parent or guardian phone"; a teen's own number is never kept; with no adult's number the row says "Added from a spreadsheet · no adult's number" | Yes (owner, 2026-12-08) |
| C2 | Release spot | Ask first: "Release Ava L.'s spot? We'll email Grace Lin that Ava isn't on this shift anymore" (Release spot / Keep Ava), then "Spot released · Grace Lin was emailed" | Yes (owner, 2026-12-08) |
| C3–C10 | The smaller items | Fixed during the build as the consultant suggested (Coordinators see only the controls they can use), checked at the built-page check; no redraw | Yes (owner, 2026-12-08) |

## Builder choices, More options (2026-12-08)
Built from docs/design-specs/2026-12-08-volunteer-more-options.md with the light check C1–C10. Screenshots:
docs/design-reviews/2026-12-08-more-options-built/ (real components with made-up people; no database in this checkout).

| # | Choice | Why | Owner |
|---|--------|-----|-------|
| MB1 | On a draft, a place saved before this update shows "Use this place" beside "Check this place" (a live event saves it with Save changes) | A draft saves as you type, so there's no Save changes to confirm it with | Keep as built (owner, 2026-12-08) |
| MB2 | A copied event's jobs don't carry over "checked" for their place: the copy asks to check it again | A copy's place may be for a different day or building | Changed by owner (BC2) |
| MB3 | People the organizer adds (desk walk-ups, imports) are now held to Adults needed per shift too, not only people signing up themselves | One rule wherever someone lands on a shift | Keep as built (owner, 2026-12-08) |
| MB4 | Coordinators keep their own view of a job on the event page; the new job page with Who's signed up is for Hosts and Volunteer Leads (C9) | Coordinators see only the controls they can use | Keep as built (owner, 2026-12-08) |
| MB5 | Release spot is offered on shift jobs only; on a list made Adults only, under-18s already bringing something keep their items (the drawer says so) | An item has no spot to free up for an adult | Keep as built (owner, 2026-12-08) |
| MB6 | Who's signed up says "Signed up before Adults needed per shift" for a teen kept on a shift whose adult spots are now short | The same words the organizer set (L42) | Keep as built (owner, 2026-12-08) |
| MB7 | The published Items to bring header is left as it was ("← event name", badge line) | Not in the spec; no change asked | Keep as built (owner, 2026-12-08) |
| MB8 | Import volunteers has its own pinned bar: "N sign-ups ready" with "Import N sign-ups", "Pick a column for Under 18" while one's missing, and "Back to Jobs and shifts" after | One filled button, in the bar, as every setup page (L13, L18) | Keep as built (owner, 2026-12-08) |
| MB9 | The volunteers table still lets the event's managers read the phone column directly; the phone rule is enforced in the roster function the new page reads | Narrowing the table read would break older pages that still use it; planned with the event-day piece | Keep as built (owner, 2026-12-08) |
| MB10 | When the Under 18 column is missing, its words sit under the picker ("Pick the column that says who's under 18, or No one in this file is under 18") and leave the general "Pick a column for…" line | Says the fix where it's made (built check) | Keep as built (owner, 2026-12-08) |
| MB11 | The confirmation email's shift block lists when, Where, Report to, what they do, and Coordinator on separate lines, for every kind of event; the calendar invite says "Coordinator:" (was "Lead:") and My sign-ups "Coordinator:" (was "Your lead:") | One block in one order (12e); one name for the role (L5) | Kept, "Coordinator:" for volunteer events only (owner, BC3) |

## Built-page check decisions (2026-12-08)

Findings: `docs/design-reviews/2026-12-08-more-options-mockups.md`, "Built-page check".

| # | Question | Owner's answer |
|---|----------|----------------|
| BC1 | Import: does every row need an email? (B4) | Optional, as approved: rows without an email are added without a confirmation, and the result says how many had none |
| BC2 | A copied event's "Report to" places (MB2) | Show them as copied, except a place with "[new date]", which still asks to be checked |
| BC3 | Builder choices MB1, MB3–MB11 | Keep as built; "Coordinator:" for volunteer events only, so band contests keep "Lead"; the direct read of the volunteers table's phone column (MB9) closes with the event-day piece |
| BC4 | Fix the rest (B1–B3 and the severity 2s and below), then re-check? | "Show me first", then (BC5) |
| BC5 | One pass, or split the import cleanup out? | Split it: "there are way too many human errors for us to fix". The import cleanup (BC1 email optional, B3 parent and teen as two people, sideways tables, the "Add a shift first" dead end, retaken result shots, import wording and layout) becomes its own piece. Until then, the import page skips a row whose email is already used by another row or by someone already signed up, and says why, so no parent and teen are mixed up. Everything else is fixed now, then re-checked |
| BC6 | Re-check the fixes with the panel? | Owner overrides the panel for this round: no re-check ("I just wanted to add the more options section to mobile"). The fixes go to the owner with screenshots, after the automatic checks (security tests included) pass |
| BC7 | Ended shifts collapse; Find someone link (owner, 2026-12-08) | On the check-in desk and Who's signed up, a shift that's over folds to one line ("9:00 – 10:00 AM · Ended · 4 of 4 checked in", a button that opens it; search still finds its people). On event day, Who's signed up links "Find someone by name or phone" to the desk with its search box focused, for people who can use the desk |

## Builder choices in the built-check fixes (2026-12-08)

Screenshots: `docs/design-reviews/2026-12-08-more-options-built/` (62–67 and `phone-rows-*` are new states with no mock-up).

| # | Choice | Why | Owner |
|---|--------|-----|-------|
| MF1 | Published Items to bring keeps Add an item, past-event chips, Need ideas, each item's Edit, the −/+ count ("How many needed", on its own line under "3 of 4"), and Add note; mock-up 33 shows only the rows | Organizers still add and change items after publishing; the −/+ count beside the number is allowed by the mobile standards (coordinator's correction) | To confirm |
| MF2 | The published Items to bring header still says "← event name" and the page's own line, not mock-up 33's badge and "Bake sale: 7 of 9 signed up" (the card has "3 items · 7 of 9 signed up") | MB7 kept the header as it was | To confirm |
| MF3 | Release spot when only the teen gets the email: "We'll email Ava that they aren't on this shift anymore" | We don't know anyone's pronouns | To confirm |
| MF4 | Release spot with no address on file: "No email on file for Ava, so no one will be emailed. Tell them yourself" | Says what the organizer has to do instead | To confirm |
| MF5 | The import stopgap skips only a different person on the same email (the first one in the file is kept); the same name on several rows is one person on several shifts | Skipping every repeat would stop anyone importing someone on two shifts | To confirm |
| MF6 | The database's list message uses double quotes: "Bake sale" is for adults (18+) only… | Every other database message quotes names with double quotes | To confirm |
| MF7 | "Saved · Emailing 9 volunteers about the change" wraps to three lines in the pinned bar at 390 px (62) | The full sentence is the point; shortening it hides who was emailed | To confirm |
| MF8 | The confirmation email's calendar-copy line reads "Add to another calendar (it won't change if the shift does):" | Plain words for "no updates" | To confirm |
| MF9 | A Coordinator's panel shows "Booked by Grace Lin" and "Grace Lin, parent or guardian: (555) 201-0457", so the adult's name appears twice, and the "Guardian confirmed" tag is cut short at 390 px | The phone label says whose number it is wherever it shows; the tag and "Booked by" line are from before this work | To confirm |
| MF10 | The built More options shots still have no step bar (16): the screenshot setup can't load it. It shows on the real page | Screenshot setup limit, not the page | To confirm |

## Check-in desk on a phone (2026-12-08)

Scope (owner): the check-in desk works on a phone. Spec: docs/design-specs/2026-12-08-checkin-desk.md. Light check:
docs/design-reviews/2026-12-08-checkin-desk-mockups.md.

| # | Question | Owner's answer |
|---|----------|----------------|
| CD1 | Redesign the desk in the More options PR, or add it to issue 394? | Redesign it now (Option 2) |
| CD2 | Fold the light check's D1–D6 into the build? | Yes, all six: "Not here yet" above the jobs list on phones, a one-line intro, rows say who's late, a 44 px "← All jobs" and phone Back to all jobs, steady search rows, "Clear search", and the screen-reader notes |
| CD3 | One job only: open straight on its shifts? | As drawn (designer and consultant agreed; owner didn't object) |
| CD4 | Breadcrumbs | ← All jobs replaces the event link at the top when a job is open; removed from the pinned bar (owner, 2026-12-08). On phones and tablets the top link reads "← All jobs" (screen-reader name "Back to all jobs") while a job is open; otherwise, and always at 1440, it's "← Maple Street Fall Festival", written like the job page, More options, and Items to bring. The phone's Back still returns to all jobs, with focus on the job's row |
| CD5 | A job row's lead once its shifts have started and no one is late (replaces CB3) | "Everyone checked in so far · next shift 2:00 PM" (event's time zone) while a later shift hasn't begun; "Everyone has checked in" when every shift is over or complete and everyone came; "Shifts are over, 4 of 5 checked in" when every shift is over and some never came (the job's totals, no ⚠). "⚠ N not here yet" and "Starts 3:00 PM" stay. A lead that says who checked in drops the "4 of 5 here" after it (owner, 2026-12-08; the first lead reworded from "Everyone has checked in · next shift" the same day) |

## Builder choices, check-in desk (2026-12-08)

Screenshots: `docs/design-reviews/2026-12-08-checkin-desk-built/` (`mock-vs-built-02` to `-08`; 09–12 are states with no
mock-up: the Needs work filter on, the intro ⓘ open, before event day, a job scrolled under the pinned bar). Differences
that come from D1–D6 and CD1–CD3 (Not here yet above the jobs, the one-line intro, the row leads, "← All jobs",
"All jobs" at 1440, the search rows, Clear search) aren't repeated here.

| # | Choice | Why | Owner |
|---|--------|-----|-------|
| CB1 | A job row keeps "5 of 7 here" between its lead and its open spots ("⚠ 1 not here yet · 4 of 5 here · 1 open spot"), and the job's heading shows the same line | The approved rows and heading had "5 of 7 here"; D1 adds the lead in front of it (L1: row and heading say the same) | To confirm |
| CB2 | "Needs work" means someone on a started shift isn't here yet, or a shift happening now has an open spot (the Not here yet and Need help now rules). It's two buttons, "All · 6" and "Needs work · 3", above the list on phones and at 1440; at 1440 the open job stays in the list while filtered out | Open spots on later shifts don't need anyone at the desk right now; with them, every sample job "needs work" and the filter does nothing | To confirm |
| CB3 | ~~A job whose shifts are all over says "Shifts ended"; a job whose started shifts are all here and that has a later shift says "Everyone's here"~~ | Replaced by CD5 | Replaced |
| CB4 | Before event day every job's lead is "Starts 9:00 AM" (its first shift; "Starts Sat, Oct 17 · 9:00 AM" on a multi-day event) | Same rule as D1: no shift has started | To confirm |
| CB5 | Search rows' "Starts 11:00 AM" shows on event day only; before then the row shows the time alone | Before the day every shift "starts", and the line would repeat the time | To confirm |
| CB6 | Search rows on phones put Check in (or ✓ Here with Undo) first, at the left edge, with Release spot after it; on wider screens the main one sits at the right edge. Shift cards and Not here yet keep Release spot first, as drawn | D4: the main action in the same place on every row, whether or not Release spot shows | To confirm |
| CB7 | The search box's label is for screen readers only ("Find a volunteer by name, phone, or email"); the visible words stay the placeholder | A visible label adds a line to the pinned bar on every screen (L21, L40) | To confirm |
| CB8 | The ✕ in the search box shows whenever something is typed, not only with no match, and the browser's own ✕ is hidden | One way to clear, always in the same place | To confirm |
| CB9 | On a computer, choosing one job after another doesn't add a Back step for each: Back goes to All jobs. Tapping "All jobs" at 1440 leaves focus on that row; on phones going back (Back, or the top "← All jobs" since CD4) puts focus on the job's row | Back goes back one view, not through every job looked at (L24) | To confirm |
| CB10 | A page that's refreshed while a job is open stays on that job and doesn't move focus; arriving from "Find someone by name or phone" puts the pinned bar at the top with the box focused, Not here yet under it (07) | Focus moves only when someone moves; 07's layout as drawn, with D2's order | To confirm |
| CB11 | Not here yet rows still cut a long job name and time to one line; Need help now rows too | Out of scope item O1 | To confirm |
| CB13 | With CD4, opening a job on a phone or tablet scrolls to the top of the page, so "← All jobs" is in view with the job's heading under the pinned bar (focus on the heading); at 1440 the page only scrolls up if it was past the desk. Scrolled down a long job, the pinned bar no longer has a way back; the top link and the phone's Back do (12) | The breadcrumb is the way back now; landing with it out of sight would hide it | To confirm |
| CB14 | Two cases CD5 doesn't name: someone never came to a shift that's over while a later shift is still to come reads "Next shift 2:00 PM" (not "Everyone checked in so far"); and a no-show on an ended shift beside a full current shift shows no lead, just "4 of 5 here · 1 open spot" | Saying everyone checked in would be untrue in both | To confirm |
| CB12 | Mock-up 04 had all six jobs on the first screen; built, Not here yet comes first (D2), so the jobs list starts about 1,030 px down at 390 (04, 02) | The owner's CD2 | To confirm |

## Owner request, 2026-12-08
- **Edit on the spot**: "if they're building a job or something to bring, and maybe they might have mistyped
  something, they need to be able to edit it right then and there." Logged in docs/ROADMAP.md (Next, item 2) for a
  design pass; not built yet.
