# Quick check: phone keyboard fix, built (2026-12-07)

Engineer and independent consultant, cold, on commit ad980015 (screens in `2026-12-07-keyboard-built/`, simulated
keyboard). Verdict: the live problem is fixed on every screen; fix the findings, then confirm on real phones.

| # | Finding | Who | Sev |
|---|---------|-----|-----|
| C1 | Enter handling also applies on laptops: Enter no longer saves on Event settings at a desktop. Owner: phones only | Consultant | 2 |
| C2 | Go in Copy event does nothing while the first day is missing; move to the missing box. Confirm the key word | Consultant | 2 |
| C3 | "Add 2 jobs" half under the pinned bar while pasting job names | Consultant | 2 |
| C4 | Sign-up: Full name and Email both show the strong ring, so focus is unclear (WCAG 2.4.7) | Consultant | 2 |
| C5 | Event settings live: "Save changes" looks disabled next to "Unsaved changes" | Consultant | 2 |
| C6 | Draft Event settings one-line bar: "Not saved yet" loses its reason | Consultant | 1 |
| C7 | Half-cut lines at the edges of scrolling drawers and pages | Consultant | 1 |
| C8 | Key words: number box shows Done; Items hint says "Next"; band bar wraps "Next up:"; Coordinator Send risk; Publish "Ready" with Day empty; 4 of 4 says "Next" | Consultant | 1 |
| E1 | Android "keyboard up" uses an all-time tallest height; wrong after rotating or loading with the keyboard open, or in split screen | Engineer | 2 |
| E2 | Landscape: header and button bar can exceed the space left | Engineer | 2 |
| E3 | Pinch-zoom shrinks `--vvh` and the drawers | Engineer | 1 |
| E4 | Composition Enter on Safari (`keyCode 229`) | Engineer | 1 |
| E5 | Change job drawer: no double-save guard | Engineer | 1 |
| E6 | Sign-up Go can press "Add a person"; no arbitrary submit fallback | Engineer | 1 |
| E7 | Key label set once on focus can go stale | Engineer | 0–1 |
| E8 | Tab bar flashes while the keyboard closes on Android | Engineer | 0–1 |

Owner decisions: rows 5 and 6 in `docs/design-decisions/2026-12-07-keyboard.md`.

## Fixes (2026-12-07)

Built and checked with a simulated 300 px keyboard at 390 × 844 (iPhone), a shrunk window (Android), and 844 × 390 on
its side; at 1024 px a laptop's Enter matches main. Before/after pairs: `2026-12-07-keyboard-built/fix-*.png` (before
is ad980015).

| # | Fix |
|---|-----|
| C1 | The new Enter runs only on touch screens (`pointer: coarse`). Laptops keep Enter as on main: it saves Event settings and the guided new-event form, and copies in Copy one of your events |
| C2 | When the main action isn't ready, the last box's key says Next and goes to the first empty box that's needed (Copy event: Go → the first day). The key's word follows the answers as they change |
| C3 | The box being typed in, with its own label, help, and button ("Add 2 jobs"), scrolls 24 px clear of the pinned bar or the drawer's foot |
| C4 | Predated ad980015 (the ring faded in over 150 ms). Focus rings now change at once |
| C5 | Predated ad980015. "Save changes" shows only with something to save; the bar keeps its height |
| C6 | A status alone in the bar keeps its reason ("Fill in “Event name”") while typing |
| C7 | Scrolling drawers fade at an edge with more beyond it, and a pinned bar with content under it fades at its top |
| C8 | Number boxes follow the same rule (Next, then the last box's word). Items hint uses the button's words ("Press Add or Next: Publish to keep it"). Band bar: "Next up:" kept, one line while typing. Coordinator Send and 4 of 4 "Next →" as approved and designed. Publish "Ready" with Day empty is not a bug: Publish names the missing day and sends nothing |
| E1 | The page's resting height is the latest with nothing typed, per width (rotation, split screen), with the screen's height before there is one |
| E2 | Under 440 px of room the drawer scrolls as a whole and only its foot stays pinned (the handle hides) |
| E3 | Pinch-zoom no longer shrinks the drawers (`--vvh` reads the page height when zoomed) |
| E4 | Enter while Safari is finishing a word (`keyCode 229`) is ignored |
| E5 | Change job saves once however fast Enter is pressed; Save says "Saving…" |
| E6 | Sign-up Go presses only the button marked as the main one, never "Add a person" or the first Submit |
| E7 | The key's word is set by the innermost container and kept current on every change |
| E8 | "Keyboard up" holds for 800 ms while the keyboard closes, so the day tab bar doesn't flash |
