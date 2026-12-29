# Brief: a video link for each booking, from Zoom or Google Meet (kickoff, 2026-12-20)

Scope: organizers of conferences and Meetings connect Zoom or Google once, and every booking gets its own video
meeting, made, moved, and removed by the app.

From the owner (2026-12-20): no leaving the app to make links in Zoom or Gmail, and privacy for families, so no family
can join the meeting before theirs. Both Zoom and Google Meet. This changes the earlier "No built-in video; Connect
Zoom only if testers ask" (docs/ROADMAP.md) and "video needs one pasted link" (docs/decided.md); log the change at the
end of the PR. Kickoff panel: all seven roles and the consultant, before anything was drawn.

## What the panel agreed on (all 8)
1. **A booking never fails because of video.** If Zoom or Google is slow, down, or disconnected, the family is still
   booked; the link follows, and the organizer is told which bookings still need one.
2. **One pasted link stays.** "One link for everyone" (today's way, with the waiting room) stays as a choice, for
   Teams users and for districts that block outside apps.
3. **Families see nothing new.** One email from us, one calendar invite, one Join button. We never add families as
   guests in Zoom or Google, so neither sends its own second invite.
4. **No family or child names leave the app.** Meeting titles are like "Conference with Ms. Whitfield, 3:20 PM". The
   meetings we made are deleted when a family cancels and at the 30-day clean-up, so the deletion promise stays true.
5. **Connect once per organizer,** from the Video section of "Where you'll meet" (the main way in) and from the Account
   page. The person comes back to the same step with nothing lost, and sees "Connected as name@school.org".
6. **Ask Zoom and Google for the least access:** make and remove meetings only, never read email or other meetings.
   Say so in one line at the moment of connecting.
7. **Say what's true, not "private" or "secure":** "Each family gets its own link, so no one joins another family's
   meeting." (brand-voice claims guardrails)
8. **Event day:** each meeting on "Run today's meetings" gets its own Start button, the next one first and largest.

## Risks to design against
- Approval: Zoom (Marketplace review) and Google (app verification, weeks, privacy policy and demo video) must approve
  the app before anyone outside our test accounts can connect. Apply on day one.
- District-managed accounts that block connecting: say the likely cause in plain words and offer "Use one link
  instead" and what to ask the IT office.
- Links falling out of step: reschedule must move the meeting, cancel and unpublish must delete it, and retries must
  never make two meetings for one booking. Today's only scheduled job runs once a day, too slow for retries.
- An expired or revoked connection noticed only on event day: amber "Reconnect" on the event page and Your meetings,
  plus an email to the organizer.
- Storing each organizer's Zoom or Google key: encrypted, readable only by the server, deleted on disconnect, with
  security tests.
- Host links: Zoom's "start" links expire, so the event-day screen fetches a fresh one, never a saved one.
- Our privacy page and district packet must list Zoom and Google as service providers in the same PR.

## Must-haves for v1 (proposed)
- Connect, see who's connected, and disconnect, for Zoom and for Google: inline in step 3 and on the Account page.
- In the Video section of "Where you'll meet": "A Zoom meeting for each family", "A Google Meet for each family", or
  "One link for everyone" (today's fields and waiting-room steps, unchanged).
- Each family's own link in the confirmation email, calendar invite, day-before reminder, booking page ("Join on
  Zoom" / "Join on Google Meet"), Your meetings, and Run today's meetings.
- Every state drawn: not connected, connecting, connected, blocked by the school, connection expired, link being made,
  link failed (retry, or paste one for that booking), rescheduled, canceled, event over.
- Can't publish with per-family links until an account is connected (the database readiness check too).
- New emails (the family's "Your meeting link" follow-up, the organizer's "Reconnect Zoom") listed in
  src/lib/system-emails.ts with saved wording.
- Website pages for conferences and Meetings, the privacy page, and docs/DATA-PRIVACY.md updated in the same PR.

## Later
District-wide connection for a whole school account; Microsoft Teams; co-hosts using their own account; giving links
to people already booked when an event switches from one link to per-family links; Zoom recording settings.

## What exists to reuse
- What a family is told about where to meet, used by every email, the invite, and the booking page: `meetingPlace()`
  in src/lib/conference-bookings.ts.
- Calendar invites with update numbering and cancels: src/lib/ics.ts (`calendar_sequence`).
- The way cards, the Video section, and `WaitingRoomSteps`: src/app/dashboard/events/[eventId]/conferences/
  conference-steps.tsx and place/page.tsx; pasted-link parsing in src/lib/meeting-link.ts.
- Readiness to publish: `placeMissing()` in src/lib/conferences.ts and `conference_not_ready()` in
  supabase/migrations/20270123000000_meetings_one_video_link.sql.
- Booking, reschedule, and cancel: src/app/e/[slug]/book/actions.ts, book/r/[token]/, and src/app/my/actions.ts
  (work after the reply with `after()`).
- Event day: src/app/dashboard/events/[eventId]/conferences/meetings/meeting-list.tsx (Now, Up next, Done).
- Clean-up: `purge_conference_bookings` and src/app/api/cron/daily/route.ts.
- Account page: src/app/dashboard/account/page.tsx.

## Questions for the owner
Answered 2026-12-20: docs/design-decisions/2026-12-20-video-links.md (both, Free Teacher too, a follow-up email when
a link is late, pre-picked once connected, each released when approved).
