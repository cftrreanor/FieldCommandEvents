# Conference booking and Your meetings, phone first

Phase: **Design** (mock-ups, round 1, not yet reviewed by the panel). Scope (owner, one line): a phone-first update of two
conference pages.

1. The families' booking page, `src/app/e/[slug]/book/` (`page.tsx`, `booking-form.tsx`, `day-calendar.tsx`,
   `privacy-note.tsx`), up to and including "You're booked".
2. The teacher's Your meetings page, `src/app/dashboard/events/[eventId]/conferences/meetings/` (`page.tsx`,
   `meeting-list.tsx`, `meeting-dialogs.tsx`, `not-teacher.tsx`).

Not in scope, left as they are: the family's change-or-cancel page (`book/r`), the meetings summary
(`meetings/summary`), emails, and events of the "meeting" kind except where they share these exact components. Those
get the same layout with their own words unchanged (shot 33).

**Rule: interface only.** These pages change how they look and are laid out, never what they do: the same fields,
rules, saves, emails, defaults, choices, consent and privacy steps, and who sees what. Wording, layout, tap size, and
screen-reader fixes are interface and stay in. Anything that needs new behavior isn't drawn. It's listed under "Filed as
issues" (section 7). This follows the owner's CS1 and CS2 for conference setup ("No new intent please, we're just
updating the interface", `docs/design-decisions/2026-12-09-conference-setup.md`).

Mock-ups: `docs/design-reviews/2026-12-10-conference-booking-mockups/`. `00-overview.png` is the contact sheet of every
390 px shot. `01`–`19` are today's pages and `20` onward are the redraw. `-1440` is desktop and `-dark` is dark mode.
The throwaway route is `/qa/conference-booking-mockups?s=<state>` (git-ignored). Its `?s=before-*` screens render
today's real `BookingForm`, `PrivacyNote`, `DayCalendar`, `MeetingList`, dialogs, and `NotTheTeacher`, with the two
pages' server shells copied as written. The redraw is copies of those components, changed only in layout, spacing, and
the pinned bar, with every change marked `Redraw:` in the code. All shots use the same made-up data: Spring conferences
at Cedar Ridge Elementary with Rosa Delgado, Thursday, Feb 11, 2027, 3:00–7:00 PM, 15-minute meetings 5 minutes apart,
and a Dinner break from 5:00 to 5:30, which makes 10 times. The families and @example.com emails are made up. Times come
from the app's own `meetingStarts`.

## 1. Today's app

Read from the code at `7936c91c`. Line numbers are in today's files. The shots named are today's pages with the sample
data.

### Booking page (shots 01–09)

- **Shell** (`page.tsx` 83–158): `main` has `py-8 sm:py-12` (88). The kicker reads "Parent-teacher conference", or
  "Book a meeting" (90). The event name is `text-4xl` (91), then "with Rosa Delgado · Cedar Ridge Elementary" (93–96).
  A summary list has When, Meetings, and How you'll meet (59–81, 97–104), then the public notes (105). With one way to
  meet, How you'll meet carries the details, e.g. "In person: Room 214, …" (60–66). "Your conference was canceled"
  appears after a cancel (108–112). Once booked, the kicker and summary hide and the title shrinks (88).
- **The form** (`booking-form.tsx` 206–418) stacks sections `space-y-10` (207), with `text-2xl` section headings.
  - "Your meeting": **one day** shows "Pick a time", "Only open times are shown. All times are Central Time.", and times
    in three columns (274–285). **Several days** (an event whose open times fall on more than one date) adds day buttons
    with "N open" above it (252–272). **Weekly hours** show a month calendar ("Circled days have open times.", 223–238;
    `day-calendar.tsx` 25–98) and the chosen day's times in **two** columns on phones (247). The first open day starts
    picked (90).
  - **How you'll meet** is asked only when there's more than one way (`askMode`, 70, 289–312). With one way there's no
    question: the summary says how. A phone call adds "Phone number for the call" with "… calls you at this number. The
    call may come from a school or private number." (314–318).
  - "Your family": the child's name (326–330), then "Parents or guardians coming" with "Each person gets the
    confirmation, calendar invite, and reminder." (332–342). Each person is a bordered box with Name, Email, and Mobile
    phone (optional) (343–379), and "+ Add another parent or guardian" goes up to four (381–385). The note's hint is
    always visible: "Only Rosa Delgado and their helpers see your note. Please leave out health or medical details; share
    those with the school directly." (388–394).
  - **Book** is at the very end of the form (397–417): BotCheck, then the server's error box (`FormMessage`, 404), then
    "Book this time" or "Book 4:40 PM" (405–407; "Book Tue, Jan 12, 4:10 PM" when there's more than one day), then
    "Still needed: a time and your name and email" (409–414). **Until the required boxes are filled, Book is the muted
    "not ready" fill but still works** (`globals.css` 255, `form:invalid`). Tapping it early marks each empty box "▲ Fill
    this in", adds "Fill in the marked boxes." under the form (`globals.css` 272), shows "Choose a time to book." over
    red-edged times (`noTime`, 97, 277–281), and focuses the first empty box (`required-fields.tsx`). Shot 03.
  - **"Who sees your details"** (`privacy-note.tsx` 19–48) sits **after** the form (`page.tsx` 132–134), so on a phone it
    comes after Book. It's shown in full, never behind an ⓘ. It's hidden when nothing can be booked (132).
- **Booking** (in progress): Book reads "Booking…" and can't be tapped (`submit-button.tsx`).
- **Someone took the time first:** the database says "That time was just taken. Please pick another." (`actions.ts`
  115–116). The pick clears and the page fetches the open times again (84–86). The message shows in the error box above
  Book.
- **You're booked** (136–172; shot 05): a green card in place of the form. It shows the time, "Conference for Ella
  Brooks", how and where ("In person: come to Room 214, …"), and "We emailed your confirmation to … We'll remind you the
  day before." If any email failed, it says "We couldn't send every confirmation email, but your time is booked. Save the
  link below to change or cancel." It ends with a text link "See, change, or cancel your conference" about 20 px tall.
  The heading doesn't take focus.
- **Every time is booked** (175–203; shot 06): "Every time is booked" (a `p`, not a heading). The contact line is "To
  find another time, write to your child's teacher at rdelgado@example.com." It shows only when the organizer set a
  contact email and the event isn't over (`page.tsx` 129); otherwise it's "Times open up when someone cancels, so check
  back later." "Email the teacher" is full width on phones, and "Already booked? Use the link in your confirmation email
  to change or cancel." follows.
- **Draft preview** (organizer only): "Preview: booking opens when you publish." in place of Book (398–400). Not drawn;
  the redraw puts the same line in the bar.

### Your meetings (shots 10–19)

- **Who gets here:** non-hosts are sent back to the event (`page.tsx` 30). The not-teacher view shows when
  `is_conference_teacher` is false (42; see section 6). Before times are saved: "Set your meeting times first." (181–187).
  A draft with no bookings: "Families can book once you publish your conference." (190–197).
- **Heading** (170–179): the back link "← Back to Spring conferences" is `text-sm` with no height (about 20 px, 171). The
  title is `text-3xl` (174), then the subtitle with the date and "All times are Central Time." (175–178). On the day there's
  the AutoRefresh status (179).
- **Outside your hours, listed first** (198–217; shot 14): an amber box, "2 meetings are outside your hours now". Each
  child and time is followed by "· not emailed" or "· emailed a link to pick a new time" (`reschedule_requested_at`,
  149–150), then "They're still booked. Reschedule or cancel each one below, so no one comes when you're not there."
  (Decisions 2026-11-08, finding 2: "after saving, Your meetings lists them at the top".) The cards themselves stay in
  time order with no mark.
- **Pinned header** (`meeting-list.tsx` 285–368): the count "8 / 10 times booked · 2 open" (plus "· 3 met · 1 no-show"
  once any are marked), "Find a meeting", "Show open times and breaks" (on by default, 125), and "Print or copy ▾".
  **All of it stays pinned while scrolling: 188 px on a phone.**
- **Rows** (168–281): one card per booked meeting with the time, a "Now", "Up next", or "Done" tag on the day, and how
  they meet. Then the child's name, "Call (512) 555-0177" for phone calls (202–209), each parent's name with email and
  phone as 44 px links in a wrapping row (210–225), the note (226–231), and **Reschedule** and **Cancel meeting**
  outlined buttons under it, left-aligned (258–271). Once a meeting has started, **Met** and **No-show** take their place
  (233–257). Open times are dashed rows with "Open" (277–280). Breaks are a muted line (170–173).
- **Order:** one day lists every time in order. Marked meetings drop to "Past meetings (N)" with "Marked Met or No-show.
  Tap again to undo." (422–430). On the day, open times and breaks that are over drop out (159). Weekly hours list
  "Today", "Needs marking (N)", and "Upcoming (N)" by day (382–416). With nothing booked and open times showing, the list
  is just open rows, and "No meetings booked yet." shows only when the list is empty (378–379; shot 10).
- **Dialogs** (`meeting-dialogs.tsx`): a centered window (19–21). **Reschedule** (90–186) shows "Now: …", "Pick an open
  time" (a select by day) or "Type in a time" (TimeField, plus DateField when there's more than one day), "Any time that
  day, even outside your open hours. It can't overlap another meeting.", a note for the email, and "Never mind" (ghost)
  with "Reschedule and email the family". **Cancel** (189–216) shows two bullets on what happens, the note, "Keep the
  meeting" (ghost), and "Cancel and email the family" (red). **With the keyboard up, the window stays centered, so its
  buttons are under the keyboard** (shots 17, 18).
- **Footer line** (235–238): "Only you and your co-hosts can see these families and their notes. Everything is deleted 30
  days after your conference."
- **Not-teacher view** (`not-teacher.tsx` 5–28; shot 19): "← Back to the conference" (about 20 px), "Your meetings", and
  a card: "8 times are booked." "Only the teacher who set up this conference can see who booked and families' notes.
  Families are told that only their child's teacher sees their details."

### Phone audit (`docs/design-reviews/2026-12-06-mobile-audit.md`)

The audit covered volunteer setup and event day only. It has no item on either page. Two of its general findings apply
here, and neither is fixed on these pages today: 2.1 (the way on is only at the bottom of a long form) and 2.8 (no
offline message; see section 7).

## 2. Decisions this relies on (quoted)

- 2026-11-07 row "—": "'You're booked' doesn't say where or how · Take the advice · Show how and where … and 'Add to
  calendar'". How and where is built; Add to calendar isn't (section 7).
- 2026-11-07: "'Every time is booked' gives no way to reach the organizer · Take the advice · An email link".
- 2026-11-07: "Dark mode: 'Cancel meeting' brightest on each card … Take the advice". The redraw keeps Cancel quieter
  than Reschedule in dark mode.
- 2026-11-08: "Booking severity 2: no 'You choose below' after booking or when full; a contact email the organizer
  chooses, hidden once it's over; … exact deletion wording and 'Who sees your details'". These words are unchanged.
- 2026-11-08: "Setup severity 2: … one 'not ready' button style with what's missing". Today's muted Book follows this.
  The redraw departs from it (owner question 2).
- 2026-11-08 finding 2: "after saving, Your meetings lists them at the top". Final check: "Reschedule and Cancel buttons
  at every width; … booked page leads with 'You're booked'". Both kept.
- 2026-12-06 mobile standards 2: "Bottom drawers on phones … are approved patterns, built as variants of the existing
  Window component". The phone dialogs below are that variant.
- 2026-12-09 conference setup CS1/CS2: interface only (above).
- 2026-12-09 volunteer sign-up (VS4–VS10) and its spec: the pinned bar pattern and the round 2 finding "Who-sees-what
  behind ⓘ → Visible". It also overrides L37's ⓘ for privacy text, as this brief does.

## 3. Booking page, redrawn (shots 20–33)

One column, `max-w-2xl`, at every width. From 640 px it's today's layout with the bar.

- **Spacing (SP1):** 16 px under the header bar (was 32). The title is `text-3xl leading-tight` on phones (was
  `text-4xl` with 1.1 line height and no leading). The teacher line is `text-lg`. The summary has 12 px above and 4 px
  between rows. Sections are 24 px apart (was 40), blocks 16, and headings `text-xl
  leading-tight`. Each parent box has one 16 px padding. Label to box is SP1's 4 px in the build (the shared `Field` change, SP1); the mock-ups still show the 6 px gap.
- **The pinned bar** (from the volunteer sheet's `StepBar`, `data-sheet-bar`, measured height + 16 px under the page):
  - It holds today's **Book** button and, above it, today's **"Still needed: …"** line (shot 20). Nothing is needed once
    the boxes are filled, so the line goes and the button reads "Book 4:40 PM" (22).
  - Book keeps its fill (`data-solid`, L13) while the form isn't ready. Tapping it still does exactly what it does today:
    the browser's required check marks the boxes, focuses the first, and shows "Choose a time to book.".
  - After that tap, "Still needed: …" turns red (23, 23b) in place of today's second line "Fill in the marked boxes."
    (`data-bar-says-missing`, as the volunteer sheet and conference setup do). One message per problem (L29).
  - The server's own message ("That time was just taken. Please pick another.", or any other error) shows in the bar
    in red, where the person tapped, instead of the box above Book (26, L41). It's the same `FormMessage` role and
    `data-form-message`.
  - **Booking (25):** "Booking…", disabled, as today.
  - **Keyboard (24):** the bar sits on the keyboard as one line with only the button (`kb-hide` on the status, L40). The
    box being typed in and its label stay above it.
- **Who sees your details** keeps all four bullets in full (L16, L8). It's in the same order as today (after the note),
  now inside the form's end, so it's above the bar and never after Book. The note's privacy hint stays under the box.
- **Times:** three across on phones for weekly hours too (was two, 30). Day buttons for several days are three across
  (31, was two). Each choice is 44 px.
- **How you'll meet (29, 29b):** today's cards, 44 px minimum, with today's hints. The phone field and its hint are
  unchanged.
- **You're booked (27, 27b):** today's words and order, one card padding. The heading takes focus (`tabIndex=-1`), so a
  screen reader starts there. "See, change, or cancel your conference" becomes a 44 px outline button, full width on
  phones.
- **Every time is booked (28):** today's words. "Every time is booked" becomes a real heading, the email link inside the
  sentence gets its 44 px tap area from `py-3` (SP1), and "Email the teacher" stays the card's one full-width button.
- **One way to meet, one day (20):** no way-to-meet question and no day buttons, as today. Today's code already skips
  both (70, 252), so L46 holds.
- **Weekly hours with one open day left (32):** the calendar stays, with that day circled and picked and the full days
  grayed. That's L45, and it's what today's code does: it isn't an extra tap, since the day starts picked (90).
- **Several days (31):** an evening with nothing open isn't offered today, because the days come from the open times
  (89). That's filed, not drawn.
- **Meeting events (33):** the same layout with today's words ("Book a meeting", "Who's coming", "You, and anyone else
  coming", "+ Add someone else").

## 4. Your meetings, redrawn (shots 40–51)

- **Heading (SP1, owner):** "← Back to Spring conferences" is 44 px tall. Its own air is the gap to the title, so the
  title has no margin. 16 px under the header bar (`data-sp1`). Subtitle 4 px under the title.
- **Pinned part:** only the count and "Find a meeting" stay pinned (about 128 px on a phone, was 188). "Show open times
  and breaks" and "Print or copy ▾" sit right under it and scroll away. The same controls, the same default (on), and
  the same menu.
- **Card:** time, tag, and how they meet on the first line, then the name and each parent's line (name, email, phone,
  each 44 px, wrapping as today). "Call (512) 555-0177" is full width on phones. The links stand in for the card's bottom
  padding (SP1).
  - **The actions move to the card's foot:** Reschedule and Cancel meeting, or Met and No-show once it has started, as
    two equal 44 px buttons under a rule. On desktop they're right-aligned (41-1440). Cancel stays the quieter red
    outline in both modes.
- **Open times and breaks:** 44 px rows, with the time at its own width so "Open" sits beside it.
- **Outside your hours (44):** today's amber box at the top, words unchanged. Each name links to its card (the cards
  already have `meeting-<id>`). Those two cards also carry a tag in the same words, "Outside your hours now", from the
  page's own `outside` list. The order is still time order.
- **Nothing booked yet (40):** today's open rows, with today's "No meetings booked yet." above them. Today that line shows
  only when the list is empty.
- **On the day (42):** "Now" card with the brand ring, "Up next", Met and No-show in the foot. Past meetings below, with
  today's line. **The day after (43):** two unmarked at the top, six in Past meetings. **Weekly (45):** Today, Needs
  marking, and Upcoming by day, as today.
- **Dialogs (46–50):** on phones they open from the bottom edge (the drawer variant of the Window, mobile standards 2).
  - The title stays at the top, the middle scrolls, and the buttons stay at the bottom, stacked full width with the main
    one first: "Reschedule and email the family" or the red "Cancel and email the family".
  - The way out becomes an outline button that names what you keep, "Never mind" or "Keep the meeting" (L13; was a ghost
    link).
  - With the keyboard up, the window sits on the keyboard, so the note box and both buttons show (48, 50; today: 17, 18).
  - From 640 px it's today's centered window (46-1440).
  - Fields, the open-time select, TimeField, and words are unchanged. "Type in a time" (47) uses TimeField, as today.
- **Footer line:** today's words.
- **Not-teacher view (51):** today's words. The back link is 44 px and the title matches Your meetings. See section 6
  before building it.

## 5. Line counts and scroll at 390 px (L37)

| Screen | Today | Redraw |
|---|---|---|
| Booking, empty (01 → 20) | 2085 px, Book about 1,500 px down | 1951 px, Book always in the bar |
| Booking, filled (02 → 22) | 2049 | 1923 |
| Booking, errors (03 → 23) | 2223 | 2056 |
| Booking, three ways to meet (07 → 29) | 2425 | 2247 |
| Booking, weekly (08 → 30) | 2481 | 2335 |
| Booking, three evenings (09 → 31) | 2189 | 1991 |
| Your meetings, upcoming (11 → 41) | 2925, 188 px pinned | 2850, 128 px pinned |
| Your meetings, on the day (12 → 42) | 2981 | 2880 |
| Your meetings, the day after (13 → 43) | 2865 | 2748 |
| Your meetings, weekly (15 → 45) | 2607 | 2422 |

No explaining text was cut or moved behind an ⓘ. The privacy note (4 bullets, 14 lines), the note's hint (3 lines), the
phone-call hint (2 lines), and the cancel bullets (2) stay visible. They're read-once text under L37, but this brief and
volunteer round 2 (finding 3) keep who-sees-what visible.

## 6. A finding about the not-teacher view (not drawn differently)

Today's database makes `is_conference_teacher` the same as `is_event_admin`
(`supabase/migrations/20261228000000_reschedule_meetings.sql` 17–22, which replaces 20261209's teacher-only rule).
`getEventAccess().isHost` is also `is_event_admin` (`src/lib/data.ts` 45–51), and `page.tsx` 30 has already sent
non-hosts away. So the view at `page.tsx` 42 can show only when the check itself fails with an error that isn't a
missing-update error (`src/lib/conference-access.ts` 12–16). Its words, "Only the teacher who set up this conference can
see who booked", contradict today's rule. The page footer ("you and your co-hosts"), the families' privacy note ("the
people helping run this"), and `security_test.sql` 5815 ("another host on the account runs its conferences too") all
match today's rule. `docs/DATA-PRIVACY.md` 147–149 still says "Other hosts on the same account see how many times are
booked, not who booked". Drawn as today (51) per the brief. Owner question 1.

## 7. Filed as issues

Ideas that need new behavior, not drawn. For the owner to check against the code and decision log before filing:
- "Add to calendar" on "You're booked" (decided 2026-11-07, not built; today the invite is in the email)
- On a several-evening conference, keep a full evening in the day buttons as "Full" (L45), and keep the day in "Book …"
  when only one evening is left. The form only knows the open times (`booking-form.tsx` 89)
- Keep the booking form's answers and say so when Book can't reach the server (no connection), like audit 2.8
- The keyboard's Next moves through the booking boxes and its Go books (L40; `enterMoves` behavior on this form)
- Remove or reword the not-teacher view, and fix `DATA-PRIVACY.md` 147–149, to match the hosts-and-co-hosts rule
  (section 6)

## 8. Lessons applied

| Lesson | Where |
|---|---|
| L2 Every state | Empty, picked, filled, errors, keyboard, booking, taken, booked, email failed, full, three ways, weekly, one open day, three evenings, meeting kind; nothing booked, upcoming, on the day, the day after, outside hours, weekly, both dialogs with the keyboard, not-teacher |
| L6 Dark mode | 20, 22, 23, 27, 28, 30, 41, 42, 43, 46, 49 dark: muted Cancel stays quieter than Reschedule; the drawn keyboard sits over a raised window |
| L7 Nothing faded that works | Book is filled while it works; "Booking…" is the only disabled state, as today |
| L8, L16 Promises and who sees | Every privacy sentence is today's, visible; none behind an ⓘ |
| L12 Phone basics | 44 px back links, outline buttons, links, open rows, and breaks; no sideways scroll at 390 |
| L13 One filled button | Book in the bar; each dialog has one filled button and an outlined way out that names what you keep |
| L15 Same kind of page | The bar matches the volunteer sheet's; the dialogs match the drawer pattern |
| L21 Pinned bars | Page bottom = bar height + 16 (measured); 128 px pinned header on Your meetings |
| L22 Red only after a go | The bar's "Still needed" turns red only after Book is tapped |
| L29 One error per problem | "Still needed" in the bar replaces "Fill in the marked boxes."; the server message shows once |
| L33 | Shots wait with transitions off; Book isn't captured mid-fade |
| L35 Focus | "You're booked" takes focus; a refused send still focuses the first empty box |
| L37 | Line counts in section 5; who-sees-what kept visible on purpose (above) |
| L40 Keyboard | 300 px cover on a 390 × 844 page: 24, 48, 50 (today: 04, 17, 18) |
| L41 Result where you look | The server's message in the bar you tapped; outside-hours names jump to their cards |
| L44 Built matches approved | For the build: compare each `NN` shot with the built page; differences go to the owner |
| L45 Don't skip a full choice | Weekly calendar keeps full days grayed (32); the several-evening case is filed |
| L46 One choice isn't a step | One way to meet and one day show no question, as today's code (20) |

**Self-check:** run on every shot, phone and 1440, light and dark. It passes L1 (counts from one sample, worked out with
`meetingStarts`; the booking page is a week earlier, with 4 booked), L5, L9 (amber only for outside your hours), L10,
L14, L26, L27, and L38. L4 doesn't apply, since no rule changed. L11 holds: each dialog says who's emailed before
sending, in today's words. L17–L20, L23–L24, L28, L30–L32, L34, L36, L39, L42–L43 don't apply to these screens. Tablet
(820) isn't drawn: the layout changes only at 640, so 820 matches 1440's column (mobile standards 8). `npm run lint`
covers the build, not these throwaway pages.

## 9. Questions for the owner

1. **The not-teacher view can't show in today's database, and its words say the opposite of today's rule** (section 6).
   **Recommendation:** approve these pages without it, and file the issue to remove it and correct DATA-PRIVACY's stale
   line. That's a behavior and privacy-doc change, so it shouldn't ride on an interface-only update.
2. **Book keeps its fill before the form is ready** (L13 and the volunteer sheet), with "Still needed" above it. That
   departs from 2026-11-08's "one 'not ready' button style" and pattern rule 27. Tapping does exactly what it does today.
   **Recommendation:** take the filled button. It's the page's one main action, outdoors a muted button reads as broken,
   and families already have the bar's line saying what's missing. Log it in the decision file as a departure.
