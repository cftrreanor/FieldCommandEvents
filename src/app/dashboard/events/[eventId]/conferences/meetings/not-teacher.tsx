import Link from "next/link";
import { Card } from "@/components/ui";
import { setupWords } from "@/lib/kind-words";

/** Someone on the event the database doesn't let read its bookings (is_conference_teacher): the count only. */
export function NotTheTeacher({ eventId, booked, meeting = false }: { eventId: string; booked: number; meeting?: boolean }) {
  return (
    // data-sp1: the spacing standard (2026-12-09, SP1): 16 px under the header bar on phones. The 44 px link's own air is
    // its gap to the title, as on Your meetings.
    <div className="mx-auto max-w-2xl" data-sp1>
      <Link href={`/dashboard/events/${eventId}`} className="-mt-3 inline-flex min-h-11 items-center text-sm text-muted hover:text-foreground">
        ← Back to the {meeting ? "meetings" : "conference"}
      </Link>
      <h1 className="text-2xl leading-tight font-semibold">Your meetings</h1>
      <Card className="mt-2 space-y-1 sm:mt-3">
        <p className="font-medium">
          {booked} {booked === 1 ? "time is" : "times are"} booked.
        </p>
        {/* One sentence for who sees bookings (R20, kind-words whoSees). The old "Only the person who set up…" was untrue. */}
        <p className="text-sm text-muted">{setupWords(meeting ? "meeting" : "conference").whoSees}</p>
      </Card>
    </div>
  );
}
