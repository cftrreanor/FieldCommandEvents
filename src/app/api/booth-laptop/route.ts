import { NextResponse } from "next/server";
import { laptopPin, laptopPing, laptopSpin, laptopStudentSpin } from "@/app/tmea/booth/send";

/**
 * Everything the booth laptop asks for (/tmea/booth). A route, not Server Actions: a request stuck on convention Wi-Fi
 * can be given up on, and a check-in never waits behind a spin. The laptop's cookie is its pass, and only JSON is
 * taken, which a page on another site can't send here.
 */
export async function POST(req: Request) {
  if (!req.headers.get("content-type")?.startsWith("application/json")) return NextResponse.json(null, { status: 415 });
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b || typeof b !== "object") return NextResponse.json(null, { status: 400 });
  const obj = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
  const str = (v: unknown) => (typeof v === "string" ? v.slice(0, 5000) : "");
  const f = obj(b.form);
  const s = b.saved ? obj(b.saved) : null;
  const saved = s && { at: str(s.at), prize: str(s.prize) || null };
  let answer: unknown;
  if (b.do === "pin") answer = await laptopPin(str(b.pin));
  else if (b.do === "student") answer = await laptopStudentSpin(str(b.spin), { level: str(f.level), part: str(f.part), poll: str(f.poll) }, saved);
  else if (b.do === "adult")
    answer = await laptopSpin(
      str(b.spin),
      { role: str(f.role) as never, other: str(f.other), name: str(f.name), email: str(f.email), school: str(f.school), poll: str(f.poll), news: f.news === true },
      str(b.token),
      saved,
    );
  else answer = { state: await laptopPing(Number(b.waiting) || 0) };
  return NextResponse.json(answer, { headers: { "Cache-Control": "no-store" } });
}
