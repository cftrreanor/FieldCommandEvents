// The emails the app sends on its own whose wording an admin can change
// (20261227000000_system_emails.sql). Each one's subject, heading, message and
// button text can be replaced from /admin/emails; links, times, calendar
// invites and the footer stay in the code. With nothing saved, the code's
// built-in wording goes out unchanged. Client-safe: the editor uses it too.

export type SystemEmailField = { key: string; label: string; sample: string };

export type SystemEmailText = {
  subject: string;
  heading: string;
  /** Paragraphs, separated by a blank line. */
  body: string;
  /** Blank: the built-in button text. */
  button_label: string | null;
  /** The sentences added when they apply, and the footer, by part key (owner EE1). A missing key: the starting words. */
  parts?: Record<string, string>;
};

/**
 * A sentence the email adds only in some cases (or its footer), editable on its own (owner EE1–EE3). Blank leaves it
 * out, unless it's required.
 */
export type SystemEmailPart = {
  key: string;
  /** Its name in the editor, matching its preview case ("Calendar note: One shift"). */
  label: string;
  /** When it goes out, in plain words. */
  when: string;
  required?: boolean;
  starting: string;
  /** "footer": edited under "Button and footer", not in the folded section. */
  place?: "footer";
  /** Fixed words that always follow it, shown under its box (not editable). */
  then?: string;
};

export type PreviewRow = { title: string; detail: string };
/** One piece of the preview, in the order the email sends it. */
export type PreviewBlock =
  | { kind: "body" }
  | { kind: "part"; key: string }
  | { kind: "fixed"; text: string }
  | { kind: "rows"; rows: PreviewRow[] }
  | { kind: "button"; label: string }
  | { kind: "footer"; part?: string; tail?: string };
/** A case the preview can show: its own sample details and what the email holds then. */
export type PreviewCase = { key: string; label: string; vars?: Record<string, string>; blocks: PreviewBlock[] };

export type SystemEmail = {
  key: string;
  group: string;
  name: string;
  /** Who gets it and when, in plain words. */
  description: string;
  fields: SystemEmailField[];
  /** Fields the email can't go out without (somewhere in the subject, heading or message). */
  required: string[];
  /** Fields that can't go in the subject (a child's name: our sent-email log keeps subjects). */
  private?: string[];
  /** The built-in wording, written with fields. */
  starting: SystemEmailText & { button_label: string | null };
  /** Lines the code always adds after the message (shown in the preview, not editable). */
  locked: string[];
  /** Sentences added when they apply, and the footer, each editable (owner EE1). */
  parts?: SystemEmailPart[];
  /** The preview's cases, showing the real email with sample details. Without them, the old preview with locked lines. */
  cases?: PreviewCase[];
};

const inviteFields: SystemEmailField[] = [
  { key: "inviter", label: "Who invited them (name and organization)", sample: "Jordan Lee from Lakeside HS Band Boosters" },
  { key: "organization", label: "Organization", sample: "Lakeside HS Band Boosters" },
  { key: "event_name", label: "Event name", sample: "Lakeside Marching Classic" },
  { key: "event_when", label: "Event dates and venue", sample: "Oct 24, 2026 at Lakeside Stadium" },
  { key: "event_day", label: "The big day (contest day or the event day)", sample: "contest day" },
];
const inviteLocked = [
  "Tap the button to accept. There's no password: it signs you in as {their email}, and sets up your account if you don't have one yet.",
];

const bookingFields: SystemEmailField[] = [
  { key: "who", label: "Family or person who booked", sample: "The Rivera family (Sam Rivera)" },
  { key: "when", label: "Meeting date and time", sample: "Tue, Nov 3, 4:10–4:25 PM" },
  { key: "kind", label: "conference or meeting", sample: "conference" },
  { key: "event_name", label: "Event name", sample: "Fall conferences" },
];

const familyFields: SystemEmailField[] = [
  { key: "first_name", label: "Their first name", sample: "Maria" },
  { key: "teacher", label: "Teacher or organizer", sample: "Ms. Ruiz" },
  { key: "kind", label: "conference or meeting", sample: "conference" },
  { key: "when", label: "Meeting date and time", sample: "Tue, Nov 3 · 4:10–4:25 PM" },
  { key: "event_name", label: "Event name", sample: "Fall conferences" },
  { key: "child", label: "Child's name (blank when not asked)", sample: "Ava" },
  { key: "about_child", label: "“about” and the child's name (blank when not asked)", sample: "about Ava" },
  { key: "for_child", label: "“for” and the child's name (blank when not asked)", sample: "for Ava" },
];
const childFields = ["child", "about_child", "for_child"];
const bookingRows = "Then: when, where, who's coming, and the privacy promise";
const calendarRemoved = "If you added our calendar invite, it will be removed from your calendar (in Gmail, you may need to open this email first).";
const organizerNote = "Your note, if you added one when you rescheduled or canceled";
const bookingDeleted = "Your booking details (their contact details, note, and any child's name) have been deleted.";

/** Every email about a canceled event (RL3, RL7). */
const canceledFields: SystemEmailField[] = [
  { key: "first_name", label: "Their first name", sample: "Maria" },
  { key: "event_name", label: "Event name", sample: "Spring Carnival" },
  { key: "event_when", label: "Event dates", sample: "Sat, Apr 15, 2028" },
  { key: "organizer", label: "The organization", sample: "Westfield PTO" },
];
const canceledNote = "The host's note, if they added one when they canceled";
const canceledReply = "“Questions? Reply to this email to reach Dana.” when replies are on";

const visitFields: SystemEmailField[] = [
  { key: "first_name", label: "Their first name", sample: "Maria" },
  { key: "event_name", label: "Event name", sample: "Lakeside visitor day" },
  { key: "when", label: "Date and time", sample: "Nov 12, 2026, 9:00–11:00 AM" },
];
/** The photo ID line (lib/parents ID_REMINDER): always in school visit emails. */
const idReminder = "Bring a valid government-issued photo ID (driver's license, state ID, or passport). You won't be let in without it.";

// The visitor check-in report emails to Hosts and Co-hosts (lib/visitor-report-emails.ts). Never family names.
const reportFields: SystemEmailField[] = [
  { key: "event_name", label: "Event name", sample: "Fall Family Lunch" },
  { key: "deadline", label: "The day the report is deleted", sample: "Sun, Jan 3" },
];
const reportCountFields: SystemEmailField[] = [
  { key: "checked_in", label: "How many adults checked in", sample: "42" },
  { key: "adults", label: "How many adults registered", sample: "57" },
];
export const REPORT_HOW_TO_SAVE = "Print it, save it as a PDF, or download the spreadsheet.";
export const REPORT_NO_NAMES = "No family names are in this email. The link asks you to sign in.";

const volunteerFields: SystemEmailField[] = [
  { key: "first_name", label: "Their first name", sample: "Sam" },
  { key: "event_name", label: "Event name", sample: "Lakeside Marching Classic" },
  { key: "at_venue", label: "“at” and the venue (blank when there's none)", sample: "at Lakeside Stadium" },
];
const itemFields: SystemEmailField[] = [
  { key: "first_name", label: "Their first name", sample: "Sam" },
  { key: "event_name", label: "Event name", sample: "Fall Fair" },
  { key: "to_venue", label: "“to” and the venue (blank when there's none)", sample: "to Cedar Ridge Elementary" },
];

const directorFields: SystemEmailField[] = [
  { key: "band_name", label: "Band or group name", sample: "Lakeside HS Marching Band" },
  { key: "school", label: "School", sample: "Lakeside High School" },
  { key: "event_name", label: "Event name", sample: "Lakeside Marching Classic" },
];
const timeRows = "Then: their order, warm-up, ready position, performance time, and the venue";
const roomRows = "Then: each room and time, and the venue";

const fileFields: SystemEmailField[] = [
  { key: "file_name", label: "The file's name", sample: "Parking map" },
  { key: "a_change", label: "“a new” or “an updated”", sample: "a new" },
  { key: "change", label: "new or updated", sample: "new" },
  { key: "event_name", label: "Event name", sample: "Lakeside Marching Classic" },
  { key: "event_date", label: "Event date", sample: "Sat, Oct 24, 2026" },
];

// ---- The Volunteers emails' sentences and preview cases (owner EE1–EE3) ----
// The starting words below are the words the emails send today (src/lib/volunteer-emails.ts reads them from here).
export const CAL_ONE = "The calendar invite in this email keeps your calendar up to date if anything changes.";
export const CAL_SEVERAL = "Each shift gets its own email with a calendar invite, which keeps your calendar up to date if anything changes.";
export const CAL_ONE_ITEMS = "The calendar invite in this email is for your shift. What you're bringing gets its own email with a calendar invite for the event day.";
export const CAL_SEVERAL_ITEMS = "Each shift, and what you're bringing, gets its own email with a calendar invite.";
export const ITEMS_CALENDAR_TIP =
  "This calendar invite is for the event day. It updates if what you're bringing changes or the organizer changes the day or place.";
export const UPDATED_TIP = "If you added our calendar invite, it updates automatically. If you added a copy to another calendar, please update it yourself.";
export const REMOVED_TIP =
  "If you added our calendar invite, it will be removed from your calendar (in Gmail, you may need to open this email first). If you added a copy to another calendar, please delete it.";
/** A sign-up made on a sign-up kiosk (issue 491): nothing was kept on that shared device. */
export const SHARED_DEVICE_NOTE =
  "You signed up on a shared sign-up device, so nothing was saved on it. Keep this email: it's how you change or cancel your sign-up.";
export const GROUP_NOTE_EMAILED = "Anyone with an email gets their own confirmation.";
/** After "You also signed up …": what happens for people with no email of their own. `some`: some others did give one. */
export const groupNoteNotEmailed = (some: boolean) =>
  `${some ? "For anyone without an email, we'll" : "We'll"} send you their reminder the day before, and you can change or cancel their shifts with the button below.`;
const GROUP_NOTE_NOT_EMAILED_SOME = groupNoteNotEmailed(true);
const GROUP_NOTES_THEN = `Then, depending on who gave an email: “${GROUP_NOTE_EMAILED}” and “${groupNoteNotEmailed(false)}”`;

const SHIFT_1: PreviewRow = {
  title: "Concessions · 4:00–6:00 PM",
  detail: "Sat, Oct 24, 2026 · 4:00 – 6:00 PM\nWhere: Lakeside Stadium, 1200 Lake Dr\nReport to: Snack stand by Gate B\nCoordinator: Pat Moreno",
};
const SHIFT_2: PreviewRow = { title: "Setup crew · 2:00–4:00 PM", detail: "Sat, Oct 24, 2026 · 2:00 – 4:00 PM\nWhere: Lakeside Stadium, 1200 Lake Dr\nReport to: Field house" };
const THEIR_SHIFT: PreviewRow = { title: "Riley E. · Concessions · 4:00–6:00 PM", detail: "Sat, Oct 24, 2026 · 4:00 – 6:00 PM\nAdd to calendar: Google · Apple · Outlook" };
const ITEM_1: PreviewRow = { title: "Bake sale · Brownies", detail: "Drop off at the bake sale table by 3:30 PM" };
const ITEM_2: PreviewRow = { title: "Bake sale · Lemonade (2 gallons)", detail: "Drop off at the bake sale table by 3:30 PM" };

function signupCase(cal: string, label: string, rows: PreviewRow[], vars: Record<string, string>, extra: PreviewBlock[] = []): PreviewCase {
  return {
    key: label.toLowerCase().replace(/[^a-z]+/g, "_"),
    label,
    vars,
    blocks: [
      { kind: "body" },
      ...extra,
      { kind: "part", key: cal },
      { kind: "rows", rows },
      { kind: "button", label: vars.shifts === "sign-up" ? "View or cancel my sign-up" : "View or cancel my shifts" },
      { kind: "footer", part: "footer", tail: `This link is just for you; anyone you forward it to can view and cancel your ${vars.shifts ?? "shifts"}.` },
    ],
  };
}
function reminderCase(label: string, rows: PreviewRow[], vars: Record<string, string>, theirs = false): PreviewCase {
  return {
    key: label.toLowerCase().replace(/[^a-z]+/g, "_"),
    label,
    vars,
    blocks: [
      { kind: "body" },
      ...(theirs ? [{ kind: "part", key: "theirs" } as PreviewBlock] : []),
      { kind: "fixed", text: "Concessions: Wear closed-toe shoes. Aprons are in the snack stand." },
      { kind: "part", key: "leads" },
      { kind: "part", key: "cancel" },
      { kind: "rows", rows },
      { kind: "button", label: theirs ? "View or cancel shifts" : "View or cancel my shifts" },
      { kind: "footer", part: "footer" },
    ],
  };
}
function itemsSignupCase(label: string, group: boolean, shared = false): PreviewCase {
  return {
    key: shared ? "kiosk" : group ? "group" : "items",
    label,
    blocks: [
      { kind: "body" },
      ...(group
        ? ([{ kind: "part", key: "group" }, { kind: "fixed", text: GROUP_NOTE_EMAILED }] as PreviewBlock[])
        : []),
      { kind: "part", key: "calendar" },
      ...(shared ? ([{ kind: "part", key: "shared_device" }] as PreviewBlock[]) : []),
      { kind: "rows", rows: group ? [ITEM_1, { title: "Jordan L.", detail: "Concessions · 4:00–6:00 PM" }] : [ITEM_1, ITEM_2] },
      { kind: "button", label: "View or cancel my sign-ups" },
      { kind: "footer", part: "footer", tail: "Keep this link private. Anyone who has it can change your sign-ups." },
    ],
  };
}

function addedCase(label: string, rows: PreviewRow[], vars: Record<string, string>): PreviewCase {
  return {
    key: label.toLowerCase().replace(/[^a-z]+/g, "_"),
    label,
    vars,
    blocks: [
      { kind: "body" },
      { kind: "rows", rows: rows.map((r) => ({ ...r, detail: `${r.detail}\nChange my sign-up · Cancel my sign-up` })) },
      { kind: "button", label: "View my sign-up" },
      { kind: "footer", part: "footer", tail: "This link is just for you; anyone you forward it to can change and cancel your sign-up." },
    ],
  };
}
function contactCase(label: string, rows: PreviewRow[], vars: Record<string, string>): PreviewCase {
  return {
    key: label.toLowerCase().replace(/[^a-z]+/g, "_"),
    label,
    vars,
    blocks: [
      { kind: "body" },
      { kind: "fixed", text: "Concessions: Wear closed-toe shoes. Aprons are in the snack stand." },
      { kind: "part", key: "leads" },
      { kind: "part", key: "cancel" },
      { kind: "rows", rows },
      { kind: "button", label: "Change or cancel their shifts" },
      { kind: "footer", part: "footer" },
    ],
  };
}

const boothFields: SystemEmailField[] = [
  { key: "a_prize", label: "The prize, in a sentence", sample: "a tote bag" },
  { key: "prize", label: "The prize", sample: "tote bag" },
  { key: "booth", label: "The booth", sample: "Booth 1234" },
  { key: "pick_up_by", label: "When to pick it up by", sample: "5:00 PM today" },
];
const boothDrawingFields: SystemEmailField[] = [
  { key: "drawing", label: "The next drawing", sample: "today's 3:00 PM drawing" },
  { key: "entries", label: "How many entries they have", sample: "2 entries" },
  { key: "last_day", label: "The convention's last day", sample: "Saturday, February 13" },
];
const boothFooter: SystemEmailPart = {
  key: "footer",
  label: "Footer",
  when: "Always, at the end",
  place: "footer",
  starting: "Your prize page link is just for you. It works through {{last_day}}.",
};
const boothCalendar: SystemEmailPart[] = [
  { key: "calendar", label: "Calendar", when: "While there's more than one drawing to come", starting: "The drawing times are attached, so you can add them to your calendar." },
  { key: "calendar_last", label: "Calendar, last drawing", when: "While there's one drawing to come", starting: "The last drawing is attached, so you can add it to your calendar." },
];
const boothCases: PreviewCase[] = [
  { key: "drawing", label: "With drawings coming up", blocks: [{ kind: "body" }, { kind: "part", key: "drawing" }, { kind: "part", key: "calendar" }, { kind: "button", label: "Open my prize page" }, { kind: "fixed", text: "Add the next drawing to Google Calendar" }, { kind: "footer", part: "footer" }] },
  { key: "last", label: "With one drawing left", blocks: [{ kind: "body" }, { kind: "part", key: "drawing" }, { kind: "part", key: "calendar_last" }, { kind: "button", label: "Open my prize page" }, { kind: "fixed", text: "Add the next drawing to Google Calendar" }, { kind: "footer", part: "footer" }] },
  { key: "none", label: "After the last drawing", blocks: [{ kind: "body" }, { kind: "button", label: "Open my prize page" }, { kind: "footer", part: "footer" }] },
];

export const SYSTEM_EMAILS: SystemEmail[] = [
  {
    key: "booth_prize",
    group: "Our booth",
    name: "Prize page, after a spin",
    description: "Goes to an adult who spins the wheel at our booth and wins, right away. The button opens their own prize page. Sent again if they fill in the form a second time that day.",
    fields: [...boothFields, ...boothDrawingFields],
    required: [],
    starting: {
      subject: "Your prize from {{brand}}: {{prize}}",
      heading: "You won {{a_prize}}",
      body: "Open your prize page and show the code at {{booth}} by {{pick_up_by}} to pick it up.",
      button_label: "Open my prize page",
    },
    locked: [],
    parts: [
      {
        key: "drawing",
        label: "Drawing",
        when: "While there's a drawing still to come",
        starting: "You're also in {{drawing}} for an Event Day Kit, with {{entries}}. You must be present to win.",
      },
      ...boothCalendar,
      boothFooter,
    ],
    cases: boothCases,
  },
  {
    key: "booth_prize_laptop",
    group: "Our booth",
    name: "Prize page, after a spin on our laptop",
    description: "Goes to an adult who spins the wheel on our booth laptop and wins. They already have the prize, so it's about their prize page. If the laptop was offline, it goes when it's back online.",
    fields: [...boothFields.filter((f) => f.key !== "pick_up_by"), ...boothDrawingFields],
    required: [],
    starting: {
      subject: "Your prize from {{brand}}: {{prize}}",
      heading: "You won {{a_prize}}",
      body: "Thanks for spinning the wheel at {{booth}}. Your prize page has your entries and the next drawing.",
      button_label: "Open my prize page",
    },
    locked: [],
    parts: [
      {
        key: "drawing",
        label: "Drawing",
        when: "While there's a drawing still to come",
        starting: "You're in {{drawing}} for an Event Day Kit, with {{entries}}. You must be present to win.",
      },
      ...boothCalendar,
      boothFooter,
    ],
    cases: boothCases,
  },
  {
    key: "booth_out",
    group: "Our booth",
    name: "Prize page, when we're out of prizes",
    description: "Goes to an adult who spins the wheel at our booth when no prizes are left that day, right away. The button opens their own prize page.",
    fields: boothDrawingFields,
    required: [],
    starting: {
      subject: "Your prize page from {{brand}}",
      heading: "We ran out of prizes for today",
      body: "Sorry, it was a busy day at the booth. Your prize page says when you can spin again.",
      button_label: "Open my prize page",
    },
    locked: [],
    parts: [
      {
        key: "drawing",
        label: "Drawing",
        when: "While there's a drawing still to come",
        starting: "You're still in {{drawing}} for an Event Day Kit, with {{entries}}. You must be present to win.",
      },
      ...boothCalendar,
      boothFooter,
    ],
    cases: boothCases,
  },
  {
    key: "booth_winner",
    group: "Our booth",
    name: "Your name was drawn",
    description: "Goes to a timed winner of the Event Day Kit drawing, right when their name is drawn. They have about 10 minutes to reach the booth. An immediate winner gets no email.",
    fields: [
      { key: "booth", label: "The booth", sample: "Booth 1234" },
      { key: "come_by", label: "When to be there by", sample: "3:12 PM" },
      { key: "last_day", label: "The convention's last day", sample: "Saturday, February 13" },
    ],
    required: ["come_by"],
    starting: {
      subject: "Your name was drawn: come to {{booth}} by {{come_by}}",
      heading: "Your name was drawn",
      body: "We drew your name for the Event Day Kit. Come to {{booth}} by {{come_by}} to get it.",
      button_label: "Open my prize page",
    },
    locked: [],
    parts: [
      {
        key: "late",
        label: "If they can't make it",
        when: "While there's another day of drawings",
        starting: "If you can't make it in time, the kit goes to someone else. You'll still be in tomorrow's drawing.",
      },
      { key: "late_last", label: "If they can't make it, on the last day", when: "On the last day", starting: "If you can't make it in time, the kit goes to someone else." },
      boothFooter,
    ],
    cases: [
      { key: "late", label: "With another day to come", blocks: [{ kind: "body" }, { kind: "part", key: "late" }, { kind: "button", label: "Open my prize page" }, { kind: "footer", part: "footer" }] },
      { key: "last", label: "On the last day", blocks: [{ kind: "body" }, { kind: "part", key: "late_last" }, { kind: "button", label: "Open my prize page" }, { kind: "footer", part: "footer" }] },
    ],
  },
  {
    key: "booth_day",
    group: "Our booth",
    name: "The day's results, to you",
    description: "Goes to the support inbox and every admin about 30 minutes after the booth closes each convention day. A day nobody stopped by gets none.",
    fields: [
      { key: "offer", label: "The convention", sample: "TMEA 2027" },
      { key: "day", label: "The day", sample: "Thursday" },
      { key: "people", label: "How many people spun", sample: "182 people" },
      { key: "leads", label: "How many adults", sample: "64 leads" },
      { key: "students", label: "How many students", sample: "118 students" },
    ],
    required: [],
    starting: { subject: "{{offer}}, {{day}}: {{leads}} and {{students}}", heading: "{{day}} at the booth", body: "{{people}} spun the wheel today.", button_label: "See today's leads" },
    locked: [],
    cases: [
      {
        key: "day",
        label: "After closing",
        blocks: [
          { kind: "body" },
          { kind: "fixed", text: "62 of them are in Friday's drawing at 3:00 PM." },
          {
            kind: "rows",
            rows: [
              { title: "Leads: 64", detail: "58 new · 41 asked for news and tips · 6 booked a call" },
              { title: "Students: 118", detail: "Counted, with no names" },
              { title: "Prizes handed out: 171", detail: "11 went back on the wheel at closing" },
              { title: "Event Day Kit winners", detail: "Dana Whitfield · Cedar Ridge High School" },
              { title: "What would make contest day better?", detail: "Shorter waits between events: 61\nKnowing the schedule sooner: 48" },
              { title: "Need a look", detail: "Sam Ortiz · Oak Hill High School: we couldn't email their prize page" },
            ],
          },
          { kind: "button", label: "See today's leads" },
          { kind: "fixed", text: "Download the poll answers" },
        ],
      },
    ],
  },
  {
    key: "host_invitation",
    group: "Hosts",
    name: "Host invitation",
    description: "Goes to a new host when you invite them from the pipeline without picking an email template.",
    fields: [
      { key: "first_name", label: "Their first name", sample: "Jordan" },
      { key: "name", label: "Their full name", sample: "Jordan Lee" },
      { key: "email", label: "Their email address", sample: "jordan@example.com" },
      { key: "organization", label: "Organization", sample: "Lakeside HS Band Boosters" },
      { key: "plan", label: "Package and free period", sample: "Schedule Command (free pilot)" },
      { key: "free_until", label: "Last free day", sample: "Jun 30, 2027" },
    ],
    required: ["email"],
    starting: {
      subject: "Your {{brand}} host invitation",
      heading: "You're invited to host on {{brand}}",
      body: "Hi {{first_name}}. Your pilot spot is ready. Tap the button below to set up your account and create your first event.\n\nThere's no password to remember: the button signs you in as {{email}}. It works for 7 days. After that, sign in with this email address and we'll email you a sign-in link.",
      button_label: "Set up my account",
    },
    locked: [],
  },
  {
    key: "free_period_ending",
    group: "Hosts",
    name: "Free period ends in two weeks",
    description:
      "Goes to an account's Account Host 14 days before its free pilot or trial ends (the daily job), once for each last free day. Not for Free Teacher, which has no end date. The website promises it: \"we'll email you before your free period ends.\" Replies come to the support address.",
    fields: [
      { key: "first_name", label: "Their first name", sample: "Jordan" },
      { key: "organization", label: "Account name", sample: "Grace Church Youth Group" },
      { key: "plan", label: "pilot or trial", sample: "pilot" },
      { key: "free_until", label: "Last free day", sample: "Fri, Jan 1, 2027" },
    ],
    required: ["free_until"],
    starting: {
      subject: "Your free {{plan}} on {{brand}} lasts through {{free_until}}",
      heading: "Your free {{plan}} lasts through {{free_until}}",
      body: "Hi {{first_name}}. The free {{plan}} for {{organization}} on {{brand}} lasts through {{free_until}}.\n\nAfter that, events you've published stay live, and your team stays as it is. New events publish under the Free package until you choose a package. Nothing renews or charges on its own.\n\nReply to this email, and a person on our team will help you choose the package that fits the events you run.",
      button_label: "Go to your dashboard",
    },
    locked: [],
  },
  {
    key: "payment_receipt",
    group: "Payments",
    name: "Receipt: a year, an upgrade, or a pass",
    description: "Goes to the Account Host as soon as a yearly payment, a switch, or an event pass is paid by card or bank account. It's their receipt: Stripe sends none.",
    fields: [
      { key: "headline", label: "What happened", sample: "Event Command is on" },
      { key: "what", label: "What it means for them", sample: "Westfield PTO keeps everything the free period includes through Jun 30, 2027, then your paid year of Event Command starts." },
      { key: "organization", label: "Account name", sample: "Westfield PTO" },
      { key: "package", label: "Package or pass", sample: "Event Command" },
      { key: "amount", label: "Total paid, with tax", sample: "$1,082.50" },
    ],
    required: ["headline"],
    starting: {
      subject: "Your receipt: {{headline}}",
      heading: "{{headline}}",
      body: "Thanks for paying. This email is your receipt. {{what}}",
      button_label: "Go to Account",
    },
    locked: ["Then: what they bought, its dates, the amount with sales tax, the card, and when a renewal reminder comes", "Yearly is paid once and never renews on its own."],
  },
  {
    key: "monthly_receipt",
    group: "Payments",
    name: "Receipt: monthly",
    description: "Goes to the Account Host after each monthly charge. It's their receipt: Stripe sends none.",
    fields: [
      { key: "amount", label: "Total charged, with tax", sample: "$135.31" },
      { key: "covers", label: "The month, or its days", sample: "April" },
      { key: "dates", label: "The days it covers", sample: "Apr 1, 2028 through Apr 30, 2028" },
      { key: "organization", label: "Account name", sample: "Westfield PTO" },
      { key: "package", label: "Package", sample: "Event Command" },
      { key: "card", label: "The card", sample: "Visa ending 4242" },
    ],
    required: ["amount"],
    starting: {
      subject: "{{amount}} charged for {{covers}}",
      heading: "{{amount}} charged for {{covers}}",
      body: "We charged {{amount}} to {{card}} for {{organization}}: {{package}}, {{dates}}.",
      button_label: "Go to Account",
    },
    locked: [
      "Then: the price, sales tax, total, and the next charge",
      "Switch to yearly by {two days after the charge} and this charge counts toward it, with a link",
      "Charged each month until you cancel. Change or cancel on your Account page.",
    ],
  },
  {
    key: "payment_coming",
    group: "Payments",
    name: "A saved card is charged in 7 days",
    description: "Goes to the Account Host 7 days before the first charge to a card they saved, yearly or monthly.",
    fields: [
      { key: "charge", label: "First charge, or charge", sample: "first charge" },
      { key: "amount", label: "Total, with tax", sample: "$135.31" },
      { key: "date", label: "The day of the charge", sample: "Jul 1, 2027" },
      { key: "package", label: "Package", sample: "Event Command" },
      { key: "organization", label: "Account name", sample: "Westfield PTO" },
    ],
    required: ["date"],
    starting: {
      subject: "Your {{charge}} is on {{date}}",
      heading: "Your {{charge}} is on {{date}}",
      body: "Your {{charge}} for {{package}} is {{amount}} on {{date}}. Nothing to do if that's right. Change or cancel on your Account page.",
      button_label: "Go to Account",
    },
    locked: ["Then: the dates it covers, the amount with sales tax, the card, and what happens after", "Yearly is paid once and never renews on its own."],
  },
  {
    key: "card_failed",
    group: "Payments",
    name: "Card didn't go through",
    description: "Goes to the Account Host the day a monthly charge, or a saved card's year, doesn't go through. They have 14 days, and nothing switches off before then.",
    fields: [
      { key: "package", label: "Package", sample: "Event Command" },
      { key: "until", label: "Last day to pay", sample: "Apr 14, 2028" },
      { key: "amount", label: "Total, with tax", sample: "$135.31" },
      { key: "charged_on", label: "The day of the charge", sample: "Apr 1, 2028" },
      { key: "organization", label: "Account name", sample: "Westfield PTO" },
    ],
    required: ["until"],
    starting: {
      subject: "Your charge didn't go through",
      heading: "Your charge didn't go through",
      body: "Nothing switches off. Update your card by {{until}} to keep {{package}}. We'll try the card again in the meantime.",
      button_label: "Update card",
    },
    locked: ["Then: the charge, the card, and the last day to update it", "If it isn't paid by then, their package stops and the account moves to Free. Nothing is owed for those days."],
  },
  {
    key: "card_failed_reminder",
    group: "Payments",
    name: "Card didn't go through: a week later",
    description: "Goes to the Account Host 7 days before a failed charge's time runs out, if it still isn't paid.",
    fields: [
      { key: "until", label: "Last day to pay", sample: "Apr 14, 2028" },
      { key: "amount", label: "Total, with tax", sample: "$135.31" },
      { key: "charged_on", label: "The day of the charge", sample: "Apr 1, 2028" },
      { key: "package", label: "Package", sample: "Event Command" },
      { key: "organization", label: "Account name", sample: "Westfield PTO" },
    ],
    required: ["until"],
    starting: {
      subject: "Update your card by {{until}}",
      heading: "Update your card by {{until}}",
      body: "Your {{amount}} charge on {{charged_on}} still hasn't gone through. Nothing has switched off.",
      button_label: "Update card",
    },
    locked: ["Then: the charge, the card, and the last day to update it", "If it isn't paid by then, their package stops and the account moves to Free. Nothing is owed for those days."],
  },
  {
    key: "moved_to_free",
    group: "Payments",
    name: "Moved to Free: the card wasn't paid",
    description: "Goes to the Account Host when a failed charge isn't paid within 14 days and the account moves to Free.",
    fields: [
      { key: "organization", label: "Account name", sample: "Westfield PTO" },
      { key: "package", label: "Package", sample: "Event Command" },
      { key: "charged_on", label: "The day of the charge", sample: "Apr 1, 2028" },
      { key: "until", label: "Last day to pay", sample: "Apr 14, 2028" },
    ],
    required: ["organization"],
    starting: {
      subject: "{{organization}} is on Free now",
      heading: "{{organization}} is on Free now",
      body: "Your {{charged_on}} charge wasn't paid by {{until}}, so {{package}} stopped. Nothing is owed.\n\nTo publish your next event or add to your team, get {{package}} again.",
      button_label: "Get {{package}} again",
    },
    locked: ["Then: what stops, from their real package and team", "Yearly or monthly, on the next page. Monthly restarts with a charge that day."],
  },
  {
    key: "year_ended",
    group: "Payments",
    name: "Moved to Free: the year ended",
    description: "Goes to the Account Host the day after a paid year ends without a renewal.",
    fields: [
      { key: "organization", label: "Account name", sample: "Westfield PTO" },
      { key: "package", label: "Package", sample: "Event Command" },
      { key: "ended_on", label: "Last day of the year", sample: "Jun 30, 2028" },
    ],
    required: ["organization"],
    starting: {
      subject: "{{organization}} is on Free now",
      heading: "{{organization}} is on Free now",
      body: "{{package}} ended on {{ended_on}}. To publish your next event or add to your team, renew {{package}}.",
      button_label: "Renew {{package}}",
    },
    locked: ["Then: what stops, from their real package and team", "Yearly or monthly, on the next page. A new year starts the day you pay."],
  },
  {
    key: "year_ending",
    group: "Payments",
    name: "Renewal reminder",
    description: "Goes to the Account Host a month before a paid year ends. Yearly never renews on its own.",
    fields: [
      { key: "organization", label: "Account name", sample: "Westfield PTO" },
      { key: "package", label: "Package", sample: "Event Command" },
      { key: "ends_on", label: "Last day of the year", sample: "Jun 30, 2028" },
    ],
    required: ["ends_on"],
    starting: {
      subject: "{{package}} ends {{ends_on}}",
      heading: "{{package}} ends {{ends_on}}",
      body: "{{organization}}'s {{package}} is paid through {{ends_on}}. Yearly doesn't renew on its own, so renew by then to keep it.",
      button_label: "Renew {{package}}",
    },
    locked: ["Then: what stops, from their real package and team", "Yearly or monthly, on the next page."],
  },
  {
    key: "monthly_canceled",
    group: "Payments",
    name: "Monthly canceled",
    description: "Goes to the Account Host right after they cancel monthly.",
    fields: [
      { key: "date", label: "The day they canceled", sample: "Mar 20, 2028" },
      { key: "stays", label: "What happens now", sample: "There are no more charges, and Event Command stays on through Mar 31, 2028." },
      { key: "package", label: "Package", sample: "Event Command" },
      { key: "organization", label: "Account name", sample: "Westfield PTO" },
    ],
    required: ["stays"],
    starting: {
      subject: "Monthly canceled",
      heading: "Monthly canceled",
      body: "You canceled monthly on {{date}}. {{stays}}",
      button_label: "Go to Account",
    },
    locked: ["Then: what stops, from their real package and team", "Want to keep it? Restart monthly or pay yearly from your Account page."],
  },
  {
    key: "payment_refunded",
    group: "Payments",
    name: "Refunded",
    description: "Goes to the Account Host when a refund is on its way back to the card or bank account that paid.",
    fields: [
      { key: "amount", label: "Total, with tax", sample: "$135.31" },
      { key: "date", label: "The day of the refund", sample: "Jan 9, 2028" },
      { key: "parts", label: "Price and sales tax", sample: "$125.00 plus $10.31 sales tax" },
      { key: "card", label: "Where it went back to", sample: "Visa ending 4242" },
      { key: "organization", label: "Account name", sample: "Westfield PTO" },
    ],
    required: ["amount"],
    starting: {
      subject: "Refunded on {{date}}",
      heading: "Refunded on {{date}}",
      body: "{{amount}} ({{parts}}) went back to {{card}}. Banks usually show it within 5 to 10 business days.",
      button_label: "Go to Account",
    },
    locked: ["Then: what it was for, and what they have now"],
  },
  {
    key: "host_changed_card",
    group: "Payments",
    name: "New Account Host: your card still pays",
    description: "Goes to the previous Account Host when the role moves to someone else and their saved card still pays for the account.",
    fields: [
      { key: "organization", label: "Account name", sample: "Westfield PTO" },
      { key: "new_host", label: "The new Account Host", sample: "Marcus Lee" },
      { key: "package", label: "Package", sample: "Event Command" },
      { key: "card", label: "Their card", sample: "Visa ending 4242" },
    ],
    required: ["organization"],
    starting: {
      subject: "Your card still pays for {{organization}}",
      heading: "Your card still pays for {{organization}}",
      body: "{{new_host}} is the Account Host for {{organization}} now. {{package}} is still paid with your {{card}}, and nothing changes until one of you acts.\n\n{{new_host}} can put in their own card, or cancel, on their Account page. Can't reach them? Reply to this email and we'll help.",
      button_label: null,
    },
    locked: ["Then: the next charge and its date"],
  },
  {
    key: "bank_payment_failed",
    group: "Payments",
    name: "Bank payment didn't go through",
    description: "Goes to the Account Host when a payment from a bank account fails, which can take a few days. Cards say so right away, on the page.",
    fields: [
      { key: "what", label: "Package or pass", sample: "Event Command" },
      { key: "organization", label: "Account name", sample: "Westfield PTO" },
    ],
    required: ["what"],
    starting: {
      subject: "Your bank payment for {{what}} didn't go through",
      heading: "Your bank payment didn't go through",
      body: "The bank payment for {{what}} ({{organization}}) didn't go through, so it isn't on. You weren't charged.\n\nYou can pay with a card or another bank account.",
      button_label: "Pay another way",
    },
    locked: [],
  },
  {
    key: "teacher_rate_code",
    group: "Payments",
    name: "Teacher rate: their code",
    description: "Goes to the school email a teacher types on the order page, to show it's theirs. The code works for 15 minutes.",
    fields: [
      { key: "code", label: "The 6-digit code", sample: "481926" },
      { key: "package", label: "Package", sample: "Schedule Command" },
      { key: "until", label: "When it stops working", sample: "10:27 AM Central Time" },
    ],
    required: ["code"],
    starting: {
      subject: "Your {{brand}} code: {{code}}",
      heading: "Your code",
      body: "Enter it on the order page to unlock the teacher rate for {{package}}. It works for 15 minutes, until {{until}}.\n\nDidn't ask for this? You can ignore this email.",
      button_label: null,
    },
    locked: ["The code, in large numbers, under the heading"],
  },
  {
    key: "signup_verify",
    group: "Hosts",
    name: "Self sign-up: verify their email",
    description: "Goes to someone creating their own account, right after the form. Nothing opens until they tap it, and only the newest one works.",
    fields: [{ key: "first_name", label: "Their first name", sample: "Dana" }],
    required: [],
    starting: {
      subject: "Verify your email for {{brand}}",
      heading: "Verify your email for {{brand}}",
      body: "Hi {{first_name}},\n\nTap below to verify your email address and start your first event.",
      button_label: "Verify my email",
    },
    locked: ["The link works for 24 hours. If you didn't ask for this, ignore this email, and no account will open."],
  },
  {
    key: "signup_existing",
    group: "Hosts",
    name: "Self sign-up: they already have an account",
    description: "Goes to an email that already hosts an account, when someone fills in the sign-up form with it. Nothing changes.",
    fields: [{ key: "first_name", label: "The first name they typed", sample: "Dana" }],
    required: [],
    starting: {
      subject: "You already have a {{brand}} account",
      heading: "You already have a {{brand}} account",
      body: "Hi {{first_name}},\n\nSomeone, probably you, tried to create an account with this email. You already have one, so nothing changed.",
      button_label: "Sign in",
    },
    locked: ["Forgot your password? You can sign in with an email link instead."],
  },
  {
    key: "signup_finish",
    group: "Hosts",
    name: "Self sign-up: they already help with events",
    description: "Goes to a volunteer, lead, or co-host who already signs in, and is creating an account of their own.",
    fields: [{ key: "first_name", label: "Their first name", sample: "Dana" }],
    required: [],
    starting: {
      subject: "Finish opening your {{brand}} account",
      heading: "Finish opening your {{brand}} account",
      body: "Hi {{first_name}},\n\nYou already sign in with this email to help with other events. Tap below to add an account of your own, so you can run events too. We saved what you filled in.",
      button_label: "Finish opening my account",
    },
    locked: ["The events you already help with stay the same, and so does the way you sign in. Didn't ask for this? Ignore this email, and nothing changes."],
  },
  {
    key: "password_changed",
    group: "Account safety",
    name: "Their password was changed",
    description: "Goes to someone's own email right after the password for their account is set or changed.",
    fields: [
      { key: "first_name", label: "Their first name", sample: "Dana" },
      { key: "when", label: "When it changed", sample: "December 28 at 2:14 PM Central" },
    ],
    required: ["when"],
    starting: {
      subject: "Your password was changed",
      heading: "Your password was changed",
      body: "Hi {{first_name}},\n\nThe password for your {{brand}} account was changed on {{when}}. If that was you, there's nothing to do.",
      button_label: "Secure my account",
    },
    locked: ["If it wasn't you, tap the button to choose a new password and sign out everywhere else."],
  },
  {
    key: "passkey_changed",
    group: "Account safety",
    name: "A passkey was added or removed",
    description: "Goes to someone's own email right after a passkey is added to their account or removed from it.",
    fields: [
      { key: "first_name", label: "Their first name", sample: "Dana" },
      { key: "change", label: "What happened", sample: "added to" },
      { key: "when", label: "When it changed", sample: "December 28 at 2:14 PM Central" },
    ],
    required: ["change", "when"],
    starting: {
      subject: "Your passkeys were changed",
      heading: "Your passkeys were changed",
      body: "Hi {{first_name}},\n\nA passkey was {{change}} your {{brand}} account on {{when}}. If that was you, there's nothing to do.",
      button_label: "Secure my account",
    },
    locked: ["If it wasn't you, tap the button to choose a new password, remove any passkey you don't know, and sign out everywhere else."],
  },
  {
    key: "kiosk_pin_off",
    group: "Hosts",
    name: "Sign-up kiosk PIN stopped working",
    description:
      "Goes to the organizer who started a sign-up kiosk (one device passed around a meeting or set at the door) when someone typed a wrong PIN 10 times on it. The PIN stops working and the kiosk keeps running until the organizer ends it. Sent once; the daily job retries it if it didn't go.",
    fields: [
      { key: "event_name", label: "Event name", sample: "Spring Carnival" },
      { key: "started", label: "When the kiosk was started", sample: "Sat, Apr 24 at 7:05 PM" },
    ],
    required: [],
    starting: {
      subject: "The sign-up kiosk PIN for {{event_name}} stopped working",
      heading: "The sign-up kiosk PIN stopped working",
      body: "Someone typed a wrong PIN 10 times on the sign-up kiosk for {{event_name}} that you started {{started}}. The PIN no longer works there, and the kiosk is still running.\n\nTo end it, choose End kiosk on the event's page, under Links to share, or sign in as the organizer on that device.",
      button_label: "Go to the event",
    },
    locked: [],
  },
  {
    key: "team_invite_cohost",
    group: "Team invitations",
    name: "Co-host invitation",
    description: "Goes to someone a host invites to co-host their events.",
    fields: [
      ...inviteFields,
      { key: "access", label: "What co-hosts can do", sample: "setting up and publishing events, sign-ups, volunteers, and the event day" },
    ],
    required: [],
    starting: {
      subject: "You're invited to co-host {{organization}} on {{brand}}",
      heading: "Co-host events for {{organization}}",
      body: "{{inviter}} invited you to co-host their events on {{brand}}.\n\nAs a co-host, you'll help run every event on the account: {{access}}. You'll have the same access as the Account Host, except inviting or removing co-hosts, or deleting events.",
      button_label: "Accept invitation",
    },
    locked: inviteLocked,
  },
  {
    key: "team_invite_event_cohost",
    group: "Team invitations",
    name: "Co-host invitation (one event)",
    description: "Goes to someone the Account Host invites to co-host one event.",
    fields: inviteFields,
    required: [],
    starting: {
      subject: "Join {{event_name}} as a co-host on {{brand}}",
      heading: "Join {{event_name}} as a co-host",
      body: "{{inviter}} invited you to co-host {{event_name}} ({{event_when}}) on {{brand}}.\n\nAs a co-host, you'll help run this event: setup, publishing, sign-ups, volunteers, and the event day. You can do everything the organizer can on it, except invite or remove co-hosts, or delete it. You won't see other events from {{organization}}, and your access ends 10 days after the event.",
      button_label: "Accept invitation",
    },
    locked: inviteLocked,
  },
  {
    key: "team_invite_volunteer_lead",
    group: "Team invitations",
    name: "Volunteer Lead invitation",
    description: "Goes to someone a host invites to help run volunteers for an event.",
    fields: inviteFields,
    required: [],
    starting: {
      subject: "Help run volunteers for {{event_name}}",
      heading: "You're invited to be a Volunteer Lead",
      body: "{{inviter}} invited you to help run volunteers for {{event_name}} ({{event_when}}).\n\nAs a Volunteer Lead you'll set up sign-ups and shifts, see who's signed up, check people in, and help run {{event_day}}.",
      button_label: "Accept invitation",
    },
    locked: inviteLocked,
  },
  {
    key: "team_invite_section_lead",
    group: "Team invitations",
    name: "Coordinator invitation",
    description: "Goes to someone a host asks to lead one sign-up.",
    fields: [
      ...inviteFields,
      { key: "station", label: "Their sign-up", sample: "Concessions" },
      { key: "lead_title", label: "Coordinator", sample: "Coordinator" },
    ],
    required: [],
    starting: {
      subject: "Lead {{station}} at {{event_name}}",
      heading: "You're invited to be a {{lead_title}}",
      body: "{{inviter}} asked you to lead {{station}} at {{event_name}} ({{event_when}}).\n\nYou'll see who signs up for {{station}}, and their phone numbers unlock on {{event_day}}.",
      button_label: "Accept invitation",
    },
    locked: inviteLocked,
  },
  {
    key: "organizer_booking_booked",
    group: "Conferences and meetings",
    name: "New booking",
    description: "Goes to the organizer when a family or guest books a conference or meeting. A calendar invite is attached.",
    fields: bookingFields,
    required: ["when"],
    starting: {
      subject: "New {{kind}} booked: {{when}}",
      heading: "{{who}} booked a {{kind}}",
      body: "{{who}} booked a {{kind}} with you ({{event_name}}). Open the attached calendar invite to add it to your calendar.\n\nAfter the meeting, mark it Met or No-show on your Meetings page, so your records are complete.",
      button_label: "Open your Meetings page",
    },
    locked: ["Then: when, where, and who's coming"],
  },
  {
    key: "organizer_booking_changed",
    group: "Conferences and meetings",
    name: "Changed booking",
    description: "Goes to the organizer when a family or guest changes their booking. The calendar invite is updated.",
    fields: bookingFields,
    required: ["when"],
    starting: {
      subject: "{{Kind}} changed: {{when}}",
      heading: "{{who}} changed their {{kind}}",
      body: "{{who}} changed their {{kind}}. The details below are current, and your calendar invite is updated.\n\nAfter the meeting, mark it Met or No-show on your Meetings page, so your records are complete.",
      button_label: "Open your Meetings page",
    },
    locked: ["Then: when, where, and who's coming"],
  },
  {
    key: "organizer_booking_canceled",
    group: "Conferences and meetings",
    name: "Canceled booking",
    description: "Goes to the organizer when a family or guest cancels. It takes the meeting off their calendar.",
    fields: bookingFields,
    required: ["when"],
    starting: {
      subject: "Canceled {{kind}}: {{when}}",
      heading: "{{who}} canceled their {{kind}}",
      body: "{{who}} canceled their {{kind}} ({{when}}). The time is open again.",
      button_label: "Open your Meetings page",
    },
    locked: ["This email takes it off your calendar (in Gmail, you may need to open it first)."],
  },
  {
    key: "organizer_video_link_missing",
    group: "Conferences and meetings",
    name: "A video link is still missing",
    description:
      "Goes to the organizer at the day-before reminders when Zoom or Google still hasn't made someone's own meeting. Their reminder says the organizer will send the link.",
    fields: [
      { key: "provider", label: "Zoom or Google Meet", sample: "Zoom" },
      { key: "who", label: "Who's waiting (names and times)", sample: "The Patel family (3:40 PM)" },
      { key: "kind", label: "conference or meeting", sample: "conference" },
      { key: "event_name", label: "Event name", sample: "Winter conferences" },
    ],
    required: ["who"],
    starting: {
      subject: "Send a {{provider}} link before tomorrow: {{event_name}}",
      heading: "Someone doesn't have a {{provider}} link yet",
      body: "We couldn't make a {{provider}} meeting for {{who}}, and their {{kind}} is tomorrow. Their reminder says you'll send the link.\n\nOn your Meetings page, try again or paste a link you made yourself, and we'll email it to them.",
      button_label: "Open your Meetings page",
    },
    locked: [],
  },
  {
    key: "organizer_video_broken",
    group: "Conferences and meetings",
    name: "Video account needs reconnecting",
    description: "Goes once to an organizer when Zoom or Google stops letting us make their meetings (they removed the app, or it expired).",
    fields: [
      { key: "provider", label: "Zoom or Google", sample: "Zoom" },
      { key: "waiting", label: "Who's waiting for a link (blank when no one is)", sample: "2 people who booked are waiting for theirs." },
    ],
    required: [],
    starting: {
      subject: "Reconnect {{provider}} so new bookings get their links",
      heading: "{{provider}} stopped letting us make links",
      body: "Reconnect {{provider}} on your Account page so each new booking gets its own meeting again. {{waiting}}",
      button_label: "Reconnect {{provider}}",
    },
    locked: [],
  },
  {
    key: "band_withdrew",
    group: "Band contests",
    name: "A band withdrew",
    description: "Goes to the organizer when a director withdraws their band or group.",
    fields: [
      { key: "band_name", label: "Band or group name", sample: "Lakeside HS Marching Band" },
      { key: "school", label: "School", sample: "Lakeside High School" },
      { key: "event_name", label: "Event name", sample: "Lakeside Marching Classic" },
    ],
    required: ["band_name"],
    starting: {
      subject: "{{band_name}} withdrew from {{event_name}}",
      heading: "{{band_name}} withdrew",
      body: "{{band_name}} ({{school}}) withdrew from {{event_name}}.",
      button_label: "See your bands",
    },
    locked: ["Then what happened: their registration was removed, or they're marked withdrawn on your schedule"],
  },
  {
    key: "family_booking_confirmation",
    group: "Families: conferences and meetings",
    name: "Booking confirmed",
    description: "Goes to each parent or guest on a booking when they book. A calendar invite is attached.",
    fields: familyFields,
    required: [],
    private: childFields,
    starting: {
      subject: "Booked: your {{kind}} with {{teacher}}, {{when}}",
      heading: "Your {{kind}} is booked",
      body: "Hi {{first_name}}, you're booked to meet {{teacher}} {{about_child}} ({{event_name}}).",
      button_label: "Change or cancel",
    },
    locked: ["Open the attached calendar invite to add it to your calendar, with the details.", bookingRows],
  },
  {
    key: "family_booking_changed",
    group: "Families: conferences and meetings",
    name: "Booking changed",
    description: "Goes to each parent or guest when they change their time. The calendar invite is updated.",
    fields: familyFields,
    required: [],
    private: childFields,
    starting: {
      subject: "New time: your {{kind}} with {{teacher}}, {{when}}",
      heading: "Your {{kind}} was changed",
      body: "Hi {{first_name}}, you're booked to meet {{teacher}} {{about_child}} ({{event_name}}).",
      button_label: "Change or cancel",
    },
    locked: ["Open the attached calendar invite to add it to your calendar, with the details.", bookingRows],
  },
  {
    key: "family_booking_link",
    group: "Families: conferences and meetings",
    name: "Your meeting link",
    description:
      "Goes to each parent or guest when their own Zoom or Google Meet link is made after the confirmation went out (the confirmation said it was on its way). The calendar invite is updated with the link.",
    fields: familyFields,
    required: [],
    private: childFields,
    starting: {
      subject: "Your meeting link: your {{kind}} with {{teacher}}, {{when}}",
      heading: "Your meeting link for {{when}}",
      body: "Hi {{first_name}}, here's the link for your {{kind}} {{about_child}} with {{teacher}} ({{event_name}}).",
      button_label: "Change or cancel",
    },
    locked: ["An updated calendar invite is attached, with the link.", bookingRows],
  },
  {
    key: "family_booking_reminder",
    group: "Families: conferences and meetings",
    name: "Reminder the day before",
    description: "Goes to each parent or guest the day before their meeting.",
    fields: familyFields,
    required: [],
    private: childFields,
    starting: {
      subject: "Tomorrow: your {{kind}} with {{teacher}}, {{when}}",
      heading: "Your {{kind}} is tomorrow",
      body: "Hi {{first_name}}, a reminder that you're meeting {{teacher}} {{about_child}} tomorrow ({{event_name}}).",
      button_label: "Change or cancel",
    },
    locked: [bookingRows],
  },
  {
    key: "family_booking_canceled",
    group: "Families: conferences and meetings",
    name: "Booking canceled",
    description: "Goes to each parent or guest when they cancel. It takes the meeting off their calendar.",
    fields: familyFields,
    required: [],
    private: childFields,
    starting: {
      subject: "Canceled: your {{kind}} with {{teacher}}",
      heading: "Your {{kind}} was canceled",
      body: "Hi {{first_name}}, the {{kind}} {{for_child}} with {{teacher}} ({{when}}) is canceled.",
      button_label: "Book another time",
    },
    locked: [bookingDeleted, calendarRemoved],
  },
  {
    key: "family_booking_canceled_by_organizer",
    group: "Families: conferences and meetings",
    name: "Canceled by the teacher or organizer",
    description: "Goes to each parent or guest when the teacher or organizer cancels their meeting.",
    fields: familyFields,
    required: [],
    private: childFields,
    starting: {
      subject: "Canceled: your {{kind}} with {{teacher}}",
      heading: "{{teacher}} canceled your {{kind}}",
      body: "Hi {{first_name}}, {{teacher}} had to cancel the {{kind}} {{for_child}} ({{when}}). You're welcome to book another open time.",
      button_label: "Book another time",
    },
    locked: [bookingDeleted, calendarRemoved, organizerNote],
  },
  {
    key: "family_booking_rescheduled",
    group: "Families: conferences and meetings",
    name: "Rescheduled by the teacher or organizer",
    description: "Goes to each parent or guest when the teacher or a co-host moves their meeting to a new time. The calendar invite is updated.",
    fields: familyFields,
    required: [],
    private: childFields,
    starting: {
      subject: "New time: your {{kind}} with {{teacher}}, {{when}}",
      heading: "{{teacher}} changed your {{kind}} time",
      body: "Hi {{first_name}}, {{teacher}} moved your {{kind}} {{about_child}} ({{event_name}}) to a new time. The details below are current.\n\nIf the new time doesn't work for you, use the button below to pick another time or cancel.",
      button_label: "Change or cancel",
    },
    locked: ["An updated calendar invite is attached, so your calendar shows the new time.", organizerNote, bookingRows],
  },
  {
    key: "family_booking_moved",
    group: "Families: conferences and meetings",
    name: "Moved to a new day",
    description: "Goes to each parent or guest when the organizer moves the whole event to a new day. The calendar invite is updated.",
    fields: familyFields,
    required: [],
    private: childFields,
    starting: {
      subject: "New day: your {{kind}} with {{teacher}}, {{when}}",
      heading: "{{teacher}} moved your {{kind}} to a new day",
      body: "Hi {{first_name}}, {{teacher}} moved {{event_name}} to a new day. Your meeting {{about_child}} is at the same time of day, on the day below.\n\nIf the new day doesn't work for you, use the button below to pick another time or cancel.",
      button_label: "Change or cancel",
    },
    locked: ["An updated calendar invite is attached, so your calendar shows the new day.", bookingRows],
  },
  {
    key: "visitor_report_morning_after",
    group: "Hosts: visitor check-in report",
    name: "Report ready to save",
    description:
      "Goes to the Account Host and Co-hosts of every event the morning after a visitor registration event that families registered for. A records-safety email: it always goes.",
    fields: [...reportFields, ...reportCountFields],
    required: ["event_name", "deadline"],
    starting: {
      subject: "Save the {{event_name}} visitor check-in report before {{deadline}}",
      heading: "Save the visitor check-in report for {{event_name}}",
      body: "{{event_name}} is over, and its visitor check-in report is final: {{checked_in}} of {{adults}} registered adults checked in at the event door.\n\nSave the report before {{deadline}}. That day {{brand}} deletes it, along with families' and children's details, as promised to families.",
      button_label: "Open visitor check-in report",
    },
    locked: [REPORT_HOW_TO_SAVE, REPORT_NO_NAMES],
  },
  {
    key: "visitor_report_cohost_access",
    group: "Hosts: visitor check-in report",
    name: "Co-host's access ends",
    description:
      "Goes to the Co-hosts of just one event about a week after it, while they can still open it (until 10 days after the event). A records-safety email: it always goes.",
    fields: [
      ...reportFields,
      { key: "access_ends", label: "Their last day with access", sample: "Sun, Dec 13" },
      { key: "account_host", label: "The Account Host's name", sample: "Dana Whitfield" },
    ],
    required: ["event_name", "access_ends"],
    starting: {
      subject: "You can open the {{event_name}} visitor check-in report through {{access_ends}}",
      heading: "Your access to {{event_name}} lasts through {{access_ends}}",
      body: "As a Co-host of {{event_name}}, you can open the event and its visitor check-in report through {{access_ends}}. If your school needs a copy, save it before then.\n\nAfter that, your Account Host ({{account_host}}) and Co-hosts of every event can still open it. {{brand}} deletes it on {{deadline}}, along with families' and children's details.",
      button_label: "Open visitor check-in report",
    },
    locked: [REPORT_HOW_TO_SAVE, REPORT_NO_NAMES],
  },
  {
    key: "visitor_report_before_deletion",
    group: "Hosts: visitor check-in report",
    name: "A week before deletion",
    description:
      "Goes to the Account Host and Co-hosts of every event a week before a visitor registration event's report and families' details are deleted. Always goes, gentler once a Host or Co-host confirmed the school has a copy: then the subject and heading say \"Reminder: the [event] visitor check-in report is deleted on [date]\" in place of these.",
    fields: reportFields,
    required: ["event_name", "deadline"],
    starting: {
      subject: "Reminder: save the {{event_name}} visitor check-in report before {{deadline}}",
      heading: "Save the visitor check-in report before {{deadline}}",
      body: "On {{deadline}}, {{brand}} deletes the visitor check-in report for {{event_name}}, along with families' and children's details, as promised to families. Copies you print or download before then are your school's records.",
      button_label: "Open visitor check-in report",
    },
    locked: [
      "Who confirmed the school has a copy, and who printed or downloaded the report and when, or that nobody has yet",
      REPORT_HOW_TO_SAVE,
      REPORT_NO_NAMES,
    ],
  },
  {
    key: "parent_visit_confirmation",
    group: "Families: school visitor days",
    name: "Registration confirmed",
    description: "Goes to a parent when they register for a school visitor day. A calendar invite is attached.",
    fields: visitFields,
    required: [],
    starting: {
      subject: "You're registered: {{event_name}}",
      heading: "You're registered",
      body: "Hi {{first_name}}, you're registered for {{event_name}}.",
      button_label: "View, change, or cancel my registration",
    },
    locked: [
      idReminder,
      "A calendar invite is attached, so you can add the visit to your calendar with a reminder to bring your photo ID.",
      "Then: when, where, their children, and who else is coming",
    ],
  },
  {
    key: "parent_visit_reminder",
    group: "Families: school visitor days",
    name: "Reminder the day before",
    description: "Goes to each registered parent the day before a school visitor day.",
    fields: visitFields,
    required: [],
    starting: {
      subject: "Tomorrow: {{event_name}}. Bring your photo ID",
      heading: "See you tomorrow",
      body: "Hi {{first_name}}, a reminder about {{event_name}}.",
      button_label: "View, change, or cancel my registration",
    },
    locked: [idReminder, "Then: when, where, their children, and who else is coming"],
  },
  {
    key: "parent_visit_canceled",
    group: "Families: school visitor days",
    name: "Registration canceled",
    description: "Goes to a parent when they cancel their registration. It takes the visit off their calendar.",
    fields: visitFields,
    required: [],
    starting: {
      subject: "Canceled: {{event_name}}",
      heading: "Your registration was canceled",
      body: "Hi {{first_name}}, your registration for {{event_name}} ({{when}}) is canceled.",
      button_label: "Register again",
    },
    locked: ["Your children's details have been deleted.", calendarRemoved],
  },
  {
    key: "parent_visit_already",
    group: "Families: school visitor days",
    name: "Already registered",
    description: "Goes to a parent when someone registers their email again. Nothing changes; it gives them their own link.",
    fields: visitFields,
    required: [],
    starting: {
      subject: "Your registration: {{event_name}}",
      heading: "You're already registered",
      body: "Hi {{first_name}}, someone (we hope it was you) tried to register this email again for {{event_name}} ({{when}}). Nothing was changed.\n\nTo see, change, or cancel your registration, use the button below. If this wasn't you, you can ignore this email.",
      button_label: "View or change my registration",
    },
    locked: [],
  },
  {
    key: "volunteer_signup",
    group: "Volunteers",
    name: "Signed up",
    description: "Goes to a volunteer when they sign up for shifts. One shift comes with a calendar invite; with several, each gets its own invite email. The separate calendar invite emails have their own wording.",
    fields: [
      ...volunteerFields,
      { key: "is_your_shift", label: "“is your shift”, “are your shifts”, or “is your sign-up”", sample: "is your shift" },
      { key: "shifts", label: "“shifts”, or “sign-up” when they're bringing things too", sample: "shifts" },
      { key: "this_shift", label: "“this shift” or “these shifts”", sample: "this shift" },
      { key: "others", label: "Who else is on the same shifts", sample: "Jordan Lee, Riley Evans" },
      { key: "other_people", label: "“1 other person” or “2 other people”", sample: "2 other people" },
    ],
    required: [],
    starting: {
      subject: "You're signed up: {{event_name}}",
      heading: "You're signed up for {{event_name}}",
      body: "Thanks, {{first_name}}. Here {{is_your_shift}} {{at_venue}}.",
      button_label: "View or cancel my {{shifts}}",
    },
    locked: [],
    parts: [
      { key: "others", label: "Others on the same shifts", when: "When someone else signed up for the same shifts", starting: "Also signed up for {{this_shift}}: {{others}}." },
      { key: "group", label: "Other people they signed up", when: "When they signed up other people too", starting: "You also signed up {{other_people}}.", then: GROUP_NOTES_THEN },
      { key: "cal_one", label: "Calendar note: One shift", when: "When they signed up for one shift. The invite is in this email", required: true, starting: CAL_ONE },
      { key: "cal_several", label: "Calendar note: Several shifts", when: "When they signed up for two or more shifts. Each comes in its own email", required: true, starting: CAL_SEVERAL },
      { key: "cal_one_items", label: "Calendar note: One shift and things to bring", when: "When they signed up for one shift and to bring something with a calendar invite", required: true, starting: CAL_ONE_ITEMS },
      { key: "cal_several_items", label: "Calendar note: Several shifts and things to bring", when: "When they signed up for two or more shifts and to bring something with a calendar invite", required: true, starting: CAL_SEVERAL_ITEMS },
      { key: "shared_device", label: "Signed up on a shared device", when: "When they signed up on a sign-up kiosk (one device passed around a meeting or set at the door)", starting: SHARED_DEVICE_NOTE },
      { key: "footer", label: "Footer", when: "Always", required: true, place: "footer", starting: "You're receiving this because you signed up to volunteer through {{brand}}.", then: "“This link is just for you; anyone you forward it to can view and cancel your shifts.” (or “your sign-up”)" },
    ],
    cases: [
      signupCase("cal_one", "One shift", [SHIFT_1], {}),
      signupCase("cal_several", "Several shifts", [SHIFT_1, SHIFT_2], { is_your_shift: "are your shifts", this_shift: "these shifts" }),
      signupCase("cal_one_items", "One shift and things to bring", [SHIFT_1, ITEM_1], { is_your_shift: "is your sign-up", shifts: "sign-up" }),
      signupCase("cal_several_items", "Several shifts and things to bring", [SHIFT_1, SHIFT_2, ITEM_1], {
        is_your_shift: "is your sign-up",
        shifts: "sign-up",
        this_shift: "these shifts",
      }),
      signupCase("cal_one", "Others on the same shifts", [SHIFT_1], {}, [{ kind: "part", key: "others" }]),
      signupCase("cal_one", "Signed up on a sign-up kiosk", [SHIFT_1], {}, [{ kind: "part", key: "shared_device" }]),
      signupCase("cal_one", "Other people they signed up", [SHIFT_1, THEIR_SHIFT, { title: "Jordan L.", detail: "Concessions · 4:00–6:00 PM" }], {}, [
        { kind: "part", key: "group" },
        { kind: "fixed", text: GROUP_NOTE_EMAILED },
        { kind: "fixed", text: GROUP_NOTE_NOT_EMAILED_SOME },
      ]),
    ],
  },
  {
    key: "volunteer_reminder",
    group: "Volunteers",
    name: "Reminder the day before",
    description: "Goes to each volunteer the day before their shifts.",
    fields: [
      ...volunteerFields,
      { key: "is_your_shift", label: "“is your shift” or “are your shifts”", sample: "is your shift" },
      { key: "their_names", label: "Who they signed up with no email of their own", sample: "Riley" },
      { key: "their_shifts", label: "“shift” or “shifts” (theirs)", sample: "shift" },
      { key: "it_or_them", label: "“it” or “them”", sample: "it" },
      { key: "your_lead_is", label: "“Your Coordinator is” or “The Coordinators are”", sample: "Your Coordinator is" },
      { key: "leads", label: "The coordinators' names and phone numbers", sample: "Pat Moreno at (512) 555-0142" },
    ],
    required: [],
    starting: {
      subject: "Tomorrow: your volunteer shift at {{event_name}}",
      heading: "See you tomorrow at {{event_name}}",
      body: "Hi {{first_name}}, a reminder that you're volunteering tomorrow {{at_venue}}. Here {{is_your_shift}}.",
      button_label: "View or cancel my shifts",
    },
    locked: [],
    parts: [
      {
        key: "theirs",
        label: "Shifts of people they signed up",
        when: "When someone they signed up, with no email of their own, has shifts tomorrow",
        starting: "Also tomorrow: {{their_names}}'s {{their_shifts}}, listed below. You can change or cancel {{it_or_them}} with the button below too.",
        then: "Then each sign-up's instructions from the organizer, when there are any",
      },
      { key: "leads", label: "Who to ask on the day", when: "When their sign-up has a coordinator", starting: "Questions on the day? {{your_lead_is}} {{leads}}." },
      { key: "cancel", label: "If they can't make it", when: "Always, after the rest", starting: "Can't make it anymore? Please cancel below so someone else can take your spot." },
      { key: "footer", label: "Footer", when: "Always", required: true, place: "footer", starting: "You're receiving this because you signed up to volunteer through {{brand}}." },
    ],
    cases: [
      reminderCase("One shift", [SHIFT_1], {}),
      reminderCase("Several shifts", [SHIFT_1, SHIFT_2], { is_your_shift: "are your shifts" }),
      reminderCase("Shifts of people they signed up", [SHIFT_1, { ...THEIR_SHIFT, detail: SHIFT_1.detail }], { your_lead_is: "The Coordinator is" }, true),
    ],
  },
  {
    key: "volunteer_shift_changed",
    group: "Volunteers",
    name: "Shift changed",
    description: "Goes to a volunteer when the organizer changes their shift. Their calendar invite is updated.",
    fields: volunteerFields,
    required: [],
    starting: {
      subject: "Updated: your shift at {{event_name}}",
      heading: "Your volunteer shift changed",
      body: "Hi {{first_name}}, the organizers of {{event_name}} updated your shift. Here are the new details.",
      button_label: "View or cancel my shifts",
    },
    locked: [],
    parts: [{ key: "calendar", label: "Calendar note", when: "Always", required: true, starting: UPDATED_TIP }],
    cases: [
      {
        key: "one",
        label: "Shift changed",
        blocks: [{ kind: "body" }, { kind: "part", key: "calendar" }, { kind: "rows", rows: [SHIFT_1] }, { kind: "button", label: "View or cancel my shifts" }, { kind: "footer" }],
      },
    ],
  },
  {
    key: "volunteer_shift_canceled",
    group: "Volunteers",
    name: "Shift canceled",
    description: "Goes to a volunteer when their shift is canceled. It takes the shift off their calendar.",
    fields: [
      ...volunteerFields,
      { key: "station", label: "Sign-up", sample: "Concessions" },
      { key: "time", label: "Shift time", sample: "4:00–6:00 PM" },
    ],
    required: [],
    starting: {
      subject: "Canceled: your shift at {{event_name}}",
      heading: "Your shift was canceled",
      body: "Hi {{first_name}}, you're no longer signed up for {{station}} ({{time}}) at {{event_name}}.",
      button_label: null,
    },
    locked: [],
    parts: [
      { key: "calendar", label: "Calendar note", when: "Always", required: true, starting: REMOVED_TIP },
      { key: "still_open", label: "Sign-up still open", when: "When the sign-up is still open", starting: "Changed your mind, or want a different time? Signup is still open." },
      { key: "closed", label: "Sign-up closed", when: "When the sign-up has closed", starting: "Thanks for letting the organizers know." },
    ],
    cases: [
      {
        key: "open",
        label: "Sign-up still open",
        blocks: [{ kind: "body" }, { kind: "part", key: "calendar" }, { kind: "part", key: "still_open" }, { kind: "button", label: "Sign up for more shifts" }, { kind: "footer" }],
      },
      {
        key: "closed",
        label: "Sign-up closed",
        blocks: [{ kind: "body" }, { kind: "part", key: "calendar" }, { kind: "part", key: "closed" }, { kind: "button", label: "View my other shifts" }, { kind: "footer" }],
      },
    ],
  },
  {
    key: "volunteer_link",
    group: "Volunteers",
    name: "Link to their shifts",
    description: "Goes to a volunteer who asks for their link from the My volunteering page.",
    fields: [{ key: "first_name", label: "Their first name", sample: "Sam" }],
    required: [],
    starting: {
      subject: "Your volunteer shifts",
      heading: "Your volunteer shifts",
      body: "Hi {{first_name}}, here's your link to view or cancel your shifts. It's just for you.",
      button_label: null,
    },
    locked: [],
    parts: [{ key: "footer", label: "Footer", when: "Always", required: true, place: "footer", starting: "Didn't ask for this? You can ignore this email." }],
    cases: [
      {
        key: "one",
        label: "Their link",
        blocks: [
          { kind: "body" },
          { kind: "rows", rows: [{ title: "Lakeside Marching Classic", detail: "Sat, Oct 24, 2026\nView my shifts" }] },
          { kind: "footer", part: "footer" },
        ],
      },
    ],
  },
  {
    key: "volunteer_file_shared",
    group: "Volunteers",
    name: "File shared",
    description: "Goes to an event's volunteers when the organizer shares a file with them.",
    fields: fileFields,
    required: [],
    starting: {
      subject: "{{Change}}: {{file_name}} · {{event_name}}",
      heading: "{{Change}}: {{file_name}}",
      body: "There's {{a_change}} file for {{event_name}} ({{event_date}}).\n\nIt's on your shifts page, along with your times.",
      button_label: "View my shifts",
    },
    locked: [],
    cases: [
      { key: "new", label: "New file", blocks: [{ kind: "body" }, { kind: "button", label: "View my shifts" }, { kind: "footer" }] },
      {
        key: "updated",
        label: "Updated file",
        vars: { change: "updated", a_change: "an updated" },
        blocks: [{ kind: "body" }, { kind: "button", label: "View my shifts" }, { kind: "footer" }],
      },
    ],
  },
  {
    key: "volunteer_added_by_someone",
    group: "Volunteers",
    name: "Signed up by someone else",
    description:
      "Goes to someone with an email of their own when another person signs them up for shifts. One shift comes with a calendar invite. Their link lets only them change or cancel their own shifts.",
    fields: [
      { key: "first_name", label: "Their first name", sample: "Riley" },
      { key: "booker", label: "Who signed them up (first name)", sample: "Sam" },
      { key: "event_name", label: "Event name", sample: "Lakeside Marching Classic" },
      { key: "what", label: "The shift and when, or how many shifts", sample: "Concessions at 4:00 PM on Saturday, October 24" },
    ],
    required: [],
    starting: {
      subject: "{{booker}} signed you up: {{event_name}}",
      heading: "You're signed up for {{event_name}}",
      body: "Hi {{first_name}}, {{booker}} signed you up to help with {{what}}.\n\nCan't make it, or need a different time? Use the links below. Only you can change or cancel your spot with them.",
      button_label: "View my sign-up",
    },
    locked: [],
    parts: [
      {
        key: "footer",
        label: "Footer",
        when: "Always",
        required: true,
        place: "footer",
        starting: "You're receiving this because {{booker}} signed you up to volunteer through {{brand}}.",
        then: "“This link is just for you; anyone you forward it to can change and cancel your sign-up.”",
      },
    ],
    cases: [
      addedCase("One shift", [SHIFT_1], {}),
      addedCase("Several shifts", [SHIFT_1, SHIFT_2], { what: "2 shifts at Lakeside Marching Classic, starting with Concessions at 4:00 PM on Saturday, October 24" }),
    ],
  },
  {
    key: "volunteer_shift_switched",
    group: "Volunteers",
    name: "Switched shifts",
    description: "Goes to a volunteer when they switch one of their shifts. Their calendar invite moves with it.",
    fields: [...volunteerFields, { key: "station", label: "Their new sign-up", sample: "Setup crew" }],
    required: [],
    starting: {
      subject: "Switched: your shift at {{event_name}}",
      heading: "You switched shifts",
      body: "Hi {{first_name}}, you're now signed up for {{station}} at {{event_name}}.",
      button_label: "View or change my shifts",
    },
    locked: [],
    parts: [{ key: "calendar", label: "Calendar note", when: "Always", required: true, starting: UPDATED_TIP }],
    cases: [
      {
        key: "one",
        label: "Switched",
        blocks: [{ kind: "body" }, { kind: "part", key: "calendar" }, { kind: "rows", rows: [SHIFT_2] }, { kind: "button", label: "View or change my shifts" }, { kind: "footer" }],
      },
    ],
  },
  {
    key: "volunteer_booker_heads_up",
    group: "Volunteers",
    name: "Heads-up: someone they signed up changed",
    description: "Goes to the person who signed others up when one of them switches or cancels a shift. Nothing for them to do.",
    fields: [
      { key: "first_name", label: "Their first name", sample: "Sam" },
      { key: "who", label: "Who changed (often a child)", sample: "Riley" },
      { key: "event_name", label: "Event name", sample: "Lakeside Marching Classic" },
      { key: "did", label: "“switched shifts” or “canceled a shift”", sample: "switched shifts" },
      {
        key: "what_changed",
        label: "What changed",
        sample: "switched from Concessions, 4:00–6:00 PM to Setup crew, 2:00–4:00 PM",
      },
    ],
    required: [],
    private: ["who"],
    starting: {
      subject: "Someone you signed up {{did}}: {{event_name}}",
      heading: "{{who}} {{did}}",
      body: "Hi {{first_name}}, {{who}}, who you signed up for {{event_name}}, {{what_changed}}.\n\nJust letting you know. There's nothing you need to do.",
      button_label: null,
    },
    locked: [],
    parts: [
      { key: "footer", label: "Footer", when: "Always", required: true, place: "footer", starting: "You're receiving this because you signed {{who}} up to volunteer through {{brand}}." },
    ],
    cases: [
      { key: "switched", label: "Switched shifts", blocks: [{ kind: "body" }, { kind: "footer", part: "footer" }] },
      {
        key: "canceled",
        label: "Canceled a shift",
        vars: { did: "canceled a shift", what_changed: "is no longer signed up for Concessions, 4:00–6:00 PM" },
        blocks: [{ kind: "body" }, { kind: "footer", part: "footer" }],
      },
    ],
  },
  {
    key: "volunteer_contact_reminder",
    group: "Volunteers",
    name: "Reminder for people they signed up",
    description:
      "Goes the day before to whoever signed up people with no email of their own (a parent who signed up their child), with everyone's shifts tomorrow.",
    fields: [
      { key: "first_name", label: "Their first name", sample: "Sam" },
      { key: "who", label: "Who's volunteering (often a child)", sample: "Riley" },
      { key: "event_name", label: "Event name", sample: "Lakeside Marching Classic" },
      { key: "at_venue", label: "“at” and the venue (blank when there's none)", sample: "at Lakeside Stadium" },
      { key: "is_or_are", label: "“is” or “are”", sample: "is" },
      { key: "is_the_shift", label: "“is the shift” or “are the shifts”", sample: "is the shift" },
      { key: "shifts", label: "“shift” or “shifts”", sample: "shift" },
      { key: "the_lead_is", label: "“The Coordinator is” or “The Coordinators are”", sample: "The Coordinator is" },
      { key: "leads", label: "The coordinators' names and phone numbers", sample: "Pat Moreno at (512) 555-0142" },
    ],
    required: [],
    private: ["who"],
    starting: {
      subject: "Tomorrow: their {{shifts}} at {{event_name}}",
      heading: "See you tomorrow at {{event_name}}",
      body: "Hi {{first_name}}, a reminder that {{who}} {{is_or_are}} volunteering tomorrow {{at_venue}}. Here {{is_the_shift}}.",
      button_label: "Change or cancel their shifts",
    },
    locked: [],
    parts: [
      { key: "leads", label: "Who to ask on the day", when: "When their sign-up has a coordinator", starting: "Questions on the day? {{the_lead_is}} {{leads}}." },
      { key: "cancel", label: "If they can't make it", when: "Always, after the rest", starting: "Can't make it anymore? Please cancel below so someone else can take the spot." },
      { key: "footer", label: "Footer", when: "Always", required: true, place: "footer", starting: "You're receiving this because you signed up {{who}} to volunteer through {{brand}}." },
    ],
    cases: [
      contactCase("One person", [{ ...THEIR_SHIFT, detail: SHIFT_1.detail }], {}),
      contactCase("Two people", [{ ...THEIR_SHIFT, detail: SHIFT_1.detail }, { title: "Jordan L. · Setup crew · 2:00–4:00 PM", detail: SHIFT_2.detail }], {
        who: "Riley and Jordan",
        is_or_are: "are",
        is_the_shift: "are the shifts",
        shifts: "shifts",
      }),
    ],
  },
  {
    key: "volunteer_items_signup",
    group: "Volunteers",
    name: "Signed up to bring something",
    description: "Goes to someone who signs up only to bring things. It comes with a calendar invite for the event day.",
    fields: [...itemFields, { key: "other_people", label: "“1 other person” or “2 other people”", sample: "1 other person" }],
    required: [],
    starting: {
      subject: "You're signed up: {{event_name}}",
      heading: "You're signed up for {{event_name}}",
      body: "Thanks, {{first_name}}. Here's what you're bringing {{to_venue}}.\n\nWe'll send a reminder the day before.",
      button_label: "View or cancel my sign-ups",
    },
    locked: [],
    parts: [
      { key: "group", label: "Other people they signed up", when: "When they signed up other people too", starting: "You also signed up {{other_people}}.", then: GROUP_NOTES_THEN },
      { key: "calendar", label: "Calendar note", when: "When what they're bringing has a calendar invite", required: true, starting: ITEMS_CALENDAR_TIP },
      { key: "shared_device", label: "Signed up on a shared device", when: "When they signed up on a sign-up kiosk (one device passed around a meeting or set at the door)", starting: SHARED_DEVICE_NOTE },
      {
        key: "footer",
        label: "Footer",
        when: "Always",
        required: true,
        place: "footer",
        starting: "You're receiving this because you signed up to bring an item through {{brand}}.",
        then: "“Keep this link private. Anyone who has it can change your sign-ups.”",
      },
    ],
    cases: [
      itemsSignupCase("Bringing things", false),
      itemsSignupCase("Other people they signed up", true),
      itemsSignupCase("Signed up on a sign-up kiosk", false, true),
    ],
  },
  {
    key: "volunteer_items_reminder",
    group: "Volunteers",
    name: "Reminder of what they're bringing",
    description: "Goes to each person bringing something, the day before the event.",
    fields: itemFields,
    required: [],
    starting: {
      subject: "Tomorrow: what you're bringing to {{event_name}}",
      heading: "See you tomorrow at {{event_name}}",
      body: "Hi {{first_name}}, a reminder of what you're bringing tomorrow {{to_venue}}.\n\nCan't bring it anymore? Please cancel below so someone else can sign up.",
      button_label: "View or cancel my sign-ups",
    },
    locked: [],
    parts: [
      { key: "footer", label: "Footer", when: "Always", required: true, place: "footer", starting: "You're receiving this because you signed up to bring an item through {{brand}}." },
    ],
    cases: [
      {
        key: "one",
        label: "The day before",
        blocks: [{ kind: "body" }, { kind: "rows", rows: [ITEM_1, ITEM_2] }, { kind: "button", label: "View or cancel my sign-ups" }, { kind: "footer", part: "footer" }],
      },
    ],
  },
  {
    key: "volunteer_items_invite",
    group: "Volunteers",
    name: "Calendar invite for what they're bringing",
    description:
      "Goes to someone who signs up for shifts and to bring things, right after their confirmation. It carries the calendar invite for the event day; each shift has its own.",
    fields: [
      { key: "first_name", label: "Their first name", sample: "Sam" },
      { key: "event_name", label: "Event name", sample: "Fall Fair" },
      { key: "event_day", label: "Event day", sample: "Sat, Oct 24" },
    ],
    required: [],
    starting: {
      subject: "Calendar invite: what you're bringing, {{event_day}}",
      heading: "Calendar invite: what you're bringing",
      body: "{{event_name}} · {{event_day}}",
      button_label: "View or cancel my sign-ups",
    },
    locked: [],
    parts: [{ key: "calendar", label: "Calendar note", when: "Always", required: true, starting: ITEMS_CALENDAR_TIP }],
    cases: [
      {
        key: "one",
        label: "Calendar invite",
        blocks: [{ kind: "body" }, { kind: "part", key: "calendar" }, { kind: "rows", rows: [ITEM_1, ITEM_2] }, { kind: "button", label: "View or cancel my sign-ups" }, { kind: "footer" }],
      },
    ],
  },
  {
    key: "volunteer_item_canceled",
    group: "Volunteers",
    name: "Item canceled",
    description:
      "Goes to someone when they cancel something they were bringing, or the organizer takes them off it. Their calendar invite is updated, or removed when nothing is left.",
    fields: [
      { key: "first_name", label: "Their first name", sample: "Sam" },
      { key: "event_name", label: "Event name", sample: "Fall Fair" },
      { key: "item", label: "What they're no longer bringing", sample: "Brownies" },
      {
        key: "what_happened",
        label: "What happened: they canceled, or the organizer took them off it",
        sample: "thanks for letting the organizers of Fall Fair know",
      },
    ],
    required: ["item"],
    starting: {
      subject: "Canceled: {{item}} for {{event_name}}",
      heading: "You're no longer bringing {{item}}",
      body: "Hi {{first_name}}, {{what_happened}}.",
      button_label: "View my sign-ups",
    },
    locked: [],
    parts: [
      { key: "still_bringing", label: "What they're still bringing", when: "When they're still bringing something", starting: "You're still bringing what's listed below. Your calendar invite now shows just these." },
      { key: "cal_updated", label: "Calendar note: Still bringing something", when: "When they're still bringing something", required: true, starting: UPDATED_TIP },
      { key: "cal_removed", label: "Calendar note: Nothing left", when: "When they're no longer bringing anything", required: true, starting: REMOVED_TIP },
    ],
    cases: [
      {
        key: "left",
        label: "Still bringing something",
        blocks: [{ kind: "body" }, { kind: "part", key: "still_bringing" }, { kind: "part", key: "cal_updated" }, { kind: "rows", rows: [ITEM_2] }, { kind: "button", label: "View my sign-ups" }, { kind: "footer" }],
      },
      {
        key: "none",
        label: "Nothing left",
        blocks: [{ kind: "body" }, { kind: "part", key: "cal_removed" }, { kind: "button", label: "See what's still needed" }, { kind: "footer" }],
      },
      {
        key: "organizer",
        label: "The organizer took them off it",
        vars: { what_happened: "the organizer of Fall Fair took you off Brownies, so you don't need to bring it" },
        blocks: [{ kind: "body" }, { kind: "part", key: "cal_removed" }, { kind: "button", label: "View my sign-ups" }, { kind: "footer" }],
      },
    ],
  },
  {
    key: "volunteer_items_updated",
    group: "Volunteers",
    name: "Event changed, for what they're bringing",
    description:
      "Goes to everyone bringing something when the organizer changes the event's day, place, or name. Their calendar invite is updated.",
    fields: [
      { key: "first_name", label: "Their first name", sample: "Sam" },
      { key: "event_name", label: "Event name", sample: "Fall Fair" },
      { key: "event_day", label: "Event day", sample: "Saturday, October 24" },
      { key: "at_place", label: "“at” and the place (blank when there's none)", sample: "at Cedar Ridge Elementary" },
    ],
    required: [],
    starting: {
      subject: "Updated: what you're bringing to {{event_name}}",
      heading: "Your event changed",
      body: "Hi {{first_name}}, the organizers of {{event_name}} updated the event. It's on {{event_day}} {{at_place}}.",
      button_label: "View or cancel my sign-ups",
    },
    locked: [],
    parts: [{ key: "calendar", label: "Calendar note", when: "Always", required: true, starting: UPDATED_TIP }],
    cases: [
      {
        key: "one",
        label: "Event changed",
        blocks: [{ kind: "body" }, { kind: "part", key: "calendar" }, { kind: "rows", rows: [ITEM_1, ITEM_2] }, { kind: "button", label: "View or cancel my sign-ups" }, { kind: "footer" }],
      },
    ],
  },
  {
    key: "director_registered",
    group: "Band and group directors",
    name: "Registered",
    description: "Goes to a director when they register their band or group.",
    fields: [...directorFields, { key: "event_dates", label: "Event dates", sample: "Oct 24, 2026" }],
    required: [],
    starting: {
      subject: "Registered: {{band_name}} at {{event_name}}",
      heading: "{{band_name}} is registered",
      body: "Thanks. {{school}} is registered for {{event_name}} ({{event_dates}}).\n\nYou can review or change your registration while registration is open. We'll email you when your times are posted.",
      button_label: "View my registration",
    },
    locked: ["Then: their classification, people, and vehicles"],
  },
  {
    key: "director_invite",
    group: "Band and group directors",
    name: "Invited to register",
    description: "Goes to a director the organizer invites to register, with their details already filled in.",
    fields: [
      { key: "first_name", label: "Their first name (blank if unknown)", sample: "Jordan" },
      { key: "host", label: "The organizer's name", sample: "Pat Rivera" },
      { key: "group", label: "band or group", sample: "band" },
      { key: "event_name", label: "Event name", sample: "Lakeside Marching Classic" },
      { key: "event_dates", label: "Event dates", sample: "Oct 24, 2026" },
      { key: "at_venue", label: "“at” and the venue (blank when there's none)", sample: "at Lakeside Stadium" },
    ],
    required: [],
    starting: {
      subject: "You're invited: {{event_name}}",
      heading: "You're invited: {{event_name}}",
      body: "Hi {{first_name}}. {{host}} would love to have your {{group}} at {{event_name}}, {{event_dates}} {{at_venue}}.\n\nYour {{group}}'s details are saved. Check them, change anything you need, and register.",
      button_label: "Review and register",
    },
    locked: ["Registration closes at the end of {the deadline}. (when there is one)"],
  },
  {
    key: "director_times_posted",
    group: "Band and group directors",
    name: "Performance times posted",
    description: "Goes to each band's directors when the performance order is published.",
    fields: [...directorFields, { key: "round", label: "performance or preliminary", sample: "performance" }],
    required: [],
    starting: {
      subject: "{{Round}} time: {{band_name}} at {{event_name}}",
      heading: "Your {{round}} time at {{event_name}}",
      body: "The performance order for {{event_name}} is posted. Here are the times for {{band_name}}.",
      button_label: "See the full schedule",
    },
    locked: [timeRows],
  },
  {
    key: "director_finals_posted",
    group: "Band and group directors",
    name: "Finals times posted",
    description: "Goes to each finalist's directors when the finals order is published.",
    fields: directorFields,
    required: [],
    starting: {
      subject: "Finals time: {{band_name}} at {{event_name}}",
      heading: "You're in the finals at {{event_name}}",
      body: "Congratulations. {{band_name}} is performing in finals. Here are your finals times.",
      button_label: "See the full schedule",
    },
    locked: [timeRows],
  },
  {
    key: "director_times_changed",
    group: "Band and group directors",
    name: "Performance times changed",
    description: "Goes to a band's directors when the organizer changes their times after publishing.",
    fields: [...directorFields, { key: "round", label: "finals, preliminary, or blank", sample: "preliminary" }],
    required: [],
    starting: {
      subject: "Time change: {{band_name}} at {{event_name}}",
      heading: "Updated {{round}} times for {{band_name}}",
      body: "The organizer updated the {{round}} schedule for {{event_name}}. Here are your current {{round}} times; please use these from now on.",
      button_label: "See the full schedule",
    },
    locked: [timeRows],
  },
  {
    key: "director_rooms_posted",
    group: "Band and group directors",
    name: "Group event schedule posted",
    description: "Goes to each group's directors when a group event's room schedule is published.",
    fields: directorFields,
    required: [],
    starting: {
      subject: "Your schedule: {{band_name}} at {{event_name}}",
      heading: "{{band_name}}'s schedule at {{event_name}}",
      body: "The schedule for {{event_name}} is posted. Here's where {{school}} needs to be, and when.",
      button_label: "See the full schedule",
    },
    locked: [roomRows],
  },
  {
    key: "director_rooms_changed",
    group: "Band and group directors",
    name: "Group event schedule changed",
    description: "Goes to a group's directors when the organizer changes their room times.",
    fields: directorFields,
    required: [],
    starting: {
      subject: "New times for {{band_name}} at {{event_name}}",
      heading: "New times for {{band_name}}",
      body: "The organizer changed the schedule for {{event_name}}. Here are {{band_name}}'s new times.",
      button_label: "See the full schedule",
    },
    locked: [roomRows],
  },
  {
    key: "director_file_shared",
    group: "Band and group directors",
    name: "File shared",
    description: "Goes to the directors who registered when the organizer shares a file with them.",
    fields: fileFields,
    required: [],
    starting: {
      subject: "{{Change}}: {{file_name}} · {{event_name}}",
      heading: "{{Change}}: {{file_name}}",
      body: "There's {{a_change}} file for {{event_name}} ({{event_date}}).\n\nSign in with the email you registered your band with to open it.",
      button_label: "Open {{file_name}}",
    },
    locked: [],
  },
  {
    key: "event_canceled_volunteer",
    group: "Canceled events",
    name: "Volunteers",
    description: "Goes to each volunteer with a shift or something to bring when a host cancels the whole event and chooses to email people.",
    fields: canceledFields,
    required: [],
    starting: {
      subject: "{{event_name}} is canceled",
      heading: "{{event_name}} is canceled",
      body: "Hi {{first_name}}, {{organizer}} canceled {{event_name}} ({{event_when}}). You don't need to come or bring anything.",
      button_label: null,
    },
    locked: [canceledNote, "Then: the shifts they had and what they were bringing", calendarRemoved, canceledReply],
  },
  {
    key: "event_canceled_director",
    group: "Canceled events",
    name: "Band and group directors",
    description: "Goes to each registered director when a host cancels the whole event and chooses to email people.",
    fields: [...canceledFields, { key: "groups", label: "The bands or groups they registered", sample: "Lincoln High Band" }],
    required: [],
    starting: {
      subject: "{{event_name}} is canceled",
      heading: "{{event_name}} is canceled",
      body: "Hi {{first_name}}, {{organizer}} canceled {{event_name}} ({{event_when}}), so the registration for {{groups}} is canceled too.\n\nIf you added it to your own calendar, take it off there.",
      button_label: null,
    },
    locked: [canceledNote, canceledReply],
  },
  {
    key: "event_canceled_family",
    group: "Canceled events",
    name: "Families visiting a school",
    description: "Goes to each registered family when a host cancels a visitor day and chooses to email people.",
    fields: canceledFields,
    required: [],
    starting: {
      subject: "{{event_name}} is canceled",
      heading: "{{event_name}} is canceled",
      body: "Hi {{first_name}}, {{organizer}} canceled {{event_name}} ({{event_when}}), so your visit is canceled too.",
      button_label: null,
    },
    locked: [canceledNote, calendarRemoved, canceledReply],
  },
  {
    key: "event_canceled_booking",
    group: "Canceled events",
    name: "Booked conferences and meetings",
    description: "Goes to each parent or guest with a booking when a host cancels all of an event's conferences or meetings and chooses to email people.",
    fields: [...canceledFields, { key: "your_meetings", label: "“conference is”, “conferences are”, “meeting is”, or “meetings are”", sample: "conference is" }],
    required: [],
    starting: {
      subject: "{{event_name}} is canceled",
      heading: "{{event_name}} is canceled",
      body: "Hi {{first_name}}, {{organizer}} canceled {{event_name}} ({{event_when}}), so your {{your_meetings}} canceled too.",
      button_label: null,
    },
    locked: [canceledNote, "Then: the times they booked", calendarRemoved, canceledReply],
  },
  {
    key: "event_canceled_team",
    group: "Canceled events",
    name: "The event's team",
    description: "Always goes to the other hosts, Co-hosts, Volunteer Leads, and Coordinators when a host cancels the event.",
    fields: canceledFields,
    required: [],
    starting: {
      subject: "{{event_name}} is canceled",
      heading: "{{event_name}} is canceled",
      body: "Hi {{first_name}}, {{event_name}} ({{event_when}}) was canceled. Its page is down, sign-up is closed, and reminders have stopped.",
      button_label: null,
    },
    locked: [canceledNote, "Whether the people who signed up were emailed", canceledReply],
  },
  {
    key: "event_canceled_calendar",
    group: "Canceled events",
    name: "Takes a calendar invite off",
    description: "A short email that takes one calendar invite off when a host cancels the event. It goes even when the host chooses not to email people, and once for each extra invite someone has.",
    fields: [...canceledFields, { key: "invite", label: "The calendar invite it takes off", sample: "Volunteer: Ticket booth (Spring Carnival)" }],
    required: [],
    starting: {
      subject: "Canceled: {{invite}}",
      heading: "{{event_name}} is canceled",
      body: "{{organizer}} canceled {{event_name}} ({{event_when}}). This email takes “{{invite}}” off your calendar. In Gmail, you may need to open this email first.",
      button_label: null,
    },
    locked: [canceledReply],
  },
];

export const systemEmail = (key: string) => SYSTEM_EMAILS.find((e) => e.key === key);

/** Fields every email has. */
export const COMMON_FIELDS: SystemEmailField[] = [{ key: "brand", label: "Our product name", sample: "" }];

const FIELD = /\{\{\s*([A-Za-z_]+)\s*\}\}/g;

/** The fields an email knows, with {{Kind}}-style capitalized versions allowed for any field. */
function known(email: SystemEmail, key: string) {
  const k = key[0].toLowerCase() + key.slice(1);
  return k === "brand" || email.fields.some((f) => f.key === k);
}

/** Fill {{fields}}. {{Field}} with a capital letter capitalizes the value. Unknown fields stay as typed. */
export function fillSystemText(email: SystemEmail, text: string, vars: Record<string, string>) {
  return text.replace(FIELD, (whole, key: string) => {
    if (!known(email, key)) return whole;
    const k = key[0].toLowerCase() + key.slice(1);
    const v = vars[k] ?? "";
    return key[0] !== k[0] && v ? v[0].toUpperCase() + v.slice(1) : v;
  });
}

/** What's wrong with an edited version, or null. */
export function checkSystemText(email: SystemEmail, t: SystemEmailText): string | null {
  if (!t.subject.trim()) return "Add a subject.";
  if (!t.heading.trim()) return "Add a heading.";
  if (!t.body.trim()) return "Write the message.";
  if (t.subject.length > 300 || t.heading.length > 200 || t.body.length > 5000) return "That's too long.";
  if ((t.button_label ?? "").length > 60) return "Keep the button text under 60 characters.";
  for (const part of email.parts ?? []) {
    const words = partText(email, t, part.key);
    if (part.required && !words.trim()) return `Write “${part.label}”: people need it.`;
    if (words.length > 1000) return `“${part.label}” is too long.`;
  }
  const partWords = (email.parts ?? []).map((p) => partText(email, t, p.key)).join("\n");
  const all = `${t.subject}\n${t.heading}\n${t.body}\n${t.button_label ?? ""}\n${partWords}`;
  const unknown = [...all.matchAll(FIELD)].map((m) => m[1]).filter((k) => !known(email, k));
  if (unknown.length) return `This email doesn't have ${[...new Set(unknown)].map((k) => `{{${k}}}`).join(", ")}. Use the fields listed under the editor.`;
  const used = new Set([...all.matchAll(FIELD)].map((m) => m[1].toLowerCase()));
  const inSubject = [...t.subject.matchAll(FIELD)].map((m) => m[1].toLowerCase());
  const hidden = (email.private ?? []).filter((k) => inSubject.includes(k));
  if (hidden.length) return `Leave ${hidden.map((k) => `{{${k}}}`).join(", ")} out of the subject: children's names never go in subjects.`;
  const missing = email.required.filter((k) => !used.has(k));
  if (missing.length) return `Keep ${missing.map((k) => `{{${k}}}`).join(", ")} in the email: people need it.`;
  return null;
}

/** A sentence part's words as saved, or its starting words when this version has none for it. */
export function partText(email: SystemEmail, t: SystemEmailText | null, key: string) {
  const saved = t?.parts?.[key];
  return typeof saved === "string" ? saved : (email.parts?.find((p) => p.key === key)?.starting ?? "");
}

/** Fill {{fields}}, then tidy what a blank field leaves: a double space, or a space before a comma. */
function filled(email: SystemEmail, s: string, vars: Record<string, string>) {
  return fillSystemText(email, s, vars)
    .replace(/[ \t]+/g, " ")
    .replace(/ ([.,;:)])/g, "$1")
    .replace(/\( /g, "(")
    .trim();
}

/** One sentence part, filled in: "" when it's left blank (leave it out). `t` null: the starting words. */
export function systemPartWords(email: SystemEmail, t: SystemEmailText | null, key: string, vars: Record<string, string>) {
  return filled(email, partText(email, t, key), vars);
}

/** The finished words: the saved version filled in, as emailLayout takes them. */
export function systemEmailWords(email: SystemEmail, t: SystemEmailText, vars: Record<string, string>) {
  const fill = (s: string) => filled(email, s, vars);
  return {
    subject: fill(t.subject),
    heading: fill(t.heading),
    paragraphs: t.body
      .replace(/\r\n/g, "\n")
      .split(/\n\s*\n/)
      .map(fill)
      .filter(Boolean),
    button: t.button_label ? fill(t.button_label) : null,
  };
}

/** Sample values for the preview and the test email. */
export const sampleVars = (email: SystemEmail, brandName: string) => ({
  brand: brandName,
  ...Object.fromEntries(email.fields.map((f) => [f.key, f.sample])),
});

export type PreviewPiece =
  | { kind: "text"; text: string; part?: string; body?: boolean }
  | { kind: "fixed"; text: string }
  | { kind: "rows"; rows: PreviewRow[] }
  | { kind: "button"; label: string }
  | { kind: "footer"; text: string; part?: string; tail?: string };

/** One preview case of an edited version, as the email would send it with the case's sample details. */
export function previewEmail(email: SystemEmail, t: SystemEmailText, caseKey: string, brandName: string) {
  const c = email.cases?.find((x) => x.key === caseKey) ?? email.cases?.[0];
  const vars = { ...sampleVars(email, brandName), ...(c?.vars ?? {}) };
  const words = systemEmailWords(email, t, vars);
  const pieces: PreviewPiece[] = [];
  for (const b of c?.blocks ?? []) {
    if (b.kind === "body") words.paragraphs.forEach((text) => pieces.push({ kind: "text", text, body: true }));
    else if (b.kind === "part") {
      const text = systemPartWords(email, t, b.key, vars);
      if (text) pieces.push({ kind: "text", text, part: b.key });
    } else if (b.kind === "fixed") pieces.push({ kind: "fixed", text: b.text });
    else if (b.kind === "rows") pieces.push({ kind: "rows", rows: b.rows });
    else if (b.kind === "button") pieces.push({ kind: "button", label: words.button || b.label });
    else pieces.push({ kind: "footer", text: b.part ? systemPartWords(email, t, b.part, vars) : "", part: b.part, tail: b.tail });
  }
  return { subject: words.subject, heading: words.heading, pieces };
}

/** The first preview case that shows a part: the editor switches to it when its box is chosen. */
export const caseForPart = (email: SystemEmail, part: string) =>
  email.cases?.find((c) => c.blocks.some((b) => (b.kind === "part" && b.key === part) || (b.kind === "footer" && b.part === part)))?.key;
