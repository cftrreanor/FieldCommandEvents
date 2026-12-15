# Screens: Stripe payments, release 1 (mock-ups v2)

**Scope in one line:** an Account Host (or someone they send a pay link to) can pay for the account's package (yearly or
monthly) or a pass by card, switch, cancel, and get refunds by the rules, without the owner doing it by hand.

Rules for every screen: `docs/design-decisions/2026-12-04-stripe-payments.md` (decisions 1–20 and B1–B12; later rows
replace earlier ones). Review: `docs/design-reviews/2026-12-04-stripe-mockups.md` (the Should fix and Polish lists are
applied too). Voice: `docs/brand-voice.md`. Look: the app's own components and `docs/DESIGN.md`.

## Example data (real packages and prices, from admin, 2026-12-15)

| Package | Monthly | Yearly | Includes |
|---|---|---|---|
| Free | $0 | $0 | Parent-teacher conferences, one at a time; 2 licenses |
| Schedule Command | $7 | $60 | Volunteers one at a time, meetings, weekly hours; 2 licenses; teacher rate $6 / $48 |
| Volunteer Command | $30 | $240 | Volunteers, school fairs, meetings, tracking, Leads and Coordinators; 5 licenses |
| Event Command | $125 | $1,000 | Volunteers, school fairs, visitor check-in, meetings, tracking, Leads and Coordinators; unlimited |
| Competition Command | $315 | $2,500 | Volunteers, band contests, choir festivals, meetings, tracking, Leads and Coordinators; unlimited |

Passes: volunteers $75, band contest $150, choir festival $125, school fair $100, visitor check-in $50.
Band contests are in Competition Command, not Event Command.

People: Westfield PTO (Account Host Dana Whitfield, treasurer Priya Natarajan, Co-host Marcus Lee), school pilot free
through Jun 30, 2027. Lincoln Band Boosters (Account Host Sam Ortiz), TMEA 2027 offer piloting Competition Command free
through Jul 31, 2027. A teacher, Ms. Alvarez, Schedule Command. Melissa, TX sales tax 8.25%. Roles are only Account
Host and Co-host (no "Host"). No screen says published events stay live (#20).

## States (phone 390 px, light; admin at 1100 px)

**Order and checkout**
- 01a Order: Event Command, Westfield in the pilot; yearly/monthly choice, start choices with coverage and next renewal,
  billing ZIP, tax line and total, "Our group is tax-exempt", Pay button right under the choice
- 01b Order: tax-exempt ticked, certificate uploaded, total without tax
- 01c Order: band contest pass from Publish, Westfield on Free
- 01d Order: monthly, start choices (two, no "pay today")
- 01e Renew Competition Command (Lincoln, paid through Jul 31, 2028): "Pay on Aug 1, 2028" or "Pay today"
- 01f Teacher rate: "I'm a classroom teacher…", school name, school email; a personal email turned away
- 01g Teacher rate: enter the 6-digit code
- 01h Teacher rate unlocked: $48 a year or $6 a month
- 01i A package with an "Ask us" price
- 02 Not the Account Host (Marcus): ask Dana, and the sent state
- 03a Payment setup at first sign-in (TMEA, Lincoln): three start choices with coverage and renewal dates, Remind me later
- 03b Payment setup, monthly picked (two choices)

**Switching**
- 04a Monthly to yearly (normal: year starts when the paid month ends; charge then or pay today)
- 04b Monthly to yearly within the window ("Already paid for April − $125 · Pay $875 today", by Apr 3 at 11:59 PM)
- 04c Monthly upgrade (Volunteer to Event Command: partial charge today)
- 04d Monthly downgrade (at the next charge)
- 04e Yearly upgrade (difference for the months left)
- 04f Yearly downgrade: at renewal, or now with the refund; with an upcoming event that needs the bigger package named,
  the smaller refund, and "cancel Spring Band Classic first"

**Pay links**
- 05a Pay-link form (yearly, monthly, or pass; 30 days)
- 05b Account card: pay link sent (to whom, until when, Copy, Send to someone else, Pay it yourself)
- 05c Payer's page (Dana's note, tax and tax-exempt, Pay, "Can't pay by card? Ask for an invoice", Reply to reach Dana)
- 05d Payer: Paid, thank you
- 05e Payer: payment received, still setting up
- 05f Payer: already paid by Dana
- 05g Payer: link ended
- 05h Payer's own monthly page (stop paying, hand over)

**Stripe's pages (labeled as Stripe's)**
- 06a Stripe Checkout, yearly, with tax
- 06b Stripe save-the-card page (no "trial")

**After paying**
- 07a Payment received, setting up
- 07b Package is on
- 07c Slow confirmation ("You can leave this page")
- 07d Left Stripe's page ("No payment made. Nothing changed.")
- 07e Card saved, monthly on (with the free-period dates)

**Publish**
- 08a Blocked, Account Host
- 08b Blocked, Co-host: "Ask Dana for a band contest pass", then the sent state
- 08c Pass added, ready to publish

**Account card (one component)**
- 09a Free
- 09b Free until, payment set up ("Free through Jul 31, 2027 · Then Competition Command, $2,500 charged Aug 1")
- 09c Free until, not set up (reminder)
- 09d Paid through (yearly), renewal reminder date, passes line
- 09e Ending soon, and last 7 days (amber)
- 09f Moved to Free (what stops, licenses line)
- 09g Monthly, before the first charge
- 09h Monthly active, with the switch-to-yearly line during the window
- 09i Monthly paid with Priya's card: "Change who pays"; and the new Account Host notice
- 09j Cancel monthly: refund case ("Cancel and get $125 back")
- 09k Cancel monthly: no refund, naming the event; what stops when it ends
- 09l Monthly canceled
- 09m Card didn't go through (amber, Update card, the day-14 date)
- 09n Refunded
- 09o Pass refund; yearly full refund in the first 30 days
- 09p Teacher rate (checking afterward: nothing shown to the teacher unless not confirmed)
- 09q Co-host view

**Emails**
- 10a Package is on (receipt line, dates); paid by someone else
- 10b Pay link (from Dana, her note, invoice option, "Not expecting this?")
- 10c First charge in 7 days (monthly and yearly)
- 10d Renewal reminder (a month before the year ends)
- 10e Monthly receipt with the switch-to-yearly line
- 10f Card didn't go through; 7-day reminder
- 10g On Free now (day 14 or year ended): what stops, no stay-live line
- 10h Monthly canceled
- 10i Refunded
- 10j Marcus asked for a band contest pass; the pass is ready
- 10k Teacher rate code; not a teacher
- 10l TMEA June 1: payment set up / not set up

**Admin (1100 px)**
- 11a Account: Package and payment, monthly (see `docs/design-reviews/2026-12-04-stripe-mockups/source/admin-package-and-payment.html`)
- 11b Change free period; cancel monthly; yearly downgrade; yearly upgrade (from that sketch)
- 11c Payments list (a failed charge stands out, unfinished checkouts in the timeline only, Test mode neutral)
- 11d Teacher rates to check; Tax certificates to check
- 11e Admin home: counts (failing payments, to check) and the watch flag ("Canceled within 2 months with 3 events still
  to come"; "Moved to Free after a failed card")
- 11f Sign-up offer settings: "Ask for payment setup at first sign-in"
