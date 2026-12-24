# TMEA spin to win and prize page

**Scope:** booth visitors spin, win a prize, get their own prize page, and enter the daily drawing, and the owner runs it
from a phone and a laptop.

Phase: Build. The owner approved the design on 2026-12-24 ("Approve and build"). Part 1 of 3 is built (spin page, prize
page, rules, prizes and hours); decisions in docs/design-decisions/2026-12-24-tmea-spin.md. Next: part 2 (laptop, claim
codes, drawing, booth screen), then part 3 (calendar, more entries, call bookings). Mock-ups: 61 screens on a private canvas.

## Owner's answers (2026-12-24)

- Built before self sign-up. The +3 entries stay hidden, and the total reads "of 4", until self sign-up is live.
- Drawings: Thursday and Friday at 3:00 PM, **Saturday at 11:30 AM** (so the booth can close before 1:00 PM). Central Time.
- The reminder is 15 minutes before each drawing: 2:45 PM, and 11:15 AM on Saturday.
- **No browser notifications.**
- "Book a 15-minute call" opens the owner's existing booking page, /e/meet-with-field-command-events-69co/book.

## Changed by the owner on the mock-ups (2026-12-24)

These win over the request below.

- **Student poll:** school level, instrument or voice part, and the contest-day question, all optional, under "Quick poll,
  totally anonymous". No name, email, school, device ID, or IP address is saved, and no IP address goes to the bot check.
- **Adults** get the contest-day question too ("Quick poll, optional"), saved with their lead.
- **Poll results are a CSV download only**, from the booth admin page: no results or compare screens. One line for each day
  and mix of answers, with its count, students and adults (by role) apart, and no names or emails, so the owner can look
  for patterns. A student's answers are saved together with the day and no time.
- **Reminders are calendar only, no reminder email:** Google and Apple / Outlook buttons on the prize page, and a calendar
  file on the prize email. The drawer still shows 15 minutes before a drawing if the prize page is open.
- **Offer button** ("See our TMEA offer") is the primary button, and goes away after the offer's last day (February 20).
- **Prizes:** each is for Adults, Students, or Both (one shared amount), with an amount for each day. Wheel slices are
  even; the odds follow what's left, and the rules say so. Up to about 8 prizes a wheel.
- **Closed page** in natural words ("You're a little early").
- **Drawing:** the owner picks "Immediate winner" (must be at the booth now) or "Timed winner" (10 minutes to get there,
  shown on the screen, their prize page, and an email) before each draw. The owner brings more
  than 3 kits, so they can draw another winner at any time: a timed winner keeps their time and a kit is held for them.
  The kit count is set in admin. Rules say "at least one" kit a day. Picking the kind draws nothing: a second tap,
  "Spin", starts the names (panel S3).

## Decided from the panel review (owner, 2026-12-24)

- **S1** The prize page shows the QR code and the typed code together, with no switch button.
- **S2** Laptop prizes count as handed out at the spin ("Got it, next visitor"), with an undo from the owner's phone.
- **S3** Pick the kind of winner, then tap Spin. Nothing is drawn or emailed before Spin.
- **S4** Prizes must be picked up by closing time that day; prizes left go back on the wheel. When a wheel is empty,
  adults still enter the drawing.
- **S5** Student lines in the poll download leave the day off. Adult lines keep it.
- **S6** Who can enter: "adults who work with or support a school music program", for the attorney to confirm.
- Booth mode uses the volunteer kiosk's pattern: its own pass on the laptop, and a PIN to leave.
- **Screens at the booth (owner, 2026-12-24): a laptop and a monitor.** The laptop stays on the wheel, the monitor shows the
  booth screen, and the owner's phone runs the drawing. One admin row, "Set up the laptop and monitor", replaces "Open
  booth mode" and "Open the booth screen". The booth screen keeps going after booth mode signs the admin out, so it needs
  its own view-only pass (first names and last initials only). It has no buttons, and nothing ever draws by itself.
- Someone drawn who comes late, or isn't there, is out until the next day's drawing.

## Assumed, for the owner to confirm at the design approval

- Hours and drawing time are set per day in admin. The exhibit hours in the mock-ups come from an undated TMEA page.
- "Other" roles can spin and enter; the owner sees the role before confirming a winner. "Student teacher" counts as an adult.
- Booth admin uses rows, not tabs (the phone rule of 2026-12-24). Crowd screens show a first name and last initial only.
- A booth lead isn't a request for the free-through-July offer, and is marked separately.
- Spins, codes, and entries are deleted 90 days after the convention; Lead cards stay.
- News emails need an unsubscribe link before any are sent (separate work).

## Build plan

Three pull requests, each with one SQL file and its security tests: (1) spin page, poll, prize page, rules, prize setup;
(2) laptop mode, claim codes, drawing, booth screen; (3) reminders, call bookings, /tmea banner, end-of-day email.
Timed emails use the Supabase scheduler (SETUP-GUIDE, Zoom step 8), since Vercel's cron here runs once a day. The email
service's free plan stops at 100 emails a day, so check the plan before February 11.

## The owner's request, word for word

Build the TMEA spin-to-win flow and prize page (phone and laptop)
This builds on the existing /tmea page and its tmea-2027 campaign record. Don't create a second request form or a second TMEA tag. Booth leads go into `pilot_requests` as Lead cards tagged "TMEA 2027" on the Pipeline board. Self sign-up and pilots come from the separate "Let people create their own account and pilot a package right away" request. Build that first, or tell me if it isn't done yet.
Before building, read CLAUDE.md, the Design and Setup guides, and docs/design-decisions/2026-12-04-tmea-page.md. Then tell me your plan, including any database and privacy-rule changes.
1. Spin page at /tmea/spin (visitor's own phone, from the poster QR code)

* One step-by-step form. It opens with "I'm a" only: Program director, Assistant director, Administrator, Booster lead, Student, Other.
* Student, or Other with "student" typed in: show only an anonymous one-question poll, "What would make contest day better?" (Shorter waits between events / Knowing the schedule sooner / More time to warm up / Better food). It's optional. Then "Spin the wheel" opens the student wheel (sticker or pencils). Save only the poll answer and a count. No name, email, school, or device ID.
* Any other role, or Other with something else typed: name, email, school or program, and an unchecked "Send me Field Command news and tips (+1 bonus entry)" box slide in. Opted-in leads show "Opted in" on their Pipeline card and are the only ones who get marketing email.
* Create or update the Lead card (match by email), add 1 drawing entry, then show the prize wheel. Every spin wins. I set the prizes and daily amounts in admin. The odds come from what's left that day, and a prize with none left drops off the wheel. One spin per email per day.
* The page is live only during exhibit hours, Feb 11–13, 2027 (Central time). At other times it shows a calm message and a link to /tmea.
* It must work on weak Wi-Fi with one hand. Keep what's typed if the connection drops, and never lose a lead. Booth spins skip the site-wide 30-per-hour limit but keep a per-email limit and a bot check.

2. Personal prize page (phone)

* After the spin, each visitor gets their own prize page through a personal link that's hard to guess. It needs no sign-in, shows only their own prize, entries, and next steps, and expires after Feb 13, 2027. Email them the link.
* Top: the prize they won, a large one-time claim code, and a button to switch between the code and a QR code of it. Text: "Show this at the booth to collect."
* Drawing card: "You're in every 3pm drawing until you win · Event Day Kit · Feb 11–13 · must be present", with "X of 7 entries".
* "Earn more entries":
   * Build your free volunteer event (+3). This opens self sign-up with their details filled in. Add the entries automatically when they create their first event.
   * Book a 15-minute call (+2). This opens /e/meet-with-field-command-events-69co/book with their name and email filled in, tagged TMEA 2027. Check whether the booking page can fill in details from a link already, and add that if not. When a tagged booking comes in, add the entries automatically and mark their Pipeline card "call booked."
* "Remind me at 2:45 each day":
   * If the prize page is open at 2:45 PM, show a bottom drawer: "The Event Day Kit drawing starts in 15 minutes", with their entry count, the booth location, "I'm on my way" and "Not today", and "Not here today? Your entries carry to tomorrow's drawing."
   * If the page isn't open, send an email at 2:45. Add a browser notification only where the phone allows it. On iPhone that only works from a home-screen web app, so email is the dependable route.
   * Stop reminders after they win or after Feb 13.
* A "See our TMEA offer" link to /tmea, and the official rules link: "Drawing open to educators and booster officers."

3. Laptop booth mode (desktop, admins only)

* A full-screen 1280-wide version of /tmea/spin with a "Booth mode" label. It has the same step-by-step form, student poll, wheel, and entries as the phone version, laid out in two columns (form left, wheel right). The header shows "Next drawing 3:00 PM · Must be present to win."
* After the spin, show:
   * the prize won and an "I've got my prize" button that marks it handed out (no claim code needed)
   * their entry count
   * a QR code of their personal prize page: "Take your prize page with you · Earn up to 5 more entries on your phone." The same link is emailed to them.
* Don't book calls, create accounts, or type passwords on the laptop.
* Clear the screen after 60 seconds or when "Next visitor" is clicked. Work offline and never lose a lead.

4. Drawing entries

* Form 1, email opt-in 1, first event created 3, call booked 2. The most anyone can have is 7.
* Entries carry over to each remaining daily drawing until that person wins. Each person can win once.

5. Booth admin on my phone (admins only)

* Prizes tab:
   * "Scan a claim code" uses the phone camera to read the QR on their screen, with "Type the code instead" as a backup. It shows the prize, "Valid", and their name and school, then a "Checked: prize handed out" button. A code works only once.
   * "Left today" shows prize amounts I can edit, plus today's lead and student counts.
* 3pm drawing tab:
   * "Choose winner" runs a short name-spinner animation that lands on one name. The pick is weighted by entries, open to eligible roles only (not Student), and excludes past winners.
   * Then show "They're here: mark as won" and "Not here: draw again."
   * Log every draw. Respect reduced-motion settings by showing the result without the animation.
* Booth screen: a full-screen view for the laptop or a monitor that shows the same "Choose winner" animation large for the crowd, with "Event Day Kit drawing every day at 3pm · Must be present to win · Open to educators and booster officers."

6. Drawing banner on /tmea

* This brings a drawing mention back to /tmea, replacing decision 10. Show it only Feb 11–13, 2027, using the page's date switching (Central time).
* Before 3pm: "Event Day Kit drawing today at 3:00 PM at booth [booth number] · Must be present to win · about X minutes away". Update X once a minute, with no seconds and no ticking countdown. Its one link, "Spin and enter," goes to /tmea/spin.
* After 3pm on Feb 11 and 12: "Next drawing tomorrow at 3:00 PM at booth [booth number] · Must be present to win · Entries carry over".
* The drawing time and booth number come from the campaign record. Hide the banner completely when the drawing is switched off, the booth number isn't set, or the convention is over.
* Keep it calm: no amber, no exclamation points. It must not push "Request your free account" below the first phone screen.

7. Official rules page (public, linked from every screen above)

* Free drawing, no purchase necessary. One Event Day Kit drawn at about 3pm each day, Feb 11–13, 2027. Winners must be present. Open to educators and booster officers. Sponsored by Field Command Events LLC.
* List every way to earn entries, that entries carry over until someone wins, and that each person can win once.
* Mark it "draft, pending attorney review."

8. Records

* Add design decisions for: the step-by-step form and anonymous student poll; personal prize pages; laptop booth mode; entries carrying over; and the /tmea drawing banner.
* Update PROJECT-CONTEXT.
* Send me one summary email at the end of each booth day: leads, students, prizes handed out, the winner, poll results so far, and anyone flagged.

Give any database changes as a SQL file to run in Supabase, and add it to the setup guide.
