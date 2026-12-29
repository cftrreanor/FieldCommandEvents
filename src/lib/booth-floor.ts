// The booth laptop, the drawing, claim codes, and the booth screen (20270313000000_tmea_booth.sql): what the database
// returns, the laptop's own pick when it's offline, and the words. Client-safe; only relative imports, so `npm test`
// runs it directly. Brief: docs/design-briefs/2026-12-24-tmea-spin-and-prize-page.md.
import { centralNow, clock, clockAt, shortDay, type BoothDay, type BoothPage } from "./booth.ts";

/** The devices' proof of their pass: httpOnly cookies, "<id>.<secret>". */
export const LAPTOP_COOKIE = "fc_booth";
export const SCREEN_COOKIE = "fc_booth_screen";
export const LAPTOP_PATH = "/tmea/booth";
export const SCREEN_PATH = "/tmea/screen";

export type DrawKind = "now" | "timed";
export type DrawStatus = "waiting" | "won" | "not_here" | "late";

// ---------------------------------------------------------------------------------------------------------------
// The laptop
// ---------------------------------------------------------------------------------------------------------------

export type Stock = { id: string; name: string; audience: "adults" | "students" | "both"; left: number };
/** What booth_laptop_ping() returns. `on`: booth mode is running on this laptop. */
export type LaptopState = { on: boolean; locked_until: string | null; page: BoothPage; stock: Stock[] };

/** An offline spin's prize, from the stock the laptop last saw: each one left has the same chance, as booth_pick() does. */
export function pickPrize(stock: Stock[], student: boolean, random: number): Stock | null {
  const wheel = stock.filter((p) => p.left > 0 && (p.audience === "both" || p.audience === (student ? "students" : "adults")));
  let at = random * wheel.reduce((t, p) => t + p.left, 0);
  for (const p of wheel) {
    at -= p.left;
    if (at < 0) return p;
  }
  return wheel[wheel.length - 1] ?? null;
}
/** The wheel's names from the laptop's stock. */
export const wheelNames = (stock: Stock[], student: boolean) => stock.filter((p) => p.left > 0 && (p.audience === "both" || p.audience === (student ? "students" : "adults"))).map((p) => p.name);

/** "3 people saved on this laptop" */
export const savedWords = (n: number) => `${n} ${n === 1 ? "person" : "people"} saved on this laptop`;

// ---------------------------------------------------------------------------------------------------------------
// The drawing
// ---------------------------------------------------------------------------------------------------------------

export type Draw = {
  id: string;
  day: string;
  kind: DrawKind;
  until: string | null;
  status: DrawStatus;
  drawn_at: string;
  decided_at: string | null;
  email_failed: boolean;
  emailed: boolean;
  name: string;
  school: string;
  role: string;
  role_other: string | null;
  entries: number;
};
/** What admin_booth_floor() returns. */
export type BoothFloor = {
  now: string;
  people: number;
  entries: number;
  held: number;
  kits_left: number;
  armed: DrawKind | null;
  laptop: { started_at: string; last_seen_at: string; waiting: number } | null;
  draws: Draw[];
};

/** Whole minutes left, and "1 minute left" until it's over. Rounded down: never more time than they have. */
export const minutesUntil = (until: string, now: Date) => {
  const ms = new Date(until).getTime() - now.getTime();
  return ms > 0 ? Math.max(1, Math.floor(ms / 60_000)) : 0;
};
export const minutesLeft = (until: string, now: Date) => {
  const n = minutesUntil(until, now);
  return `${n} ${n === 1 ? "minute" : "minutes"} left`;
};
/** The database's booth_draw_state(), so an open page turns by itself when a timed winner's time runs out. */
export const drawStatus = (d: { status: DrawStatus; until: string | null }, now: Date): DrawStatus =>
  d.status === "waiting" && d.until && now >= new Date(d.until) ? "late" : d.status;

/** The laptop checks in every 20 seconds, so this long without it means it's offline. */
const LAPTOP_QUIET_MS = 90_000;
/** Offline while the booth is open: spins on it aren't in the drawing yet. */
export const laptopOffline = (f: Pick<BoothFloor, "laptop">, now: Date, open: boolean) =>
  Boolean(open && f.laptop && now.getTime() - new Date(f.laptop.last_seen_at).getTime() > LAPTOP_QUIET_MS);
/** "2:41 PM", or "Wed, Feb 10 at 2:41 PM" */
export const lastOnline = (at: string, now: Date) => {
  const day = centralNow(new Date(at)).date;
  return `${day === centralNow(now).date ? "" : `${shortDay(day)} at `}${clockAt(at)}`;
};

/** "Won, 3:04 PM" in the list of names drawn. */
export function drawWords(d: Draw, now: Date): string {
  const s = drawStatus(d, now);
  if (s === "won") return `Won, ${clockAt(d.decided_at ?? d.drawn_at)}`;
  if (s === "not_here") return `Not here, ${clockAt(d.decided_at ?? d.drawn_at)}`;
  if (s === "late") return `Too late, ${clockAt(d.until!)}`;
  return d.until ? `Has until ${clockAt(d.until)}` : "Are they here?";
}

/** "Thu and Fri at 3:00 PM, Sat at 11:30 AM" */
export function shortTimes(days: BoothDay[]): string {
  const groups: { t: string; on: string[] }[] = [];
  for (const d of days) {
    const day = shortDay(d.day).slice(0, 3);
    const g = groups.find((x) => x.t === d.drawing);
    if (g) g.on.push(day);
    else groups.push({ t: d.drawing, on: [day] });
  }
  return groups.map((g) => `${g.on.length > 2 ? `${g.on.slice(0, -1).join(", ")}, and ${g.on[g.on.length - 1]}` : g.on.join(" and ")} at ${clock(g.t)}`).join(", ");
}

// ---------------------------------------------------------------------------------------------------------------
// Claim codes
// ---------------------------------------------------------------------------------------------------------------

/** What booth_spin_card() returns. late: it went back on the wheel at closing. */
export type SpinCard = { spin: string; code: string; prize: string; name: string; school: string; day: string; picked_up_at: string | null; status: "good" | "used" | "late" };
export type Found = { id: string; name: string; school: string; card: SpinCard | null };

/** A scanned or typed code as saved ("K7M4QX"), or null when it can't be one. */
export function readCode(text: string): string | null {
  const c = text.toUpperCase().replace(/[\s-]/g, "");
  return /^[A-Z0-9]{6}$/.test(c) ? c : null;
}

// ---------------------------------------------------------------------------------------------------------------
// The booth screen
// ---------------------------------------------------------------------------------------------------------------

export type ScreenDraw = { id: string; name: string; kind: DrawKind; until: string | null; status: DrawStatus; drawn_at: string; decided_at: string | null; reel: string[] };
/** What booth_screen() returns. First names and last initials only. */
export type ScreenState = { page: BoothPage; people: number; armed: DrawKind | null; armed_at: string | null; draws: ScreenDraw[] };
export type ScreenView =
  | { show: "idle" }
  | { show: "armed"; kind: DrawKind }
  | { show: "drawn" | "timed" | "won"; draw: ScreenDraw };

/** Congratulations stay up this long. */
const CHEER_MS = 2 * 60_000;
/** What the crowd sees now, newest thing first. Someone still on their way comes back once nothing newer is up. */
export function screenView(s: Pick<ScreenState, "armed" | "draws">, now: Date): ScreenView {
  if (s.armed) return { show: "armed", kind: s.armed };
  const live = s.draws.map((d) => ({ d, status: drawStatus(d, now) }));
  const asked = live.find((x) => x.d.kind === "now" && x.status === "waiting");
  const cheered = live
    .filter((x) => x.status === "won" && x.d.decided_at && now.getTime() - new Date(x.d.decided_at).getTime() < CHEER_MS)
    .sort((a, b) => b.d.decided_at!.localeCompare(a.d.decided_at!))[0];
  const coming = live.find((x) => x.d.kind === "timed" && x.status === "waiting");
  if (asked) return { show: "drawn", draw: asked.d };
  // Someone drawn after the last win is the news.
  if (cheered && !(coming && coming.d.drawn_at > cheered.d.decided_at!)) return { show: "won", draw: cheered.d };
  return coming ? { show: "timed", draw: coming.d } : { show: "idle" };
}
/** Others we're still waiting for, for the line at the foot of the screen. */
export const stillWaiting = (s: Pick<ScreenState, "draws">, now: Date, except?: string) => s.draws.filter((d) => d.kind === "timed" && d.id !== except && drawStatus(d, now) === "waiting");
