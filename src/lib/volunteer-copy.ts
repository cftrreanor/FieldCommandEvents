// Which copy button a link gets (spec docs/design-specs/2026-12-08-volunteer-fixes.md, B5; owner VF4): a volunteer
// event's copy says "✓ Copied" on the button itself (src/components/volunteer-copy-button.tsx); every other kind keeps
// CopyLink and its toast until its own turn.

/** The button's words, and how long "✓ Copied" shows (at least 3 seconds, light check C4). */
export const COPY_SIGNUP_LABEL = "Copy sign-up link";
export const COPIED_WORDS = "✓ Copied";
export const COPIED_MS = 4000;

/** "button": "✓ Copied" on the button (a volunteer event); "toast": CopyLink's toast (every other kind). */
export function copyStyle(eventType: string | null | undefined): "button" | "toast" {
  return eventType === "volunteer" ? "button" : "toast";
}
