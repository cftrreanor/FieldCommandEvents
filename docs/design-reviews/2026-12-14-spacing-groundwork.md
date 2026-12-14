# Design review: spacing standard groundwork

| | |
|---|---|
| **What was reviewed** | Built pages, before and after: a setup step form, an event's organizer page, event day for a coordinator, the shared-parts sheet, and a form in a window; phone 390 and laptop 1280 |
| **Stage** | Screenshots before the PR |
| **Size** | Light check (UI Designer): visual only, across several pages |
| **Date** | 2026-12-14 |
| **Not reviewed** | Wording, order, and behavior (unchanged); dark mode; the marketing pages (an approved exception) |

## Verdict

Every after is at least as good as its before, most slightly better. Forms repeat evenly (4 px label to box, 16 px
between fields), and the page top is 16 px under the header on phones instead of 32. Pages are 36 to 46 px shorter at
phone width. Nothing rated 3 or 4.

## Findings

1. **The header bar is 4 px shorter** (severity 1): meant; its padding moved from 10 to 8 px. Its links stay 44 px tall
   (`min-h-11`). Kept.
2. **A step's name and its status sit 12 px apart on laptops** (severity 1): that's the step link's own 44 px tap area,
   which the standard counts toward the gap. Kept.
3. **The event-day job buttons on laptops were 40 px tall** (severity 2, existed before): now 44 px.
4. **Badges and the Feedback tab grew about 4 px** (severity 0–1): meant (10 → 12 and 6 → 8 px padding).
5. **Sign-up state chips don't group on the parts sheet** (severity 1): the sheet's own layout for showing parts, not a
   page people see. Dropped.

## What's working well

- The form rhythm, the label sitting clearly with its own box, and the first field and main button higher on a phone.
- Card padding, steppers, Call and Edit buttons, and segmented controls all unchanged at 44 px or more.

## Limits

An AI review of screenshots, not testing with real people. One live scroll to the bottom of an event-day page on the
preview confirms the pinned bar still clears the last line.
