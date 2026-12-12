# Design lessons

What the design review panel keeps finding, written as rules so we stop getting dinged for the
same thing twice. Each lesson came from at least two reviews (listed under "Seen in").

**How this file is used** (see `.claude/skills/design-review/SKILL.md`):
- **Before** mocking up or building anything people see: read it.
- **Before** every panel or light check: go through the self-check at the end, and fix what fails.
- **After** every review: a finding seen for the second time becomes a lesson here. A lesson that
  gets dinged again gets a sharper rule, or an automatic check.
- **Never** show this file to the reviewers. They review cold; this file only changes what we do
  before they look.

Lessons marked **Checked automatically** fail `npm run lint` (scripts/design-lint.mjs).

---

## L1. One fact, one source
Every count or status (bands registered, spots filled, ready jobs, plan state) is worked out once
per page and shown from that one result. Don't repeat the same fact in three places; repeat a
**link** to it instead.
- **Why:** the moment two numbers disagree, people trust neither.
- **Seen in:** event setup (four different step counts), My events (three names for what ended),
  volunteer jobs v1 (totals: "2 of 8" vs "2 of 20"), band contest v2 ("0 bands" next to
  "12 registered", 8 of 8 reviewers), band PR3 ("2 already invited" in one card, "1 of 3 invited"
  in the next: both true, counted differently, 4 of 4 reviewers), My team mock-ups 2026-12-06 ("Free includes 2" next to
  "get down to 1 by removing 5" with no reason given, 5 of 5; an expired invitation counted in the total).
- **Same word, same count:** if two cards say "invited", they count the same people. Define the
  count once, in one helper, and say what it is ("invited who haven't registered").
- **Mock-ups too:** sample data follows one timeline. Check every number against every other screen.
- **Again in:** My team mock-ups and built pages (team spots: "invitations count until they're
  accepted" next to a rule where accepting keeps the spot; the built "8 of 8" sample showed 6 rows).
  **Sharper rule:** a limit's rule is written once (in `src/lib/team-words.ts` or the database
  message) and every screen, window, and email quotes it. Sample data adds up row by row.
- **Again in:** sign-up start light check, 2026-12-10 (a shift the box said "can't go to Sam" was drawn as "✓ 1 shift
  picked" with "Sam: 1 shift picked" in the bar, 5 of 5; "who" stated by the who line, a banner, and a question whose
  options contradicted both, 4 of 5). **Sharper rule:** a person's or a shift's state comes from one value, and every
  card, bar, and question shows that value. A choice that can't change anything isn't offered.
- **Again in:** sign-up start round 3, 2026-12-10 (a banner kept saying "Your shift goes to your child" on pages where
  the shift couldn't; the who line said "Sam" above "Confirm sign-up for 2 people"; 5 of 5). **Sharper rule:** a banner
  belongs to the page where its change happened, and the who line and the confirm button count the same people.

## L2. Design every state, not just the happy one
For each screen, show: empty, first time (no history), in progress, saved, **failed**, already
done (invited, registered), full, closed and reopened, ended or past, and the blocked version.
- **Why:** the missing state is where people get stuck, and builders guess it differently.
- **Seen in:** setup redesign (live with sign-up closed missing), volunteer jobs (failed save,
  name-only), band contest v1 (no first-time host, no close/reopen, no already-invited).
- **Again in:** My team built (an expired invitation looked like a live one and offered Copy link
  for a dead link, 7 of 8 reviewers). Anything with an end date (a link, an invitation, a pass)
  has its own expired look: its own badge word, and only the actions that still work.
- **Again in:** visitor check-in report mock-ups, 2026-11-14 (event-day page, print layout, multi-day, and after
  deletion not drawn, 3 of 8). A record people print needs its **print** state drawn too.
- **Again in:** volunteer fixes mock-ups, 2026-12-08 (a fixed Coordinator email that failed to send went back to
  "invited" once the drawer closed; 3 of 5). **Sharper rule:** a half-done state (saved but not sent) is drawn where
  people look again, the list row, and stays until it's done ("invitation not sent · Send again").
- **Again in:** setup shared fixes round 2, 2026-12-10 (the Today card kept "Run today's meetings" after the last
  meeting and with nobody booked; "Booking open" after the last time; event over still led with Copy link; 4 of 5).
  **Sharper rule:** for a page that changes through the day, draw its main action for each state (before, during,
  between, after the last, nothing booked, over) and check the biggest button still matches the job.
- **Again in:** sign-up start light check, 2026-12-10 (what happens to a moved shift if its box is never answered, and
  whether typed details survive a change of answer, weren't drawn; 4 of 5). **Sharper rule:** every choice box that
  can be left unanswered has its "left unanswered" result drawn, and every answer switch shows what's kept.

## L3. Saving never loses work
Automatic saving shows **Saving…, Saved, Couldn't save (Retry)**, and **typed but not added**.
Leaving waits for pending saves; if one failed, stay and say which field. Mark the failed field
itself, not only the bar. Save one field at a time, so two co-hosts don't undo each other.
- **Why:** "Saved" while something wasn't is the worst kind of surprise.
- **Seen in:** setup redesign v2 and v3 (three kinds of saving), volunteer jobs v3 and v4 (lost
  edits, offline, typed shifts), band contest v1 and v2 (Next up leaves with a failed save), band
  PR 1 built (failed field's red border hidden by the focus ring; "Please try again. Retry"; errors
  shown mid-typing; leaving the box added half-typed text), start from a previous contest (filling
  in from another contest replaced typed times and venue without asking; now asks, naming each field), /tmea
  built check 2026-12-06 (a request waiting for signal was lost when the tab closed, severity 3; now kept on the
  device until sent, and re-sent only after a fresh bot check).
- **Again in:** My team built, 2026-12-08 (tapping outside the Invite drawer, or the phone's Back, threw away a typed
  email and role without asking; consultant). **Sharper rule:** a drawer with anything typed or chosen asks "Discard
  this …?" inside the same drawer, with "Keep editing" first, before tap-outside, Back, or Close closes it.
- **Sharper rules:** the failed box stays red *while it has focus* (`aria-invalid` plus an
  important border). Offer Retry only when trying again can work (a dropped connection), and name
  the connection. Check a value's format before saving; say what's wrong when the person leaves the
  box, never while they type. Nothing typed is added or saved on leaving the box: it waits for Add,
  and leaving the page asks.
- **Build with:** `src/components/pending-edits.ts` (`setPending`, `useLeaveGuard`).
- **Again in:** volunteer setup built, part 2 (2026-12-07): a note, list name, or rename was thrown away by Next while
  the bar said "Saved" (consultant, severity 3). **Sharper rule:** every open box (a note, a rename, a new list) counts
  as unsaved. The bar says what's waiting ("Note not saved"), and Next saves it before moving on.
- **Again in:** volunteer fixes mock-ups, 2026-12-08 ("Next saves it" on one rename, "Save it first" on another, and
  "Next saves it" on a duplicate name that can't save; See all steps and ← All jobs not covered; 4 of 5). **Sharper
  rule:** every way out (Next, the step links, Back, the phone's Back) does the same thing with an open box, in the same
  words; when it can't save, the bar says why ("Fix the name first").
- **Again in:** volunteer fixes built, 2026-12-08 (the phone's Back dropped an open name on Items to bring; Next with
  pasted jobs skipped it on Jobs; "Save the new name?" had no way to stay; Engineer, consultant). **Sharper rule:** list
  every way out, including the phone's Back and every Next branch, and test each; a leave question always offers
  "Keep editing", and Escape keeps editing.

## L4. The screen's rules are the database's rules
Anything the page says can't happen ("publishing needs a deadline", "can't delete a job with
sign-ups", "can't remove a classification with bands") is refused by the database, with a case in
`supabase/tests/security_test.sql`. Hiding a button is not enforcement.
- **Why:** a second tab, a co-host, or an old link goes around the page.
- **Seen in:** event setup (drafts went live), setup redesign v3 (hidden jobs), volunteer jobs v1,
  band contest v1 and v2 (publish rule, classifications, reopen), band PR 1 built (any deadline
  date accepted; clearing a number box saved 0).
- **Every date and number has limits:** a date picker gets `min`/`max` and the database agrees
  (a deadline before the event); an empty number box is not 0; a limit can't drop below what
  people already signed up for.
- **Again in:** My team built (resending an expired invitation skipped the team limit; the page
  said past helpers "can't see those events" while the database still let them in).
  **Sharper rule:** every path that gives something back (resend, re-invite, undo) runs the same
  check as the first time, with its own test.
- **Again in:** volunteer fixes mock-ups, 2026-12-08 (item rename had no duplicate or length rule in the database;
  fixing a Coordinator's email needs the old link changed in the same step; Engineer, severity 3). **Sharper rule:**
  every new "fix it" action goes through one database function that checks what the screen checks, saves only the
  field changed, and has a security test.

## L5. One word per thing, one thing per word
Pick one name and use it everywhere: in buttons, headings, emails, and the website. Never reuse
a word for two things on one screen.
- **Why:** people act on words, not on our intentions.
- **Seen in:** "Ready" (job vs event), "Hidden/Draft", "Check-in" (stage, stop, and arriving),
  "Parking" (stop and job), "Import" (three names), "post" vs "publish" the schedule, role names
  ("Volunteer Lead", "Coordinator"), "sign-up" vs "job" on volunteer events.
- **Before naming:** check `docs/brand-voice.md` and grep the app for the word.
- **Again in:** band PR 4 ("Check-in" for volunteers and for bands on one screen, 4 of 4 reviewers).
- **Again in:** positioning pages, 2026-11-10 (one kind called "Family visitor days", "Family visitor day", and
  "Parent & visitor check-in"; "leads", "Volunteer Leads", "Coordinators", and "event team" undefined; 5 of 8).
  Name each side by who it's for: "Volunteer check-in", "Band check-in stop".
- **Also seen in:** band PR 1 built ("Publish and open registration" next to a checklist step
  "Open band registration"; "emailed when you publish" meaning the *schedule*). When one button
  does two things, no other step may offer either one again, and "publish" always names its object.
- **Again in:** volunteer needs re-check, 2026-12-07 (the item cancel email said "closed item sign-up" while the
  drawer's "Close item sign-up instead" meant everyone keeps their sign-up; a leftover "people" next to
  "Volunteers"). "Close" means sign-ups stay; a cancel email says "stopped taking".
- **Again in:** My team mock-ups ("Cancel" for a window and for an invitation) and built ("hosts"
  meaning both the Account Host plus co-hosts and something separate; messages pointing to a
  "Pending" list that only another page has; two names for where Coordinators are added).
  Messages shared between pages name what's on every page that shows them ("on their invitation").
- **Again in:** Meetings as built ("Your meetings" was also "See your meetings", "Meetings list",
  and "Meetings page"; "Manage meetings" opened setup, 7 of 8). **Sharper rule:** a page has one name,
  used on every button and link that opens it; a button's words name the page it opens.
- **Again in:** setup alignment (the volunteer area was "Volunteer Setup" in the step bar and "Jobs and
  shifts" on the card; "Publish" vs "Publish registration"; a card, its button, and a page all called
  "Meeting setup", 7 of 8). **Sharper rule:** across kinds of event, the same step has the same name, and a
  section on the event page is named like the step it opens.
- **Again in:** Meetings final check ("confirmation email" and "calendar invite" for the same email on
  one page, so people expect two; 2 of 3). One email, one name, with what's in it listed once.

- **Again in:** co-hosts of one event as built ("Fall Cleanup Day only" meant "off this event" in Remove and "only
  this event" in Change…, on the same row). Choices that remove say "Just from"; choices that keep say "only".
- **Again in:** My events mock-ups, 2026-12-06 (no connection was "No signal" on the new page and "No connection"
  in the app's auto-refresh line; 4 of 8 on the offline card). The owner chose "Offline" everywhere (decision 20).
  **Sharper rule:** a state the app already names (offline, loading, closed) uses that name; grep before writing a new one.
- **Again in:** volunteer setup built, part 2 ("They see who signs up" read as the volunteers, not the Coordinator) and
  the needs-question light check ("Hide items" and "Hide who" in one drawer; "item sign-up" for both a person's pick
  and the page being open). **Check:** in each drawer or card, read every verb and noun once more for a second meaning.

## L6. Dark mode: muted text is white
In dark mode `--muted` is pure white, so anything that relies on grey looks live or filled in.
- Greyed-out controls use `text-disabled` and a dashed border, plus a reason in words.
  **Checked automatically** (muted-disabled).
- Placeholders must look empty; long example text goes in a hint under the label.
- Text on red buttons uses `text-danger-foreground`, never white. **Checked automatically**
  (white-on-danger).
- Checkboxes and radios follow `color-scheme` and the brand accent.
- **Seen in:** setup redesign v1 and v3, volunteer jobs v3 and v4, band contest v1 and v2.
- **Always:** look at the dark screenshot of every screen before a review.
- **Again in:** My team built (windows the same navy as the page behind them; outlined buttons at
  1.25:1 in light and 1.43:1 in dark). Outlined buttons use `border-field-border` (3:1 or more),
  not `border-border`.
- **Again in:** date and time pickers built (the "Pick a date" hint and locked boxes used `text-muted`,
  so in dark mode an empty box looked filled in). `placeholder:text-muted` and
  `aria-disabled:text-muted` are now **checked automatically** too, even outside `className=`.

## L7. Don't fade things people can still use
Fading means "you can't". If it still works (an ended shift, a ready card), keep it full strength
and add a word like "Ended". Only disabled controls fade, and they say why.
**Checked automatically** (faded-container).
- **Seen in:** volunteer jobs v3 (faint buttons that worked), check-in desk (ended shifts looked
  disabled), badges (Print faded with no reason).
- **Again in:** Meetings final check (the not-ready Book button was a dashed outline, the same as open
  times and a locked choice, 2 of 3). Not ready keeps the button's shape with a solid muted fill;
  dashed outlines mean open or empty slots only.
- **Again in:** sign-up start light check, 2026-12-10 (the main button at 50% opacity on the first screen, grey on 22, fully
  on while a required question was unanswered: three looks for "not ready", 1 of 5 at severity 2, 3 more at 1).
- **Again in:** sign-up start round 3, 2026-12-10 (after one "not ready" look, it still covered only some stopped
  states, 3 of 5). **Rule:** the not-ready look goes on whenever a tap would stop the person, and nowhere else.

## L8. Promise only what the app does
Every claim on a screen, in an email, or on the website must be true in the code today: "one
tap", "directions", "in one step", "the order is filled in", "add a plan", "last year's contest".
- **Why:** a broken promise costs more trust than a modest one earns.
- **Seen in:** setup redesign v1 (plan words), My events ("free" claim), band contest v1 and v2, My team mock-ups
  2026-12-06 ("ask Dana to invite you again" and "Invite again" false on Free; Invite offering roles the database refuses); volunteer setup
  mock-ups 2026-12-06: "Nobody is emailed" while new Coordinators are emailed at once, 4 of 5; "Changes kept here" with no
  offline queue; a draft with no date that the database can't store, Engineer severity 4).
- **Check:** for each promise, find the code that keeps it.
- **Again in:** positioning pages, 2026-11-10 (website said "up to four others" when the product allows six; "leads
  see contact details only on event day" when Volunteer Leads always do; "children's names stay with your team"
  while the public bring list showed under-18 first names; a 2-year history promised on every package). Promises
  that depend on a package or role must say so, or be read from the code.
- **Again in:** My team built ("can't see those events anymore" and "only hosts see these details"
  were both untrue in the database). A privacy sentence gets the same check as a feature claim:
  find the policy that keeps it.
- **Again in:** My team part 3 built ("puts them back as before" while the offer they'd had stayed
  ended, and screens still said they "stopped being a co-host"). **Sharper rule:** after an Undo
  or any other way back, re-read every message about the thing undone; each must still be true.
- **Again in:** visitor check-in report mock-ups, 2026-11-14 ("Didn't come" when the app only knows "not checked in
  here", 4 of 8; a reminder sent to co-hosts whose access had already ended under the privacy page's rule; the form's
  "only the event team sees these details" next to a download for the school's own system). **Sharper rule:** a
  status names what the app saw ("Not checked in"), never what it infers; any new way data leaves the app updates
  every promise about who sees it, on the form and the privacy page, in the same change.
- **Again in:** More options mock-up panel, 2026-12-08 ("Phone numbers show on event day" was true only for
  Coordinators; and Claude told the owner an items list's Adults only "never did anything", checking only the database,
  while the sign-up page enforced it). **Sharper rule:** before telling the owner how something works today, check the
  page and the database both.
- **Again in:** conference setup, 2026-12-09. Claude filed reviewer findings as issues without checking them against
  the code and the decision log (two were already settled by the owner: Free's one conference day, and the
  booked-meeting locks), then told the owner today's app makes the teacher pick an answer when booked meetings no
  longer fit, when it pre-picks one. **Sharper rule:** before filing a finding or describing today's behavior, read
  the code path and grep docs/design-decisions for it; quote the line.

## L9. Warnings are earned
Amber and warning icons only for things that are due soon or block the current step. Anything
else is a calm "Before contest day" item with a due date and the reason for the date.
- **Why:** warnings that cry wolf get ignored when one matters.
- **Seen in:** volunteer jobs (amber marks with no reason), band contest v1 and v2 (check-in stops
  flagged a month early, unexplained "due Mar 6").
- **Again in:** My team part 3 built ("Offer waiting" in amber for a normal pending offer).
  **Sharper rule:** waiting on someone else is neutral, never amber; amber means you need to act.
- **Again in:** setup shared fixes mock-ups (the step you're on shown "◆ Now" in amber, and "◆ Not saved yet" on a
  step nothing was typed into). **Sharper rule:** where you are is never a warning; amber is for a step you've been to
  that still needs something.

## L10. No doors to empty rooms, no dead ends
Don't offer a link or action before there's something behind it (a volunteer link with no jobs,
"Move people" with no move page, a step link before the step exists). Every blocked state names
the one missing thing and gives one button to fix it.
- **Seen in:** setup redesign v2 (Move or remove leads nowhere), volunteer jobs v3 (dead Next),
  band contest v1 ("open later") and v2 (volunteer link before jobs).
- **Good model:** "Not ready to publish yet. Publishing needs a registration deadline. Everything
  else can wait. [Add a deadline]"
- **Again in:** My team built (Invite again disappeared on a full team with no reason; "Ask us
  about a bigger team" was a bare email link that does nothing without a mail app).
  **Sharper rule:** a button that can't be offered leaves its reason in its place ("Free a team
  spot to invite again"). An email link always shows the address as text beside it.
- **Again in:** volunteer setup built, part 2 (published Items to bring had no back link, no step bar, and no button)
  and the needs-question light check ("Close item sign-up instead" had no visible closed state and no way to reopen).
  **Sharper rule:** every state someone can enter, including after publishing and after choosing to close something,
  shows that state and a way out and back ("← <event name>", "Reopen item sign-up").
- **Again in:** volunteer needs built (a closed items-only sign-up page offered "See the shifts"; the Coordinators page
  of an items-only event had no step bar or way on). **Check:** a part that's unchecked never appears by name on any
  page.
- **Again in:** More options built check, 2026-12-08 (import "Add a shift first" with no way to Jobs and shifts; Content, severity 2).
- **Again in:** check-in desk light check, 2026-12-08 (no-match search said "clear the search and pick their job" with no
  Clear button or walk-up rows).

## L11. Show who gets emailed before anything is sent
Before an email goes out, the sender can see and untick every recipient. Mark people already
emailed. Say "Sending…" until it's sent, and show what couldn't be delivered. Sending again never
breaks the link in an earlier email.
- **Seen in:** event setup (try-it events emailing outsiders), My events, band contest v1 (and 14
  more, 8 of 8 reviewers) and v2 (re-sent links, "Sent" too early), band PR 2 built (ticked
  directors hidden in a scrolling box; the question didn't name them; reminders to failed addresses).
- **Sharper rule:** no list of recipients scrolls inside its own box, and the question before
  sending names them. Claim each email before sending, so two senders never double up.
- **Again in:** volunteer needs re-check, 2026-12-07 (the confirm named two people with no email, then the
  message after confirming dropped their names, and their sign-ups were gone; 2 of 2 reviewers, severity 3).
  **Sharper rule:** anyone the app can't email stays named, with their phone if there is one, in the message
  that stays until dismissed. The person must never have to remember a name from a drawer that closed.
- **Again in:** More options built check, 2026-12-08 (Release spot named the adult but emailed the teen, and said "was
  emailed" when nothing went; "Email the N volunteers" offered before publishing; after saving, only screen readers heard
  who was emailed; severity 2). **Sharper rule:** the name and count shown come from the same query that sends, and the
  result line says what was actually queued.

## L12. Phone basics
Buttons and links people tap are 44 px tall with 14 px words. **Checked automatically**
(small-control). Status is said in words, never by color alone (keep "✓ Done" on phones). No
sideways scrolling; long words and links wrap cleanly; tab rows don't wrap into two rows.
- **Seen in:** every review.
- **Sharper rule (owner, 2026-12-06):** a row of tabs or anything that scrolls sideways never hides
  items or their status. A screen with many items (jobs, stations, shifts, volunteers) gets, on
  phones, an overview list that shows every item's status, with a "Needs work" filter (and a total
  where it helps, like "31 of 52 spots filled"). See docs/design-decisions/2026-12-06-mobile-standards.md.
  A long page of people or events puts what needs someone at the top ("Needs you · 2", shown only when something
  waits); a folded card says "· 1 needs you". Seen again in My team mock-ups 2026-12-06 (an expired invitation and an
  empty job about 2,400 px down, 3 of 5).
- **Again in:** volunteer fixes mock-ups, 2026-12-08 (text links about 20 px tall, "Undo" 40 px from "Open it";
  "Rename, Rename, Rename" and five "Change" links to a screen reader; UI, UX, consultant). **Sharper rule:** every
  row link has a 44 px tap area, and a link that repeats down a list has a spoken name with its row's name
  ("Rename Casserole (1 pan)").
- **Again in:** More options built check, 2026-12-08 (the import preview and problem tables scrolled sideways at 390;
  severity 2).

## L13. One main action; keep destructive actions apart
One filled button per view. Delete and close sit away from it, in red, with a confirmation that
says what happens to the people involved (and offers the way back, like "You can reopen it").
- **Seen in:** volunteer jobs (Delete job next to Add another job), check-in desk, band contest
  v1 and v2 (Close registration).
- **Again in:** My team mock-ups (too many red buttons) and built (two window styles; "Leave this
  event" blue while "Cancel invitation" was red; three different ways out). **Sharper rule:** one
  confirm window per page (question as title, bullets, an outlined way out that names what you
  keep, red for anything that takes access away), passed `danger` explicitly, never guessed from
  the words.
- **Again in:** the needs-question mock-ups (Publish blocked had a filled button in the card and an outlined one in the
  bar; an empty Items step had no filled button at all) and part 2 built. **Sharper rule:** the one filled button lives
  in the pinned bar; a card may explain, but never holds a second copy of the main action.
- **Again in:** volunteer needs built (the sign-up page's "Review and confirm" turned gray like a switched-off button
  while the form still had empty boxes). **Sharper rule:** a page's one main button keeps its fill (`data-solid`) and
  says what's missing when tapped early; the gray "not ready" fill is for secondary submits only.
- **Again in:** volunteer needs built (2026-12-07): the sign-up page's "Review and confirm" was gray like the button
  beside it; the can't-publish bar's filled button opened another event; no filled button while a note was open.
  **Check:** on each screen, name the one filled button and say what it fixes; if it leaves the page, it's wrong.
- **Again in:** More options light check, 2026-12-08 ("Release spot" took a teen off a shift and emailed, in one tap,
  on a phone roster; severity 3). **Sharper rule:** anything that removes a person or sends an email asks in place
  first and names both ("Release Ava L.'s spot? We'll email Grace Lin…").

## L14. Line icons, not emoji
Use `LineIcon` and `IconTile` (src/components/line-icon.tsx). **Checked automatically** (emoji).

## L15. The same kind of page looks the same
Setup steps share one layout: back link, step bar, title, then the card. Footers share one
pattern: status on the left, one button on the right. Status lines, badges, and notes use one
style each.
- **Seen in:** setup redesign, volunteer jobs v3, band contest v1 (three layouts for three steps).
- **Again in:** Meetings as built (tabs and a Save button, while volunteer and band setup use steps
  that save themselves). **Sharper rule:** every event type sets up with the same stepped shell; a type
  that hasn't moved to it yet is listed as a known gap, not left to be found in review.
- **Again in:** volunteer needs built (Event settings and the setup Details step edit the same event with different
  words, "Lasts" against "Runs" and "Venue" against "Place", and different controls). **Sharper rule:** one field has
  one label and one control wherever it's edited.

## L16. Say who can see personal details
Wherever a phone number, email, or child's details are entered or shown, say in one line who
sees them and when. Defaults filled in from someone's profile are suggestions until saved.
- **Seen in:** setup redesign v3 (Coordinators and phone numbers), volunteer jobs v4 (phone note
  promised the wrong people), band contest v1 and v2 (director contact).
- **Again in:** Meetings as built ("seen only by you" when creating the event, "you and your
  co-hosts" everywhere else). One sentence about who sees what, quoted everywhere.
- **Again in:** visitor check-in report mock-ups ("only hosts and co-hosts" while Volunteer Leads could read the same
  details for check-in; repeated three times in small text). Check the database's read rules before writing the line.
- **Again in:** setup shared fixes mock-ups (an event-day screen for "another Host" who sees no names, copied from a
  built message that a later migration made untrue: `20261228000000_reschedule_meetings.sql` gives Hosts and Co-hosts
  the bookings). **Sharper check:** read the newest migration that defines the rule, not the built words about it.

## L19. A state that depends on a date is a state everywhere
When something can be "scheduled" or "opens later", every badge, button, count, email, and
background job says so. No screen falls back to the open or closed wording, and no button acts on
a state that hasn't started (no "Close" before it opens). Moving the date, or starting early, also
moves everything waiting on it.
- **Seen in:** band PR 2 built ("Registration open" and "Close registration" before the opening
  day, 8 of 8 reviewers; "Open now" left scheduled invitations waiting for the old date).
- **Again in:** My team part 3 built (when Undo's 10 minutes ran out, the note went away but rows
  still said "Undo is at the top of the page" until a reload). **Sharper rule:** anything that ends
  on a timer refreshes the page when it ends, so every line about it changes together, and focus
  moves somewhere sensible if it was on the part that went away.
- **Again in:** "Sign-up opens" built, 2026-11-20 (before the day the public form looked fillable with dead buttons,
  4 of 5; a copied or unpublished event kept a hidden day; moving the dates left the day behind; a fair could get a
  day after online sign-up closes). **Sharper rule:** before the day, show what's coming read-only with when to come
  back (no form); the database keeps the date's rules (a day only while switched on, inside the event's limits) and
  moves it with the dates.

## L17. When a step is ready, its one action comes first
Once everything a step needs is in place, the button that finishes it moves to the top of the
page, not below the cards. While it isn't ready, the same spot names what's missing, with one
button to fix it. One prompt for "what next", not four.
- **Seen in:** volunteer jobs (publish card leads the page), band PR 1 built (publish button
  1,500 px down once ready, 5 of 8 reviewers; step bar, sidebar, Next step card, and publish card
  all pointing at the same task).

## L18. Sibling steps save the same way
Steps in one flow use one save model and one "next" spot: they all save themselves with the same
bar (status left, Next up right), or they all use a Save button.
- **Seen in:** setup redesign (three kinds of saving), band PR 1 built (Details had Save changes
  and a Next link at the top; Registration saved itself with Next in the bar, 5 of 8 reviewers).
- **Again in:** Meetings final check (Meeting setup's bar said "All changes saved" over a contact email
  card with its own Save button, 2 of 3). **Sharper rule:** this holds within one page too: a card on a
  self-saving page saves itself.
- **Again in:** setup alignment (live Meeting setup said "All changes saved · … until you save", 4 of 5).
  A page that saves by button says why only once there's something to save, and never shows a grey Save.

## L20. Reorder arrows stay put and say what they moved
Up and down arrows sit in two fixed columns (an unusable one keeps its space), look like buttons,
carry their name on the button ("Move Parking earlier"), and after a move say where it went and
keep focus on that item.
- **Seen in:** band PR 4 Check-in order (arrows swapped places row to row, label on a span, no
  confirmation, 4 of 4 reviewers).

---

## L21. Pinned bars and panels never hide content
A bar pinned to the screen leaves room under everything after it (the footer included), and keyboard
focus stops above it (`scroll-padding`). A panel that scrolls on its own fits the visible screen, keeps
its heading pinned, and shows a fade with "More below" while there's more, so it never just ends at the
screen's edge.
- **Why:** content under a pinned bar, or a list cut off with no cue, looks like the end of the page.
- **Seen in:** band contest mock-ups (sticky bar covers content; sidebar clipped with no cue), band PR 1
  built (phone setup bar covers buttons), layout fixes 2026-11-09 (footer under the bar; panel heading
  scrolled away; fade covered the focused step).
- **Again in:** keyboard fix quick check, 2026-12-07 ("Add 2 jobs" half under the pinned bar while pasting; half-cut
  lines like "Not sure? We'll start you with the whole event" at the edges of scrolling drawers). With the keyboard up
  there is less room, so a box's own button and help text scroll above the bar, and scroll edges fade.
- **Again in:** "Sign-up opens" built, 2026-11-20 (a job's pinned bar wraps to about 12rem on a phone, taller than the
  7rem scroll padding, so a focused box stopped under it). **Sharper rule:** measure each pinned bar at 390 px; the
  scroll padding is at least its height (focus a box just under it with Tab and check).

## L26. Mock-up numbers are worked out, not typed
Every count, time, and "N directors" in a mock-up comes from the same sample data, worked out the way the app would
(the schedule from `roomTimes()`, counts from the list on screen), and screens that show the same moment agree.
- **Why:** reviewers trust the numbers; a count that doesn't add up hides whether the rule is wrong or the sample is.
- **Seen in:** group festival mock-ups round 1 (4 groups emailed where 5 moved; a Sunday group "Up next" on
  Saturday) and round 2 (a break window over another group's slot; "2 groups after them" with 1 left; "Now" for a
  group nobody marked).
- **Check:** for each number on a board, point to where it comes from; screens of the same moment show the same facts.
- **Again in:** setup shared fixes mock-ups (the conference "don't fit" card said 1, its bar and button said 2; found
  by all five reviewers).
- **Again in:** sign-up start light check, 2026-12-10 (the moved shift was Concessions 4:00–5:30 in 18–19 and 22 but
  Carnival games 4:00–6:00 in 20 and 4:00–8:00 in 21b; 4 of 5). The story across screens is checked like the numbers.

## L27. Example text never looks typed
Example text in an empty box is visibly quieter than a typed answer in light and dark (a softer color plus italics),
and long examples move under the box as help.
- **Why:** an empty box that looks filled gets skipped, or published empty.
- **Seen in:** group festival mock-ups round 1 (2 of 8) and round 2 (3 of 5): in dark mode the example was the same
  white as typed values.
- **Check:** open each form in dark mode; every empty box reads as empty at a glance.

## L28. A report that becomes a record is final only when the app says so
A page people print or save as a record shows whether it's still changing ("Updated 11:15 AM", "In progress, as of …"
on the printout) until it's final, keeps practice runs out, and doesn't lead with Print while it's partial.
- **Why:** a printout made mid-way gets filed as the record.
- **Seen in:** conference Meeting summary (printed before the day, it showed "Not marked" on every row; now a sheet to
  work from), visitor check-in report mock-ups 2026-11-14 (Print as the main button during check-in, 5 of 8).

## L29. One list in one place; one error per problem
A list of things to do (places to fix, steps to check) appears once, where it's acted on; other spots get one line
pointing to it. One problem shows one error, next to its field. A success banner never sits above unfinished work.
- **Why:** the same list twice reads as two jobs; a doubled error reads as two problems; green on top reads as "done".
- **Seen in:** Duplicate event built pages 2026-11-20: "[new date]" places listed in the copied note and the publish
  card (5 of 8), then three times with a green "Duplicated" banner on top (consultant, UI); a past date showing the
  field's and the form's errors (7 of 8).
- **Check:** on each screen, every list item and every error appears once; nothing green sits above an amber blocker.
- **Again in:** volunteer setup built, part 2 ("You can publish now" in the box and the bar) and the needs-question
  mock-ups (the same "Needs work" status under the step bar, in the bar, and in the card; publish bullets repeated
  behind an ⓘ that was already open). **Check:** each status sentence appears once per screen.
- **Again in:** volunteer needs built ("Copied: check …" at the top, in a card, and as four lines in the bar).

## L30. Every marker or blocker leads to a box someone can edit
Anything that blocks publishing, or asks someone to fill something in, links to a visible, editable box with the thing
selected, counted under the page where that box lives.
- **Why:** a blocker with no reachable box is a dead end that only deleting things can clear.
- **Seen in:** Duplicate event 2026-11-20: a description with no edit box anywhere, a job Location hidden by a redesign,
  a map's name counted under Details, a long Location never shown (four rounds, Software Engineer and Product Owner).
- **Check:** for every blocker, follow its link at phone and desktop; the box is on screen, editable, and named the same.

## L31. Words tied to a date switch on that date, on every page
Any promise with an end date ("free through …", "Join the pilot") switches on that date everywhere it appears: every
public page, the header, FAQs and their search data, in-app lines, and admin labels. A switch the owner flips never
claims to change words that change on their own.
- **Why:** a page that goes live after the date otherwise opens by promising something that has ended.
- **Seen in:** Pricing page mock-ups 2026-11-22 (7 of 8), built check (home and conferences pages), and the follow-up
  (two "Get started" forms, the date said three ways); pilot dates wording check 2026-12-04 (", when the pilot ends"
  beside a date that was only one group's end, and an admin form suggesting a day already past).
- **Check:** move the date back locally and read every public page, both with the switch on and off; grep for the date.

## L32. A cheaper option says what it covers
A suggested cheaper choice says what it covers and what it doesn't: "for one event", "one at a time", the team that
comes with it. Yearly and one-time prices are never added into one "a year" total.
- **Why:** a busy organizer reads the price and the badge, not the math, and finds the gap on event week.
- **Seen in:** Pricing page mock-ups 2026-11-22 (cheaper combinations hidden), built check (3 of 5, severity 3), and
  the follow-up (a pass keeps the package's team limit, severity 3).
- **Check:** for each suggested option, read it as someone who runs that kind of event every month; is anything missing?

## L33. A reason is never hidden inside a control you can't use
When a choice isn't available, it stays focusable (aria-disabled, not disabled) and says why in a line
outside it, so keyboard and screen-reader users hear the reason too. "Back" only says "Back to review" once
the review has been reached; before that it names the step it returns to. Screenshots wait for button
transitions to finish, or a filled form's main button is captured mid-fade and reads as "not ready".
- **Seen in:** volunteer sign-up round 3, 2026-12-01 ("Only my child or children" grayed out with its reason
  inside, 2 of 5; "Back to review" before any review, 2 of 5; primary buttons captured mid-transition, 3 of 5).
- **Again in:** keyboard fix quick check, 2026-12-07 (a focus ring captured mid-fade, so two sign-up boxes both looked
  focused; a grey "Save changes" that still worked beside "Unsaved changes"). **Sharper rule:** focus rings change
  at once (no transition), and a Save that has nothing to save isn't shown at all, rather than shown faded.
- **Again in:** sign-up start light check, 2026-12-10 (the unavailable "Only my child or children" kept a live-looking
  radio, with only a dashed edge to say so, 3 of 5). An unavailable option drops the radio and leads with "Not available:".

## L34. Live numbers say how old they are, and are counted where the data lives
A number that changes on the day ("67 of 155 checked in") always says when it was read ("Updated 1:35 PM"), reloads
when the page comes back to the front, and switches to "Offline · numbers are from 1:35 PM" with no live links
around it. Every total is counted in the database, never by fetching rows and counting them on the page: the API
quietly stops at 1,000 rows. Past or folded sections load their numbers only when they're opened.
- **Seen in:** My events built check, 2026-12-06 (totals wrong past 1,000 rows, Engineer, severity 3; Today's
  numbers with no time, 2 of 5; a live "shifts short" link while offline, 2 of 5).
- **Also seen in:** Meetings setup built check, 2026-12-10 ("4 people who booked" counted past meetings on some pages
  and only upcoming ones on others; Engineer, severity 2). One count, one helper, every page that says it.

## L35. Focus you can see, and a problem list people land on
Keyboard focus is a solid 2px brand ring with an offset (at least 3:1 against what's around it), on every input,
admin ones included; a field with a problem turns its border and ring to the danger color. When a form refuses a
send, the list of problems sits at the top of the form, takes focus, and says "Fix the N answers marked below",
while each field keeps its own message.
- **Why:** a faint ring loses keyboard users, and a summary under the button (or one that says "above" while
  sitting below) is read last or not at all.
- **Seen in:** /tmea built check 2026-12-06: the input ring at 1.6:1 (consultant, UI Designer), and "Fix the 5
  answers marked above" under the button (4 of 5 reviewers).
- **Check:** Tab through each form in light and dark; send it empty and see where focus lands.

## L36. An account sees what it's on now
When a free period, trial, or plan ends, every screen names the package the account is on now ("Your package: Free")
and lists that package's contents and limits from its own data; what ended is one quiet line, said once, with no red
or amber. Offer accounts get the offer's words, never the pilot's, on banners and admin badges too.
- **Why:** a page that still lists the old package's features after it ended promises what the account can't do.
- **Seen in:** /tmea built check 2026-12-06 (the August account page listed Event Command, 4 of 5 reviewers,
  severity 3; pilot banners and "Pilot (free)" on TMEA accounts).
- **Check:** move an account's free-through date into the past and read the dashboard, Account page, and admin row.

## L37. Phones get the short version: act-on text shows, explanations sit behind an ⓘ
Sort every line of explaining text three ways before drawing it:
1. **Must act on:** stays visible, at most two lines, answer first. Anything more opens in place under a link such as
   "What you can do".
2. **Read once:** what a role can do, what a license is, who sees these details, and similar. These go behind an ⓘ
   button that opens the text right below it on tap. No hover bubbles or floating popovers. The ⓘ is a real button
   with a name ("About hosts") and a 44 × 44 px target.
3. **Repeats:** cut. Say a thing once, where it's acted on; a warning about an action goes in that action's confirm.

Budget: no paragraph of explaining text over two lines on a 390 px screen, and a section heading carries at most one
line under it. Every fact and rule still exists, just one tap away. Count lines before and after in the spec.
- **Seen in:** My team round 1, 2026-12-06 (the owner: "there is a lot of text explaining things"). Round 2 cut the
  over-the-limit screen from 34 lines of explaining text to 6 and moved its main action into the top half.
- **Again in:** check-in desk light check, 2026-12-08 (a three-line intro pushed the first Check in below the first
  screen).

## L38. A count uses one unit, and totals say "spots"
A card's headline and its tiles count the same kind of thing. Totals of places to fill are "spots" ("17 of 25 spots
filled"); a count of kinds of thing says so in its own line ("4 items still need someone").
- **Why:** "9 items · 3 still needed" beside "14 of 22 signed up" reads as nine things, then three, then fourteen.
- **Seen in:** the needs-question mock-ups (Items card mixed items and amounts; Content, UI, consultant) and the light
  check ("17 of 25 signed up to bring" read as 17 of 25 people; consultant).
- **Check:** every number on a card can be read aloud with the same noun after it.
- **Again in:** My team built, 2026-12-08 ("so 4 more to go" beside 5 used and 2 included, read as 3; "Past events · 5"
  counted people beside "5 events"; "spot" and "license" for the same thing; Content, consultant). **Sharper rule:** a
  number that tells people what to do says what it's for ("remove 4 more to make room for someone new"), and one
  thing has one word.

## L39. Links show the site once and never break mid-word
A link in a note or instruction shows a short label and the site name once ("Recipe (allrecipes.com)"), breaks only
after "/" or ".", keeps a closing ")" that belongs to the address, and tells screen readers ", opens in a new tab".
- **Seen in:** volunteer setup built, part 2 ("allrecipes.com/recip e/…", the site read twice, no new-tab warning;
  consultant, Content) and the needs-question mock-ups (the same break and a stray period after the link; UI,
  consultant).
- **Build with:** `src/lib/linkify.ts` and `src/components/linkified.tsx`. Never format links by hand.
- **Again in:** volunteer needs built ("allrecipes.com (allrecipes.com)"). **Sharper rule:** leave out "(site)" when
  the link text already is the site.

## L40. The keyboard covers the page; it doesn't shorten it
On a phone, the keyboard is a layer over the bottom of the page. The page keeps its full height (Android Chrome), or
keeps it and scrolls under the keyboard (iPhone Safari), so anything pinned to the page's bottom edge, a drawer's foot
or a step's pinned bar, ends up under the keyboard. A drawer sits on the keyboard's top edge with its main button in
view; a pinned bar sits on it at one line; a multi-screen drawer keeps its question in view; the keyboard's Next moves
through the boxes in screen order and the last box does the main action. See docs/design-specs/2026-12-07-keyboard.md.
- **Why:** with the main button under the keyboard there's no visible way forward, and people think they're stuck.
- **Seen in:** the owner's report from an Android phone, 2026-12-07 (Add a job: "there isn't a way to see the next
  button"; the question on 2 of 4 scrolled away). Earlier, the volunteer setup and mobile foundation specs
  (2026-12-06) passed the same drawer with an imitated keyboard, and the panel's F8 had asked for a real-phone check.
- **Check:** imitate the keyboard by covering the bottom 300 px of a 390 × 844 page, never by making the window
  shorter (a shorter window shortens the page too, so it always passes). Then check on a real Android phone and a real
  iPhone before sign-off.
- **Again in:** keyboard fix quick check, 2026-12-07 (the new Enter also changed Enter at a laptop, so Event settings
  stopped saving on Enter; Go did nothing while an earlier box was empty). **Sharper rule:** keyboard behavior for
  phones runs only on touch screens (`pointer: coarse`), checked at 1024 px against main; when the main action isn't
  ready, Enter goes to the first missing box, and the key's word says what it will do. Check a phone on its side too
  (844 × 390 with the keyboard up leaves under 200 px).
- **Again in:** volunteer fixes built, 2026-12-08 (an in-place name box lower in Items to bring stayed under the pinned
  bar and keyboard; the job page passed only because its box sits at the top; consultant, severity 3). **Sharper rule:**
  any box that opens in place scrolls itself, its error, and its buttons above the pinned bar and keyboard; check it on
  the last row of the longest list, not the first.

## L41. A result shows where the person is looking
After an action, its result and its way back (Undo, Copy link, Try again) show where the person's eyes and focus
already are: in the message that confirms the action, or the drawer they're in. A note elsewhere on the page is the
record, not the way back. A title that follows a failure names the failure, never the part that worked.
- **Why:** someone who removed the wrong person can't find Undo, and someone who reads "Invitation saved" walks away
  thinking the email went out.
- **Seen in:** My team part 3 built (rows said "Undo is at the top of the page") and My team built, 2026-12-08 (after a
  removal halfway down a big team, Undo sat off screen at the top and the message didn't mention it; the failed-email
  drawer was titled "Invitation saved"; consultant, Content).
- **Check:** do each action halfway down the longest page at 390 px; the result and its way back are on screen, and
  focus or a screen-reader announcement reaches them.
- **Again in:** My team re-check, 2026-12-08 (after Done, Undo was a long scroll away with no sign on the card; the
  reason Send was grey wasn't announced, and the keyboard's Send dropped focus to the page; consultant). **Sharper
  rule:** a result or reason stays in view after the drawer closes (a line where the row was), a reason is announced
  from an area that is always live, and a blocked action moves focus to the first missing box.

## L42. A rule shows to the people it limits, before they choose
An age rule, a spot kept for an adult, or any limit on who can take something is shown on the thing itself where
people pick it ("Adults only (18+)", "1 spot left · for an adult"), not discovered after they fill in the form. The
organizer's side says it in the same words.
- **Why:** a teen who picks a shift and is turned away later feels tricked, and the organizer gets the messages.
- **Seen in:** More options mock-up panel, 2026-12-08 (the sign-up page never mentioned Adults only or adults needed;
  consultant, UX, and Content, severity 3).
- **Check:** for every rule an organizer can set, find where the person it limits sees it before choosing.
- **Again in:** conference setup light check, 2026-12-09 (a Free teacher learns only at Publish that three evenings
  or Every week can't go live; Consultant, Next).

## L43. A change after people signed up says who it reaches, and how
When something people signed up for changes after publishing (a place, instructions, an age rule), the screen says how
many are signed up, whether they're told, and offers to tell them; a rule that newcomers must follow but existing
sign-ups don't stays visible ("3 under 18 signed up before this rule · See who") until it's dealt with.
- **Why:** volunteers keep the confirmation email, not the app; a quiet change sends them to the old spot.
- **Seen in:** More options mock-up panel, 2026-12-08 (a new report-to place reached nobody; Adults only said
  "everyone is 18 or older" with 3 teens still on the job, and the warning vanished after saving; severity 3).
- **Check:** for each editable field on a published page, write down who already has the old value and how they hear.

## L44. Built matches approved, or the difference is the owner's
Every state of an approved mock-up is built as drawn. A builder who can't or won't build it that way logs the
difference as a choice for the owner; nothing approved is quietly dropped or changed (a field made required, a button
left out, a published view never built).
- **Why:** the owner approves pictures; a built page that differs undoes a decision without asking.
- **Seen in:** More options built check, 2026-12-08 (import made Email required; the published Items to bring view,
  the "Add shifts" button, and the pick-file words weren't built; Consultant and Content, severity 2–3).
- **Also seen in:** Meetings setup built check, 2026-12-10 (a room copied from the last event showed "✓ Saved" where
  the approved mock-up said "Not saved yet · Check the room": autosave's status won over the note; consultant, severity
  3). A status word is part of the approved picture: "Saved" must mean saved.
- **Check:** open every `mock-vs-built` pair and list each difference; each is fixed or logged as a builder choice.

## L45. Don't skip a screen because one choice on it is full
When a step offers choices and one has nothing left, still show the step, with that choice saying plainly that it's
full ("Every item is covered"). Jumping past it looks like the app moved on its own, and people who are new to
technology lose their place.
- **Why:** owner, 2026-12-09: "let them see that things are full so they aren't confused"; "people unfamiliar with
  technology would want to see the context instead of having unexpected behavior."
- **Seen in:** volunteer sign-up step-through (VS8). Claude proposed sending "Save and pick more" straight back to the
  list when the other side was full; the owner overruled it.
- **Check:** for every route that depends on what's left, does any state skip a screen the person saw before? Show
  it, with the full choice labeled.

## L46. A step with only one choice isn't a step
If a list step would show a single row, open that row's page instead. A one-row list is an extra tap that asks
nothing. This is the opposite case from L45: there, a choice is full but the others are real; here there's nothing to
choose between.
- **Why:** owner, 2026-12-09, from a live event with one item list: "Why is there a middle page between clicking on
  Bring Something and seeing the items to bring page?"
- **Seen in:** volunteer sign-up step-through (VS13). The mock-ups always drew several jobs and one bake-sale list, and
  no state showed the single-list case.
- **Check:** for every list or choice step, draw it with exactly one row. If that row is the only way on, skip the
  step, and make sure the page you land on still has the way back and the context the skipped step gave ("Signing up:").

## L47. A choice can live outside the decision log
Before filing an issue, proposing a change, or saying "nothing covers it", check every place a choice is recorded, not
only docs/design-decisions: the approved mock-ups (an approved picture is the decision), issue and PR comments, closed
issues, database updates (a migration can change who sees what), code comments that cite an owner decision, and specs.
- **Why:** owner, 2026-12-10: "I thought I had worked through all of these things before."
- **Seen in:** 2026-12-10 issue audit. Of ten filed issues, six contradicted a recorded choice: "Add to calendar"
  (437, skipped because the email has a calendar invite; never logged), My team layout (434, 435, 436, drawn that way
  in approved mock-ups), a full evening (438, free is one day on purpose, in an issue comment), and another host
  (417, a migration since gave hosts and co-hosts the bookings). A Claude comment stating the old rule was later read as
  the owner's.
- **Check:** for each finding, open the approved mock-up of that screen, search issues (open and closed) and PRs, grep
  migrations for the table or function, and quote what you found. When a choice turns up only outside the log, write it
  into the log.

## L48. A piece that copies a built design is reviewed for what's new
When a piece reuses a design the owner already approved and merged (Meetings copying conference setup), the panel
still reviews every screen cold and flags the shared parts too. Sort before reporting: fix what's new to this piece and
any words that say something untrue; send shared findings to one issue for the owner to schedule. Say up front, in
the scope, that shared parts aren't being redesigned, so the owner isn't surprised by a long list.
- **Why:** owner, 2026-12-10: "How did this deviate? … I thought we were just doing an interface update?" About 17 of
  21 mock-up fixes and two of four owner questions were about parts shared with the built conferences (M2).
- **Seen in:** 2026-12-10 Meetings setup mock-up panel (40 findings; shared ones filed as issue 448).
- **Check:** for each finding, ask "would this also change a page already merged?" If yes and it isn't untrue words or
  a bug, it goes to the shared issue, not into this piece.


## L49. Every email the platform sends is on the admin emails list
Any email or message the platform sends on its own (confirmations, reminders, invites, cancellations, updates)
is listed in `src/lib/system-emails.ts`, so it shows on /admin/emails with a plain "Who gets it" line and wording
an admin can change. The sender reads the saved wording (`customWords`/`loadSystemEmail`) and falls back to the
built-in words. A new email isn't done until it's on that list.
- **Why:** the admin list is where the owner sees and checks everything people receive. An email missing from
  it is one nobody can find, review, or reword.
- **Seen in:** item emails, 2026-12-11 (owner: "any email or communication sent from the platform should show
  up in these lists"; the five bring-something emails were sent but never listed).

## L50. Mention email only when someone would expect one
Say who is or isn't emailed only when (a) the organizer is choosing whether to email ("Save and email 2
families" or "I'll contact them myself"), or (b) people are affected by a change and would reasonably expect to
be told (families who booked, when the room changes, the page is unpublished, or the event is deleted: "keep
their times and aren't told it's unpublished"). Everywhere else (publishing, publishing again, the published
note, a bar while editing with nobody signed up, opening sign-up, duplicating), say nothing about email.
- **Why:** telling someone what we aren't doing, when they never expected it, adds words and a small worry
  (owner: "It's like saying water is gluten free"). Kept for the cases where it answers a real question, so it
  still means something there. L8 and L43 still hold: what we do say is true, and changes that affect people say
  whether they're told.
- **Seen in:** setup shared fixes round 3 canvas, 2026-12-11 (4 "Nobody is emailed" lines on the meetings and
  conference screens, about 25 in the live app; owner: "log it as an issue (and a principle) for future
  building").

## L51. Reviewer suggestions are checked against the owner's decisions, and anything new on screen is named
Before a reviewer's suggestion goes into a batch for the owner, check it against docs/design-decisions/ and DESIGN.md.
If it reverses an owner decision, bring it as its own question naming that decision. When asking the owner to approve
a batch of fixes, list separately anything people would newly see (a countdown, a new layout, a new line of words), so
a "Yes" to the batch never approves something the owner hasn't noticed.
- **Why:** a "Yes" to a list of 28 fixes isn't a decision about the one that changes the screen. The owner found each
  of these only on the canvas or in screenshots, and each cost a round.
- **Seen in:** volunteer event-day, 2026-12-12: the panel's two-column computer layout, accepted with the batch (owner:
  "This is the first time I'm seeing this layout. I don't like it", EV24); a gray dark-mode text that went against
  my-events item 21 (EV27); and the Undo countdown from the light check (owner: "when in the world did a countdown
  creep in?", EV35).
- **Check:** for each fix in a batch, ask "would the owner see something they haven't approved?" and "does an earlier
  decision say otherwise?"; either one makes it its own question.

## Self-check before a review

Go through every screen, in light **and dark**, at phone **and** desktop. Fix anything that fails
before the panel sees it.

- [ ] **L1** Every number agrees with every other number, on this screen and the others
- [ ] **L2** Empty, first-time, failed, already-done, closed, and blocked states exist
- [ ] **L3** Saving shows its states; nothing typed can be lost by leaving, tapping outside a drawer, or Back
- [ ] **L4** Every "can't" on screen has a database rule and a security test (or is planned)
- [ ] **L5** No word means two things; no thing has two names (in emails too: "closed" never means canceled)
- [ ] **L6** Dark mode: greyed-out looks greyed out, empty looks empty, red buttons readable
- [ ] **L7** Nothing faded that still works
- [ ] **L8** Every promise is true in the code
- [ ] **L9** Amber only for what's due or blocking
- [ ] **L10** No link to an empty page; every blocker names its fix
- [ ] **L31** Every dated promise switches on its date on every page
- [ ] **L37** Act-on text at most two lines; read-once text behind an ⓘ that opens in place; no repeats; line counts in the spec
- [ ] **L34** Live numbers say when they were read; every total is counted in the database
- [ ] **L33** Unavailable choices stay focusable with the reason outside; Back names where it goes
- [ ] **L32** Every cheaper option says what it covers and keeps yearly and one-time apart
- [ ] **L11** Recipients visible before sending; re-sends keep old links working; people who can't be emailed stay named after the confirm
- [ ] **L12** 44 px targets, status in words on phones, no sideways scroll; nothing (items or status) hidden in a sideways row; many items get a phone overview list with a "Needs work" filter
- [ ] **L13** One filled button; destructive actions apart and confirmed
- [ ] **L14** No emoji
- [ ] **L15** Same layout as its sibling pages
- [ ] **L16** Personal details say who sees them
- [ ] **L20** Reorder arrows in fixed columns, named on the button, and confirm the move
- [ ] **L21** Nothing under a pinned bar (end of page, keyboard focus); a scrolling panel keeps its heading and says "More below"
- [ ] **L17** A ready step's action is at the top; a blocked one names its fix there
- [ ] **L18** Sibling steps save the same way, with Next in the same place
- [ ] **L19** Every date-based state (opens later, scheduled) shows on every badge, button, and job; a timer that ends refreshes the page
- [ ] **L26** Every number on a board is worked out from the sample data; screens of the same moment agree
- [ ] **L27** Empty boxes look empty in light and dark
- [ ] **L29** Each list once, where it's acted on; one error per problem; no green above a blocker
- [ ] **L30** Every blocker links to a visible, editable box, counted under its own page
- [ ] **L28** A printable record says when it's still changing, and is final only when the app says so
- [ ] **L35** Focus ring solid and offset everywhere; a refused form's problem list is at the top and takes focus
- [ ] **L36** After anything ends, the account sees the package it's on now, once, calmly, in the offer's own words
- [ ] **L25** Every screenshot matches its words, is seen as its people see it, and is cropped on white space
- [ ] **L38** Every number on a card has the same noun after it; totals say "spots"; a number that asks for action says what it's for
- [ ] **L39** Links use the shared helper: short label, site once, no mid-word break, new-tab warning
- [ ] **L40** Keyboard checked as a 300 px cover over a 390 × 844 page (not a shorter window): the focused box, its label, and the main button all show above it; a multi-screen drawer keeps its question; Next goes through the boxes in order; on its side (844 × 390) too; a laptop's Enter unchanged
- [ ] **L41** After each action, the result and its Undo or next step show where the person is looking; a failure's title names the failure
- [ ] **L42** Every rule shows where the people it limits choose, in the same words the organizer set
- [ ] **L43** Every change after publishing says who already signed up and whether they're told; rules that leave old sign-ups in place stay visible until dealt with
- [ ] **L44** Every mock-up-vs-built pair compared; each difference fixed or logged as a builder choice for the owner
- [ ] **L50** Email is mentioned only where the organizer chooses to send one, or affected people would expect one
- [ ] **L51** Every reviewer suggestion checked against owner decisions; anything new on screen asked about on its own
- [ ] **L49** Every email the change sends is on the admin emails list (src/lib/system-emails.ts) and uses its saved wording
- [ ] `npm run lint` passes (includes the automatic checks)

## L22. Nothing is red until someone has had a go
A box turns red only after someone leaves it empty or tries to move on, never because a form opened or an
option was picked. Each red box says why underneath, in words, not color alone. Never prefill a choice the
person has to make (a day, hours): an empty box is honest; a suggestion gets saved by accident.
- **Seen in:** meetings start light check (Every week turned four empty boxes red on picking it, 3 of 3;
  suggested hours saved themselves the moment Meeting times opened, owner).

## L23. A flow's first screen is step 1 of the same steps
The screen before an item exists shows the same step bar, back link, and title as the steps after it, with
step 1 "Now" and the rest "Not yet", so filling it in never feels like the whole job.
- **Seen in:** meetings start (owner: "I don't want people to think that they are only filling out that
  screen"; step 1 had its own header, 3 of 3).

## L24. One tracker, and "Back" goes back
While something is being set up, the step bar is the only progress tracker: no checklist panel beside it,
and a settings menu is a plain menu (no done circles, no "Optional" under items). A "Back" link never jumps
forward: during setup the step bar is the way around, so step pages don't carry "Back to [event]".
- **Seen in:** setup alignment (Event setup checklist beside the step bar; Event settings' circles read as a
  second checklist and hid the open section on phones, 6 of 8; "Back to [event]" on step 1 opened step 3).

## L25. Product pictures match the words beside them
Every screenshot on the website shows what its words describe, in the audience's own world (a potluck page
for potlucks, not a band contest), as the people it describes really see it (a volunteer's view never shows an
organizer's "Sign out"), and is cropped on white space, never through a button, a word, or a list.
- **Why:** a picture that contradicts the copy, or looks broken, undoes the promise next to it.
- **Seen in:** positioning pages, 2026-11-10 (band and school screens on the sign-up sheets page, 6 of 8;
  "Sign out" on a page promising no accounts, half-cut buttons and an empty phone outline, 4 of 4 in the light
  check).
- **Check:** open each screenshot at phone width next to its section, top and bottom edges included.
