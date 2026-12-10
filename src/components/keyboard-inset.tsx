"use client";

import { useEffect } from "react";
import { keyboardCover, keyboardState, visibleHeight, type KeyboardMemory } from "@/lib/keyboard";

/**
 * The one shared measure of the phone keyboard (spec docs/design-specs/2026-12-07-keyboard.md, section 5), kept on
 * <html> for CSS to use:
 * - `--kb`: how many px the keyboard covers (iPhone; 0 where the page shrinks for it, Android).
 * - `--vvh`: the height of the visible part, so a drawer fits above the keyboard; `--vvtop`: how far Safari has
 *   scrolled the visible part down, so the side drawer starts where the visible part does.
 * - `data-keyboard="up"` while the keyboard is up: pinned bars go to one line, the event-day tab bar hides.
 * - `data-room="short"` when the visible part is under 440 px (a phone on its side with the keyboard up): a drawer's
 *   header scrolls with its content and only its foot stays pinned (quick check E2).
 * The setup drawer, every pinned bar (`--pin-bottom`, globals.css), and the day tab bar read these. Nothing here sets
 * React state (engineering lesson E9): it writes only when a value changes, which is when the keyboard moves, never
 * per letter typed.
 *
 * With the keyboard up it also keeps the box being typed in, with its own label, help, and button, above the pinned bar
 * or a drawer's foot (quick check C3), and marks pinned bars that have content scrolling under them (`data-stuck`), so
 * that edge fades instead of cutting a line in half (C7).
 */
export function KeyboardInset() {
  useEffect(() => {
    const root = document.documentElement;
    const vv = window.visualViewport;
    const coarse = window.matchMedia("(pointer: coarse)");
    let memory: KeyboardMemory = { resting: {}, up: false, holdUntil: 0 };
    let last = { kb: -1, vvh: -1, top: -1, short: false };
    let frame = 0;
    let recheck = 0;

    const typingIn = (el: Element | null) =>
      el instanceof HTMLTextAreaElement ||
      (el instanceof HTMLElement && el.isContentEditable) ||
      (el instanceof HTMLInputElement && !/^(checkbox|radio|button|submit|reset|file|range|color|image|hidden)$/.test(el.type));

    // The device's own height in its current orientation (not the window's), standing in for the page's resting height
    // until there is one (E1: the page loaded with the keyboard open).
    const screenHeight = () => {
      const side = screen.orientation?.type.startsWith("landscape");
      return side ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height);
    };

    const measure = () => {
      frame = 0;
      const pageHeight = window.innerHeight;
      const zoomed = vv ? Math.abs(vv.scale - 1) > 0.01 : false;
      const kb = vv ? keyboardCover({ pageHeight, visibleHeight: vv.height, visibleTop: vv.offsetTop, scale: vv.scale }) : 0;
      const vvh = vv ? visibleHeight({ pageHeight, visibleHeight: vv.height, scale: vv.scale }) : pageHeight;
      const top = vv && !zoomed ? Math.max(0, Math.round(vv.offsetTop)) : 0;
      // The shrinking-page check only on touch screens, so a short desktop window never counts as a keyboard.
      const typing = coarse.matches && typingIn(document.activeElement);
      const now = performance.now();
      const state = keyboardState(memory, {
        cover: kb,
        pageHeight,
        width: window.innerWidth,
        typing,
        now,
        screenHeight: coarse.matches ? screenHeight() : undefined,
      });
      const wasUp = memory.up;
      memory = { resting: state.resting, up: state.up, holdUntil: state.holdUntil };
      // Holding "up" while the keyboard closes (E8): look again when the wait ends, in case nothing else moves.
      if (recheck) clearTimeout(recheck);
      recheck = state.recheckAt ? window.setTimeout(soon, Math.max(0, state.recheckAt - now) + 16) : 0;
      const short = vvh < 440;
      if (kb !== last.kb) root.style.setProperty("--kb", `${kb}px`);
      if (vvh !== last.vvh) root.style.setProperty("--vvh", `${vvh}px`);
      if (top !== last.top) root.style.setProperty("--vvtop", `${top}px`);
      if (state.up !== wasUp) {
        if (state.up) root.dataset.keyboard = "up";
        else delete root.dataset.keyboard;
      }
      if (short !== last.short) {
        if (short) root.dataset.room = "short";
        else delete root.dataset.room;
      }
      // The keyboard just came up, or the room above it changed: keep the box being typed in, and its own parts, in view.
      if (state.up && typing && (!wasUp || vvh !== last.vvh || kb !== last.kb)) keepSoon();
      last = { kb, vvh, top, short };
      markStuck();
    };
    function soon() {
      if (!frame) frame = requestAnimationFrame(measure);
    }

    // ---- The box being typed in stays in view with its own parts (C3), after the browser's own scroll to it.
    let keepFrame = 0;
    function keepSoon() {
      if (!keepFrame) keepFrame = requestAnimationFrame(() => requestAnimationFrame(keep));
    }
    const keep = () => {
      keepFrame = 0;
      const box = document.activeElement;
      if (memory.up && box instanceof HTMLElement && typingIn(box)) keepInView(box);
    };
    const onEdit = () => {
      if (memory.up) keepSoon();
    };

    // ---- Pinned bars with content under them fade at their top edge (C7).
    // Not until the page has loaded and gone idle: a bar inside a part of the page React hasn't hydrated yet is still
    // the server's HTML, and an attribute added to it then doesn't match what React renders (a hydration mismatch).
    let stuckFrame = 0;
    let hydrated = false;
    let settle = 0;
    function markStuck() {
      if (hydrated && !stuckFrame) stuckFrame = requestAnimationFrame(stuck);
    }
    const settled = () => {
      settle = 0;
      hydrated = true;
      markStuck();
    };
    const whenIdle = () => {
      // Safari before 26 has no requestIdleCallback.
      settle = typeof window.requestIdleCallback === "function" ? requestIdleCallback(settled, { timeout: 1000 }) : window.setTimeout(settled, 300);
    };
    if (document.readyState === "complete") whenIdle();
    else window.addEventListener("load", whenIdle, { once: true });
    const stuck = () => {
      stuckFrame = 0;
      for (const bar of document.querySelectorAll<HTMLElement>(PINNED)) {
        const r = bar.getBoundingClientRect();
        // Pinned: its bottom where `bottom: --pin-bottom` puts it, with the page going on under it.
        const pin = parseFloat(getComputedStyle(bar).bottom) || 0;
        const on = r.height > 0 && Math.abs(r.bottom - (window.innerHeight - pin)) <= 1 && contentBelow(bar);
        if (on !== bar.hasAttribute("data-stuck")) bar.toggleAttribute("data-stuck", on);
      }
    };

    measure();
    vv?.addEventListener("resize", soon);
    vv?.addEventListener("scroll", soon);
    window.addEventListener("resize", soon);
    window.addEventListener("scroll", markStuck, { passive: true });
    document.addEventListener("focusin", soon);
    document.addEventListener("focusin", onEdit);
    document.addEventListener("focusout", soon);
    document.addEventListener("input", onEdit);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      if (keepFrame) cancelAnimationFrame(keepFrame);
      if (stuckFrame) cancelAnimationFrame(stuckFrame);
      window.removeEventListener("load", whenIdle);
      if (settle) {
        if (typeof window.cancelIdleCallback === "function") cancelIdleCallback(settle);
        clearTimeout(settle);
      }
      if (recheck) clearTimeout(recheck);
      vv?.removeEventListener("resize", soon);
      vv?.removeEventListener("scroll", soon);
      window.removeEventListener("resize", soon);
      window.removeEventListener("scroll", markStuck);
      document.removeEventListener("focusin", soon);
      document.removeEventListener("focusin", onEdit);
      document.removeEventListener("focusout", soon);
      document.removeEventListener("input", onEdit);
      root.style.removeProperty("--kb");
      root.style.removeProperty("--vvh");
      root.style.removeProperty("--vvtop");
      delete root.dataset.keyboard;
      delete root.dataset.room;
    };
  }, []);
  return null;
}

/** Every bar pinned to the bottom of a page (they all sit at bottom-[var(--pin-bottom,0px)]). */
const PINNED = '.sticky[class*="bottom-[var(--pin-bottom"]';

/** Whether a pinned bar has anything after its natural place: content scrolls under it, it isn't resting at the end. */
function contentBelow(bar: HTMLElement) {
  const parent = bar.parentElement;
  if (!parent) return false;
  const r = bar.getBoundingClientRect();
  let after = 0;
  for (let n = bar.nextElementSibling; n; n = n.nextElementSibling) after += (n as HTMLElement).offsetHeight;
  const padding = parseFloat(getComputedStyle(parent).paddingBottom) || 0;
  // Where the bar would end if it weren't pinned: the end of its parent's content, less what follows it.
  return parent.getBoundingClientRect().bottom - padding - after - r.bottom > 2;
}

const TYPED = "input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=hidden]), textarea, select, [contenteditable='true']";

/** The nearest part of the page that scrolls on its own (a drawer's body), or null for the page itself. */
function scroller(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if ((o === "auto" || o === "scroll") && p.scrollHeight > p.clientHeight + 1) return p;
  }
  return null;
}

/**
 * Scrolls so the box and its own parts (label, help, error, and a button that goes with it, like "Add 2 jobs") sit
 * 24 px clear of whatever covers the bottom: the pinned bar, a drawer's foot, or the keyboard. Its own parts are the
 * largest block around it that holds no other box and fits the room; the box itself never scrolls out of the top.
 */
export function keepInView(box: HTMLElement) {
  const sc = scroller(box);
  const vv = window.visualViewport;
  const zoomed = vv ? Math.abs(vv.scale - 1) > 0.01 : false;
  if (zoomed) return;
  const visTop = vv ? vv.offsetTop : 0;
  const visBottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
  let top = visTop;
  let bottom = visBottom;
  if (sc) {
    const r = sc.getBoundingClientRect();
    top = Math.max(r.top + (parseFloat(getComputedStyle(sc).scrollPaddingTop) || 0), visTop);
    bottom = Math.min(r.bottom, visBottom);
    // A drawer with little room scrolls as a whole, its foot pinned inside it (E2).
    const foot = sc.querySelector<HTMLElement>(":scope > [data-drawer-foot]");
    if (foot && getComputedStyle(foot).position === "sticky") bottom = Math.min(bottom, foot.getBoundingClientRect().top);
  } else {
    // The fixed bars of the booking page and the volunteer sign-up sheet (data-sheet-bar) cover the page too.
    for (const bar of document.querySelectorAll<HTMLElement>(`${PINNED}, [data-sheet-bar]`)) {
      const br = bar.getBoundingClientRect();
      if (br.height > 0 && br.top < bottom && br.bottom >= bottom - 2) bottom = br.top;
    }
  }
  // Clear of the fade at that edge (globals.css, C7).
  bottom -= 24;
  const room = bottom - top;
  if (room <= 0) return;
  let group: HTMLElement = box;
  for (let p = box.parentElement; p && p !== sc && p !== document.body; p = p.parentElement) {
    if (p.matches("dialog, main") || p.querySelectorAll(TYPED).length > 1) break;
    if (p.getBoundingClientRect().height > room) break;
    group = p;
  }
  const g = group.getBoundingClientRect();
  const b = box.getBoundingClientRect();
  // Enough to bring the group's end above the edge, but never the box's own top out of view.
  let by = Math.min(Math.max(0, g.bottom - bottom), b.top - top);
  if (b.bottom - by > bottom) by = b.bottom - bottom;
  if (by <= 1) return;
  if (sc) sc.scrollBy({ top: by });
  else window.scrollBy({ top: by });
}
