// What parent registration's confirmation and the parent's own page both show. Works on the server and in the browser.
import { LineIcon } from "@/components/line-icon";
import { joinNames } from "@/lib/trust";
import { ID_REMINDER } from "@/lib/visitor-form";

/** "8:00 AM – 10:30 AM CST" → "8:00 – 10:30 AM CST". */
const oneHalf = (when: string) => when.replace(/ (AM|PM) – ([\d:]+) \1\b/, " – $2 $1");

export type VisitEvent = { name: string; when: string; place: string };

/** When and where, under the event's name. */
export function EventWhen({ event, className = "" }: { event: VisitEvent; className?: string }) {
  return (
    <div className={className}>
      <p>{oneHalf(event.when)}</p>
      <p className="text-sm text-muted">{event.place}</p>
    </div>
  );
}

export function IdNote() {
  return (
    <p className="flex gap-2 rounded-md border border-warning/40 bg-warning-soft px-3 py-2 text-sm font-medium leading-6">
      <LineIcon name="id" className="mt-0.5 size-5 shrink-0" />
      {ID_REMINDER}
    </p>
  );
}

/** Every adult, the one who registered first. */
export function Coming({ adults }: { adults: string[] }) {
  return (
    <div>
      <h2 className="text-sm font-semibold">Coming</h2>
      <p>{joinNames(adults)}</p>
    </div>
  );
}

export function ChildList({ list }: { list: { name: string; teacher: string; grade: string }[] }) {
  return (
    <div>
      <h2 className="text-sm font-semibold">For</h2>
      <ul>
        {list.map((c, i) => (
          <li key={i}>
            <span className="font-medium">{c.name}</span>{" "}
            <span className="text-muted">
              · {c.grade} · {c.teacher}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
