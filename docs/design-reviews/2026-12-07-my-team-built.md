# Built-page check: My team (2026-12-07, finished 2026-12-08)

UX Designer, UX Content Manager, Engineer, and independent consultant, cold, on commit 16fb0fd6 (screens in
`2026-12-07-my-team-built/`, drawn keyboard). Verdict from all four: it matches the approved mock-ups closely, the
keyboard never hides a drawer's main button, and the two Free-package leaving sentences are word for word. No severity
3 or 4 findings. Fix the findings below, then ship.

## Findings

| # | Finding | Who | Sev |
|---|---------|-----|-----|
| 1 | Undo is off screen after removing someone; the message doesn't mention Undo or reach screen readers. Put Undo in the message | Consultant | 2 |
| 2 | Remove offers only "every event" or the event you came from; list every event as a checkbox, the one you came from checked | Consultant | 2 |
| 3 | Tapping outside or the phone's Back throws away a half-typed invitation; ask "Discard this invitation?" in the same drawer | Consultant | 2 |
| 4 | "4 more to go" doesn't match the numbers (5 − 2 = 3); say what it's for: "remove 4 more to make room for someone new" | Content, consultant | 2 |
| 5 | On Free, "Parking lot will need a new Coordinator" next to "you can't add one back"; say "will have no Coordinator. On the Free package, you can't add one" | Consultant | 2 |
| 6 | A Volunteer Lead inviting: Send looks ready before an event is chosen, and the error isn't announced | Consultant | 2 |
| 7 | Over-limit "What you can do" is ~90 words and mixes "spot" and "license"; two short lines, "license" throughout | Content | 2 |
| 8 | "There's no Leave on each" reads like a typo; "You're a co-host of every event, so there's no Leave button on each one" | Content | 2 |
| 9 | Failed email: title "Invitation saved" sounds like success; title "Email didn't go out" | Content | 2 |
| 10 | Landscape phone: invite drawer title clipped, roles out of sight | UX, consultant | 2 |
| 11 | After a bad email the chosen role changed to "Co-host of every event" (maybe a screenshot staging slip; confirm) | UX | 2 |
| 12 | Nobody can remove a Coordinator or Volunteer Lead during the 10 days after their event. **Owner to decide** | Engineer | 2 |
| 13 | Resend within 30 seconds says "Sent again." but sends nothing; two taps at the same moment can both send | Engineer | 1 |
| 14 | No test for the 10-day window in `team_can_add` (5 days yes, 20 days no) | Engineer | 1 |
| 15 | Undo refused for a license reason shows a generic line; show the database's sentence | Engineer | 1 |
| 16 | Removal email uses UTC "today", not the event's time zone; missing `staff_included` defaults to yes | Engineer | 0–1 |
| 17 | "Past events · 5" counts people beside "Event teams · 5 events" | Consultant | 1 |
| 18 | Back link sits under the title in confirm drawers; the mock-ups put it above (builder row B9) | UX, consultant | 1 |
| 19 | Drifts: ⓘ looks the same open and closed; "(again)" dropped after resend; removed person's "Was" line drops the job; "(you)" row missing for a one-event co-host; Removed section starts closed for Volunteer Leads; past teams sorted by first name; "Volunteer Command" for "Event Command" (B4); "Open volunteer setup" added | UX, Content, consultant | 1 |
| 20 | Wording: "Uses a license" on every row; "Free"/"Event Command" without "package"; bullet periods differ on Free; long remove title; "1 needs you"; three names for the event's team page; "Event not found."; vague load-failed text (and its header dropped); "TMEA 2027 free period" | Content, UX | 1 |
| 21 | Layout: the year cut off in the Event dropdown; "until Tue, Dec 8" breaks before "8" | Consultant | 1 |

Couldn't verify: the open "Who sees these details" panel (state 23 shows it closed); no axe run.

## Owner decisions
Asked 2026-12-08: removing during the 10 days after an event (row 12), builder rows B1–B9, and fixing the rest.
Answers (rows 18–20) are in `docs/design-decisions/2026-12-06-my-team.md`.

## Re-check after the fixes (2026-12-08, commit a189ee16)

Engineer and consultant, cold. All fixes work; none of the builder's choices F1–F8 hurts anyone.

| # | Finding | Who | Sev |
|---|---------|-----|-----|
| R1 | Undo of a co-host of one event makes them a co-host of every event: `undo_team_removals` was copied from an older version (20270120), not the latest (20270214), and lost `(r.event_id is null or r.was_every)` in two places. Not live | Engineer | 4 |
| R2 | Search skips Past events, so the person you'd remove in the 10 days after an event "isn't on your team" | Consultant | 3 |
| R3 | The reason Send is grey ("Choose an event") isn't reliably read aloud; the keyboard's Send drops focus to the page | Consultant | 2 |
| R4 | The 10-day line is tested at 5 and 20 days, not at 10 and 11 or across time zones | Engineer | 1 |
| R5 | A resend is claimed before the permission check (a few seconds of "being sent" for others) | Engineer | 1 |
| R6 | Phone on its side: long drawer titles end in "…" | Engineer | 1 |
| R7 | The hint repeats the dropdown's "Choose an event"; say "Choose an event to send this invitation" | Consultant | 1 |
| R8 | "We've emailed the 2 people we told" makes people count; name them | Consultant | 1 |
| R9 | After Done, Undo is a long scroll away and the card shows no sign of the removal | Consultant | 1 |
| R10 | "no limit on the Event Command package" wraps the one-line count; "35 licenses in use · Event Command package" | Consultant | 1 |

Fixed 2026-12-08 (owner row 21). Before and after at 390: `fix-R2`, `-R3`, `-R7`, `-R8`, `-R9`, `-R10`, `-R10-full`
(`-before-after-390.png`), and `fix-R6-before-after-844-side.png`. R1, R4, and R5 have no screen: R1 and R4 are covered by
security tests, R4 also by `src/lib/team-words.test.ts`. Builder choices G1–G7 are in
`docs/design-decisions/2026-12-06-my-team.md`.

## Re-check 2 after R1–R10 (2026-12-08, commit 1451018b)

Engineer and consultant, cold, rated with docs/priority-rating.md (Reach 1: My team isn't in docs/feature-usage.md).
Both: ready for the owner. R1 (undo brings a one-event co-host back to that event only) is correct and tested; the
migration runs after 20270226 and shares nothing with it.

| # | Finding | Who | H/R/M/B | Total |
|---|---------|-----|---------|-------|
| T1 | After Undo from the removed line, focus drops to the top of the page | Consultant | 1/1/1/2 | 5 Later |
| T2 | After an empty Send on a phone, the reason sits under the keyboard; the focused field isn't tied to it | Consultant | 1/1/1/1 | 4 Later |
| T3 | The undo message repeats "back" and the name: "We've emailed Colin and Lena Okafor." | Consultant | 1/1/1/1 | 4 Later |
| T4 | Removing a past event's only helper hides the card, so R9's line has nowhere to show | Engineer | 1/1/1/1 | 4 Later |
| T5 | The invite hint is announced while typing, before Send is pressed | Engineer | 1/1/1/1 | 4 Later |

Also noted (unscored): after Done, two Undo buttons (top note and in-place line) for one removal.

T2 fixed 2026-12-08 (owner approved): after a Send with something missing, a red line sits under each missing part
("Add their email", "Choose a role", "Choose an event"), and that field has `aria-invalid` and `aria-describedby`
pointing at it. The bottom hint and R3's focus move are unchanged. `fix-T2-before-after-390.png` (keyboard covering
300 px) was shot on a throwaway page with made-up data, no database; the role and event lines were checked there too.
Builder row G8 in `docs/design-decisions/2026-12-06-my-team.md`.
