# Design review: Event day with no signal (issue 475)

| | |
|---|---|
| **What was reviewed** | Mock-ups, phone 390 light: offline, held taps with Undo, held taps in Here, back online and sending, all sent, weak signal (saving, held), a held tap refused because someone else changed it, a held tap refused after event day ended (screens 00–08) |
| **Stage** | Mock-ups before building |
| **Size** | Mock-up panel (UX, UI, Content, Engineer, and the consultant) |
| **Date** | 2026-12-12 |
| **Not reviewed** | The rest of the event-day page, dark mode, tablet and computer, other kinds of events |

## The consultant's verdict

The offline core works: taps are saved on the phone, Undo is offered, held taps are labeled on their rows, and the
refusals are designed rather than left blank. But the weak-signal state shows a status that isn't true, and the page
never says at the top what is waiting, sent, or not sent. Build after fixes.

## Blocks people (severity 3–4)

### 1. Weak signal: every button fades and the header says all is well · severity 3 · found by 5 of 5
- **Where:** 06a and 06b, every row and the header
- **What happens:** For up to 8 seconds every Mark as here and No-show fades and the tapped row vanishes; once the tap
  is held the header still says "Each tap saves right away · Updated just now", with no line at the top.
- **Who it hurts:** The volunteer parent outdoors, with people walking up
- **Standard:** H1, principles 4 and 8, WCAG 1.4.3 (faded text)
- **Suggested fix:** Never fade other rows; only the tapped row says "Saving…"; show the top line whenever a tap waits.
- **Decision:** Take the advice (owner, 2026-12-13: "Smaller version")

### 2. The row line is long, repeats the top line, and goes untrue online · severity 3 · found by 5 of 5
- **Where:** 02, 03, 04, 06b, each held row
- **What happens:** "Saved on this phone · sends when you're back online" wraps to two lines on every row and still
  says it while the phone is back online.
- **Standard:** Principles 2 and 4, the phone text budget
- **Suggested fix:** "Waiting to send"
- **Decision:** Take the advice (owner, 2026-12-13)

### 3. A refused held tap doesn't say what changed · severity 3 · found by 5 of 5
- **Where:** 07, Dana Whitfield's row
- **What happens:** "Angela Brooks changed it a moment ago" doesn't say what she changed it to, and "a moment ago" may
  be 40 minutes.
- **Standard:** H9, principle 4
- **Suggested fix:** Name the change, and say it happened while this phone was offline.
- **Decision:** Take the advice (owner, 2026-12-13)

### 4. Engineer: ways a tap could be lost, reversed, or sent as someone else · severity 3 · found by 1 of 5
- **Where:** src/lib/held-taps.ts, volunteer-day.tsx, held-taps-store.ts, the sign-out dialog
- **What happens:** Two open tabs could send a tap back; an Undo after a lost answer could leave the database marked;
  a passing server error dropped a tap; taps weren't tied to the person who made them; sign-out deleted waiting taps
  without a word.
- **Suggested fix:** One tab sends at a time; a sent tap is never dropped, a later tap waits for its answer; passing
  errors are tried again; each tap carries who made it and the server checks it; the sign-out dialog warns.
- **Decision:** Build fixes, no design change (fixed in the build)

### 5. Engineer: the page copy outlives the phone-number rule · severity 3 · found by 1 of 5
- **Where:** public/event-day-sw.js
- **What happens:** Any later visit created a copy, and out-of-date copies stayed until opened again.
- **Suggested fix:** Only the page asks for a copy; out-of-date copies are deleted when the worker starts and on each
  keep; the copy is refreshed every 5 minutes.
- **Decision:** Build fix (fixed in the build). The copy is kept until event day's phone numbers close (owner,
  2026-12-12), so an ended shift's numbers stay in the saved page until then; see the PR.

## Should fix (severity 2)

- A page-level status when back online ("Sending 2 taps…", "All taps sent") and a count of waiting taps (5 of 5): issue (Later)
- After event day, the "Not sent" line names no next step and goes on reload (5 of 5): issue (Later)
- Held rows keep the green ✓, and counts include unsent taps with no mark (UI): issue (Later)
- A reload with no signal doesn't say how old the list is (Engineer): issue (Later)
- A deploy during event day can stop held taps from sending until reload (Engineer): issue (Later)

## Polish (severity 1)

- Times are recorded when sent, not when tapped (Engineer): issue (Later)

## What's working well

- Taps work with no signal at all; Undo stays where the finger is; counts move at the tap everywhere.
- Someone else's change is refused, never overwritten.
- Statuses use words and a ✓, not color alone; targets are 44 px or larger.

## By role

- **UX Designer:** led on page-level status and the dead end after event day.
- **UI Designer:** only they raised held rows looking the same as sent ones.
- **Content Manager:** the row line contradicting the header; exact words for the refusal.
- **Software Engineer:** only they raised two tabs, lost answers, sign-out, passing errors, the page copy's lifetime,
  deploys, and times recorded at send.
- **Consultant:** a single status line covering every state.

Dropped as already decided: an Undo countdown (EV35); "No signal" instead of "Offline" (decided: "Offline" everywhere);
a calm color for the offline line (drawn red in the approved event-day mock-ups, EV27).

## Limits

This is an AI review, not testing with real people. Try the weak-signal and no-signal cases on a real phone outdoors
before relying on them.
