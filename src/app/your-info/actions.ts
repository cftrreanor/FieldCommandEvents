"use server";

import { loadEventInfo, type EventInfo } from "@/lib/your-info";
import { isInfoRole } from "@/lib/your-info-words";

/** One published event's "How we handle your info", for the shared window over a sign-up form. */
export async function eventInfoFor(slug: string, role: string): Promise<EventInfo | null> {
  return loadEventInfo(slug, isInfoRole(role) ? role : null);
}
