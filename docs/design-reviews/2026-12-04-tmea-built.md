# Design review: /tmea built pages (light check, in progress)

Reviewers so far: UX Content Manager, UX Designer, Software Engineer. UI Designer and the consultant stopped early (usage limit) and resume later. Findings to fix, with exact words:


## CONTENT
- F1 s2 Questions with no call/PDF: "Write to us at {email}, and a real person replies within a day." ("Or…" only after a call/PDF sentence)
- F2 s2 "Fix the 5 answers marked above"
- F3 s2 plan->package in touched screens: "Email us about a package"; reminder email "see your package or reply to this email", button "See your package"; "Your package doesn't include Volunteer Leads and Coordinators", "move to a package with more licenses", "Your {name} package includes {n} licenses"; admin filter "All packages"
- F4 s3 August ended account: heading "Your package: Free" + note "Your Event Command free period ended …" (or "Your package: Free (Event Command ended)"); What's included lists Free; hide bottom "Want to keep Event Command after the free period…" when notice says it.
- F5 s2 /pricing passKeeps: "A pass keeps your package's licenses: 2 on Free, so you and one helper." or "A pass doesn't add licenses."
- F6 s2 freeKindsWords use full label: "…which includes parent-teacher conferences, one at a time, with 2 licenses"
- F7 s2 hero conditions shorten: "One account per school program. A real person replies within a day to set up your account. Nothing you publish is taken down, and you're never charged unless you choose a package." Free sentence moves to packages intro.
- F8 s1 hero line final period "…never need an account."
- F9 s1 "Already have an account? Ask anyway, and it's free through July 31, 2027 too." (from free_through)
- F10 s2 admin buttons "Give the offer" / "Don't give the offer"; status tags keep "Gives the offer"/"Doesn't get the offer"
- F11 s1: share "Send the offer to your director or booster club"; late sent add "We've emailed you a copy."; receipt subject "We received your TMEA 2027 request"; admin "checked"/"Choose at least one package"; offers subtitle "Claude adds each new offer. After that, you change everything here." (better: "We add each new offer for you. After that, you change everything here."); /pricing cancel "…and a real person replies within a day to cancel it."; /pricing hero add "spectators"; pipeline header "5 requests" when TMEA filter on.

## UX DESIGNER
- F1 s3 offline queue lost if tab closes: offline note "Not sent yet. Keep this page open, and it sends when you're back online. Or tap Request your free account again when you have signal."; on load pending draft -> "Your request hasn't been sent yet. Check your answers and tap Request your free account." + auto-send if online; optionally pending draft in localStorage.
- F2 s3 (= content F4) ended account: "Your package: Free (Event Command ended July 31, 2027)"; What's included/using from Free; footer "Want Event Command back? Write to us at [email], and a real person replies within a day."; remove duplicate line.
- F3 s2 two labels: "Already has an account" only when email on a team; "School has an account" on name match; check text "School has an account: Cedar Ridge High School Band. It may be the same program."
- F4 s2 when email on account's team: filled "Give Westlake High School Choir the offer"; sidebar outlined "Invite to a new account anyway" + note "They're already on Westlake High School Choir."; rename existing-account action "Move Westlake High School Choir to July 31, 2027".
- F5 s2 (dup) "marked above"
- F6 s2 "Start over" confirm inline "Clear every answer? Clear answers · Keep them" or Undo; spacing on phones.
- F7 s2 OWNER role options: add "Other school staff" or make role optional.
- F8 s2 phone request record: Host invitation + Stage right after Offer panel, or sticky "Invite as host".
- F9 s1 (dup) stray "Or".
- F10 s1 (dup) "Email us about a package"; ended notice "Your TMEA 2027 free period ended July 31, 2027. You're on the Free package now: parent-teacher conferences, one at a time. Your published events stay live."
- F11 s1 "You picked" only on phones; sent flag in tab -> "Request sent on [date]. Send another request"; header "5 TMEA 2027 requests".

## ENGINEER
- 1 s2 late undecided requests labeled TMEA at invite: admin_invite_host condition `offer_decision = 'gives' or (offer_decision is null and in_time)` + test; co-host path too.
- 2 s3 admin_give_campaign_offer doesn't change package: apply picked package when account is Free/free_teacher or smaller; "Not sure yet" -> admin must choose; campaign_reminders_due skip Free/free_teacher.
- 3 s2 pilot banners (site-banners.ts hostMatches "pilot", "free_ending") hit TMEA accounts: exclude campaign accounts or add "Offer accounts" filter; fix comments.
- 4 s3 if Turnstile keys missing, receipts can spam strangers: /tmea fails closed in production without keys; receipt greeting no name (or letters only); confirm keys set before Feb.
- 5 s2 offline re-send fails bot check: wait for token before auto re-send (poll cf-turnstile-response w/ limit); don't reset Turnstile on offline-blocked submit.
- 6 s2 digest can skip requests: same advisory lock in claim or digested_at per request; mark covered after successful send; hourly digest during convention (owner? vercel cron hourly).
- 7 s2 duplicate within hour: update package, programs, role, phone, has-account (not in_time), or return stored package for confirmation.
- 8 s1/2 reusable: dynamic [offer] route + "Add a sign-up offer" admin, or note in PROJECT-CONTEXT that a new offer needs code.
- 9 s1: reject status 'none' unless Free/free_teacher; trial accounts: limit campaign to comped or include trialing in reminders/notices; clear campaign on pending invitation when decision changes to not; free-through extension keeps earlier requests on date shown (owner confirm — matches hint); receipt + digest in after(); loadAccountsForWarnings query later; QR link must use production address (s2).
