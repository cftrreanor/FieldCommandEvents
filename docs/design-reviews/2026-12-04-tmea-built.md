# Design review: /tmea built pages (light check)

Reviewers: UX Content Manager, UX Designer, Software Engineer, UI Designer, and the independent consultant (the last two
finished after a usage-limit pause). Owner decision: fix all as recommended (docs/design-decisions/2026-12-04-tmea-page.md
rows 13 to 15). Each finding ends with what was done. Screenshots after the fixes: docs/design-reviews/2026-12-04-tmea-built/ (new: 22, a request resumed
after the tab was closed; 23, the form paused on the live site without bot-check keys).


## CONTENT
- F1 s2 Questions with no call/PDF: "Write to us at {email}, and a real person replies within a day." ("Or…" only after a call/PDF sentence)
  Fixed: "Write to us at…" with no call or PDF; "Or write…" only after one.
- F2 s2 "Fix the 5 answers marked above"
  Fixed: the summary moved to the top of the form and takes focus, so it says "Fix the 5 answers marked below".
- F3 s2 plan->package in touched screens: "Email us about a package"; reminder email "see your package or reply to this email", button "See your package"; "Your package doesn't include Volunteer Leads and Coordinators", "move to a package with more licenses", "Your {name} package includes {n} licenses"; admin filter "All packages"
  Fixed: "package" in the plan ask, team screens, reminder email, and team_add_reason. The accounts filter lists plan statuses, not packages, so it stays "All plans"; the package picker already says "All packages".
- F4 s3 August ended account: heading "Your package: Free" + note "Your Event Command free period ended …" (or "Your package: Free (Event Command ended)"); What's included lists Free; hide bottom "Want to keep Event Command after the free period…" when notice says it.
  Fixed with UX F2, UI U1, and C1: see UI U1.
- F5 s2 /pricing passKeeps: "A pass keeps your package's licenses: 2 on Free, so you and one helper." or "A pass doesn't add licenses."
  Fixed: "A pass keeps your package's licenses: 2 on Free, so you and one helper."
- F6 s2 freeKindsWords use full label: "…which includes parent-teacher conferences, one at a time, with 2 licenses"
  Fixed: full names ("parent-teacher conferences, one at a time").
- F7 s2 hero conditions shorten: "One account per school program. A real person replies within a day to set up your account. Nothing you publish is taken down, and you're never charged unless you choose a package." Free sentence moves to packages intro.
  Fixed: the shorter conditions; the Free sentence is in the packages intro.
- F8 s1 hero line final period "…never need an account."
  Fixed.
- F9 s1 "Already have an account? Ask anyway, and it's free through July 31, 2027 too." (from free_through)
  Fixed: the date comes from free_through.
- F10 s2 admin buttons "Give the offer" / "Don't give the offer"; status tags keep "Gives the offer"/"Doesn't get the offer"
  Fixed with C4 and U8: see C4.
- F11 s1: share "Send the offer to your director or booster club"; late sent add "We've emailed you a copy."; receipt subject "We received your TMEA 2027 request"; admin "checked"/"Choose at least one package"; offers subtitle "Claude adds each new offer. After that, you change everything here." (better: "We add each new offer for you. After that, you change everything here."); /pricing cancel "…and a real person replies within a day to cancel it."; /pricing hero add "spectators"; pipeline header "5 requests" when TMEA filter on.
  Fixed: all of them, with the better offers subtitle.

## UX DESIGNER
- F1 s3 offline queue lost if tab closes: offline note "Not sent yet. Keep this page open, and it sends when you're back online. Or tap Request your free account again when you have signal."; on load pending draft -> "Your request hasn't been sent yet. Check your answers and tap Request your free account." + auto-send if online; optionally pending draft in localStorage.
  Fixed: the offline note; a pending request is kept on the device (localStorage, the form's own fields only, no tokens) until it's sent or the person taps Start over; on return it says "Your request hasn't been sent yet. Check your answers and tap Request your free account." Back online, the form waits for a fresh bot-check pass, then sends. After a tab is closed and reopened it waits for the tap, because the form's own spam checks refuse a send nobody typed into.
- F2 s3 (= content F4) ended account: "Your package: Free (Event Command ended July 31, 2027)"; What's included/using from Free; footer "Want Event Command back? Write to us at [email], and a real person replies within a day."; remove duplicate line.
  Fixed with UI U1: see UI U1.
- F3 s2 two labels: "Already has an account" only when email on a team; "School has an account" on name match; check text "School has an account: Cedar Ridge High School Band. It may be the same program."
  Fixed: "Already has an account" only when the email is on a team; "School has an account: … It may be the same program." on a name match.
- F4 s2 when email on account's team: filled "Give Westlake High School Choir the offer"; sidebar outlined "Invite to a new account anyway" + note "They're already on Westlake High School Choir."; rename existing-account action "Move Westlake High School Choir to July 31, 2027".
  Fixed: filled "Give Westlake High School Choir the offer" with "Moves Westlake High School Choir to [package], free through July 31, 2027. A bigger package it already has stays."; outlined "Invite to a new account anyway" with "They're already on Westlake High School Choir."
- F5 s2 (dup) "marked above"
  Fixed with Content F2.
- F6 s2 "Start over" confirm inline "Clear every answer? Clear answers · Keep them" or Undo; spacing on phones.
  Fixed: "Clear every answer?" then "Clear answers" · "Keep them", spaced for phones.
- F7 s2 OWNER role options: add "Other school staff" or make role optional.
  Fixed (owner): "Other school staff" added as a third required choice, counted in the digest and the pipeline's role filter.
- F8 s2 phone request record: Host invitation + Stage right after Offer panel, or sticky "Invite as host".
  Fixed: on phones the host invitation and stage come right after the offer panel.
- F9 s1 (dup) stray "Or".
  Fixed: the date comes from free_through.
- F10 s1 (dup) "Email us about a package"; ended notice "Your TMEA 2027 free period ended July 31, 2027. You're on the Free package now: parent-teacher conferences, one at a time. Your published events stay live."
  Fixed: the plan ask and the ended notice, word for word, with full month dates.
- F11 s1 "You picked" only on phones; sent flag in tab -> "Request sent on [date]. Send another request"; header "5 TMEA 2027 requests".
  Fixed: phones only; "Request sent on [date]." with "Send another request"; "5 TMEA 2027 requests".

## ENGINEER
- 1 s2 late undecided requests labeled TMEA at invite: admin_invite_host condition `offer_decision = 'gives' or (offer_decision is null and in_time)` + test; co-host path too.
  Fixed: the campaign is carried only when the request gets the offer and the account starts free (comped); security test cases for a late undecided request and a trial. A co-host invitation never carries the campaign.
- 2 s3 admin_give_campaign_offer doesn't change package: apply picked package when account is Free/free_teacher or smaller; "Not sure yet" -> admin must choose; campaign_reminders_due skip Free/free_teacher.
  Fixed: the given package is applied when the account is on Free, Free Teacher, or a smaller package; "Not sure yet" makes the admin choose one; reminders skip Free and Free Teacher. Security test cases added.
- 3 s2 pilot banners (site-banners.ts hostMatches "pilot", "free_ending") hit TMEA accounts: exclude campaign accounts or add "Offer accounts" filter; fix comments.
  Fixed: the pilot and free-ending banners skip offer accounts; comments updated.
- 4 s3 if Turnstile keys missing, receipts can spam strangers: /tmea fails closed in production without keys; receipt greeting no name (or letters only); confirm keys set before Feb.
  Fixed: on the live site without bot-check keys, the form says "Requests are paused for a moment. Write to us at [email]." and the server refuses to send; the receipt has no name in it. Local copies still work without keys. The owner must set the keys before February.
- 5 s2 offline re-send fails bot check: wait for token before auto re-send (poll cf-turnstile-response w/ limit); don't reset Turnstile on offline-blocked submit.
  Fixed: the automatic re-send waits up to 15 seconds for a fresh bot-check pass, and the bot check resets only after a real send.
- 6 s2 digest can skip requests: same advisory lock in claim or digested_at per request; mark covered after successful send; hourly digest during convention (owner? vercel cron hourly).
  Fixed: each request is marked once a digest that includes it is sent (campaign_digested_at), under the same lock; a failed send leaves them for the next one. Hourly during the offer window when there are new requests, daily otherwise: a new request sends the digest at most hourly, and the daily job sends what's left (no hourly cron, which Vercel's free plan refuses). Security test cases added.
- 7 s2 duplicate within hour: update package, programs, role, phone, has-account (not in_time), or return stored package for confirmation.
  Fixed: a repeat within the hour updates package, programs, role, phone, and has-account (not in time). Security test case added.
- 8 s1/2 reusable: dynamic [offer] route + "Add a sign-up offer" admin, or note in PROJECT-CONTEXT that a new offer needs code.
  Fixed: PROJECT-CONTEXT notes that a new offer needs code.
- 9 s1: reject status 'none' unless Free/free_teacher; trial accounts: limit campaign to comped or include trialing in reminders/notices; clear campaign on pending invitation when decision changes to not; free-through extension keeps earlier requests on date shown (owner confirm — matches hint); receipt + digest in after(); loadAccountsForWarnings query later; QR link must use production address (s2).
  Fixed: 'none' is refused unless Free or Free Teacher; the campaign goes only to comped accounts; deciding "No offer" clears it from a waiting invitation; receipt, digest, and count run after the response; the accounts query runs only when there are offer requests; the QR is built from the live address. The later free-through date keeps earlier requests on the date they were shown (owner to confirm).

## UI DESIGNER
- U1 s3 (= content F4/UX F2) ended account: heading "Your package: Free", Free list ("Parent-teacher conferences, one at a time", "2 licenses"), usage "Licenses: 1 of 2", footer "Want Event Command back? Write to us at {email}, and a real person replies within a day."
  Fixed: heading "Your package: Free", a quiet note "Your TMEA 2027 free period for Event Command ended July 31, 2027.", What's included and licenses from Free's data, that footer, no duplicate line, no red or amber.
- U2 s2 remove countdown "20 days left" from account callout; keep "From the TMEA 2027 offer".
  Fixed.
- U3 s2 error summary: move to top of form and focus it (or "marked above").
  Fixed with Content F2.
- U4 s2 one shared package card for /tmea and /pricing: price, then kinds-of-event icon row, then "Best for".
  Fixed: one shared card top (src/components/package-card-top.tsx).
- U5 s2 admin accounts badge "TMEA 2027 (free)" instead of "Pilot (free)" for campaign accounts.
  Fixed, on the accounts list and the account page.
- U6 s2 (dup) "Email us about a package".
  Fixed with Content F3.
- U7 s2 "See them in the pipeline" link: standard brand underlined link (not decoration-border).
  Fixed.
- U8 s2 offer decision selected state: segmented control with aria-pressed, or badge "Gets the offer"/"No offer".
  Fixed with C4: see C4.
- U9 s1 PDF button label "Download the booster club overview" + small line "PDF, 1 page, 284 KB" (size from data) so heights match.
  Fixed.
- U10 s1 admin tables at 390: stack rows as cards below 640px; admin nav wraps or scrolls with edge fade.
  Fixed: the accounts and offers tables stack below 640px with labels; the admin nav wraps.
- U11 s1 pipeline cards: program + package as one line of quiet text; only warnings as badges.
  Fixed.
- U12 s1 aria-invalid focus ring tinted danger.
  Fixed with C2.
- U13 s1 sent page: email on its own bold line, then "If you don't see it, check your spam folder".
  Fixed.
- U14 s1 full month dates on dashboard notice ("December 24, 2026").
  Fixed, in the notice and the event-type picker.
- U15 s0-1 invite panel: move "Free through" above account details.
  Fixed: Package, Free period, and Free through come first.

## CONSULTANT
- C1 s3 (dup) ended account page; footer "Want Event Command back? Write to us at [email], and a real person replies within a day."
  Fixed with UI U1.
- C2 s2 focus ring contrast 1.6:1 (focus:ring-brand/25 in src/components/ui.tsx): make 2px brand ring with offset, >=3:1, site-wide incl. invalid inputs.
  Fixed: a solid 2px brand ring with an offset in the shared input style and the admin inputs; invalid fields use the danger color for the border and ring.
- C3 s2 (dup) error summary at top / "above".
  Fixed with Content F2.
- C4 s2 (dup) admin verbs "Give the offer"/"Don't give the offer"; status line "Not decided yet. It gives the offer unless you change it."; chosen shown as checked "Gives the offer ✓ · Change".
  Fixed (owner's pick): buttons "Give the offer" / "Don't give the offer", that status line, and once chosen a badge ("Gets the offer" / "No offer") with "Change".
- C5 s1 pipeline subtitle "Cards move on their own when you invite a host, when they set up their account, and when they publish their first event"; "5 pilot requests" -> match filter; offers list "Each offer is added for you; after that, change everything here".
  Fixed, with the offers subtitle from Content F11.
- C6 s1 (dup) plan->package.
  Fixed with Content F3.
- C7 s2 (dup) QR from production address always; on non-production show "This is a test copy; download the QR code from the live site."
  Fixed.
- C8 s1 (dup) hero fine print shortened.
  Fixed with Content F7.
