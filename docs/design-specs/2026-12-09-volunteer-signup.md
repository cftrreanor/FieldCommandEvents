# Volunteer sign-up path, phone first

Phase: **Design** (mock-ups, round 1). Owner decisions VS1–VS2: `docs/design-decisions/2026-12-09-volunteer-signup.md`.
Mock-ups: `docs/design-reviews/2026-12-09-volunteer-signup-mockups/` (`00-overview.png` is the contact sheet of every
phone shot in light mode; `01`–`09` are today's pages, `10` onward are the redraw). The throwaway mock route is
`/qa/volunteer-signup-mockups?s=<state>` (git-ignored; `?s=before-*` shows today's real components with the same sample
data). Made-up people only: Winter Carnival at Cedar Ridge Elementary, the parent Maya Brooks signing up herself and her
child Sam, and the coordinator Colin Reyes.

**Rule: interface only.** These pages change how they look and are laid out, never what they do: the same questions in
the same order of meaning, the same rules, saves, emails, defaults, consent and permission steps, and who sees what.
Wording, layout, tap size, and screen-reader fixes are interface and stay in. Anything that needs new behavior is not
drawn; it is listed under "Filed as issues" for the owner to check before filing.

**Scope.** The public event page for a volunteer event (`src/app/e/[slug]/page.tsx`), the sign-up sheet
(`src/app/e/[slug]/volunteer/`), the confirmation after signing up, and My volunteering (`src/app/my/`). Not in scope:
emails, the organizer's pages, other event kinds' public pages, and the Coordinator event-day page (issue 394).

## 1. Today's app

Read from the code on `claude/mobile-redesign` at `77e2fa4e`. Screens 01–09 show it with the sample data.

**Public event page** (`src/app/e/[slug]/page.tsx`)
- Heading at 202–221: name, date, place, and a "Directions" link about 20 px tall. On the event day (`isEventDay`, 152)
  it adds the AutoRefresh status (210), but the date never says "Today".
- Cards at 237–330. Sign-up open: one whole-card link "Sign up to volunteer · Pick a shift or something to bring. It
  takes about a minute." (261–270). Closed: "Volunteer sign-up is closed" with "See the shifts and items →" (271–280).
  Opens later: 281–296. "Your volunteer shifts" (297–310) shows only on a device or account that already signed up, so
  a parent on a new phone has no way to their shift from here.
- When `volunteer_signup_open` is off there is no volunteer card at all (comment at 102: volunteering isn't advertised).

**Sign-up sheet** (`src/app/e/[slug]/volunteer/page.tsx`, `signup-form.tsx`)
- Heading (`page.tsx` 237–251): eyebrow, a 4xl title, Map link, and the event notes in full. "Opens on" card 318–338,
  closed notes 344–372, every-shift-full 373 and 428–466, "Already signed up? Go to My volunteering" 253–260.
- Who step (`signup-form.tsx` 818–886): three radio cards ("Just me", "Me and others", "Only my child or children",
  label set at 120), "Up to 7 people in one sign-up."
- Picking (989–1220): phones list every job one after another; wider screens with more than 5 jobs get folder tabs
  (1014–1016, 1089–1117). Instructions clamp to 3 lines with "Show more" (1141–1146). Full shifts stay in the list as
  faded rows (ShiftChoices 1392–1489, `opacity-60`), with "This shift is full. Pick another time, or see more ways to
  help below" only when More ways exists. Item note placeholder "What are you bringing? (optional)" (1182) has no
  visible label.
- Details "2. Your details" (1221–1308): I'm under 18, Full name, Email ("We'll send the confirmation here."), Cell
  phone with a two-line who-sees-it hint.
- The one way forward, "Review and confirm", sits at the very bottom (339–417), under about 4,600 px of jobs on a phone
  (screen 04). While nothing is picked a line says "Pick a shift first".
- Adding someone (453–538): "Who are you adding?" with a three-line email hint and a two-line phone hint; their shifts
  (542–613) with "Same shifts as you".
- Review (617–814): "Last step: check everyone and confirm", an amber "Under 18" badge, "+ Add another person", the
  consent checkbox, a grey disabled Confirm until it's checked with "Check the box above to confirm." under it, and
  about five lines of fine print (who sees contact details, the item first-name line, and the retention line). Submit
  shows "Signing everyone up…".
- Errors: empty required boxes turn red with "▲ Fill this in" and the form ends with "Fill in the marked boxes."
  (shared `required-fields.tsx`); server errors such as "We couldn't save your sign-up. Please try again."
  (`actions.ts` 259). If the phone has no connection when Confirm is tapped, the page's error panel ("This page didn't
  load…") replaces the whole form and the picks are gone (screen 06).

**Confirmation** (`signup-form.tsx` 1537–1638): "You're signed up" / "Everyone's signed up" / "Sam's signed up", the
lists, and the "We emailed a confirmation…" line at the very bottom, below the calendar links ("Add to Google Calendar",
"Apple / Outlook calendar", small text links) and two buttons.

**My volunteering** (`src/app/my/page.tsx`, `forms.tsx`)
- Day headings "SAT, FEB 6, 2027" (316–343) never say "Today"; AutoRefresh shows when a shift is today (244).
- Shift card (381–480): "For {name}" (408), instructions in full, a lead box whose Call, Text, and Email links are about
  20 px tall (428–451), calendar links with no minimum height (452–459), and Switch and Cancel side by side (467–477).
  No Directions link.
- Cancel asks "Cancel your X shift? Your spot will open up for someone else." with the default "Continue" and
  "Never mind" buttons; afterwards the card just disappears (`my/actions.ts` returns no message).
- Item Cancel and Forget this device are 36 px (`min-h-9`).
- "Plus N past shifts. Thank you for helping!" (364–368) breaks the no-exclamation-point rule.

## 2. Mobile audit, Journey 2: already fixed or still open

From `docs/design-reviews/2026-12-06-mobile-audit.md`.

| Item | Today | This redraw |
|---|---|---|
| 2.1 The sheet is about 6 screens long; "Review and confirm" only at the bottom | **Partly fixed.** Instructions clamp to 3 lines; phones list every job instead of a sideways tab row. Still no way forward until the bottom, and full shifts take full rows | A pinned bar holds the count and "Review and confirm" on every screen; a "Jump to a job" list at the top; full shifts fold into "N full shifts" |
| 2.5 Public page: no "Today", no "Already signed up? See your shift" | **Partly fixed.** AutoRefresh status on the event day. No "Today"; the shift link only on a device that signed up | "Today ·" before the date; "Already signed up? Go to My volunteering" on the card (on the day, "See your shift") |
| 2.6 My volunteering: 20 px links, no Directions, no Today | **Not fixed** | Call, Text, Email, calendar, Cancel, and Forget this device are 44 px; Directions link; "Today · Sat, Feb 6" |
| 2.8 No offline line on the sheet | **Not fixed.** A failed send shows the error panel and loses the picks | An "Offline" line in the pinned bar (interface). Keeping the picks and storing the form are filed as issues |

## 3. What changes, page by page

### Public event page (10–14)
- The volunteer card becomes "Volunteers needed" with a filled, full-width "Sign up to volunteer" button and the same
  one-line promise, and "Already signed up? Go to My volunteering" under it (14 shows the signed-up device, unchanged).
- Before sign-up opens (10): the date it opens and an outline "See the shifts and items" button, with today's "Add a
  reminder to my calendar" link.
- Closed (13): today's words, with the link as an outline button.
- On the event day (12): "Today ·" before the date, today's AutoRefresh status, and the card's second link reads "See
  your shift".
- Directions is 44 px tall.

### Sign-up sheet (20–39)
- **Heading:** compact on phones (title 3xl), event notes clamp to 2 lines with "Show more".
- **Who step (20):** unchanged choices and words; on a phone the cards fit one screen.
- **Pinned bar (21–28, 30–39):** one line saying where things stand ("Nothing picked yet", "1 shift and 1 item picked",
  "Ready for 2 people") and the one way forward ("Review and confirm", or "Save and add another person" for "Me and
  others", as today). It never covers content (page padding matches its height, L21) and stays one line with the
  keyboard up ("2 picked", 26, 31).
- **Picking (21–25):** a "Jump to a job" list of jobs with open spots, "N picked", or "Full" (phones only; wider screens
  keep today's job tabs, 21-1440). "Picked" in words on a picked row. Times drop the repeated zone; the header says "All
  times Central Time" once. Full shifts fold into "N full shifts" with today's "This shift is full. Pick another time,
  or…" note (23). Every shift full (24): "Every shift is full" and More ways first, as today. Items to bring (25): the
  note box gets a visible label "What you're bringing (optional)" and "Others see your first name and this note".
- **Details (26):** the same boxes; the phone hint becomes one lock line "Who sees your number" with an ⓘ that opens
  today's words in place.
- **Errors (27, 28):** nothing picked: the bar says "Pick a shift or an item first" (once; the old in-page line goes).
  Empty boxes: today's "▲ Fill this in" under each, focus on the first, and the bar says "Fill in the 2 marked boxes".
- **Adding Sam (30–32):** shorter hints with ⓘ for email and phone; bar "Adding Sam · Next: pick Sam's shifts". Sam's
  shifts show the age rules where he chooses: "Ages 12 and up" and "Adults only" rows stay readable with the reason
  beside them (L33, L42).
- **Review (33–39):** the "Under 18" badge is neutral, not amber (L9). "Remove Sam" sits on its own line, right, apart
  from the change links (L13). Consent sits in a "Permission for Sam" card with today's words and the permanent-record
  line. The fine print becomes one lock line with an ⓘ holding the retention words (39). Confirm stays solid and
  tappable; tapping it without the box checked outlines the box in red and the bar says "Check the permission box" (34)
  instead of a grey button with a line under it. Submitting (35), failed with today's error words (36), a shift that
  just filled up (37, the row flagged and the bar says "Pick a new shift for Sam"), and offline (38).

### Confirmation (40)
- A check mark and "Everyone's signed up", focused, with the email line moved to the top.
- One block per person with their shifts and an "Add to calendar" pair of 44 px buttons (Google, Apple / Outlook).
- "Go to My volunteering" and "Sign up for another shift" stack full width. Same words as today.

### My volunteering (50–57)
- Day headings in sentence case, "Today · Sat, Feb 6" on the day (51), and a Directions link by the address.
- Shift card: "For Sam B." as a badge, instructions clamp to 3 lines, "Coordinator: Colin Reyes · phone" with Call,
  Text, and Email as 44 px buttons, "Add to calendar" with the tip behind an ⓘ, and "Switch to another time" (left) apart
  from "Cancel this shift" (red text, right).
- Switch (52, 53): today's select and Switch button, plus "Keep this time" to close it.
- Cancel (54): the confirm names the shift and time, "Cancel shift" (red) and "Keep my shift". Afterwards (55) a line
  where the card was: "Canceled: Concessions, 4:00 – 5:30 PM. Your spot is open for someone else." (L41).
- "Thank you for helping" with no exclamation point. Item Cancel and Forget this device are 44 px.
- Nothing upcoming (56) and a new device (57): today's words and "Find your sign-ups" form.

### Line counts on a 390 px phone (L37)

| Text | Today | Redraw |
|---|---|---|
| Review fine print (who sees details, item names, retention) | 5 lines | 1 line + ⓘ |
| "Who are you adding?" email hint | 3 lines | 1 line + ⓘ |
| Phone hint ("the people running their shift get your number…") | 2 lines | 1 line + ⓘ |
| Event notes on the sheet | 4 lines | 2 lines + Show more |
| Way forward on the pick page | 4,600 px down | in the pinned bar, always |
| Phone pick page length | 4,606 px | 4,428 px |

## 4. Shots

Phone is 390 × 844; `-1440` is the desktop width; `-dark` is dark mode. Full-page shots are as tall as the page.

| # | State |
|---|---|
| 01–09 | Today: public page open and on the day, who step, pick page, empty-tap errors, picked and filled, adding Sam, Sam's shifts, review, confirm with no connection, confirmation, My volunteering upcoming and nothing upcoming |
| 10–14 | Public page: before sign-up opens, open (+1440, dark), today (+dark), closed, already signed up |
| 20–28 | Sheet: who (+1440, dark), many jobs (+1440 with tabs, dark), several picked, a full shift, every shift full, items to bring (+dark), details with the keyboard up, nothing picked, empty boxes (+dark) |
| 30–32 | Child: who are you adding, his details with the keyboard up, Sam's shifts |
| 33–39 | Review (+1440, dark), permission missing, submitting, failed (+dark), shift filled up, offline, privacy ⓘ open |
| 40 | Confirmation (+1440, dark) |
| 50–57 | My volunteering: upcoming (+1440, dark), today (+dark), switching open, switching, cancel confirm (+dark), canceled, nothing upcoming, new device |

## 5. Lessons applied

| Lesson | Where |
|---|---|
| L1 One fact, one source | The pinned bar is the only count of picks; the zone is said once |
| L2 Every state | Opens later, open, today, closed, all full, errors, submitting, failed, filled up, offline, empty My |
| L5 One word per thing | "My volunteering" everywhere on the path; "Coordinator" on the card (organizer pages still say "My sign-ups", noted, out of scope) |
| L6 Dark mode | 11, 12, 20, 21, 25, 28, 33, 36, 40, 50, 51, 54 checked dark |
| L7 Don't fade what works | Confirm is no longer greyed while it still answers a tap; it says what's missing |
| L8 Promise only what the app does | All words are today's; the organizer message banner was drawn and removed (it doesn't exist on My volunteering) |
| L9 Warnings are earned | "Under 18" is neutral; red only for errors and Cancel |
| L12 Phone basics | 44 px targets for Directions, Call, Text, Email, calendar, Cancel, Forget; no sideways tab row on phones |
| L13 One main action | One filled button per screen; Remove and Cancel set apart |
| L16 Who sees details | Lock line with ⓘ by the phone box and on the review |
| L21 Pinned bars never hide content | Bottom padding equals the bar; focused boxes scroll above it |
| L22 Nothing red until a go | Errors only after a tap on the bar's button |
| L26 Numbers worked out | 17 shifts, 39 open spots, 2 full shifts, counts in the jump list match the cards |
| L27 Example text never looks typed | Empty boxes have no placeholders that look filled |
| L29 One error per problem | The bar says it once; the in-page duplicates go |
| L33 Reasons outside the control | Age-rule rows stay readable with the reason beside them |
| L35 Focus | The first marked box takes focus; the confirmation heading takes focus |
| L37 Short version on phones | Line counts above |
| L38 One unit per count | "open spots", "items needed", "picked" |
| L40 Keyboard as a 300 px cover | 26 and 31: the focused box, its label, and the bar show above it |
| L41 Result where you're looking | Confirmation heading focused; "Canceled: …" line where the card was |
| L42 Rules shown before choosing | Age and adults-only rules on Sam's shift rows |

## 6. Filed as issues

Ideas that need new behavior, not drawn. For the owner to check before filing:
- Keep the picks and details on the page when Confirm can't reach the server, instead of the error panel (L3)
- Save the sheet on the phone so it survives a lost connection or a closed tab (offline storage, audit 2.8)
- Show open-spot counts or "Shifts are under way" on the public page's volunteer card (needs shift data on that page)
- Show a "Volunteer sign-up is closed" card on the public page when sign-up is switched off (today there's none, on purpose)
- Show organizer messages on My volunteering on the event day

## 7. Questions for the owner

1. **Wider screens: keep today's job tabs?** Phones get the new "Jump to a job" list; tablets and laptops keep today's
   folder tabs (one job at a time). *Recommendation: keep the tabs.* They already work there and changing them isn't
   needed for phones.
2. **Confirm with the permission box unchecked.** Today the button is grey until the box is checked. The redraw keeps
   it solid: a tap outlines the box in red and the bar says "Check the permission box". Nothing saves either way.
   *Recommendation: the solid button,* so a parent who misses the box is told why instead of tapping a dead button
   (L7).

## 8. Self-check

Run against every screen in light and dark, phone and 1440. L3 (a failed send loses picks) is today's behavior and is
filed above. L4, L11, L28, L32, L36, L43, and L44 don't apply to an interface-only redraw with no new rules, emails, or
build yet.
