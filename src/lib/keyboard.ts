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
 * Whether the keyboard is up. Covered (iPhone), or, where the page shrinks for it (Android), the page is well short of
 * its tallest at this width while a box is being typed in.
 */
export function keyboardUp(v: { cover: number; pageHeight: number; tallest: number; typing: boolean }): boolean {
  if (v.cover >= KEYBOARD_MIN) return true;
  return v.typing && v.tallest - v.pageHeight >= KEYBOARD_MIN;
}

/** What the keyboard's Enter key does in a box, by its place among the screen's boxes (rule 4e). */
export type EnterMove = "next" | "action" | "done";

/**
 * One rule everywhere: each box but the last moves on to the next box in screen order. The last box does the screen's
 * main action when it has one (a drawer, the sign-up page); otherwise, and in a number box, it closes the keyboard.
 */
export function enterMove(v: { index: number; count: number; hasAction: boolean; numeric: boolean }): EnterMove {
  if (v.index >= 0 && v.index < v.count - 1) return "next";
  if (v.numeric || !v.hasAction) return "done";
  return "action";
}
