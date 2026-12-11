# Design review: "Signed up" email editor (admin)

| | |
|---|---|
| **What was reviewed** | Mock-up `docs/design-reviews/2026-12-11-email-editor-mockups/signed-up.html` (all five preview cases, focus outline, blank calendar note) and its PNGs, checked against `sendSignupConfirmation` in `src/lib/volunteer-emails.ts` and the current `src/app/admin/emails/[key]/editor.tsx` |
| **Stage** | Mock-ups before building |
| **Size** | Light check (independent usability consultant only) |
| **Date** | 2026-12-11 |
| **Not reviewed** | Other system emails, the extra invite emails, mobile layout (admin is a desktop tool) |

## The consultant's verdict

Build after fixes. This is a real step up from the gray italic notes. Admins can now see and reword the email that actually goes out, the chips show each case, and the outline links each field to its sentence. But the preview still doesn't match what the code sends in two cases: people the volunteer signed up, and things to bring. An admin would approve wording they never saw, or wording that's wrong for some volunteers. The one change that would help most: give the preview a case for each branch the code actually has, and show every sentence each case sends.

## Blocks people (severity 3–4)

### 1. "Signed up others too" leaves out two sentences the code sends · severity 3
- **Where:** Preview case "Signed up others too"; field "Other people they signed up"
- **What happens:** After "You also signed up 1 other person.", the code (`groupNotes`) also adds "Anyone with an email gets their own confirmation." and/or "[For anyone without an email, we'll | We'll] send you their reminder the day before, and you can change or cancel their shifts with the button below." The mock-up doesn't show or mention them. An admin who blanks the "Other people" sentence to "leave it out" still sends the notes, which then refer to people the email never introduced. An admin who rewords the button can't see that "the button below" depends on it.
- **Who it hurts:** The two admins, who are approving wording they can't see. Parents who sign up a child without an email, because these sentences tell them they're responsible for that child's reminder and changes.
- **Standard:** Visibility of system status; Error prevention
- **Suggested fix:** Show these sentences in the preview for this case. Either make them editable (one for "everyone has an email" and one for "someone has no email", with "the button below" wording checked) or show them as fixed "From the sign-up" text. Add a sub-choice to the chip: "they have an email" / "no email" / "some of each". Say whether blanking the first sentence also removes the notes, and make the code do the same.
- **Decision:** _Take the advice / Fix it differently / Keep as is (reason)_

### 2. Missing case: one shift plus things to bring gets a false calendar note · severity 3
- **Where:** Field "Calendar note, shifts and things to bring"; preview case "With things to bring" (the mock-up always previews it with two shifts)
- **What happens:** The code has two notes for this case. With one shift it says "The calendar invite in this email is for your shift. What you're bringing gets its own email with a calendar invite for the event day." With several shifts it says "Each shift, and what you're bringing, gets its own email…". The mock-up has one field, worded for several shifts. If it's built that way, a volunteer with one shift and a dish to bring is told the shift invite comes in its own email, but it's attached to this one. Also, when no item invite exists (`itemsInvite` false), the code falls back to the one-shift or several-shift note, but the "When" line says "When they also signed up to bring something".
- **Who it hurts:** Volunteer parents, who look for an invite email that never comes and may assume the sign-up failed. Admins, who can't preview this case.
- **Standard:** Match with the real world; Error prevention
- **Suggested fix:** Use four calendar notes (one shift; several shifts; one shift and things to bring; several shifts and things to bring), each with its own preview chip. Reword the "When" line to "When they also signed up to bring something that has a calendar invite".
- **Decision:** _Take the advice / Fix it differently / Keep as is (reason)_

## Should fix (severity 2)

### 3. The items case keeps saying "shifts" where the code says "sign-up"
- **Where:** Message, Button, Footer, and the "With things to bring" preview
- **What happens:** With items, the original changes the opening ("Here's what you signed up for at …"), the button ("View or cancel my sign-up"), and the footer ("…cancel your sign-up"). The mock-up's preview for this case shows "Here are your shifts", "my shifts", and "your shifts". The new editable footer is one fixed text, so once it's saved this variant is lost for good (today it still varies).
- **Suggested fix:** Use one field that switches with the case, such as `{{your_sign_up}}` → "your shift", "your shifts", or "your sign-up". Use it in the starting Message, Button, and Footer, and show the true original text in the items preview.

### 4. The footer can lose its warning to keep the link private
- **Where:** Button and footer › Footer
- **What happens:** The whole footer is editable and can be left blank. An admin tidying the wording can delete "This link is just for you; anyone you forward it to can view and cancel your shifts" or the "why you're receiving this" line. Volunteers then forward a link that lets anyone cancel their shifts.
- **Suggested fix:** Keep the privacy sentence fixed (shown in the preview as "always added"), and make only the first sentence editable and required. At the least, make the footer required and warn if it no longer mentions the link.

### 5. The error for a blank required note is far from its field
- **Where:** Blank calendar note (`?blank=1`), error above the Save row
- **What happens:** "Keep the calendar notes: people need to know how their invite works." appears at the bottom of the form. It doesn't say which note, and the empty field isn't marked. The fold opens, but focus doesn't move there.
- **Suggested fix:** Put the error under the empty field ("Add a calendar note for several shifts"), and set `aria-invalid` and `aria-describedby` on it. On Save, move focus to the first empty note. Show the count in the folded summary ("1 needs a sentence").
- **Standard:** WCAG 3.3.1, 3.3.3; Help users recover from errors

### 6. The field names read like code, and the folded sentences are hard to find from the preview
- **Where:** Message `Here {{are_your_shifts}} {{at_venue}}.`, `{{this_or_these_shifts}}`, and the folded section
- **What happens:** For two non-technical admins, "Here {{are_your_shifts}}" is hard to read and easy to "fix" into "Here are your shifts". That is then wrong for one-shift volunteers, and the preview only shows it if they click the right chip. While the section is folded, the preview shows a calendar note with no hint of where to edit it.
- **Suggested fix:** Name fields after the words they produce (`{{your_shift_or_shifts}}`). Let a click on any preview sentence open the fold and focus its field. Add "Click a sentence in the preview to edit it" to the note under the preview.
- **Standard:** Recognition rather than recall; Match with the real world

## Polish (severity 1)

7. The same case has different names: chips "Others on the same shift" / "Signed up others too" / "With things to bring" vs fields "Others on the same shifts" / "Other people they signed up" / "Calendar note, shifts and things to bring". Use one name for each case in both places.
8. The amber outline (#e0a100 on #fcfbf8, about 2.2:1) is below 3:1 (WCAG 1.4.11). Darken it, or add a side bar. Also, the `<h2>` inside `<summary>` loses its heading role in some screen readers, so put the heading outside the summary or give the summary a plain label.

## What's working well

- The preview shows the real email with sample data, instead of gray descriptions.
- Focusing a field switches the preview to that field's case and outlines the sentence. Excellent recognition support.
- The "When …" line under each label says exactly when the sentence goes out.
- Required calendar notes, with the reason given in plain words.
- "From the sign-up" tag plus the note under the preview make clear what can't be reworded.

## Limits

This is an AI review, not testing with real people. Try the two severity 3 cases with both admins before building.

Out of scope: the separate "Calendar invite: …" emails, and the confirmations sent when someone signs up only others or only brings things (`composeItemsConfirmation`), keep their own fixed wording. The page's description should say this editor doesn't change them.
