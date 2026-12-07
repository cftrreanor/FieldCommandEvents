"use client";

import type { FocusEvent, FormEvent, KeyboardEvent } from "react";
import { enterMove, enterWord } from "@/lib/keyboard";

// The keyboard's Enter/Next key (spec docs/design-specs/2026-12-07-keyboard.md, rule 4e): it moves on to the next box
// in screen order, and the last box does the screen's main action (a drawer's Next, Save, or Send; the sign-up page's
// "Review and confirm"), or, on a full page, closes the keyboard and never leaves the page. When the main action isn't
// ready because an earlier box is still empty, the last box moves there instead (quick check C2). Spread
// `enterMoves(…)` on the box's container: a drawer's body (SetupDrawer does), a step page's form.
//
// Phones only (owner, quick check C1): it runs on touch screens with an on-screen keyboard (`pointer: coarse`).
// Laptops and desktops keep Enter as it always was: it saves Event settings and the guided new-event form, and
// does a drawer's own Enter where it had one.
//
// Both phones: iPhone sends Enter, which is handled here. Android's Next key moves focus to the next box by itself and
// sends no Enter, so every box but the last says "next" and the last says what it does ("go", "send", "done"), which
// Android sends as Enter. The key's word is set as a box gets focus and kept current as answers change (E7).
//
// Left alone: text areas (Return is a new line, as in Paste job names), a box whose own Enter already did something
// (Items to bring adds the item), and a time or date box's open list, whose Enter takes the time, then moves on.

const BOXES = "input, textarea, [contenteditable='true']";
const NOT_TYPED = /^(checkbox|radio|button|submit|reset|file|range|color|image|hidden)$/;
const handled = new WeakSet<Event>();

/** A phone or tablet with an on-screen keyboard, where the keyboard's Enter moves through the boxes. */
export const phoneKeyboard = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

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

/** A box that has to be filled in (`required` or aria-required) and is still empty. */
const missing = (el: HTMLElement) =>
  ((el as HTMLInputElement).required || el.getAttribute("aria-required") === "true") &&
  !((el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el.value : el.textContent) ?? "").trim();

export type EnterOptions = {
  /** The screen's main action, done by the last box (given the boxes' container). Without one the last box closes
   * the keyboard. */
  action?: (container: HTMLElement) => void;
  /** Whether there's a main action to do right now (the sign-up page: its main button is there). Default: yes. */
  can?: (container: HTMLElement) => boolean;
  /** The last box's key word: "go" (on to the next screen, copy, review), "send" (an invitation). */
  hint?: "go" | "send";
};

function where(container: HTMLElement, box: HTMLElement, { action, can }: EnterOptions) {
  const boxes = boxesIn(container);
  const index = boxes.indexOf(box);
  const hasAction = Boolean(action) && (can ? can(container) : true);
  const first = hasAction ? boxes.findIndex((b) => b !== box && missing(b)) : -1;
  return { boxes, index, first, move: enterMove({ index, count: boxes.length, hasAction, missing: first }) };
}

/** Props for the boxes' container: the Enter key moves on, and each box's key says what it'll do. */
export function enterMoves(options: EnterOptions = {}) {
  const { action, hint = "go" } = options;
  // The key's word for the box being typed in. A container inside another (a drawer inside the Details form) says it
  // first; the outer one leaves it be (E7).
  const label = (container: HTMLElement, box: EventTarget, e: Event) => {
    if (!(box instanceof HTMLInputElement) || !typedBox(box) || handled.has(e)) return;
    handled.add(e);
    box.setAttribute("enterkeyhint", enterWord(where(container, box, options).move, hint));
  };
  const relabel = (e: FormEvent<HTMLElement>) => {
    if (!phoneKeyboard()) return;
    const box = document.activeElement;
    if (box && e.currentTarget.contains(box)) label(e.currentTarget, box, e.nativeEvent);
  };
  return {
    onFocus(e: FocusEvent<HTMLElement>) {
      if (phoneKeyboard()) label(e.currentTarget, e.target, e.nativeEvent);
    },
    // An answer changed (a day picked, a name typed): the key's word follows what Enter would now do.
    onInput: relabel,
    onChange: relabel,
    onKeyDown(e: KeyboardEvent<HTMLElement>) {
      if (!phoneKeyboard()) return;
      const box = e.target;
      // Not while composing a word (Safari sends Enter with keyCode 229 as it finishes one, E4).
      if (e.key !== "Enter" || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || e.nativeEvent.isComposing || e.keyCode === 229) return;
      if (!(box instanceof HTMLInputElement) || !typedBox(box) || handled.has(e.nativeEvent)) return;
      // A time or date box takes its time on Enter (and says "Enter a time like…" if it can't), then moves on.
      const picker = box.hasAttribute("data-picker-box");
      if (e.defaultPrevented && !picker) return;
      handled.add(e.nativeEvent);
      e.preventDefault();
      const container = e.currentTarget;
      const go = () => {
        if (picker && box.getAttribute("aria-invalid") === "true") return;
        const { boxes, index, first, move } = where(container, box, options);
        if (move === "next") boxes[index + 1]?.focus();
        else if (move === "missing") boxes[first]?.focus();
        else if (move === "action") action?.(container);
        else box.blur();
      };
      // After the box has read what was typed (React has rendered the time it took).
      if (picker) setTimeout(go, 0);
      else go();
    },
  };
}

/** The sign-up page's main button: "Review and confirm", or the step's own way on, marked `data-enter-main`. */
const mainButton = (container: HTMLElement) => {
  const form = container instanceof HTMLFormElement ? container : container.closest("form");
  return form?.querySelector<HTMLButtonElement>("button[type=submit][data-enter-main]:not(:disabled)") ?? null;
};

/**
 * A form's main action: presses its marked main button, as the browser's own Enter would, with the browser's checks.
 * Only the marked one (E6): never "Save and add another person", never whichever Submit comes first.
 */
export const pressMain: EnterOptions = {
  action(container) {
    const main = mainButton(container);
    if (main) main.form?.requestSubmit(main);
  },
  can: (container) => Boolean(mainButton(container)),
  hint: "go",
};
