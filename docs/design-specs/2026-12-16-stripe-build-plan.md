# Stripe payments: build plan (2026-12-16)

Approved design: docs/design-reviews/2026-12-15-stripe-mockups-v2 (screens 01a–12d; state table in its README).
Decisions: docs/design-decisions/2026-12-04-stripe-payments.md (#1–#41, B1–B12; #34 approval, #35 QA tools).
Built in six PRs, each one the owner checks on the QA site and approves. Nothing is visible to customers until the
admin payment switches go on (B2), after the last PR and the accountant's sales-tax answer.

| PR | What | Screens |
|---|---|---|
| 1 | **Foundation and QA tools.** Stripe library and settings; database tables for payments, monthly payment, invoices, pay links, refunds, teacher-rate requests, and tax certificates (with privacy rules and tests); the Stripe webhook (each event handled exactly once); a clock every payment rule reads, which the QA date can move ahead (Stripe test clocks); admin switches for card payment and monthly, both off; QA tools Payments section and QA bar date; owner's Stripe setup guide | 12a–12d |
| 2 | **Ordering and paying.** Order page (yearly, monthly, passes, free-period choices), Payment setup at first sign-in (TMEA), switching packages, Stripe Checkout (pay now, or save the card), Stripe Tax and the tax-exempt box, after-paying pages, buying a pass from Publish, receipts | 01a–01h, 03, 04, 06, 07, 08a–08c, receipt emails |
| 3 | **Account card and self-serve.** Every Account card state, cancel monthly, self-serve refunds, a failed card (14 days' grace, reminders, Update card on Stripe's page, the green "Card updated" state), Restart monthly, All receipts, paying early, the ending and moved-to-Free emails | 09a–09q, matching emails |
| 4 | **Pay links and Co-host asks.** Ask someone else to pay, the payer's pages and email, "Paid, thank you", a Co-host asking the Account Host | 02, 05, matching emails |
| 5 | **Invoices.** Get an invoice (Stripe Invoicing), Invoice sent and overdue states, unpaid pass stops registrations at day 45, admin Unpaid invoices and Mark paid by check, W-9 download | 01l, 08d, 09r, 10n, 10o, 11g |
| 6 | **Teacher rate, tax certificates, and admin.** Teacher rate checked by hand, tax-certificate review, the admin account Payments tab, payments list, package changes on paying accounts, admin home counts, pricing page wording | 01i–01k, 10m, 11a–11f |

Every PR: the checks in CLAUDE.md, the design-lessons checklist, the engineering-lessons checklist (migrations,
server actions, emails), every new email in src/lib/system-emails.ts, and Claude's comparison with the mock-ups.

## Checks from Stripe's own plan (2026-12-29)

Stripe's planner agrees with the approved design. Its production checks, and where each one belongs:

- **Every part:** when an event arrives, record what's in Stripe now, not what the event says (part 1 does this for
  subscriptions). Every "create" tied to an order, a refund, or an invoice passes its own idempotency key, stored
  with our row before the call, so a retry can't charge or invoice twice.
- **Part 2:** a subscription whose first payment hasn't gone through (`incomplete`) never turns a package on. Yearly
  is a one-time price (`packagePrice` makes recurring ones). Put `organization_id`, `package`, and `rate` on the
  subscription as well as the Checkout session. Handle `checkout.session.async_payment_failed` (a bank payment that
  fails days later). Leave `payment_method_types` out, so Stripe shows the methods turned on in its settings.
- **Part 3:** the daily job runs `billing_run_due` for each paying account, then cancels in Stripe everything
  `billing_stops_due()` lists (`src/lib/stripe-stops.ts`), every day until Stripe confirms it, and Admin shows any
  still on the list after a day. A charge that goes through after monthly ended here is refunded: nothing is owed
  for those days (#19).
- **Part 3:** handle `charge.refunded`, `charge.dispute.created`, and `radar.early_fraud_warning.created`.
- **Part 3:** a saved card's year that won't go through leaves an open Stripe invoice for the 14 days. When they run
  out, void it, so it can't be paid after the account is on Free. The order page and Account say "we'll remind you 7
  days before", so that email ships in part 3. Put "Get one from your Account page" back in the Refunds words
  (`REFUND_HOW`, `src/lib/order-view.ts`) when the refund link is built.
- **Before live:** the switches stay off on the live site until part 3 is live: reminders, refunds, and card changes
  depend on it. Decide with the accountant how long payment records are kept after an account closes (closing deletes
  them after 90 days today), and add payments to the website's privacy page.
- **Before live:** a live key limited to what the site uses; if the accountant says to charge sales tax, an active
  Stripe Tax registration first (without one, Stripe collects nothing and doesn't say so).
