@AGENTS.md

# Project notes

Keep this file under 50 lines (owner, 2026-12-12). A new rule replaces or merges with an existing one, and details
live in the skill or doc a line points to, not here.

## How we work
- Owner is non-technical: explain setup steps plainly, never ask them to paste secrets into chat.
- Don't re-ask what's settled: read docs/decided.md before asking the owner anything, and follow it. Bring any
  questions left over together, once, at the start. A new decision that will come up again gets a line there.
- Keep to the owner's ask: the scope in one line at the top; anything outside it becomes a GitHub issue with its
  priority (docs/priority-rating.md) unless the owner says "now".
- Keep small things small: start from the smallest review size (.claude/skills/design-review). A wording change, one
  moved element, a visible bug on one page, or a fix the owner already decided is a quick fix: no mock-ups, panel,
  or paperwork, approved once at the PR.
- New features, flows, and pages: Design → Build → Launch. One panel round on light, phone-width mock-ups; no second
  panel on the build (Claude compares it with the mock-ups). The owner approves twice: the design, and the PR.
- Builders build what was approved; a difference from the mock-up goes to the owner, in one list.
- Paperwork happens once per PR, at the end (docs/PROJECT-CONTEXT.md, one decision file, decided.md, lessons).
  Review screenshots are git-ignored and never committed; the owner checks the Vercel preview link.
- docs/principles.md is what good looks like here: design and build to it. The owner can override any principle
  (log it in decided.md), and changes come from a short end-of-PR retro, only when there's something to raise.
- Before building anything people see, run the checklist in docs/design-lessons.md (quick-fix list for quick fixes,
  full self-check otherwise); before a migration, server action, or email, the one in docs/engineering-lessons.md.
- One session per task (usually one PR); follow-ups on that PR stay in it. Suggest a fresh session when the owner
  switches topics or a session gets long. Before it ends, write anything worth keeping into the repo (decided.md,
  PROJECT-CONTEXT.md, an issue), not just the chat.
- Event kinds set up in steps follow docs/event-setup-pattern.md (step bar, step pages, saving, publishing, words).

## Code rules
- Run `npm run lint && npm run typecheck && npm run build && npm run test:db` before pushing.
- A migration that creates a table grants its access in the same file (`grant ... to service_role`, plus
  `authenticated`/`anon` as needed): Supabase no longer grants it automatically.
- Privacy rules live in the database (supabase/migrations). Any change to RLS or the security-definer functions
  needs a matching case in supabase/tests/security_test.sql.
- Product name comes from src/lib/brand.ts only; don't hard-code it.
- All copy follows docs/brand-voice.md (no exclamation points, Oxford comma, no periods on incomplete
  headlines/buttons/labels, "organizer" for the role). In-app permission levels stay "Host"/"Co-host"/"Account Host".
- Number-only fields use `NumberInput` (src/components/number-input.tsx), never `<input type="number">`. Small
  numbers also get −/+ buttons (44 × 44 px or larger) beside it.
- Date and time fields use `DateField` and `TimeField` (src/components/date-field.tsx, time-field.tsx), never
  `<input type="date">`, `"time"`, or `"datetime-local"`. End times pass their start as `after`.
- Every email the platform sends is listed in src/lib/system-emails.ts (shows on /admin/emails) and uses its saved
  wording (`customWords`), with the built-in words as fallback.
- When a page's main data is missing, call `missing()` from src/lib/schema-check.ts, not `notFound()`.
