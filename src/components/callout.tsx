import type { ReactNode } from "react";

const TONES = {
  success: "flex items-start gap-2 rounded-lg bg-success-soft px-4 py-3 text-sm",
  info: "rounded-lg bg-brand-soft px-4 py-3 text-sm",
  warning: "rounded-lg bg-warning-soft px-4 py-3 text-sm ring-1 ring-warning/30",
  danger: "rounded-md border border-danger/40 bg-danger/5 px-3 py-2 text-sm font-semibold text-danger",
} as const;

/** A message box on the page: good news with a ✓, a plain blue note (after canceling or a refund, never green), something to know first, or what to fix. `alert`: read out as it appears. */
export function Callout({ tone, alert = false, className = "", children }: { tone: keyof typeof TONES; alert?: boolean; className?: string; children: ReactNode }) {
  return (
    <div role={alert ? "alert" : undefined} className={`${TONES[tone]} ${className}`}>
      {tone === "success" ? (
        <>
          <span aria-hidden className="font-semibold text-success">
            ✓
          </span>
          <div className="min-w-0 flex-1">{children}</div>
        </>
      ) : (
        children
      )}
    </div>
  );
}
