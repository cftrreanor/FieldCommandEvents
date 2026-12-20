# Zoom App Marketplace review pack

Everything Zoom's reviewers ask for, in the order Zoom's **Production** tab asks for it. Fill the boxes in Zoom from
here. Zoom's screens change often, so the names may differ a little. Setup steps: docs/SETUP-GUIDE.md, "Zoom: a
meeting for each family".

## Before you submit (checklist)

- [x] `/privacy` and `/help/zoom` are live (PR 529), and the owner cleared `/privacy` after a call with the attorney
- [ ] A Terms of Use page is live (Zoom asks for its address; the attorney is drafting it)
- [x] Scopes in Zoom are exactly the five below, including `meeting:read:meeting` (added 2026-12-20)
- [x] The removal notice address and `ZOOM_WEBHOOK_SECRET` are set (SETUP-GUIDE step 5)
- [ ] Vercel has the **Production** `ZOOM_CLIENT_ID` and `ZOOM_CLIENT_SECRET` (reviewers use the Production pair). Your
      own connection made with the Development keys stops working then: reconnect once
- [ ] The QA site has Zoom set up for reviewers (below), and you've connected Zoom there yourself once
- [ ] A short demo video (under 40 MB, MP4): connect, choose "A Zoom meeting for each family", book as a family, see the
      link, reschedule, cancel, Start on Zoom, disconnect

## App listing (Production tab)

- **App name:** Field Command Events
- **Short description:** A separate, private Zoom meeting for every parent-teacher conference or meeting booking.
- **Long description:** Field Command Events helps schools, PTOs, and community groups run events, including
  parent-teacher conferences and one-on-one meetings that families book online. Connect your Zoom account, and we make a
  separate Zoom meeting for each family or person who books a video time with you, with a waiting room and a passcode.
  If they reschedule or cancel, we move or delete the meeting. Zoom gets only your name and the meeting time, never a
  family's or child's name.
- **Category:** Education (or Scheduling)
- **Links:**
  - Developer and support: `https://www.fieldcommandevents.com`, support email `product@fieldcommandevents.com`
  - Privacy policy: `https://www.fieldcommandevents.com/privacy`
  - Terms of use: (the Terms page, once live)
  - Documentation: `https://www.fieldcommandevents.com/help/zoom`
  - Support URL: `https://www.fieldcommandevents.com/help/zoom#questions`
- **Images:** 1200 × 780 PNG screenshots: the Account page's Video accounts card, Where you'll meet with the Zoom choice,
  a family's confirmation with Join on Zoom, Your meetings with Link ready, and Start on Zoom.

## OAuth (Production tab)

- **Redirect URL:** `https://fieldcommandevents.com/api/video/zoom/callback` (the same address as Development)
- **OAuth Allow List:** that address, its **www** version, plus the QA site's callback (below). ✅ set 2026-12-20
- **Home URL / Direct landing URL:** leave empty. Zoom's **Add** button works: it comes back through our own Connect step,
  signing in first if needed.

## Scopes, and why each one

| Scope | Why we need it |
|---|---|
| `meeting:write:meeting` | Make a meeting when someone books a video time |
| `meeting:update:meeting` | Move the meeting when they reschedule |
| `meeting:delete:meeting` | Delete the meeting when they cancel, and 30 days after it |
| `meeting:read:meeting` | Get the meeting's host start link when the organizer selects Start on Zoom (asked for at that moment, never stored) |
| `user:read:user` | Show which Zoom account is connected (its email) and match Zoom's removal notice to the right person |

We don't read the organizer's other meetings, recordings, contacts, or chat.

## Removal notice (Production → Basic information) ✅ set 2026-12-20

- **Deauthorization URL:** `https://www.fieldcommandevents.com/api/video/zoom/deauthorize` (with **www**)
- **Signing:** the **Secret Token** from **Features → Access**, in Vercel as `ZOOM_WEBHOOK_SECRET`
- **What we do:** check Zoom's signature, then delete that person's stored key, account email, and Zoom user ID. Meetings
  already made stay in their Zoom account (the help page says so). Zoom only sends these once the app is published.

## Technical design and security answers

- **How it's built:** a web app (Next.js on Vercel) with a Postgres database (Supabase). Organizers connect Zoom with
  OAuth (authorization code, with a one-time state checked against a short-lived, HTTP-only cookie).
- **Token storage:** refresh and access tokens are encrypted with AES-256-GCM before they're stored, in a table only the
  server can read (no signed-in user, organizer included, can read it; enforced by database rules with automated
  tests). Access tokens are reused until they expire (about an hour), refreshed by one caller at a time, and never sent
  to a browser.
- **Data from Zoom we keep:** the account's email and Zoom user ID, the tokens, and each meeting's ID, join link, and
  passcode. Meeting details are deleted 30 days after each meeting; everything is deleted when the organizer
  disconnects or removes the app.
- **Data we send Zoom:** the meeting title (the organizer's name, like "Conference with Ms. Ruiz"), time, length, time
  zone, and settings (waiting room on, join before host off, passcode on, automatic recording off). Never a family's,
  child's, or guest's name or contact details.
- **Webhooks:** verified with Zoom's `x-zm-signature` (HMAC-SHA256), rejecting requests older than five minutes.
- **Transport:** HTTPS everywhere; standard security headers; pages can't be embedded.
- **Who in our company can see it:** a small number of platform administrators, for support; nobody can read the tokens.
- **Incidents:** Privacy Policy section 6.

## Test plan (paste as a link or text in Release Notes)

Use the QA site (below). Each step says what you should see.

1. **Sign in:** open the QA site address, enter the reviewer passcode. You're signed in to your own test account.
2. **Connect:** **Account → Video accounts → Connect** next to Zoom, sign in to Zoom, select **Allow**. You're back on
   Account with **Zoom connected** and your Zoom email.
3. **Set up an event:** **New event → Meeting**. On **Where you'll meet**, check **Video**; **A Zoom meeting for each
   person** is chosen. Add times for today and tomorrow, then **Publish**.
4. **Book:** open the event's booking link in a private window, book a video time with any name and email. The
   confirmation shows **Join on Zoom**. In your Zoom account (**Meetings**), a new meeting is listed with a waiting room
   and passcode, titled with your name only.
5. **See the email:** the QA site's **Outbox** shows the confirmation with the link and passcode.
6. **Reschedule:** from the confirmation's **Change or cancel**, pick another time. Within a few minutes the Zoom meeting's
   time changes.
7. **Organizer view:** **Your meetings** shows **Link ready**, with **Copy link** and **Resend link**.
8. **Start:** on a booking for today, select **Start on Zoom**. Zoom opens the meeting as host.
9. **Cancel:** cancel the booking. Within a few minutes the meeting is gone from Zoom.
10. **Remove:** either **Account → Video accounts → Disconnect**, or remove the app in Zoom's App Marketplace (**Manage →
    Added Apps → Remove**). Account shows Zoom as not connected, and the event's **Your meetings** says "Zoom was
    disconnected".
11. **Add from Zoom:** from Zoom's App Marketplace, select **Add**. You're taken through the same Connect step.

## Reviewer login: the QA site

Our sign-in is an emailed link with no password, so reviewers use the QA site instead: a private copy of the app with
its own test data, where every email goes to an Outbox instead of a real inbox (docs/QA-SETUP.md).

1. In the QA project's Vercel settings, add a reviewer to `QA_REVIEWERS` with a passcode (docs/QA-SETUP.md), for example
   `Zoom Review`.
2. Add to the QA project: `ZOOM_CLIENT_ID` and `ZOOM_CLIENT_SECRET` (the **Production** pair), `VIDEO_TOKEN_KEY` (a new
   random one, not production's), `ZOOM_APPROVED=true`, and `CRON_SECRET`. Redeploy.
3. In the QA Supabase project's SQL Editor, set up the every-5-minutes job (SETUP-GUIDE step 8) with the QA site's
   address and the QA project's `CRON_SECRET`, so rescheduled and canceled meetings follow within minutes.
4. In Zoom's Production tab, add the QA site's callback to the **OAuth Allow List**:
   `https://<qa address>/api/video/zoom/callback`.
5. In Zoom's **Test account and credentials** box: the QA site's address, the passcode, and "Sign in with the passcode;
   every email the app sends is in the QA site's Outbox, not a real inbox."
