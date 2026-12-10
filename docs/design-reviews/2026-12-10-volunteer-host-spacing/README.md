# Volunteer event, organizer pages: spacing (SP1)

Spacing standard SP1 (`docs/design-specs/2026-12-09-spacing-standard.md`, issue 429) applied to every organizer page of a volunteer event. Spacing only: wording, sizes, order, and behavior unchanged. Made-up data: Winter Carnival at Cedar Ridge Elementary, organizer Maya Brooks, coordinator Colin Reyes.

Shots: `NN-page-390.png` is before and `NN-page-390-after.png` is after (also `-1440` and `-390-dark` for the main pages). `00-overview.png` puts the main pages side by side.

## Scroll saved at 390 px (full page height, px)

| Page | Before | After | Saved |
|---|---|---|---|
| 01 Event page, published | 2344 | 2072 | 272 |
| 02 Event page, on event day | 2540 | 2272 | 268 |
| 03 Publish step | 976 | 928 | 48 |
| 04 Just published | 1350 | 1231 | 119 |
| 05 Details step | 1602 | 1558 | 44 |
| 06 Jobs and shifts step | 1091 | 1031 | 60 |
| 07 A job's shifts (setup) | 1166 | 1086 | 80 |
| 08 Coordinators step | 823 | 787 | 36 |
| 09 Items step | 1619 | 1555 | 64 |
| 10 More options | 1034 | 953 | 81 |
| 11 Event settings, Details | 2275 | 2192 | 83 |
| 12 Jobs and shifts, published | 1015 | 955 | 60 |
| 13 A job, published, with who's signed up | 1725 | 1632 | 93 |
| 14 Items, published | 1619 | 1551 | 68 |
| 15 Check-in desk | 1337 | 1289 | 48 |
| 16 Coordinator view | 1133 | 1088 | 45 |
| 17 Announcements | 1520 | 1504 | 16 |

## Left for a shared component

- Field's label-to-box gap is 6 px (`gap-1.5`), not the standard's 4 px. Changing it changes every form in the app
- The step bar's bottom margin (`mb-5`) is set to 12 px on phones from globals.css for volunteer pages only, not in SetupSteps
- SetupStep, SetupDrawer, SetupLogo's legend, and EventForm keep their own spacing

## Needs more than spacing (not done)

- On phones, the Event settings tab pills wrap to three rows. Not changed: wrapping so the open section always shows is the owner's choice (docs/design-decisions/2026-11-08-setup-alignment.md, row 1)
- The To-do card's links are shorter than 44 px. Fixed 2026-12-10: see ../2026-12-10-todo-links/

## Back links made easier to tap (owner request, 2026-12-09)

"← My events" and "← Back to …" on the event page (published and event day), Event settings, the Coordinator view, announcements, the older jobs page, and volunteer badges are now 44 px tall, like the back links already on the setup steps, the check-in desk, and just published. The link's own air is its gap to the title, so each page grows only 8 px (page heights above are from before this). `18-back-links-tap-area.png` outlines the tap area. Volunteer events only; other kinds keep their links as they were
