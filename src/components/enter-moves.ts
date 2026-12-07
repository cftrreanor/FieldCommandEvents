"use client";

import type { FocusEvent, KeyboardEvent } from "react";
import { enterMove } from "@/lib/keyboard";

// The keyboard's Enter/Next key (spec docs/design-specs/2026-12-07-keyboard.md, rule 4e): it moves on to the next box
// in screen order, and the last box does the screen's main action (a drawer's Next, Save, or Send; the sign-up page's
// "Review and confirm"), or, on a full page, closes the keyboard and never leaves the page. Spread `enterMoves(…)` on
// the box's container: a drawer's body (SetupDrawer does), a step page's form.
//
// Both phones: iPhone sends Enter, which is handled here. Android's Next key moves focus to the next box by itself and
// sends no Enter, so every box but the last says "next" and the last says what it does ("go", "send", "done"), which
// Android sends as Enter. The key's word is set as a box gets focus, before the keyboard reads it.
//
// Left alone: text areas (Return is a new line, as in Paste job names), a box whose own Enter already did something
// (Items to bring adds the item), and a time or date box's open list, whose Enter takes the time, then moves on.

const BOXES = "input, textarea, [contenteditable='true']";
const NOT_TYPED = /^(checkbox|radio|button|submit|reset|file|range|color|image|hidden)$/;
const handled = new WeakSet<Event>();

const typedBox = (el: Element): el is HTMLInputElement | HTMLTextAreaElement | HTMLElement =>
  el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !NOT_TYPED.test(el.type)) || (el instanceof HTMLElement && el.isContentEditable);

/** The boxes someone can type in, in screen order: shown, not disabled or read-only. */
function boxesIn(container: HTMLElement) {
  return [...container.querySelectorAll<HTMLElement>(BOXES)].filter(
    (el) =>
      typedBox(el) &&
      !(el as HTMLInputElement).disabled &&
      !(el as HTMLInputElement).readOnly &&
      el.getAttribute("aria-disabled") !== "true" &&
      el.getClientRects().length > 0 &&
      !el.closest("[inert]"),
  );
}

const numeric = (el: HTMLElement) => el.getAttribute("inputmode") === "numeric" || el.getAttribute("inputmode") === "decimal";

export type EnterOptions = {
  /** The screen's main action, done by the last box (given the boxes' container). Without one the last box closes
   * the keyboard. */
  action?: (container: HTMLElement) => void;
  /** The last box's key word: "go" (on to the next screen, copy, review), "send" (an invitation). */
  hint?: "go" | "send";
};

function where(container: HTMLElement, box: HTMLElement, hasAction: boolean) {
  const boxes = boxesIn(container);
  const index = boxes.indexOf(box);
  return { boxes, index, move: enterMove({ index, count: boxes.length, hasAction, numeric: numeric(box) }) };
}

/** Props for the boxes' container: the Enter key moves on, and each box's key says what it'll do. */
export function enterMoves({ action, hint = "go" }: EnterOptions = {}) {
  return {
    onFocus(e: FocusEvent<HTMLElement>) {
      const box = e.target;
      if (!(box instanceof HTMLInputElement) || !typedBox(box)) return;
      const { move } = where(e.currentTarget, box, Boolean(action));
      box.setAttribute("enterkeyhint", move === "next" ? "next" : move === "action" ? hint : "done");
    },
    onKeyDown(e: KeyboardEvent<HTMLElement>) {
      const box = e.target;
      if (e.key !== "Enter" || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || e.nativeEvent.isComposing) return;
      if (!(box instanceof HTMLInputElement) || !typedBox(box) || handled.has(e.nativeEvent)) return;
      // A time or date box takes its time on Enter (and says "Enter a time like…" if it can't), then moves on.
      const picker = box.hasAttribute("data-picker-box");
      if (e.defaultPrevented && !picker) return;
      handled.add(e.nativeEvent);
      e.preventDefault();
      const container = e.currentTarget;
      const go = () => {
        if (picker && box.getAttribute("aria-invalid") === "true") return;
        const { boxes, index, move } = where(container, box, Boolean(action));
        if (move === "next") boxes[index + 1]?.focus();
        else if (move === "action") action?.(container);
        else box.blur();
      };
      // After the box has read what was typed (React has rendered the time it took).
      if (picker) setTimeout(go, 0);
      else go();
    },
  };
}

/**
 * A form's main action: presses its filled button ("Review and confirm" on the sign-up page, marked `data-solid`), or
 * its first Submit, as the browser's own Enter would, with the browser's checks.
 */
export function pressMainButton(container: HTMLElement) {
  const form = container instanceof HTMLFormElement ? container : container.closest("form");
  if (!form) return;
  const main =
    form.querySelector<HTMLButtonElement>("button[type=submit][data-solid]:not(:disabled)") ?? form.querySelector<HTMLButtonElement>("button[type=submit]:not(:disabled)");
  form.requestSubmit(main ?? undefined);
}
