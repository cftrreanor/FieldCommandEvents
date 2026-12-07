"use client";

import { useEffect } from "react";
import { keyboardCover, keyboardUp } from "@/lib/keyboard";

/**
 * The one shared measure of the phone keyboard (spec docs/design-specs/2026-12-07-keyboard.md, section 5), kept on
 * <html> for CSS to use:
 * - `--kb`: how many px the keyboard covers (iPhone; 0 where the page shrinks for it, Android).
 * - `--vvh`: the height of the visible part, so a drawer fits above the keyboard.
 * - `data-keyboard="up"` while the keyboard is up: pinned bars go to one line, the event-day tab bar hides.
 * The setup drawer, every pinned bar (`--pin-bottom`, globals.css), and the day tab bar read these. Nothing here sets
 * React state (engineering lesson E9): it writes only when a value changes, which is when the keyboard moves, never
 * per letter typed.
 */
export function KeyboardInset() {
  useEffect(() => {
    const root = document.documentElement;
    const vv = window.visualViewport;
    const coarse = window.matchMedia("(pointer: coarse)");
    // The page's tallest height at each width (Android shrinks the page for the keyboard; a turn of the phone changes
    // the width, so each width keeps its own).
    const tallest = new Map<number, number>();
    let last = { kb: -1, vvh: -1, up: false };
    let frame = 0;

    const typingIn = (el: Element | null) =>
      el instanceof HTMLTextAreaElement ||
      (el instanceof HTMLElement && el.isContentEditable) ||
      (el instanceof HTMLInputElement && !/^(checkbox|radio|button|submit|reset|file|range|color|image|hidden)$/.test(el.type));

    const measure = () => {
      frame = 0;
      const pageHeight = window.innerHeight;
      const width = window.innerWidth;
      tallest.set(width, Math.max(tallest.get(width) ?? 0, pageHeight));
      const kb = vv ? keyboardCover({ pageHeight, visibleHeight: vv.height, visibleTop: vv.offsetTop, scale: vv.scale }) : 0;
      const vvh = Math.round(vv?.height ?? pageHeight);
      const up = keyboardUp({
        cover: kb,
        pageHeight,
        tallest: tallest.get(width) ?? pageHeight,
        // The shrinking-page check only on touch screens, so a short desktop window never counts as a keyboard.
        typing: coarse.matches && typingIn(document.activeElement),
      });
      if (kb !== last.kb) root.style.setProperty("--kb", `${kb}px`);
      if (vvh !== last.vvh) root.style.setProperty("--vvh", `${vvh}px`);
      if (up !== last.up) {
        if (up) root.dataset.keyboard = "up";
        else delete root.dataset.keyboard;
      }
      last = { kb, vvh, up };
    };
    // Once a frame at most; moving between boxes (focus out, then in) is read after both, so nothing flickers.
    const soon = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };

    measure();
    vv?.addEventListener("resize", soon);
    vv?.addEventListener("scroll", soon);
    window.addEventListener("resize", soon);
    document.addEventListener("focusin", soon);
    document.addEventListener("focusout", soon);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      vv?.removeEventListener("resize", soon);
      vv?.removeEventListener("scroll", soon);
      window.removeEventListener("resize", soon);
      document.removeEventListener("focusin", soon);
      document.removeEventListener("focusout", soon);
      root.style.removeProperty("--kb");
      root.style.removeProperty("--vvh");
      delete root.dataset.keyboard;
    };
  }, []);
  return null;
}
