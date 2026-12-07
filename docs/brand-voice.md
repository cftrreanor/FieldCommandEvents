# Field Command Events: Tone and Voice Rules

Use these rules for all website and in-app copy.

## Brand foundation

- **Anchor words:** organized and supported
- **Tagline:** *Every detail organized. Every organizer supported.* (use exactly as written)
- **Brand statement:** Field Command Events keeps events organized, so facilitators can focus on their people, not the logistics. And when you need help, you'll reach a real person, not a bot.
- **Personality source:** the founder's reputation for getting stuff done, being reliable, helpful, and kind, and listening

## Voice traits

- **Clear, not clever:** short sentences, plain words, and the answer first
- **Calm and steady:** no hype, no exclamation points, and no dramatizing chaos
- **Warm, not cute:** kind and human, but professional
- **Shows we listen:** the audience's own words, not generic software language
- **Promises we keep:** specific claims only, never overpromising

## Writing mechanics

- Professional tone throughout
- No comma splices
- Always the Oxford comma
- Few, powerful words for each point
- No periods on incomplete sentences in headlines, buttons, bullets, or labels
- Question marks stay on questions
- The tagline is the only exception to the period rule

## Word choice

- **Tagline:** "organizer"
- **Brand statement:** "facilitators"
- **Administrators page:** "facilitator" when naming the role
- **Everywhere else:** "organizer" when naming the role
- **Body copy:** "you" preferred over either word when speaking to the reader
- **In-app role names:** "Host", "Co-host", and "Account Host" stay as the names of the account permission levels inside the app. Use "organizer" on the website and when describing the person in general copy.
- **Sign-up:** "sign-up" is the noun ("Sign-up open", "your sign-up"), "sign up" is the verb ("Sign up to volunteer"). Never "signup".
- **Package:** what an account pays for (Free, Schedule Command, Volunteer Command, Event Command) is a "package", never a "plan", in the app, emails, and database messages ("your Free package", "Event Command package"). Owner, 2026-12-06 (docs/design-decisions/2026-12-06-volunteer-event.md row 8).
- **Spots and volunteers:** "spots" for totals ("12 spots", "0 of 74 spots filled"); "volunteers" for people ("Volunteers per shift").
- **Items to bring:** what people sign up to bring to a volunteer event (food, supplies, donated goods, and things lent) is an "item", in "Items to bring" ("1 item not added", "Add an item", "Pick an item to bring"), never a "thing" or a "donation". Owner, 2026-12-06 (docs/design-decisions/2026-12-06-volunteer-event.md row 21).
- **Volunteers, not parents:** in volunteer events, the people signing up are "volunteers", never "parents", on the setup pages, the sign-up page, Publish, the published screen, and emails ("Volunteers sign up…", "Volunteers can't pick an item"). "Parent or guardian" stays where it means the adult responsible for a volunteer under 18. Owner decision 32 (docs/design-decisions/2026-12-06-volunteer-event.md).
- **Check, not tick:** a box is "checked" or "unchecked" ("Check one or both", "Check at least one"), never "ticked", in the app, emails, and code comments. Spec 2026-12-07, round 3.
- **US spelling:** "canceled", "canceling" (one l), never "cancelled". Spec 2026-12-07, round 3.
- **Hidden, not deleted:** jobs or items a volunteer event keeps but doesn't use right now are "hidden, not deleted" ("4 items are hidden, not deleted · Show them again"). Spec 2026-12-07, round 2.
- **Copy:** making a new event from an old one is "copy" ("Copy one of your events", "Copy event", "Copied from"), never "duplicate".

## Audiences

The core voice never changes. Only the leading details shift.

The site speaks to any group running events (owner, 2026-11-10, issue #235): schools stay the core, with
their own pages, but the home page, site title, and sign-up pages also welcome congregations, clubs,
nonprofits, and community groups. Keep "school" where the page is about schools.

- **Organizers of any group** (sign-up sheets, volunteer events, meetings): plain and reassuring. Be clear
  that organizers have an account and, after the pilot, pay to use it, while everyone joining from their
  link is never asked to make an account or shown ads

- **Band and choir directors:** practical and specific, proving it works on contest day
- **Teachers running specialized events** (theater, UIL academics, fairs): welcoming and jargon-free, showing it fits their event
- **Classroom teachers** (parties, parent-teacher conferences, campus visits): quick and light, focused on time saved and ease for parents
- **Administrators:** reassuring and concrete, focused on reliability, support, and less staff strain

## Website vs. in-app

- **Website:** written for the people who decide
- **In-app:** brief, direct, and calm for everyone using it on the day

## Support promise

"Supported" is a system, not a person on call.

- **The product supports first:** clear setup, in-app guidance, and event-day screens that prevent questions
- **Self-serve help:** short guides and answers for common questions
- **Real people behind it:** humans, not bots, with honest response times (we promise a reply within a day)
- **Extra care where it matters:** priority help for big events, possibly in a higher pricing tier

## Claims guardrails

- Promise real people, not instant or constant availability
- State response times honestly, and only ones we can keep
- Never promise "always," "24/7," or "anytime" support
- Avoid "privacy protected" until data practices are confirmed
- Use "no ads, no spam, emails used only for your event" instead
- Sponsor thank-yous aren't ads (owner, 2026-11-12): organizers can thank their own sponsors on their public event
  pages, and we never sell or place them. Where a page promises no ads and sponsors could come up, add the plain
  line, exactly (`SPONSOR_PROMISE` in `src/lib/sponsors.ts`): "Organizers can thank their own sponsors on their
  public event pages. Sponsors never show on sign-up or registration pages or in emails, and we never sell
  sponsorships or track who sees them." Never write "no ads anywhere": say "we never show ads"
- Name frustrations with other tools, never the competitors themselves. This holds for search pages too:
  the Volunteers and sign-ups page answers "alternative to [tool]" searches by naming what people dislike (ads,
  accounts, one person at a time), not the tool (owner, 2026-11-10)

## Navigation and structure

- Label paths by the task people are organizing, not their job title
- Administrators are the exception and are named directly
- The homepage routes and the specialized pages sell
- Every page ends with a clear next step, so no path is a dead end

## Homepage structure

1. **Hero**
   - Headline: *Events without the clipboards* (owner, 2026-11-10, issue #238)
   - Supporting line: *Volunteer and meeting sign-ups, contest registration, and community events, on public links, with no account needed to sign up* (owner, 2026-11-10)
   - Primary button: *Join the pilot*

2. **Router: "What are you organizing?"** (a card for each kind of event, each linking to its page, with
   Volunteers and sign-ups first: sign-up sheets are volunteer events, one kind with one page)
   - **Contests and festivals:** Schedules, rooms, judges, and buses in one place
   - **School events:** Theater, UIL academics, fairs, and more
   - **Classroom sign-ups:** Parties, conferences, and visits, ready in minutes
   - **For administrators:** Reliable events with less strain on your staff

3. **Built for the people running events** (three points)
   - **Organized:** sign-ups, schedules, and check-in in one place
   - **Supported:** guided setup, and real people, not bots, for the rest
   - **Respectful:** no account for families, volunteers, or visitors, and no ads or spam

4. **Classroom sign-ups**
   - Headline: *Sign-ups that respect everyone's time*
   - Supporting line: *Classroom parties, parent-teacher conferences, and campus visits on one simple page*
   - **One form for the whole family:** register every adult and every student at once
   - **One page, done:** no clicking through screen after screen
   - **No ads, no spam:** emails used for your event and nothing else

5. **How support works**
   - Describe the support system above: guidance built into the product, quick answers for common questions, and real people when you need them
   - No phone numbers, response-time promises, or "always available" language unless confirmed

6. **Closing call to action**
   - Primary: *Join the pilot*
   - Secondary: *Talk with us*
