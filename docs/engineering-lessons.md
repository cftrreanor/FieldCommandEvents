# Engineering lessons

What the Software Engineer on the review panel keeps finding, written as rules, so a built page doesn't get dinged for
the same thing twice. Each lesson came from at least two reviews (listed under "Seen in"). The design side has its own
file, `docs/design-lessons.md`.

**How this file is used** (see `.claude/skills/design-review/SKILL.md`, step 7):
- **Before** building anything (a migration, an action, an email): read it.
- **Before** handing a build back for review: go through the self-check at the end, fix what fails, and say in the
  hand-back that you ran it.
- **After** every review: an Engineer finding seen for the second time becomes a lesson here. A lesson that gets dinged
  again gets a sharper rule, or an automatic check.
- **Never** show this file to the reviewers. They review cold; this file only changes what we do before they look.

## E1. A new column gets the grants for everyone who reads it, and a test as that person
Tables here use column-level grants, so adding a column is also deciding who may read and write it. Grant `select` to
every role that reads it (not only `insert`), keep it from roles that mustn't see it, and test it by reading as that
role. A test that inserts as the superuser proves nothing about grants.
- **Why:** a read that names one ungranted column fails as a whole, and if the error is ignored (E5), the data just
  vanishes from the page.
- **Seen in:** volunteer setup built, part 1 (anon could read `shifts.changed_by`) and part 2 (`invitations.invitee_name`
  granted insert but not select, so every invited Coordinator vanished; severity 4).
- **Check:** for each new column, `has_column_privilege` for anon and authenticated is what you meant, and a security
  test reads it as a host and as someone who mustn't.

## E2. Every add and every send is safe to tap twice or retry
Anything that adds rows takes a request id, or has a unique key that makes a second try a no-op. Anything that emails
does so only when a row was newly inserted, never because the action ran.
- **Why:** phones on weak signal retry, and people double-tap. Two jobs, two lists, or two "You're the Coordinator"
  emails follow.
- **Seen in:** volunteer setup built, part 1 (retries double-added jobs and shifts; a double tap on Save shift showed a
  false conflict) and part 2 (Coordinator save emailed every time; lists and items had no request id).
- **Build with:** `src/lib/request-id.ts` and the `setup_requests` table. Use `.select()` on an upsert to learn
  whether the row is new.
- **Again in:** My team built, 2026-12-08 (resend's 30-second guard said "Sent again." and sent nothing; two taps at
  the same moment both read "not delivered yet" and both sent). **Sharper rule:** claim the send in one statement
  (`update … set sending_at = now() where … is null or older than 30 seconds returning …`) and send only if a row came
  back; a guard that skips a send never says it sent.

## E3. Emails go out from a stored list
An action that emails people writes one row per email first (a unique key, the name, email, and text copied in, and a
status of queued, sending, sent, or failed, with `claimed_at` and `tries`), in the same transaction as the change. A
sender claims rows, and the daily cron retries stale ones. Recipients and "who was emailed" always come from those
rows, never from the page, the web address, or memory.
- **Why:** without a stored list, a crash or a lost connection means people are cancelled and never told, or told
  twice, and nobody can say which.
- **Seen in:** volunteer setup built, part 2 ("Emailed X" read from the web address; the date-move email waited inside
  `after()` with no `maxDuration`) and the needs-question mock-up panel and light check (the cancel emails had no table,
  then no "sending" state).
- **Again in:** volunteer needs built (2026-12-07): a batch sent inside `after()` stopped after about 75 emails and
  left the rest for the once-a-day cron; people with no email address were canceled with no email. **Sharper rule:**
  a batch keeps claiming until none are left, from a route with a long enough `maxDuration`, and anyone who can't be
  emailed is counted and named before the action, so a person tells them.
- **Again in:** volunteer needs re-check (2026-12-07): the daily sweep sent one page of 200 and stopped, and rows
  that failed three times were dropped silently. **Sharper rule:** the sweep loops pages like the batch does, and
  an email that runs out of tries is flagged so the organizer is told.
- **Build with:** `room_schedule_emails` (migration 20270130) and `signup_change_emails`.
- **Again in:** More options built check, 2026-12-08 (Release spot showed "was emailed" without reading whether a row
  was queued, and named a different person than the one the function emails; severity 2).
- **Again in:** conference setup light check, 2026-12-09 (change emails would send one by one inside the save, with no
  record of who was missed; Engineer, Next).

## E4. A rule on a shared table is scoped and tested against the rows already there
`events` and other tables hold every kind of event. A new check, trigger, or default names the event type it's for,
and is tried against existing rows: published events of other kinds, old events with odd data, and the order other
functions update columns in. A backfill runs as a report first and changes no published page.
- **Why:** a check that's true for new volunteer events can fail every published band contest, and the migration
  stops.
- **Seen in:** volunteer setup built, part 2 (the opening-time trigger refused `reschedule_event`, which moves the
  start before the opening day) and the needs-question light check (the "at least one box" check would have failed
  every published non-volunteer event; severity 4).
- **Again in:** volunteer needs re-check (2026-12-07), in the app instead of the database: volunteer-only wording was
  gated by `kind === "volunteer"` in about 40 places with no test for other kinds, and one new page (who's bringing
  what) opened for any kind. **Sharper rule:** wording that differs by kind comes from one `words(kind)` helper, a
  unit test asserts other kinds keep their words, and every new page for one kind redirects the others.
- **Check:** run the migration on the local database, which has every event type, and add a security test that a
  published event of another kind still saves.
- **Again in:** More options built check, 2026-12-08 ("Lead:" became "Coordinator:" in every kind's email and
  calendar, while band contests still say "Lead" in the app; Content, severity 2).

## E5. No error is ignored, and no raw error is shown
Every Supabase call checks `error`. A failed read logs it and shows the page's normal failure state; a failed write
says what didn't happen in plain words. System text never reaches the screen or an email.
- **Why:** an ignored error turned a missing grant into "nobody is invited", which looked like a working page.
- **Seen in:** volunteer setup built, part 2 (the Coordinator loader swallowed a refused read; "Saved, but the email
  didn't go: ${sent}" showed raw system text) and part 1 (save failures all said the same thing).

## E6. The page and the database decide a state the same way
"Open", "live", "ready to publish", and similar states are worked out in one place, a database function or one shared
helper the database matches, with a test that the two agree, including time zones and daylight saving.
- **Why:** when the page thinks sign-up is open and the database doesn't, a parent fills in the whole form and is
  turned away.
- **Seen in:** volunteer setup built, part 1 (an unpublished event with sign-ups treated as a draft) and part 2 (the
  page ignored the sign-up opening time), and the needs-question light check ("live" meant published, not "has
  sign-ups").
- **Build with:** `src/lib/volunteer-signup.ts` and its test.
- **Again in:** My team built, 2026-12-08 (the removal email read "today" in UTC while the page and database used each
  event's time zone; `team_can_add` had the 10-day window with no test of it). **Sharper rule:** every access window
  has a test on each side of the line (5 days in, 20 days out) for every function that uses it, and emails read dates
  the same way the page does.
- **Again in:** More options mock-up panel, 2026-12-08 (an items list's Adults only is enforced by the sign-up page but
  not by `sign_up_volunteer`, and `import_volunteer` checks no age rule at all). **Sharper rule:** every age rule is
  checked in the database for every way in (sign-up, group, import), and the page reads the same rule.
- **Again in:** More options light check, 2026-12-08 (import kept a teen's own phone number, breaking "never the teen's
  number" that the roster keeps). **Sharper rule:** every privacy rule about under-18s is listed with every way data
  comes in (sign-up, group, import, organizer adds) and has a test for each.
- **Again in:** volunteer event-day built check, 2026-12-12 (the page offers marking only on the Now card, but `set_volunteer_status` let a Coordinator change ended and earlier-day shifts; Engineer, severity 2, issue 484).

## E7. Check-then-act happens in one step
Don't read a count, then act on it in a second call. Lock the row (`for update`), or do it in one statement
(`delete … returning`), and compare against what the person saw (a version, or the ids on screen). Public writes that
depend on a part being on take a share lock.
- **Why:** someone signs up in the gap and is cancelled without being told, or a thing with a sign-up is deleted.
- **Seen in:** volunteer setup built, part 1 (shift versions) and part 2 (`removeThing` checked "claimed", then
  deleted), and the needs-question panel and light check (the list could change while the drawer was open; a sign-up
  could land mid-switch).
- **Again in:** volunteer needs re-check (2026-12-07): the cancel deleted rows using a "stays" flag read a moment
  earlier, so a check-in landing in between was deleted. **Sharper rule:** the `delete`'s own `where` re-checks the
  condition (`checked_in_at is null and starts_at > now()`), so the compare catches the change.
- **Again in:** volunteer fixes mock-ups, 2026-12-08 (Undo of a just-saved job would check for sign-ups, then delete,
  and deleting cascades to sign-ups). **Sharper rule:** an Undo that deletes locks the row and re-checks "no sign-ups"
  in the delete's own `where`.
- **Again in:** volunteer event-day built check, 2026-12-12 (the "already so" branch treated someone else's identical change as the caller's retry and returned Undo, which then reversed the other person's mark; a no-op answer must say whose change it was; Engineer, severity 2, with the consultant at 3).

## E8. Every change goes through its guarded function
When a change needs a confirm, an email, or a check, grant only what creating a row needs (`insert`), and make every
later change call the security-definer function. A plain `update` from a second tab or an old page must be refused.
- **Why:** a direct update skips the confirm and the emails.
- **Seen in:** volunteer setup built, part 1 (the step 1 update still ran on a live event) and the needs-question light
  check (update rights on the two checkboxes would let a stale tab hide sign-ups with no email).
- **Check:** a security test does the direct `update` as a host and expects it refused.

## E9. Nothing outside React sets state while a controlled box is being typed in
Watch a form part through its own callbacks (an `onChange` prop on the component), never a native `input` listener or
a MutationObserver that calls `setState` or a store's notify. A store update from a native listener re-renders at once,
before React reads the box, so a controlled box gets its old value back: each letter typed disappears. Stores notify
only when what readers show changes, not on every letter.
- **Why:** the check passes with plain (uncontrolled) boxes, then breaks the first controlled one (address search) only
  where it's turned on, which is production.
- **Seen in:** volunteer event Details after PR 386 (the place box watcher wiped every letter typed in address search
  and re-rendered the page twice a letter); `setPending` re-rendered every reader of the pending store at every letter
  on every autosaving step.
- **Check:** with search mocked (`page.route` on `/api/places/*`), type into each search box at 390 wide and read the
  box back; count renders per letter with a React Profiler.
- **Again in:** keyboard fix quick-check fixes, 2026-12-07 (the shared keyboard measure in the root layout marked pinned
  bars `data-stuck` before React had hydrated the page under them: a hydration mismatch, shown as "1 Issue" in dev).
  **Also:** code in the root layout changes only `<html>` until the page has loaded and gone idle; check with Next's
  dev overlay showing no issues on each screen.

## E10. After moving the address bar with `history.replaceState`, nothing refreshes the page
A server action that calls `revalidatePath` refreshes the page the address bar names. If `replaceState` moved it to
another route (the new-event form now saying `/dashboard/events/[id]/edit`), the refresh loads that route in place of
the one on screen: the form remounts and loses what's typed, mid-sentence. Such a page's actions skip the refresh
(`onNewPage`), or the page moves with the router instead.
- **Why:** it looks fine until the second save, and Next's docs only promise `usePathname` stays in step.
- **Seen in:** volunteer event Details after PR 386 (checking a box after the first save swapped in the draft's page,
  emptying the place box and the boxes typed into since).
- **Check:** on a new event, save once, then check a box and type: a Profiler mount count stays the same.

## E11. A function is redefined from its latest version, found by searching every migration
Before `create or replace function`, search all of `supabase/migrations/` for that function's name and copy the newest
file's text; change only what the job needs, and diff the result against that text.
- **Why:** copying an older version silently undoes every rule added since, and the old tests still pass.
- **Seen in:** My team re-check, 2026-12-08 (severity 4: `undo_team_removals` was copied from 20270120, not 20270214,
  and Undo turned a co-host of one event into a co-host of every event). A standing project rule, broken once and
  caught only by review.
- **Check:** `grep -l "function public.<name>" supabase/migrations/*` and diff the new body against the last hit; a
  security test for each rule the newest version added (here: undoing a one-event co-host restores only that event).

## E12. A save writes only the fields its screen shows
A screen that edits part of a row saves through a function that changes only those fields (and only the one that
changed, for save-as-you-go), never a whole-row update that also writes fields the screen doesn't hold.
- **Why:** a whole-row save from a page without the instructions box erases the instructions, and two organizers on
  two screens overwrite each other.
- **Seen in:** More options mock-up panel, 2026-12-08 (`updateStation` writes the instructions and Adults only on every
  save; severity 4).
- **Check:** a test saves each field alone and checks every other field is unchanged.

## E13. Before showing a stored field somewhere new, look at what old rows hold
Turning on a field in a new place (a sign-up page, an email) shows every value already stored, including ones from
before a redesign and ones carried by copies. Count them first, and plan for them (clear, flag, or show only once
re-saved) before release.
- **Why:** old values appear on live pages at once, before any organizer looks.
- **Seen in:** More options mock-up panel, 2026-12-08 (old "report to" places on volunteer jobs, hidden on the sign-up
  page on purpose, would have appeared on published events; severity 3).
- **Check:** a read-only count of rows with the field set, by event status, before the build is merged.

## E14. When a rule changes what a function returns, every reader follows it
Tightening who sees a field (a phone number, an under-18's details) covers every page that reads it: other functions,
direct table reads, and older pages that read the old field. Grep for every read of the table and the field, not only
the new page's.
- **Why:** a rule kept in one function leaks through the pages that read around it, or breaks the ones that read the
  old field.
- **Seen in:** More options built check, 2026-12-08 (the roster hid a teen's own phone, but the check-in desk read the
  volunteers table directly and showed it as a guardian's; a Coordinator's panel and the band contest page read the old
  field and lost the adult's number; Engineer, severity 3).
- **Check:** grep the column and the function's old field across `src/`; a test for each reader as the people the rule
  limits.
- **Again in:** conference setup light check, 2026-12-09 (a times change checks booked families with the signed-in
  person's access, but only the teacher can read bookings, so a co-host's save drops families unseen; Engineer, Next).
- **Again in:** volunteer event-day built check, 2026-12-12 (the roster never sent an under-18's own phone, but sent their own email under a button labeled with the parent's name; a rule about a minor's contact covers every channel; Engineer, severity 3).

## E15. An email address isn't a person
Rows or sign-ups that share an email can be different people (a parent and a teen). Nothing merges people, their
shifts, or their details by email alone; an under-18 using an adult's email is their own person reached through that
adult.
- **Why:** merging by email puts a parent on a teen's shift, drops the teen, and still reports success.
- **Seen in:** More options built check, 2026-12-08 (import grouped rows by email and `import_volunteer` matched on
  `(event_id, email)`; Consultant and Engineer, severity 3).
- **Check:** a test imports a parent and a teen with one email on different shifts.

## E16. A page that adds history steps owns Back, Forward, and the end
When a page pushes its own history entries (a step-through), each entry carries the page's marker and enough to
rebuild that step (an index, and the person's key, not their position). popstate ignores entries without the
marker; landing on a step runs the same checks as reaching it by its button; leaving the flow (Confirm, removing
someone, clearing picks) cleans up or skips the entries that no longer make sense, so one Back leaves.
- **Seen in:** volunteer sign-up built check, 2026-12-09 (an "#more" link reset the sheet; 6–10 Backs after Confirm;
  Back reopened the parent's own job page after "Only my child", and picks there were sent; the first entry was saved
  before Next set up history, so Back reloaded the page).
- **Check:** script a browser through Back and Forward from every step, after Confirm, after a remove, and after
  changing who's signing up.
- **Again in:** volunteer event-day built check, 2026-12-12 (a drawer that adds a history entry for Back ran `history.back()` on close while a link in it navigated, so picking a job bounced back; close first, then go; Engineer, confirmed by the builder).

## Self-check before handing back a build

- [ ] **E1** Every new column: grants checked for anon and authenticated, and a test reads it as the right and wrong person
- [ ] **E2** Every add takes a request id or unique key; every email fires only on a new row or a send claimed in one statement
- [ ] **E3** Every email comes from a stored row with a status and a retry; "who was emailed" is read from those rows; a batch and the sweep both finish in one go; out-of-tries rows are flagged; people with no email are named first and after
- [ ] **E4** Every new check or trigger names its event type; the migration ran locally against every event type; a backfill ran as a report first; kind-specific words come from one helper with a test for other kinds; one-kind pages redirect the rest
- [ ] **E5** Every Supabase call checks `error`; nothing raw reaches a screen or email
- [ ] **E6** Every state shown on the page matches the database's rule, with a test that they agree; every access window tested on both sides
- [ ] **E7** No read-then-act across two calls; a lock or one statement whose own `where` re-checks the condition, compared with what the person saw
- [ ] **E8** Changes that need a confirm or an email can't be made with a plain update; a test proves it
- [ ] **E9** No native listener or observer sets state while a controlled box is typed in; stores notify only on a real change
- [ ] **E11** Each redefined function diffed against its newest earlier version (grep every migration)
- [ ] **E10** A page that moved its address bar with `replaceState` makes no server call that refreshes it
- [ ] **E12** Every partial save changes only its own fields; a test proves the others survive
- [ ] **E13** A field shown in a new place: old rows counted and planned for
- [ ] **E14** A rule on who sees a field holds in every reader: other functions, direct table reads, old fields
- [ ] **E15** Nothing merges people by email alone; a parent and a teen on one email stay two people
- [ ] The project rules: grants in the same migration file, safe to run twice, functions redefined from their latest version, a security test for every RLS and security-definer change
- [ ] `npm run lint && npm run typecheck && npm test && npm run test:db && npm run build` pass

**Candidates for automatic checks** (not built yet): a lint that flags a Supabase call whose `error` is never read
(E5), and a test that lists every column added by a migration with its grants (E1).
