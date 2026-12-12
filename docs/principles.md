# Field Command principles

What good looks like for Field Command. Builders design and build to these. Reviewers judge the work against them.
When the owner catches themself saying "we always do it this way" in a review, it belongs here.

**Draft, 2026-12-12.** Claude drafted these from the design lessons and the owner's past decisions. The owner rewrites
them in their own words before this is final.

**How this page works**
- At most 12 principles. A new one replaces or merges with an existing one.
- Only the owner adds, changes, or removes a principle.
- Each design lesson in `docs/design-lessons.md` is a concrete check for one of these. The lesson numbers are listed
  under each principle. A new lesson has to fit under a principle; if it doesn't, that's a sign a principle is missing,
  and the owner decides.
- Unlike the lessons and `docs/decided.md`, reviewers **do** get this page. It's our yardstick, not our reasons for a
  particular design.

---

## 1. The phone comes first, and desktop never gets worse

Organizers, volunteers, and parents mostly use Field Command on a phone, often standing up, on event day. Every flow,
setup included, has to be fully doable on a phone, and tablet and desktop still work well.
*Checks:* L12 phone basics, L21 pinned bars never hide content, L40 the keyboard covers the page.

## 2. Say less

People skim. What someone has to act on is short and stays on screen; explanations they read once sit behind an ⓘ.
Cut repeats. Plain words, our brand voice.
*Checks:* L37 phones get the short version.

## 3. Never lose what someone typed

Saving is visible and predictable, and works the same way on sibling pages. Leaving, Back, or tapping outside a drawer
never throws work away.
*Checks:* L3 saving never loses work, L18 sibling steps save the same way.

## 4. Promise only what the app does

Every sentence, picture, and number on screen is true in the code. The screen's rules are the database's rules.
Cheaper options say plainly what they cover.
*Checks:* L4 the screen's rules are the database's rules, L8 promise only what the app does, L25 pictures match the
words, L32 a cheaper option says what it covers, L36 an account sees what it's on now.

## 5. One fact, one name, one place

A number agrees everywhere it appears. One word means one thing, and one thing has one word. Each list lives in one
place, where it's acted on.
*Checks:* L1 one fact, one source; L5 one word per thing; L29 one list in one place; L38 a count uses one unit; L39
links show the site once.

## 6. Design every state, including time

Empty, first-time, failed, full, closed, event day, and over are all designed, not just the happy path. A state that
depends on a date changes on that date, everywhere.
*Checks:* L2 design every state, L19 date states are states everywhere, L26 mock-up numbers are worked out, L28 a report
is final only when the app says so, L31 words tied to a date switch on that date, L34 live numbers say how old they are.

## 7. No dead ends

Every blocker names its fix and leads to a place to fix it. A choice someone can't make says why, where they can see
it. Rules show to the people they limit, before they choose.
*Checks:* L10 no doors to empty rooms, L30 every blocker leads to an editable box, L33 a reason is never hidden in a
control you can't use, L42 a rule shows before people choose, L45 don't skip a screen because one choice is full, L46 a
step with one choice isn't a step.

## 8. Calm by default, one clear next step

One main button per screen. Amber and red are earned, not decoration, and nothing is red until someone has had a go.
Things that work never look faded. After an action, the result and its Undo show where the person is looking.
*Checks:* L7 don't fade things people can use, L9 warnings are earned, L13 one main action, L17 a ready step's action
comes first, L22 nothing is red until someone has had a go, L41 a result shows where the person is looking.

## 9. Everyone can use it

Readable in light and dark, focus you can see, and nothing shown by color alone.
*Checks:* L6 dark mode, L27 example text never looks typed, L35 focus you can see.

## 10. People know who's told and who sees

Before anything is sent, people see who gets it. Personal details say who can see them, and children's details are
protected first. Email is mentioned only where someone would expect one.
*Checks:* L11 show who gets emailed, L16 say who can see personal details, L43 a change after sign-up says who it
reaches, L49 every email is on the admin list, L50 mention email only when expected.

## 11. The same kind of page works the same way

Setup steps, event pages, and lists of the same kind share one layout, one tracker, and the same words, so learning one
teaches the rest.
*Checks:* L14 line icons, not emoji; L15 the same kind of page looks the same; L20 reorder arrows stay put; L23 a flow's
first screen is step 1; L24 one tracker, and Back goes back.

## 12. Approved is approved, settled is settled

What the owner approved gets built as approved, and what the owner decided isn't asked again. A difference goes to the
owner once, in one list.
*Checks:* L44 built matches approved, L47 a choice can live outside the decision log, L48 a piece that copies a built
design is reviewed for what's new. See `docs/decided.md`.
