# Volunteer sign-up kiosk (issue 491)

**Scope:** at an in-person meeting, people sign up to volunteer on one device that's passed around or set at the door,
and nobody sees or reaches anyone else's sign-up.

Phase: Design approved by the owner, 2026-12-13, on the canvas page "Today's components" (phone 390 and tablet 820,
plus a branded row): https://claude.ai/artifact/VSrvcaFBWnsZDngAf8UgMu. Panel report:
`docs/design-reviews/2026-12-13-volunteer-kiosk.md`. The canvas page "Round 1: panel fixes" still defines the
organizer and PIN screens (01, 01b, 02, 13, 14, 18).

## Settled (owner, 2026-12-13, issue 491)

- An organizer starts the kiosk from the event's Volunteering page and sets a 4-digit PIN. Leaving needs the PIN.
- Same questions and rules as the normal sign-up. Only the screens around it change.
- Nothing is remembered on the device. The confirmation email is the only way back to a sign-up.
- Someone under 18 can sign up alone and gives a parent or guardian's email (today's form already asks for it). The
  under-13 stop stays.
- After Confirm, the device resets on its own after about 3 seconds.
- A hand-off screen with the group's name or logo: "Pass to the next person".
- No time limit: a kiosk runs until an organizer ends it, with the PIN on the device or End kiosk on the
  Volunteering page (owner, 2026-12-13). When sign-up closes, the kiosk shows "Sign-up is closed" (17) but keeps
  running.
- Kiosk sign-ups get a small "Kiosk" tag in the organizer's volunteer list (owner, 2026-12-13).
- The kiosk's Bring something path uses today's item pages with the kiosk changes, without new mock-ups (owner,
  2026-12-13).
- People are told the sign-up's notes come by email: on the job page, on Your details, and on Signed up (owner,
  2026-12-13). Today's confirmation email already carries them.

## Look: today's sign-up pieces (owner, 2026-12-13)

The kiosk keeps today's public sign-up components and only adds what the kiosk needs (the canvas page "Today's
components"). Kept: the Field Command header, the event heading ("Volunteer sign-up", name, date, place), "Signing up:
Just me / Change who you're signing up", the Work a shift and Bring something cards with icons, job cards with outlined
tags, the job card with shift cards and "spots left", the details form card, the review card with Change links, the
pinned bar (status on the left, main button on the right), and the green-check confirmation card. Left out on the
kiosk: the "Needs people" tag on job cards (owner, 2026-12-13; an issue covers the rest of sign-up), More ways to help,
"Already signed up? Go to My volunteering", Send feedback, calendar buttons, and links to My volunteering. Added: "Start
over" (and "Organizer" on the welcome screen) on the right of the header, the welcome card with the group's logo, and
the shared-device line on Your details. Branding works as on today's public pages: with the account's logo and color
on, the logo sits beside ours in the header (in place of the group name block) and the event name sits on a band of
that color (`EventHeaderBar`, `EventHeading`); see the branded row. The Round 1 page still defines the organizer and
PIN screens.

## Who and when

- **Organizer** (Account Host, Host, Co-host, Volunteer Lead) starts and ends it. Coordinators can't.
- **Members of the group** sign up one after another, often a parent and teen together, standing, in a hurry.
- Available while sign-up is open on a published event with volunteer jobs and shifts.

## Screens

| # | Screen | What it does |
|---|---|---|
| 01 | Volunteering page, Sign-up link card | Outlined "Start sign-up kiosk" next to Copy link and Preview page, and one line: "For a meeting: pass one device around, or set it at the door." Hidden while sign-up is closed (the card says why, as today). |
| 01b | Same card while a kiosk runs | "End kiosk" (red, outlined) replaces Start, with "A kiosk is running on another device, started 7:05 PM. 3 people have signed up on it." So a lost or forgotten device can be shut off from a laptop. |
| 02 | Start drawer | Close ×. One paragraph on what it does. "Choose a 4-digit PIN" and "Type it again". Logo and name option (on when the account has a logo). "Lock the screen so people stay on this page: turn on Guided Access (iPhone or iPad) or screen pinning (Android)" in body text, how-to behind ⓘ. "Start sign-up kiosk". |
| 03 | Welcome | Today's public event page with the kiosk changes: group logo and name, event name, date and place (no Directions link), the organizer's event description, and today's "Volunteers needed" card ("46 open spots · 18 items still needed", "Pick a shift or something to bring. It takes about a minute.", "Sign up to volunteer"), then today's "Maps & info" list with the event's files shared with Everyone (not Volunteers or the team: a shared device). Left out: "Already signed up? Go to My volunteering" and Send feedback. "Organizer" with a line lock icon, 44 px, top right. |
| 03d | File viewer | "Open" on a Maps & info file shows it inside the kiosk (PDF pages or the image, pinch to zoom) with "‹ Back to sign-up" and Start over, never a new tab or the browser's PDF viewer, so the kiosk can't be left this way. The idle timer still runs. Files load through today's /files/<id> check. |
| 03b | Welcome after a sign-up | Same screen, and under the button: "Thanks. Pass to the next person". No name. |
| 03c | Kiosk ended | "This kiosk has ended. Please hand this device back to an organizer." No Start. |
| 04 | How would you like to help? | Today's screen. On every step after 03, "Start over" (44 px) sits on the right of today's header. |
| 05 | Job list | Today's list and age tags ("Ages 16 and up"), open spots refreshed every 30 seconds by a quiet fetch that never resets the form. Tablet: 640 px column. |
| 06 | Job page | Today's job page and pinned bar ("Save and pick more" stays, as decided in VS5). Above the shifts, a soft blue box with a mail icon: "No need to remember this. We'll email it to you: your shift times, where to report, and these notes." (an item page: "…what to bring, where to drop it off, and these notes.") |
| 07 | Your details | Today's fields and required pattern, nothing filled in. One line with a lock icon: "Shared sign-up device. We'll email your sign-up with all its notes, and this device won't remember you." Main button "Review and confirm", as today. No step count (today's form has none). |
| 08 | Your details, under 18 | Today's under-18 fields: "First name and last initial", age, "Parent or guardian's email", "Parent or guardian's cell phone". The same shared-device line as 07. |
| 09 | Under 13 | "A parent or guardian needs to sign you up", "I'm Sam's parent: sign Sam up here" (kept, SS8), "Parent not here? Ask an organizer for help.", and "Start a new sign-up" (erases and goes to 03). Copy link and Text this to a parent are left out. |
| 10 | Check and confirm | Today's review ("Last step: check and confirm", "Nothing is saved until you confirm.", person card with Change shifts and Change details, privacy note), main button "Confirm sign-up". |
| 11 | Signed up | "You're signed up, Dana". "We emailed everything to d•••＠gmail.com: your shift times, where to report, the organizer's notes, calendar invites, and a link to change or cancel." "Please pass this to the next person", "This screen clears in 3 seconds. Tap it to keep it open.", and "Start a new sign-up". No Start over, no links. A tap pauses the countdown until "Start a new sign-up" or 60 seconds. With reduced motion, the bar doesn't animate. |
| 11b | Signed up, email not sent | "We couldn't send your email just now. Ask an organizer for your shift times." A sign-up that booked nothing new (a retry) shows 11. |
| 12 | Still signing up? | After 60 seconds with no taps on any step after 03. A solid screen hides the form. "We'll erase what you typed in 28 seconds so the next person can start." (live count from 30), "Keep going", "Erase and start over". |
| 12b | Start over | Only when something is picked or typed: "Start over?", "This erases the shifts you picked and anything you typed.", "Keep going", "Erase and start over". |
| 13 | Organizer PIN | Keypad. Cancel (underlined) goes back to where the person was. Right PIN: 18. |
| 14 | Too many tries | Boxes stay neutral. "Too many tries. Try again in 1 minute." and "Forgot the PIN? Sign in as the organizer to end the kiosk". |
| 15 | Offline on Check and confirm | Sticky amber line: "Offline. What you typed is still here. Confirm works again once the connection is back." The main button becomes an outlined "Waiting for the connection…" and turns back into Confirm by itself. The idle timer (12) still runs, so details are never left on screen. |
| 15b | Offline on the welcome screen | "Offline. You can start, but sign-ups can't be saved until the connection is back." |
| 16 | Didn't save | "Didn't save. Try again in a moment. What you typed is still here." and Try again. |
| 17 | Sign-up closed | "Sign-up for Spring Carnival is closed. Ask an organizer if you'd still like to help." |
| 17b | Every shift full | "Every shift is full. Thank you for helping." When items to bring are still open, the welcome screen stays and shows only that part. |
| 18 | Kiosk ended (organizer) | The same page as 01, with "Kiosk ended. 14 people signed up on it." and "See who signed up" (the list filtered to this kiosk). In the list, each kiosk sign-up has a small outlined "Kiosk" tag, like the job tags. People are counted once each, added people included. |

## Rules (build)

**The device**
- The kiosk has its own route and its own server action. It never runs `loadRemembered`, `MoreWays`, or
  `ConfirmStep`, never reads or writes `fc_pass`, and returns only the first name, masked email, and whether the
  email went. A test checks that no `fc_pass` is set.
- Starting it uses `location.replace`, so no organizer page sits behind it in history. While the kiosk-run cookie is
  on the device and the run is active, every signed-in page sends the device to the kiosk, until the PIN or a fresh
  sign-in ends it.
- Each person gets a freshly mounted form. After a sign-up or Start over, history is replaced so Back and Forward stay
  on 03. A page brought back from the browser's cache resets to 03. Links inside job descriptions aren't tappable on
  the kiosk.
- Kiosk fields turn off autofill, autocorrect, and spell check, use random field names, and send without a native form
  submit, so the browser saves nothing.

**The run**
- A run row: event, organizer, start time, salted slow hash of the PIN, wrong tries, lock-until, ended at. Ends only
  from the PIN on the device or End kiosk on the organizer's Volunteering page. No time limit (owner).
- The kiosk proves itself with an httpOnly run cookie (never in the URL), checked against the run row. That replaces
  the bot check on the kiosk. It doesn't depend on the organizer's sign-in staying fresh.
- PIN checked only on the server. Lock 1 minute after 5 wrong tries, longer after each lock. After 10 wrong tries in
  all, the PIN stops working (sign-in only) and the organizer gets an email.
- `sign_up_group` gets `p_kiosk_run`; the function checks the run is active for this event and stores it on new
  sign-ups. Old signature dropped; service_role only; a case in `security_test.sql`.
- Pace limit per run: one sign-up per 20 seconds, 60 an hour.
- On the kiosk, the "overlaps with another shift you signed up for" error is replaced with a generic "One of those
  shifts doesn't fit with your other sign-ups. Pick another." so typing someone else's email reveals nothing.
- The confirmation email from a kiosk says it was made on a shared sign-up device, with the cancel link as usual.
- The same age, consent, overlap, and capacity rules as today.

## Not in this piece

- Offline sign-ups saved for later.
- A QR poster for the doorway.
- Badges, check-in, or event-day walk-ups (the check-in desk does those).

## Questions for the owner

None. All settled 2026-12-13.
