# Design review: Stripe payments, release 1 (mock-ups)

| | |
|---|---|
| **What was reviewed** | 52 phone mock-ups (390 px, light) of card payment for yearly, monthly, and passes (`docs/design-reviews/2026-12-04-stripe-mockups/`, git-ignored) |
| **Stage** | Design: mock-ups before building, checked against `docs/design-briefs/2026-12-04-stripe-payments.md` |
| **Size** | Full panel. Product Manager, Software Engineer, Marketing Manager, and UX Designer on 2026-12-04; paused by the owner; UI Designer, Content Manager, Product Owner, and the consultant on 2026-12-15 |
| **Scope** | An Account Host can pay for their account's package (yearly or monthly) or a pass by card, without the owner doing it by hand |
| **Not reviewed** | Invoices (release 2), the sales-tax step and tax-exempt option (not drawn yet), the pricing page's wording, and desktop, tablet, and dark mode (checked on the built pages) |

## The consultant's verdict

**Build after fixes.** The flow is honest about dates and money. It also handles the hard states well: slow
confirmation, a checkout left unfinished, a failed charge, and canceling. The gaps are where other people come in. A
school business office that gets a pay link can't ask for an invoice, and may take the email for phishing. Moving to
Free never says what happens to the team. The one change that would help most is making the pay-link path work for a
real business office: an invoice route on the payer's page and in the email, Dana's contact and Reply-To in the email,
and a link that lasts longer than 14 days. After that, move the Pay button up under the yearly/monthly choice.

## Waiting for the owner

**All answered 2026-12-15:** see docs/design-decisions/2026-12-04-stripe-payments.md, decisions 12–20 (the six choices) and B1–B12 (the blocking problems).

These are real choices; nothing below them can be drawn until they're made.

1. **One month of monthly can stand in for a pass or a year** (PM). A group could pay one month, publish everything,
   and cancel. Options: (a) the monthly price never goes below the passes it covers, with an admin warning; (b) events
   published under monthly close sign-ups when monthly ends; (c) monthly only for packages with no passes under them.
   _Recommended: (a). It's the simplest, and nothing people rely on gets switched off._
2. **What a refund does** (PO; wording also from Content and the consultant). Nothing says what happens to the account
   after a refund. _Recommended: a full refund ends the package that day and the account moves to Free (everyone keeps
   access, as on any move to Free); a pass already used on an event stays on it._ The rule stays "within 30 days, if
   nothing new was published"; only its words get clearer (see Should fix).
3. **The monthly refund rule.** The mock-up's own: the first monthly charge is refunded within 30 days if nothing was
   published; later charges aren't. _Recommended: keep it._
4. **Monthly at renewal, for teachers, and on "Get it again"** (PM, Marketing, UX, PO). _Recommended: every "Renew" and
   "Get it again" button opens the order page, where both yearly and monthly are offered._
5. **Pay links** (consultant, UI, PO). _Recommended: yearly only (as drawn); good for 30 days, not 14 (the drawn one
   ends Dec 24, in winter break); a reminder to the Account Host 3 days before it ends; and "Can't pay by card? Ask for
   an invoice" on the payer's page and email, opening the request form already filled in._
6. **Monthly mock-up choices to confirm.** Canceling takes effect at the end of the paid month. A failed card gets 14
   days before the account moves to Free, and that date comes from one setting that Stripe's retries also follow.
   _Recommended: keep both._

## Blocks people (severity 3)

All of these are in scope and rated Now. Each has a clear fix; **recommended: take the advice on all of them**,
except where they depend on a choice above.

### 1. Stripe's monthly page says "Try", "23 days free", and "Start trial" · found by 7 of 8
- **Where:** 04b; our 01g says "Start monthly" and 05e says "Card saved"
- **What happens:** the account already has the package free. "Trial" reads as "no commitment", but the person is
  agreeing to $120 a month.
- **Fix:** save the card first (Stripe's setup page), then start monthly from our side with the first charge on the
  day after the free period. No "trial" anywhere.

### 2. "Nothing renews or charges on its own" stops being true when monthly ships · 7 of 8
- **Where:** pricing page 10a, and "Nothing renews" lines on 01a–01h, 03c, 05b, 07c–07i, 08a, 08b, 08d
- **Fix:** monthly sits behind its own switch, turned on together with the rewording everywhere. "Renew" is kept for
  paying again by hand (yearly) and "charge" for monthly ("Next charge Feb 2, 2027", "Charged each month until you
  cancel"). Say it once per screen.

### 3. A pay link can run out, or be paid twice, without anyone knowing · 6 of 8
- **Where:** 03a, 03b, 03c, 07b (no "sent" state), 03d
- **Fix:** a "Pay link sent" state on the Account card (to whom, until when, Copy, Send to someone else, Pay it
  yourself); paying any other way ends the link; only one open checkout per order, and the server refuses a second
  payment for the same period (any second charge is refunded automatically).

### 4. The payer from a pay link has no page to land on after paying · 1 of 8
- **Where:** after 04 for a payer with no account. 05a–05c are drawn for the signed-in Account Host
- **Fix:** a "Thanks, it's paid" page with no sign-in or app menu: what was paid, when, where the receipt went, and
  "We've told Dana Whitfield". Draw a slow-confirmation version too. Opening the link again shows the same page.

### 5. A school business office can't pay by invoice, and the pay-link email looks like phishing · 1 of 8
- **Where:** 03c, 08d
- **Fix:** the invoice route in decision 5; in the email, Reply-To is the Account Host, plus "Not expecting this?
  Check with Dana at … before you pay", and "Questions? Ask Dana" as on 03c.

### 6. A Co-host hits a dead end at Publish · 3 of 8
- **Where:** 06a is drawn only for the Account Host; 02 covers packages, not passes
- **Fix:** for anyone else, 06a's main button is "Ask Dana for a band contest pass" and comes back to Publish. Then a
  sent state ("Asked Dana on Dec 10. You can ask again tomorrow."), and the email Dana gets (listed in
  `src/lib/system-emails.ts`).

### 7. Moving to Free never says what happens to the team · 2 of 8
- **Where:** 07e–07g, 07l–07n, 08b, 08c, 08g, and the Co-host view 07i
- **Fix (within the decided rule that everyone keeps access):** one line from the account's real numbers, such as
  "Your team keeps access, but nobody new can join until you're within Free's 2 licenses (you have 6)". Put it in the
  cancel confirmation especially.

### 8. Admin changes on a paying account don't say what they do in Stripe · 1 of 8
- **Where:** 09–09d, Details: Change free period, Change package, Change paid-through date, Cancel monthly payment
- **Fix:** on a monthly account each change has a confirm step that says the Stripe effect in one line ("Moves the
  next charge to …", "Stops monthly payment; Dana is emailed"). Change package is off while monthly is on ("Cancel
  monthly payment first"). Change paid-through date is for yearly only and says Stripe isn't changed. Draw the admin
  cancel confirmation and its email.

### 9. The teacher rate never gets from "waiting" to "you can pay" · 1 of 8
- **Where:** 01e, 07h, 01f, 09
- **Fix:** an Approve / Not approved control on the admin account page; an "approved" email whose button opens 01f;
  a "not approved" email and status with the regular price; and draw where the request starts.

### 10. An account already paying for one package wants another · 1 of 8
- **Where:** not drawn; 06a and the order pages assume Free or a free period
- **Fix (from the decision that upgrades go by request for now):** while a paid package is on, the order page offers
  renewing, switching to yearly, or a pass; changing package shows an "Ask us" state like 01d. The server refuses a
  second checkout for a different package while one is paid up.

### 11. Earlier findings that still stand (2026-12-04, Engineer, PM, UX)
- No reminder before the first monthly charge: send one 7 days before.
- Handing on the Account Host role keeps charging the old host's card; closing an account must cancel monthly.
- Failed-payment rules live in our database with Stripe's settings matching; Stripe's own customer emails are off.
  Draw the end state: "Monthly payment stopped", its email, and an admin timeline line (PO).
- Buying a smaller package during the free period must not take features away at once: it starts when the free
  period ends.
- Switching monthly to yearly near a charge can charge both: end monthly with no next charge, and say "You pay
  $1,000 today. Your year starts Feb 2" (consultant).
- After paying, Account and Publish still say "Get" while Stripe confirms: add a "Payment received" state.

### 12. Sales tax (owner decision 2026-12-15: plan for Stripe Tax)
- Our "Total today $1,000" and "Pay $1,000 by card" won't match Stripe's total once tax is added (PO).
- **Fix:** draw the tax line ("$1,000 plus sales tax, if any; Stripe shows the total"), the tax-exempt option at
  checkout (a certificate upload or number, checked by a person), and its admin view. Dropped if the accountant says
  no tax applies.

## Should fix (severity 2)

- **The Pay button is 2 to 2½ screens down** on the order pages (about 1,750 px on 01a) and the payer page (UI,
  consultant). Put the amount due and the button straight under the yearly/monthly choice, and fold Details,
  Renewing, and Refunds into one section below.
- **The refund line can't be checked by the reader** (Content, PO, consultant). Package: "Write to us within 30 days
  for a full refund, as long as no new event has been published since." Pass: "…if Riverside Spring Band Classic
  isn't published yet." Payer page: "Refunds go back to the card that paid. You or Dana can ask."
- **"Check" reads as a paper check** on the teacher-rate screens: "Being reviewed", "once we've approved the teacher
  rate".
- **"Monthly payment" means both the arrangement and one charge:** use "charge" for one ("Your $120 charge on Mar 2
  didn't go through").
- **Who gets which email after a pay link is paid** is said two ways (03a, 03b), and 08a thanks Dana when Priya paid:
  "Priya Natarajan paid for Event Command on Dec 10, 2026."
- **The pay-link form says it sends the payer's name** but asks only for an email (03a).
- **A pass doesn't show on Account after buying it,** and no email confirms it. Add a Passes line ("ready, use by Jan
  15, 2028" or "used on …"), a "pass is ready" email, and one rule for which event it goes to.
- **"Update card", "Receipt", and "Restart monthly payment" go somewhere not drawn.** Name each: Stripe's card page
  returning to Account with "Card updated"; Stripe's receipt in a new tab; a confirm step for Restart. Add "All
  receipts" for monthly.
- **Example dates contradict the pilot:** a booster club shown free through Jan 1, 2027 is really free through June
  30, 2027. Every date comes from the account's own free-through date; add a test for it.
- **"If you pay today" after the package ended** has no stated start date: the year starts the day you pay, and the
  email says so rather than fixed dates.
- **With card payment on, the pricing page's buttons** aren't drawn: "Get [package]" opens the order page (Account
  Host), 02 (anyone else), or sign-in then the order page (signed out).
- **The pass page explains packages instead of the pass** (01b): "Publishes Riverside Spring Band Classic. Your team
  stays at 2 licenses."
- **"Free: conferences, one at a time"** doesn't explain itself: "one parent-teacher conference event at a time, with
  2 licenses".
- **Repeated monthly terms** (01g says them three or four times; 02 has two 5-line paragraphs). Say each once.
- **Email addresses break mid-word** (03a, 03b). Put the address on its own line; break only after "@" or before ".".
- **Standalone links are too small to tap** ("Update card", "Receipt", "Cancel monthly payment", "What's
  included"): make each 44 px tall, on its own line.
- **The "setting up" spinner** is pale and thin (05a, 05e): reuse the app's spinner, announce the change to screen
  readers, and stop it for reduced motion.
- **The cancel dialog** (07l) has no close button, its dimming stops short, and the red button comes first: add ✕,
  cover the screen, put "Keep monthly payment" first with focus on it.
- **On the canceled card** (07m), the "Pay yearly instead" link is louder than the Restart button.
- **Admin payments table** cuts off its last column at phone width, a failed charge looks like a paid one, "Test
  mode" shares the warning badge, and an unfinished checkout counts as a payment: stacked rows on phones, a warning
  tag on failures, a neutral Test mode tag, and unfinished checkouts in the timeline only.
- **The step bar** on 06a and 06c shows a skipped step only by its dashed style: add the word.
- **District Command (01d)** lists the same features as Event Command: say what it adds.

## Polish (severity 1)

Periods on fragments ("Like your treasurer." → "For example, your treasurer"); one name for the amount ("Due today");
"Pay $48 by card" for the teacher; "Publish" without the repeated date on 06c; one wording for "Your published events
stay live"; "Renewal reminder" in both places; no repeated heading on 05a and 05e; "Want to keep it?" in place of
"Changed your mind?" on 08g; one "Back to packages" on 02; Back goes to where the person came from; one look for
"Someone else pays"; one button width on phones; one notice style; plain bullets, not ✓, in 06a's blocked state; the
status badge on its own line; a details block in 08f; explain Free Teacher the first time; and a way to withdraw a
teacher-rate request.

## What's working well

- Real dates and amounts everywhere, and "no free days are lost" said plainly.
- Calm states: amber only in the last 7 days and on a failed charge; red only on the cancel confirmation.
- Published events stay live on Free, and every message says so.
- The cancel confirmation lists exactly what will happen, with dates.
- The pass bought from Publish comes back to the same step, and says before publishing that it can't move.
- Slow confirmation says "You can leave this page"; an unfinished checkout says "No payment made. Nothing changed."
- Buttons name the action and the amount ("Pay $1,000 by card", "Send pay link", "Update card").
- One status card across 14 states; badges say their status in words, not color alone.
- The Co-host view names who to ask, with no dead pay button.
- The off state keeps today's request form, so the feature can ship switched off.

## By role

- **Product Manager, Software Engineer, Marketing Manager, UX Designer (2026-12-04):** the monthly loophole, the
  "trial" wording, the false "nothing renews" line, the pay link running out or paid twice, the Account Host handoff,
  failed-payment rules, and the dead end for a Co-host.
- **UI Designer:** no blockers; the Pay button's place on the order page is the biggest layout issue, then tap
  sizes, the spinner, the cancel dialog, and the admin table.
- **Content Manager:** "trial" (rated 3); otherwise one word used two ways: "renew", "check", "monthly payment", and
  "license" against "team" (see dropped, below).
- **Product Owner:** the money edges: the payer's landing page, refunds, admin changes against Stripe, the teacher
  rate's missing step, an account already paying wanting another package, and the tax total. Wrote the acceptance
  criteria.
- **Consultant:** build after fixes; the pay-link path for a real business office, and saying what happens to the
  team on Free.

Dropped as already decided: "team" in place of "licenses" (Content, consultant; licenses replaced team spots
site-wide); "Your team drops to 2, choose who" (everyone keeps access on Free); a refund rule with no publishing
condition (the owner's 30-day rule stands, reworded only).

## Acceptance criteria (from the Product Owner, condensed)

- Given a free period, when the Account Host orders, then the paid year or first charge starts the day after the
  account's own free-through date, and the page, Stripe, and the emails all show the same dates.
- Given yearly, when they pay, then Stripe shows the same amount, package, account, and dates, and nothing changes in
  the app until Stripe's signed notice confirms it.
- Given monthly in a free period, when they finish, then $0 is charged today and the first charge is the day after.
- Given they leave Stripe's page, then the order page says "No payment made. Nothing changed." with their choice kept.
- Given a slow confirmation, then the package still switches on and the email is still sent, even if the page closed.
- Given the same confirmation arrives twice, then there's one payment, one package change, and one email.
- Given someone who isn't the Account Host, then every pay button is "Ask [Account Host]", once a day, with a sent state.
- Given a pay link is sent, then Account shows it; the payer sees everything with no sign-in, lands on a "Paid" page,
  and the link can't be paid twice or after the order is paid another way.
- Given a pass bought from Publish, then they return to that event's Publish step, and Account shows the pass.
- Given a yearly package near its end, then the card says "Ends [date]", amber only in the last 7 days, and the day
  after it ends the account is on Free with the license note when over Free's limit.
- Given monthly is canceled, then no further charge is made, the card shows the end date with Restart, and the cancel
  email is sent.
- Given a monthly charge fails, then the card turns amber with Update card and the move-to-Free date, one email is
  sent, and a good card clears it; if still unpaid by that date, the account moves to Free and says why.
- Given monthly switches to yearly, then the next monthly charge never happens and the year starts after the paid month.
- Given a teacher-rate request, when an admin approves or declines, then the teacher is emailed and can pay or sees why.
- Given a refund in Stripe, then admin shows it and the package changes per the written refund rule.
- Given an admin change on a monthly account, then the confirm step said what changes in Stripe, and both agree after.
- Given no Stripe keys, then everyone sees today's request form and no pay buttons; in test mode, admins see "Test mode".
- Given any email in this flow, then it's listed in `src/lib/system-emails.ts` and uses its saved wording.
- Given tax applies, then our page, Stripe's page, the receipt, and our email show the same total, or our page says
  plainly what Stripe adds.

## Limits

This is an AI review, not testing with real people. Before launch, try the pay-link path with two or three real
people, ideally a PTO treasurer and a school business office clerk, and the monthly start with one Account Host.
