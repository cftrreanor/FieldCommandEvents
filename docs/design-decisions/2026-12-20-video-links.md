# Decisions: a video link for each booking, from Zoom or Google Meet (2026-12-20)

Brief: docs/design-briefs/2026-12-20-video-links.md

Changes the earlier "No built-in video; Connect Zoom only if testers ask" (docs/ROADMAP.md) and "video needs one
pasted link" (docs/decided.md): the owner asked for it on 2026-12-20. "One link for everyone" stays as a choice.

| # | Question | Decision | Notes |
|---|---|---|---|
| K1 | Zoom, Google Meet, or both | Both | Owner, 2026-12-20 |
| K2 | Free Teacher too, or paid only | Free Teacher too | All 8 kickoff roles recommended it |
| K3 | A link can't be made when a family books | Book them anyway; a follow-up email brings the link | The organizer sees "Link needed" and can try again or paste one |
| K4 | Pre-pick "a link for each family" once connected | Yes, marked Recommended | Nothing is picked before an account is connected |
| K5 | Release order | Build both; switch each on when Zoom or Google approves the app | |

## Mock-up panel (2026-12-20)

Review: docs/design-reviews/2026-12-20-video-links-mockups.md

| # | Finding | Priority | Decision | Notes |
|---|---|---|---|---|
| V1 | A link that never comes leaves the family stranded | Now (11) | Take the advice | No link by the day-before reminder: the organizer is emailed; the family's reminder and booking page say the teacher will send it, and replies follow the event's Replies setting |
| V2 | A broken connection only shows on the Account page | Now (10) | Take the advice | Amber notice on My events and the event's Your meetings, plus one email when it breaks |
| V3 | Zoom settings on every meeting | Now (10, Harm 3) | Take the advice | Waiting room on, join-before-host off, passcode on, recording off; a locked school setting is named on the connected panel |
| V4 | Who can press Start | Next (8, Harm 3) | Take the advice | Only the organizer whose account made the meetings; others see Copy link; the start link is fetched fresh, never stored or emailed |

Design approved by the owner on 2026-12-20 (14 screens). Build spec: docs/design-specs/2026-12-20-video-links.md.

- 2026-12-20, slice 3 build: the owner accepted four differences from the mock-ups: Your meetings keeps its cards (tags and buttons on each card, not compact rows); no separate "Up next" block (the next card has the filled Start on Zoom); My events shows the notice but no "Needs you" tag on the row; the organizer who can Start gets no Copy link on today's cards (PR 528).
