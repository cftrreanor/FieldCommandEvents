"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui";
import { enterMoves } from "@/components/enter-moves";
import { lockPageScroll } from "@/lib/page-scroll-lock";

/**
 * The app's one window (owner 2026-12-06 mobile standards #2; every pop-up since 2026-12-14). From the bottom of the
 * screen under 820 px. From 820 px a drawer (`shape="side"`, the default: forms and lists someone works in) slides in
 * from the side over the page, and a question (`shape="center"`: yes or no, pick one, a short note) is a small box in
 * the middle (`size` sets its width). A question has no Close in its head: its foot's outlined button is the way out. A confirm lives in its own foot (`asking`), never
 * as a window on top of it. Escape, the phone's Back, a tap outside, and Close all ask the page to close it
 * (`onClose`), which decides whether to close or to ask first. With something typed or chosen, the window asks first
 * itself ("Discard your changes?", `guard`). Focus stays inside while it's open (B11) and goes
 * back to the button that opened it.
 *
 * With the phone keyboard up (spec docs/design-specs/2026-12-07-keyboard.md) it sits right on the keyboard, foot and
 * main button in view, up to the visible height less 12 px (`--kb` and `--vvh`, src/components/keyboard-inset.tsx; on
 * Android the page itself shrinks). A multi-screen drawer's question pins to the top of the scrolling part
 * (`data-question`, globals.css). The keyboard's Enter key moves through the boxes in order and the last does
 * `onEnter`, the drawer's main action (src/components/enter-moves.ts).
 *
 * The page behind holds still while it's open (src/lib/page-scroll-lock.ts), and a drawer with no foot keeps its last
 * buttons clear of the iPhone's home bar (issue 483).
 */
export function SetupDrawer({
  open,
  title,
  sub,
  above,
  onClose,
  children,
  foot,
  asking,
  closeLabel = "Close",
  onEnter,
  enterHint,
  shape = "side",
  size = "md",
  showClose,
  guard = true,
}: {
  open: boolean;
  title: string;
  sub?: ReactNode;
  /** A line above the title, such as a confirm's way back ("← Lena Okafor", My team). Only pages that pass it change. */
  above?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  foot?: ReactNode;
  /** Closing with something not saved: asked in the drawer's own foot, in place of the usual foot. */
  asking?: ReactNode;
  closeLabel?: string;
  /** The main action, done by Enter in the last box (the same check the button does). While a save it starts is still
   * going, Enter doesn't start another (E5). */
  onEnter?: () => void | Promise<unknown>;
  /** The last box's key word: "go" (default) or "send". */
  enterHint?: "go" | "send";
  /** From 820 px: "side" slides in from the right, full height; "center" is a box in the middle. Phones: both from the bottom. */
  shape?: "side" | "center";
  /** A centered box's width from 820 px: md 28rem, lg 36rem, xl 48rem (a preview or a gallery). */
  size?: "md" | "lg" | "xl";
  /** The Close button in the head. Default: on for a drawer, off for a question (its foot has the way out). */
  showClose?: boolean;
  /** Ask before Escape, a tap outside, the phone's Back, or Close throws away something typed or chosen in it (L3).
   * Off for a window that saves as you go, one with nothing to lose, or one whose page asks its own way (`asking`). */
  guard?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const openRef = useRef(open);
  // The latest main action: a time box's Enter does it a moment later, once the time it took is in.
  const onEnterRef = useRef(onEnter);
  const acting = useRef(false);
  const body = useRef<HTMLDivElement>(null);
  const id = useId();
  // Something typed or chosen since it opened, and whether it's asking to discard it.
  const touched = useRef(false);
  const [discarding, setDiscarding] = useState(false);
  const lastBox = useRef<HTMLElement | null>(null);
  const guardRef = useRef(guard);
  const discardingRef = useRef(discarding);
  // Every way out but the page's own buttons: ask first when there's something to lose; asked already, keep editing.
  const requestClose = () => {
    if (discardingRef.current) return setDiscarding(false);
    if (guardRef.current && touched.current) {
      // Keep editing goes back to the box they were in.
      const at = document.activeElement;
      lastBox.current = at instanceof HTMLElement && ref.current?.contains(at) ? at : null;
      return setDiscarding(true);
    }
    onCloseRef.current();
  };
  useEffect(() => {
    onCloseRef.current = onClose;
    guardRef.current = guard;
    discardingRef.current = discarding;
    openRef.current = open;
    onEnterRef.current = onEnter;
  });

  // Open and close the dialog with `open`; focus the title first, and give focus back afterwards.
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      touched.current = false;
      setDiscarding(false);
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      d.showModal();
      // The title first, so screen readers hear the question; or what the window marks to start on (a confirm's way
      // out, so Enter straight after it opens never takes the action; an ask's first box).
      (d.querySelector<HTMLElement>("[data-autofocus]") ?? heading.current)?.focus();
    }
    if (!open && d.open) {
      d.close();
      const back = opener.current;
      opener.current = null;
      if (back?.isConnected) back.focus();
    }
  }, [open]);

  // The same window on to another question (the refund list and "Cancel {event}?"): read from its top, title first, when
  // the button that did it is gone.
  const shown = useRef(title);
  useEffect(() => {
    if (shown.current === title) return;
    shown.current = title;
    const d = ref.current;
    if (!d?.open || (d.contains(document.activeElement) && document.activeElement !== d)) return;
    body.current?.scrollTo({ top: 0 });
    heading.current?.focus();
  }, [title]);

  // Taken off the page while open (a window shown only while mounted): focus still goes back to what opened it.
  useEffect(
    () => () => {
      const back = opener.current;
      if (back?.isConnected) setTimeout(() => back.isConnected && back.focus(), 0);
    },
    [],
  );

  // The scrolling part fades at an edge with more beyond it, instead of cutting a line in half (quick check C7). Not at
  // the top under a pinned question, which has its own edge.
  useEffect(() => {
    const el = body.current;
    if (!open || !el) return;
    const edges = () => {
      const more = el.scrollHeight - el.clientHeight > 1;
      el.toggleAttribute("data-fade-top", more && el.scrollTop > 1 && !el.querySelector("[data-question]"));
      el.toggleAttribute("data-fade-bottom", more && el.scrollTop + el.clientHeight < el.scrollHeight - 1);
    };
    edges();
    el.addEventListener("scroll", edges, { passive: true });
    const sized = new ResizeObserver(edges);
    sized.observe(el);
    for (const c of el.children) sized.observe(c);
    return () => {
      el.removeEventListener("scroll", edges);
      sized.disconnect();
    };
  }, [open, children]);

  // The main action from the keyboard, once at a time (E5).
  const enter = () => {
    if (acting.current) return;
    const done = onEnterRef.current?.();
    if (!(done instanceof Promise)) return;
    acting.current = true;
    void done.finally(() => {
      acting.current = false;
    });
  };

  // The phone's Back closes it: an entry in the history while it's open, taken back off when it closes another way.
  // (Taken off a moment later, and only if it's still shut, so a remount while open keeps its entry.)
  const alive = useRef(true);
  const requestCloseRef = useRef(requestClose);
  useEffect(() => {
    requestCloseRef.current = requestClose;
  });
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (!open) return;
    const key = id;
    let poppedHere = false;
    if (history.state?.setupDrawer !== key) history.pushState({ ...(history.state ?? {}), setupDrawer: key }, "");
    const onPop = () => {
      if (history.state?.setupDrawer === key) return;
      poppedHere = true;
      requestCloseRef.current();
      // The page asked first instead of closing: keep Back working for the next try.
      setTimeout(() => {
        if (openRef.current && alive.current) {
          poppedHere = false;
          history.pushState({ ...(history.state ?? {}), setupDrawer: key }, "");
        }
      }, 0);
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      setTimeout(() => {
        if (!poppedHere && (!openRef.current || !alive.current) && history.state?.setupDrawer === key) history.back();
      }, 0);
    };
  }, [open, id]);

  // The page behind doesn't scroll while it's open, and is back where it was after (iOS Safari, issue 483). After the
  // history entry above, so the browser saves the page's real scroll with it and Back returns there.
  useEffect(() => {
    if (!open) return;
    return lockPageScroll();
  }, [open]);

  // Focus stays inside: Tab from the last control goes to the first, and Shift+Tab the other way.
  // Typed or chosen counts; a search box or a field marked data-no-guard (it saves itself) doesn't.
  const markTouched = (e: React.SyntheticEvent<HTMLDialogElement>) => {
    const el = e.target as HTMLElement;
    if (el instanceof HTMLInputElement && el.type === "search") return;
    if (el.closest("[data-no-guard]")) return;
    // In a question, a choice is part of the answer; only typing (a note) is worth asking about.
    if (shape === "center" && (el instanceof HTMLSelectElement || (el instanceof HTMLInputElement && (el.type === "radio" || el.type === "checkbox")))) return;
    touched.current = true;
  };

  const trap = (e: React.KeyboardEvent<HTMLDialogElement>) => {
    if (e.key !== "Tab") return;
    const all = [...e.currentTarget.querySelectorAll<HTMLElement>("a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex='-1'])")].filter(
      (el) => !el.hasAttribute("disabled") && el.getClientRects().length > 0 && el.getAttribute("type") !== "hidden",
    );
    if (!all.length) return;
    const first = all[0];
    const last = all[all.length - 1];
    const at = document.activeElement;
    if (e.shiftKey && (at === first || at === heading.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && at === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      data-setup-drawer
      onCancel={(e) => {
        e.preventDefault();
        requestClose();
      }}
      onKeyDown={trap}
      onClick={(e) => e.target === e.currentTarget && requestClose()}
      onInput={markTouched}
      onChange={markTouched}
      data-shape={shape}
      className={`setup-drawer team-window mx-0 mt-auto mb-[var(--kb,0px)] max-h-[calc(var(--vvh,100dvh)-0.75rem)] w-full max-w-none flex-col rounded-t-[24px] border border-field-border p-0 text-left text-foreground shadow-elevated open:flex ${
        shape === "side" ? SIDE : `${CENTER} ${WIDTH[size]}`
      }`}
    >
      <div data-drawer-head className="px-5 pt-2 min-[820px]:pt-4">
        <div aria-hidden data-drawer-handle className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-field-border min-[820px]:hidden" />
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 py-2">
            {above && <div className="-mt-2">{above}</div>}
            <h2 id={id} ref={heading} tabIndex={-1} className="text-lg leading-7 font-semibold outline-none [overflow-wrap:anywhere]">
              {title}
            </h2>
            {sub && <p className="text-sm text-muted">{sub}</p>}
          </div>
          {(showClose ?? shape === "side") && (
          <button
            type="button"
            onClick={requestClose}
            className="-mr-2 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md px-3 text-sm font-semibold text-brand hover:bg-brand-soft dark:text-foreground"
          >
            {closeLabel}
          </button>
          )}
        </div>
      </div>
      <div
        // The ref is read only when Enter is pressed (a time box's a moment later), never during render.
        // eslint-disable-next-line react-hooks/refs
        {...enterMoves({ action: onEnter && enter, hint: enterHint })}
        ref={body}
        data-drawer-body
        // With no foot, the body's end clears the iPhone's home bar, except over the keyboard, which hides the home bar.
        className={`min-h-0 flex-1 scroll-pb-8 overflow-y-auto overscroll-contain px-5 pt-1 [&:has([data-question])]:scroll-pt-14 ${
          foot || asking ? "pb-5" : "pb-[max(1.25rem,env(safe-area-inset-bottom))] [:root[data-keyboard=up]_&]:pb-5"
        }`}>
        {children}
      </div>
      {(foot || asking || discarding) && (
        <div data-drawer-foot className="border-t border-border px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {discarding ? <DiscardAsk
              onKeep={() => {
                setDiscarding(false);
                const box = lastBox.current;
                requestAnimationFrame(() => box?.isConnected && box.focus());
              }} onDiscard={() => { setDiscarding(false); onClose(); }} /> : (asking ?? foot)}
        </div>
      )}
    </dialog>
  );
}

const SIDE =
  "min-[820px]:mt-[var(--vvtop,0px)] min-[820px]:mb-0 min-[820px]:mr-0 min-[820px]:ml-auto min-[820px]:h-[var(--vvh,100dvh)] min-[820px]:max-h-none min-[820px]:w-[28rem] min-[820px]:rounded-none min-[820px]:rounded-l-[24px]";
const CENTER =
  "min-[820px]:m-auto min-[820px]:max-h-[calc(var(--vvh,100dvh)-2rem)] min-[820px]:w-[calc(100%-2rem)] min-[820px]:rounded-xl";
const WIDTH = { md: "min-[820px]:max-w-md", lg: "min-[820px]:max-w-xl", xl: "min-[820px]:max-w-3xl" } as const;

/**
 * The drawer's usual foot: an outline way out and the one filled action; half the width each on phones. With `stack`
 * (labels too long to sit side by side), full width on phones, the last button on top, nearest the thumb.
 */
export function DrawerFoot({ children, note, after, stack = false }: { children: ReactNode; note?: ReactNode; after?: ReactNode; stack?: boolean }) {
  return (
    <div className="space-y-3">
      {note}
      <div
        className={`flex gap-3 min-[820px]:flex-row min-[820px]:flex-wrap min-[820px]:justify-end min-[820px]:[&>*]:flex-none ${
          stack ? "flex-col-reverse [&>*]:w-full min-[820px]:[&>*]:w-auto" : "[&>*]:flex-1"
        }`}
      >
        {children}
      </div>
      {after}
    </div>
  );
}

/** Asked in the window's own foot (L3), laid out like any foot: on phones "Keep editing" filled on top, nearest the
 * thumb; from 820 px one row, Discard on the left and Keep editing on the right. Keep editing is focused, so a second
 * stray tap or Enter keeps the work. */
function DiscardAsk({ onKeep, onDiscard }: { onKeep: () => void; onDiscard: () => void }) {
  return (
    <div role="alert">
      <DrawerFoot
        stack
        note={
          <div>
            <p className="text-sm font-semibold">Discard your changes?</p>
            <p className="text-sm text-muted">What you entered here will be lost.</p>
          </div>
        }
      >
        <Button type="button" variant="danger" onClick={onDiscard}>
          Discard changes
        </Button>
        <Button type="button" data-autofocus autoFocus onClick={onKeep}>
          Keep editing
        </Button>
      </DrawerFoot>
    </div>
  );
}
