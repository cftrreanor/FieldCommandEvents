# System email editor: the gray lines become wording (2026-12-11)

**Scope (owner):** on /admin/emails, an admin (the owner or Becca) can edit the wording the editor shows as gray
"always added" lines, with proper data connections. Start with the Volunteers emails; mock up "Signed up" first.

## Owner decisions

| # | Question | Owner's answer |
|---|---|---|
| EE1 | The owner asked how they could edit the gray lines. Claude split them into three kinds: sentences that never change, sentences that show only in some cases or change with the details, and the lists built from the sign-up (shifts, items). Proposed: the first two become editable boxes (each conditional one labeled with when it goes out, with fields for the changing words), the preview shows the real email with sample data, the lists keep their layout. Volunteers emails first (the six listed plus the five bring-something ones), then the other groups | "Yes, mock up the Signed up email first" |
| EE2 | Mock-up of the Signed up editor (docs/design-reviews/2026-12-11-email-editor-mockups/signed-up.html). Claude's two open choices: may a sentence box be left blank to leave it out, and should the long "Sentences added when they apply" section fold | "Approved, require the calendar notes and fold the section": the three calendar notes can't be blank; the sentences about other people can be left blank to leave them out; the section starts folded and opens on its own when something in it needs fixing |
| EE3 | Light check (docs/design-reviews/2026-12-11-email-editor-light-check.md) found two severity 3s where the mock-up didn't match what the email sends: the notes after "You also signed up 2 other people" were missing, and one shift plus things to bring is its own case. Claude proposed: show those notes as fixed lines; four required calendar notes, one per case, each with its own preview button; a {{shifts}} field ("shifts" or "sign-up"); the footer's "This link is just for you…" sentence fixed; the blank-note error under its box and in the folded title; fields named after the words they make ({{is_your_shift}}); clicking a preview sentence opens its box | "Yes, make the fixes" |

| EE4 | Build the new editor for all eleven Volunteers emails | "Yes, build it for all eleven" |
| EE5 | The four builder choices below. The owner asked whether they could update these themselves; Claude explained 1–2 are wording they can edit, 3–4 are how the editor behaves, and recommended keeping all four | "Yes, push it and open the PR" |

The five bring-something emails (branch claude/item-emails-admin) go out with this change.

## Builder choices for the owner (L44: differences from the approved mock-up)

Kept as built (EE5):
- **Reminder the day before:** "Can't make it anymore? Please cancel below…" moved out of the message into its own box ("If they can't make it"), so it stays last, after the instructions and the coordinator line, as the email sends it today.
- **Shift canceled:** "Thanks for letting the organizers know." moved out of the message into its own box ("Sign-up closed"), next to "Sign-up still open", since only one of the two goes out.
- **Other emails' cases:** Reminder (One shift, Several shifts, Shifts of people they signed up), Shift canceled (Sign-up still open, Sign-up closed), Item canceled (Still bringing something, Nothing left, The organizer took them off it), Signed up to bring something (Bringing things, Other people they signed up), File shared (New file, Updated file); the rest have one.
- **The blank-note message** reads "Write “Calendar note: Several shifts”: people need it." (the mock-up said "…people need to know how their invite works").
- **A blank "Other people they signed up" sentence** leaves out only that sentence; the fixed notes after it ("Anyone with an email gets their own confirmation", and the reminder note for people with no email) still go out.


## The four missing shift emails (2026-12-11)

The owner asked: "Add the missing shift emails to the list". Added under Volunteers, in the same editor: Signed up by
someone else, Switched shifts, Heads-up: someone they signed up changed, and Reminder for people they signed up.

Owner OK ("Yes, push it and open the PR", after asking whether they can still update the subject; they can, except for putting the name back): the last two used the volunteer's name in the
subject ("Riley switched shifts: Fall Fair", "Tomorrow: Riley's shift at Fall Fair"). That name is often a child's, and
the editor's rule is that children's names never go in subjects (our sent-email log keeps subjects). They now read
"Someone you signed up switched shifts: Fall Fair" and "Tomorrow: their shift at Fall Fair"; the name stays in the
heading and message.
