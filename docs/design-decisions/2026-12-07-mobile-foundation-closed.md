# Mobile redesign Phase 0 (shared phone patterns): closed

Date: 2026-12-07. Owner: "Let's close Phase 0 as its own project."

Phase 0 drew the shared phone patterns for every kind of event and put them through a full panel review:
- spec: `docs/design-specs/2026-12-06-mobile-foundation.md`
- mock-ups: `docs/design-reviews/2026-12-06-mobile-foundation-mockups/`
- review: `docs/design-reviews/2026-12-06-mobile-foundation-mockups.md`

It is closed as its own project. The owner made no separate decisions on its 12 blocking findings. Its work either went
into the volunteer setup redesign, where the owner did decide, or moves to the volunteer event-day piece.

## Absorbed into the volunteer setup redesign (decided there, in 2026-12-06-volunteer-event.md)
| Phase 0 finding | Where it landed |
|---|---|
| F1 "Needs work" rules and reasons | The jobs list's "◆ Needs work" with a reason per row, and no Coordinator needed in a draft |
| F2, F3 Main button placement, always filled | One pinned bottom bar with one filled main button; "not ready" goes in the status text |
| F7 Draft from a name | A draft saves at name and date (row 6), built in part 1 |
| F8, F9 Drawer keyboard and lost changes | Shared drawer components with pinned buttons, a focus trap, and unsaved-change states |
| F10 Every failed save says "Check your connection" | Separate wording for a plain failure, offline, and a conflict |

The pattern guide that Phase 0 was meant to produce is `docs/event-setup-pattern.md`, kept current by the volunteer setup work.

## Moved to the volunteer event-day piece (not started)
| Phase 0 finding | What it needs |
|---|---|
| F4 The Coordinator page buries the person who hasn't come | Event-day Coordinator page |
| F5 The job switcher doesn't show the current job | Event-day Coordinator page |
| F6 Event-day pages give no sign they're up to date | Event-day pages |
| F11 A Coordinator loses phone numbers at midnight during a late shift | Database rule for event-day access |
| F12 A made-up privacy line on the Coordinator page | Use `PHONE_SEEN_BY` only |

Severity 1–2 findings that touch event day go with that piece. The rest are covered by the volunteer setup work or no
longer apply.
