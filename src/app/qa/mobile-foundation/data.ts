// Mobile foundation mock-ups: sample data (throwaway route; listed in .git/info/exclude, never committed).
// The same shapes as the phone audit's seed (scratchpad/mobile-audit/seed.sql), worked out here the way the app
// would, so every count on every screen comes from one place (L1, L26). Made-up people only.

export type Person = { name: string; phone: string; checkedIn: boolean; minor?: boolean };
export type Shift = { id: string; start: number; end: number; title: string; cap: number; people: Person[] };
export type Job = { id: string; name: string; shifts: Shift[]; coordinator: string | null; adultsOnly: boolean };
export type Items = { name: string; things: { name: string; needed: number; covered: number }[] };

const JOBS = [
  "Parking lot",
  "Ticket table",
  "Concessions",
  "Face painting",
  "Bounce house",
  "Cake walk",
  "Raffle table",
  "Setup crew",
  "Cleanup crew",
  "First aid",
  "Photo booth",
  "Game booths",
];
const FIRST = ["Maria", "James", "Priya", "Tom", "Angela", "David", "Rachel", "Marcus", "Linda", "Chris", "Sofia", "Ben", "Keisha", "Omar", "Hannah", "Luis", "Grace", "Andre", "Mei", "Jason", "Fatima", "Ryan", "Nicole", "Hector", "Erin", "Samuel", "Tanya", "Kevin", "Leah", "Diego", "Amara", "Paul", "Jenna", "Victor", "Monica", "Aaron", "Yesenia", "Derek", "Laura", "Imran"];
const LAST = ["Lopez", "Carter", "Patel", "Nguyen", "Brooks", "Kim", "Green", "Johnson", "Alvarez", "Walker", "Rossi", "Taylor", "Okafor", "Haddad", "Schmidt", "Ramirez", "Chen", "Dubois", "Washington", "Murphy", "Singh", "Castillo", "Bennett"];

/** Builds an event the way the seed does: some shifts full, some partly filled, some empty. */
function build(jobCount: number, fill: number, now: number | null): Job[] {
  let v = 0;
  return JOBS.slice(0, jobCount).map((name, i) => {
    const j = i + 1;
    const count = j === 8 || j === 9 ? 2 : 4;
    const shifts: Shift[] = [];
    for (let s = 1; s <= count; s++) {
      // Hours as decimals in the event's time zone: 15 = 3:00 PM.
      const start = j === 8 ? 11 + s * 2 : j === 9 ? 21 + s : [15, 17, 19, 21][s - 1];
      const cap = j === 2 || j === 6 ? 2 : j === 1 || j === 8 || j === 9 ? 6 : 4;
      const n = (j + s) % 5 === 0 ? 0 : (j + s) % 3 === 0 ? cap : Math.min(cap, Math.max(0, Math.round(cap * fill) - (s % 2)));
      const people: Person[] = [];
      for (let k = 1; k <= n; k++) {
        v++;
        people.push({
          name: `${FIRST[(v - 1) % 40]} ${LAST[(v * 7) % 23]}`,
          phone: `(512) 555-${String(1000 + v).padStart(4, "0")}`,
          checkedIn: now !== null && start < now && k % 4 !== 0,
        });
      }
      shifts.push({ id: `${j}-${s}`, start, end: start + 2, title: start < 17 ? "Afternoon shift" : "Evening shift", cap, people });
    }
    return { id: String(j), name, shifts, coordinator: j === 1 || j === 3 ? "Colin Reyes" : null, adultsOnly: name === "Parking lot" || name === "First aid" };
  });
}

/** Two children a parent signed up, on Face painting's first shift with room (as in the seed). */
function addKids(jobs: Job[]) {
  const face = jobs.find((j) => j.name === "Face painting");
  for (const kid of ["Ava W.", "Liam W."]) {
    const sh = face?.shifts.find((s) => s.people.length < s.cap);
    sh?.people.push({ name: kid, phone: "(512) 555-1003", checkedIn: false, minor: true });
  }
}

// Spring Book Fair Night: published, in March, filling gaps (10 jobs, 36 shifts).
export const BOOK_FAIR = { name: "Spring Book Fair Night", date: "Sat, Mar 13, 2027", jobs: build(10, 0.5, null) };
addKids(BOOK_FAIR.jobs);
// A few jobs that filled up early (Ticket table, Cake walk, and First aid), so "Needs work" has something to leave out.
let extra = 500;
for (const j of BOOK_FAIR.jobs.filter((j) => ["Ticket table", "Cake walk", "First aid"].includes(j.name)))
  for (const s of j.shifts)
    while (s.people.length < s.cap) {
      extra++;
      s.people.push({ name: `${FIRST[extra % 40]} ${LAST[(extra * 5) % 23]}`, phone: `(512) 555-${String(1000 + extra).padStart(4, "0")}`, checkedIn: false });
    }
export const BOOK_FAIR_ITEMS: Items = {
  name: "Bake sale donations",
  things: [
    { name: "Cookies (2 dozen)", needed: 6, covered: 0 },
    { name: "Brownies (1 pan)", needed: 4, covered: 0 },
    { name: "Bottled water (case)", needed: 5, covered: 0 },
  ],
};

// Spring Book Fair Night before sign-up opens (Mon, Jan 4): the same jobs and shifts, nobody signed up yet.
export const BOOK_FAIR_LATER = { ...BOOK_FAIR, jobs: BOOK_FAIR.jobs.map((j) => ({ ...j, shifts: j.shifts.map((s) => ({ ...s, people: [] })) })) };
export const BOOK_FAIR_ITEMS_LATER: Items = { ...BOOK_FAIR_ITEMS, things: BOOK_FAIR_ITEMS.things.map((t) => ({ ...t, covered: 0 })) };

// Fall Cleanup Day: published, every shift full (for "Nothing needs work"), 6 jobs, 20 shifts, no things to bring.
const CLEANUP_NAMES = ["Check-in table", "Litter pickup", "Garden beds", "Paint crew", "Snack table", "Tool return"];
export const CLEANUP = {
  name: "Fall Cleanup Day",
  jobs: build(6, 1, null).map((j, i) => {
    let n = 900 + i * 40;
    return {
      ...j,
      name: CLEANUP_NAMES[i],
      coordinator: i < 3 ? "Colin Reyes" : null,
      shifts: j.shifts.map((s) => {
        const people = [...s.people];
        while (people.length < s.cap) {
          n++;
          people.push({ name: `${FIRST[n % 40]} ${LAST[(n * 3) % 23]}`, phone: `(512) 555-${String(1000 + (n % 9000)).padStart(4, "0")}`, checkedIn: false });
        }
        return { ...s, people };
      }),
    };
  }),
};

// Winter Carnival: published and happening now (8:45 PM), 12 jobs, 44 shifts, check-in under way.
export const NOW = 20.75;
export const CARNIVAL = { name: "Winter Carnival", date: "Sat, Dec 5", jobs: build(12, 0.75, NOW) };

// Field Day 2027: a draft left part-way, 9 jobs, 6 with shifts and 3 still needing one, nobody signed up.
const fieldDay = build(9, 0, null).map((j, i) => ({ ...j, coordinator: null, shifts: i >= 6 ? [] : j.shifts }));
const FIELD_DAY_NAMES = ["Check-in table", "Relay races", "Water station", "Sack races", "Tug of war", "Snack tent", "Face painting", "Setup crew", "Cleanup crew"];
export const FIELD_DAY = { name: "Field Day 2027", date: "Fri, May 14, 2027", jobs: fieldDay.map((j, i) => ({ ...j, name: FIELD_DAY_NAMES[i] })) };

// ---- Worked-out facts (one helper per fact, L1) ----

export const filled = (s: Shift) => s.people.length;
export const jobFilled = (j: Job) => j.shifts.reduce((n, s) => n + filled(s), 0);
export const jobCap = (j: Job) => j.shifts.reduce((n, s) => n + s.cap, 0);
export const emptyShifts = (j: Job) => j.shifts.filter((s) => filled(s) === 0).length;
export const totals = (jobs: Job[]) => ({
  filled: jobs.reduce((n, j) => n + jobFilled(j), 0),
  cap: jobs.reduce((n, j) => n + jobCap(j), 0),
  shifts: jobs.reduce((n, j) => n + j.shifts.length, 0),
});
export const itemTotals = (it: Items) => ({
  covered: it.things.reduce((n, t) => n + t.covered, 0),
  needed: it.things.reduce((n, t) => n + t.needed, 0),
});

/**
 * What a job's row says, and whether it needs work. Draft: it needs work until it has a shift (publishing waits).
 * Published: it needs work while it has open spots. Status is always in words.
 */
export function jobStatus(j: Job, published: boolean): { line: string; needs: boolean; full: boolean; warn: boolean } {
  // Amber only for what blocks publishing (L9); open spots after publishing are work to do, said calmly.
  if (j.shifts.length === 0) return { line: "Needs a shift", needs: true, full: false, warn: true };
  const f = jobFilled(j);
  const c = jobCap(j);
  if (!published) return { line: `${j.shifts.length} ${j.shifts.length === 1 ? "shift" : "shifts"} · ${c} spots`, needs: false, full: false, warn: false };
  if (f >= c) return { line: "Full", needs: false, full: true, warn: false };
  const e = emptyShifts(j);
  return { line: `${f} of ${c} filled${e ? ` · ${e} ${e === 1 ? "shift" : "shifts"} with no one yet` : ""}`, needs: true, full: false, warn: false };
}

export function hour(h: number) {
  const whole = Math.floor(h) % 24;
  const m = Math.round((h - Math.floor(h)) * 60);
  const ampm = whole >= 12 ? "PM" : "AM";
  const h12 = whole % 12 === 0 ? 12 : whole % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${ampm}`;
}
export const range = (s: Shift) => `${hour(s.start)} – ${hour(s.end)}`;
export const hhmm = (h: number) => `${String(Math.floor(h) % 24).padStart(2, "0")}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}`;

/** Event day: who's checked in, and shifts this hour and next with open spots (the desk's "Need help now"). */
export function dayFacts(jobs: Job[], now: number) {
  const all = jobs.flatMap((j) => j.shifts.map((s) => ({ job: j, s })));
  const signedUp = all.reduce((n, x) => n + filled(x.s), 0);
  const here = all.reduce((n, x) => n + x.s.people.filter((p) => p.checkedIn).length, 0);
  const helpNow = all
    .filter(({ s }) => s.end > now && s.start < now + 1.5 && filled(s) < s.cap)
    .sort((a, b) => a.s.start - b.s.start || a.job.name.localeCompare(b.job.name));
  return { signedUp, here, helpNow };
}
