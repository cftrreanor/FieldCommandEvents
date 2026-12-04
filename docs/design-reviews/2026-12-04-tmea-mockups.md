# Design review: the /tmea page for TMEA 2027 (mock-ups, checked against the brief)

| | |
|---|---|
| **What was reviewed** | /tmea during the offer, with nothing set, before the convention, and after the offer; the request form, sent, and late reply; admin campaign settings, pipeline, request record, and invite panel; an account's package screen; /pricing reworded |
| **Stage** | Mock-ups, checked against `docs/design-briefs/2026-12-04-tmea-page.md` |
| **Size** | Full panel: all seven roles and the consultant |
| **Date** | 2026-12-04 |
| **Not reviewed** | The June 1 reminder email, the drawing's prize and rules, Stripe checkout |

Screenshots: `docs/design-reviews/2026-12-04-tmea-mockups/`.

## The consultant's verdict

Build after fixes. The main path (scan, read the offer, tap one button, fill a short form, get an honest "here's what happens
next") is right for a two-minute booth chat; optional parts vanish cleanly, and admin is thoughtful. The one change that
would help most: design the request form for convention Wi-Fi (errors, sending, "No connection right now, your request is
saved and will send when you're back online") with a "Not sure yet: help me choose" package option.

## Blocks people (severity 3)

1. **Links to /pricing lead to "page not found" while it's hidden** (8 of 8): "Prices", "Compare every package", and after
   the offer "Get started" and "Ask about". Owner decision.
2. **"Free package" is never explained** (6 of 8). Free covers parent-teacher conferences only, and the free period ends
   July 31, right before marching season. Say what Free includes, from the package data.
3. **The confirmation promises the offer to people who may not qualify** (Content, PO): "it counts", "we set up your
   account". Reword to "in time for the offer" and "If the offer applies…".
4. **Admin's "you decide" has no actions** (UX, PO): add "Gives the offer / Doesn't get the offer", "Add as a co-host on
   [account]", and ready-made notes; the invite panel must allow Free.
5. **The request form has no error, sending, or offline states** (PO, consultant).
6. **"Nothing renews or charges on its own" and "team spots" remain across the site and app** (Content, PO): about ten
   and about 48 places; decisions 3 and 4 say to change them everywhere.
7. **Monthly payment has nothing behind it yet** (Engineer, PM, Marketing). Owner decision.
8. **The "Offer starts" date contradicts the page** (consultant, PO, Engineer, PM). Owner decision.
9. **"A real person sets up your account within a day" at booth volume** (Marketing, PM, Engineer). Owner decision.
10. **Competition Command can't be given from the invite panel today** (Marketing). The build adds it.
11. **The drawing can't keep its deletion promise without a drawing date** (Engineer, UX, PO). Required before switching on.

## Should fix (severity 2), in short

A receipt email right away; program and role as separate questions; a defined same-school rule (cleaned names, booster
clubs match every program, same email merges); people with an account get a path ("Already have an account?"); "Not sure
yet" package; "Packages in the offer" checkboxes in admin; the promised date saved with each request and never moved
earlier; February 14–20 and before-start states; the end of the free period designed (July 15, August 1) with TMEA words,
not "free pilot", and no red; title, description, share image (no dates in the share image), receipt, welcome, and "not part
of the offer" emails written; QR link and booth-scan counts in admin; previews for each date state; a drawing date field;
the hero line that says "no account needed" next to "Request your free account"; "Enter our drawing"; dark-mode closing
band; the drawing note as an info panel; wrapping tags; a filled deep-blue send button on white; the TMEA form's own limit
and a digest email; drafts kept only while the tab is open; the teacher rate kept on /pricing; h1 on the sent pages.

## What's working well

The offer and one button on the first phone screen; hidden parts vanish; every price and saving worked out from data; the
honest numbered confirmation; the calm late reply; the two forms told apart; "What the page shows" in admin; the page stays
useful after the offer.

## Limits

This is an AI review, not testing with real people. Before the convention, have two or three directors and booster leads
try the page on a phone.
