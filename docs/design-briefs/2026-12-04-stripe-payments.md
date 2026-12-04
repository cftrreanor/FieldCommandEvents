# Brief: paying for packages and passes with Stripe

Kickoff panel, 2026-12-04: all seven roles and the consultant. Decisions so far: `docs/design-decisions/2026-11-22-pricing-page.md`
(no automatic renewal, invoices net 30, teacher rate checked by a person, Account Host chooses) and
`docs/design-decisions/2026-12-04-stripe-payments.md` (this project's answers).

## The job
Let an Account Host get the package or pass they picked, by card or invoice, without the owner doing it by hand. Every
promise on the pricing page stays true in the code: one payment for one year, nothing saved to charge later, nothing
published taken down. Volunteers, families, and directors never see any of it.

## Risks the panel agreed on
1. **A paid year never ends** (8 of 8). `org_has_active_plan` treats `active` and `past_due` as active forever and never
   reads an end date. One payment would give a package for good, and the 60-day invoice rule couldn't work. Fix first.
2. **Stripe subscriptions renew on their own** (8 of 8). Use one-time Checkout and Stripe Invoicing only; no
   Subscriptions, no Customer Portal, no saved cards.
3. **Charging twice, or paying and nothing changing** (PO, Engineer). Only Stripe's signed notice (webhook) switches a
   package on; every step is safe to run twice; the "thanks" page is never proof.
4. **Test payments switching on real packages** (Engineer). In test mode only admins can check out; admins see "Test mode".
5. **Dates** (6 of 8). Each account has its own free-until date; paying during it must not cost free days. Dates are
   worked out once and written out everywhere ("Jan 2, 2027 through Jan 1, 2028").
6. **The payer isn't the Account Host** (PM, UX, consultant). Treasurers and school business offices pay.
7. **One thing, three names** (Content, UI, Marketing, consultant): "plan" in the app, "package" on the website,
   "subscription" in the database and Stripe.
8. **Dead doors before keys are set** (all). With no keys, the site behaves exactly like today.
9. **Sales tax** (Marketing, Content, PO, Engineer): Texas may tax some sales; schools are usually exempt. The accountant
   decides before live payments.
10. **Privacy**: Stripe is a new company holding payer names and emails. `docs/DATA-PRIVACY.md` and the Data privacy page
    must list it in the same PR. Nothing about events or children goes to Stripe.

## Guiding principles
- The database decides what an account can do; Stripe only reports payments.
- Nothing charges unless a person says yes that day.
- One order page that every way in leads to; card and invoice are two ways to pay on it.
- Pay where the need shows up (blocked Publish, team full, Account, free-ending notice, renewal email), and come back
  there afterward.
- Say only what has happened ("Payment received" until the package is truly on).
- One word per thing: package, pass, card, invoice, Account Host. Never plan, subscription, tier.
- Prices come from `plan_tiers`, saved on the order when it starts; "Ask us" prices can't be bought online.
- Stripe's hosted pages carry our name, logo, and color; our pages before and after.

## Must-haves
**Release 1 (card)**
- End date enforced: `organizations.paid_through`; the active check honors it; renewal email a month before; Free the
  day after (nothing published taken down).
- Card checkout for a yearly package and a pass, Account Host only (others: "Ask your Account Host").
- One order page: item, dates, price, "Nothing renews on its own", card or invoice, billing contact (optional email off
  the team).
- Waiting page ("Payment received, setting up your package"), then the real state; cancel says "No payment made".
- Pass bought from Publish returns to Publish.
- Package status card (one component everywhere): Free, free until, paid through, ending soon, moved to Free, teacher
  rate waiting; status in words, amber only near the end (L9).
- Admin: payments on the account page, Stripe link, Test mode label; manual changes still possible and logged.
- "Plan" becomes "package" across the app; every "write to us to upgrade" becomes a real action when keys are set.
- Stripe in the privacy docs; PROJECT-CONTEXT and ROADMAP say "yearly checkout", not subscription.

**Release 2 (invoices)**
- Invoice for packages: net 30, PO number, billing email, starts when sent, reminder at 30 days, Free at 60, paying late
  restores; printable quote and a W-9 the owner uploads.

**Later**: mid-year upgrades with credit, self-serve refunds, Stripe Tax, payment history list.

## Build outline (Engineer)
Webhook route `src/app/api/stripe/webhook/route.ts` (raw body, signature check, livemode check, open in QA mode);
tables `stripe_events` (insert once) and `orders` (amount saved at start); functions `start_order`, `apply_paid_order`
(calls `set_account_package`/`add_event_pass` with source 'payment'), `record_refund`, `renewal_reminders_due`,
`lapse_unpaid_invoices`; keys `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` in Vercel only (test for Preview, live for
Production); idempotency keys on every Stripe call. About 3–4 PRs; the end date and migration first.

## Reuse
`set_account_package`, `add_event_pass`, `package_caller_ok`, `apply_plan`, `admin_log`; `is_org_owner`, `account_host()`;
`pricing_page()`, `pricing_requests`, `src/app/pricing/ask/` (becomes the order step), `plan-ask.tsx`, `ask-host.tsx`;
`plan.ts` (`loadAccountPlan`, `dollars`); `admin.ts` (`freeStatus`); the daily cron; `notifyAdmins`, `sendEmail`;
`organizations.stripe_customer_id`.

## Owner questions
Asked in one round; answers in `docs/design-decisions/2026-12-04-stripe-payments.md`.
