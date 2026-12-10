# Volunteer sign-up path, phone first (2026-12-09)

Owner's goal: "Make signing up to help easier."

| # | Question | Owner's answer |
|---|---|---|
| VS1 | Which pages | "Let's do the whole path, but again this is interface only." The public event page, the sign-up sheet, the confirmation, and My volunteering |
| VS2 | Interface only, or can it change how sign-up works | Interface first: same questions, rules, saves, and emails. Ideas that change how sign-up works become GitHub issues |

**Rule for this piece:** change how the path looks and is laid out, never what it does. Wording and screen-reader fixes
are interface and stay in. The conference booking page and Your meetings piece is paused (designer stopped before any
commit) and comes back after this one.

| VS3 | Issues 426–428 (open spots on the public page, a card when sign-up is switched off, organizer messages on My volunteering on the day) | "I want to build in 426-428 those would be helpful." In this piece, as owner-approved new behavior; 425 stays an issue |
| VS4 | Job tabs on wider screens | "Yes" (drop them): one layout at every width and either way a device is turned |
| VS5 | Make the sheet a step-through instead of one long list | "Yes": Shifts or items (only when both) → a one-line-per-job list (name, hours, open spots; full jobs fold to the bottom) → the job's page with "Save and pick more" and "Next: your details" → details → review → confirmation. A pinned bar shows what's picked. Items to bring work the same way. Same questions and rules |
| VS6 | A "Needs people" tag | "Yes": jobs less than half full get a small "Needs people" tag; the organizer's job order stays |
| VS7 | "9 open" or "9 open spots" on the list | "Open spots" |
| VS8 | Where "Save and pick more" goes | Event with only shifts or only items: back to the list. Event with both: back to "How would you like to help?", even when one side is full (owner: "let them see that things are full so they aren't confused"). That page shows what's picked on each side, and a full side says it's full, so someone can decorate tables and also bring cookies |
| VS9 | What the choice page shows once something's picked | "Yes picked so far": "Picked so far:" then one line per pick (first three, then "and N more"), then "Pick more shifts ›"; the same for items. "You've signed up for" only after Confirm (confirmation, My volunteering), since nothing saves before then |
| VS10 | Age limits on the job list for everyone, not only once someone says they're under 18 | "Showing the ages sounds good." Display only; the age rules don't change |
| VS11 | The mock-ups (fa3dfa82) | "Yes this is looking good." Build them |
| VS12 | A teen signing up alone answers "I'm under 18" after picking, so age-limited jobs aren't greyed while they pick (built check) | "Yes" (leave it): the age tags show on every job, and the review flags any pick their age rules out before Confirm |

**Builder differences from the approved mock-ups (owner, 2026-12-09: "Yep, let's go ahead and push", answering whether these are OK):**

| # | Difference | Why |
|---|---|---|
| VB1 | "Not for you: …" also shows to an under-18 signing up for themselves, only when nothing in that job is picked | Same age rule the form already applies |
| VB2 | A fold of fully covered item lists reads "N lists all covered" | The mock-ups didn't settle the words |
| VB3 | My volunteering's shift card drops the "Where:" line | As drawn; the venue is in the event heading with Directions |
| VB4 | The "already signed up" card on the public page has a "Sign up for more" link (only while sign-up is open) | Mock 14 |
| VB5 | Built-check fixes beyond the pictures: "Remove {name}" on an added person's job list; "Change shifts" and "Change details" on the parent's review row; "Keep Sam's shift" | Restore what today's page could do |
| SP1 | Spacing standard (docs/design-specs/2026-12-09-spacing-standard.md) | "Yep, just this part for now, and we'll apply it to the volunteer section and my team first." Apply it to the volunteer sign-up pages in this PR. "Remove Sam" stays where it is. The rest of the platform is its own piece, starting with the volunteer organizer pages and My team |

**After launch (owner, 2026-12-09, from phone screenshots of a live event):**

| # | Question | Owner's answer |
|---|---|---|
| VS13 | "Why is there a middle page between clicking on Bring Something and seeing the items to bring page?" With only one list of items (or only one job), the list step showed a single row | "Yes": when a part has only one job or one item list, the booker goes straight to its page. Its back link is "‹ How would you like to help?" on an event with both parts; on an event with only that one job there's no back link, the "Signing up:" line shows at the top, and there's no "Save and pick more" (every pick is on that page). Two or more lists or jobs keep the list. People added by the booker keep their list (it holds "Same shifts as you") |
