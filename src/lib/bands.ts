import { z } from "zod";
import { utcToZonedDate } from "@/lib/time";
import { normalizePhone } from "@/lib/phone";

// Band registration fields, shared by the director's form and the host's edits.

const count = (label: string, max = 1000) =>
  z.coerce.number({ message: `${label}: enter a number` }).int(`${label}: whole numbers only`).min(0, `${label} can't be negative`).max(max, `${label} looks too high`);

export const bandSchema = z.object({
  schoolName: z.string().trim().min(2, "School name is required").max(150),
  bandName: z.string().trim().min(2, "Ensemble name is required").max(150),
  classification: z.string().trim().min(1, "Pick a classification"),
  // Optional: some hosts use it to mail receipts or awards.
  schoolAddress: z
    .string()
    .trim()
    .max(300)
    .refine((v) => v === "" || v.length >= 5, "Please enter the full school address, or leave it blank."),
  contactEmail: z.string().trim().toLowerCase().email("Contact email isn't valid"),
  headDirectorName: z.string().trim().min(2, "Head director's name is required").max(150),
  headDirectorEmail: z.string().trim().toLowerCase().email("Head director's email isn't valid"),
  headDirectorPhone: z
    .string()
    .trim()
    .transform((v, ctx) => {
      const p = normalizePhone(v);
      if (!p) ctx.addIssue({ code: "custom", message: "Head director's mobile: enter a 10-digit number" });
      return p ?? "";
    }),
  assistantDirectors: z
    .string()
    .max(1000)
    .transform((v) =>
      v
        .split(/[\n,]/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 20),
    ),
  studentCount: count("Performers", 1000),
  chaperoneCount: count("Chaperones", 500),
  busCount: count("Buses", 50),
  boxTruckCount: count("Box trucks", 20),
  truckTrailerCount: count("Truck/trailer combos", 20),
  semiTruckCount: count("Semi trucks", 20),
  contestDayConflicts: z.string().trim().max(2000).transform((v) => v || null),
  specialNeeds: z.string().trim().max(2000).transform((v) => v || null),
  // Only on the form when the host offers meals (after the 20270111000000 update): how many of each option.
  mealCounts: z.record(z.string().min(1).max(40), z.number().int("Meals: whole numbers only").min(0).max(2000, "Meals: that looks too high")).optional(),
  mealNote: z.string().trim().max(300, "Meals: keep the note under 300 characters").transform((v) => v || null).optional(),
});

export type BandInput = z.infer<typeof bandSchema>;

/** The meal order from the form ("meal:Regular" = 110), only when the form showed it. A blank count is 0. */
function mealFields(formData: FormData) {
  if (!formData.has("mealsShown")) return {};
  const counts: Record<string, number> = {};
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("meal:")) continue;
    const raw = String(value).trim();
    counts[key.slice(5)] = raw === "" ? 0 : /^\d+$/.test(raw) ? Number(raw) : NaN;
  }
  return { mealCounts: counts, mealNote: String(formData.get("mealNote") ?? "") };
}

export function parseBand(formData: FormData) {
  return bandSchema.safeParse({
    schoolName: formData.get("schoolName") ?? "",
    bandName: formData.get("bandName") ?? "",
    classification: formData.get("classification") ?? "",
    schoolAddress: formData.get("schoolAddress") ?? "",
    contactEmail: formData.get("contactEmail") ?? "",
    headDirectorName: formData.get("headDirectorName") ?? "",
    headDirectorEmail: formData.get("headDirectorEmail") ?? "",
    headDirectorPhone: formData.get("headDirectorPhone") ?? "",
    assistantDirectors: formData.get("assistantDirectors") ?? "",
    studentCount: formData.get("studentCount") ?? "",
    chaperoneCount: formData.get("chaperoneCount") ?? "",
    busCount: formData.get("busCount") || 0,
    boxTruckCount: formData.get("boxTruckCount") || 0,
    truckTrailerCount: formData.get("truckTrailerCount") || 0,
    semiTruckCount: formData.get("semiTruckCount") || 0,
    contestDayConflicts: formData.get("contestDayConflicts") ?? "",
    specialNeeds: formData.get("specialNeeds") ?? "",
    ...mealFields(formData),
  });
}

/** Column names in the bands table. */
export function bandColumns(v: BandInput) {
  return {
    school_name: v.schoolName,
    band_name: v.bandName,
    classification: v.classification,
    school_address: v.schoolAddress,
    contact_email: v.contactEmail,
    head_director_name: v.headDirectorName,
    head_director_email: v.headDirectorEmail,
    head_director_phone: v.headDirectorPhone,
    assistant_directors: v.assistantDirectors,
    student_count: v.studentCount,
    chaperone_count: v.chaperoneCount,
    bus_count: v.busCount,
    box_truck_count: v.boxTruckCount,
    truck_trailer_count: v.truckTrailerCount,
    semi_truck_count: v.semiTruckCount,
    contest_day_conflicts: v.contestDayConflicts,
    special_needs: v.specialNeeds,
    ...(v.mealCounts !== undefined ? { meal_counts: v.mealCounts, meal_note: v.mealNote ?? null } : {}),
  };
}

/** The registration form's "Don't keep my details after this contest" box (trust signals, 2026-12-17). */
export function forgetChoice(formData: FormData) {
  return { forget_after_event: formData.get("forgetDetails") === "on" };
}

export type BandRow = {
  id: string;
  event_id: string;
  /** Empty once the registration's details are deleted (20270308000000_trust_signals.sql). */
  director_user_id: string | null;
  school_name: string;
  band_name: string;
  classification: string;
  school_address: string;
  contact_email: string;
  head_director_name: string;
  head_director_email: string;
  head_director_phone: string;
  assistant_directors: string[];
  student_count: number;
  chaperone_count: number;
  bus_count: number;
  box_truck_count: number;
  truck_trailer_count: number;
  semi_truck_count: number;
  contest_day_conflicts: string | null;
  special_needs: string | null;
  created_at: string;
  /** Withdrawn: by the director, or by the organizer's team on contest day. */
  scratched_at?: string | null;
};

export const BAND_COLUMNS =
  "id, event_id, director_user_id, school_name, band_name, classification, school_address, contact_email, head_director_name, head_director_email, head_director_phone, assistant_directors, student_count, chaperone_count, bus_count, box_truck_count, truck_trailer_count, semi_truck_count, contest_day_conflicts, special_needs, created_at, scratched_at";

/** Ready position default: lined up this many minutes before performing. Hosts can change it per event. */
export const DEFAULT_READY_MINUTES = 5;

const addMinutes = (iso: string, minutes: number) => new Date(new Date(iso).getTime() + minutes * 60_000).toISOString();

/** When warm-up ends, if both the start and the length are known. */
export const warmUpEndAt = (warmUpAt: string | null, minutes: number | null) =>
  warmUpAt && minutes ? addMinutes(warmUpAt, minutes) : null;

/** When the band must be in the ready position. */
export const readyAt = (performAt: string | null, minutesBefore: number) =>
  performAt ? addMinutes(performAt, -minutesBefore) : null;

type RegistrationWindow = {
  status: string;
  timezone: string;
  band_registration_open: boolean;
  band_registration_deadline: string | null;
  /** The day registration opens (empty: when the event is published). Select it wherever this is used. */
  band_registration_opens_on: string | null;
};

/** Is band registration open right now? Mirrors public.band_registration_is_open(). */
export function registrationIsOpen(e: RegistrationWindow) {
  return e.status === "published" && e.band_registration_open && !opensLater(e) && !deadlinePassed(e);
}

/** Registration is set to open on a day that hasn't come yet (in the event's time zone). */
export function opensLater(e: Pick<RegistrationWindow, "timezone" | "band_registration_opens_on">) {
  return e.band_registration_opens_on != null && utcToZonedDate(new Date().toISOString(), e.timezone) < e.band_registration_opens_on;
}

/** Has the deadline day ended, in the event's time zone? */
export function deadlinePassed(e: Pick<RegistrationWindow, "timezone" | "band_registration_deadline">) {
  return e.band_registration_deadline != null && utcToZonedDate(new Date().toISOString(), e.timezone) > e.band_registration_deadline;
}
