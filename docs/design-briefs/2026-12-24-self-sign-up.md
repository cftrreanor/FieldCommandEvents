# Brief: self sign-up with a pilot of any package (2026-12-24)

**Scope in one line:** people create their own account, start on the package they choose right away, and land in their
first event, while the owner follows up personally.

Status: design approved (owner, 2026-12-29); built. Part 1 (live) is signing up, the first event, the on/off switch, and the
Pipeline. Part 2 is the Account page's package screens, password guidelines, and passkeys. Setting up payment waits for
the payment round.

## The owner's request
1. **Sign-up page.** Name, email, school or program, role, package, and password; the request form's bot check and
   per-email limits. The email is confirmed before the account opens. No payment details at sign-up. Arriving from
   /tmea, a package card's "Choose", or a prize page link fills in what we know, leaving only the password.
2. **Pilot.** A paid package starts a pilot right away, with no time limit shown. The package screen shows "Pilot" and
   "Set up payment": pay by card (only once Stripe is connected), a PDF quote with our W-9, or send it to the booster
   club (quote and pay link). Free: one free volunteer event per account, ever, up to 2 days in a row. No approval
   step; admin shows "Already has an account" and "Possible same school".
3. **Follow-up.** Day 30: "Ready for follow-up" in admin and on the Pipeline card, with events created, volunteers
   signed up, and last sign-in. Actions: "Followed up", "Extend pilot", "PO pending", "Move to Free", each logged with
   who and why. Day 60 with no payment, PO pending, or extension: move to Free, keep everything, and email what changed
   and how to come back. Both day counts are set in admin.
4. **Privacy.** A new account on any package sees only its own events, volunteers, registrations, and settings.
5. **First event.** Straight there after confirming; about 3 minutes on a phone; the package's setup guide one tap away.
6. **Pipeline and drawing.** A card at "Set up" (matched by email) with the package, pilot start, and "TMEA 2027" or
   "Website". "Active" when payment or a PO is recorded. A TMEA sign-up's first event adds 3 drawing entries. One daily
   summary email to the owner: new sign-ups, accounts ready for follow-up, flagged accounts.
7. **/tmea.** "Pilot any package today" and "No card needed. Set up your first event before you leave the convention"
   replace the July 31 offer in the hero, form, confirmation, emails, and share image together.

Database changes come as SQL files the owner runs in Supabase, listed in the setup guide.

## The owner's answers (2026-12-24)

| # | Question | Answer |
|---|---|---|
| 1 | Paying later | Keep the approved Stripe pattern (B11d in the Stripe decisions, PR 514): an optional "save a card now" step, nothing charged that day |
| 2 | First charge for a TMEA pilot that saves a card | **August 1, 2027** |
| 3 | A warning email before the move to Free | **No**, no automated warning emails |
| 4 | Free on /tmea | **Not offered there**: people choose one of the offer's packages |
| 5 | Prize page | The owner has a separate prompt. Claude recommended building it first |
| 6 | First event | **Nothing pre-loaded** (drops the "Fall Contest Weekend" starter) |

## The owner's answers on the mock-ups (2026-12-28)
- The Account page has one quiet line saying a pilot can end and moves to Free. Still no warning emails.
- People can switch packages themselves during a pilot; the pilot's start date stays the same.
- The website's sign-up page shows package prices, even while the pricing page is off.
- Email is verified before the first event. The screen is "Verify your email address" and says why we ask.
- Every sign-up form says "You won't be charged during your pilot", with no payment details needed.
- Password rules stay as they are (no required uppercase, number, or symbol). The guidelines show as a list on the
  sign-up forms and the Account page, with a check or an X as people type.
- Passkeys are part of this work (issue 547): offered on the sign-up form in place of a password and set up right after
  the email is verified, offered after the first event to people who chose a password, and managed on the Account page.
  The sign-up form starts with the password, with "Use a passkey instead" beside it.
  On Sign in, the passkey is the main button, the email link is second, and the password is a text link.
- Supabase calls passkeys experimental: build them last, behind their own off switch.

## The owner's answers after the review panel (2026-12-29)
Review: docs/design-reviews/2026-12-28-self-sign-up-mockups.md. These replace anything above that differs.
- **No 60-day limit.** Schools are free through June 30, 2027, and the forms and Account page say so. The day-60 move to
  Free is dropped. Parent-teacher conferences stay always free for teachers.
- Everything in the package works during the pilot, and nothing published in it uses up a Free limit.
- Email people when their password or passkey changes.
- Don't lean on "Free". The website form has no Free card, only a line for conferences. Packages, prices, and what's
  included come from the admin's Packages page, which the owner has updated: the drawn ones are samples.
- Yes to: the passkey screens for another device and a failed setup, the folding package list, "Someone else" on TMEA.
- TMEA page and prize page sign-ups are free through July 31, 2027. Schools from the website: June 30, 2027.
- Groups that aren't schools: February 1, 2027 (moved from January 1), while the owner sets up Stripe.
- Someone who already signs in as a volunteer or co-host, with no account of their own, gets an email that lets them
  finish opening one with their saved answers. A password typed on the form is never used for them.
- Supabase's "Confirm email" is on (owner's screenshot). The four paid packages match the drawn ones.
- After a pilot, an account moves to "Free Account" (code `free`): one volunteer event published at a time,
  1 license, no meetings, no conferences, no volunteer tracking, no Leads or Coordinators. This replaces "one volunteer event ever, up to 2 days in a row". The app's
  one-at-a-time limit already does this. Test accounts are on a hidden "Internal Testing" package.
- From February 2, 2027, groups that aren't schools send a request, as today, until Stripe is ready (owner, 2026-12-29).

## Claude's assumptions, told to the owner and open to change
- Accounts a week from moving to Free show in the owner's daily summary. The moved-to-Free email stays, as requested.
- "We'll email you before your free period ends" comes down for new sign-ups; existing accounts keep their reminder.
- Accounts and requests that already have a date (June 30 or July 31, 2027) keep it.
- Free's one volunteer event is on top of parent-teacher conferences, and counts once published.
- The August 1 date shows only on the payment step.
- A fifth action, "Record payment or PO", moves a card to Active (publishing an event does that today).
- An admin switch keeps self sign-up hidden until it's ready.
- "Other school staff" get no drawing entries (2026-12-04-tmea-page #5).

## Order
Prize page; sign-up; follow-up tools; Stripe parts 1 and 2 (PR 514 conflicts with main, and its update shares the
number 20270308000000 with trust signals); quotes, booster club, and the /tmea switch. The convention is February
11–13, 2027. If time is tight, the follow-up tools can finish just after it.

## Privacy findings to build on
- Checked on a throwaway database, a new account on Free, Volunteer Command, Event Command, or Competition Command saw
  no other account's drafts, volunteers, or band registrations. Many tables were empty in that check, family
  registrations included: add permanent cases to supabase/tests/security_test.sql.
- Published events' public details are readable, and can be listed, by anyone. True before this work.
- People read their own volunteer record by matching email (`current_email()`), so an account must never open on an
  unconfirmed email. A confirmation link opened on another device asks for the password too, so nobody can set a
  password on someone else's address. Supabase's confirm-email setting is on (owner, 2026-12-29).
- Accounts are created only by our server, so calling Supabase directly can't skip the bot check.

## Still needed from the owner
The prize page prompt, and the W-9 as a PDF (uploaded in admin, never in chat).
