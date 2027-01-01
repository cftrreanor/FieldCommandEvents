import { Card } from "@/components/ui";
import type { CanceledFacts } from "@/lib/canceled-event";

/** What everyone with a link to a canceled event sees, in place of its page. */
export function CanceledCard({ event }: { event: CanceledFacts }) {
  return (
    <Card>
      <h1 className="text-2xl leading-tight font-medium [overflow-wrap:anywhere]">{event.name} is canceled</h1>
      <p className="mt-2 leading-6">It was planned for {event.day}.</p>
      <p className="mt-2 leading-6">{event.organizer ? `Questions? Get in touch with ${event.organizer}.` : "Questions? Get in touch with the organizer."}</p>
    </Card>
  );
}
