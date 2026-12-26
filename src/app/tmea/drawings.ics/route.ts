import { BOOTH_PATH, drawingEvents } from "@/lib/booth";
import { DRAWINGS_FILE, loadBoothPage } from "@/lib/booth-server";
import { buildIcs } from "@/lib/ics";

/** "Apple / Outlook" on a prize page: every drawing still to come. The same file for everyone, so the link has no token. */
export async function GET() {
  const res = await loadBoothPage(BOOTH_PATH);
  const [first, ...rest] = res.status === "ok" ? drawingEvents(res.page, new Date(res.page.now)) : [];
  if (!first) return new Response("There are no more drawings.", { status: 404 });
  return new Response(buildIcs("PUBLISH", [first, ...rest]), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `inline; filename="${DRAWINGS_FILE}"`, "Cache-Control": "no-store" },
  });
}
