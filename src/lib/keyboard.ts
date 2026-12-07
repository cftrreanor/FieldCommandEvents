// The phone keyboard (spec docs/design-specs/2026-12-07-keyboard.md, design lesson L40). The keyboard is a layer over
// the bottom of the page; the page keeps its height. Two ways to get the drawers and pinned bars onto it:
// - Android Chrome (and Firefox): `interactive-widget=resizes-content` in the viewport settings (src/app/layout.tsx)
//   shrinks the page for the keyboard, so things pinned to its bottom edge already sit on the keyboard. The cover below
//   reads 0 there, so the two never add up.
// - iPhone Safari ignores that setting: the cover below (the page's height less the visible part's height and how far
//   it's scrolled down) moves them up by that much. src/components/keyboard-inset.tsx keeps it in the CSS variable
//   `--kb` on <html>, with `data-keyboard="up"` while the keyboard is up.

/** How many px of the page the keyboard covers: 0 when the page already shrank for it, or while pinch-zoomed. */
export function keyboardCover(v: { pageHeight: number; visibleHeight: number; visibleTop: number; scale?: number }): number {
  // Zoomed in, the visible part is small for another reason: nothing to lift.
  if (v.scale !== undefined && Math.abs(v.scale - 1) > 0.01) return 0;
  const cover = Math.round(v.pageHeight - v.visibleHeight - v.visibleTop);
  return cover > 0 ? cover : 0;
}

/** Smaller than any phone keyboard, larger than the address bar sliding away (about 56 px) or a form bar alone. */
export const KEYBOARD_MIN = 120;

/**
 * The visible height, for a drawer to fit in. Pinch-zoomed, the visible part is small because it's magnified, not
 * because anything covers it, so it counts at its unzoomed size (never more than the page): the drawers don't shrink
 * (quick check E3).
 */
export function visibleHeight(v: { pageHeight: number; visibleHeight: number; scale?: number }): number {
  const scale = v.scale && v.scale > 1.01 ? v.scale : 1;
  return Math.round(Math.min(v.pageHeight, v.visibleHeight * scale));
}

/**
 * The page's height with the keyboard down, at one width, kept between measures. Android shrinks the page for the
 * keyboard, so "keyboard up" is the page well short of this. It's the latest height seen with nothing being typed in
 * (not the tallest ever, quick check E1), so a turn of the phone, split screen, or a resized window resets it. Before
 * there is one (the page loaded with the keyboard open), the screen's own height stands in, less room for the
 * browser's bars.
 */
export type KeyboardMemory = { resting: Record<number, number>; up: boolean; holdUntil: number };

/** Room for the browser's own bars (address and tab bars) when the screen's height stands in for the page's. */
export const BROWSER_BARS = 120;

/** How long "keyboard up" holds after typing stops while the page is still short: the keyboard closing (E8). */
export const CLOSING_MS = 800;

/**
 * Whether the keyboard is up, and what to remember. Covered (iPhone), or, where the page shrinks for it (Android),
 * the page is well short of its resting height while a box is being typed in. When typing stops, it stays "up" while
 * the page is still short, for up to CLOSING_MS, so the tab bar doesn't flash in over the closing keyboard (E8).
 */
export function keyboardState(
  m: KeyboardMemory,
  v: { cover: number; pageHeight: number; width: number; typing: boolean; now: number; screenHeight?: number },
): KeyboardMemory & { recheckAt: number | null } {
  const resting = m.resting[v.width];
  const short =
    resting !== undefined ? resting - v.pageHeight >= KEYBOARD_MIN : v.screenHeight !== undefined && v.screenHeight - v.pageHeight >= KEYBOARD_MIN + BROWSER_BARS;
  let up: boolean;
  let holdUntil = m.holdUntil;
  let recheckAt: number | null = null;
  if (v.cover >= KEYBOARD_MIN) up = true;
  else if (v.typing) {
    up = short;
    holdUntil = 0;
  } else if (m.up && short) {
    // Typing just stopped and the keyboard is on its way down.
    if (!holdUntil) holdUntil = v.now + CLOSING_MS;
    up = v.now < holdUntil;
    if (up) recheckAt = holdUntil;
  } else up = false;
  if (!up) holdUntil = 0;
  // Remember the page's height while nothing is typed in and the keyboard is down.
  const next = !v.typing && !up && v.cover < KEYBOARD_MIN ? { ...m.resting, [v.width]: v.pageHeight } : m.resting;
  return { resting: next, up, holdUntil, recheckAt };
}

/** What the keyboard's Enter key does in a box, by its place among the screen's boxes (rule 4e). */
export type EnterMove = "next" | "missing" | "action" | "done";

/**
 * One rule everywhere: each box but the last moves on to the next box in screen order. The last box does the screen's
 * main action when it has one (a drawer, the sign-up page); otherwise it closes the keyboard. A number box follows
 * the same rule as any box (quick check C8). When the main action isn't ready because an earlier box is still empty
 * (`missing`: its place, or -1), the last box moves there instead (quick check C2), and its key says Next.
 */
export function enterMove(v: { index: number; count: number; hasAction: boolean; missing?: number }): EnterMove {
  if (v.index >= 0 && v.index < v.count - 1) return "next";
  if (!v.hasAction) return "done";
  if (v.missing !== undefined && v.missing >= 0 && v.missing !== v.index) return "missing";
  return "action";
}

/** The key's word for a move: what it'll do. */
export function enterWord(move: EnterMove, hint: "go" | "send" = "go"): "next" | "go" | "send" | "done" {
  return move === "next" || move === "missing" ? "next" : move === "action" ? hint : "done";
}
