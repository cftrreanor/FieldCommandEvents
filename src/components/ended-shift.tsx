// An ended shift folded to one line on the check-in desk and Who's signed up (owner BC7): tap to show its people.
/** An ended shift, folded: "9:00 – 10:00 AM · Ended · 4 of 4 checked in" with a chevron; a 44 px button. */
export function EndedLine({ time, checkedIn, total, label, onOpen }: { time: string; checkedIn: number; total: number; label: string; onOpen: () => void }) {
  return (
    <button
      type="button"
      aria-expanded={false}
      aria-label={`${label}, ended, ${checkedIn} of ${total} checked in. Show everyone`}
      onClick={onOpen}
      className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border border-border bg-surface px-3 py-2 text-left text-sm hover:bg-background"
    >
      <span>
        <span className="font-semibold">{time}</span>
        <span className="text-muted">
          {" "}
          · Ended · {checkedIn} of {total} checked in
        </span>
      </span>
      <svg aria-hidden viewBox="0 0 20 20" className="size-5 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M5 8l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
