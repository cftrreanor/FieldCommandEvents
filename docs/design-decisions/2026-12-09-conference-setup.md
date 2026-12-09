# Conference setup on a phone: owner decisions

Scope (owner, 2026-12-08): a teacher can set up parent-teacher conferences on a phone, in the same step pattern as
volunteer events. Spec: docs/design-specs/2026-12-08-conference-setup.md. Light check:
docs/design-reviews/2026-12-08-conference-setup-mockups.md.

| # | Question | Owner's answer |
|---|----------|----------------|
| CS1 | Free teachers and more than one day (K1) | "Let's not go changing intent, just the interface please." Today's rules stay; filed as an issue |
| CS2 | Changes after families booked: change emails, locks, names only to the teacher (E1–E5) | "No new intent please, we're just updating the interface." Interface only: the published step pages do exactly what today's setup page does. New behavior is filed as issues |

**Rule for this piece (from CS1 and CS2):** change how setup looks and is laid out, never what it does. Same saves, same
rules, same emails (none on a place change, as today), same choices when booked times no longer fit. Wording and
screen-reader fixes are interface and stay in.

| # | Question | Owner's answer |
|---|---|---|
| CS3 | "plan" in the one-at-a-time publish message, shared by every event kind | "Package." Change it for every kind, with a test of each kind's message |
| CS4 | Revised interface-only mock-ups (9ca57d86) | "Yes they look right." Build them |

**Builder differences from the approved mock-ups (owner, 2026-12-09: "Yes, push and open the pull request", answering whether these are OK):**

| # | Difference | Why |
|---|---|---|
| CB1 | A new conference's Details saves on Next, not as you type | The event doesn't exist until then (as today) |
| CB2 | Where you'll meet: first Next marks problems, a second Next goes on | Keeps today's partial save in a draft |
| CB3 | Description and "Free for teachers." line not on Details | Description stays in Event settings |
| CB4 | Days off show dates only | Saved data has no holiday names |
| CB5 | "More options" row added to the published page and event card | Where contact email and days off live once published |
| CB6 | Publish drops "Optional: add a co-host…" | From the mock-up |
| CB7 | Waiting-room help adds "It runs the whole time (3:00 PM – 7:00 PM)" | Today's rule names the whole time |
| CB8 | Not built: "Next saves it" for a room filled from the last conference; a break-outside-hours error; "Copied · Check it" after a weekly copy | Each needs new behavior; the bar says "Check the room" instead |
