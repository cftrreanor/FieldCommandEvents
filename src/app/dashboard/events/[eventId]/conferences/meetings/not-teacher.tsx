import Link from "next/link";
import { Card } from "@/components/ui";

/** Another host on the account: the bookings are the teacher's (or the meetings' organizer's) alone. */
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
        <p className="text-sm text-muted">
          {meeting ? (
            "Only the person who set up these meetings can see who booked and their notes. People booking are told that only they see their details."
          ) : (
            <>
              Only the teacher who set up this conference can see who booked and families&apos; notes. Families are told that only their child&apos;s
              teacher sees their details.
            </>
          )}
        </p>
      </Card>
    </div>
  );
}
