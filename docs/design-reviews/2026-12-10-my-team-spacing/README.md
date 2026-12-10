# My team: spacing (SP1)

Spacing standard SP1 (`docs/design-specs/2026-12-09-spacing-standard.md`, issue 429) applied to every screen of My team (`src/app/dashboard/team/`). Spacing only: wording, sizes, order, and behavior unchanged. The pages carry `data-sp1`, so the header bar to the title is 16 px on phones (32 from 640 px), as on the volunteer pages. Made-up data: Cedar Ridge PTA, Account Host Maya Brooks, co-host Priya Shah, Volunteer Leads Colin Reyes and Grace Holt, Coordinators Ava Lopez and Minh Nguyen, and invitations to dana.lee@example.com, owen.park@example.com, and zoe.kim@example.com. The shots are the real My team components given that data on a throwaway page inside the organizer layout.

Shots: `NN-screen-390.png` is before and `NN-screen-390-after.png` is after (also `-1440` and `-390-dark` for the main screens). Drawers are shot over the page with the window as tall as the drawer. `00-overview.png` puts the main phone screens side by side.

## Scroll saved at 390 px (full height, px)

Pages are the full page height. For pages shorter than a phone screen, the height is from the top of the page to My team's last line. Drawers are the drawer's full height (head, content, and buttons).

| Screen | Before | After | Saved |
|---|---|---|---|
| 01 Account Host's page | 2148 | 1917 | 231 |
| 02 Team full, with Needs you | 2572 | 2301 | 271 |
| 03 It's just you so far | 718 | 641 | 77 |
| 04 Volunteer Lead's page (two accounts) | 1559 | 1428 | 131 |
| 05 Nothing here yet | 212 | 188 | 24 |
| 06 Loading | 472 | 408 | 64 |
| 07 Your team didn't load | 326 | 261 | 65 |
| 08 Past events and Removed or left recently, open | 2474 | 2199 | 275 |
| 09 A person's drawer | 508 | 504 | 4 |
| 10 Remove (two events) | 671 | 631 | 40 |
| 11 Invite someone | 749 | 727 | 22 |
| 12 An invitation | 523 | 507 | 16 |
| 13 Cancel invitation | 355 | 343 | 12 |
| 14 A co-host's drawer | 371 | 371 | 0 |
| 15 Make a team member a co-host | 759 | 743 | 16 |
| 16 Leave this event | 395 | 367 | 28 |

Where it comes from: 16 px under the header bar, 24 px between sections (was 32), 8 px from a section's heading to its cards (was 12), people rows at 8 px above and below (was 12) with their small lines at 20 px (was 24), so a three-line row is 80 px instead of 96, "Needs you" rows 8 px shorter, 12 px between blocks in a drawer (was 16), and 4 px from a label or box to its hint in Invite (was 6). Headings that are `text-lg` get the 1.25 line height.

## Left alone

- My team's event cards keep 16 px inside at every width (not 24 from 640 px): their people rows run edge to edge with 16 px sides, so the card's head matches them, and the Volunteer Lead's and Coordinator's cards match the event cards
- The ⓘ line and what it opens (InfoLine, InfoPanel) are shared with My volunteering, so their own 24 px lines stay. My team's own lines that use them (licenses, "Who sees these details", "Passing the account to someone new?", "What co-hosts can do") are at 20 px
- The drawer (SetupDrawer: its head, title line height, padding, and pinned buttons), the license bar (its 6 px above), the date tile, and Try again are shared and keep their own spacing
- `team-ui.tsx` isn't on any My team screen: it's used only by an event's Team setup in Event settings (`src/app/dashboard/events/[eventId]/team/`). Those pages aren't part of My team's flow (the old `/team` link only forwards to Event settings, and they're shared by every kind of event), so they're left for an Event settings pass
- "Account: … Switch" on phones keeps its look; only the gap under it is 12 px (was 24)
- The 44 px links and buttons at the foot of an event card ("Open volunteer setup", "Leave this event…") keep the row's 12 px above and below
- My team has no "← …" back link on the page. The "← Ava Lopez" in a confirm drawer is already 44 px tall

## Needs more than spacing (not done)

- On a Coordinator's event card, "Volunteer Lead: …" starts under the date tile, so after a one-line date line there's a gap beside the tile. Moving it up beside the tile is a layout change
- A co-host's or Volunteer Lead's own event card ("Spring Book Fair", Coordinator) has only Leave this event… in its foot row, right-aligned under a rule
- At 390 px, "Maya Brooks (you)" pushes the Account Host pill onto its own line
