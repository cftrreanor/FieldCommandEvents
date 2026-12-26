// Spins the booth laptop did while it was offline, kept on the laptop until our server has them, so nobody is lost.
import { BOOTH_PATH, type BoothForm } from "@/lib/booth";
import type { Quiz } from "../spin/fields";

export type Waiting = {
  /** The spin's id: sending it twice counts once. */
  spin: string;
  /** When they spun, by the server's clock. */
  at: string;
  day: string;
  /** What the laptop handed out. Null: nothing was left. */
  prize: string | null;
} & ({ who: "adult"; form: BoothForm; token: string } | { who: "student"; form: Quiz });

const KEY = `booth-laptop:${BOOTH_PATH}`;
// Kept in the page too, in case this browser blocks storage.
let held: Waiting[] | null = null;

export function readQueue(): Waiting[] {
  if (held) return held;
  try {
    const got = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    held = Array.isArray(got) ? got : [];
  } catch {
    held = [];
  }
  return held;
}
function write(q: Waiting[]) {
  held = q;
  try {
    if (q.length) window.localStorage.setItem(KEY, JSON.stringify(q));
    else window.localStorage.removeItem(KEY);
  } catch {
    // Storage blocked or full: the page still has it.
  }
  return q;
}
export const addToQueue = (w: Waiting) => write([...readQueue(), w]);
export const takeFromQueue = (spin: string) => write(readQueue().filter((w) => w.spin !== spin));
