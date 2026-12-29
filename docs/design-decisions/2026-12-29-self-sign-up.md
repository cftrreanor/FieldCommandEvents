# Decisions: self sign-up, Part 1 (2026-12-29)

People create their own account, verify their email, and land in their first event. The brief holds the whole feature
and its plan: `docs/design-briefs/2026-12-24-self-sign-up.md`. The owner approved the design on 2026-12-29 ("All
approved") after one panel round (`docs/design-reviews/2026-12-28-self-sign-up-mockups.md`).

| # | Question | Decision |
|---|---|---|
| SU1 | Free dates | Schools, PTOs, and booster clubs through June 30, 2027; TMEA sign-ups through July 31, 2027; everyone else, and Schedule Command on its own, through February 1, 2027 |
| SU2 | After February 1 for groups that aren't schools | They send a request, as today, until Stripe is ready |
| SU3 | Password or passkey first | Password first at sign-up; "Use a passkey instead" waits for Part 2 |
| SU4 | Password rules | Today's rules, shown as guidelines under the strength bar |
| SU5 | No charge | "You won't be charged during your pilot", with no payment details, on every sign-up |
| SU6 | Going live | Off until the owner turns it on in Admin, Self sign-up |

## Built differently from the mock-ups

| Where | Built | Why |
|---|---|---|
| "You won't be charged" box | The date changes with the role and package | The dates differ (SU1) |
| Form, from February 2 | "Send us a request instead" for groups SU2 names | SU2 |
| Emailed link, another device | Asks for the password they chose; "Choose a new password" if they've forgotten it | Nobody can open an account on someone else's email |
| Emailed link, someone who already signs in | Opens by itself in the browser that signed up; a "Finish opening my account" button anywhere else | Same reason |
| Verify your email address | A box to correct the email, 3 times, with the bot check | A mistyped email would be a dead end |
| Broken link | A "This link doesn't work" screen | Old emails |
| TMEA and prize page buttons | "Create your free account" while sign-up is on | |
| Website buttons | Still "Join the pilot" | Not part of the approved boards |
| Sign in page | Only gains "New here? Create an account" | The new layout comes with passkeys |

## Code check (Engineer, 2026-12-29)

No way to take over an account in the sign-up code. Fixed: a password typed before an email is proven stops working once
it is, site-wide; the off switch stops new links too; the bot check and a limit on corrected emails; no web addresses in
our emails' greeting; co-hosts can reach the form; and a closed account no longer comes up first.
