# Design review: Free's limits once a package or free period ends (light check)

Reviewers: Marketing, UX Content, Product Manager, and the independent consultant (verdict: ship after fixes). Owner
decisions (2026-12-06, docs/design-decisions/2026-12-06-free-limits.md rows 3 to 5): warn before removing a Volunteer Lead
or Coordinator, lead with the package option, name packages with "package", and everything else as recommended. Each
finding ends with what was done. Screenshots after the fixes: docs/design-reviews/2026-12-06-free-limits/ (390 and 1440
light, 390 dark; new: 09 the over-limit co-host window, 10 a Volunteer Lead refused, 11 a co-host of every event refused,
12 an invitation sent before the pilot ended, opened on Free).

## MARKETING
- M1 s3 "Event Command" and "Volunteer Command" read as product names
  Not a finding: they're package names (plan_tiers), so the brand-name rule doesn't apply. Kept.
- M2 s2 "Make someone a co-host" over the limit vs "Invite a co-host"; outline over the limit
  Fixed with K7: "Make a team member a co-host" (the window only offers people already on the team), as an outline button.
- M3 s2 the "It's just you so far" card ends with the staff message
  Fixed: dropped there on a package without Volunteer Leads and Coordinators; it shows in team setup, jobs, and under Event teams.
- M4 s2 co-host tab refusal is amber and long
  Fixed with C6 and K1: the calm blue note, answer first (see C6).
- M5 s1 Account card over the limit needs a way forward with a My team link
  Fixed with K3: see K3.

## CONTENT
- C1 s3 (= M1) Not a finding. Kept.
- C2 s2 Account card over the limit: say what over the limit means
  Fixed with K3. The closing line stays the decided "Want the Event Command package back?".
- C3 s2 My team count wording
  Fixed with K4: "6 licenses in use: 4 people and 2 open invitations (Volunteer Leads and Coordinators each use one). The Free package includes 2. A license is one spot on your team."
- C4 s2 explain a license on My team
  Fixed: "A license is one spot on your team." on the count line, over and within the limit.
- C5 s2 invite window note
  Fixed: "We'll email them a link that works for 30 days. Sending it uses 1 license, so you'll have 2 of 2 in use."
- C6 s2 (= M4) co-host refusal
  Fixed: "You can't invite someone new right now. The Free package includes 2 licenses, and 6 are in use. Everyone on your team keeps their access. You can still add people from your team above. To add someone, write to us at {email} about a package with more licenses, or get your team down to 1 license by removing 5 people or invitations." in the calm blue note.
- C7 s1 (= M2) button names; "Send a new invitation" vs "Resend"
  Fixed: see K7; resending a pending invitation in team setup is "Resend", as on My team.
- C8 s2 the email address is a tap-to-email link everywhere in these messages
  Fixed with P2.
- C9 s1 don't say "write to us" twice on 01; 04 and 08 words
  Fixed: My team says it once in the top note and once in the staff note (different subjects); 04 and 08 read "You can't add Volunteer Leads or Coordinators on the Free package. The ones you have keep their access. Write to us at {email} about a package that includes them."
- C10 s1 no periods inside bullets; one count format
  Fixed: "2 licenses, and volunteers, families, spectators, and visiting directors never need one"; the Account usage line stays "Licenses: 6 in use, and the Free package includes 2".

## PM
- P1 s3 removing is a one-way door on Free for Volunteer Leads and Coordinators; "room" means removing almost everyone
  Fixed (owner decision): "On the Free package, you can't add a Volunteer Lead or Coordinator back after removing them" on each Remove confirmation for one (My team and team setup) and under the team list (My team Event teams, team setup Volunteer Leads and Coordinators tabs, a Volunteer Lead's Coordinators). The way forward leads with the package (K1).
- P2 s2 (= C8) mailto links with a subject
  Fixed: every address in these messages is a mailto link, subject "Package with more licenses" or "Package with Volunteer Leads and Coordinators".
- P3 s2 the refusal box on 04 and 08 looks like an input
  Fixed with K6: the calm blue note.
- P4 s2 Account What's included
  Fixed: "Volunteer Leads and Coordinators aren't included"; the My team link is in the K3 note.
- P5 s2 (= M2, C7) Fixed with K7; screenshot 09 shows the window over the limit.
- P6 s2 picking a Volunteer Lead as co-host
  Fixed: "Co-host replaces their Volunteer Lead role here, and the Free package can't give it back".
- P7 s1 (= C3) Fixed with K4.
- P8 s2 (= M1) Not a finding.
- P9 s1 screenshots of a Volunteer Lead refused, a co-host refused, and an old invitation opened on Free
  Fixed: screenshots 10, 11, and 12. A co-host who isn't the Account Host is pointed to the Account Host by name ("Ask Jordan Ellis about a package that includes them"), as a Volunteer Lead is. An invitation sent before the pilot ended still opens and can be accepted.

## CONSULTANT
- K1 s3 (= P1) give the number, lead with the package
  Fixed: "To add someone, write to us at {email} about a package with more licenses, or get your team down to 1 license by removing 5 people or invitations." (target = Free's licenses − 1; number = in use − licenses + 1), in the database message too.
- K2 s2 My team note opens with why
  Fixed: "Your free pilot of the Event Command package ended November 30, 2026, so your account is on the Free package. Everyone on your team keeps their access, and invitations already sent still work." then K1.
- K3 s2 Account: set apart
  Fixed: a calm note "Nobody new can be added until your team is within 2 licenses. See My team" (link).
- K4 s2 (Volunteer Leads and Coordinators each use one)
  Fixed with C3.
- K5 s2 Co-hosts tab on a package without Volunteer Leads
  Fixed: only "Co-hosts run the whole event."
- K6 s2 one notice style
  Fixed: the calm blue note for every one of these refusals (My team, team setup tabs, the job's Add Coordinators window, a Volunteer Lead's My team). No amber.
- K7 s2 button name
  Fixed: "Make a team member a co-host", window line "Choose someone already on your team. They don't use another license."
- K8 s1 (= C8) Fixed with P2.
- K9 s1 invite link length; 08 window buttons
  Fixed: links work 30 days from sending everywhere (the earlier screenshot's Jan 5 came from made-up data sent before it was stored); the Add Coordinators window keeps only "Done".
