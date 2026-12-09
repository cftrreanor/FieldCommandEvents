# Spacing standard, phone first

Phase: **Proposal** (mock-ups, not yet reviewed by the panel). The owner found "some pretty big gaps" between lines of
text that waste scroll on phones and asked for one spacing standard for the whole platform. This spec measures today's
gaps on the volunteer sign-up pages just built, proposes the standard, and shows it on four screens.

Mock-ups: `docs/design-reviews/2026-12-09-spacing-standard/` (`00-overview.png` is the side-by-side contact sheet;
`NN-name-before-390.png` and `NN-name-after-390.png` are full-page 390 px phone shots). "Before" is the built-screenshot
route `/qa/volunteer-signup-built`, which renders the real components. "After" is a throwaway route
`/qa/spacing-standard` (git-ignored) with copies of those components changed only in their spacing classes. Same
made-up data as the built check: Winter Carnival at Cedar Ridge Elementary, Maya Brooks and her child Sam, and the
coordinator Colin Reyes.

**Spacing only.** Nothing in the mock-ups changes wording, order, font sizes, colors, or what anything does. Body text
keeps its 1.5 line height and every tap target stays at least 44 px.

## 1. What's too big today

Measured in the browser at 390 px from the built pages, and traced to the classes in `src/app/e/[slug]/volunteer/`,
`src/app/my/`, and `src/components/`. Screenshot numbers are from
`docs/design-reviews/2026-12-09-volunteer-signup-built/`. Worst first.

| # | Where (shot) | Today | Why it's too much |
|---|---|---|---|
| 1 | Space above the pinned bar (22, 24, 33) | `body { padding-bottom: 9rem }` (144 px, whatever the bar's height) plus the feedback line's `pb-6` | The page ends 78–110 px of blank above the bar: 110 px on the job list, 78 on a job page, and 106 on the review. The bar is only 70–98 px tall, so most of that 144 px is empty |
| 2 | "More ways to help" break (22, 24, 33) | `mt-12 border-t pt-8` | 80 px from the last row or card to the next heading (92 px under "1 full job", which adds its link's 12 px of air). That's more than three lines of body text for one divider |
| 3 | Event heading to "Pick a job" (22) | wrapper `mt-6`, signing line `mt-2`, back link `mt-3`, section `mt-4` | 140 px from the date line to the "Pick a job" heading for two short lines of links. Each margin sits on top of the 12 px of air that a 44 px link already has above and below its text, so the gaps between lines of text are 36, 36, and 28 px |
| 4 | Header bar to the first line (22, 24, 33, 50) | `main py-8` plus the heading's `mt-2` (sheet) | 40 px of white under the blue header bar on every sign-up step (32 on My volunteering), on the screen where every pixel counts most |
| 5 | "What you're bringing" box (50) | `Card className="p-0"` around rows with `px-4 py-3` | The card's own `p-4` wins over `p-0`, so it's padded twice: 28 px inside at the top and bottom and 32 at the sides. The box is 126 px tall for 64 px of text |
| 6 | Address line with "Directions" (50) | `inline-flex min-h-11` link inside a sentence | The 44 px link stretches its line, so the two-line address takes 64 px and looks double-spaced (a 32 px line pitch instead of 20) |
| 7 | Every block on the review (33) | `space-y-5` | 20 px, which isn't on the scale, between every block. A heading and the card it introduces sit as far apart as two unrelated blocks |
| 8 | Headings that wrap (33, 24) | `text-xl` / `text-2xl` with no leading | Tailwind's size class brings a 1.4 line height and overrides DESIGN.md's 1.15 for headings. "Last step: check everyone and confirm" is 56 px tall over two lines |
| 9 | Job rows and shift rows (22, 24) | rows `min-h-16 py-3`, shift rows `min-h-14 py-2.5` | 70 px per job row and 66 per shift row for two lines of text (44 px). 12 px top and bottom plus a 64 px floor is more than the 44 px tap minimum needs |
| 10 | End of My volunteering (50) | `mt-10` before "Plus 2 past shifts", `mt-10 pt-3` before the device line | 40 px and then 52 px between three short lines at the bottom of the page |

Smaller, same causes: a 44 px link at a card's foot adds its 12 px of air to the card's 16 px padding (29 px under
"Cancel this shift", 50); "Already signed up?" sits `mt-8` plus 12 px of air (44 px) under the section above it (22);
the Field component uses `gap-1.5` (6 px, not on the scale) between a label and its box.

## 2. The standard

Every value is on DESIGN.md's scale (2, 4, 8, 12, 16, 24, 32, 64). The values climb with distance in meaning, so
related things are always closer together than unrelated ones:
**same fact 0 < next fact 4 < heading to its content 8 < block 12 < sub-section 16 < section 24.**

| Relationship | Phone | Desktop (`sm:` and up) | Tailwind |
|---|---|---|---|
| Page edges, sides | 16 | 16, inside `max-w-2xl` | `px-4` |
| Header bar to first line | 16 | 32 | `py-4 sm:py-8` |
| Label to its box | 4 | 4 | `gap-1` |
| Box to its hint or error | 4 | 4 | `gap-1` |
| Hint to next field | 16 | 16 | `space-y-4` |
| Heading to its first line (eyebrow, subtitle, hint) | 4 | 4 | `mt-1` |
| Heading or hint to what it introduces (a list, card, or fields) | 8 | 12 | `mt-2 sm:mt-3` |
| Line to line in a card or list row | 0 within one fact, 4 to the next fact | same | none, or `mt-1` |
| Line height | body 1.5; headings 1.25 | same | headings `text-lg` to `text-2xl` get `leading-tight` |
| Card padding | 16 | 24 | `p-4 sm:p-6`. One padding per card: when its rows pad themselves, the card has none |
| List row | at least 44 tall, 8 above and below, 12–16 at the sides | same | `min-h-11 py-2 px-3` (or `px-4`) |
| Row to row (outlined rows) | 8 | 8 | `space-y-2` |
| Card to card (shadowed cards) | 12 | 16 | `space-y-3 sm:space-y-4` |
| Block to block in a section | 12 | 16 | `mt-3 sm:mt-4` or `space-y-3 sm:space-y-4` |
| Sub-heading in a section (small caps label) | 16 above, 8 below | same | `mt-4`, then `mt-2` |
| Section to section | 24 | 32 | `mt-6 sm:mt-8` |
| Section to section with a rule between | 16 + rule + 16 | 24 + rule + 24 | `mt-4 border-t pt-4 sm:mt-6 sm:pt-6` |
| Button to button | 8 | 8 | `gap-2` |
| Content to the button under it | 12 | 16 | `mt-3 sm:mt-4` |
| Above the pinned bar | the bar's own height + 16 | same | page bottom padding is the bar's measured height plus 16, never a fixed 9rem |

**44 px text links count their own air.** A text link stays 44 px tall to tap, so it already has about 12 px of space
above and below its words. That space counts toward the gap, not on top of it:

- A link on its own line next to text or another link takes no margin (`mt-0`).
- A row of links at the bottom of a card stands in for most of the card's bottom padding (`-mb-3`), so the words sit
  16 px from the edge like everything else.
- A link inside a sentence is inline, never `inline-flex min-h-11`. It gets its 44 px tap area from `py-3`, which
  doesn't stretch the line.

## 3. Scroll saved

Full-page height at 390 px, before and after, with the same data and the same states:

| Screen | Before | After | Saved |
|---|---|---|---|
| 01 Job list (built 22) | 1395 px | 1107 px | **288 px** (21%) |
| 02 Job page (built 24) | 1193 px | 994 px | **199 px** (17%) |
| 03 Review (built 33) | 1501 px | 1218 px | **283 px** (19%) |
| 04 My volunteering (built 50) | 1731 px | 1529 px | **202 px** (12%) |
| Total | | | **972 px** |

On the first screen of an 844 px phone, the job list now shows five whole jobs above the bar, up from four. On My
volunteering, the first card's calendar buttons now show without scrolling.

Where the saving comes from, roughly in order: the space above the pinned bar (50–80 px a screen), the "More ways to
help" break (48 px), the page top (24 px), tighter rows (8 px a row, so 48 px on the job list), the review's block gaps
(8 px a gap), the double-padded bringing box (32 px), and the stretched address line (24 px).

## 4. Checked in the mock-ups

- Body text keeps 16 px at a 1.5 line height; small text keeps 14 px at 20 px. No font sizes changed.
- Every row, button, and link is still at least 44 px tall to tap. The inline "Directions" link's tap area (`py-3`)
  reaches 12 px into the lines above and below it, where there's nothing else to tap.
- Related things are visibly grouped: a heading sits 4–8 px from its content and 24 px or more from the section
  before it, and a card's lines sit closer together than the cards do.
- The pinned bar never covers the last line: the page ends 16 px above the bar's top edge, plus the feedback link's own
  air, about 28 px of space.

## 5. Open questions for the owner

- **Desktop values.** The mock-ups are phone shots only. The desktop column follows the same ladder, one step larger.
- **"Remove Sam" row on the review (33).** Under the standard it's still on its own line under a rule. Moving it onto the
  same line as "Change shifts" and "Change details" would save another 44 px per added person. That's a layout change,
  not spacing, so it isn't drawn.
