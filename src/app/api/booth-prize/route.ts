import { NextResponse } from "next/server";
import { loadPrizePage } from "@/lib/booth-server";

/**
 * An open prize page asking if anything changed: their name was drawn, their prize was picked up, or their call was booked. Its private token
 * comes in the body, not the address, so it's never in a log. Answers only what changes, nothing they typed.
 */
export async function POST(req: Request) {
  if (!req.headers.get("content-type")?.startsWith("application/json")) return NextResponse.json(null, { status: 415 });
  const b = (await req.json().catch(() => null)) as { token?: unknown } | null;
  const p = await loadPrizePage(typeof b?.token === "string" ? b.token : "");
  if (!p) return NextResponse.json(null, { status: 404 });
  return NextResponse.json({ now: new Date().toISOString(), entries: p.entries, spin: p.spin, draw: p.draw ?? null, call_at: p.call_at ?? null }, { headers: { "Cache-Control": "no-store" } });
}
