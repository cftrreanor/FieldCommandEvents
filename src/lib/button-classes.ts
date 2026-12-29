// The setup screens' button and link looks. Here, not in setup-parts.tsx, so pages built on the server can use them too:
// a plain value exported from a "use client" file isn't a string there.
export const FILLED = "inline-flex min-h-11 items-center justify-center rounded-md bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand-hover";
/** A page's one main action as a link: full width, like a full-width Button. */
export const FILLED_WIDE = "flex min-h-11 w-full items-center justify-center rounded-md bg-brand px-4 text-sm font-semibold text-brand-foreground hover:bg-brand-hover";
export const OUTLINE =
  "inline-flex min-h-11 items-center justify-center rounded-md border-[1.5px] border-field-border bg-surface px-4 text-sm font-semibold hover:border-brand";
export const DANGER_OUTLINE =
  "inline-flex min-h-11 items-center justify-center rounded-md border-[1.5px] border-danger bg-surface px-4 text-sm font-semibold text-danger";
export const DANGER_FILLED = "inline-flex min-h-11 items-center justify-center rounded-md bg-danger px-4 text-sm font-semibold text-danger-foreground";
/** Can't be used yet: solid and muted, still focusable, with the reason beside it (L33). */
export const OFF = "inline-flex min-h-11 cursor-not-allowed items-center justify-center rounded-md border-[1.5px] border-field-border bg-background px-4 text-sm font-semibold text-disabled";
export const LINK = "font-medium text-brand underline underline-offset-4 dark:text-foreground";
