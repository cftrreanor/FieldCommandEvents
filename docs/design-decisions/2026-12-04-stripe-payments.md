# Decisions: paying for packages and passes with Stripe (2026-12-04)

Brief: docs/design-briefs/2026-12-04-stripe-payments.md (kickoff panel, all seven roles and the consultant). Earlier
decisions that still apply: docs/design-decisions/2026-11-22-pricing-page.md (no automatic renewal, invoices net 30,
teacher rate checked by a person, only the Account Host chooses).

| # | Question | Decision | Notes |
|---|---|---|---|
| 1 | Refund policy | Owner: **30 days, nothing published** | "Changed your mind? Write to us within 30 days for a full refund, if you haven't published an event on it." Refunds are given in Stripe; the app records them |
| 2 | Teacher rate at card checkout | Owner: **pay after approval** | Ticking "I'm a classroom teacher" sends a request; once approved, the teacher gets a link to pay the teacher rate |
| 3 | Someone other than the Account Host pays | Owner: **yes, a single-use pay link** | The Account Host enters the payer's email; the link pays that one order without signing in; receipts go to both |
| 4 | Invoices | Owner: **card first, invoices next** | Release 1: card checkout and the enforced end date. Release 2: invoices. Until then invoices go through the request form |
| 5 | Paying during a free period | Owner: **the paid year starts the day after the free period ends** | The package switches on now; if the free-until date moves later, the paid year moves with it |
| 6 | Upgrading mid-year | Owner: **by request for now** | The owner applies it and gives credit by hand; self-serve upgrades with credit later |
| 7 | Everything else | Owner: **as the panel recommends** | "Plan" becomes "package" in the app; Stripe's hosted page carries our name, logo, and color; card is the main button, invoice the second; an optional billing email; test mode is admins only; "Ask us" prices can't be bought online; Stripe in the privacy docs; a day-45 warning before an unpaid invoice moves an account to Free (release 2); at most one unpaid invoice at a time |
| 8 | Sales tax | Owner: **asks the accountant before live payments** | Built with no tax collected, ready for Stripe Tax if the accountant says so |

## Changed by the TMEA page decisions (2026-12-04)

| # | Question | Decision | Notes |
|---|---|---|---|
| 9 | Monthly payment | Owner: **offered** (docs/design-decisions/2026-12-04-tmea-page.md on claude/tmea-page, decisions 3–4) | Monthly payment renews each month until canceled, so release 1 needs a monthly option (Stripe Subscriptions for monthly only); yearly stays a one-time payment with no automatic renewal. "Nothing renews on its own" applies to yearly only. Team limits are called "licenses" |

## Business setup and sales tax (2026-12-15)

| # | Question | Decision | Notes |
|---|---|---|---|
| 10 | Business entity, tax ID, and bank account | Owner: **done** | Nothing outside the app blocks live payments now, apart from the accountant's sales-tax answer |
| 11 | Sales tax | Owner: **plan for Stripe Tax** (replaces #8) | Checkout uses Stripe Tax and offers a tax-exempt option (schools, PTOs, and boosters with an exemption certificate). The owner asks the accountant whether Texas sales tax applies and what proof exempt groups must give; if the answer is no, Stripe Tax and the option are dropped. The mock-ups don't show this step yet |
