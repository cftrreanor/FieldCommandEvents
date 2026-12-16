# Stripe payments mock-ups, round 2 (2026-12-15)

Throwaway drawings of every state listed in `docs/design-specs/2026-12-15-stripe-payments-screens.md`, drawn to the
rules in `docs/design-decisions/2026-12-04-stripe-payments.md` (1–20, B1–B12) with the review's Should fix and Polish
lists applied. Phone screens are 390 px wide, light mode; admin screens are 1100 px. 105 PNGs for 80 IDs
(02, 05c, 08b, 09e, 09i, 09o, 09p, 10a, 10c, 10f, 10g, 10j, 10k, 10l, 01l, 10o, and 11g are two states each; 11b, 11d, and 09r
hold four, two, and three). The invoice screens (owner decision 29) are 01l, 08d, 09r, 10n, 10o, and 11g.

- **Sources (committed):** `source/*.html`, with `source/mock.css` (tokens from `src/app/globals.css`) and
  `source/kit.js` (the caption strip, headers, and email frame). Logo from `public/logo.png`; Inter from the system.
- **Screenshots (git-ignored):** one full-page PNG per state in this folder. To redraw them all:
  `node docs/design-reviews/2026-12-15-stripe-mockups-v2/source/shoot.js` from the repo root (or name one file).
- **Sample data:** Westfield PTO (Dana Whitfield, Account Host; Priya Natarajan, treasurer; Marcus Lee, Co-host),
  school pilot free through Jun 30, 2027, billing ZIP 75454 (Melissa, TX 8.25%), no tax certificate. Lincoln Band
  Boosters (Sam Ortiz), TMEA 2027 free through Jul 31, 2027, tax-exempt with a certificate on file, so its amounts
  match the decision's examples exactly. Ms. Alvarez (Elena Alvarez), Schedule Command teacher rate. Westfield's
  screens are alternate branches of one story (pilot, yearly, monthly, Volunteer Command monthly, Free); each
  caption names the date and the state it's drawn in.
- **Tax math:** $1,000 → $82.50 tax ($1,082.50); $125 → $10.31 ($135.31); $150 → $12.38 ($162.38); $48 → $3.96
  ($51.96); $30 → $2.48 ($32.48); the 04b switch: $1,082.50 − $135.31 already paid = $947.19. Prorated: whole months left × price/12.

## Every state

| ID | File | What it shows | Source |
|---|---|---|---|
| 01a | `01a-order-event-command-pilot.png` | Order: Event Command during the school pilot (Dana Whitfield, Account Host, Westfield PTO, Dec 15, 2026) | `order.html` |
| 01b | `01b-order-tax-exempt.png` | Order: tax-exempt checked, certificate uploaded, paid today (Dana Whitfield, Westfield PTO, Dec 15, 2026 (Refunds opened)) | `order.html` |
| 01c | `01c-order-band-contest-pass.png` | Order: band contest pass, opened from Publish (Westfield on Free) (Dana Whitfield, Westfield PTO, Mar 3, 2028) | `order.html` |
| 01d | `01d-order-monthly-pilot.png` | Order: monthly during the school pilot (two start choices) (Dana Whitfield, Westfield PTO, Dec 15, 2026) | `order.html` |
| 01e | `01e-renew-competition-command.png` | Renew early: Competition Command (Sam Ortiz, Account Host, Lincoln Band Boosters, Jul 6, 2028) | `order.html` |
| 01f | `01f-teacher-rate-school-email.png` | Teacher rate: school name and school email; a personal email turned away (Elena Alvarez, Account Host, Ms. Alvarez's classes, Jan 8, 2027) | `order.html` |
| 01g | `01g-teacher-rate-code.png` | Teacher rate: enter the 6-digit code (Elena Alvarez, Jan 8, 2027, 10:12 AM) | `order.html` |
| 01h | `01h-teacher-rate-unlocked.png` | Teacher rate unlocked: $48 a year or $6 a month (Elena Alvarez, Jan 8, 2027) | `order.html` |
| 01l | `01l-pay-by-invoice-yearly.png` | Pay by invoice: yearly renewal (net 30) (Dana Whitfield, Account Host, Westfield PTO, Jun 2, 2028 (from Renew Event Command, after 09e)) | `order.html` |
| 01l | `01l-pay-by-invoice-pass.png` | Pay by invoice: band contest pass (event 30 or more days away) (Dana Whitfield, Westfield PTO on Free, Mar 3, 2028 (from 01c)) | `order.html` |
| 02 | `02-not-account-host.png` | Not the Account Host: ask Dana (Marcus Lee, Co-host, Westfield PTO, Dec 15, 2026) | `order.html` |
| 02 | `02-not-account-host-sent.png` | Not the Account Host: asked (Marcus Lee, Co-host, Dec 15, 2026) | `order.html` |
| 03a | `03a-payment-setup-first-sign-in.png` | Payment setup at first sign-in (TMEA 2027 offer) (Sam Ortiz, Account Host, Lincoln Band Boosters, Apr 1, 2027) | `order.html` |
| 03b | `03b-payment-setup-monthly.png` | Payment setup at first sign-in, monthly picked (two choices) (Sam Ortiz, Lincoln Band Boosters, Apr 1, 2027) | `order.html` |
| 04a | `04a-monthly-to-yearly.png` | Switch monthly to yearly (outside the window) (Dana Whitfield, Westfield PTO on Event Command monthly, Mar 20, 2028) | `order.html` |
| 04b | `04b-monthly-to-yearly-window.png` | Switch monthly to yearly inside the window (the Apr 1 charge counts) (Dana Whitfield, Westfield PTO, Apr 2, 2028) | `order.html` |
| 04c | `04c-monthly-upgrade.png` | Monthly upgrade: Volunteer Command to Event Command (Dana Whitfield, Westfield PTO on Volunteer Command monthly, Mar 16, 2028) | `order.html` |
| 04d | `04d-monthly-downgrade.png` | Monthly downgrade: at the next charge (Dana Whitfield, Westfield PTO on Event Command monthly, Mar 20, 2028) | `order.html` |
| 04e | `04e-yearly-upgrade.png` | Yearly upgrade: the difference for the months left (Dana Whitfield, Westfield PTO on Event Command yearly (Jul 1, 2027 through Jun 30, 2028), Oct 20, 2027) | `order.html` |
| 04f | `04f-yearly-downgrade.png` | Yearly downgrade with an upcoming event the smaller package doesn't include (Sam Ortiz, Lincoln Band Boosters on Competition Command yearly (Aug 1, 2027 through Jul 31, 2028), Nov 20, 2027) | `order.html` |
| 05a | `05a-pay-link-form.png` | Pay-link form (Dana Whitfield, Account Host, Westfield PTO, Dec 10, 2026) | `paylinks.html` |
| 05b | `05b-account-pay-link-sent.png` | Account card: pay link sent (Dana Whitfield, Westfield PTO, Dec 10, 2026) | `paylinks.html` |
| 05c | `05c-payer-page.png` | Payer's page, yearly pay link, with the three start choices (no sign-in, no app menus) (Priya Natarajan, treasurer, Dec 11, 2026) | `paylinks.html` |
| 05c | `05c-payer-page-monthly.png` | Payer's page, monthly pay link, with the two monthly start choices (Priya Natarajan, treasurer, Dec 11, 2026) | `paylinks.html` |
| 05d | `05d-payer-paid-thank-you.png` | Payer: Paid, thank you (Priya Natarajan, Dec 11, 2026 (also what the link shows if opened again)) | `paylinks.html` |
| 05e | `05e-payer-setting-up.png` | Payer: payment received, still setting up (Priya Natarajan, Dec 11, 2026) | `paylinks.html` |
| 05f | `05f-payer-already-paid.png` | Payer: already paid by Dana (Priya Natarajan, Dec 14, 2026) | `paylinks.html` |
| 05g | `05g-payer-link-ended.png` | Payer: link ended (Priya Natarajan, Jan 12, 2027) | `paylinks.html` |
| 05h | `05h-payer-monthly-page.png` | Payer's own monthly page (from the link in each monthly receipt) (Priya Natarajan, Aug 5, 2027) | `paylinks.html` |
| 06a | `06a-stripe-checkout-yearly.png` | Stripe's page: Checkout, yearly, with tax (Dana Whitfield, Dec 15, 2026 (from 01a, paid today)) | `paylinks.html` |
| 06b | `06b-stripe-save-card.png` | Stripe's page: save the card (monthly in a free period) (Dana Whitfield, Dec 15, 2026 (from 01d)) | `paylinks.html` |
| 07a | `07a-payment-received-setting-up.png` | After paying: payment received, setting up (Dana Whitfield, Westfield PTO, Dec 15, 2026 (back from Stripe, paid today)) | `after.html` |
| 07b | `07b-package-is-on.png` | After paying: package is on (Dana Whitfield, Westfield PTO, Dec 15, 2026) | `after.html` |
| 07c | `07c-slow-confirmation.png` | After paying: slow confirmation (Dana Whitfield, Dec 15, 2026 (Stripe hasn't confirmed after 20 seconds)) | `after.html` |
| 07d | `07d-left-stripe-page.png` | After leaving Stripe's page without paying (choices kept) (Dana Whitfield, Dec 15, 2026) | `after.html` |
| 07e | `07e-card-saved-monthly-on.png` | After saving the card: monthly on, with the free-period dates (Dana Whitfield, Westfield PTO, Dec 15, 2026 (from 01d and 06b)) | `after.html` |
| 08a | `08a-publish-blocked-account-host.png` | Publish blocked: Account Host (Dana Whitfield, Westfield PTO on Free, Mar 3, 2028) | `after.html` |
| 08b | `08b-publish-blocked-cohost.png` | Publish blocked: Co-host (Marcus Lee, Co-host, Westfield PTO on Free, Mar 3, 2028) | `after.html` |
| 08b | `08b-publish-blocked-cohost-sent.png` | Publish blocked: Co-host, after asking (Marcus Lee, Co-host, Mar 3, 2028) | `after.html` |
| 08c | `08c-publish-pass-added.png` | Publish: pass added, ready to publish (Dana Whitfield, Mar 3, 2028 (back from Stripe)) | `after.html` |
| 08d | `08d-publish-pass-invoice-sent.png` | Publish: pass added by invoice, ready to publish (Dana Whitfield, Mar 3, 2028 (after 01l, pass)) | `after.html` |
| 09a | `09a-card-free.png` | Account card: Free (Elena Alvarez, Account Host, Ms. Alvarez's classes, Jan 8, 2027) | `account.html` |
| 09b | `09b-card-free-until-set-up.png` | Account card: free until, payment set up (Sam Ortiz, Account Host, Lincoln Band Boosters, Apr 1, 2027 (after 03a)) | `account.html` |
| 09c | `09c-card-free-until-not-set-up.png` | Account card: free until, payment not set up (reminder) (Sam Ortiz, Lincoln Band Boosters, Jun 1, 2027 (chose Remind me later)) | `account.html` |
| 09d | `09d-card-paid-through-yearly.png` | Account card: paid through (yearly), renewal reminder date, passes line (Dana Whitfield, Westfield PTO, Feb 10, 2028) | `account.html` |
| 09e | `09e-card-ending-soon.png` | Account card: ending soon (Dana Whitfield, Westfield PTO, Jun 2, 2028) | `account.html` |
| 09e | `09e-card-last-7-days.png` | Account card: last 7 days (amber) (Dana Whitfield, Westfield PTO, Jun 25, 2028) | `account.html` |
| 09f | `09f-card-moved-to-free.png` | Account card: moved to Free (Dana Whitfield, Westfield PTO, Jul 1, 2028) | `account.html` |
| 09g | `09g-card-monthly-before-first-charge.png` | Account card: monthly, before the first charge (Dana Whitfield, Westfield PTO, Mar 4, 2027) | `account.html` |
| 09h | `09h-card-monthly-switch-window.png` | Account card: monthly, inside the switch-to-yearly window (Dana Whitfield, Westfield PTO, Apr 2, 2028) | `account.html` |
| 09i | `09i-card-paid-by-priya.png` | Account card: monthly paid with Priya's card (Dana Whitfield, Westfield PTO, Aug 5, 2027) | `account.html` |
| 09i | `09i-card-new-account-host.png` | Account card: new Account Host, still paid with Dana's card (Marcus Lee, new Account Host, Westfield PTO, Sep 8, 2027) | `account.html` |
| 09j | `09j-cancel-monthly-refund.png` | Cancel monthly: refund case (Dana Whitfield, Westfield PTO, Jan 9, 2028 (nothing published in January, no published events still to come)) | `account.html` |
| 09k | `09k-cancel-monthly-no-refund.png` | Cancel monthly: no refund, naming the event (Dana Whitfield, Westfield PTO, Mar 20, 2028) | `account.html` |
| 09l | `09l-card-monthly-canceled.png` | Account card: monthly canceled (Dana Whitfield, Westfield PTO, Mar 20, 2028) | `account.html` |
| 09m | `09m-card-payment-failed.png` | Account card: card didn't go through (amber) (Dana Whitfield, Westfield PTO, Apr 2, 2028) | `account.html` |
| 09n | `09n-card-refunded.png` | Account card: refunded (Dana Whitfield, Westfield PTO, Jan 9, 2028 (after 09j)) | `account.html` |
| 09o | `09o-refund-pass.png` | Refund an unused pass (Dana Whitfield, Westfield PTO on Free, Mar 5, 2028) | `account.html` |
| 09o | `09o-refund-yearly-first-30-days.png` | Yearly: full refund in the first 30 days (Dana Whitfield, Westfield PTO, Jul 12, 2027 (charged Jul 1, 2027, nothing published since)) | `account.html` |
| 09p | `09p-card-teacher-rate.png` | Account card: teacher rate (nothing shown about the check) (Elena Alvarez, Ms. Alvarez's classes, Feb 2, 2027) | `account.html` |
| 09p | `09p-card-teacher-rate-not-confirmed.png` | Account card: teacher rate not confirmed (Elena Alvarez, Feb 20, 2027) | `account.html` |
| 09q | `09q-card-cohost-view.png` | Account card: Co-host view (after moving to Free) (Marcus Lee, Co-host, Westfield PTO, Jul 1, 2028) | `account.html` |
| 09r | `09r-card-invoice-sent.png` | Account card: invoice sent (yearly renewal) (Dana Whitfield, Westfield PTO, Jun 2, 2028 (after 01l, yearly)) | `account.html` |
| 09r | `09r-card-invoice-overdue.png` | Account card: invoice overdue, day-45 warning (amber) (Dana Whitfield, Westfield PTO, Jul 17, 2028 (45 days after sending)) | `account.html` |
| 09r | `09r-card-pass-invoice-overdue.png` | Account card: pass invoice unpaid, new registrations stopped (event stays published) (Dana Whitfield, Westfield PTO on Free, Sep 8, 2028 (pass invoice sent Jul 10, due Aug 9, warned Aug 24)) | `account.html` |
| 10a | `10a-email-package-on.png` | Email: package is on (to Dana Whitfield, Dec 15, 2026) | `emails.html` |
| 10a | `10a-email-package-on-paid-by-someone-else.png` | Email: package is on, paid by someone else (to Dana Whitfield and Priya Natarajan, Dec 11, 2026) | `emails.html` |
| 10b | `10b-email-pay-link.png` | Email: pay link (to Priya Natarajan, Dec 10, 2026) | `emails.html` |
| 10c | `10c-email-first-charge-monthly.png` | Email: first charge in 7 days (monthly) (to Dana Whitfield, Jun 24, 2027) | `emails.html` |
| 10c | `10c-email-first-charge-yearly.png` | Email: first charge in 7 days (yearly) (to Sam Ortiz, Jul 25, 2027) | `emails.html` |
| 10d | `10d-email-renewal-reminder.png` | Email: renewal reminder (a month before the year ends) (to Dana Whitfield, Jun 1, 2028) | `emails.html` |
| 10e | `10e-email-monthly-receipt.png` | Email: monthly receipt with the switch-to-yearly line (to Dana Whitfield, Apr 1, 2028) | `emails.html` |
| 10f | `10f-email-card-failed.png` | Email: card didn't go through (to Dana Whitfield, Apr 1, 2028) | `emails.html` |
| 10f | `10f-email-card-failed-7-day-reminder.png` | Email: card didn't go through, 7-day reminder (to Dana Whitfield, Apr 7, 2028) | `emails.html` |
| 10g | `10g-email-on-free-after-failed-card.png` | Email: on Free now (day 14, card never went through) (to Dana Whitfield, Apr 15, 2028) | `emails.html` |
| 10g | `10g-email-on-free-year-ended.png` | Email: on Free now (yearly ended) (to Dana Whitfield, Jul 1, 2028) | `emails.html` |
| 10h | `10h-email-monthly-canceled.png` | Email: monthly canceled (to Dana Whitfield, Mar 20, 2028) | `emails.html` |
| 10i | `10i-email-refunded.png` | Email: refunded (to Dana Whitfield, Jan 9, 2028) | `emails.html` |
| 10j | `10j-email-cohost-asked-for-pass.png` | Email: Marcus asked for a band contest pass (to Dana Whitfield, Mar 3, 2028) | `emails.html` |
| 10j | `10j-email-pass-ready.png` | Email: the pass is ready (to Marcus Lee, Mar 3, 2028) | `emails.html` |
| 10k | `10k-email-teacher-code.png` | Email: teacher rate code (to Elena Alvarez's school email, Jan 8, 2027, 10:12 AM) | `emails.html` |
| 10k | `10k-email-not-a-teacher.png` | Email: teacher rate not confirmed (to Elena Alvarez, Feb 20, 2027) | `emails.html` |
| 10l | `10l-email-tmea-set-up.png` | Email: TMEA June 1, payment set up (to Sam Ortiz, Jun 1, 2027) | `emails.html` |
| 10l | `10l-email-tmea-not-set-up.png` | Email: TMEA June 1, payment not set up (to Sam Ortiz, Jun 1, 2027) | `emails.html` |
| 10n | `10n-email-invoice.png` | Email: the invoice (Stripe sends it, with our name, logo, and words) (to Priya Natarajan, copy to Dana Whitfield, Jun 2, 2028 (after 01l, yearly)) | `emails.html` |
| 10o | `10o-email-invoice-overdue.png` | Email: invoice overdue, day-45 warning (to Dana Whitfield and Priya Natarajan, Jul 17, 2028) | `emails.html` |
| 10o | `10o-email-pass-invoice-registrations-stopped.png` | Email: pass invoice unpaid, new registrations stopped (to Dana Whitfield and Priya Natarajan, Sep 8, 2028) | `emails.html` |
| 11a | `11a-admin-account-monthly.png` | Admin account page: Package and payment, monthly (Owner, Mar 20, 2028, 1100 px) | `admin.html` |
| 11b | `11b-admin-change-free-period.png` | Admin: change free period on a monthly account before its first charge (Owner, Mar 4, 2027) | `admin.html` |
| 11b | `11b-admin-cancel-monthly.png` | Admin: cancel monthly payment (Owner, Mar 20, 2028) | `admin.html` |
| 11b | `11b-admin-yearly-downgrade.png` | Admin: yearly account to a smaller package (Owner, Oct 20, 2027 (Westfield on Event Command yearly)) | `admin.html` |
| 11b | `11b-admin-yearly-upgrade.png` | Admin: yearly account to a bigger package (Owner, Oct 20, 2027 (Westfield on Event Command yearly)) | `admin.html` |
| 11c | `11c-admin-payments-list.png` | Admin: payments list (Owner, Apr 2, 2028) | `admin.html` |
| 11d | `11d-admin-teacher-rates-to-check.png` | Admin: teacher rates to check (Owner, Feb 15, 2027) | `admin.html` |
| 11d | `11d-admin-tax-certificates-to-check.png` | Admin: tax certificates to check (Owner, Apr 2, 2027) | `admin.html` |
| 11e | `11e-admin-home.png` | Admin home: counts and the watch flag (Owner, Apr 16, 2028) | `admin.html` |
| 11f | `11f-admin-sign-up-offer.png` | Admin: sign-up offer settings (Owner) | `admin.html` |
| 11g | `11g-admin-unpaid-invoices.png` | Admin: unpaid invoices (Owner, Jul 17, 2028) | `admin.html` |
| 11g | `11g-admin-mark-paid-by-check.png` | Admin: mark paid by check (Owner, Jul 20, 2028 (Westfield's check arrived)) | `admin.html` |

## Couldn't draw as written, or two rules seemed to conflict

First listed 2026-12-15. All resolved: by the coordinator's fix round, and by owner decisions 21 to 23 for #8, #10,
and #11. #5 had no ruling and is drawn as described.

1. **Resolved: keep the order.** The Pay button comes after the yearly/monthly choice, the start choices, and the
   ZIP and tax lines (B11d, B11d+, B12), so it can't sit right under the choice. This is accepted. Measured from the
   top of the page at 390 px: 01a 1,213 px (round 1: about 1,750), 01b 1,335 px, 03a 1,311 px.
2. **Resolved: name the amount actually charged, tax included.** "this $135.31 counts toward it" (04b, 09h, 10e),
   "this month's $135.31 isn't refunded" (09k), "Cancel and get $135.31 back" (09j). Every total includes tax. 04b
   now subtracts the $135.31 already paid from the $1,082.50 year.
3. **Resolved: keep the 04f redraw.** B10a's example didn't add up ($253.33 is 4 months, not "May and June") and put
   a band contest under Event Command. 04f is Lincoln moving from Competition Command to Event Command: $1,000.00 in
   full, or $375.00 for May, June, and July after Spring Band Classic.
4. **Resolved: 03a's subtitle no longer says "Nothing is charged today"**, because of the "paid today" choice. Each
   choice says when it's charged. 03b (monthly, no pay-today choice) keeps the line.
5. **01c says Westfield is on Free**, but the school pilot includes everything through Jun 30, 2027, so the pass and
   Publish story (01c, 08a to 08c, 09o, 10j) is dated Mar 3, 2028, where Westfield is on Free. Drawn that way.
6. **Resolved: the window wording carries the year.** The fix asked for "Apr 3, 2027"; the drawn charge is Apr 1,
   2028, so it reads "Switch to yearly by Apr 3, 2028 at 11:59 PM Central Time…" (04b, 09h, 10e).
7. **Resolved: keep as drawn.** The renewal reminder is a month before the renewal date (Westfield: Jun 1, 2028).
8. **Resolved (owner decision 22): District Command dropped for now.** 01i is removed, and no screen shows District
   Command or an "Ask us" price.
9. **Resolved: keep as drawn.** Yearly "charged later" (01a's default, 01e, 03a) uses "Save card" and Stripe's
   save-the-card page, as monthly does.
10. **Resolved (owner decision 21): only our receipts.** Stripe sends none. Our package-on emails (10a) and monthly
    emails (10e) are the receipt, with the amount, tax, card, and dates. Screens say "We emailed your receipt"
    (05a, 05c, 05d, 05e, 07b).
11. **Resolved (owner decision 23): the payer gets the same start choices as the Account Host.** 05c (yearly) has
    the three choices, each with what it covers and its next renewal: charged Jul 1, 2027 with the payer's card
    saved, paid today, or a month they pick. 05c monthly has the two monthly choices. The pay-link form (05a) and
    email (10b) no longer promise one charge date.
12. **Resolved: keep as drawn.** "Hand it over" on the payer's monthly page (05h) asks Dana to send a pay link to
    someone else; Priya's card is charged until the new person pays.
13. **Resolved: tax is refunded in proportion with the amount.** Admin 11b shows $506.67 plus $41.80. The customer
    refund screens now show the tax line the same way: 04f (tax-exempt, $0.00), 09j ($125.00 plus $10.31), 09o pass
    ($150.00 plus $12.38), 09o yearly ($1,000.00 plus $82.50), and the 10i email.
14. **Resolved: keep as drawn.** The Co-host's "Ask Dana to renew" (09q) follows B6's pattern.

 the Account Host, can renew it."

Not drawn, outside the spec's list: Restart monthly's confirm step, Stripe's update-card page, the All receipts page,
the pricing page, and the band contest step bar's real step names (08a to 08c use Details, Bands, Schedule, and
Publish as placeholders). Dark, tablet, and desktop customer screens are left for the built-page sign-off, as asked.
