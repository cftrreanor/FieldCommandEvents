# Build spec: a video link for each booking, from Zoom or Google Meet (2026-12-20)

Scope: organizers connect Zoom or Google once, and every booking gets its own video meeting, made, moved, and removed
by the app.

Approved design: https://claude.ai/artifact/RmmSXX5KWaVqj1nZyRqHAv (14 screens; owner approved 2026-12-20). Brief:
docs/design-briefs/2026-12-20-video-links.md. Decisions: docs/design-decisions/2026-12-20-video-links.md (K1–K5,
V1–V4). Review: docs/design-reviews/2026-12-20-video-links-mockups.md.

## Off until the keys are there

Each provider is switched on only when its keys are set in Vercel (`ZOOM_CLIENT_ID`, `ZOOM_CLIENT_SECRET`,
`GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`) plus `VIDEO_TOKEN_KEY` (encrypts stored keys). Without them,
its choice doesn't show and "One link for everyone" works exactly as today. While Zoom or Google hasn't approved the
app, only their test accounts can connect (K5).

Redirect URLs to register: `https://fieldcommandevents.com/api/video/zoom/callback` and
`https://fieldcommandevents.com/api/video/google/callback`.

## Slices, one PR each

1. **Connections.** A server-only `video_connections` table (owner user, provider, account email, encrypted refresh
   token, status, broken_at), granted to `service_role` only, with security tests that no signed-in user, Co-host
   included, can read it. Connect and callback routes for Zoom; Disconnect with the confirm (screen 6); the Account
   page's Video accounts card (screen 5). Zoom's deauthorization route with its signature check.
2. **Setup and booking.** "How families join by video" on Where you'll meet (screens 1–4); the event stores which
   connection it uses; `conference_not_ready` accepts a working connection. One `video_sync` record per booking
   (provider, meeting id, join link, passcode, target time, calendar_sequence, state needed/making/made/failed/removed,
   tries), marked by a trigger on any booking change (book, reschedule, cancel, move the whole day, days off, mode
   switch, purge). One worker makes every Zoom call: waiting room on, join-before-host off, passcode on, recording off
   (V3); title "Conference with [organizer]" and the time, never a family's or child's name. One quick try at booking
   with `after()`, then a sweep every few minutes (Supabase pg_cron calling a protected route). Claim before create,
   so two taps never make two meetings. Demo events never sync. The family's page, confirmation, and invite carry
   their own link (screens 8, 9, 11); the follow-up "Your meeting link" email (screen 10) in system-emails.ts.
3. **Organizer views and failures.** Your meetings (screens 12, 14) with "No link yet", Try again now, Paste their
   link, Copy link, and Resend link; the day-before fallback (V1: organizer email, family reminder and booking page
   say the organizer will send it); the broken-connection notice on My events and Your meetings plus one email (V2,
   screen 7); event day (screen 13): Start only for the connected organizer, the start link fetched fresh and never
   stored (V4), Copy link for everyone else, a "No link yet · Fix" row.
4. **Google Meet.** The same with Google: `calendar.events` scope, events with no attendees, the Meet link read back.
5. **Words and paperwork.** Website pages for conferences and Meetings, the privacy page and docs/DATA-PRIVACY.md
   (Zoom and Google as services, what each receives, the meeting details deleted at 30 days, meetings left in the
   organizer's account are theirs), Meetings wording ("each person").

## Acceptance

- Book, reschedule, and cancel each leave exactly one matching meeting in Zoom, or none.
- A booking succeeds while Zoom is unreachable, and the link follows by email.
- No family or child name is sent to Zoom or Google.
- Only the connected organizer can fetch a start link.
- With no keys set, every page behaves as today.
