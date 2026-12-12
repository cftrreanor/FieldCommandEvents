# Design review: event-day page for Coordinators (issue 394)

| | |
|---|---|
| **What was reviewed** | Final mock-ups, 84 screenshots: volunteer jobs (screens 01–17), band parking (18–26), and choir stops (27–29), at phone, tablet, and desktop, light and dark |
| **Stage** | Mock-ups before building |
| **Size** | Mock-up panel (UX Designer, UI Designer, Content Manager, Software Engineer, usability consultant) |
| **Date** | 2026-12-12 |
| **Not reviewed** | Before-event page (screen 12), the organizer's festival view (30), volunteer history, header, footer, sign-in, and setup |

## The consultant's verdict

Build after fixes. The page is laid out right: Now, then Later, then Earlier, one obvious button per person, and each
job's status in its tab. The weak spots are what happens right after a tap (on the band page the confirmation and
Undo end up far off screen, and offline turns the main button off) and finding one band in a long list. The change
that would help most: confirm every tap with an Undo pinned just above the bottom bar, and be honest about what
happens without a signal.

## Blocks people (severity 3–4)

Nothing here gets built until the owner decides. Priority uses docs/priority-rating.md (Harm, Reach, Mistakes,
Blocking).

### 1. After a tap, the confirmation and Undo can't be seen, and rows move under the thumb · severity 3 · found by 5 of 5
- **Where:** 19 (band "Buses here"), 02 and 17 (volunteer banner), 28 (choir), and every 10-second refresh
- **What happens:** The tapped band card leaves the screen, and its Undo banner appears thousands of pixels down the
  page. The next card slides up under the thumb, so a second tap marks the wrong band. On the volunteer list the
  banner pushes the next person's button down about 56–112 px. A refresh or someone else's mark moves rows too.
- **Who it hurts:** The volunteer parent outdoors, one-handed; the band director
- **Standard:** H1 visibility of system status, H3 undo, WCAG 4.1.3 status messages
- **Suggested fix:** One Undo banner, pinned just above the bottom bar, the same on all three kinds of page, read out
  to screen readers. The tapped row stays where it was for the Undo time, showing "Marked here · Undo". The list holds
  its order while a tap is saving or a finger is on the screen.
- **Priority:** Harm 2, Reach 3, Mistakes 3, Blocking 2 = 10, Now
- **Decision:** _pending_

### 2. Offline, the button is greyed out but the words say the tap will wait · severity 3 · found by 5 of 5
- **Where:** 11, light and dark
- **What happens:** The page says "Mark as here waits for a connection" while both buttons are turned off. The
  offline message appears twice. A weak signal (normal in a parking lot) isn't caught at all; the tap just sits on
  "Saving…".
- **Who it hurts:** The volunteer parent in a parking lot, the most likely day-of situation
- **Standard:** H1, H5 error prevention, phone text budget
- **Suggested fix (reviewers split):**
  - UX, UI, and the consultant: let taps work offline. Hold them on the phone ("Saved on this phone · sends when
    you're back online").
  - Engineer: that's a large build. At minimum, give each tap an 8-second limit with "Didn't save. Try again", and
    say plainly "Marking needs a connection".
  - Everyone: one offline line, two lines at most, at the top.
- **Recommendation:** For this build, the honest version: one line ("Offline since 7:20 PM. Marking needs a
  connection. Call and Text still work"), the 8-second limit, and Try again. Holding taps on the phone goes in an issue
  as Next.
- **Priority:** Harm 2, Reach 3, Mistakes 2, Blocking 3 = 10, Now
- **Decision:** _pending_

### 3. A choir that's late or arrives out of order can't be marked · severity 3 · found by 4 of 5
- **Where:** 27, 28, and 29, all widths. The "Due here, not marked" Oak Park card and the "Still to come here" rows
- **What happens:** Only the "Up next" choir can be brought in. Late or out-of-order choirs have no button and no way
  to reach the director. The Engineer adds that choir rooms have no Coordinator in the data today, so anyone on staff
  can mark any room, and a choir marked into a new room still shows in the old one.
- **Who it hurts:** The stop's Coordinator; the organizer's festival view shows wrong rooms
- **Standard:** H3 user control, H7 flexibility
- **Suggested fix:** Each row gets "Mark in" (44 px). The late card also gets the contact choices through ⋯. Link each
  room to a job so only that room's Coordinator (and Hosts) can mark it. Bringing a choir into a room closes its mark
  in the room before.
- **Priority:** Harm 2, Reach 2, Mistakes 3, Blocking 3 = 10, Now
- **Decision:** _pending_

### 4. The band list is about 25 phone screens long, with no way to find a band · severity 3 · found by 2 of 5
- **Where:** 18, 19, 24, and 25, phone (18 bands)
- **What happens:** A bus pulls in and the driver says "Riverbend". The Coordinator scrolls past full cards, each with
  2–4 buttons, to find it. The summary counts can't be tapped.
- **Who it hurts:** The Parking Coordinator; the band director waiting at the window
- **Standard:** Phones (many items get an overview with a "Needs work" filter), H7
- **Suggested fix:** Show "Later" bands as one-line rows that open into the full card, like On-site. Add "Find a band"
  above the list, like the choir page's "Find a group".
- **Priority:** Harm 1, Reach 2, Mistakes 2, Blocking 2 = 7, Next
- **Decision:** _pending_

### 5. The band summary line counts one band two ways · severity 3 (Content) / 2 (consultant) · found by 3 of 5
- **Where:** 18, 19, 24, and 25. "7 all on-site (1 away) · 2 partly · 9 not here · 1 late"
- **What happens:** An away band is counted as "all on-site", and on 25 it's also Late. The most urgent number comes
  last. "Partly" doesn't say partly what.
- **Who it hurts:** The Parking Coordinator at a glance; the organizer checking in
- **Standard:** Answer first; same thing, same word
- **Suggested fix:** Each band counted once, urgent first, zeros left out: "1 late · 9 not here yet · 2 partly here ·
  6 here · 1 away". An away band shows "Buses away" instead of the done check.
- **Consultant's view:** severity 2, since the sections below are right. Recommend taking the fix either way; it's
  small.
- **Priority:** Harm 1, Reach 2, Mistakes 2, Blocking 1 = 6, Later (fix with this build since it's one line)
- **Decision:** _pending_

### 6. The choir's two main buttons are hard to tell apart · severity 3 (Content) / 2 (others) · found by 4 of 5
- **Where:** 27 and 28. "Done · mark Pine Valley Men's Chorus in" and "Mark Maple Grove Varsity Women done"
- **What happens:** Both say "done" and "mark" with a long choir name. The difference (bring the next choir in, or
  not) has to be worked out at the door of a hall.
- **Suggested fix:** Short names in buttons, full names on the card. Main: "Maple Grove done, bring in Pine Valley".
  Second: "Maple Grove done, room empty".
- **Priority:** Harm 1, Reach 2, Mistakes 3, Blocking 1 = 7, Next
- **Decision:** _pending_

### 7. Band to-do buttons are solid green, and green means done · severity 3 · found by 1 of 5 (UI)
- **Where:** 18–25. "Buses here", "Equipment here", "Back on-site"
- **What happens:** A filled green "Buses here" reads like a badge saying the buses are here. Volunteer and choir
  buttons are deep blue. Note: the live band page uses this green today.
- **Suggested fix:** Deep blue for every to-do button; green only for done.
- **Priority:** Harm 1, Reach 2, Mistakes 2, Blocking 1 = 6, Later (cheap to do in this build)
- **Decision:** _pending_

### 8. A done band's "tap to undo" stays forever, and Undo can wipe someone else's mark · severity 3 · found by 2 of 5
- **Where:** 18, 21, 24, and 25 ("Buses 9:36 AM · tap to undo"); every Undo
- **What happens:** A thumb scrolling past can undo an arrival, even while the band is away. If a Volunteer Lead marks
  Sam after the Coordinator did, the Coordinator's Undo wipes the Lead's mark without anyone noticing.
- **Who it hurts:** Coordinators and Hosts on the same list; the counts go wrong quietly
- **Suggested fix:** Done items show as status text ("✓ Buses here 9:36 AM"), not buttons. Undo lives only in the
  banner. A later change goes through the band's ⋯ with a confirm. Undo is refused if someone else changed it since,
  and says who.
- **Priority:** Harm 2, Reach 2, Mistakes 3, Blocking 1 = 8, Next
- **Decision:** _pending_

### 9. A band's buses can't arrive in parts · severity 3 · found by 1 of 5 (UX)
- **Where:** 18 and 21. Granite Falls expects 3 buses; the director says one is running late
- **What happens:** "Buses here" is all or nothing, so the page is wrong either way until the last bus comes.
- **Suggested fix:** For 2+ buses, the first tap asks how many (−/+ count), and the card reads "2 of 3 buses".
- **Recommendation:** This is new behavior beyond the page's scope. Log it as an issue (Next).
- **Priority:** Harm 1, Reach 1, Mistakes 2, Blocking 2 = 6, Later
- **Decision:** _pending_

### Build requirements the Engineer rated 3 (no design change; part of the build)

These are already in the build plan or are how it will be built. Listed so they're on record.
- **Coordinators can't mark anyone today.** The build adds this (EV1), only for their own jobs, during the event's
  days. Mark as no-show is refused before the shift starts.
- **The shift after midnight.** At 12:20 AM the event counts as "over", so numbers hide and marking stops. The build
  uses the event's real time window (first shift to last shift, plus a margin), not the calendar date. On a two-day
  event the page opens on the day the live shift started.
- **Away return time.** The server works out "by 12:30 PM" from the event's time zone, not the phone's clock.
- **Away drawer and the iPhone keyboard.** Built on the existing drawer, which already handles the keyboard, and the
  bottom bar hides while typing. Checked on a real phone.

## Should fix (severity 2)

- **Contacting someone takes two taps** (UX, consultant): on "Not here yet" rows, show a "Contact" button instead of
  ⋯ (phone only, per EV3/EV9); add "Contact director" to late band and choir cards
- **People early for the next shift can't be marked** (UX): show "Mark as here" from 30 minutes before a shift starts
- **"✓ Open now" in the job list** (UX, Content, consultant): change to "Showing"
- **"More ◆ 2 jobs"** (Content, consultant, UI): show the worst status inside, "◆ 1 not here"
- **The first Mark as here is below the top half of a phone** (UX, UI): merge the location and update lines into one
- **"Here" and "on-site" mean the same thing** (Content): use "here" everywhere
- **Bottom bar mixes bands and people** (Content): "1 band late · 2 not here"
- **Choir section names** (Content): "Late", "Coming up", and "At the festival"
- **Choir times worded two ways** (Content, UX, Engineer): "Arrived 10:05 AM · marked by Ana Flores"
- **Away wording** (Content): "Away for now", "Mark as away", Cancel only, "Away · no return time", "Away · 15 min
  overdue (due back 12:30 PM)"
- **Under-18 with no guardian check shows nothing** (Content, consultant, UI): show "Guardian not confirmed"
- **Day words** (Content): "Earlier" after midnight, "Done for today", and "No shift right now" with "Next: Cleanup at
  9:00 PM · 4 signed up"
- **Red and amber used too much** (consultant, UI): neutral pins for "not here yet", red only for Late, and one Late
  style in the page and the bottom bar
- **A short shift reads "Everyone is here"** (consultant): "All 4 who signed up are here · 1 spot still open"
- **Phone numbers for every shift are sent to the phone** (Engineer): send only for the current shift onward, and
  test it
- **10-second refresh piles up on a slow signal** (Engineer): skip a refresh while one is running, slow to 30
  seconds after two slow ones
- **A typed away note is lost on refresh** (Engineer): keep the drawer outside the band card
- **What a no-show sends** (Engineer): recommend nothing sent and nothing shown to the volunteer
- **No number on file** (Engineer): show "No number on file", plus Email if there is one
- **"Phone numbers are hidden now" is wrong for Hosts** (Engineer): show that line to Coordinators only
- **"Add note" doesn't look tappable** (UI): underline it or give it an icon
- **Day picker's picked day is faint** (UI): solid fill, like the job switch
- **Loading** (UI): add "Loading the day" for screen readers; skeleton the bottom bar too
- **Instructions has no open marker** (UI): use the ▶ from the before-event page
- **Choir status chips look like buttons** (UI): flat tinted chips with a dot
- **Desktop is one narrow column** (UI): two columns at 1440
- **The person menu differs by width** (UI): recommend keep as is. The owner decided Call and Text are phone-only
  (EV3).
- **The two kinds of switch look different on phone and tablet** (UI): recommend keep as is. The owner chose
  option A (EV8, EV9).

## Polish (severity 1)

- Undo banner layout differs between screens; Undo is 36 px wide, make it 44 (festival-undo.tsx)
- "Done here ·  3" double space
- Time ranges spaced two ways ("7:00–8:30 PM" and "11:00 PM – 1:00 AM")
- "Late" said three times on one card; drop the pill inside the Late section
- "0 of 2 spots filled" above "No one signed up yet": one line
- Header lines: "Each tap saves right away" and "Updated just now"
- "on - site" spacing from number styling on words
- "Guardian confirmed" chip indent; "Later today" strip shade; "All here" with no check in the bottom bar
- Shift count wrapping onto its own line; "2 of 3 came" wrapping
- Heavy column of ⋯ on Later rows
- "#7" after a band's name isn't explained (Content asks whether it means performance order)
- Page title "Event day" vs "Contest day"
- Panel material: index.txt names 27 "Sight-reading room" but the shot shows Performance hall; band times differ
  between 19 and 25

## What's working well

- One clear verb button per person ("Mark as here", "Buses here"), and people already here move out of the way
- Not here yet → Here → No-show, in the order the Coordinator acts; No-show can be reversed
- Job tabs carry their own status ("2 not here", "All here", "Next 9:00 PM"), and five jobs fit as three tabs plus
  More
- The away drawer: real clock times on each choice, the note stays visible with the keyboard open, and overdue bands
  move to Late on their own
- Under-18s: "Call parent" names the guardian; the under-18's own number is never sent
- Every state of the day is covered: all here, between shifts, past midnight, two days, after the event, loading
- Status always has a word and a shape, not color alone; dark mode holds up
- Calm, plain copy; "Who sees phone numbers ⓘ" keeps the privacy note one tap away
- The band functions already stop double taps and two people taking the same equipment spot

## By role

- **UX Designer:** led on offline and choirs. Only they raised partial bus arrivals and early arrivals for the next
  shift.
- **UI Designer:** opened all 84 shots. Only they raised the green to-do buttons, "Add note", the day picker, loading,
  chips, and the desktop layout. Two of their findings run against owner decisions (EV3, EV8); recommend keeping
  those.
- **Content Manager:** rewrote the band summary, choir buttons, and away wording. Rated the summary and choir
  buttons 3; the consultant rated them 2.
- **Software Engineer:** found what the build has to get right: Coordinator permissions, the after-midnight window,
  Undo that can't wipe someone else's mark, choir room Coordinators, and phone numbers sent only for the current
  shift. Disagreed with the designers on offline: holding taps is a large build.
- **Consultant:** build after fixes. Only they raised the short-staffed shift reading as "Everyone is here".

## Limits

This is an AI review, not testing with real people. For the items rated 3, try the page with two or three real people
(a parking volunteer and a choir stop helper especially), outdoors on a phone, before launch.
