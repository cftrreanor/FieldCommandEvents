# Design review: "How we handle your info", by event

| | |
|---|---|
| **What was reviewed** | Mock-ups: the event view for a class party sign-up (Main) and a school visit (SchoolVisit), and the full page by task (FullPage) |
| **Stage** | Mock-ups before building |
| **Size** | Mock-up panel: UX, UI, Content, Engineer, consultant |
| **Date** | 2026-12-18 |
| **Not reviewed** | The pop-up and opened states (not mocked yet), tablet and desktop, dark mode, the formal privacy policy |

Canvas: https://claude.ai/artifact/SeUB8r5vhT36N2oq7a69GB. Scope: people see only what applies to them, from the
event's real rules; with no event, the full page by task.

## The consultant's verdict

Build after fixes. Answering four questions with the event's own names and dates is the right shape, and the full
page grouped by task reads well. The trust risk is any line the app doesn't make true: "right away if you cancel" for
volunteers, a bold delete date next to a 2-year record, and "No account" for people who do sign in. The change that
helps most: make every answer match what the code does, starting with the volunteer cancel.

## Blocks people (severity 3)

### 1. The pop-up over a sign-up form isn't designed, and "Back to…" could lose the form · found by 5 of 5
- **Where:** Main and SchoolVisit, the app header and the "Back to Room 12 Valentine's Party" link.
- **What happens:** from a sign-up form the page opens in the shared window. The mock-ups show a full page with a Back
  link that leaves the form.
- **Who it hurts:** the volunteer parent and the grandparent, mid-form on a phone.
- **Standard:** principle 3 (never lose what someone typed), principle 6, decided: shared window.
- **Priority:** Harm 3, Reach 3, Mistakes 2, Blocking 2 = 10, Now.
- **Suggested fix:** mock the bottom drawer: sticky title, a 44 px Close, Esc, tap outside, and Back close it; no app
  header or Back link inside. Keep "Back to…" only on the page reached from emails.
- **Decision:** Take the advice (owner, 2026-12-18).

### 2. "Right away if you cancel" isn't true for volunteers · 3 of 5
- **Where:** Main and FullPage, "When it's deleted".
- **What happens:** the cancel functions delete only the shift or item; the person's name, email, and phone stay until
  the 10-day clean-up. Deleting the row also has traps: someone who signed up others (their sign-ups go with it), the
  organizer's daily summary (reads the name), the sent-email log, and permission records for under-18s, which are
  kept on purpose.
- **Who it hurts:** volunteers, who are told something false.
- **Standard:** principle 4.
- **Priority:** Harm 3, Reach 3, Mistakes 2, Blocking 1 = 9, Next (Harm 3: in this piece).
- **Suggested fix:** build the cancel change (already decided, owner 2026-12-18), keeping the row while the person
  still has others signed up, reading the name for the summary first, and clearing the email log after the cancel
  email. Say "If you signed up others, your details stay while they're signed up" and keep the under-18 record line.
- **Decision:** Take the advice (owner chose "Change volunteers first", 2026-12-18).

### 3. A bold delete date next to a 2-year record · 4 of 5
- **Where:** Main, "When it's deleted".
- **What happens:** "February 23, 2027" in bold, then "Oak Hill PTO keeps your name, email, and shift count for 2
  years". The record is really 2 years after the person's last event with the group, only for adults who signed up
  while history was on, and holds check-ins and event names, not just a count.
- **Who it hurts:** volunteers who skim.
- **Standard:** principle 4, answer first.
- **Priority:** Harm 2, Reach 2, Mistakes 3, Blocking 1 = 8, Next (small, in this piece).
- **Suggested fix:** say which details go on which date, in plain words ("how many times you've helped"), and say that
  cancelling everything removes the record too.
- **Decision:** Take the advice (owner, 2026-12-18).

### 4. Two email queues are never cleaned up · 1 of 5 (Engineer)
- **Where:** the waiting sign-up change notices (volunteers) and room schedules (directors).
- **What happens:** they hold names and email addresses until the whole event is deleted, so the promised dates
  aren't fully true.
- **Who it hurts:** volunteers and directors.
- **Standard:** principle 4, DATA-PRIVACY.md.
- **Priority:** Harm 3, Reach 2, Mistakes 3, Blocking 1 = 9, Next (Harm 3: in this piece).
- **Suggested fix:** delete them with the rest of the person's details, with security tests.
- **Decision:** Take the advice, fix now (owner, 2026-12-18).

### 5. "Who sees it" leaves people out · 2 of 5
- **Where:** Main, "Who sees it".
- **What happens:** Volunteer Leads see phone and email any time; Coordinators see email too; the daily summary can go
  to up to 5 other addresses the organizer adds; groups with history let other events' Co-hosts and Volunteer Leads
  see it. "Helpers running your job" and "Volunteer Leads" name the same people two ways.
- **Who it hurts:** volunteers.
- **Standard:** principle 4, principle 5.
- **Priority:** Harm 2, Reach 3, Mistakes 3, Blocking 1 = 9, Next (wording, in this piece).
- **Suggested fix:** name each group once, in the same words on both views.
- **Decision:** Take the advice (owner, 2026-12-18).

### 6. School visit cancel has two exceptions · 2 of 5
- **Where:** SchoolVisit, "When it's deleted" and "Who sees it".
- **What happens:** once an adult has been sent to the front office, the parent can't cancel online. Adults already in
  a downloaded list are named to the school so it can remove them. "The school may also copy them" is unclear.
- **Who it hurts:** parents and grandparents, and the front office.
- **Standard:** principle 4, principle 10.
- **Priority:** Harm 3, Reach 2, Mistakes 2, Blocking 2 = 9, Next (wording, in this piece).
- **Suggested fix:** "The school may copy your names, phones, and emails into its own visitor system, and keeps that
  copy under its own rules." Add the front-office exception.
- **Decision:** Take the advice (owner, 2026-12-18).

## Should fix (severity 2)

All fixed in the mock-ups (owner took every fix, 2026-12-18):
- **"No account" is false for directors and helpers** (4 of 5): directors "No password, no ads, and we never sell your
  info"; helpers and organizers "No ads, and we never sell your info".
- **One phone screen measured on 844 px** (4 of 5): fit the summary in a real phone's visible area (about 390 × 664).
- **The opened section isn't designed** (3 of 5): other sections only, h2s, chevron turns, storage line after it.
- **Questions line differs and names only us** (4 of 5): "Questions? Ask Oak Hill PTO, or email …", the same block on
  both views.
- **"No account…" line looks like a fifth label** (UI): lighter panel, body weight.
- **Tap targets under 44 px** (UI, UX): jump links, Privacy policy, Back.
- **No way back to the jump list** (UI, UX): "Back to top" after each section.
- **Full page words** (Content, UX): "Registering for a school visit"; "sign-in code"; "30 days after your meeting";
  under-18 permission record says how long; Co-hosts in one section.
- **Thank-you and invite emails** (UX): say how to stop them, if each has a stop link.

## Polish (severity 1)

- Eyebrow darker and larger so the page's purpose is clear (UX).
- 4 px between label and answer; 16 px between answer groups on the full page (UI).
- Storage line: "on behalf of the group running the event" (Content).
- Sponsor line once at the bottom of the full page (Content).
- Shorter "What we email you" for volunteers (Content).

## What's working well

- Four questions in the same order everywhere, answered with real names and dates.
- The event name is the heading, so people know at once it's about their event.
- "Nothing else" for school visits; "no students' names" for bands.
- The full page is grouped by task, with jump links.
- Calm, on brand, one column, contrast passes.

## By role

- **UX:** the pop-up and the opened section; dates not durations; the questions line should reach the group.
- **UI:** the one-screen fit on a real phone; the reassurance line reads as a heading; tap targets.
- **Content:** unclear "them"; one name per role; a section title that includes grandparents.
- **Engineer:** checked every claim against the database. Only reviewer to find the never-cleaned email queues, the
  daily summary's outside addresses, and the traps in deleting a volunteer on cancel. Listed the event fields each
  answer comes from, and that a draft event must never show.
- **Consultant:** build after fixes; lead with what's kept longest.

## Acceptance criteria

- Given a published event's link, when someone opens /your-info?from=slug, then they see only that event's four
  answers, from its real rules, above the fold at 390 × 664.
- Given a draft event's slug, then the page shows the full page with no event name.
- Given a volunteer cancels their last shift and item and signed up no one else, then their details are deleted that
  day and their cancellation still shows in the organizer's summary.
- Given the daily clean-up runs, then waiting change notices and room schedules for deleted people are gone.

## Limits

This is an AI review, not testing with real people. For anything rated 3, try it with two or three real people from the
six groups before launch.

Dropped as already decided: the deletion dates being "a day off" (rule plus date, deleted the day after the last kept
day, 2026-12-17-trust-signals); naming the 3-hours-before phone window (owner kept "only on the day of your shift",
2026-12-17-trust-signals built #11).
