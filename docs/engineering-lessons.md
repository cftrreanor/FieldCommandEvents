# Engineering lessons

What the Software Engineer on the review panel keeps finding, written as rules, so a built page doesn't get dinged for
the same thing twice. Each lesson came from at least two reviews (the reviews are in git history). The design side has
its own file, `docs/design-lessons.md`.

**How this file is used** (see `.claude/skills/design-review/SKILL.md`, step 7):
- **Before** building anything (a migration, an action, an email): read it.
- **Before** handing a build back for review: go through the self-check at the end, fix what fails, and say in the
  hand-back that you ran it.
- **After** every review: an Engineer finding seen for the second time becomes a lesson here. A lesson that gets dinged
  again gets a sharper rule (folded into the rule itself), or an automatic check.
- **Cap: at most 20 active lessons.** Once there are 20, a new lesson must merge with or replace an existing one. A
  merged lesson keeps one of its numbers and lists the others in its heading ("includes E7"); every number that loses
  its heading gets a line under "Retired and merged numbers". Numbers are never reused, because they're cited across
  the repo.
- **Rules, not history:** a lesson is its rule, a short "Why" (one or two lines), and any how-to the rule needs. Where
  and when it was seen lives in git, not in this file: no "Seen in" or "Again in" lines.
- **Checked automatically:** a lesson that an automatic check fully covers keeps only its one-line rule plus "Checked
  automatically (<check name>)". Parts the check can't cover stay written.
- **Retiring:** a lesson not seen in any review for 30 days can be retired: drop its heading and its self-check line,
  and list it under "Retired and merged numbers".
- **Principles first:** every lesson is a concrete check for one of the code principles (C1–C6) in
  `docs/principles.md`. A new lesson that fits none goes to the owner as a possible new principle.
- **Never** show this file to the reviewers. They review cold; this file only changes what we do before they look.

## E1. A new column gets the grants for everyone who reads it, and a test as that person
Tables here use column-level grants, so adding a column is also deciding who may read and write it. Grant `select` to
every role that reads it (not only `insert`), keep it from roles that mustn't see it, and test it by reading as that
role. A test that inserts as the superuser proves nothing about grants.
- **Why:** a read that names one ungranted column fails as a whole, and if the error is ignored (E5), the data just
  vanishes from the page.
- **Check:** for each new column, `has_column_privilege` for anon and authenticated is what you meant, and a security
  test reads it as a host and as someone who mustn't.

## E2. Every add and every send is safe to tap twice or retry
Anything that adds rows takes a request id, or has a unique key that makes a second try a no-op. Anything that emails
does so only when a row was newly inserted, never because the action ran. A resend claims the send in one statement
(`update … set sending_at = now() where … is null or older than 30 seconds returning …`) and sends only if a row came
back; a guard that skips a send never says it sent.
- **Why:** phones on weak signal retry, and people double-tap. Two jobs, two lists, or two emails follow.
- **Build with:** `src/lib/request-id.ts` and the `setup_requests` table. Use `.select()` on an upsert to learn
  whether the row is new.

## E3. Emails go out from a stored list
An action that emails people writes one row per email first (a unique key, the name, email, and text copied in, and a
status of queued, sending, sent, or failed, with `claimed_at` and `tries`), in the same transaction as the change,
never one by one inside the save. A sender claims rows, and the daily cron retries stale ones. Recipients and "who was
emailed" always come from those rows (whether one was actually queued, and for whom), never from the page, the web
address, or memory.
- A batch keeps claiming until none are left, from a route with a long enough `maxDuration` (not inside `after()`
  without one); the daily sweep loops pages the same way. An email that runs out of tries is flagged so the organizer
  is told.
- Anyone who can't be emailed is counted and named before the action, so a person tells them.
- **Why:** without a stored list, a crash or a lost connection means people are cancelled and never told, or told
  twice, and nobody can say which.
- **Build with:** `room_schedule_emails` (migration 20270130) and `signup_change_emails`.

## E4. A rule on a shared table is scoped and tested against the rows already there
`events` and other tables hold every kind of event. A new check, trigger, or default names the event type it's for,
and is tried against existing rows: published events of other kinds, old events with odd data, and the order other
functions update columns in. A backfill runs as a report first and changes no published page.
- The same holds in the app: wording that differs by kind comes from one `words(kind)` helper, a unit test asserts
  other kinds keep their words (emails and calendar files included), and every new page for one kind redirects the
  others.
- **Why:** a check that's true for new volunteer events can fail every published band contest, and the migration
  stops.
- **Check:** run the migration on the local database, which has every event type, and add a security test that a
  published event of another kind still saves.

## E5. No error is ignored, and no raw error is shown
Every Supabase call checks `error`. A failed read logs it and shows the page's normal failure state; a failed write
says what didn't happen in plain words. System text never reaches the screen or an email.
- **Why:** an ignored error turned a missing grant into "nobody is invited", which looked like a working page.

## E6. The page and the database decide a state the same way
"Open", "live", "ready to publish", and similar states are worked out in one place, a database function or one shared
helper the database matches, with a test that the two agree, including time zones and daylight saving.
- Every access window has a test on each side of the line (5 days in, 20 days out) for every function that uses it,
  and emails read dates the same way the page does (the event's time zone, not UTC).
- Every age rule is checked in the database for every way in (sign-up, group, import), and the page reads the same
  rule. Every privacy rule about under-18s is listed with every way data comes in (sign-up, group, import, organizer
  adds) and has a test for each.
- What the page shows as read-only (an ended shift, an earlier day) the database refuses too, not only what it hides.
- A promise made at sign-up ("kept 2 years", "deleted on May 5") is saved on the row at sign-up, or worked out by the
  same day count the clean-up uses, with a test; the clean-up never re-decides it from today's package (trust signals,
  2026-12-17: volunteer history and the printed deletion dates).
- **Why:** when the page thinks sign-up is open and the database doesn't, a parent fills in the whole form and is
  turned away.
- **Build with:** `src/lib/volunteer-signup.ts` and its test.

## E7. Check-then-act happens in one step
Don't read a count, then act on it in a second call. Lock the row (`for update`), or do it in one statement
(`delete … returning`), and compare against what the person saw (a version, or the ids on screen). Public writes that
depend on a part being on take a share lock.
- The `delete`'s own `where` re-checks the condition (`checked_in_at is null and starts_at > now()`), so the compare
  catches a change. An Undo that deletes locks the row and re-checks "no sign-ups" in the delete's own `where`.
- A "nothing to do, it's already so" answer says whose change it was. Only the caller's own retry gets Undo;
  someone else's identical change is reported as theirs, or an Undo reverses their work.
- **Why:** someone signs up in the gap and is cancelled without being told, or a thing with a sign-up is deleted.

## E8. Every change goes through its guarded function
When a change needs a confirm, an email, or a check, grant only what creating a row needs (`insert`), and make every
later change call the security-definer function. A plain `update` from a second tab or an old page must be refused.
- **Why:** a direct update skips the confirm and the emails.
- **Check:** a security test does the direct `update` as a host and expects it refused.

## E9. Nothing outside React sets state while a controlled box is being typed in
Watch a form part through its own callbacks (an `onChange` prop on the component), never a native `input` listener or
a MutationObserver that calls `setState` or a store's notify. A store update from a native listener re-renders at once,
before React reads the box, so a controlled box gets its old value back: each letter typed disappears. Stores notify
only when what readers show changes, not on every letter.
- Code in the root layout changes only `<html>` until the page has loaded and gone idle, so nothing marks the page
  before React hydrates it.
- **Why:** the check passes with plain (uncontrolled) boxes, then breaks the first controlled one (address search) only
  where it's turned on, which is production.
- **Check:** with search mocked (`page.route` on `/api/places/*`), type into each search box at 390 wide and read the
  box back; count renders per letter with a React Profiler; Next's dev overlay shows no issues on each screen.

## E10. After moving the address bar with `history.replaceState`, nothing refreshes the page
A server action that calls `revalidatePath` refreshes the page the address bar names. If `replaceState` moved it to
another route (the new-event form now saying `/dashboard/events/[id]/edit`), the refresh loads that route in place of
the one on screen: the form remounts and loses what's typed, mid-sentence. Such a page's actions skip the refresh
(`onNewPage`), or the page moves with the router instead.
- **Why:** it looks fine until the second save, and Next's docs only promise `usePathname` stays in step.
- **Check:** on a new event, save once, then check a box and type: a Profiler mount count stays the same.

## E11. A function is redefined from its latest version, found by searching every migration
Before `create or replace function`, search all of `supabase/migrations/` for that function's name and copy the newest
file's text; change only what the job needs, and diff the result against that text.
- **Why:** copying an older version silently undoes every rule added since, and the old tests still pass.
- **Check:** `grep -l "function public.<name>" supabase/migrations/*` and diff the new body against the last hit; a
  security test for each rule the newest version added.

## E12. A save writes only the fields its screen shows
A screen that edits part of a row saves through a function that changes only those fields (and only the one that
changed, for save-as-you-go), never a whole-row update that also writes fields the screen doesn't hold.
- **Why:** a whole-row save from a page without the instructions box erases the instructions, and two organizers on
  two screens overwrite each other.
- **Check:** a test saves each field alone and checks every other field is unchanged.

## E13. Before showing a stored field somewhere new, look at what old rows hold
Turning on a field in a new place (a sign-up page, an email) shows every value already stored, including ones from
before a redesign and ones carried by copies. Count them first, and plan for them (clear, flag, or show only once
re-saved) before release.
- **Why:** old values appear on live pages at once, before any organizer looks.
- **Check:** a read-only count of rows with the field set, by event status, before the build is merged.

## E14. When a rule changes what a function returns, every reader follows it
Tightening who sees a field (a phone number, an under-18's details) covers every page that reads it: other functions,
direct table reads, and older pages that read the old field. Grep for every read of the table and the field, not only
the new page's. A rule about reaching an under-18 covers every channel (phone, email, text), not only the one it was
written for. A check that reads data on someone's behalf (booked families on a times change) uses access that can
see all of it, not the signed-in person's, or a co-host's save drops rows unseen.
- **Why:** a rule kept in one function leaks through the pages that read around it, or breaks the ones that read the
  old field.
- **Check:** grep the column and the function's old field across `src/`; a test for each reader as the people the rule
  limits.

## E15. An email address isn't a person
Rows or sign-ups that share an email can be different people (a parent and a teen). Nothing merges people, their
shifts, or their details by email alone; an under-18 using an adult's email is their own person reached through that
adult.
- **Why:** merging by email puts a parent on a teen's shift, drops the teen, and still reports success.
- **Check:** a test imports a parent and a teen with one email on different shifts.

## E16. A page that adds history steps owns Back, Forward, and the end
When a page pushes its own history entries (a step-through), each entry carries the page's marker and enough to
rebuild that step (an index, and the person's key, not their position). popstate ignores entries without the
marker; landing on a step runs the same checks as reaching it by its button; leaving the flow (Confirm, removing
someone, clearing picks) cleans up or skips the entries that no longer make sense, so one Back leaves. History is set
up before the first entry is saved. A drawer that adds an entry for Back and holds a link closes first and then
navigates, or its own `history.back()` undoes the link.
- **Why:** otherwise Back reopens steps that no longer apply, sends stale picks, or takes many taps to leave.
- **Check:** script a browser through Back and Forward from every step, after Confirm, after a remove, and after
  changing who's signing up.

## E17. A quiet fallback says why it fell back
Code that retries with fewer columns "before the update has been run" also reports the first error (Sentry, with its
code and message). Production ran without the passcode update for weeks, and the settings reader's fallback hid it:
pages read the older columns and lost newer settings, with nothing logged (2026-12-20, the Zoom test).
- **Why:** a missing update looks like a wrong page, not an error, and wastes a day of guessing.
- **Check:** every `isSchemaError` fallback logs the first error; after a set of updates, run
  `supabase/checks/missing-updates.sql` (regenerated by `scripts/missing-db-updates.py`) on production.

## E18. A failed connection never triggers a refresh, or holds up the next tap
A tap that fails because there's no connection must not call `router.refresh()`: Next can't load the page's data, so
it leaves for the browser's own error page and the list is gone (2026-12-23, the visitor door). Next also runs Server
Actions one at a time, so a stuck one holds up every tap after it (2026-12-24 and 25, the booth's wheel and drawing).
- **Check:** refresh only when the server answered; `AutoRefresh` catches up when the connection returns. Test a tap
  with the browser offline. On a screen used on weak Wi-Fi, send taps with `fetch` to a route and a 10-second limit,
  and test one that never answers.

## E19. A server page can't read a style from a browser file
A class name exported by a file marked "use client" arrives in a server page as something else, so the link or button
silently loses its look (2026-12-24, the booth's "Add a prize"; 2026-12-29, sign-up's "Sign in" and the two older pages
in issue 541, fixed by moving the shared names to `src/lib/button-classes.ts`).
- **Check:** shared class names live in a plain file, or the button moves into the client piece. Look at every built
  button in a screenshot; the type check doesn't catch it.

## E20. Test a public form with the bot check on
Local runs have no bot-check keys, so they pass whatever the form does. The booth's form moved in the page while it was
sending, React rebuilt the check, and its pass was gone: live, nobody could have spun (2026-12-24, found in code review).
- **Check:** `BotCheck` keeps one place in the page from the first tap to the answer. Run the flow once with a site key
  set and a stand-in for Cloudflare's script, and check that the request carries the pass.

## E21. Row rules show more than your own rows
`organization_members` lets a co-host read everyone's rows on the account they help with, so "is this person an owner?"
without their own id said yes for co-hosts (2026-12-29, found in code review).
- **Check:** a question about the signed-in person filters by their id, and one about their accounts skips closed ones.

## E22. A database client can't be a prop
Admin's account page crashed because a server component was handed the Supabase client as a prop: React copies props to
describe the page in development, and that object can't be copied. **Rule:** a server component that reads the database
makes its own client; pass ids and plain values only. (Stripe part 3, found running the page, 2026-12-30.)

## Retired and merged numbers

None yet. When a number loses its heading, add a line here (`- E7: merged into E2`, or `- E7: retired`) and don't
reuse it.

## Self-check before handing back a build

- [ ] **E1** Every new column: grants checked for anon and authenticated, and a test reads it as the right and wrong person
- [ ] **E2** Every add takes a request id or unique key; every email fires only on a new row or a send claimed in one statement
- [ ] **E3** Every email comes from a stored row with a status and a retry; "who was emailed" is read from those rows; a batch and the sweep both finish in one go; out-of-tries rows are flagged; people with no email are named first and after
- [ ] **E4** Every new check or trigger names its event type; the migration ran locally against every event type; a backfill ran as a report first; kind-specific words come from one helper with a test for other kinds; one-kind pages redirect the rest
- [ ] **E5** Every Supabase call checks `error`; nothing raw reaches a screen or email
- [ ] **E6** Every state shown on the page matches the database's rule, with a test that they agree; every access window tested on both sides; age and under-18 privacy rules checked for every way in
- [ ] **E7** No read-then-act across two calls; a lock or one statement whose own `where` re-checks the condition, compared with what the person saw
- [ ] **E8** Changes that need a confirm or an email can't be made with a plain update; a test proves it
- [ ] **E9** No native listener or observer sets state while a controlled box is typed in; stores notify only on a real change; the root layout touches only `<html>` before hydration
- [ ] **E10** A page that moved its address bar with `replaceState` makes no server call that refreshes it
- [ ] **E11** Each redefined function diffed against its newest earlier version (grep every migration)
- [ ] **E12** Every partial save changes only its own fields; a test proves the others survive
- [ ] **E13** A field shown in a new place: old rows counted and planned for
- [ ] **E14** A rule on who sees a field holds in every reader: other functions, direct table reads, old fields
- [ ] **E15** Nothing merges people by email alone; a parent and a teen on one email stay two people
- [ ] **E16** Back and Forward work from every step, after Confirm, after a remove, and after changing who's signing up; one Back leaves the flow
- [ ] **E17** A fallback to older columns reports the error it fell back from
- [ ] **E18** A tap tried with the browser offline keeps the page and says so on the row; a tap that never gets an answer doesn't hold up the next one
- [ ] **E19** No server page imports a class name from a "use client" file
- [ ] **E20** Every new public form tried with the bot check switched on; the request carries its pass
- [ ] **E21** Questions about the signed-in person filter by their own id, and skip closed accounts
- [ ] **E22** A server component never gets a database client as a prop: it makes its own (the page crashes in development)
- [ ] The project rules: grants in the same migration file, safe to run twice, functions redefined from their latest version, a security test for every RLS and security-definer change
- [ ] `npm run lint && npm run typecheck && npm test && npm run test:db && npm run build` pass

**Candidates for automatic checks** (not built yet): a lint that flags a Supabase call whose `error` is never read
(E5), and a test that lists every column added by a migration with its grants (E1).
