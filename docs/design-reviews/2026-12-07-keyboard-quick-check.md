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
