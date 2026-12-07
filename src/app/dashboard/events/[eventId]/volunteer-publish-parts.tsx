"use client";

import { LineIcon } from "@/components/line-icon";
import Link from "next/link";
import { useEffect, useId, useState, type ReactNode } from "react";
import { Badge } from "@/components/ui";

const FILLED = "inline-flex min-h-11 items-center justify-center rounded-md bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand-hover";
const OUTLINE = "inline-flex min-h-11 items-center justify-center rounded-md border-[1.5px] border-field-border bg-surface px-4 text-sm font-semibold hover:border-brand";

/** One line, with the rest behind an ⓘ that opens in place (aria-expanded). */
export function Info({ name, line, children, className = "" }: { name: string; line: ReactNode; children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className={className}>
      {/* The ⓘ sits at the end of its sentence, on the same line (built check), never alone at the edge. */}
      <p className="text-sm">
        {line}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          aria-label={name}
          onClick={() => setOpen(!open)}
          className="-my-3 ml-0.5 inline-flex size-11 items-center justify-center rounded-full align-middle text-base text-brand dark:text-foreground"
        >
          <LineIcon name="info" className="size-6" />
        </button>
      </p>
      {open && (
        <div id={id} className="mt-1 space-y-1 rounded-md border border-border bg-background p-3 text-sm">
          {children}
        </div>
      )}
    </div>
  );
}

/** Right after publishing: the sign-up page with Copy sign-up link as the one filled button (spec screen 25). */
export function PublishedCard({ path, open, shareHref }: { path: string; open: boolean; shareHref: string }) {
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState("");
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setOrigin(window.location.origin), []);
  const url = `${origin}${path}`;
  const shown = url.replace(/^https?:\/\//, "");
  return (
    <div className="mt-4 rounded-lg border border-border bg-surface px-4 py-3 shadow-card">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <Badge tone={open ? "live" : "neutral"}>{open ? "Sign-up open" : "Sign-up opens later"}</Badge>
          <span className="font-semibold">Your sign-up page</span>
        </p>
        <div className="flex gap-2 max-sm:w-full max-sm:[&>*]:flex-1">
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                setCopied(true);
              } catch {
                setCopied(false);
              }
            }}
            className={FILLED}
          >
            {copied ? "✓ Copied" : "Copy sign-up link"}
          </button>
          <Link href={shareHref} className={OUTLINE}>
            Share options
          </Link>
        </div>
      </div>
      <p className="mt-2 text-sm break-words text-muted">
        {shown.split("/").map((part, i) => (
          <span key={i}>
            {i > 0 && "/"}
            <wbr />
            {part}
          </span>
        ))}
      </p>
      <p role="status" className="sr-only">
        {copied ? "Sign-up link copied" : ""}
      </p>
    </div>
  );
}
