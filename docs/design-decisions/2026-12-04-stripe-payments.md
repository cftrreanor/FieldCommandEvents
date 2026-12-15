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

## Mock-up review decisions (2026-12-15)

Review: docs/design-reviews/2026-12-04-stripe-mockups.md. Real prices from admin: Schedule Command $7/$60, Volunteer
Command $30/$240, Event Command $125/$1,000, Competition Command $315/$2,500; passes $50–$150. Band contests and choir
festivals are in Competition Command, not Event Command (the mock-ups need updating).

| # | Question | Decision | Notes |
|---|---|---|---|
| 12 | One month of monthly can stand in for a pass or a year | Owner: **keep cancel-anytime and watch for it** | Admin flags an account that cancels monthly within 2 months while it has events still to come, so the owner can follow up. A monthly price at or above the passes was ruled out (it would push Schedule Command and Volunteer Command monthly up past $75 and $100); closing sign-ups breaks the stay-live promise. If it happens often, a 12-month commitment billed monthly is the fallback for new monthly accounts |
| 13 | Refunds (replaces #1; settles the monthly refund rule) | Owner: **by kind** | "Using it" means publishing an event under the package or pass. **Pass** not used: full refund, pass removed. **Monthly** not used in its first 30 days: first charge refunded, monthly stops; after that, no refund: monthly is canceled and the package stays on through the paid month. **Yearly** not used in its first 30 days: full refund, package ends; after that, a prorated refund for the months left, and the package ends that day. Months left = whole months, counted from the days left and rounded down (8 months left of $1,000 = $666.67). Paid early during a free period: until the paid time starts, a refund is always full and the free period carries on (owner, reluctantly: early payment is mostly leftover budget). Partial goodwill refunds change nothing in the app; nothing published is ever taken down. The owner refunds in Stripe; the admin account page shows the refund due under this rule. Status card and an email say "Refunded on [date]" |
| 14 | Where monthly is offered | Owner: **everywhere, through the order page** | Every Renew and "Get it again" button (status card, renewal email, moved-to-Free) opens the order page with yearly selected and monthly beside it; buttons carry no price ("Renew Event Command"). Approved teachers get both too (Schedule Command teacher rate $6 a month or $48 a year) |
| 15 | Pay links | Owner: **yearly, monthly, and passes; 30 days; reminder; invoice option** | The link works 30 days (not 14), with a reminder to the Account Host 3 days before it ends and a "Pay link sent" state on Account. Monthly by pay link saves the payer's card and charges it each month, with three safeguards: each monthly receipt links the payer to their own page to stop paying or hand over; Account shows "Paid monthly by [name]'s card" with "Change who pays" (a new link; the old card stops once the new one pays); the Account Host can cancel any time. The payer's page and email offer "Can't pay by card? Ask for an invoice", opening the request form filled in, for the yearly price ("Invoices are for a year at a time"); the owner invoices by hand until release 2. Invoices stay yearly only (2026-11-22 #4); a rare monthly invoice is by request, by hand. Also: Reply-To is the Account Host, a "Thanks, it's paid" page for the payer, and no paying twice |
| 16 | Who gives refunds | Owner: **self-serve for the clear cases** | One tap, refunded through Stripe exactly once, with a confirmation email and an optional "What made you change your mind?" box: monthly in its first 30 days with nothing published ("Cancel and get $125 back" on the cancel screen); an unused pass ("Refund this pass"); yearly in its first 30 days with nothing published ("Get a full refund" while it applies). Prorated yearly refunds stay by request to the owner; the admin account page shows the amount due. Replaces "self-serve refunds later" in the brief |
| 17 | When canceling monthly takes effect | Owner: **end of the paid month** | Outside the refund case, the package stays on through the month already paid for, no further charge, then Free (published events stay live) |
| 18 | Monthly refunds in any month, and saying why (amends #13 and #16) | Owner: **refund any month that isn't used; name the event when there's no refund** | Canceling monthly refunds the current month's charge, self-serve, if the account isn't using it this month: nothing published this month and no published event still to come. Otherwise no refund, and the package stays on through the paid month. Whenever a refund isn't full, the screen names the event and date that count as use ("You published Spring Carnival on Mar 5, so this month's $125 isn't refunded"; "…so the full refund no longer applies. You'll get back the 8 months left: $666.67") |
| 19 | A failed monthly card | Owner: **14 days' grace, as recommended** | Nothing switches off. Day 1: email and an amber notice on Account; Stripe retries quietly; one reminder at day 7; "Update card" charges the new card right away. Day 14 still unpaid: monthly stops and the account moves to Free; nothing is owed for those days. Told: the Account Host always, the payer when their card is on file, Co-hosts never; no email to the owner per failure (admin account page, plus a count on the admin home). Coming back later restarts monthly with a charge that day. Lapses after a failed card count in the watch flag from #12 ("moved to Free after a failed card; 3 events still to come through June 12"). The 14 days is one setting that Stripe's retries follow |
| 20 | "Your published events stay live" on payment screens | Owner: **remove it everywhere** | It points to the gap (#12, #19). Payment screens and emails (cancel confirmation, ending soon, moved to Free, failed card, canceled, year ending) say what stops ("To publish your next event or add to your team, …"), never that live events keep working. Still true, and answered if asked or on a help page; nothing may say events will close |

## Blocking findings from the mock-up review (2026-12-15)

| # | Finding | Decision | Notes |
|---|---|---|---|
| B1 | Stripe's monthly page says "Try", "days free", and "Start trial" | Owner: **take the advice** | Monthly in a free period uses Stripe's save-the-card page, and our side starts monthly with the first charge the day after the free period; our page says "Card saved. Event Command is on monthly." with the dates. Free-period wording shows only to a signed-in Account Host whose account has a free-until date (pilot, TMEA, other offers), never publicly; other accounts are charged the first month right away |
| B2 | "Nothing renews or charges on its own" stops being true with monthly | Owner: **take the advice** | Monthly has its own admin switch, separate from card payment, and the new wording goes live with it everywhere at once. "Renew" only for yearly (a person pays again); "charge" for monthly ("Next charge $125 on Feb 2", "Charged each month until you cancel"). Pricing page line: "Yearly is paid once and never renews on its own. Monthly is charged each month until you cancel." Said once per screen |
| B3 | A pay link can run out or be paid twice | Owner: **take the advice** (running out settled by #15) | Paying any other way ends the link ("Dana Whitfield already paid for this on Dec 12. There's nothing more to pay, and nothing was charged to you."); one open checkout per order (a second tap or tab returns to the same Stripe page); a second payment that gets through anyway is refunded automatically, with a short note to the owner and the Account Host |
