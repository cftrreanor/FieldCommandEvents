# Meetings setup, phone first (2026-12-10)

**Scope (owner):** "Let's do Meetings next", then "Match conferences": Meetings move onto the same phone-first setup
steps as parent-teacher conferences (spec `docs/design-specs/2026-12-08-conference-setup.md`, decisions
`2026-12-09-conference-setup.md`): the step bar, Details, Meeting times, Where you'll meet, More options, Publish, and
the same step pages with Save once published (no tabs), with Meetings' own words, plus the Meetings event page and the
spacing standard (SP1). Same fields, rules, saves, and emails as today. Mock-ups and a review first.

## Owner decisions

| # | Question | Owner's answer |
|---|---|---|
| M1 | How far should the Meetings update go? | "Match conferences": as above (not spacing only) |
| M2 | The mock-up panel (docs/design-reviews/2026-12-10-meetings-setup-mockups.md) found that most of its fixes and two of its four owner questions are about setup parts Meetings shares with the built conferences. Fix them now for both, or keep Meetings a match? | "Keep it a match": Meetings match conferences as built. Fixed in this piece: words that say something untrue or contradict a decision, and the contact-email-before-publish bug (both kinds, since the code is shared); Meetings-only slips. The shared findings are filed as one issue for the owner to schedule ([issue 448](https://github.com/cftrreanor/FieldCommandEvents/issues/448)). Description stays in Event settings, as conferences (CB3). The designer's D4 (stacked card buttons for Meetings only) is dropped so the cards match; the squeeze goes in the shared issue |
| M3 | Consultant re-check of the round-2 fixes: three severity 3 left, each from today's behavior: a room or link change (people aren't emailed; the note is far from the box), someone booked mid-edit (no Reload button; reloading loses changes), and a contact email failing during Publish (nothing says it didn't publish) | "Small fixes, then build": the "not emailed" note goes right under the room or link box with "See the 4 people who booked" (Your meetings); a Reload button that says it loses your changes; "Not published yet" when the email fails. Then the mock-ups are approved and building starts, with the built-page check catching what's left. Emailing people about a new place stays issue 418. Owner, after seeing the mock-ups: "Looks good" |
| M4 | Differences between the build and the approved mock-ups (docs/design-reviews/2026-12-10-meetings-setup-built.md): Reload as a 44 px button; two Zoom lines back in "How to turn it on" (40-minute limit, "join before host"); In person saves right away, as conferences do; a video-only event no longer asked to "Check the room" and no duplicate "Saved" toast (both kinds); Meetings' Event settings get SP1; the place refusal names who can change it; "plan" stays in the database messages (issue 448) | "Yes please": accepted, push and open the pull request |

## How each panel finding is handled (M2)

- **Fixed in this piece** (shared panels get the corrected words too, so conferences change in words only):
  2 an unpublished event with bookings says it's unpublished (Event settings' own words); 3 a room or link change says
  people who booked aren't emailed and see it in their reminder (until issue 418); 4 the "don't fit" choice says plainly
  what each option does (2026-11-08 decision); 5 the waiting-room box says how to turn the waiting room on, rule kept;
  19 Publish waits for the contact email to save (a bug on built conferences today); 27 the video hint says only what's
  true; 28 today's "someone just booked" refusal is drawn; the server's "tick" for meetings becomes "check"; mock-up slips
  (text at 820, "localhost" links, "At least"/"Up to").
- **One shared issue** ([448](https://github.com/cftrreanor/FieldCommandEvents/issues/448), both kinds, Next): 1 one event page, 9 the squeezed pinned bar, 10 failed-save reasons, 11 the
  end-before-start messages, 12 and 14 and 15 step status ("Not yet", said once, the contact email's place), 13 package
  dead ends and "plan"/"package" (the designer's question 1), 17 break −/+, 18 Event settings on Publish, 20–25, 31, 33,
  36, 39, 40, the designer's D4, and naming Description on the Event settings row (6).
- **Already decided, kept:** the other B findings in the report.
- **New behavior, filed as issues:** 7 weekly "event day" (449), 27 who can read the video link (450), 28 booking while
  times are being edited (451), 29 weekly save in two writes (452), and video without a waiting room (from 5; 453). 32 is issue 421.
