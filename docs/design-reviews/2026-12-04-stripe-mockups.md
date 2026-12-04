# Design review: Stripe payments, release 1 (mock-ups) — paused

| | |
|---|---|
| **What was reviewed** | 52 mock-up states, card payments with yearly, monthly, and passes (`docs/design-reviews/2026-12-04-stripe-mockups/`) |
| **Stage** | Mock-ups, checked against `docs/design-briefs/2026-12-04-stripe-payments.md` |
| **Size** | Full panel started; **paused 2026-12-04 by the owner** after 4 of 8 reviewers (Product Manager, Software Engineer, Marketing Manager, UX Designer). UI Designer, Content Manager, Product Owner, and the consultant were stopped |
| **Not reviewed** | Invoices (release 2), sales tax, the pricing page rewording |

When this resumes: finish the four remaining reviews, bring the owner the decisions below, then fix and build.

## Owner decisions waiting
1. **One monthly payment can replace a pass or a year** (PM, severity 3). The package is checked only when an event is
   published, so a group could pay one month, publish everything, and cancel. Options: monthly price never below the
   passes it covers (with an admin warning); events published under monthly close sign-ups when monthly ends; or monthly
   only for packages with no passes under them.
2. **The monthly refund rule** was the mock-up's own: refund of the first monthly payment within 30 days if nothing was
   published (PM, Marketing).
3. **Monthly at renewal and for teachers**: offered everywhere a package is, or only on the order page (PM, Marketing, UX).
4. **Mock-up choices to confirm**: pay links yearly only, 14 days long (UX suggests 30, or free-until plus 7); cancel at
   the end of the paid month; 14 days' grace after a failed card.

## Blocks people (severity 3), found so far
- Monthly behind its own switch, turned on only with the site-wide rewording of "Nothing renews or charges on its own"
  (PM, Engineer, Marketing).
- Stripe's monthly page says "trial" and "Start trial"; save the card first and start monthly from our side (Marketing,
  UX, Engineer).
- No reminder before the first monthly charge; add one 7 days before (PM, Engineer, UX).
- A pay link can run out without the Account Host knowing; add a "Pay link sent" card state and reminders (PM, UX).
- A pay link can be paid twice; one open checkout per order, automatic refund of a second payment (Engineer).
- Handing on the Account Host role keeps charging the old host's card; closing an account must cancel monthly (Engineer).
- Failed-payment rules must live in our database with Stripe's settings matching; turn off Stripe's own emails (Engineer).
- Buying a smaller package during the free period takes features away at once; start it when the free period ends
  (Engineer).
- Switching monthly to yearly near a charge can charge both (Engineer).
- After paying, Account and Publish still say "Get" while Stripe confirms; add a "Payment received" state (UX).
- An event Host who isn't the Account Host hits a dead end at Publish; "Ask Dana to get a band contest pass" (UX).

## Should fix (severity 2), in short
A second receipt address isn't possible in Stripe (send our own copy); the pass may be used on a different contest;
payment details visible only to the Account Host and admins; pay-link limits; monthly dates (local noon, short months);
the success page checks with Stripe before saying "Payment received"; "Keep Event Command" for pilot accounts; the
license line ("People who sign up, register, or visit never need a license. Only your team does…"); the invoice form's
"You can't pay online yet"; a pay-link email that doesn't look like phishing; the payer's page built from package data
and with an invoice route; an admin payments overview; team-full and other limit screens; the phone layout putting Pay
lower than the summary; the teacher-rate path; passes shown on Account; a thank-you page for a payer without an account;
mock-ups for "Update card" and "Restart".

Full reviewer notes, with exact suggested words, were kept in the session's scratchpad (stripe-panel-notes.md).
