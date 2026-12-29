import { after, NextResponse } from "next/server";
import { friendlyDbError } from "@/lib/action-state";
import { requirePlatformAdmin } from "@/lib/admin";
import { readCode, type DrawKind, type Found, type SpinCard } from "@/lib/booth-floor";
import { sendDrawEmail } from "@/lib/booth-server";
import { getOrigin } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

// Claim codes and the drawing, from the owner's phone (../run-booth.ts). A route, not Server Actions: Next runs those
// one at a time, so on convention Wi-Fi a stuck one would hold up Spin in front of a crowd. The database checks the
// admin again on every call.

const UUID = /^[0-9a-f-]{36}$/;
const words = (e: { code?: string; message: string }) => (e.code === "P0001" || e.code === "42501" ? `${e.message}.` : friendlyDbError(e));
const RELOAD = "That didn't work. Reload the page and try again.";

/** Only JSON is taken, which a page on another site can't send here. */
export async function POST(req: Request) {
  await requirePlatformAdmin();
  if (!req.headers.get("content-type")?.startsWith("application/json")) return NextResponse.json(null, { status: 415 });
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b || typeof b !== "object") return NextResponse.json(null, { status: 400 });
  const str = (k: string) => (typeof b[k] === "string" ? (b[k] as string).slice(0, 200) : "");
  const kind = str("kind") as DrawKind;
  let answer: object;
  if (b.do === "arm") answer = await armDrawing(str("campaign"), kind);
  else if (b.do === "draw") answer = await drawName(str("campaign"), str("draw"), kind);
  else if (b.do === "decide") answer = await decideDraw(str("draw"), str("what"));
  else if (b.do === "code") answer = await findCode(str("campaign"), str("text"));
  else if (b.do === "find") answer = await findPeople(str("campaign"), str("q"));
  else if (b.do === "pick-up") answer = await pickUp(str("spin"), b.undo === true);
  else return NextResponse.json(null, { status: 400 });
  return NextResponse.json(answer, { headers: { "Cache-Control": "no-store" } });
}

/** Tells the booth screen which kind of winner is next. Draws nothing. */
async function armDrawing(campaign: string, kind: DrawKind): Promise<{ error?: string }> {
  const { error } = await (await createClient()).rpc("admin_arm_booth", { p_campaign: campaign, p_kind: kind });
  return error ? { error: words(error) } : {};
}

/** Draws one name. `draw` is an id the page made, so trying again after a dropped connection is the same draw. */
async function drawName(campaign: string, draw: string, kind: DrawKind): Promise<{ error?: string }> {
  if (!UUID.test(draw)) return { error: RELOAD };
  const { error } = await (await createClient()).rpc("admin_booth_draw", { p_campaign: campaign, p_draw: draw, p_kind: kind });
  if (error) return { error: words(error) };
  if (kind === "timed") {
    const origin = await getOrigin();
    after(() => sendDrawEmail(draw, origin));
  }
  return {};
}

async function decideDraw(draw: string, what: string): Promise<{ error?: string }> {
  if (!UUID.test(draw)) return { error: RELOAD };
  const { error } = await (await createClient()).rpc("admin_decide_booth_draw", { p_draw: draw, p_what: what });
  return error ? { error: words(error) } : {};
}

/** The code's prize, or null when we don't know it. */
async function findCode(campaign: string, text: string): Promise<{ code: string | null } | { error: string }> {
  const code = readCode(text);
  if (!code) return { code: null };
  const { data, error } = await (await createClient()).rpc("admin_booth_code", { p_campaign: campaign, p_code: code });
  if (error) return { error: words(error) };
  return { code: (data as SpinCard | null)?.code ?? null };
}

async function findPeople(campaign: string, q: string): Promise<{ people: Found[] } | { error: string }> {
  const { data, error } = await (await createClient()).rpc("admin_booth_find", { p_campaign: campaign, p_q: q.slice(0, 100) });
  return error ? { error: words(error) } : { people: (data ?? []) as Found[] };
}

/** Marks a prize as picked up, or undoes that. `done`: this tap changed it. `now`: our server's clock. */
async function pickUp(spin: string, undo: boolean): Promise<{ card: SpinCard; done: boolean; now: string } | { error: string }> {
  if (!UUID.test(spin)) return { error: RELOAD };
  const { data, error } = await (await createClient()).rpc("admin_booth_pick_up", { p_spin: spin, p_undo: undo });
  if (error) return { error: words(error) };
  const { done, ...card } = data as SpinCard & { done: boolean };
  return { card, done, now: new Date().toISOString() };
}
