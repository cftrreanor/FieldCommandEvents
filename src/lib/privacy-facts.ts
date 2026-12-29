import { CONFERENCES_PAGE, MEETINGS_PAGE, audiences } from "@/lib/audiences";
import { ADULT_SIGNS_UP_UNDER } from "@/lib/group-signup";

// The facts both privacy pages state (the Data privacy page and the Privacy Policy at /privacy): what's collected, the
// rules for volunteers under 18, when it's deleted, and who helps us run it. One list, so the two pages never disagree.
// Every statement must match what the database actually does; keep docs/DATA-PRIVACY.md in step.

export const collected = [
  {
    event: `${audiences.bands.name} and group festivals`,
    students: "None, only headcounts",
    adults:
      "Directors' and assistant directors' names, the head director's email address and phone number, the school's address and contact email, any accessibility or staging needs, and meal orders with an optional meal note",
  },
  {
    event: audiences.volunteers.name,
    students:
      "Volunteers under 18: their name with the last name cut to its initial (like Maya O.), their age as entered (to match shifts with a minimum age), and their own email address and phone number if whoever signs them up adds them. See the rules below",
    adults:
      "Volunteers' names, email addresses, and phone numbers, shift check-in times, and what they signed up to bring, and for anyone under 18, the name and email address of whoever signed them up and the words they confirmed",
  },
  { event: audiences.fairs.name, students: "None", adults: "Booth partners' contact name, email address, and phone number" },
  {
    event: audiences.parents.name,
    students: "Each child's name, teacher, and grade",
    adults:
      "Each adult's first and last name, the registering parent's email address and optional phone number, door check-in times and who checked each adult in, and whether a Host asked the door to send an adult to the front office (yes or no, with who set it and when, and no reason)",
  },
  {
    event: CONFERENCES_PAGE.name,
    students: "The child's name, the parent's optional note to the teacher, and whether the meeting took place",
    adults: "Up to four parents' names and email addresses, with optional phone numbers, and for phone calls, the number the teacher calls",
  },
  {
    event: MEETINGS_PAGE.name,
    students: "None asked for (anyone with the link can book, so a student may book for themselves)",
    adults: "Up to four people's names and email addresses, with optional phone numbers, an optional note about what to talk about, and for phone calls, the number to call",
  },
  {
    event: "Organizer, team, and director sign-in accounts",
    students: "None",
    adults: "Name, email address, optional phone number, and sign-in history",
  },
  {
    event: "Feedback and requests sent to us",
    students: "None asked for",
    adults:
      "Feedback: what you write, the page, your browser, an optional screenshot, and an email address for our reply. If you're signed in, your name and account are included. Requests from our website's pilot sign-up and pricing forms: name, email address, group name, and what you asked about. Requests from a sign-up offer page like /tmea: name, email address, school, an optional phone number, program, role, and the package picked, with no student information. The prize wheel at our convention booth: an adult's name, email address, school, what they do, an optional poll answer, and whether they want news from us",
  },
];

/** The rules for volunteers under 18, under the table (full sentences). */
export const underEighteen = [
  `Only an adult can sign up a volunteer under ${ADULT_SIGNS_UP_UNDER}. We go by the age entered on the form and don't ask for proof.`,
  `Volunteers ${ADULT_SIGNS_UP_UNDER} to 17 who sign up on their own give a parent or guardian's email and cell phone instead of their own.`,
  "An adult signing up someone under 18 can add that volunteer's own email and phone, or leave them out. A volunteer under 18 who signs up another volunteer under 18 gives that volunteer's own email.",
  "Whoever signs up someone under 18 confirms they're the parent or guardian, or have a parent or guardian's permission. A teen signing up alone confirms a parent or guardian said yes. We keep a record of that permanently, as proof of permission.",
];

/** What's deleted and when. Only the time (`when`) is bold; `note` is a plain sentence after it. */
export const deleted: { what: string; when: string; note?: string }[] = [
  {
    what: "Families' and children's details from visitor registration and check-in, including check-in times and front-office marks, and the visitor check-in report",
    when: "30 days after the event",
  },
  {
    what: "Parent-teacher conference and meeting bookings",
    when: "30 days after the conference or meeting, or for weekly hours, 30 days after each meeting, and right away when it's canceled",
  },
  {
    what: "Volunteers' details, including volunteers under 18: names, ages, email addresses, phone numbers, check-in times, and what they signed up to bring",
    when: "10 days after the event, or right away when they cancel everything they signed up for (once anyone they signed up has canceled too)",
  },
  {
    what: "A record of the permission given for each volunteer under 18: the volunteer's name with the last name cut to its initial, the event, the name and email address of whoever signed them up, the date and time, and the exact words they confirmed",
    when: "Kept permanently",
    note: "As proof of permission",
  },
  {
    what: "Only for organizers with volunteer tracking, and only for volunteers who signed up while it was on: adult volunteers' names, email addresses, and how many shifts they signed up for and checked in to (the organizer's volunteer history)",
    when: "2 years after their last event, or right away when the organizer removes them",
  },
  {
    what: "Each video booking's own meeting link and passcode, for organizers who connect Zoom or Google",
    when: "With the booking: 30 days after the meeting, or right away if the booking is canceled",
    note: "The meeting comes off the organizer's Zoom or Google account at the same time. If an organizer disconnects, meetings already made stay in their account for them to keep or delete",
  },
  { what: "Files shared with an event", when: "30 days after the event" },
  { what: "Booth partners' contact details", when: "15 months after the event" },
  {
    what: "Band and group directors' contact details, their accessibility and staging needs, and their meal note",
    when: "2 years after the event, or 30 days after it if the director asks",
    note: "So a contest can invite them back",
  },
  {
    what: "Feedback sent to us, including any screenshot",
    when: "1 year after it's sent",
    note: "The copies in our issue tracker and team email are deleted by hand once we've dealt with them",
  },
  { what: "An account sign-up nobody finished: the name, email address, school, role, package, and scrambled password", when: "7 days after it's started" },
  { what: "Requests from our website's pilot sign-up and pricing forms, and from a sign-up offer page like /tmea", when: "1 year after they're sent", note: "A request that became an account stays with the account" },
  {
    what: "Prize wheel at our convention booth: spins, claim codes, prize pages, drawing entries, and winners",
    when: "90 days after the convention",
    note: "The adult's name, email address, school, what they do, and poll answer stay with our requests for 1 year. Students' spins and poll answers are counted without anything about who they are",
  },
  { what: "Records of the emails we sent", when: "14 to 180 days after sending, or sooner when the details they were about are deleted" },
  { what: "Organizer and team sign-in accounts and their sign-in history", when: "90 days after the organizer's account is closed" },
  { what: "Directors' sign-in accounts", when: "With their contact details, unless they also help run an event, or when they ask" },
  {
    what: "Totals without names for visitor days: how many families, adults, and children registered, how many adults checked in, and how many were sent to the front office",
    when: "Kept with the event",
  },
  { what: "A closed account and everything in it, except the permission records for volunteers under 18", when: "90 days after it's closed" },
];

export const providers = [
  { name: "Supabase", does: "Database, sign-in, and file storage" },
  { name: "Vercel", does: "Hosts the website and app, with short-term logs" },
  { name: "Resend", does: "Sends confirmation and reminder emails" },
  {
    name: "Sentry",
    does: "Tells us when something breaks. Email addresses, phone numbers, private links, form contents, and any records quoted in an error message are removed first",
  },
  { name: "Cloudflare Turnstile", does: "The “not a robot” check on public forms, using the visitor's IP address and browser signals" },
  {
    name: "GitHub",
    does: "Tracks feedback we're working on. It gets what someone wrote, the page, the kind of device, and whether they were signed in, with their role, never their name, email address, or screenshot",
  },
  {
    name: "Zoom",
    does: "Only for organizers who connect their Zoom account: makes a separate meeting for each video booking. It gets the organizer's name, the meeting's time and length, and its settings, never a family's, a child's, or a guest's name or contact details",
  },
  {
    name: "Google Calendar and Meet",
    does: "Only for organizers who connect their Google account: a private event in their calendar with its own Meet link for each video booking. It gets the organizer's name, the meeting's time and length, never a family's, a child's, or a guest's name or contact details",
  },
  { name: "Google Maps Platform", does: "Venue address search for organizers, with no personal information" },
];
