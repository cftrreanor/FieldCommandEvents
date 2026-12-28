# Design review: self sign-up mock-ups

| | |
|---|---|
| **What was reviewed** | 34 mock-ups: sign-up, verifying the email, first event, passkeys, packages, two admin pages |
| **Stage** | Mock-ups before building |
| **Size** | Mock-up panel (UX, UI, Content, Engineer, consultant) |
| **Date** | 2026-12-28 |
| **Not reviewed** | How payment works, follow-up tools, /tmea, dark mode, tablet and desktop, setup after step 1 |

## The consultant's verdict
**Build after fixes.** The route from form to email to first event is sound, and its recovery screens are better than
most. The weak spots are honesty about limits and one missing path. Mostly wording plus one new screen, not a rethink.
The one change that would help most: state the 60 days and what happens next.

## Blocks people (severity 3–4)

1. **The pilot's length is never stated** · 3 · 4 of 5. Form green box, 28. The owner's request was "no time limit
   shown". New fact from the code: src/lib/pilot.ts and the home page promise schools "free through June 30, 2027", so a
   website sign-up in January would be moved to Free before a date we published. **Decision: owner**
2. **Free doesn't say "one ever", and its limits show only at Publish** · 3 · 4 of 5. 01, 29, 31, 32. Fix: "One
   volunteer event in total"; say the limits when a Free account starts an event and picks dates. **Decision:**
3. **A passkey person who opens the email on another device has no screen** · 3 · 3 of 5. 16, 17. The same phone can also
   count as "another" (a mail app's own browser). Fix: a passkey version with a button, and words that are true on one
   phone. **Decision:**
4. **"Already has an account" catches volunteers and co-hosts** · 3 · Engineer. 12, 15. They have a sign-in but no hosting
   account, and would be told nothing changed. Fix: their email finishes setup with the answers they gave. **Decision:**
5. **The website form is long** · 3 (UI), 2 (consultant) · 2 of 5. 01: the button is about 1,600 px down. Fix: fold the
   packages to one line after a pick, as 08 does. **Decision:**

### For the build (nobody sees these)
- **A typed password must not work until the email is proven, by any route** · 4 · Engineer. Keep sign-ups in our own
  waiting list and create the login only after proof. The live "Confirm email" setting has to be on; not checked.
- **School mail filters open links by themselves** · 3 · Engineer. Opening the link alone must change nothing.
- **Strangers could send email from our name** · 3 · Engineer. No sign-ups if the bot check's keys are missing, limits by
  email address first (a convention hall shares one connection), a cap on invitations from new accounts, and the on
  switch enforced in the database.
- **"One free event ever" needs a permanent record** · 3 · Engineer. Deleting the event or changing its dates must not
  give it back, and the 2-day limit is checked on date changes too.

## Should fix (severity 2)
- Setup guide: "Your draft saves as you type" is untrue until a name and date are added (05); it covers only volunteer
  events; "about 3 minutes" means to start (UX, Content, consultant).
- TMEA role list has no "Someone else" (4 of 5).
- "Start over" answers both "I forgot" and "I didn't ask for this" (UX, Content).
- 19: say a saved draft earns the entries (UX, Content).
- "Why do we need this?" sits under the password but explains email, role, and school (Content, consultant).
- "Licenses" and "passkey" aren't explained where people choose (Content, consultant).
- 02, 13: the countdown button looks ready; nothing to do if a school filter blocks the email; "Change my email" isn't
  drawn (UI, UX).
- 04, 19: the setup guide outranks the event choices (UI).
- 10: one password problem is shown five ways; the role error has no red outline (UI, Content).
- 21: the switch link moves, and a summary looks like a selected choice (UI).
- 22, 23: no "it didn't work" screen for setting up a passkey (Engineer).
- 24, 25: nobody is told when a password or passkey changes (Engineer). **Decision: owner (a new email)**

## Polish (severity 1)
- 32: button order doesn't match the message. 26, 27: the card isn't aligned to the top. 33: "Declined" text is too faint
  (4.17:1). Text links need 44 px tap areas.

## What's working well
- The prize route reuses known details, and a picked package folds to one line.
- A lost connection keeps every answer. Expired, used, and wrong-password screens have one clear next step.
- 02 looks the same whether or not the email has an account.

## Dropped as already decided
Free missing from the TMEA and prize routes; the passkey-first order on Sign in.

## By role
Findings raised, severity 3 or higher first: UX 3 (10), UI 1 (10), Content 2 (10), Engineer 7 (9), consultant 3 (10).

## Limits
This is an AI review, not testing with real people. Have two or three real people sign up on their own phones before
launch. Nothing was run, and the live Supabase settings weren't checked.
