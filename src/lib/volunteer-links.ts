// Every link to a job's settings, in one place (More options spec 2026-12-08, section 13, S10, B26). A volunteer
// event's jobs and lists have their own pages now (the job page, More options, Items to bring, Coordinators, Import);
// band contests and every other kind keep today's `volunteering?station=` page and links, unchanged.

export type JobTarget =
  | "job"
  | "more"
  | "duties"
  | "list"
  | "new-date-location"
  | "new-date-instructions"
  | "shift"
  | "coordinators"
  | "import"
  | "add-shifts";

type EventLike = { id: string; event_type?: string | null; eventType?: string | null };
type StationLike = { id: string; items?: boolean; signup_kind?: string | null } | null | undefined;

const isList = (s: StationLike) => Boolean(s && (s.items || s.signup_kind === "items"));

/** The link for one job (or list) and what to open on it. */
export function jobHref(event: EventLike, station: StationLike, target: JobTarget = "job"): string {
  const base = `/dashboard/events/${event.id}`;
  const type = event.event_type ?? event.eventType ?? null;
  if (type !== "volunteer") {
    // Today's page for every other kind (E4): the job's tab, its More options, or the tab after the jobs.
    if (target === "import") return `${base}/volunteering?station=import`;
    if (!station) return `${base}/volunteering`;
    const tab = `${base}/volunteering?station=${station.id}`;
    if (target === "more") return `${tab}&more=1`;
    if (target === "new-date-location") return `${tab}#new-date-location`;
    if (target === "new-date-instructions") return `${tab}#new-date-instructions`;
    if (target === "shift") return `${tab}#new-date-shift`;
    return tab;
  }
  if (target === "import") return `${base}/volunteering/import`;
  if (!station) return `${base}/volunteering`;
  if (isList(station)) {
    // Items to bring: the list's card (its Add box), or its Details drawer at the marker.
    if (target === "new-date-instructions" || target === "new-date-location" || target === "duties" || target === "more")
      return `${base}/things#new-date-instructions-${station.id}`;
    return `${base}/things#list-${station.id}`;
  }
  switch (target) {
    case "more":
      return `${base}/volunteering/more?job=${station.id}`;
    case "new-date-location":
      return `${base}/volunteering/more?job=${station.id}#new-date-location`;
    case "new-date-instructions":
    case "duties":
      return `${base}/volunteering?job=${station.id}#new-date-instructions`;
    case "shift":
      return `${base}/volunteering?job=${station.id}#new-date-shift`;
    case "add-shifts":
      return `${base}/volunteering?job=${station.id}#add-shifts`;
    case "coordinators":
      return `${base}/coordinators?job=${station.id}`;
    default:
      return `${base}/volunteering?job=${station.id}`;
  }
}

/**
 * An old `volunteering?station=` or `?more=` link for a volunteer event (bookmarks, emailed links): where it goes now
 * (section 13, row 9). The hash can't be read on the server, so "#new-date-location" is carried by the page itself.
 */
export function oldStationRedirect(eventId: string, station: string | undefined, list: boolean | null): string {
  const base = `/dashboard/events/${eventId}`;
  if (!station || station === "new") return `${base}/volunteering${station === "new" ? "?add=1" : ""}`;
  if (station === "import") return `${base}/volunteering/import`;
  if (list === null) return `${base}/volunteering`;
  return jobHref({ id: eventId, event_type: "volunteer" }, { id: station, items: list }, "job");
}
