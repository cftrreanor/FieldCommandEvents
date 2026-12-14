# Decisions: one shared window for every pop-up (2026-12-14)

Follows 2026-12-06-mobile-standards #2 (one shared Window with drawer variants). Canvas: "Shared drawer: before and
after" (screenshots of the real components, before and after).

| # | Question | Decision | Notes |
|---|---|---|---|
| SW1 | How far the shared window goes | Every pop-up in the app, admin included, not only the three window copies #2 named | Owner, 2026-12-14 |
| SW2 | Short questions on bigger screens | From the bottom on phones; from 820 px a question (yes or no, pick one, a short note) is a small box in the middle, and a form or list someone works in is the side drawer. Wide previews (event kinds, organization page) stay wide boxes | Owner, 2026-12-14 |
| SW3 | "Cancel" or "Never mind" | A form or drawer's way out is "Cancel" (closes without saving; something typed asks "Discard this …?" first). A question's way out names what you keep ("Keep Gold", "Keep the event", "Stay signed in"). "Never mind" only when there's nothing to name (the shared box's fallback). Never "Cancel" as a question's way out | Owner, 2026-12-14. Applied now to delete event, withdraw band, sign out, and delete zone |
| SW4 | Reschedule meeting | A box in the middle on laptops, like Cancel. Buttons "Keep original time" and "Reschedule"; right above them "We'll email {who} a new invite."; no hint under the note box (the line above the buttons already says it goes in the email) The action stays one word, and the line above it says what it sends | Owner, 2026-12-14, canvas board "Reschedule" |
| SW5 | A tap outside, Escape, the phone's Back, or Close with something typed | Every window asks "Discard your changes?" in its own foot first ("Keep editing" filled and focused; a second tap outside or Escape keeps editing). Built into the shared window (`guard`), so new windows get it. In a question only typing counts, not a choice. Off where nothing can be lost (picks that apply as made, feedback once sent) and where the page already asks in its own words (team invitations, job details, shifts, Add a job, list details, daily summary), and where closing keeps what was typed (admin Invite a host). The page's own Cancel button closes without asking | Owner, 2026-12-14 ("make them all ask first") |
