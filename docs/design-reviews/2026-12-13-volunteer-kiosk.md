# Mock-up panel: volunteer sign-up kiosk (issue 491), 2026-12-13

Size: mock-up panel (new flow). UX Designer, UI Designer, UX Content Manager, Software Engineer, and the usability
consultant, each cold and in parallel, on 23 phone and tablet mock-ups. This is an AI review, not testing with real
people: before launch, have two or three parents try it passed around a table.

Scope: at an in-person meeting, people sign up on one shared device, and nobody sees or reaches anyone else's sign-up.

## What blocked people, and what was done (all fixed in the mock-ups or the build rules)

| Finding | Found by | Severity | Fix |
|---|---|---|---|
| The organizer's signed-in account stays reachable on the device (Back, other tabs, the address bar) | Engineer, UX, consultant | 4 | Kiosk lock on the device: signed-in pages send it to the kiosk until the PIN or a sign-in; opened with no history behind it; End kiosk from a laptop (01b) |
| Reusing today's save would store every person's sign-up on the device and prefill the next person | Engineer | 4 | Own route and server action, never touches the device pass; a test checks it |
| The next person sees the last person's name ("Thanks, Jordan") | UX, UI, Content, consultant | 3 | "Thanks. Pass to the next person", no name (03b) |
| A walked-off sign-up stays readable for two minutes behind a see-through overlay | UX, Content, consultant | 3 | 60 seconds, a solid screen, a live count, "Erase and start over" (12) |
| Back or a cached page can bring the last person's details back | Consultant, Engineer | 3 | History replaced after each person, fresh form each time, cache-restored pages reset |
| The 4-digit PIN can be guessed in a 12-hour run | Engineer | 3 | Server-side, salted hash, growing locks, PIN off after 10 tries and the organizer emailed |
| A doorway device could fill every spot with fake sign-ups, and the overlap message reveals someone's shifts | Engineer | 3 | Run cookie instead of the bot check, pace limit, generic overlap message, "See who signed up" |
| Autofill and the keyboard offer earlier people's details | Engineer | 3 | Autofill and autocorrect off, random field names, no native submit |
| Offline: a dark button that does nothing, no word on what to do | UI, UX, consultant, Content | 3 | Outlined "Waiting for the connection…" that turns back by itself; offline line on the welcome screen too (15, 15b) |
| "Start over" is small and wipes everything with one tap | UI, UX, consultant | 2 | 44 px, asks first once anything is picked or typed (12b), gone from 11 |
| The ended page loses its shape, and "14 people" goes nowhere | UX, UI, consultant | 2 | Same page as 01 plus "See who signed up" (18) |

Also fixed: the welcome block moved up so the button is in the top half and "Sign up to help" is gone; line lock icon in
place of the emoji, 44 px Organizer link; drawer close button and visible Guided Access line; "Ages 16 and up" as
today; no step count (today's form has none); "Check and confirm" as today; under-13 "Done, next person" and "Parent
not here? Ask an organizer for help."; 11b when the email didn't send; 03c when the kiosk has ended; neutral PIN boxes
when locked; one width for the closed and full notices; tablet job list capped at 640 px.

## Next and Later (issue batch)

- The faded required-answers button (DESIGN.md pattern) was flagged by three reviewers as reading as dead. It's
  app-wide, not kiosk work.
- The age box has no −/+ buttons on today's form either. App-wide.
- Drop the "Needs people" tag from job cards on all volunteer sign-up pages (owner, 2026-12-13, canvas comment). The
  kiosk drops it now; the rest of sign-up keeps it until this issue is picked up.

Dropped as already decided: the 3-second reset (owner, issue 491; a tap now pauses it instead), "Pass to the next
person" (owner), "Save and pick more" (VS5), the under-13 parent button (SS8), picking an age-limited job before giving
an age (VS12), "Cell phone (optional)" (shifts need a phone today).
