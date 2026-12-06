# Phone audit: setting up a volunteer event, and event day (2026-12-06)

Step 1 of the mobile flow (audit only). Nothing was built or changed. The owner picks what to fix next; then come
mock-ups, the design-review panel, and a build spec.

**How it was checked.** The app ran on this computer with made-up data: a "Cedar Ridge PTO" account with three
volunteer events:
- **Winter Carnival**, published and happening tonight: 12 jobs plus things to bring, 44 shifts, 106 volunteers, 68
  checked in. It's set in Hawaii time so the evening was under way during the audit.
- **Spring Book Fair Night**, published for March: 10 jobs plus things to bring, 36 shifts, 69 volunteers, with many
  gaps.
- **Field Day 2027**, a draft left part-way: 3 jobs, no Coordinators yet.

Each event has full, partly filled, and empty shifts. People: an Account Host, a Coordinator who leads two jobs, a
Volunteer Lead, a parent signing up from the public link, and a volunteer opening their own page.

Most measuring was at phone size (390 × 844), with positions read from the page itself. A keyboard was imitated by
shrinking the screen to 390 × 500. Tablet (820), desktop (1440), and dark mode were spot-checked where the layout
changes. Anything about real keyboards, real sunlight, or a real weak signal says **Check on a real phone**.

Severity: 0 not a problem, 1 cosmetic, 2 minor, 3 major, 4 catastrophe. The six people are listed in
`.claude/skills/design-review/people.md`. Here they're called the organizer at a laptop, the volunteer parent, the band
director, the PTO president, the teacher, and the front office administrator.

---

## Already working

- **Saves as you go, from step 2 on.** Every step after the first saves itself, says "Saves as you go", and warns
  before you leave with something unfinished. Coming back from My events or from the event's own page lands you on the
  right step. The step bar says "Step 2 of 3: Jobs and shifts · 4 jobs".
  Where: `src/app/dashboard/events/[eventId]/volunteering/job-form.tsx`, `src/components/volunteer-steps.tsx`
- **My events says what's next.** A draft card says "Ready to publish: Review and publish". Tonight's event says
  "Today · Check in volunteers", with one filled button at the top of the list.
  Where: `src/app/dashboard/page.tsx`
- **Shortcuts exist.** "Start from one of your events" (duplicate) is the first card on step 1. Each job can build
  several shifts at once ("How to build shifts": Several shifts or One shift), with a preview. A spreadsheet import is
  under More options.
  Where: `src/app/dashboard/events/new/page.tsx`, `src/app/dashboard/events/[eventId]/forms.tsx`
- **The check-in desk is strong on a phone.** It has:
  - an Overview of every job's "11 / 14 here" and its open spots;
  - "Not here yet" with a phone number and Check in;
  - "Need help now" with Add walk-up;
  - search by name or phone;
  - a pinned bottom bar (Check in volunteers, Send a message).

  Check in shows at once even before the server answers. If it fails, it says "That didn't go through. Check your
  signal and tap again." "Release spot" asks before it acts. The page refreshes itself and says when it's offline.
  Where: `src/app/dashboard/events/[eventId]/volunteers/desk.tsx`, `src/components/auto-refresh.tsx`
- **Coordinators get a phone-first bottom bar.** It has one tab per job they lead ("Volunteers at Parking lot"). The
  shift happening now is outlined and marked "Now". Status is in words ("✓ Arrived", "Not checked in").
  Where: `src/app/dashboard/events/[eventId]/lead-stations.tsx`
- **The sign-up sheet works one-handed.**
  - It asks "Who are you signing up?" first, with three large choices.
  - The whole shift row is the tap target, and status is in words ("4 left", "Full").
  - Name, email, and phone open the right keyboards and offer to fill themselves in from the phone.
  - Nothing scrolls sideways, and it reads well in dark mode.

  Where: `src/app/e/[slug]/volunteer/signup-form.tsx`
- **My volunteering has the day-of essentials on the page, not behind a tap.** It shows the time, the job, the
  instructions, the place, and "Your lead: Colin Reyes" with Call, Text, and Email. It also has calendar links and
  "Switch to another time" before a quieter "Cancel this shift".
  Where: `src/app/my/page.tsx`
- **Nothing scrolls the whole page sideways** on any screen checked, at 390, 820, or 1440.
- **Dark mode** reads cleanly on the jobs page, the desk, and the sign-up sheet. A greyed-out Delete job looks
  greyed out.

---

## Journey 1: setting up a volunteer event in short sessions, then filling gaps after publishing

### 1.1 You can't see which jobs need people: they're in a sideways row of tabs, and there's no overview or "Needs work" filter (severity 3)
- **Screen:** Jobs and shifts, draft and published
- **Where:** `src/app/dashboard/events/[eventId]/volunteering/station-steps.tsx:176` (StationTabs)
- **Who it hurts:** the PTO president, the teacher, and the organizer at a laptop
- **Device:** phone, tablet, and desktop. With 11 jobs the row is 1,394 px wide on a 390 px phone; even at 1440 only
  8 of 11 tabs show.
- **State:** draft and published
- **Problem:** Each job's "10 of 24 filled" sits on its tab. Most tabs are off the screen, so you can't tell which jobs
  have gaps without swiping and opening each one. This is exactly what the 2026-12-06 rule on many items covers. The
  desk already solves it with its Overview.
- **Fix:** On phones, open Jobs and shifts on an overview list of every job:
  - each job's name, its status in words ("10 of 24 filled", "Full", "No shifts yet", "No Coordinator yet"), and a
    "Needs work" filter;
  - a total at the top: "69 of 144 spots filled";
  - tapping a job opens it, with "All jobs" to go back.

  On tablet and desktop, keep the tabs but let them wrap, or add the same list beside the job.
- **Tag:** Confirmed in code
- **Past decision this reverses:** 2026-11-02 (band PR 2, #6): "Owner: don't wrap; size tabs so the next one peeks in
  at the edge, a cue to swipe." Already loosened by 2026-12-06 mobile standards #3: "A row of tabs or anything that
  scrolls sideways must not hide items or their status." Building the fix finishes that decision.

### 1.2 The event page's "Needs people" shows only three rows, which crowds out empty shifts, and they don't link anywhere (severity 3)
- **Screen:** the event page (Jobs and shifts card), published
- **Where:** `src/app/dashboard/events/[eventId]/page.tsx:325-343` (needsPeople) and `:2167` (VolunteerStats)
- **Who it hurts:** the PTO president coming back after publishing, and the organizer at a laptop
- **Device:** all
- **State:** published
- **Problem:** The list stops at three rows. In both sample events all three were "Bake sale donations · Cookies (2
  dozen) · Things to bring 0 / 6", while 8 shifts had nobody at all. The sort puts things to bring ahead of empty
  shifts, because of how the "~" sort key compares. The rows aren't links, so "which shifts need people, and how do I
  get there?" has no answer on the page.
- **Fix:**
  - Fix the sort so the emptiest shifts and things to bring mix fairly.
  - Show up to five rows, each linking to its job with the shift highlighted.
  - Add "See all 21 shifts that need people", leading to the overview in 1.1 with "Needs work" on.
  - Use "2 of 6 filled", not "2 / 6" (owner wording, 2026-11-05).
- **Tag:** Confirmed in code

### 1.3 The numbers disagree: "69 of 144 shift spots filled" beside "Open spots 90", "43%", and "85 volunteer spots are still open" (severity 3)
- **Screen:** the event page, published and on event day (Jobs and shifts card, and the To do card)
- **Where:**
  - `src/lib/volunteer-totals.ts:26`: the total adds things to bring to shift spots;
  - `src/app/dashboard/events/[eventId]/page.tsx:2159`: Open spots;
  - `src/app/dashboard/events/[eventId]/page.tsx:481`: "still open".
- **Who it hurts:** the PTO president and the organizer at a laptop (it breaks trust in the numbers, lesson L1)
- **Device:** all
- **State:** published (Book Fair: 144 − 69 = 75, but the page says 90; Winter Carnival: 176 − 106 = 70, but the page
  says 85)
- **Problem:** The sentence counts shift spots and things to bring separately. The bar, the percentage, "Open spots",
  and the To do line add them together.
- **Fix:** Count shift spots only in the bar, the percentage, and "Open spots". Count things to bring on their own
  line. Words:
  - "75 shift spots open · 15 things to bring still needed";
  - To do: "75 shift spots are still open".
- **Tag:** Confirmed in code

### 1.4 The pinned bar on a job is 196–242 px tall on a phone, and on a published event it can cover the box you're typing in (severity 3)
- **Screen:** Jobs and shifts, any job
- **Where:** `src/app/dashboard/events/[eventId]/volunteering/job-form.tsx:331-476` (JobBar), and
  `src/app/globals.css:516-521` (scroll padding 13rem = 208 px)
- **Who it hurts:** the PTO president and the teacher (both on phones)
- **Device:** phone
- **State:** draft (196 px, 23% of the screen) and published (242 px, 29%)
- **Problem:** The bar holds:
  - Saves as you go;
  - Delete job and Add another job;
  - on published jobs, "People have signed up for this job, so it can't be deleted";
  - Preview the sign-up page;
  - Next up.

  It wraps to five lines. The setup pattern (rule 13) says it "stays one line on phones." With a keyboard open (about
  500 px of screen), the bar takes 196 of 500 px. On published events the bar (242 px) is taller than the space the
  page keeps free above it (208 px). So a box you tab into can stop under the bar (lesson L21). "Edit shift" opens
  inside the list, and its lower fields and Save button sit under the bar until you scroll.
- **Fix:** On phones, keep one line: "✓ Saved" on the left and "Next up: Publish" (draft) or "Back to the event"
  (published) on the right. Move the rest:
  - Delete job goes to the job's own header, as a "⋯ More" menu with "Delete job…". When it can't be deleted, the
    reason shows there.
  - Add another job is already "+ Add a job" at the top of the page.
  - Preview the sign-up page joins the status card.

  Open "Edit shift" in a phone bottom drawer (approved 2026-12-06) with Save in it.
- **Tag:** Confirmed in code (measured). Check on a real phone for the keyboard.
- **Past decision this reverses:** 2026-10-30 (volunteer jobs, built pages): "Pinned bar: Delete job and Add another
  job, plus 'Next up: Publish your event'". That moves Delete and Add off the bar on phones only; desktop keeps them.

### 1.5 After publishing, Jobs and shifts opens on a notice and the sign-up card; the first job starts below the screen (severity 3)
- **Screen:** Jobs and shifts, published
- **Where:** `src/app/dashboard/events/[eventId]/volunteering/page.tsx:355` (the "This event is published" notice) and
  `:423` (the sign-up card with Close volunteer sign-up)
- **Who it hurts:** the PTO president filling gaps in the car line
- **Device:** phone
- **State:** published
- **Problem:** The first screen at 390 × 844 holds:
  - a 145 px notice;
  - the sign-up card: link, Copy link, Preview page, Volunteer check-in, Print volunteer badges, a red "Close volunteer
    sign-up", and QR code.

  The job tabs start at 871 px, and the first field at 1,193 px. The 2026-12-06 standard says sign-up links, QR codes,
  and publish controls "stay compact and don't push the main work down."
- **Fix:** Shrink the card to one line on phones: "Sign-up open · 69 of 144 filled" with "Copy link" and a "Share and
  more" button. That button opens a bottom drawer holding the rest: QR code, Preview page, Volunteer check-in, Print
  volunteer badges, and Close volunteer sign-up. Close is set apart there, so it isn't next to everyday buttons.

  Shorten the notice to one line: "Published: changes reach volunteers when they save. Learn more".
- **Tag:** Confirmed in code (measured)

### 1.6 Adding 8 or more jobs means one job at a time, with the name box past halfway down (severity 2)
- **Screen:** Jobs and shifts, "+ Add a job"
- **Where:** `src/app/dashboard/events/[eventId]/volunteering/page.tsx` (`?station=new`) and
  `src/app/dashboard/events/[eventId]/forms.tsx`
- **Who it hurts:** the PTO president and the teacher
- **Device:** phone
- **State:** draft
- **Problem:** Each new job is: choose Shifts or Things to bring, then the name (at 820 px), then Add job, then build
  its shifts. For 10 jobs that's about 10 rounds of scrolling and about 100 taps. Duplicating last year's event is the
  only shortcut when starting fresh. There's no "paste a list of jobs" and no starter set.
- **Fix:** On the empty Jobs step, add "Add several jobs at once": a box where each line becomes a job, a preview
  ("8 jobs: Parking lot, Ticket table, …"), and "Add 8 jobs". Each job then says "No shifts yet" in the overview from
  1.1.
- **Tag:** Confirmed in code

### 1.7 Small numbers have no −/+ buttons yet (severity 2)
- **Screen:** shift forms ("Volunteers needed", "Volunteers per shift", things to bring "How many")
- **Where:** `src/app/dashboard/events/[eventId]/forms.tsx:410`, `:543`, `:800`
- **Who it hurts:** the PTO president and the teacher
- **Device:** phone
- **State:** draft and published
- **Problem:** These are plain type-in boxes. Owner decision 2026-12-06 #1 approved −/+ steppers (44 × 44) around
  `NumberInput`. They aren't built yet.
- **Fix:** Use the shared stepper once it's built: "−" (labeled "Fewer"), the number, and "+" (labeled "More").
- **Tag:** Confirmed in code

### 1.8 Step 1 (new event): the first box sits under the pinned bar, the help line points to the wrong place, and nothing is kept until "Save and continue" (severity 2)
- **Screen:** New event, step 1 (Event details)
- **Where:** `src/app/dashboard/events/new/page.tsx:135`
- **Who it hurts:** the PTO president
- **Device:** phone
- **State:** before the event exists
- **Problem:**
  - "Event name" starts at 795 px, behind the 70 px "Save and continue" bar (top at 774 px).
  - The help line says "Add your team, maps, and volunteer jobs whenever you're ready, from Event settings", but jobs
    are step 2 of the step bar, not Event settings (setup pattern rule 9).
  - If a call interrupts before Save and continue, whatever was typed is gone. The 2026-12-06 standard asks for
    autosave "from the very first step."
- **Fix:**
  - Keep "Start from one of your events" but fold it to one line on phones ("Duplicate one of your events instead"),
    so the name box is on the first screen.
  - New help line: "Next you'll add jobs and shifts. Boxes marked * are required."
  - Keep what's typed on the device until it's saved, and say so under the bar: "Kept on this phone until you save".
- **Tag:** Confirmed in code (measured). Check on a real phone for the interruption.

### 1.9 Small tap targets on setup screens (severity 1)
- **Where:**
  - the date and time picker buttons are 42 × 42 (`src/components/date-field.tsx`, `src/components/time-field.tsx`);
  - "How to build shifts" (Several shifts or One shift) is 40 px tall (`src/app/dashboard/events/[eventId]/forms.tsx:630`);
  - "Lasts more than one day" is a 20 px tall checkbox row on Event details;
  - "← My events" and "← Back to …" links are 17–20 px tall;
  - My events' "Organization page" row link is 20 px tall.
- **Who it hurts:** everyone on a phone
- **Device:** phone
- **State:** draft and published
- **Fix:** Make each one at least 44 px tall. For the checkbox, make the whole row the target.
- **Tag:** Confirmed in code (measured)

---

## Journey 2: event day

### 2.1 The sign-up sheet is about 6 screens long with no shortcut, and "Review and confirm" is only at the very bottom (severity 3)
- **Screen:** public sign-up sheet, after "Just me"
- **Where:** `src/app/e/[slug]/volunteer/signup-form.tsx:326`
- **Who it hurts:** the volunteer parent (two minutes, one hand, a link from a group text)
- **Device:** phone
- **State:** published
- **Problem:** With 10 jobs and 36 shifts the page is 5,681 px tall:
  - Each job repeats the same instructions paragraph.
  - Full shifts take as much room as open ones.
  - There's no way to jump to a job, filter by time, or hide full shifts.
  - After ticking a shift near the top, the name, email, and phone boxes are at about 5,320 px, and "Review and
    confirm" is at 5,741 px. Nothing pinned says a shift was picked or how to go on.
  - On weak signal, a long page with no pinned way forward invites giving up.
- **Fix:**
  - Pin a bottom bar once something is ticked: "1 shift picked" and "Review and confirm".
  - Add a line of choices above the jobs: "Open shifts only" (on by default when over 20 shifts) and "By time" or "By
    job".
  - Fold each job's repeated instructions into a one-line "Instructions" that opens.
  - Fold full shifts into "3 full shifts" under each job.
- **Tag:** Confirmed in code (measured). Check on a real phone for weak signal.

### 2.2 The Coordinator page puts finished shifts first; the shift happening now is below the screen, and it says "Tap a button" where there are none (severity 3)
- **Screen:** Event day for a Coordinator ("Volunteers at Parking lot")
- **Where:** `src/app/dashboard/events/[eventId]/lead-stations.tsx:125-143` and
  `src/app/dashboard/events/[eventId]/contest-day/page.tsx:128`
- **Who it hurts:** Coordinators and the front office administrator (glancing many times a minute)
- **Device:** phone
- **State:** published, event day
- **Problem:**
  - Shifts run in time order, so at 8:45 PM the 3:00 and 5:00 shifts, which are over and faded, come first. The "Now"
    shift starts at about 1,340 px, two screens down, behind the bottom bar.
  - With 4+ shifts per job it gets worse.
  - The line "Tap a button once; it saves right away." is wrong for volunteer events: Coordinators see status only;
    the desk checks people in.
  - An empty upcoming shift says "0 of 0 here".
- **Fix:**
  - Put the "Now" shift first, then later shifts, then finished ones folded under "Earlier shifts (2)".
  - For volunteer events, replace the line with "Volunteers check in at the volunteer desk. This shows who has
    arrived." It's already on the page lower down; move it up and drop the duplicate.
  - An empty shift says "No one signed up · 6 open spots".
- **Tag:** Confirmed in code

### 2.3 The Volunteer Lead's and Host's event page on the day leads with "Links to share"; check-in starts under the bottom bar (severity 2)
- **Screen:** the event page on event day (Lead and Host)
- **Where:** `src/app/dashboard/events/[eventId]/page.tsx:1322` (ShareLinks, above the Event day card)
- **Who it hurts:** the Volunteer Lead and the PTO president on the day
- **Device:** phone
- **State:** published, event day
- **Problem:**
  - The 290 px Links to share card sits above "Event day". The Lead's "Volunteer check-in" button starts at 814 px,
    under the pinned bottom bar (top at 778 px). The bottom bar's "Check in volunteers" softens this, which is why it's
    a 2.
  - "Needs people" on the day still lists bake-sale items, not shifts happening now or next. The desk's "Need help now"
    already has the right list.
- **Fix:**
  - On the event's day, show the Event day card first and Links to share after it, folded to one line ("Links to
    share: Event page, Volunteer sign-up").
  - On the day, title the list "Need help now" and show this hour's and the next hour's shifts with open spots, the
    same as the desk.
- **Tag:** Confirmed in code (measured)

### 2.4 The Coordinator's My events card says "Happening today" with no way in; the only filled button is "Join the pilot" (severity 2)
- **Screen:** My events, as a Coordinator
- **Where:** `src/app/dashboard/page.tsx:954`
- **Who it hurts:** Coordinators
- **Device:** phone
- **State:** published, event day
- **Problem:** The Host's card gets "Today · Check in volunteers", but the Coordinator's only says "Happening today".
  The page's one filled button is the pilot invitation below.
- **Fix:** Add a filled button on the Coordinator's card on the day: "Today · See who's here", going to their first
  job. Make "Join the pilot" an outline button while any event is today.
- **Tag:** Confirmed in code

### 2.5 The public event page on the day doesn't say it's today or help someone find their shift (severity 2)
- **Screen:** public event page
- **Where:** `src/app/e/[slug]/page.tsx` (only festivals get "Happening now", line 343)
- **Who it hurts:** the volunteer parent and the public
- **Device:** phone
- **State:** published, event day
- **Problem:** At 8:50 PM the page still says "Sign up to volunteer · Pick a shift that works for you." There's no
  "Today" and no "Already signed up? See your shift". The organization page already shows "Today" and "Happening now"
  (2026-11-21), so the two pages disagree (lesson L19).
- **Fix:**
  - Under the date, add "Today · Happening now" while shifts are under way.
  - Add a link under the volunteer card: "Already signed up? See your shift", going to My volunteering.
  - When no shift has open spots left today, the card says "Today's shifts are under way".
- **Tag:** Confirmed in code

### 2.6 My volunteering: the lead's Call, Text, and Email links and the calendar links are 20 px tall, and there's no map link (severity 2)
- **Screen:** My volunteering (a volunteer's own page)
- **Where:** `src/app/my/page.tsx:398` onward
- **Who it hurts:** the volunteer parent (one-handed, in the sun)
- **Device:** phone
- **State:** published, event day
- **Problem:**
  - "Call (512) 555-0122", "Text" (29 × 20), and "Email" sit close together, each 20 px tall. A mis-tap calls instead of
    texting.
  - The address has no Map or Directions link, while the public page has "Directions".
  - On the day, nothing says "Today".
- **Fix:**
  - Make the lead's contact three 44 px buttons side by side: "Call", "Text", "Email".
  - Add "Directions" after the address.
  - Head the day "Today · Sat, Dec 5" when it's today.
- **Tag:** Confirmed in code (measured)

### 2.7 Coordinator view: phone numbers are short tap targets in a long list (severity 1)
- **Where:** `src/app/dashboard/events/[eventId]/lead-stations.tsx` (each volunteer's phone link, about 20 px tall)
- **Who it hurts:** Coordinators
- **Device:** phone
- **State:** event day
- **Fix:** Make the whole volunteer row 44 px or taller, with the number as a full-height "Call" target on the right.
- **Tag:** Check on a real phone

### 2.8 Weak signal: the public pages have no offline message (severity 2)
- **Where:** `src/app/e/[slug]/volunteer/signup-form.tsx` (the desk and the Coordinator pages already have one, in
  `src/components/auto-refresh.tsx`)
- **Who it hurts:** the volunteer parent
- **Device:** phone
- **State:** published
- **Problem:** If the connection drops while signing up, there's no line saying so before "Review and confirm" fails.
  The page's own size and speed on a real weak signal weren't measured, because a development server isn't a fair test.
- **Fix:** Above the pinned bar from 2.1, show "You're offline. Your picks are kept here; confirm when you're back
  online." Keep the ticked shifts and typed details on the device.
- **Tag:** Check on a real phone

---

## For the owner to pick from

The 3s, in the order I'd fix them:
1. **Overview list with "Needs work"** for jobs (1.1). It also fixes "where are the gaps?" (1.2).
2. **Honest numbers** (1.3). Small and quick.
3. **A one-line job bar on phones, and Edit shift in a bottom drawer** (1.4).
4. **A compact sign-up card after publishing** (1.5).
5. **A pinned "Review and confirm" and "Open shifts only" on the sign-up sheet** (2.1).
6. **The Coordinator page's "Now" shift first** (2.2).

Nothing checked hides more from a role on phones than on desktop. No finding needs a database change.

## Notes
- Data and the re-runnable seed: `/tmp/claude-0/s/885820580098/scratchpad/mobile-audit/seed.sh` (made-up people only).
- The local database had one update beyond main (20270213000000, from another helper's branch). Every one of main's
  updates was in place, so it didn't affect these pages.
