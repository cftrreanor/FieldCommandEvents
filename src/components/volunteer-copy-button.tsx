"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { COPIED_MS, COPIED_WORDS, COPY_SIGNUP_LABEL } from "@/lib/volunteer-copy";

// Copy that says it copied, for volunteer events only (spec docs/design-specs/2026-12-08-volunteer-fixes.md, B5; owner
// VF4; light check C4, C5). Other kinds keep CopyLink, CopyLinkButton, CopyInviteLink, copyDialog, and the toaster.
//
// - Copied: the button's words become "✓ Copied" for 4 seconds (a second tap copies again and starts over), at the width
//   of its longer words, so nothing moves. Its spoken name stays the same; a polite live line says "Sign-up link
//   copied" without moving focus. No toast.
// - Blocked (no clipboard here, or the browser said no): a box opens right under the button with the whole link,
//   wrapped, in a read-only box that takes focus with the link selected; how to copy it, for a phone or a computer; and
//   Hide (44 × 44), which closes it and puts focus back on the button.

const LINK = "inline-flex min-h-11 min-w-11 items-center justify-center px-1 text-sm font-semibold text-brand underline underline-offset-4 dark:text-foreground";

export function VolunteerCopyButton({
  url,
  label = COPY_SIGNUP_LABEL,
  spoken,
  copiedWords = "Sign-up link copied",
  className,
  boxSlot,
  boxLabel = "Sign-up link",
  onCopied,
}: {
  url: string;
  label?: string;
  /** The button's spoken name when its words are shorter than what it copies ("Copy link" read as "Copy sign-up link"). */
  spoken?: string;
  /** What the live line says once it's copied. */
  copiedWords?: string;
  className?: string;
  /** The id of an element to open the blocked box in (a row's own slot), when the button sits in a tight row. */
  boxSlot?: string;
  /** The blocked box's spoken name ("Sign-up link", "Event page link"). */
  boxLabel?: string;
  /** After a copy that worked (a page's own follow-up line). */
  onCopied?: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [said, setSaid] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [phone, setPhone] = useState(false);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const uid = useId();
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const copy = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("no clipboard");
      await navigator.clipboard.writeText(url);
    } catch {
      setPhone(window.matchMedia("(pointer: coarse)").matches);
      setSlot(boxSlot ? document.getElementById(boxSlot) : null);
      setCopied(false);
      setBlocked(true);
      return;
    }
    setBlocked(false);
    setCopied(true);
    onCopied?.();
    // Said again on every tap: cleared, then set on the next frame.
    setSaid("");
    requestAnimationFrame(() => setSaid(copiedWords));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setCopied(false);
      setSaid("");
    }, COPIED_MS);
  };

  // The box takes focus with the whole link selected, sized to show all of it.
  useEffect(() => {
    if (!blocked) return;
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
    el.focus({ preventScroll: true });
    el.select();
    // iPhones often ignore select() on a read-only box; a range selects it there (built check B13).
    el.setSelectionRange(0, el.value.length);
    el.scrollIntoView({ block: "nearest" });
  }, [blocked, slot]);

  const hide = () => {
    setBlocked(false);
    button.current?.focus();
  };

  const blockedBox = blocked && (
    <div role="group" aria-labelledby={`${uid}-head`} className="mt-2 w-full basis-full rounded-lg border-[1.5px] border-field-border bg-surface p-3 text-sm whitespace-normal">
      <p id={`${uid}-head`} className="font-semibold">
        Couldn&apos;t copy the link
      </p>
      <p id={`${uid}-how`}>{phone ? "Press and hold the link, then choose Copy" : "Press Ctrl+C, or Command+C on a Mac"}</p>
      <textarea
        ref={box}
        readOnly
        rows={1}
        value={url}
        aria-label={boxLabel}
        aria-describedby={`${uid}-head ${uid}-how`}
        onFocus={(e) => e.currentTarget.setSelectionRange(0, e.currentTarget.value.length)}
        className="mt-2 block w-full resize-none overflow-hidden rounded-md border-[1.5px] border-field-border bg-background px-3 py-2 font-mono text-[13px] leading-5 break-all"
      />
      <button type="button" onClick={hide} className={`${LINK} mt-1`}>
        Hide
      </button>
    </div>
  );

  return (
    <>
      <button ref={button} type="button" onClick={() => void copy()} aria-label={spoken ?? label} className={className}>
        {/* Both words in one cell: the button keeps the width of the longer, so the row never shifts (C4). */}
        <span className="inline-grid justify-items-center">
          <span className={`[grid-area:1/1] ${copied ? "invisible" : ""}`}>{label}</span>
          <span aria-hidden className={`[grid-area:1/1] ${copied ? "" : "invisible"}`}>
            {COPIED_WORDS}
          </span>
        </span>
      </button>
      <span role="status" className="sr-only">
        {said}
      </span>
      {blocked && (slot ? createPortal(blockedBox, slot) : blockedBox)}
      {/* The blocked line, said once as the box opens. */}
      <span aria-live="polite" className="sr-only">
        {blocked ? "Couldn't copy the link. It's selected" : ""}
      </span>
    </>
  );
}
