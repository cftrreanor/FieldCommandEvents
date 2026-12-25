# Design review: TMEA spin to win and prize page

| | |
|---|---|
| **What was reviewed** | 44 mock-up screens: the spin page, students, prize page, booth laptop, booth admin, drawing, crowd screen, and the /tmea banner |
| **Stage** | Mock-ups before building |
| **Size** | Mock-up panel (UX, UI, Content, Engineer, consultant). Every reviewer opened all 44 screens |
| **Date** | 2026-12-24 |
| **Not reviewed** | Dark mode, tablet, and keyboard-open views, the rest of /tmea, and the sample prizes, names, hours, and booth number |

## The consultant's verdict

Build after fixes. The visitor's path is short, calm, and clearly written, and the overall structure is right. The weak
spots are where the phone, laptop, and crowd screen must agree: offline entries, prize pickup, expired winners, and
student prizes. The change that would help most is showing the QR code and the typed code together on the prize page.

## For the owner to decide

Each one changes something the owner asked for, or is theirs to set. Scores are Harm + Reach + Mistakes + Blocking
(`docs/priority-rating.md`). `docs/feature-usage.md` doesn't list this new feature, so Reach is an estimate.

| | Question | Found by | Score | Recommended | Decision |
|---|---|---|---|---|---|
| S1 | The prize page opens on a typed code, but the booth phone opens on a camera (screens 11, 28) | 3 of 5 | 1+3+2+2 = 8, Next | Show both together, QR code on top, with no switch button | Take the advice (owner, 2026-12-24) |
| S2 | A laptop visitor who walks off with the prize without tapping "I've got my prize" can collect a second one (23, 24) | 4 of 5 | 2+3+3+1 = 9, Next | Count laptop prizes as handed out at the spin, with an Undo on the owner's phone | Take the advice (owner, 2026-12-24) |
| S3 | One tap on "Immediate winner" or "Timed winner" starts a public draw, and a timed one emails the person (34, 37) | 4 of 5 | 2+3+3+1 = 9, Next | Pick the kind first, then one "Draw a winner" button | Owner, 2026-12-24: both kinds go through a "Spin" tap, so no name shows right away |
| S4 | Nothing says what happens when a wheel runs out, or to prizes won and never collected (27, 31) | 3 of 5 | 2+2+3+2 = 9, Next | Collect by closing time that day; uncollected prizes go back on the wheel. When a wheel is empty, adults still enter the drawing | Take the advice (owner, 2026-12-24) |
| S5 | A student line in the download with a count of 1, plus the day, could point to one person (9, 25, 27) | 1 of 5 | 3+2+3+1 = 9, Next (Harm 3) | Leave the day off student lines. The mixes stay | Take the advice (owner, 2026-12-24) |
| S6 | "Other" can enter, but the rules say "educators and booster officers" (4, 20) | 4 of 5 | 2+2+2+1 = 7, Next | Say who can enter as "adults who work with or support a school music program", for the attorney to confirm | Take the advice (owner, 2026-12-24) |

## Fixed on the mock-ups with no decision needed

**Would block or mislead people (severity 3–4)**
- **The laptop needs a lock.** Run on the owner's own sign-in, a visitor could reach every lead. It gets the kiosk's way: its own
  pass and a PIN to leave (`src/lib/kiosk.ts`). Severity 4 if built the other way. Engineer.
- **When the 10 minutes run out:** add the owner's phone, prize page, and crowd screen states. Late means out of that draw,
  as the rules say, and still in the next drawings. UX, Engineer, consultant.
- **A visitor who lost their page:** the booth phone gets "Find by name or email", and the prize page shows the address
  the email went to. UX.
- **After the day's drawing, and on Saturday:** every "today's drawing", "tomorrow", and "next drawings" follows the real
  day and time. UX, Content, Engineer.
- **"Other" sees the drawing line** the other adults see. The owner's request already lets them in. 4 of 5.
- **People saved on an offline laptop:** say their entries are added once it's back online, and show on the drawing screen
  when the laptop was last online. Engineer, consultant.
- **A drop mid-spin** gives back the same prize, never "You've already spun today". Engineer.
- **A half-filled laptop form** clears itself after 45 quiet seconds, and the email is partly hidden after the spin. Engineer.
- **The camera** is switched off site-wide today (`next.config.ts:18`), so the scan page needs its own setting, a QR
  reader, and "camera blocked" and "unknown code" screens. Engineer.
- **The offline message names a button that isn't there.** Keep "Spin the wheel" as the button. 4 of 5.
- **"Already used" looks too much like "Good code"** at a glance. UI.
- **The crowd screen congratulates someone who may not be there.** Ask first, then congratulate. UX, UI, Content.
- **"2 of 7 entries" reads like odds.** Say "You have 2 entries". Content.
- **Prize emails:** no typed name in the first one, a limit on repeats, and retries, with winner emails first. Engineer.

**Smaller (severity 1–2)**
- Say on the form and in the rules that a first name and last initial show on the booth screen.
- A live countdown and "More time" before the laptop clears, larger laptop text, and no drawing line once Student is picked.
- After a handout: back to the scanner with "Tote bag handed to Dana. Undo".
- Prize list: "Saved" with Undo after each change, "52 left today" on the prize screen, an "Adults and students" group,
  and adult and student totals apart. Changes go in as +1 or −1, so they never overwrite a spin.
- A waiting winner stays at the top of every booth screen.
- The crowd screen while waiting: the booth number and a QR code to spin.
- The /tmea banner: "Starts in about 40 minutes", and "Spin and enter" stays while the wheel is open.
- The closed page's evening and after-Saturday versions, drawn.
- School level looks tappable; "Remove this prize" is red and confirms; plainer booth words ("Adults", "Good code").
- "You won pencils", not "You won a pencils": the words fit the prize name, and the prize screen shows how it reads.
- No limits by Wi-Fi address, and a high booth-only cap that alerts instead of blocking.

## Light check after the fixes (UX and Content, all 60 screens)

Nothing rated Now. Fixed on the mock-ups: a "Leave" link and forgotten-PIN help on the laptop, the wheel prize and "Earn
more entries" kept on the drawing pages, "Not here" and "Draw another winner" that don't sound like they draw at once,
matching counts, "picked up" as the one word for it, and an honest line for people saved offline near a drawing.

For the build, written on the canvas notes rather than drawn: Saturday's "last drawing" words on every screen that says
tomorrow, "Open my prize page" only on the phone that spun, "Pick a kind of winner first", an undo after "Not here", a
wrong PIN, and "Still waiting for Dana W., until 3:12 PM" on the crowd screen.

## What's working well

- One question first, with large targets, and the chosen role folds into a row with "Change".
- Students are never asked who they are, and are told so.
- Errors sit beside the field and by the button, and keep what was typed.
- "5 kits left, plus 1 held for Dana" makes a second draw easy to trust.
- The crowd screens read well from a distance, and the lowest contrast measured was 5.25:1.
- "You're a little early" and "Nice spin, Dana" sound like a friendly person.

## Dropped as already decided

- One "Got it" button on the reminder: the owner asked for "I'm on my way" and "Not today".
- Rewording "Must be present to win": the owner's own words. The attorney will see it in the rules.
- Totals only instead of mixes of answers: the owner wants to look for patterns (S5 is what's left of this).
- Hiding the call entries until bookings connect: calls use our own booking page, so the booking can be matched.

## Limits

This is an AI review, not testing with real people. Before February 11, have two or three people try a phone spin, a
pickup, and a practice drawing at a table.
