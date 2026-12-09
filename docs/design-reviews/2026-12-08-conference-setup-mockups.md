# Light check: parent-teacher conference setup on a phone (mock-ups)

2026-12-09. Scope (owner): a teacher can set up parent-teacher conferences on a phone, in the same step pattern as
volunteer events. Mock-ups: `docs/design-reviews/2026-12-08-conference-setup-mockups/` (commit d6cdab5a). Spec:
`docs/design-specs/2026-12-08-conference-setup.md`. Reviewers: the usability consultant and the Software Engineer, cold,
rated with docs/priority-rating.md. Both: fix first, then build. The step pattern carries over well; the risk is in
editing after families have booked.

## Next (7–9, or Harm 3)

| # | Finding | Who | H/R/M/B | Total |
|---|---------|-----|---------|-------|
| K1 | Three evenings can't be set up on Free ("One day" or paid "Every week"); found only after building | Consultant | 1/2/2/3 | 8 |
| K2 | The step bar and the bottom bar disagree on whether it's saved (23, 35, 40, 41, 24) | Consultant, Engineer | 3/2/3/1 | 9 |
| K3 | The waiting-room box doesn't say why it matters, so teachers check it to get past the error | Consultant | 3/2/2/2 | 9 |
| K4 | Booked families who no longer fit default to "I'll call them myself" (62) | Consultant | 2/1/3/1 | 7 |
| K5 | The email offer, the doesn't-fit panel, and the times summary aren't announced | Consultant | 2/1/2/2 | 7 |
| E1 | Co-hosts would see children's names; and since only the teacher can read bookings, a co-host's times change drops booked families with no question and no one told (`actions.ts:526`, already true today) | Engineer | 3/2/3/1 | 9 |
| E2 | "Email the N families" is new work: one email per family across siblings and shared emails, calendar invites updated | Engineer | 2/2/3/2 | 9 |
| E3 | Unchecking a way to meet someone booked erases their link with no warning | Engineer | 2/2/3/1 | 8 |
| E4 | Changing length or time between meetings after booking: everyone "doesn't fit", or meetings silently get longer | Engineer | 2/2/3/2 | 9 |
| E5 | Emails sent one by one while the teacher waits; a cut-off save leaves some untold | Engineer | 2/2/2/2 | 8 |
| E7 | "From Winter conferences" can offer a colleague's room on a shared account | Engineer | 2/2/2/1 | 7 |

## Later (4–6)

K6 auto-fix "https://" and spaces; K7 break drawer wording and labels; K8 and E10 the weekly preview in 30; K9 say you can
unpublish; K10 text over the phone budget (53, 10); E6 upcoming-only booked and family counts; E8 More options' three
saves behind one bar; E9 "tick" in a stored message (`actions.ts:332`).

Build note: published or booked events redirect to today's tabbed setup page; the live states need a Save changes mode on
each step page.
