---
name: design-review
description: Run the design review panel on a mock-up, a flow, or screenshots of built pages before it is built or before it ships. Product team roles and an independent usability consultant review the work cold and report problems by severity, then the owner decides what to do about each one. Use whenever a design is ready for review (mock-ups before building, screenshots before a PR goes out), when the user asks for a "design review", "panel review", "light check", or "consultant review", or when they ask whether a design is good.
---

# Design review panel

## The three phases: Design → Build → Launch

The owner decided (2026-12-06) that every piece of work people see moves through three named phases. Tell the owner
which phase the work is in whenever you report on it. The owner approves **twice** (owner, 2026-12-12): the design, at
the end of Design, and the pull request, by merging it. Build runs straight on from an approved design, with no stop
for approval in between. Quick fixes have one approval: the pull request.

1. **Design:**
   - A kickoff for new features.
   - Mock-ups. When the owner wants to steer, they see the mock-ups first and respond in rounds before any panel.
   - The panel review on the mock-ups.
   - The owner's decisions, logged in `docs/design-decisions/`.
   - Ends when the owner approves the design.
2. **Build:**
   - The engineer writes the real code to the approved spec, including migrations, security tests, and automatic tests.
   - All checks pass: `npm run lint && npm run typecheck && npm test && npm run test:db && npm run build`.
   - The code is committed and pushed to the work branch.
   - Screenshots of the built pages cover every state in the mock-ups.
   - Claude's own built check, not a panel: compare each built screen with its approved mock-up, and make sure the
     automatic checks pass. Any difference people would see is fixed, or brought to the owner in one list.
   - If the change touches children's details, phone numbers, or who can see what, the Engineer reviews the code
     (a code check, not a design round).
   - Ends when the checks pass; it goes straight on to Launch, with no stop for the owner's approval.
3. **Launch:**
   - Open the pull request. It ends with the owner's steps: any database update to paste into the Supabase SQL Editor (exact file names, in order), done just before merging.
   - Vercel's preview link lets the owner try it on a phone.
   - The owner merges on GitHub, and Vercel puts it live.
   - Do the paperwork once, at the end, in the same pull request: `docs/PROJECT-CONTEXT.md`, one decision file in
     `docs/design-decisions/` for the whole PR (not one per review or departure), new lines in `docs/decided.md`, the
     reviewer tally, the lessons, and the principles retro when there's something to raise (see
     `docs/principles.md`, "How this page works"). Quick fixes skip all of it, except a `PROJECT-CONTEXT.md` line when what people
     can do changes.

**One review round, at the mock-up stage** (owner, 2026-12-12). New features, new flows, and new
pages get the panel on their mock-ups, before anything is built, where changes are cheap. Built
pages get no second panel: Claude compares them with the approved mock-ups, and the owner checks
the Vercel preview. **Everything else is reviewed once or not at all** (see "Keep small things
small" below and `routing.md`).

A finding rated **Now** (or Harm 3) stops the build or the PR until the owner decides what to do
about it. Nothing else stops the work.

## Keep small things small (owner, 2026-12-12)

From Nov 20 to Dec 11, 185 of 295 commits were reviews, checks, decisions, screenshots, or lessons,
and the quick-fix size was never used. Small fixes were taking hours. So:

1. **Start from the smallest size.** Pick the smallest row in `routing.md` that fits, and say which
   in one line. Move up only when a rule in "Moving up" says so, never "to be safe".
2. **A quick fix takes minutes, not rounds.** No mock-ups, no panel, no decision log, no lessons
   update. Make the change, run the code checks, look at one phone and one desktop screenshot
   against the quick-fix checklist at the top of `docs/design-lessons.md`, and say in the PR that
   it was a quick fix.
3. **One follow-up check per phase, at most.** After the owner's decisions and the fixes, run one
   light check on what changed. If it finds something rated Now, bring it to the owner; don't
   start another round on your own. Anything else from a follow-up goes into the issue batch.
4. **The owner decides only what blocks the scope.** In-scope Now findings come to the owner one by
   one. Next and Later findings, and anything out of scope, go into GitHub issues in one batch at
   the end, with no decision log entry.
5. **Screenshots aren't committed.** See step 2.
6. **Settled is settled.** Reviewers still review cold and never see `docs/decided.md`. But when
   you consolidate (step 4), drop any finding that conflicts with a line in `docs/decided.md`, and
   list the dropped ones in one line at the end of the report ("Dropped as already decided: …").
   They never come to the owner as questions.

Reference files in this folder:
- `people.md`: the six people every design is checked against.
- `roles.md`: the briefs for the seven team roles and the consultant.
- `standards.md`: accessibility, content, and flow checks, plus where each comes from.
- `routing.md`: which roles review which kind of change (the four sizes).
- `report-template.md`: the report layout.

Decisions are logged in `docs/design-decisions/` (see its README).

## Scope first (owner, 2026-12-08)

The owner asked for More options on a phone and got two hours of rounds while the work grew to import, emails, phone
rules, and check-in. To keep to the ask:

1. **Scope in one line, up front.** Write what the owner asked for in one line at the top of the spec ("More options
   works on a phone"). Every question, finding, and fix is measured against it.
2. **Rate when, not just how bad.** A finding gets the priority rating in `docs/priority-rating.md` only when it
   stays in scope and might block, or when it becomes an issue; findings that are fixed on the spot or dropped aren't
   scored (owner, 2026-12-12). The rating is Harm, Reach,
   Mistakes, Blocking, each 1–3; 10–12 Now, 7–9 Next, 4–6 Later; Harm 3 never below Next). Score Reach from
   `docs/feature-usage.md`. This replaces the 0–4 severity for deciding what's fixed before launch (owner trial,
   2026-12-08).
3. **Out-of-scope work becomes a GitHub issue.** Anything outside the scope, and any in-scope Later, becomes an issue
   labeled `priority: now`, `priority: next`, or `priority: later`, with the scores and a link back. The owner picks
   from that list.
4. **Size the review to the change.** A small change to screens gets mock-ups, one check, and the owner's OK. The full
   sequence (kickoff, mock-up panel, one light check) is for big or risky pieces (section 1).
5. **Builders build what was approved.** Every difference from an approved mock-up is fixed or brought to the owner as
   a question before the owner sees the build (design lesson L44).

## 0. Kickoff, before anything is drawn (new features)

The owner decided (2026-11-20) that new features start with a kickoff, to shorten the review loops: most mock-up
findings were things the panel could have warned about up front.

- Give the whole panel (all seven roles plus the consultant) the idea as the owner heard it (a paraphrase, no private
  names or details), `docs/PROJECT-CONTEXT.md`, and the code to read. Unlike a review, a kickoff **may** read
  `docs/design-lessons.md`: the point is to bring what we've learned forward.
- Each role answers in its own area: **risks**, **guiding principles**, **must-haves** (v1 or later), **what already
  exists to reuse**, and **questions only the owner can answer** (with a recommendation).
- Combine the answers into one short brief in `docs/design-briefs/YYYY-MM-DD-<slug>.md`. Bring the owner's questions
  in one round, and log the answers in `docs/design-decisions/`.
- Mock-ups are then built to the brief, covering every must-have and state from the start, and the first review checks
  the screens against the brief. Keep raw transcripts and private notes out of the repo.

## 1. Pick the size

Read `routing.md` and match the change to a row. State the size and the reviewers in one line
before starting, for example: "Light check: wording only. Content Manager + Marketing Manager."

- **Quick fix** (no panel) for wording changes, moving one element, or a fix the owner already
  decided: check one or two screenshots against the self-check in `docs/design-lessons.md`, and say
  in the PR that it was a quick fix and what you checked.
- **Light check** is for small tweaks. It uses only the roles that row names.
- **Mock-up panel** is for mock-ups of new features, new flows, and new pages: UX, UI, Content,
  Engineer, and the consultant.
- **Built pages** get no panel: Claude's own built check (section "The three phases", Build), plus
  the Engineer's code check when the change touches children's details or who can see what.
- **Full panel** (all seven roles plus the consultant) is only for a brand-new feature's kickoff.
  Product Manager, Product Owner, and Marketing Manager otherwise join only for website pages and
  pricing (owner, 2026-12-06: `docs/design-decisions/2026-12-06-panel-size.md`).
- Once per pull request, not after every check, add a row to `docs/design-reviews/reviewer-tally.md` (see
  `routing.md`). Skip it for quick fixes.
- If you aren't sure, pick the smaller size. The "Moving up" rules catch anything that turns out
  bigger.
- A light check moves up to a mock-up panel if any reviewer rates a finding 3 or higher, or if the
  change turns out to touch more than one page's flow.

## 2. Gather the material

Reviewers see the work, not our reasons for it.

- **Mock-ups:** export each artboard or board as an image, or give the reviewer the published
  page to read. Cover every state that matters (empty, editing, saved, error, full, event day,
  over). Use the "Every state" boards on the design canvas when they exist.
- **Mock-ups are light (owner, 2026-12-12).** First-round mock-ups are **phone width (390 px), light
  mode**, one screen per state that matters, with realistic data (8–15 jobs or stations, 30+ shifts,
  50+ volunteers, some full, some partly filled, some empty). Add desktop only when the desktop
  layout is what's being decided. No dark, tablet, keyboard-open, or drawer-open shots at this stage.
- **The build covers the rest.** Dark mode, tablet (820 px), desktop (1440 px), keyboard-open, drawers
  open and closed, and draft and published states are checked on the built pages, by Claude's own
  built check and the automatic tests, not by drawing them all as mock-ups first.
- **Built pages:** take screenshots of every screen at each width above, in **light and dark**. Use the scratchpad mock server or demo data, never real people's data. Save
  them in `docs/design-reviews/YYYY-MM-DD-<slug>/`, which git ignores: screenshots are working
  files for the reviewers and are **not committed** (the folder grew to 659 MB and slowed every
  session). The owner sees the built pages on the Vercel preview link. The PR lists which screens
  and widths were checked.
- **Real parts in their real role.** A stand-in page may simplify the page behind, but each component under review
  shows what it shows in the app (the event-day tab bar holds event tools, not job names). A stand-in that changes
  what a part shows produces findings about a problem the app doesn't have (shared window, 2026-12-14).
- **The brief:** what it's for and who uses it, in two or three plain sentences: the job, not the
  design choices. If the PM and PO brief exists (step 0 of a full panel), use that.

Write down what is **not** being reviewed (out of scope), so reviewers don't wander.

## 2a. Automatic checks and the designer's sign-off (built pages)

- Measurable things (nothing scrolls sideways, 44 px targets, contrast, drawers closing, the first
  field and main button in the top half of a 390 × 844 screen) are checked by `scripts/design-lint.mjs`
  and the tests written from the build spec, not by reviewers' eyes. Give reviewers the results.
- When a build has a spec in `docs/design-specs/`, the designer's sign-off (each spec item pass or
  fail, mock-up-next-to-built pairs, differences) is the built check. If
  the sign-off and the tests pass, the build goes to the owner with no panel.

## 2b. Self-check against the lessons

Before any reviewer sees the work, go through the self-check at the end of
`docs/design-lessons.md` for every screen, in light and dark, at phone and desktop. Fix what fails
first. The panel's time is for new problems, not ones we've already learned.

## 3. Review cold, in parallel

Run each reviewer as its **own subagent, in parallel**, using the Agent tool. Give each one only:
- its brief from `roles.md` (copy the role's section in full),
- `people.md`,
- `docs/principles.md` (the design and build principles: judge the work against them),
- the relevant parts of `standards.md`,
- the material and the brief from step 2,
- the report format for findings (below).

**Never give a reviewer** `docs/design-lessons.md`, `docs/engineering-lessons.md`, `docs/decided.md`, the chat history, our design rationale, earlier review findings, or
the other reviewers' output. A reviewer that knows why we chose something tends to agree with it.
That is the whole point of this panel. Each brief's "Do not read" list names `docs/design-lessons.md`, `docs/engineering-lessons.md`,
`docs/design-reviews/*.md`, `docs/design-decisions/`, and earlier screenshot folders.

**Keep it lean.** Each reviewer's prompt names only the files it needs. Routine checks (wording,
screenshot taking, re-checks) can run on a lighter model; design, engineering, privacy, and the
consultant stay on the strongest.

**What to photograph.** Mock-ups: phone, light (step 2). Built pages, for Claude's own check: every
screen at phone and desktop in light, plus one dark and one tablet shot per screen.
- **Full coverage** (every screen) for the first panel review of a design.
- **Follow-up light checks** photograph only the screens that changed, plus one unchanged
  neighbor for each so reviewers can compare. List the changed screens in the brief. Keep the
  earlier screenshot folder for reference, but don't ask reviewers to reopen it.

**Coverage.** Every reviewer opens every mock-up in the set. Each reviewer ends with the list of screenshots it opened. If a
required screenshot is missing from a reviewer's list, say so in the report.

Every finding needs:
- **Where:** the screen, state, and element (and file:line for built pages, when known)
- **What happens,** described concretely
- **Who it hurts:** one or more of the six people, and how
- **Standard:** the heuristic, WCAG criterion, or brand-voice rule it breaks, if any
- **Severity 0–4:** 0 not a problem, 1 cosmetic, 2 minor, 3 major (blocks people), 4 catastrophe
  (blocks people)
- **Suggested fix:** specific enough to build

Each reviewer also lists **what's working well**, so good patterns don't get "fixed" away.

## 4. Consolidate

- Drop findings that conflict with `docs/decided.md` (Keep small things small, rule 6).
- Merge duplicates, and note how many reviewers found each one (for example 3 of 8).
- Keep single-reviewer findings, since those are often the most valuable.
- Where reviewers disagree, show both views and give a one-line recommendation.
- Severity is the highest any reviewer gave, unless the consultant gave a different rating with a
  reason. In that case, show both.
- Sort by severity, then by how many of the six people it hurts.

## 5. Report

Write the report with `report-template.md` to `docs/design-reviews/YYYY-MM-DD-<slug>.md`.
Writing rules:
- Plain words for a non-technical owner. File paths go only in "Where" lines.
- Follow `docs/brand-voice.md` (no exclamation points, Oxford comma).
- Lead with what blocks people.
- Be honest that this is an AI review, not testing with real people. For anything rated 3 or 4,
  suggest a quick check with two or three real people.

For a full panel, publish the report as a shareable page as well, and give the owner the link.

## 6. The owner decides

Every in-scope finding rated **Now** (or Harm 3) gets one of these decisions from the owner. Next
and Later findings go into GitHub issues in one batch (Scope first, rule 3), without a decision each:
- **Take the advice:** do the suggested fix.
- **Fix it differently:** the owner and Claude work out another fix, and the log notes what it is.
- **Keep as is:** with a written reason.

Before bringing a finding to the owner, check `docs/decided.md`; if it's answered there, apply that
answer. Bring all the owner's questions in one round.

Add a decision log entry in `docs/design-decisions/` (see its README), and add a line to
`docs/decided.md` for any decision that will come up again. Now findings can't be
built or shipped until they have a decision. Don't make these decisions for the owner.

After fixes, run **one light check** on just the changed parts, using the roles that raised the
findings. That's the last round for this phase (Keep small things small, rule 3). The owner may skip it (as on 2026-12-08, BC6): then the automatic checks, security tests included, must pass
before the owner sees screenshots.

## 7. Update the lessons

Skip this step for quick fixes and light checks that found nothing rated Now. Otherwise, after the
owner decides, open `docs/design-lessons.md`:
- A finding that matches a lesson: add this review to its "Seen in". If the lesson was already
  there and still got dinged, sharpen its rule, or add an automatic check to
  `scripts/design-lint.mjs` when a computer can catch it.
- A finding seen for the second time (in this review and an earlier one): add a new lesson, with
  the rule, why, and where it was seen.
- Do the same for the Engineer's findings in `docs/engineering-lessons.md` (rules E1 onward, with its own
  self-check that the builder runs before handing back).
- Update both files after every review, before reporting to the owner, and commit them with the review report.

## What this panel is not

- It doesn't replace real people. Before big launches, have two or three real people from the
  six groups try the flow.
- It doesn't change code. Fixing is a separate step, after the owner decides.
