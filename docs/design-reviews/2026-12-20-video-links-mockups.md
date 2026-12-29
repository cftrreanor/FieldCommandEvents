# Design review: a video link for each booking, from Zoom or Google Meet (mock-ups)

| | |
|---|---|
| **What was reviewed** | 11 phone mock-ups (390 px, light), drawn with the app's own components: Where you'll meet (not connected, connected, blocked by the school), the Account page (connected, needs reconnecting), the family's You're booked page, the confirmation email, the late-link emails, Your meetings (one link missing; a mixed in-person and video event), the event-day screen, and a family booking a mixed event |
| **Stage** | Mock-ups before building (phase: Design) |
| **Size** | Mock-up panel: UX Designer, UI Designer, UX Content Manager, Software Engineer, and the independent usability consultant, each cold and on their own |
| **Date** | 2026-12-20 |
| **Scope** | Organizers connect Zoom or Google once, and every booking gets its own video meeting, made, moved, and removed by the app |
| **Not reviewed** | Google Meet versions (same screens with Google's name), Meetings wording, dark, tablet, desktop, pricing, and Zoom's or Google's own sign-in pages |

Mock-ups: https://claude.ai/artifact/RmmSXX5KWaVqj1nZyRqHAv · Screenshots (not committed):
`docs/design-reviews/2026-12-20-video-links-mockups/`. Brief: docs/design-briefs/2026-12-20-video-links.md.

## The consultant's verdict

**Build after fixes.** The normal path is clear, private, and respectful of families and organizers. The weak spot is
what happens over time when something breaks: a missing link or a dropped connection is caught by the app but never
reaches the organizer where they look, and never reaches a fallback the family can act on. **The one change that would
help most:** design the failure path end to end (a cut-off time, an alert on My events and by email, a fallback for the
family, and a way to copy or resend a link on the day).

## For the owner to decide (Now, or Harm 3): all four taken, see the decision log

Reach is 3 for all of these (conferences are used pretty frequently, docs/feature-usage.md).

### 1. A link that never comes leaves the family stranded · found by 4 of 5
- **Where:** 07 "You don't need to do anything", 08 "We'll keep trying", 04 Google broken since Dec 18
- **What happens:** Nothing is designed for the link still not existing on the day. The family has no one to contact.
- **Suggested fix:** If there's still no link when the day-before reminder goes out, the organizer gets an email, and
  the family's reminder and booking page say "Ms. Whitfield will send your link. Questions? Reply to this email."
  Replies follow the event's Replies setting. The first email drops "You don't need to do anything".
- **Score:** Harm 2, Reach 3, Mistakes 3, Blocking 3 = 11 · **Now**

### 2. A broken connection only shows on the Account page · found by 3 of 5
- **Where:** 04
- **What happens:** Organizers rarely open Your account, so families wait for days.
- **Suggested fix:** The amber "2 families don't have a link yet · Reconnect Google" notice on My events and on each
  affected event's Your meetings, plus one email to the organizer when the connection breaks.
- **Score:** Harm 2, Reach 3, Mistakes 3, Blocking 2 = 10 · **Now**

### 3. Zoom settings the app must set on every meeting · Software Engineer
- **What happens:** "Ms. Whitfield lets you in" holds only if every meeting has a waiting room, join-before-host off, and
  a passcode. A school whose Zoom records to the cloud would keep video of a conference about a child in the teacher's
  account, where the 30-day deletion can't reach it.
- **Suggested fix:** Set waiting room on, join-before-host off, passcode on, and automatic recording off on every
  meeting. If the school has locked a setting, say so on the connected panel (02).
- **Score:** Harm 3, Reach 3, Mistakes 3, Blocking 1 = 10 · **Now** (safety rule)

### 4. Who can press Start · Software Engineer
- **What happens:** Zoom's host link lets anyone run the meeting as the teacher. Hosts and Co-hosts can see event day.
- **Suggested fix:** Only the organizer whose Zoom or Google made the meetings sees "Start". Everyone else sees the
  family's time and "Copy link". The start link is fetched fresh on tap, never stored or emailed.
- **Score:** Harm 3, Reach 2, Mistakes 2, Blocking 1 = 8 · **Next** (safety rule), fixed in this piece

## Fixed in the mock-ups without a decision (in scope)

- **Mixed event setup isn't drawn, and the In person / Video / Phone call chips look like one choice** (3 of 5): draw
  step 3 with two ticked, the room under In person and the choices under Video, and keep the chips on every state.
- **Event day has no "No link yet" state, and in-person rows would show Start** (3 of 5).
- **Privacy words that promise too much** (2 of 5): "We never see your … email" contradicts the next screen; "so no one
  else joins it" → "so other families won't join it".
- **Next: Publish looks ready while held** (3 of 5): tapping moves to the Connect card; wording "Connect Zoom or use
  one link".
- **The choices change shape between states** (3 of 5): every row keeps its description; "Recommended" as a badge from
  the start.
- **Disconnect needs a confirm** (3 of 5), as a quiet red link with the consequences in the confirm window.
- **Step bar and SetupBar drawn as the app draws them** (UI Designer): the real step bar, the stacked bar on phones.
- **Connect button below the top half** (UI Designer): the panel moves up and the text shrinks to one line plus ⓘ.
- **One word per thing:** "Reschedule", "Your link stays the same", "No link yet" instead of "Link needed", "12 of 14
  booked", "Opens the Patels' Zoom meeting" (not "as host", a permission level).
- **Time zone** on video bookings and emails ("3:20 PM CT").
- **Your meetings:** the whole day shown, badges only for exceptions, a format icon on mixed rows, the footnote cut,
  "Copy link" and "Resend link" on each row.
- **Smaller:** full-width family buttons, Cancel as quiet-danger, banner gutter on 09, the follow-up email gets a When
  line and Change or cancel, the tech-team message names the Zoom App Marketplace.

## For the build (Software Engineer, no screen change)

- One sync record per booking (provider, meeting ID, target time, state, tries), marked by a database trigger on any
  booking change, including moving the whole day, days off, mode switches, cancels, and the 30-day purge. One worker
  does every Zoom and Google call. Demo events never sync. (large)
- A job every few minutes for retries (Supabase pg_cron calling a protected route, since Vercel's cron here runs once a
  day), plus one quick try at booking with `after()`. (medium)
- Keys in a server-only table, encrypted, with a security test that a Co-host can't read them. (medium)
- Each event stores the connection it uses; Zoom's 429 limits push work later; a stale create is corrected by
  `calendar_sequence`; Google events have no attendees and use the `calendar.events` scope; the Zoom deauthorization
  route; `conference_not_ready` accepts a working connection; claim-before-create so two taps never make two meetings;
  the follow-up email in system-emails.ts; Zoom and Google in docs/DATA-PRIVACY.md.

## What's working well

- 02 says exactly what Zoom gets: the teacher's name and the time, never a family's or child's name (all 5).
- 03 turns a blocked school account into a next step: nothing lost, "Use one link instead", and a message to copy.
- The family screens put the time and Join first, with one main button.
- 07's follow-up email is honest, and 08 puts the one problem on top with its fix beside it.
- Statuses use words, not color alone; one filled button per screen; every control is 44 px.

## By role

- **UX Designer:** the mixed event setup and the failure paths; switching an event's way of joining after people book.
- **UI Designer:** the only one to compare with the real step bar and SetupBar; the wall of green badges.
- **UX Content Manager:** the privacy wording, and three names for rescheduling.
- **Software Engineer:** the sync design, retries, keys, host links, and Zoom's recording setting.
- **Consultant:** the end-to-end failure path; time zones for families in other states.

## Limits

This is an AI review, not testing with real people. Before launch, try connecting, booking, and the event day with two
or three real teachers, including one on a school-managed Zoom account.

## After the owner's decisions (2026-12-20)

All four taken (docs/design-decisions/2026-12-20-video-links.md, V1–V4). The mock-ups now have 14 screens: the fixes
above, plus a mixed in-person and video setup (4), the disconnect confirm (6), My events with the broken-connection
notice (7), and the day-before email when there's still no link (10).

Later, as issues at the end of the piece (Later, outside the first version):
- Switching an event between one link and a link for each family after people have booked (UX Designer)
- Moving one family between in person and video from Your meetings (UX Designer)
- "Waiting to join" on the next row while the teacher is in a meeting (consultant)

Design system gaps found while drawing (for the build): SetupBar has no stacked phone layout in the rendition, and
DayStatusBanner always says "steps done".
