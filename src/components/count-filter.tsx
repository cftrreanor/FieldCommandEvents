"use client";

/** Buttons that are both the count and the filter ("63 Not here yet"), in one row that fits a phone. */
export function CountFilter<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  /** What the group does, for screen readers ("Show"). */
  label: string;
  options: { value: T; label: string; count: number }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`flex min-h-12 flex-col items-center justify-center rounded-md border text-sm leading-tight ${
            value === o.value ? "border-2 border-brand bg-brand-soft font-semibold dark:border-foreground" : "border-field-border bg-surface hover:border-brand"
          }`}
        >
          <span className="font-semibold tabular-nums">{o.count}</span>
          <span>{o.label}</span>
        </button>
      ))}
    </div>
  );
}
