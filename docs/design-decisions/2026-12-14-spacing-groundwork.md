# Decisions: spacing standard groundwork (2026-12-14)

Follows 2026-12-09-volunteer-signup SP1 and the spec `docs/design-specs/2026-12-09-spacing-standard.md`; issue 429.

| # | Question | Decision | Notes |
|---|---|---|---|
| SP2 | How to keep the standard on new work | Spacing goes by 4s: every gap a multiple of 4 px on the spec's ladder (2 px only to line an icon up with its text or inside a badge). The shared parts carry it (Field, Card, page wrappers, the window and its buttons, the step bars), so new pages get it by default; `npm run lint` refuses a new half step; the ladder lives in docs/DESIGN.md; older pages catch up area by area, one issue each | Owner, 2026-12-14 ("make the spacing by 4s") |
| SP3 | Admin and marketing | Admin pages follow the standard. Marketing pages (home, pricing, the audience pages, TMEA, privacy) keep their own roomier spacing as an approved exception, and the check skips them | Owner, 2026-12-14 |
| SP4 | Header bar to the first line | 16 px on phones, 32 from 640 px, on every dashboard and admin page (was 32 and 40, and 20 on admin) | The SP1 value, moved from the volunteer pages to the page wrapper |
| SP5 | Where "See all steps" sits on phones | Right under "Step 1 of 5: …", with Event settings beside it, then the strip (setup and conference step bars) | Owner, 2026-12-14 (chose its own line over the same line as the step name) |
| SP6 | Gap from the step strip to the back link under it (phones) | 32 px: no margin under the step bar, since the strip's and the back link's 44 px tap areas carry their own air (was about 43) | Owner, 2026-12-14 ("stop it at 32") |
