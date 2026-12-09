# Volunteer sign-up path, phone first

Phase: **Design** (mock-ups, round 3, with the quick-check fixes). Owner decisions VS1–VS10: `docs/design-decisions/2026-12-09-volunteer-signup.md`.
Mock-ups: `docs/design-reviews/2026-12-09-volunteer-signup-mockups/` (`00-overview.png` is the contact sheet of every
phone shot in light mode; `01`–`09` are today's pages, `10` onward are the redraw). The throwaway mock route is
`/qa/volunteer-signup-mockups?s=<state>` (git-ignored; `?s=before-*` shows today's real components with the same sample
data). Made-up people only: Winter Carnival at Cedar Ridge Elementary, the parent Maya Brooks signing up herself and her
child Sam, and the coordinator Colin Reyes.

**Rounds.** Round 1 drew the path. Round 2 (a light check by a consultant and an engineer) put back what round 1 changed
by mistake: same-time shifts grayed out, today's who-sees-what sentences, today's disabled Confirm, and today's error
page with no connection; it also drew the missing states (section 10). Round 3 follows the owner's VS3–VS6: three new
things on the public page and My volunteering (section 8), and the sign-up sheet's picking part as a step-through with
no job tabs (section 3). A quick check of the step-through then found two severity 3 problems (age rules and "Same
shifts as you"), fixed in section 3 with VS7–VS8 folded in. Where rounds differ, the latest wins.

**Rule: interface only.** These pages change how they look and are laid out, never what they do: the same questions in
the same order of meaning, the same rules, saves, emails, defaults, consent and permission steps, and who sees what.
Wording, layout, tap size, and screen-reader fixes are interface and stay in. Anything else needing new behavior is not
drawn; it is listed under "Filed as issues". **Exceptions, owner-approved:** VS3 (issues 426–428), marked **New (owner
VS3)**, and VS5's step-through, which changes the screens but not the questions, rules, or saves.

**Scope.** The public event page for a volunteer event (`src/app/e/[slug]/page.tsx`), the sign-up sheet
(`src/app/e/[slug]/volunteer/`), the confirmation after signing up, and My volunteering (`src/app/my/`). Not in scope:
emails, the organizer's pages, other event kinds' public pages, and the Coordinator event-day page (issue 394).

## 1. Today's app

Read from the code on `claude/mobile-redesign` at `f01f02c8`. Screens 01–09 show it with the sample data.

**Public event page** (`src/app/e/[slug]/page.tsx`)
- Heading at 202–221: name, date, place, a "Directions" link about 20 px tall, and the event notes in full. On the event
  day (`isEventDay`, 152) it adds the AutoRefresh status (210), but the date never says "Today".
- Cards at 237–330. Sign-up open: one whole-card link "Sign up to volunteer · Pick a shift or something to bring. It
  takes about a minute." (261–270). Every part closed: "Volunteer sign-up is closed" with "See the shifts and items →"
  (271–280). Opens later: 281–296. "Your volunteer shifts" (297–310) only on a device or account that already signed up.
- When the organizer has switched sign-up off there is no volunteer card at all (157–159; comment at 102).

**Sign-up sheet** (`src/app/e/[slug]/volunteer/page.tsx`, `signup-form.tsx`)
- Heading (`page.tsx` 237–251) with the event notes in full. Closed: "Volunteer sign-up is closed." and "Questions? Email
  the organizer at …" (359–372), then More ways and the shifts read-only. Every shift full: 373, 428–466.
- Who step (`signup-form.tsx` 818–886): "Just me", "Me and others", "Only my child or children" (120).
- Picking (989–1220) is one long page: phones list every job (about 4,600 px, screen 04); wider screens with more than 5
  jobs get a sideways-scrolling row of folder tabs (1016, 1089–1117). A shift at the same time as one already picked is
  grayed out with "Same time as your Concessions shift" or "Same time as Sam's Cake walk shift" (240–248); age and
  adults-only rules gray out rows with the reason (230–238); full shifts are faded, and once something is picked the first
  one gets "This shift is full. Pick another time, or see more ways to help below" (1027, 1476).
- Details "2. Your details" sit under the jobs on the same page (1221–1308); "Only my child or children" starts with
  "1. Your details (parent or guardian)", its own hints (1275, 1295), and "Next: add your child" (1315). The phone hint
  always says who sees the number (`PHONE_SEEN_BY`), with "Also used for anyone you add…" once someone is added (1297).
- The way on sits at the very bottom (339–417). "Me and others" before anyone is added: "Save and add another person"
  with a quiet "Review and confirm" link; the keyboard's Go goes to Review (40–43, 378–399). Each person added gets the
  same jobs list for their own shifts (542–613).
- Adding someone (453–538): email hint with "you won't see their shift on My volunteering" (517–518); phone hint (524).
- Review (617–814): Confirm disabled until the permission box is checked and nothing is flagged (787), with "Check the
  box above to confirm." or "Pick a new shift for anyone flagged above to confirm." (793–801), and fine print about who
  sees details, first names on the items list, and how long details are kept (803–807). After Confirm, the server's own
  message shows in the error box (`actions.ts` 252–259). With no connection, the page's error panel replaces the form and
  the picks are gone (screen 06).

**Confirmation** (`signup-form.tsx` 1537–1638): the lists, the email line at the bottom, or "Save this page or take a
screenshot so you have your sign-up." when no email went out (1618); small calendar text links.

**My volunteering** (`src/app/my/page.tsx`, `forms.tsx`)
- Live organizer messages already show (111–119, 243–247, `liveVolunteerBanners` in `src/lib/event-banners.ts`).
- "What you're bringing" comes before the shifts (314); "Maps and documents" after them (353–358). Day headings never say
  "Today". Shift card (381–480): Call, Text, and Email about 20 px tall; calendar links on every card (450–457); no
  Directions. Switch starts on "Pick a shift" (`forms.tsx` 84–86). After canceling, the card is gone (`actions.ts`
  61–62). Item cancel asks "Cancel bringing … ? Someone else can sign up for it." (`forms.tsx` 28). "Find your sign-ups"
  says "Tap it on this device and we'll remember you here." (295). "Thank you for helping!" (364–368) has an exclamation
  point.

## 2. Mobile audit, Journey 2: already fixed or still open

From `docs/design-reviews/2026-12-06-mobile-audit.md`.

| Item | Today | This redraw |
|---|---|---|
| 2.1 The sheet is about 6 screens long; the way on only at the bottom | **Partly fixed.** Instructions clamp; phones list every job instead of a sideways tab row | The step-through (VS5): a one-screen job list, then one job at a time, with the pinned bar always holding the way on |
| 2.5 Public page: no "Today", no "Already signed up? See your shift" | **Partly fixed.** AutoRefresh status on the day | "Today ·" before the date; "Already signed up?" link on the card |
| 2.6 My volunteering: 20 px links, no Directions, no Today | **Not fixed** | 44 px Call, Text, Email, calendar, Cancel, Forget; Directions; "Today · Sat, Feb 6" |
| 2.8 No offline line on the sheet | **Not fixed.** A failed send shows the error panel and loses the picks | Drawn as today (38). Keeping the picks and saving the form are filed as issues |

## 3. The sign-up sheet as a step-through (VS4, VS5, VS6)

One layout at every width and either way a device is turned (VS4): one column, `max-w-2xl`, no job tabs. At 1440 the
same column is centered (21, 22, 23, 24 at 1440).

**Steps**
1. **Who you're signing up (20)**, unchanged.
2. **"How would you like to help?" (21).** Two big choices, "Work a shift" and "Bring something", each with its count
   ("32 open spots", "Bake sale · 6 items still needed"), shown only when the event has both. An event with one part
   skips it. Each list has "‹ How would you like to help?" to come back.
   **VS8:** on an event with both parts, "Save and pick more" always comes back here, even when one side has nothing
   open, so people can see it's full. **VS9:** once a side has at least one pick, it shows "Picked so far:", one line per
   pick ("Concessions · 4:00 – 5:30 PM", "Cupcakes (2 dozen)", today's item names), the first three then "and 1 more",
   and "Pick more shifts ›" or "Pick more items ›". Each side decides on its own: with shifts picked and no items, only
   the shift side says "Picked so far" and the item side keeps "Bake sale · 6 items still needed" (21b). Both sides
   picked (21b1); four shifts (21b2). Before anything is picked, both keep their starting text (21). Nothing before
   Confirm says "signed up": the bar says "2 shifts, 1 item picked" and list rows "✓ 1 shift picked". A side with nothing
   open stays and says so in today's words: "All covered" for items (21c, the items' tab note today) and "Every shift is
   full" for shifts (today's sheet note). An event with only shifts or only items goes back to its list (23).
3. **The job list (22, 23).** One row per job, in the organizer's order: name, hours, open spots ("Cake walk ·
   4:00–8:00 PM · 9 open spots"). Jobs with no open spots fold to the bottom as "1 full job" (23b opens it). A job with
   picks shows "✓ 1 shift" and a brand border. The whole row is the tap target (64 px or more); its screen-reader name
   reads, for example, "Cake walk, 4:00–8:00 PM, 9 open spots, Needs people, Ages 8 and up, 1 shift picked". The list
   says "open spots" (VS7), and the age tags show for everyone (VS10).
   **Age rules show where people pick, for everyone** (quick check 1): every row carries today's age tags ("Adults only
   (18+)", "Ages 8 and up", "Ages 12 and up"), and each job page repeats them by its name with today's "1 spot per shift
   kept for an adult (18+)" line. Today's sheet shows "Adults only (18+)" and the adults' line on every job; the age
   minimums showed only as grayed rows for a minor, so showing them on the list is the one addition, so a teen sees them
   before choosing (L42).
4. **The job's page (24, 25).** Its description in full, where to report, and today's shift rows with checkboxes: the
   same-time graying ("Same time as your Concessions shift"), age and adults-only rules, spots left, and the first full
   shift's "see more ways to help below" note (25). Two buttons in the bar: "Save and pick more" (back to the list, 23)
   and "Next: your details".
5. **Items work the same way (26, 26b, 26c):** the list of things to bring, then the list's page with today's item rows,
   "What you're bringing (optional)" and "Others see your first name and this note."
6. **Then today's details (27), review, and confirmation.** Details move to their own screen; the boxes, hints, and order
   are today's. "‹ Your picks" goes back to the list.
   **A teen on "Just me" (27c)** gets today's boxes when "I'm under 18" is checked: "First name and last initial" ("For
   example, Emma R. We only keep your last initial."), "How old are you?" ("Under 13? A parent or guardian needs to sign
   you up. Some shifts have a minimum age."), "Parent or guardian's email", and "Parent or guardian's cell phone". Under
   13 (27d): today's stop, "A parent or guardian needs to sign you up", with the page's link and Copy link, the other
   boxes and the way on gone; nothing is saved.
   **Picks the box rules out, exactly as today.** Checking "I'm under 18" grays the shifts a minor can't take that
   aren't picked (`whyNot`, signup-form.tsx:231–238, rows at 1439; adults-only items at 1152). It doesn't remove picks
   already made: the review flags each one, "Cleanup crew is adults only. Pick another shift for you." (617–628,
   690–694), and Confirm stays disabled with "Pick a new shift for anyone flagged above to confirm." until it's changed
   (787, 793–801). Drawn as today (27c, then 37b); no new line on the details step. Because the age tags now show on the
   list and job pages, a teen sees "Adults only (18+)" before picking.

**The pinned bar** always says what's picked, in words, and holds the way on: "1 shift, 1 item picked · Next: your
details". When more than one person signs up, it names whose picks these are: "You: 1 shift, 1 item picked" on Maya's
steps and "Sam: 1 shift picked" on Sam's (32, 32b). On a job page it adds "Save and pick more". It never covers content
(L21), and with the keyboard up it keeps the buttons and drops the status line (26c, L40).

**Each person's picks.** For "Me and others", Maya picks through the list and job pages, then gives her details (27),
then "Save and add another person" (today's main button, with today's quiet "Review and confirm" link under it). Sam's
picks go through the same list and job pages (32, 32b), with "Review and confirm" in the bar, as today's per-person
steps. Jobs his age rules out entirely (Carnival games, ages 12 and up; Cleanup crew, adults only) are grayed out on his
list, can't be opened, and say why ("Not for Sam: ages 12 and up"), as the line above the list promises; on a job page,
single shifts he can't take are grayed with today's reasons.
**"Same shifts as you", exactly as today** (signup-form.tsx:546–547, 571–595): the box copies all of your shifts or
none. It is disabled as a whole when any of your shifts is ruled out for Sam by his age or the adults' spots, or is full
for him, with "Not available for Sam: adults only" or "… a shift is full" (32c, where your shifts include Cleanup crew).
His own picks don't block it, as today: checking it replaces them with yours, so it can't make an overlap (32, enabled).

**Back never loses picks.** The phone's Back and the page's back link ("‹ All jobs", "‹ Things to bring", "‹ Sam's jobs",
"‹ Your picks") go back one step. Each step is a view of the same form state as today, so picks stay until Confirm;
nothing new is saved. Build note: each step gets its own history entry (for example a `?step=` value) so the phone's Back
moves one step instead of leaving the page.

**"Needs people" (VS6).** A job less than half full (open spots more than half of all its spots) gets a small tag on
the list: a plain outline pill in the text color, not amber or red, since it isn't a warning (L9). In the sample, Setup
crew (4 of 6 open), Cake walk (9 of 12), and Carnival games (7 of 10). Full jobs never get it. Build note: the public
spot counts need each shift's total as well as what's left.

**Errors.** Tapping "Next: your details" with nothing picked: the bar says today's "Pick a shift or an item first" (28).
Empty boxes on the details: today's "▲ Fill this in" (28b).

## 4. The rest, page by page

### Public event page (10–15)
- The open card: "Volunteers needed", a filled full-width "Sign up to volunteer", today's one-line promise, and
  "Already signed up? Go to My volunteering" (on the day, "See your shift"). **New (owner VS3, 426):** "32 open spots ·
  6 items still needed" (11, 12).
- Before sign-up opens (10): an outline "See the shifts and items" and "Add a reminder to my calendar".
- Every part closed (13): today's words, the link as an outline button. **New (owner VS3, 427):** sign-up switched off
  (15): a quiet card "Volunteer sign-up isn't open" and "Questions? Email the organizer at …".
- On the day (12): "Today ·" before the date. Directions is 44 px. The notes show in full, as today.

### Sign-up sheet, after the picks (29–38)
- Every shift full (29) and sign-up closed with who to ask (29b), as today.
- Adding Sam (30, 31): today's hints in full.
- Review (33–38): today's required parent or guardian permission box stays whenever anyone is under 18 (`GUARDIAN_CONSENT`,
  or `TEEN_CONSENT` for a teen on their own, 37b), with Confirm disabled until it's checked. Neutral "Under 18" badge;
  "Remove Sam" set apart; consent in a "Permission for Sam" card with today's
  words; today's fine print in full. Confirm in the bar, disabled until the box is checked (34) or a flagged shift is
  fixed (37, filled before Confirm), with today's hint under it. Submitting (35), failed (36), filled after Confirm with
  the server's message (36b), and no connection, as today's error page (38).

### Confirmation (40, 41)
- "Everyone's signed up", focused, with the email line at the top, or today's "Save this page or take a screenshot…" (41).
- One block per person with 44 px "Google" and "Apple / Outlook" calendar buttons.

### My volunteering (50–58)
- Today's order: messages, What you're bringing, the day's shifts, Maps and documents, Sign up for more.
- "Today · Sat, Feb 6" on the day (51), with today's live organizer messages (the real `EventBanners`).
- Shift card: "For Sam B." badge, instructions clamp, Coordinator with 44 px Call, Text, and Email, calendar buttons on
  every card, "Switch to another time" apart from "Cancel this shift".
- Switch (52, 53) starts on "Pick a shift". Cancel (54) names the shift; afterwards the card is gone (55). Item cancel
  (58) keeps today's words. "Thank you for helping", with no exclamation point. "Find your sign-ups" keeps today's words.

### Line counts on a 390 px phone (L37)

| Text | Today | Redraw |
|---|---|---|
| Picking page | about 4,600 px, the way on at the bottom | a list of about 1 screen; one job at a time; the way on always in the bar |
| Event notes on the sheet | 4 lines | 2 lines + Show more |
| Calendar tip on a shift card | 2 lines | ⓘ |
| Review fine print, child email hint, phone hints | as today | as today (kept visible) |

## 5. Shots

Phone is 390 × 844; `-1440` is the desktop width; `-dark` is dark mode. 89 shots plus the overview.

| # | State |
|---|---|
| 01–09 | Today: public page open and on the day, who step, the long pick page, empty-tap errors, picked and filled, adding Sam, Sam's shifts, review, confirm with no connection, confirmation, My volunteering upcoming and nothing upcoming |
| 10–15 | Public: before sign-up opens, open (+1440, dark), today (+dark), every part closed, already signed up, sign-up switched off (+dark, VS3) |
| 20–29 | Sheet: who (+1440, dark), only my child (20b), how would you like to help (21, +1440, dark), back there with shifts picked and no items (21b, VS8–VS9), both sides picked (21b1), four shifts with "and 1 more" (21b2), with every item covered (21c), the job list (22, +1440, dark), after "Save and pick more" (23, +1440), full jobs open (23b), a job page (24, +1440), a job page with an overlap and a full shift (25, +dark), things to bring (26), an item page (26b), its note with the keyboard (26c), details (27), details with the keyboard (27b), a teen's details (27c), the under-13 stop (27d), nothing picked (28), empty boxes (28b, +dark), every shift full (29), sign-up closed (29b) |
| 30–32 | Child: who are you adding, his details with the keyboard up, Sam's jobs (32), Sam's job page (32b), "Same shifts as you" not available (32c) |
| 33–38 | Review (+1440, dark), permission not checked, submitting, failed (+dark), filled after Confirm (36b), filled before Confirm, a teen's adults-only pick flagged (37b), no connection |
| 40–41 | Confirmation (+1440, dark), no email sent |
| 50–58 | My volunteering: upcoming (+1440, dark), today (+dark), switch open, switching, cancel confirm (+dark), canceled, nothing upcoming, new device, item cancel confirm |

The sample data changed in round 3 so the list shows a mix (some jobs need people, one is full): 32 open spots, 6 items
still needed, 3 full shifts, 1 full job. Today's shots 01–09 were retaken with the same data (L26).

## 6. Lessons applied

| Lesson | Where |
|---|---|
| L1 One fact, one source | The bar is the only pick count; the list's and 426's counts are the same open spots |
| L2 Every state | Choice, list, list with picks, full jobs, job page, overlap, items, errors, closed, switched off, all full, failed, no connection, empty My |
| L3 Saving never loses work | Back goes one step and keeps picks; today's failed send is drawn as today and filed |
| L5 One word per thing | "My volunteering" on every page of the path (organizer pages still say "My sign-ups": noted, out of scope) |
| L6 Dark mode | 11, 12, 15, 20, 21, 22, 25, 28b, 33, 36, 40, 50, 51, 54 |
| L7 Don't fade what works | Full jobs fold but stay readable and tappable; Confirm faded only while it can't be used, with the reason |
| L8 Promise only what the app does | Today's who-sees-what sentences stay; the organizer's "their My volunteering page" promise is kept |
| L9 Warnings are earned | "Needs people" and "Under 18" are quiet outline tags |
| L12 Phone basics | 64 px job rows, 44 px buttons and links, no sideways tab row at any width |
| L13 One main action | One filled button per bar; "Save and pick more" is an outline |
| L15 Same kind of page looks the same | Every job and item page has the same parts and the same bar |
| L16 Who sees details | Today's sentences, visible, by each phone box and on the review |
| L21 Pinned bars never hide content | Bottom padding equals the bar |
| L22 Nothing red until a go | Errors only after a tap |
| L24 One tracker, and Back goes back | Back goes one step; the bar is the one place that counts picks |
| L26 Numbers worked out | 32 open spots, 6 still needed, 3 tags from the spot totals, 1 full job |
| L29 One error per problem | The bar says it once |
| L33 Reasons outside the control | Age, adults-only, and same-time reasons on the row; age tags on Sam's list |
| L35 Focus | First marked box takes focus; the confirmation heading takes focus |
| L37 Short version on phones | Line counts above; who-sees-what stays visible |
| L38 One unit per count | "open spots", "still needed", "picked" |
| L40 Keyboard as a 300 px cover | 26c, 27b, 31 |
| L41 Result where you're looking | "Save and pick more" lands on the list with "✓ 1 shift" on that job |
| L42 Rules shown before choosing | Age tags on every list row and job page, for everyone; Sam's ruled-out jobs grayed with why |

## 7. Filed as issues

Ideas that need new behavior, not drawn. For the owner to check before filing:
- Keep the picks and details on the page when Confirm can't reach the server, instead of the error panel (L3)
- Save the sheet on the phone so it survives a lost connection or a closed tab (offline storage, audit 2.8)

## 8. New (owner VS3): issues 426–428

**426. Open spots on the public page's sign-up card (11, 12).** "32 open spots · 6 items still needed": the same counts
as the sheet's job list (open shift spots, items still needed), only for what someone can still take. Count only the
parts still open; leave it off before sign-up opens, when every part is closed, and on the "Your volunteer shifts" card.
The public page reads the counts the sheet already reads.

**427. A card when sign-up is switched off (15).** Today a published volunteer event with sign-up switched off shows no
volunteer card (`page.tsx` 157–159). New: a quiet card (no brand border, no link) "Volunteer sign-up isn't open", plus
"Questions? Email the organizer at …" when the event has a contact, as the sheet's closed note does. No headline period.

**428. Organizer messages on My volunteering on the day (51).** Already built: `my/page.tsx` 111–119 and 243–247 show
`liveVolunteerBanners` with the shared `EventBanners`. What the code does:
- **Who it reached:** an announcement has no per-person recipient list, only its audiences. A volunteer sees one sent to
  Volunteers for an event they're signed up for (the pass's events). Public, Directors, and Event team messages don't
  show here.
- **Which ones:** the live ones, posted in the last 24 hours and not ended. Emergencies stay; others fade after a minute
  into "Show recent announcements (N)". **Decision: keep this rule** rather than "the last few": it follows what the
  organizer chose when posting ("Rest of today", "Until I end it"), and in practice it is the event day.
- **Needs a database read rule and a security test:** the read uses the admin client after the page works out the pass's
  events, so the rule lives in app code. The policy "announcements: volunteers read" covers signed-in volunteers only.
  Build: a security-definer read for a pass's live Volunteers messages, with a matching case in
  `supabase/tests/security_test.sql`.
- Interface fix for the build: "Show recent announcements" is a text link under 44 px; give it `min-h-11`.

## 9. Questions for the owner

None open. VS7 settled "open spots" on the list.

## 10. Round 2 fixes (light check)

| # | Finding | Fix |
|---|---|---|
| 1 | Same-time shifts weren't grayed out | Today's reason on the row, for every person (25, 32b) |
| 2 | Public notes cut off | Shown in full (10–15) |
| 3 | Who-sees-what behind ⓘ | Visible: child email hint, phone hints, review fine print |
| 4 | Confirm solid with a red outline | Disabled with today's hints (34, 37) |
| 5 | Shot 37 label | "Filled before Confirm"; after Confirm, the server's message (36b) |
| 6 | Offline line was new | Drawn as today's error page (38) |
| 7 | "Me and others" lost its Review link | Under the details bar's button; Go goes to Review; "Also used…" only after someone is added |
| 8 | Every full shift folded | The first stays with today's note (25); full jobs fold on the list |
| 9 | Shot 13 label | "Every part closed"; switched off is VS3's 427 (15) |
| 10 | My volunteering differences | Pick a shift, card gone after cancel, bringing first, today's new-device words, calendar on checked-in cards, Maps and documents |
| 11 | Missing states | 20b, 29b, 41, 58 |
| 12 | Smaller | Bake sale "6 still needed"; full-sentence hints keep periods; tabs dropped (VS4) |

## 11. Self-check

Run against every screen in light and dark, phone and 1440. L3: Back keeps picks; today's failed send is filed. L4
applies to 428 (the database rule and test above). L11, L28, L32, L36, L43, and L44 don't apply before the build.
