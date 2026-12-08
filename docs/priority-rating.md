# Priority rating: when to fix something

Owner, 2026-12-08, a trial ("we'll test out the framework and we might have to pivot"). It replaces the panel's 0–4
severity as the answer to *when* a finding gets fixed. Reviewers still say what's wrong and who it hurts; this decides
whether it's fixed now, soon, or left on the list.

## Four questions, each 1–3

| | 1 | 2 | 3 |
|---|---|---|---|
| **Harm**: what kind of damage | Looks or wording | Wrong information reaches people (wrong place, a missed email) | A minor's privacy or safety, money, or lost data |
| **Reach**: how often per event × how many events use the feature (see `docs/feature-usage.md`) | Rare: a little-used feature or an edge case | Some events | Most events |
| **Mistakes**: how likely someone gets it wrong, and whether they can undo it | Obvious and easy to undo | Easy to get wrong, but fixable | Easy to get wrong, and hard to notice or undo |
| **Blocking**: how much it stops someone | Annoying | Needs a workaround or extra effort | Can't finish |

## Add them up (4–12)

- **10–12 · Now**: fixed before the piece it's in goes live.
- **7–9 · Next**: soon after.
- **4–6 · Later**: stays on the list until the owner picks it.

**Safety rule:** Harm 3 never drops below Next, however rare.

**The owner's call wins.** Work the owner has paused on purpose is labeled Later whatever it scores, with a comment
saying why (issue 400, Stripe, 2026-12-08). The safety rule is advice to the owner, not a lock.

Score Reach from `docs/feature-usage.md`, not by guessing. When a feature isn't listed, say so and ask the owner.

## Where things go

- Findings inside the piece's one-line scope are fixed by priority: Now before launch; Next in the same piece if small,
  otherwise an issue; Later becomes an issue.
- Anything outside the scope becomes a GitHub issue (not a roadmap line), labeled `priority: now`, `priority: next`, or
  `priority: later`, with the four scores and total in its description and a link to where it came from. The owner
  picks from the issue list and may change any priority.
- Reports list each finding with its four scores, the total, and the priority.

## Issue description template

```
**Where it came from:** <review or decision, with path>

**What it is:** <plain words>

| Harm | Reach | Mistakes | Blocking | Total | Priority |
|---|---|---|---|---|---|
| n | n | n | n | n | Now / Next / Later |

<one line per score explaining it>
```

## Worked examples (More options built check, 2026-12-08)

- Import mixes up a parent and a teen on one email: 2 + 1 + 2 + 1 = 6, Later (a stopgap skips such rows meanwhile).
- The check-in desk shows a teen's own phone: 3 + 2 + 2 + 1 = 8, Next (safety rule; fixed in the piece because it's
  the area being changed).
- "Its adult is here" wording: 1 + 2 + 1 + 1 = 5, Later.
