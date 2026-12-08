// Where volunteers see a job's place, and what a job's More options row says (More options spec 2026-12-08, B4, B7,
// 12e, P3, C10). One rule, the database's (`shown_location`, 20270226000000): a volunteer event's job shows its place
// only once it was saved on More options; a list's drop-off place and other kinds' places always show.

export type PlaceStation = {
  location: string | null;
  location_checked_at?: string | null;
  signup_kind?: string | null;
};

/** What volunteers see for this job's or list's place: "Report to: …" or "Drop-off: …", or nothing. */
export function reportTo(station: PlaceStation, eventType: string | null | undefined): { label: "Report to" | "Drop-off"; text: string } | null {
  const text = station.location?.trim();
  if (!text) return null;
  const list = station.signup_kind === "items";
  if (eventType === "volunteer" && !list && !station.location_checked_at) return null;
  return { label: list ? "Drop-off" : "Report to", text };
}

/** "Report to: Craft tent", or null: the line itself, for emails and calendar descriptions. */
export function reportToLine(station: PlaceStation, eventType: string | null | undefined): string | null {
  const r = reportTo(station, eventType);
  return r ? `${r.label}: ${r.text}` : null;
}

export const NEW_DATE = "[new date]";

export type OptionsJob = {
  location: string | null;
  locationChecked: boolean;
  adultsOnly: boolean;
  minAdults: number | null;
};

/**
 * The job page's row (section 3, "What the job page's row says"): what's set, in that order, or what needs doing.
 * `warn` marks the amber ◆ line (a "[new date]", or an old place to check).
 */
export function moreOptionsLine(job: OptionsJob): { text: string; warn: boolean } {
  const place = job.location?.trim() ?? "";
  if (place.includes(NEW_DATE)) return { text: "add the new date in Where volunteers report", warn: true };
  if (place && !job.locationChecked) return { text: "check where volunteers report", warn: true };
  const parts: string[] = [];
  if (place) parts.push(place);
  if (job.adultsOnly) parts.push("adults only (18+)");
  else if (job.minAdults) parts.push(`${job.minAdults} ${job.minAdults === 1 ? "adult" : "adults"} per shift`);
  return parts.length ? { text: parts.join(" · "), warn: false } : { text: "where volunteers report and age rules", warn: false };
}

/** "1 spot per shift kept for an adult (18+)" (C3): the sign-up page's line under a job with adults needed. */
export function adultsKeptLine(n: number): string {
  return n === 1 ? "1 spot per shift kept for an adult (18+)" : `${n} spots per shift kept for adults (18+)`;
}
