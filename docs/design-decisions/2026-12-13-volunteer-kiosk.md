# Decisions: volunteer sign-up kiosk (issue 491, 2026-12-13)

Spec: docs/design-specs/2026-12-13-volunteer-kiosk.md. Review: docs/design-reviews/2026-12-13-volunteer-kiosk.md
(mock-up panel, 2026-12-13). Canvas: "Today's components" and "Round 1: panel fixes".

| # | Question | Decision | Notes |
|---|---|---|---|
| VK1 | How long a kiosk runs | No time limit: it runs until the organizer ends it with the PIN on the device or End kiosk on the Volunteering page. When sign-up closes it shows "Sign-up is closed" and keeps running | Owner, 2026-12-13 |
| VK2 | Finding kiosk sign-ups afterward | A small outlined "Kiosk" tag per person in the organizer's volunteer list (Volunteer check-in), and "See who signed up" lists one kiosk's people | Owner, 2026-12-13 |
| VK3 | The Bring something path | Today's item pages with the kiosk changes, no new mock-ups | Owner, 2026-12-13 |
| VK4 | "Needs people" on job cards | Dropped on the kiosk now; the rest of sign-up has its own issue | Owner, 2026-12-13, canvas comment |
| VK5 | The welcome screen | Today's public event page with the kiosk changes (group logo and name, no Directions, Maps & info shared with Everyone, opened inside the kiosk) | Owner, 2026-12-13 |
| VK6 | Branding | As on today's public pages: the account's logo and color when on; the Start drawer can turn the logo and name off for this kiosk | Owner, 2026-12-13 |
| VK7 | People can't take notes off a shared device | They're told the notes come by email: a box on the job and item pages, the shared-device line on Your details, and the Signed up screen. Today's confirmation email already carries them | Owner, 2026-12-13, relayed by the session "Volunteer event kiosk signup"; the owner confirms it at PR approval |
| VK8 | Security of the device | Own route and server action, never the device pass; an httpOnly run cookie in place of the bot check; PIN checked only on the server with growing locks, off after 10 wrong tries with an email to the organizer; signed-in pages send the device back to the kiosk until the PIN or a fresh sign-in | Panel, findings 1–8 |
| VK9 | Where Start sign-up kiosk sits | On the event page, in Links to share's Sign-up page row next to Copy link, QR code, and Close sign-up; End kiosk, the status line, and "Kiosk ended" there too. The Volunteering page's card, where the spec put it, never shows for a volunteer event | Owner, 2026-12-13 ("Yes, move it there"), relayed by the session "Volunteer event kiosk signup" |
