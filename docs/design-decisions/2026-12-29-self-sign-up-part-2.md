# Decisions: self sign-up, Part 2 (2026-12-29)

The Account page's package screens, password guidelines, security emails, the Sign in page, and passkeys. Same brief and
approval as Part 1 (`docs/design-briefs/2026-12-24-self-sign-up.md`, `2026-12-29-self-sign-up.md`).

| # | Question | Decision |
|---|---|---|
| SU7 | Sign in page | Passkey (filled), then "Email me a sign-in link" (outline), then a password as a text link |
| SU8 | Passkey or password at sign-up | Password first, with "Use a passkey instead" beside it |
| SU9 | Free package | One published volunteer event at a time, drafts don't count, 1 license |
| SU10 | Passkeys | Built now, behind their own off switch, because Supabase calls them experimental |

## Built differently from the mock-ups

| Where | Built | Why |
|---|---|---|
| Pilot card, "Set up payment" | "Write to us… a real person helps you set up payment" | Paying waits for the payment round |
| "Choose a package" after a pilot | Sends us a request; the package doesn't change by itself | Same |
| "Change package" | A list of packages like the sign-up form's; it changes at once, and says when the pilot's last day would change | No board showed it open |
| Co-hosts | See the package, with no button | Only the Account Host changes it |
| Free card, "to publish both now" | "to publish both" | It isn't instant |
| Publish, second event | Keeps the page's own steps and pinned bar, which already says "Your draft is saved" | The page's pattern |
| "Secure my account" | Opens Account with the password form open; saving signs them out everywhere else, then it asks them to check their passkeys | No board showed it |
| Passkey emails | "Your passkeys were changed", for added and removed; none for the one made during sign-up | |
| Verify your email address, with a passkey | "Tap the link we sent to your email, then set up your passkey." | A passkey step comes next |
| Passkeys off, or a browser without them | The same Sign in page with no passkey button; the email button is filled | |
| Admin, Self sign-up | A second switch, "People can sign in with a passkey", which checks Supabase first | |

## Code check (Engineer, 2026-12-29)

No way to take over an account, change someone else's package, or stretch a pilot by switching back and forth. Fixed:
removing a passkey also signs out everywhere else, and "Secure my account" goes on to the passkeys after the password; an
email about a passkey made without telling us goes out when it's first used; people can always see and remove their own
passkeys, even while passkeys are off; a package request that doesn't reach us says so; and the sign-up form recovers if
passkeys are turned off while it's open. Known limit: Supabase lets a device that's already signed in keep going for up to
an hour after it's signed out, so the message says "within an hour".
