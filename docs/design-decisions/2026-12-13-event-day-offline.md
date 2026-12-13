# Decisions: event day with no signal (issue 475, 2026-12-12 to 2026-12-13)

Review: docs/design-reviews/2026-12-12-event-day-offline.md (mock-up panel, 2026-12-12). Builds on
2026-12-11-volunteer-event-day.md (replaces EV12's "Didn't save. Try again" and EV27's offline words).

| # | Question | Decision | Notes |
|---|---|---|---|
| EO1 | The pinned line while offline | "Offline since 7:20 PM. Your taps are saved on this phone and send when you're back online." | Owner, 2026-12-12: picked the recommended words |
| EO2 | Keeping the page for a reload with no signal | Kept on the phone (with its phone numbers) only for the Event day page, until event day's phone numbers close, 24 hours at most; deleted once the event is over and on sign-out | Owner, 2026-12-12: "Until event day ends" |
| EO3 | Review | A mock-up round with the panel before building | Owner, 2026-12-12: "Do a mock-up round first" |
| EO4 | Panel findings 1–4 | The smaller version: (1) weak signal: other rows never fade, only the tapped row says "Saving…", and a top line ("Weak signal. Your taps are saved on this phone and send as soon as they get through.") shows whenever a tap waits; (2) the row says "Waiting to send"; (3) a refused held tap names the change ("Angela Brooks marked Dana as a no-show while you were offline"). The rest (sending and all-sent lines, a waiting count, a next step after event day, held rows without the green ✓, the list's age on an offline reload) is one Later issue | Owner, 2026-12-13: asked how realistic weak or no signal is (weak: common at crowded events; none: less common), then "Smaller version" |
