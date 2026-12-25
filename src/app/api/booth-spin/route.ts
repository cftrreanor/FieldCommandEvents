import { NextResponse } from "next/server";
import { spinStudentWheel, spinWheel } from "@/app/tmea/spin/send";

/**
 * A spin at our booth (/tmea/spin). A route, not a Server Action: the page gives up on a request that hangs on
 * convention Wi-Fi and sends the same spin again, and Next runs Server Actions one at a time, so a retry would wait
 * behind the stuck one. Only JSON is taken, which a page on another site can't send here.
 */
export async function POST(req: Request) {
  if (!req.headers.get("content-type")?.startsWith("application/json")) return NextResponse.json(null, { status: 415 });
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b || typeof b !== "object") return NextResponse.json(null, { status: 400 });
  const obj = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});
  const str = (v: unknown) => (typeof v === "string" ? v.slice(0, 5000) : "");
  const t = obj(b.traps);
  const traps = { startedAt: Number(t.startedAt) || 0, touched: t.touched === true, website: str(t.website) };
  const f = obj(b.form);
  const answer =
    b.who === "student"
      ? await spinStudentWheel(str(b.campaign), str(b.spin), { level: str(f.level), part: str(f.part), poll: str(f.poll) }, traps)
      : await spinWheel(
          str(b.campaign),
          str(b.spin),
          { role: str(f.role) as never, other: str(f.other), name: str(f.name), email: str(f.email), school: str(f.school), poll: str(f.poll) as never, news: f.news === true },
          traps,
          { bot: str(b.bot), mine: str(b.mine), source: str(b.source) },
        );
  return NextResponse.json(answer, { headers: { "Cache-Control": "no-store" } });
}
