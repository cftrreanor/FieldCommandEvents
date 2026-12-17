# Design lessons

What the design review panel keeps finding, written as rules so we stop getting dinged for the
same thing twice. Each lesson came from at least two reviews (the reviews are in git history).

**How this file is used** (see `.claude/skills/design-review/SKILL.md`):
- **Quick fixes:** use only the quick-fix checklist just below.
- **Before** mocking up or building anything else people see: read it.
- **Before** every panel or light check: go through the self-check at the end, and fix what fails.
- **After** every review: a finding seen for the second time becomes a lesson here. A lesson that
  gets dinged again gets a sharper rule (folded into the rule itself), or an automatic check.
- **Cap: at most 30 active lessons.** Once there are 30, a new lesson must merge with or replace an
  existing one. A merged lesson keeps one of its numbers and lists the others in its heading
  ("includes L18"); every number that loses its heading gets a line under "Retired and merged
  numbers". Numbers are never reused, because they're cited across the repo.
- **Rules, not history:** a lesson is its rule, a short "Why" (one or two lines), and any how-to the
  rule needs. Where and when it was seen lives in git, not in this file: no "Seen in" or "Again in"
  lines.
- **Checked automatically:** a lesson that `scripts/design-lint.mjs` fully checks keeps only its
  one-line rule plus "Checked automatically (<check name>)". Parts the lint can't check stay written.
- **Retiring:** a lesson not seen in any review for 30 days can be retired: drop its heading and its
  self-check line, and list it under "Retired and merged numbers".
- **Principles first:** every lesson is a concrete check for one of the principles in
  `docs/principles.md`. A new lesson that fits no principle goes to the owner as a possible new
  principle.
- **Never** show this file to the reviewers. They review cold; this file only changes what we do
  before they look.

Lessons marked **Checked automatically** fail `npm run lint` (scripts/design-lint.mjs).

## Quick-fix checklist

For a quick fix (design-review skill, "Keep small things small"), this list is all you need. Check
the changed screen once at phone and once at desktop, in light, plus one dark shot. Read the full
lessons below only for mock-ups and full builds.

- [ ] **L5** Words match what the rest of the app calls the same thing; brand voice followed; every button and link says what it will do, in people's words ("Check in", not "Mark in")
- [ ] **Spacing** By 4s on the ladder in docs/DESIGN.md (Spacing); `npm run lint` passes the spacing check
- [ ] **L8** Nothing on screen promises what the code doesn't do
- [ ] **L6** Dark mode still readable; greyed-out still looks greyed out
- [ ] **L12** 44 px targets, nothing scrolls sideways on a phone
- [ ] **L13** Still one filled button; anything destructive is apart and confirmed
- [ ] **L14** No emoji
- [ ] **L15** Looks like its sibling pages
- [ ] **L49** Any email the fix touches is on the admin emails list
- [ ] `npm run lint` passes (includes the automatic checks)

---

## L1. One fact, one source (includes L26, L38)
Every count or status (bands registered, spots filled, ready jobs, plan state) is worked out once per page and shown
from that one result. Don't repeat the same fact in three places; repeat a **link** to it instead.
- **Same word, same count:** if two cards say "invited", they count the same people. Define the count once, in one
  helper, and say what it is ("invited who haven't registered").
- **Limits:** a limit's rule is written once (in `src/lib/team-words.ts` or the database message) and every screen,
  window, and email quotes it.
- **One state, one value:** a person's or a shift's state comes from one value, and every card, bar, and question
  shows that value. A choice that can't change anything isn't offered. A banner belongs to the page where its change
  happened, and the who line and the confirm button count the same people.
- **One unit:** a card's headline and its tiles count the same kind of thing. Totals of places to fill are "spots"
  ("17 of 25 spots filled"); a count of kinds of thing says so in its own line ("4 items still need someone"). A
  number that tells people what to do says what it's for ("remove 4 more to make room for someone new"), and one thing
  has one word.
- **Mock-ups:** every count, time, and "N directors" comes from the same sample data, worked out the way the app would
  (the schedule from `roomTimes()`, counts from the list on screen). Sample data follows one timeline and adds up row
  by row; screens that show the same moment agree, and the story across screens (which shift, its times) is checked
  like the numbers.
- **Why:** the moment two numbers disagree, people trust neither; a sample that doesn't add up hides whether the rule
  or the sample is wrong.
- **Check:** for each number, point to where it comes from, and check it against every other screen; every number on a
  card can be read aloud with the same noun after it.

## L2. Design every state, not just the happy one
For each screen, show: empty, first time (no history), in progress, saved, **failed**, already done (invited,
registered), full, closed and reopened, ended or past, and the blocked version.
- **Expired:** anything with an end date (a link, an invitation, a pass) has its own expired look: its own badge word,
  and only the actions that still work.
- **Print:** a record people print has its print state drawn too.
- **Half-done:** a half-done state (saved but not sent) is drawn where people look again, the list row, and stays
  until it's done ("invitation not sent · Send again").
- **Through the day:** for a page that changes through the day, draw its main action for each state (before, during,
  between, after the last, nothing booked, over) and check the biggest button still matches the job.
- **Unanswered:** every choice box that can be left unanswered has its "left unanswered" result drawn, and every
  answer switch shows what's kept.
- **Finishes later:** when something finishes later (a held tap, a queued send), its done and not-done states ship
  with it, never as a Later: what's waiting and how many, sending, sent, and failed. Left as polish, they come back
  after the PR is open.
- **Why:** the missing state is where people get stuck, and builders guess it differently.

## L3. Saving never loses work
Automatic saving shows **Saving…, Saved, Couldn't save (Retry)**, and **typed but not added**. Leaving waits for
pending saves; if one failed, stay and say which field. Mark the failed field itself, not only the bar. Save one field
at a time, so two co-hosts don't undo each other.
- The failed box stays red *while it has focus* (`aria-invalid` plus an important border). Offer Retry only when trying
  again can work (a dropped connection), and name the connection. Check a value's format before saving; say what's
  wrong when the person leaves the box, never while they type.
- Nothing typed is added or saved on leaving the box: it waits for Add, and leaving the page asks. Filling in from
  somewhere else (a previous contest) never replaces typed values without asking, naming each field. A request
  waiting for signal is kept on the device until sent, and re-sent only after a fresh bot check.
- Every open box (a note, a rename, a new list) counts as unsaved. The bar says what's waiting ("Note not saved"), and
  Next saves it before moving on; when it can't save, the bar says why ("Fix the name first").
- Every way out (Next and each of its branches, the step links, Back, the phone's Back, tapping outside, Close) does
  the same thing with an open box, in the same words. List every way out and test each.
- A drawer with anything typed or chosen asks "Discard this …?" inside the same drawer, with "Keep editing" first,
  before tap-outside, Back, or Close closes it. A leave question always offers "Keep editing", and Escape keeps editing.
- **Build with:** `src/components/pending-edits.ts` (`setPending`, `useLeaveGuard`). In a window, `SetupDrawer` asks by itself (`guard`, on by default); turn it off only where nothing can be lost (picks that apply as made, a form that stays on the page while closed and keeps its typing, a window that already sent) or the page asks its own way.
- **Why:** "Saved" while something wasn't is the worst kind of surprise.

## L4. The screen's rules are the database's rules
Anything the page says can't happen ("publishing needs a deadline", "can't delete a job with sign-ups", "can't remove a
classification with bands") is refused by the database, with a case in `supabase/tests/security_test.sql`. Hiding a
button is not enforcement.
- **Every date and number has limits:** a date picker gets `min`/`max` and the database agrees (a deadline before the
  event); an empty number box is not 0; a limit can't drop below what people already signed up for.
- Every path that gives something back (resend, re-invite, undo) runs the same check as the first time, with its own
  test.
- Every new "fix it" action goes through one database function that checks what the screen checks (duplicates,
  length), saves only the field changed, and has a security test; fixing an email that a link was sent to changes the
  old link in the same step.
- **Why:** a second tab, a co-host, or an old link goes around the page.

## L5. One word per thing, one thing per word
Pick one name and use it everywhere: in buttons, headings, emails, and the website. Never reuse a word for two things
on one screen.
- **Before naming:** check `docs/brand-voice.md` and grep the app for the word. A state the app already names
  (offline, loading, closed) uses that name ("Offline", decision 20).
- Name each side by who it's for: "Volunteer check-in", "Band check-in stop".
- Every button and link says what will happen when it's tapped, in the words people use: "Check in", not "Mark in"
  (owner, 2026-12-12).
- A page has one name, used on every button and link that opens it; a button's words name the page it opens. Across
  kinds of event, the same step has the same name, and a section on the event page is named like the step it opens.
- When one button does two things, no other step may offer either one again, and "publish" always names its object.
- One email, one name, with what's in it listed once.
- "Close" means sign-ups stay; a cancel email says "stopped taking". Choices that remove say "Just from"; choices that
  keep say "only".
- Messages shared between pages name what's on every page that shows them ("on their invitation").
- **Why:** people act on words, not on our intentions.
- **Check:** in each drawer or card, read every verb and noun once more for a second meaning.

## L6. Dark mode: muted text is white (includes L27)
In dark mode `--muted` is pure white, so anything that relies on grey looks live or filled in.
- Greyed-out controls use `text-disabled` and a dashed border, plus a reason in words. **Checked automatically**
  (muted-disabled; covers `placeholder:text-muted` and `aria-disabled:text-muted` too, even outside `className=`).
- Text on red buttons uses `text-danger-foreground`, never white. **Checked automatically** (white-on-danger).
- Example text in an empty box is visibly quieter than a typed answer in light and dark (a softer color plus italics);
  long examples move under the box as help.
- Checkboxes and radios follow `color-scheme` and the brand accent.
- Outlined buttons use `border-field-border` (3:1 or more), not `border-border`; a window never matches the page
  behind it.
- **Why:** an empty box that looks filled gets skipped, or published empty.
- **Check:** look at the dark screenshot of every screen before a review; every empty box reads as empty at a glance.

## L7. Don't fade things people can still use (includes L33)
Fading means "you can't". If it still works (an ended shift, a ready card), keep it full strength and add a word like
"Ended". Only disabled controls fade, and they say why. **Checked automatically** (faded-container).
- **Not ready** has one look: the button keeps its shape with a solid muted fill, on whenever a tap would stop the
  person and nowhere else. Dashed outlines mean open or empty slots only.
- An unavailable choice stays focusable (`aria-disabled`, not `disabled`) and says why in a line outside it, so
  keyboard and screen-reader users hear the reason too; it drops the radio and leads with "Not available:".
- A Save with nothing to save isn't shown at all, rather than shown faded.
- "Back" only says "Back to review" once the review has been reached; before that it names the step it returns to.
- Focus rings change at once (no transition), and screenshots wait for button transitions to finish, or a ready button
  is captured mid-fade and reads as "not ready".

## L8. Promise only what the app does (includes L47)
Every claim on a screen, in an email, or on the website must be true in the code today: "one tap", "directions", "in
one step", "the order is filled in", "add a plan", "last year's contest".
- Promises that depend on a package or role say so, or are read from the code.
- A privacy sentence gets the same check as a feature claim: find the policy that keeps it. Any new way data leaves the
  app updates every promise about who sees it, on the form and the privacy page, in the same change.
- An email or deletion promise lists every email that can come and the real date, read from `src/lib/system-emails.ts`
  and the clean-up; "Nothing else" only after that list (trust signals, 2026-12-17: five of six reviewers).
- A status names what the app saw ("Not checked in"), never what it infers ("Didn't come").
- After an Undo or any other way back, re-read every message about the thing undone; each must still be true.
- **Before filing a finding, proposing a change, saying "nothing covers it", or telling the owner how something works
  today:** read the code path, page and database both, and check every place a choice is recorded: docs/design-decisions,
  the approved mock-ups (an approved picture is the decision), issues (open and closed) and PRs with their comments,
  migrations (grep for the table or function), code comments that cite an owner decision, and specs. Quote what you
  found. When a choice turns up only outside the log, write it into the log.
- Before telling the owner something now works everywhere ("every question starts on its way out"), check every place
  it applies, not one example (shared window, 2026-12-14: only some did).
- **Why:** a broken promise costs more trust than a modest one earns, and re-asking a settled choice costs the owner's.
- **Check:** for each promise, find the code that keeps it.

## L9. Warnings are earned
Amber and warning icons only for things that are due soon or block the current step. Anything else is a calm "Before
contest day" item with a due date and the reason for the date.
- Waiting on someone else is neutral, never amber; amber means you need to act.
- Where you are is never a warning; amber is for a step you've been to that still needs something.
- **Why:** warnings that cry wolf get ignored when one matters.

## L10. No doors to empty rooms, no dead ends (includes L30)
Don't offer a link or action before there's something behind it (a volunteer link with no jobs, "Move people" with no
move page, a step link before the step exists). Every blocked state names the one missing thing and gives one button
to fix it (an instruction like "Add a shift first" or "clear the search" comes with its link or Clear button).
- **Good model:** "Not ready to publish yet. Publishing needs a registration deadline. Everything else can wait. [Add a
  deadline]"
- A button that can't be offered leaves its reason in its place ("Free a team spot to invite again"). An email link
  always shows the address as text beside it.
- Every state someone can enter, including after publishing and after choosing to close something, shows that state
  and a way out and back ("← <event name>", "Reopen item sign-up"). A part that's unchecked never appears by name on
  any page.
- Anything that blocks publishing, or asks someone to fill something in, links to a visible, editable box with the
  thing selected, counted under the page where that box lives.
- **Why:** a blocker with no reachable box is a dead end that only deleting things can clear.
- **Check:** for every blocker, follow its link at phone and desktop; the box is on screen, editable, and named the
  same.

## L11. Show who gets emailed before anything is sent (includes L50)
Before an email goes out, the sender can see and untick every recipient. Mark people already emailed. Say "Sending…"
until it's sent, and show what couldn't be delivered. Sending again never breaks the link in an earlier email.
- No list of recipients scrolls inside its own box, and the question before sending names them. Claim each email
  before sending, so two senders never double up.
- Anyone the app can't email stays named, with their phone if there is one, in the message that stays until
  dismissed; nobody has to remember a name from a drawer that closed.
- The name and count shown come from the same query that sends, and the result line says what was actually queued.
- **Mention email only when someone would expect it:** (a) the organizer is choosing whether to email ("Save and email
  2 families" or "I'll contact them myself"), or (b) people affected by a change would reasonably expect to be told
  (families who booked, when the room changes, the page is unpublished, or the event is deleted: "keep their times and
  aren't told it's unpublished"). Everywhere else (publishing, publishing again, the published note, a bar while
  editing with nobody signed up, opening sign-up, duplicating), say nothing about email. L8 and L42 still hold.
- **Why:** a wrong or doubled email can't be taken back; and telling people what we aren't doing, when they never
  expected it, adds words and worry (owner: "It's like saying water is gluten free").

## L12. Phone basics
Buttons and links people tap are 44 px tall with 14 px words. **Checked automatically** (small-control). Status is
said in words, never by color alone (keep "✓ Done" on phones). No sideways scrolling, tables included; long words and
links wrap cleanly; tab rows don't wrap into two rows.
- A row of tabs or anything that scrolls sideways never hides items or their status. A screen with many items (jobs,
  stations, shifts, volunteers) gets, on phones, an overview list that shows every item's status, with a "Needs work"
  filter (and a total where it helps, like "31 of 52 spots filled"). See
  docs/design-decisions/2026-12-06-mobile-standards.md.
- A long page of people or events puts what needs someone at the top ("Needs you · 2", shown only when something
  waits); a folded card says "· 1 needs you".
- Every row link has a 44 px tap area, and a link that repeats down a list has a spoken name with its row's name
  ("Rename Casserole (1 pan)").

## L13. One main action; keep destructive actions apart (includes L17)
One filled button per view. Delete and close sit away from it, in red, with a confirmation that says what happens to
the people involved (and offers the way back, like "You can reopen it").
- One confirm window per page (question as title, bullets, an outlined way out that names what you keep, red for
  anything that takes access away), passed `danger` explicitly, never guessed from the words.
- Anything that removes a person or sends an email asks in place first and names both ("Release Ava L.'s spot? We'll
  email Grace Lin…").
- The one filled button lives in the pinned bar; a card may explain, but never holds a second copy of the main action.
  A page's one main button keeps its fill (`data-solid`) and says what's missing when tapped early; the gray "not
  ready" fill is for secondary submits only.
- When a step is ready, the button that finishes it moves to the top of the page, not below the cards. While it isn't
  ready, the same spot names what's missing, with one button to fix it. One prompt for "what next", not four.
- **Check:** on each screen, name the one filled button and say what it fixes; if it leaves the page, it's wrong.

## L14. Line icons, not emoji
Use `LineIcon` and `IconTile` (src/components/line-icon.tsx). **Checked automatically** (emoji).

## L15. The same kind of page looks the same (includes L18, L23, L24)
Setup steps share one layout: back link, step bar, title, then the card. Footers share one pattern: status on the
left, one button on the right. Status lines, badges, and notes use one style each.
- Every event type sets up with the same stepped shell; a type that hasn't moved to it yet is listed as a known gap,
  not left to be found in review.
- One field has one label and one control wherever it's edited.
- A flow's first screen, before the item exists, shows the same step bar, back link, and title as the steps after it,
  with step 1 "Now" and the rest "Not yet", so filling it in never feels like the whole job.
- **One tracker:** while something is being set up, the step bar is the only progress tracker: no checklist panel
  beside it, and a settings menu is a plain menu (no done circles, no "Optional" under items). A "Back" link never
  jumps forward: step pages don't carry "Back to [event]".
- **One save model:** sibling steps all save themselves with the same bar (status left, Next up right), or all use a
  Save button. This holds within one page too: a card on a self-saving page saves itself. A page that saves by button
  says why only once there's something to save, and never shows a grey Save.

## L16. Say who can see personal details
Wherever a phone number, email, or child's details are entered or shown, say in one line who sees them and when.
Defaults filled in from someone's profile are suggestions until saved.
- One sentence about who sees what, quoted everywhere.
- Check the database's read rules before writing the line: read the newest migration that defines the rule, not the
  built words about it.

## L19. A state that depends on a date is a state everywhere (includes L31, L36)
When something can be "scheduled" or "opens later", every badge, button, count, email, and background job says so. No
screen falls back to the open or closed wording, and no button acts on a state that hasn't started (no "Close" before
it opens). Moving the date, or starting early, also moves everything waiting on it.
- Before the day, show what's coming read-only with when to come back (no form); the database keeps the date's rules
  (a day only while switched on, inside the event's limits) and moves it with the dates.
- Anything that ends on a timer refreshes the page when it ends, so every line about it changes together, and focus
  moves somewhere sensible if it was on the part that went away.
- **Dated words:** any promise with an end date ("free through …", "Join the pilot") switches on that date everywhere
  it appears: every public page, the header, FAQs and their search data, in-app lines, and admin labels. A switch the
  owner flips never claims to change words that change on their own.
- **After anything ends:** when a free period, trial, or plan ends, every screen names the package the account is on
  now ("Your package: Free") and lists that package's contents and limits from its own data; what ended is one quiet
  line, said once, with no red or amber. Offer accounts get the offer's words, never the pilot's, on banners and admin
  badges too.
- **Why:** a page read after the date otherwise promises something that has ended.
- **Check:** move the date back locally and read every public page with the switch on and off, and grep for the date;
  move an account's free-through date into the past and read the dashboard, Account page, and admin row.

## L20. Reorder arrows stay put and say what they moved
Up and down arrows sit in two fixed columns (an unusable one keeps its space), look like buttons, carry their name on
the button ("Move Parking earlier"), and after a move say where it went and keep focus on that item.

## L21. Pinned bars, panels, and the keyboard never hide content (includes L40)
A bar pinned to the screen leaves room under everything after it (the footer included), and keyboard focus stops above
it (`scroll-padding`, at least the bar's height measured at 390 px). A panel that scrolls on its own fits the visible
screen, keeps its heading pinned, and shows a fade with "More below" while there's more; scroll edges fade.
- **Phone keyboard:** it's a layer over the bottom of the page. The page keeps its full height (Android Chrome), or
  keeps it and scrolls under the keyboard (iPhone Safari), so anything pinned to the page's bottom edge ends up under
  it. A drawer sits on the keyboard's top edge with its main button in view; a pinned bar sits on it at one line; a
  multi-screen drawer keeps its question in view; the keyboard's Next moves through the boxes in screen order and the
  last box does the main action. See docs/design-specs/2026-12-07-keyboard.md.
- Any box that opens in place scrolls itself, its error, its help text, and its buttons above the pinned bar and
  keyboard.
- Keyboard behavior for phones runs only on touch screens (`pointer: coarse`), checked at 1024 px against main so a
  laptop's Enter is unchanged. When the main action isn't ready, Enter goes to the first missing box, and the key's
  word says what it will do.
- **Why:** content under a pinned bar or keyboard looks like the end of the page, and with no visible way forward
  people think they're stuck.
- **Check:** Tab to a box just under each pinned bar. Imitate the keyboard by covering the bottom 300 px of a
  390 × 844 page, never by making the window shorter (that shortens the page too, so it always passes); try the last
  row of the longest list, not the first, and the phone on its side (844 × 390). Then check on a real Android phone
  and a real iPhone before sign-off.

## L25. Product pictures match the words beside them
Every screenshot on the website shows what its words describe, in the audience's own world (a potluck page for
potlucks, not a band contest), as the people it describes really see it (a volunteer's view never shows an organizer's
"Sign out"), and is cropped on white space, never through a button, a word, or a list.
- **Why:** a picture that contradicts the copy, or looks broken, undoes the promise next to it.
- **Check:** open each screenshot at phone width next to its section, top and bottom edges included.

## L32. A cheaper option says what it covers
A suggested cheaper choice says what it covers and what it doesn't: "for one event", "one at a time", the team that
comes with it. Yearly and one-time prices are never added into one "a year" total.
- **Why:** a busy organizer reads the price and the badge, not the math, and finds the gap on event week.
- **Check:** for each suggested option, read it as someone who runs that kind of event every month; is anything
  missing?

## L34. Numbers say how old they are, and are counted where the data lives (includes L28)
A number that changes on the day ("67 of 155 checked in") always says when it was read ("Updated 1:35 PM"), reloads
when the page comes back to the front, and switches to "Offline · numbers are from 1:35 PM" with no live links around
it. Every total is counted in the database, never by fetching rows and counting them on the page: the API quietly
stops at 1,000 rows. One count, one helper, every page that says it. Past or folded sections load their numbers only
when they're opened.
- **Records:** a page people print or save as a record shows whether it's still changing ("Updated 11:15 AM", "In
  progress, as of …" on the printout) until it's final, keeps practice runs out, and doesn't lead with Print while
  it's partial.
- **Why:** a stale number gets acted on, and a printout made mid-way gets filed as the record.

## L35. Focus you can see, and errors people can find (includes L22)
Keyboard focus is a solid 2px brand ring with an offset (at least 3:1 against what's around it), on every input, admin
ones included; a field with a problem turns its border and ring to the danger color. When a form refuses a send, the
list of problems sits at the top of the form, takes focus, and says "Fix the N answers marked below", while each field
keeps its own message.
- A box turns red only after someone leaves it empty or tries to move on, never because a form opened or an option was
  picked. Each red box says why underneath, in words, not color alone.
- Never prefill a choice the person has to make (a day, hours): an empty box is honest; a suggestion gets saved by
  accident.
- **Why:** a faint ring loses keyboard users, and a summary under the button is read last or not at all.
- **Check:** Tab through each form in light and dark; send it empty and see where focus lands.

## L37. Say it once, and short on phones (includes L29)
Sort every line of explaining text three ways before drawing it:
1. **Must act on:** stays visible, at most two lines, answer first. Anything more opens in place under a link such as
   "What you can do".
2. **Read once:** what a role can do, what a license is, who sees these details, and similar. These go behind an ⓘ
   button that opens the text right below it on tap. No hover bubbles or floating popovers. The ⓘ is a real button
   with a name ("About hosts") and a 44 × 44 px target.
3. **Repeats:** cut. Say a thing once, where it's acted on; a warning about an action goes in that action's confirm.

Budget: no paragraph of explaining text over two lines on a 390 px screen, and a section heading carries at most one
line under it. Every fact and rule still exists, just one tap away. Count lines before and after in the spec.
Meet the budget by cutting ideas, never grammar (owner, 2026-12-12): keep whole, clear phrases. Don't clip a phrase,
drop its verb, or swap in shorthand just to save characters; if it won't fit clearly, move it behind the ⓘ.
- **Thumb test for every button** (owner, 2026-12-14): cover the button and ask whether the rest of the window (title,
  what was filled in or picked, the line above it) says what tapping does and who's affected. If not, add one line
  above the button, never more words on it. Reschedule: "We'll email Ava Lopez's family a new invite." above
  "Reschedule"; a lone "Send" needs "Sends to 42 volunteers".
- A list of things to do (places to fix, steps to check) appears once, where it's acted on; other spots get one line
  pointing to it. Each status sentence appears once per screen. One problem shows one error, next to its field. A
  success banner never sits above unfinished work (nothing green above an amber blocker).
- **Why:** long text pushes the action off the first screen; the same list twice reads as two jobs, and green on top
  reads as "done".

## L39. Links show the site once and never break mid-word
A link in a note or instruction shows a short label and the site name once ("Recipe (allrecipes.com)"), and leaves out
"(site)" when the link text already is the site. It breaks only after "/" or ".", keeps a closing ")" that belongs to
the address, and tells screen readers ", opens in a new tab".
- **Build with:** `src/lib/linkify.ts` and `src/components/linkified.tsx`. Never format links by hand.

## L41. A result shows where the person is looking
After an action, its result and its way back (Undo, Copy link, Try again) show where the person's eyes and focus
already are: in the message that confirms the action, or the drawer they're in. A note elsewhere on the page is the
record, not the way back. A title that follows a failure names the failure, never the part that worked.
- A result or reason stays in view after the drawer closes (a line where the row was), a reason is announced from an
  area that is always live, and a blocked action moves focus to the first missing box.
- **Why:** someone who removed the wrong person can't find Undo, and someone who reads "Invitation saved" walks away
  thinking the email went out.
- **Check:** do each action halfway down the longest page at 390 px; the result and its way back are on screen, and
  focus or a screen-reader announcement reaches them.

## L42. Rules and changes reach the people they affect (includes L43)
An age rule, a spot kept for an adult, or any limit on who can take something is shown on the thing itself where
people pick it ("Adults only (18+)", "1 spot left · for an adult"), not discovered after they fill in the form or at
Publish. The organizer's side says it in the same words.
- When something people signed up for changes after publishing (a place, instructions, an age rule), the screen says
  how many are signed up, whether they're told, and offers to tell them. A rule that newcomers must follow but existing
  sign-ups don't stays visible ("3 under 18 signed up before this rule · See who") until it's dealt with.
- **Why:** someone turned away after choosing feels tricked; volunteers keep the confirmation email, not the app, so a
  quiet change sends them to the old spot.
- **Check:** for every rule an organizer can set, find where the person it limits sees it before choosing; for each
  editable field on a published page, write down who already has the old value and how they hear.

## L44. Built matches approved, or the difference is the owner's (includes L48)
Every state of an approved mock-up is built as drawn. A builder who can't or won't build it that way logs the
difference as a choice for the owner; nothing approved is quietly dropped or changed (a field made required, a button
left out, a published view never built). A status word is part of the approved picture: "Saved" must mean saved.
- **Batches the owner approves:** when asking the owner to approve a list of fixes, name on its own anything people
  would newly see (a countdown, a new layout, a new line of words), so a "Yes" to the list never approves something
  the owner hasn't noticed.
- **Reusing a built design:** when a piece reuses a design the owner already approved and merged, the panel still
  reviews every screen cold and flags the shared parts too. Before reporting, sort: fix what's new to this piece and any
  words that say something untrue; send shared findings to one issue for the owner to schedule. Say up front, in the
  scope, that shared parts aren't being redesigned.
- **Drawn on today's page:** a change to an existing page is mocked up on a screenshot of that page as it is today,
  for the kind of event it's for, keeping its components; the build checks that each new button actually shows for
  that kind of event (a page can skip a whole section for one kind). Drawn from memory, a control can land where
  nobody sees it.
- **Why:** the owner approves pictures; a built page that differs undoes a decision without asking, and a long list
  about already-approved parts surprises the owner.
- **Check:** open every `mock-vs-built` pair and list each difference; each is fixed or logged as a builder choice. For
  each finding, ask "would this also change a page already merged?" If yes and it isn't untrue words or a bug, it goes
  to the shared issue.

## L45. Show a step when a choice is full; skip it when there's only one (includes L46)
When a step offers choices and one has nothing left, still show the step, with that choice saying plainly that it's
full ("Every item is covered"). But if a list step would show a single row, open that row's page instead: a one-row
list is an extra tap that asks nothing.
- **Why:** owner, 2026-12-09: jumping past a screen looks like the app moved on its own, and people new to technology
  lose their place; a middle page with one choice is just in the way.
- **Check:** for every route that depends on what's left, no state skips a screen the person saw before. For every list
  or choice step, draw it with exactly one row; if that row is the only way on, skip the step, and the page you land on
  still has the way back and the context the skipped step gave ("Signing up:").

## L49. Every email the platform sends is on the admin emails list
Any email or message the platform sends on its own (confirmations, reminders, invites, cancellations, updates) is
listed in `src/lib/system-emails.ts`, so it shows on /admin/emails with a plain "Who gets it" line and wording an admin
can change. The sender reads the saved wording (`customWords`/`loadSystemEmail`) and falls back to the built-in words.
A new email isn't done until it's on that list.
- **Why:** the admin list is where the owner sees and checks everything people receive. An email missing from it is
  one nobody can find, review, or reword.

## Retired and merged numbers

These numbers no longer have their own heading. Don't reuse them.

- L17: merged into L13
- L18: merged into L15
- L22: merged into L35
- L23: merged into L15
- L24: merged into L15
- L26: merged into L1
- L27: merged into L6
- L28: merged into L34
- L29: merged into L37
- L30: merged into L10
- L31: merged into L19
- L33: merged into L7
- L36: merged into L19
- L38: merged into L1
- L40: merged into L21
- L43: merged into L42
- L46: merged into L45
- L47: merged into L8
- L48: merged into L44
- L50: merged into L11

## Self-check before a review

Go through every screen, in light **and dark**, at phone **and** desktop. Fix anything that fails
before the panel sees it.

- [ ] **L1** Every number agrees with every other number, on this screen and the others; each comes from one helper or one value; every number on a card has the same noun after it, totals say "spots"; mock-up numbers and the story across screens are worked out from the sample data
- [ ] **L2** Empty, first-time, failed, already-done, expired, half-done, closed, blocked, print, and through-the-day states exist; every unanswered choice has its result; anything that finishes later ships its waiting, sent, and failed states with it
- [ ] **L3** Saving shows its states; nothing typed can be lost by any way out (Next, step links, Back, the phone's Back, tapping outside a drawer)
- [ ] **L4** Every "can't" on screen has a database rule and a security test (or is planned); every give-back path runs the same check
- [ ] **L5** No word means two things; no thing has two names (in emails too: "closed" never means canceled); every button says what it will do, in people's words
- [ ] **L6** Dark mode: greyed-out looks greyed out, empty boxes look empty (in light too), red buttons readable
- [ ] **L7** Nothing faded that still works; one not-ready look; unavailable choices stay focusable with the reason outside; Back names where it goes
- [ ] **Spacing** Every gap by 4s on the ladder in docs/DESIGN.md (Spacing), from the shared parts; `npm run lint` passes the spacing check
- [ ] **L8** Every promise is true in the code; findings and "how it works today" checked against the code and every place a choice is recorded, and quoted
- [ ] **L9** Amber only for what's due or blocking
- [ ] **L10** No link to an empty page; every blocker names its fix and links to a visible, editable box, counted under its own page
- [ ] **L11** Recipients visible before sending; re-sends keep old links working; people who can't be emailed stay named after the confirm; email mentioned only where the organizer chooses to send one, or affected people would expect one
- [ ] **L12** 44 px targets, status in words on phones, no sideways scroll; nothing (items or status) hidden in a sideways row; many items get a phone overview list with a "Needs work" filter
- [ ] **L13** One filled button, in the pinned bar; a ready step's action at the top, a blocked one names its fix there; destructive actions apart and confirmed
- [ ] **L14** No emoji
- [ ] **L15** Same layout as its sibling pages; first screen is step 1; the step bar is the only tracker; Back never jumps forward; sibling steps save the same way, with Next in the same place
- [ ] **L16** Personal details say who sees them, checked against the newest migration
- [ ] **L19** Every date-based state (opens later, scheduled) shows on every badge, button, and job; a timer that ends refreshes the page; every dated promise switches on its date on every page; after anything ends, the account sees the package it's on now, once, calmly, in the offer's own words
- [ ] **L20** Reorder arrows in fixed columns, named on the button, and confirm the move
- [ ] **L21** Nothing under a pinned bar (end of page, keyboard focus); a scrolling panel keeps its heading and says "More below"; keyboard checked as a 300 px cover over a 390 × 844 page (not a shorter window): the focused box, its label, and the main button all show above it; a multi-screen drawer keeps its question; Next goes through the boxes in order; on its side (844 × 390) too; a laptop's Enter unchanged
- [ ] **L25** Every screenshot matches its words, is seen as its people see it, and is cropped on white space
- [ ] **L32** Every cheaper option says what it covers and keeps yearly and one-time apart
- [ ] **L34** Live numbers say when they were read; every total is counted in the database; a printable record says when it's still changing, and is final only when the app says so
- [ ] **L35** Focus ring solid and offset everywhere; nothing red until someone has had a go, with the reason in words; no prefilled choices; a refused form's problem list is at the top and takes focus
- [ ] **L37** Every button passes the thumb test (the window says what it does and who's affected, the button stays a word or two); act-on text at most two lines, in whole, clear phrases (cut ideas, not grammar); read-once text behind an ⓘ that opens in place; no repeats; line counts in the spec; each list and status once, one error per problem, no green above a blocker
- [ ] **L39** Links use the shared helper: short label, site once, no mid-word break, new-tab warning
- [ ] **L41** After each action, the result and its Undo or next step show where the person is looking; a failure's title names the failure
- [ ] **L42** Every rule shows where the people it limits choose, in the same words the organizer set; every change after publishing says who already signed up and whether they're told; rules that leave old sign-ups in place stay visible until dealt with
- [ ] **L44** Every mock-up-vs-built pair compared; each difference fixed or logged as a builder choice for the owner; findings on shared, already-merged parts go to one issue; each new button shows for the event kind it's for, checked on today's page
- [ ] **L45** A full choice still shows its step, labeled full; a step with only one choice is skipped, keeping the way back and context
- [ ] **L49** Every email the change sends is on the admin emails list (src/lib/system-emails.ts) and uses its saved wording
- [ ] `npm run lint` passes (includes the automatic checks)
