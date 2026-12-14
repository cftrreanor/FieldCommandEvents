# Design and build principles

The general rules behind the lessons. `docs/design-lessons.md` and `docs/engineering-lessons.md` hold the specific
checks; this page says what those checks are for, so a builder can handle a case no lesson covers yet. Builders design
and build to these, and reviewers judge the work against them.

Started 2026-12-12 from the design and engineering lessons.

**How this page works**
- At most 12 usability principles and 6 code principles. A new one replaces or merges with an existing one.
- Only the owner adds, changes, or removes a principle.
- **The owner can always override.** These are defaults, not laws. When the owner says "do it differently here", do
  that, add a one-line exception to `docs/decided.md` naming the principle (for example "Exception to 2: ..."), and
  don't argue it again. Reviewer findings that conflict with an exception are dropped.
- **Retro at the end of a PR, only when there's something to talk about.** Before the PR goes to the owner, Claude
  checks for three things: a new lesson that fits no principle, an owner override of a principle, or a principle that
  pulled against what the owner wanted. If none happened, there's no retro. If one did, the PR description ends with a
  short "Principles" section: at most two proposed changes, each one line, with a yes or no for the owner. A principle
  overridden twice is always proposed for a rewrite. Nothing on this page changes without the owner's yes.
- Every lesson is a concrete check for one principle, listed under it. A new lesson has to fit under a principle; if
  it doesn't, that's a sign a principle is missing, and the owner decides.
- Unlike the lessons and `docs/decided.md`, reviewers **do** get this page. It's the yardstick, not our reasons for a
  particular design.

---

# Usability

## 1. The phone comes first, and desktop never gets worse

Organizers, volunteers, and parents mostly use Field Command on a phone, often standing up, on event day. Every flow,
setup included, has to be fully doable on a phone, and tablet and desktop still work well.
*Checks:* L12 phone basics, L21 pinned bars, panels, and the keyboard never hide content.

## 2. Say less, but be clear

People skim. What someone has to act on is short and stays on screen; explanations they read once sit behind an ⓘ.
Cut repeats. Plain words, our brand voice. Don't fragment a phrase just to have a shorter character count: a
complete, clear sentence beats a clipped one that makes people guess. Buttons and links stay short, a word or two
naming the action in the words people use ("Reschedule", "Check in"). They can be short because the screen around them
already makes the result clear: what the person filled in or picked, the window's title, or one line right above the
button for anything they couldn't otherwise know (who's emailed, what changes, what can't be undone). If someone would
have to guess what tapping does, add that line, not more words on the button. Say each thing once.
*Checks:* L37 say it once, and short on phones; L5 one word per thing.

## 3. Never lose what someone typed

Saving is visible and predictable, and works the same way on sibling pages. Leaving, Back, or tapping outside a drawer
never throws work away. This protection lives in the shared parts (the window asks before discarding), so every new screen
has it without remembering, and it asks only when something would really be lost.
*Checks:* L3 saving never loses work, L15 the same kind of page looks the same (sibling steps save the same way).

## 4. Promise only what the app does

Every sentence, picture, and number on screen is true in the code. The screen's rules are the database's rules.
Cheaper options say plainly what they cover.
*Checks:* L4 the screen's rules are the database's rules, L8 promise only what the app does, L25 pictures match the
words, L32 a cheaper option says what it covers.

## 5. One fact, one name, one place

A number agrees everywhere it appears. One word means one thing, and one thing has one word. Each list lives in one
place, where it's acted on.
*Checks:* L1 one fact, one source; L5 one word per thing; L37 each list once; L39 links show the site once.

## 6. Design every state, including time

Empty, first-time, failed, full, closed, event day, and over are all designed, not just the happy path. A state that
depends on a date changes on that date, everywhere.
*Checks:* L2 design every state, L19 date states are states everywhere, L34 live numbers say how old they are.

## 7. No dead ends

Every blocker names its fix and leads to a place to fix it. A choice someone can't make says why, where they can see
it. Rules show to the people they limit, before they choose.
*Checks:* L7 (a reason is never hidden in a control you can't use), L10 no doors to empty rooms, L42 rules and changes
reach the people they affect, L45 show a step when a choice is full; skip it when there's only one.

## 8. Calm by default, one clear next step

One main button per screen. Amber and red are earned, not decoration, and nothing is red until someone has had a go.
Things that work never look faded. After an action, the result and its Undo show where the person is looking.
*Checks:* L7 don't fade things people can use, L9 warnings are earned, L13 one main action, L35 errors people can
find, L41 a result shows where the person is looking.

## 9. Everyone can use it

Readable in light and dark, focus you can see, and nothing shown by color alone.
*Checks:* L6 dark mode, L35 focus you can see.

## 10. People know who's told and who sees

Before anything is sent, people see who gets it. Personal details say who can see them, and children's details are
protected first. Email is mentioned only where someone would expect one.
*Checks:* L11 show who gets emailed, L16 say who can see personal details, L42 a change after sign-up says who it
reaches, L49 every email is on the admin list.

## 11. The same kind of page works the same way

Setup steps, event pages, and lists of the same kind share one layout, one tracker, and the same words, so learning one
teaches the rest.
*Checks:* L14 line icons, not emoji; L15 the same kind of page looks the same; L20 reorder arrows stay put.

## 12. Approved is approved, settled is settled

What the owner approved gets built as approved, and what the owner decided isn't asked again. A difference goes to the
owner once, in one list.
*Checks:* L8 (a choice can live outside the decision log), L44 built matches approved. See `docs/decided.md`.

---

# Code

## C1. The database is the source of truth

Who can see and change what is enforced in the database, not just hidden on the page, and the page works out states
the same way the database does. A rule change reaches every reader of that data.
*Checks:* E1 grants and a test as that person, E6 the page and the database decide a state the same way, E8 every
change goes through its guarded function, E14 every reader follows a rule change.

## C2. Safe to tap twice, safe to fail halfway

People double-tap and phones lose signal. Every add, send, and check-then-act is safe to repeat or interrupt: nobody is
added twice, emailed twice, or dropped without being told.
*Checks:* E2 safe to tap twice or retry, E3 emails go out from a stored list, E7 check-then-act in one step.

## C3. No silent failures, no raw errors

Every error is checked. A failed read shows the page's normal failure state; a failed write says in plain words what
didn't happen. System text never reaches a screen or an email.
*Checks:* E5 no error is ignored, and no raw error is shown.

## C4. Change only what you meant to change

A fix touches the fields, rows, and kinds of event it's for, and nothing else. Start from the latest version of what
you're changing, and look at the data already there before a change shows or rewrites it.
*Checks:* E4 a rule on a shared table is scoped and tested against existing rows, E11 redefine from the latest
version, E12 a save writes only the fields its screen shows, E13 look at old rows before showing a field somewhere new.

## C5. People are people

A person is never identified by an email address alone, and a child is their own person, reached through their adult.
*Checks:* E15 an email address isn't a person.

## C6. The browser never undoes the person

Typing, Back, Forward, and page refreshes never wipe what's on screen or send people somewhere unexpected.
*Checks:* E9 nothing outside React sets state while a box is typed in, E10 no refresh after `replaceState`, E16 a page
that adds history steps owns Back and Forward.
