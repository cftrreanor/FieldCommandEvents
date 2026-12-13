"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { enterMoves } from "@/components/enter-moves";
import { lockPageScroll } from "@/lib/page-scroll-lock";

/**
 * The setup drawer (volunteer setup, R2: shared by every kind of event set up in steps). From the bottom of the
 * screen under 820 px, from the side over the page from 820 px. A confirm lives in its own foot (`asking`), never
 * as a window on top of it. Escape, the phone's Back, a tap outside, and Close all ask the page to close it
 * (`onClose`), which decides whether to close or to ask first. Focus stays inside while it's open (B11) and goes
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
  useEffect(() => {
    onCloseRef.current = onClose;
    openRef.current = open;
    onEnterRef.current = onEnter;
  });

  // Open and close the dialog with `open`; focus the title first, and give focus back afterwards.
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      d.showModal();
      heading.current?.focus();
    }
    if (!open && d.open) {
      d.close();
      const back = opener.current;
      opener.current = null;
      if (back?.isConnected) back.focus();
    }
  }, [open]);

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
      onCloseRef.current();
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
        onClose();
      }}
      onKeyDown={trap}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="setup-drawer team-window mx-0 mt-auto mb-[var(--kb,0px)] max-h-[calc(var(--vvh,100dvh)-0.75rem)] w-full max-w-none flex-col rounded-t-[24px] border border-field-border p-0 text-left text-foreground shadow-elevated open:flex min-[820px]:mt-[var(--vvtop,0px)] min-[820px]:mb-0 min-[820px]:mr-0 min-[820px]:ml-auto min-[820px]:h-[var(--vvh,100dvh)] min-[820px]:max-h-none min-[820px]:w-[28rem] min-[820px]:rounded-none min-[820px]:rounded-l-[24px]"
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
          <button
            type="button"
            onClick={onClose}
            className="-mr-2 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md px-3 text-sm font-semibold text-brand hover:bg-brand-soft dark:text-foreground"
          >
            {closeLabel}
          </button>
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
      {(foot || asking) && <div data-drawer-foot className="border-t border-border px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{asking ?? foot}</div>}
    </dialog>
  );
}

/** The drawer's usual foot: an outline way out and the one filled action; half the width each on phones. */
export function DrawerFoot({ children, note, after }: { children: ReactNode; note?: ReactNode; after?: ReactNode }) {
  return (
    <div className="space-y-3">
      {note}
      <div className="flex gap-3 [&>*]:flex-1 min-[820px]:justify-end min-[820px]:[&>*]:flex-none">{children}</div>
      {after}
    </div>
  );
}
