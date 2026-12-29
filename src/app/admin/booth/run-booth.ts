import type { DrawKind, Found, SpinCard } from "@/lib/booth-floor";

// What the booth pages on the owner's phone ask for (run/route.ts). Each gives up after 10 seconds and throws, so the
// page can say so and offer another try.

type Result = { error?: string };

async function run<T>(body: object): Promise<T> {
  const res = await fetch("/admin/booth/run", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), redirect: "error", signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`booth ${res.status}`);
  return (await res.json()) as T;
}

/** Tells the booth screen which kind of winner is next. Draws nothing. */
export const armDrawing = (campaign: string, kind: DrawKind) => run<Result>({ do: "arm", campaign, kind });
/** Draws one name. `draw` is an id the page made, so trying again after a dropped connection is the same draw. */
export const drawName = (campaign: string, draw: string, kind: DrawKind) => run<Result>({ do: "draw", campaign, draw, kind });
export const decideDraw = (draw: string, what: "won" | "not_here" | "undo") => run<Result>({ do: "decide", draw, what });
/** The code's prize, or null when we don't know it. */
export const findCode = (campaign: string, text: string) => run<{ code: string | null } | { error: string }>({ do: "code", campaign, text });
export const findPeople = (campaign: string, q: string) => run<{ people: Found[] } | { error: string }>({ do: "find", campaign, q });
/** Marks a prize as picked up, or undoes that. `done`: this tap changed it. `now`: our server's clock. */
export const pickUp = (spin: string, undo = false) => run<{ card: SpinCard; done: boolean; now: string } | { error: string }>({ do: "pick-up", spin, undo });
