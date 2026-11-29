# Design review: one Privacy page (mock-up)

| | |
|---|---|
| **What was reviewed** | A mock-up joining the Student data privacy page with the attorney's formal wording: each section's plain promise, then "The policy", plus notes for the attorney |
| **Stage** | Mock-ups before building |
| **Size** | Full panel: all seven roles and the consultant |
| **Date** | 2026-11-29 |
| **Not reviewed** | The redirect from the old address, the footer link, Terms of Service (none yet), the district packet |

Screenshots: `docs/design-reviews/2026-11-29-privacy-mockups/`. The attorney's wording itself isn't ours to rewrite;
questions about it are collected for the owner to take back.

## The consultant's verdict

Build after fixes. Plain promise first, formal wording under it, and exact deletion times already beat most privacy
pages. But this page has to be exactly true, and a few plain promises aren't. The one change that would help most: tuck
each section's formal wording behind an on-page "Read the formal policy for this section", closed by default, open in
print and when someone follows a link to that section.

## Blocks people (severity 3–4)

1. **A record about under-18 volunteers is kept forever, and the deletion list doesn't say so** (8 of 8). When someone
   confirms a parent's permission, the app keeps the volunteer's first name and last initial, the event, and the
   approver's name and email, and the database blocks deleting it, even when the account is closed. Owner decision, and
   a question for the attorney.
2. **"Signed up by a parent or guardian" isn't true** (7 of 8). A child aged 5 to 17 can sign themselves up and tick
   the guardian box; when they do, the form asks for a parent's email and cell phone. When an adult adds a child, the
   child's own email and phone are optional. Owner decision (wording now, or change the form for under-13s), and the
   COPPA question for the attorney.
3. **People aren't told how to see, change, or delete their details** (5 of 8). A short "Your choices" section: the
   link in the confirmation email, "Forget this device", and ask the organizer or email us.
4. **"Who can see it" leaves people out** (Software Engineer):
   - A Volunteer Lead or Co-host of any one event can see the organizer's whole volunteer history until 10 days after
     their event (the page says otherwise).
   - Hosts can send booking, registration, and volunteer emails to Volunteer Leads and up to five other addresses.
   - Our own staff can see accounts to give support.
5. **Feedback is kept forever and goes to GitHub** (Software Engineer), with optional screenshots that can show
   families' details. Neither is on the page.

Several of these lines are on the live Student data privacy page today.

## Should fix (severity 2)

Meetings and the website's request forms have no rows; IP address, cookie, Sentry, and duplicating lines need to say
what's true; directors' sign-in accounts are never deleted; more free-text boxes than two, and the band meal note isn't
cleared; the public "things to bring" board isn't mentioned; a plain promise about breaches and about telling people of
big changes; an exact "Last updated" date; "our own security review"; confirm encryption at rest; role names explained
with a short key and card lists; website names for kinds of event; a "Reviewing us for a school district?" line near the
top; the formal wording looks the same as the plain text in dark mode; grey plain intros; a cramped table on tablets;
the district button wraps on phones; a way back to the contents on a long page; the billing note to the attorney
corrected (invoices mean a billing contact); a short checklist for incidents, changes, and requests; count /privacy
in Site visits.

## Polish (severity 1)

Drop the numbers in "On this page"; "Most sections…" in the intro; bullets for "Students and children"; left-aligned
deletion times; no green check marks in At a glance; "None (headcounts only)"; "report-card grades or test scores";
small wording fixes.

## What's working well

The headline "Only what each event needs"; At a glance; "What we collect" by kind of event with students and adults
apart; exact deletion times; the sponsor promise; the district packet button; 44 px contents links; no sideways scroll;
the attorney notes are accurate and clear.

## For the attorney (collected)

The permanent approval record and (v) deletion; COPPA and children signing up themselves; whether formal wording may
sit behind an on-page "Read the formal policy"; parents' requests through the school or to us; who must be told of
material changes; "Subscriber-controlled Personal Data" undefined; "owns" versus processor; no-sale scope; "SaaS event
planning platform"; billing contacts; GitHub and outside email recipients as service providers; IP use in sign-in
records; website request forms from people who aren't Subscribers; breach notices to families.

## Limits

This is an AI review, not testing with real people, and not legal advice. Before publishing, have the attorney approve
the combined page, and have two or three parents and a district reviewer read it.
