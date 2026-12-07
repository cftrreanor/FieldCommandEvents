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
