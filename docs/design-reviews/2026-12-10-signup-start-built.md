# Design review: sign-up start, built check

| | |
|---|---|
| **What was reviewed** | The built pages (15 screenshots of the real app) against the approved round 5 mock-ups (SS10), and the code change |
| **Stage** | Screenshots before the PR |
| **Size** | Engineer and consultant |
| **Date** | 2026-12-10 |

## Findings and what was done

- **Severity 3 (Engineer):** Undo after "No, for my child" or "I'm Sam's parent" didn't restore the typed details or the
  under-18 answer, so a teen could be saved as an adult. **Fixed:** Undo restores name, email, phone, age, and the
  under-18 answer; checked in the real app for both paths.
- **Severity 2, fixed:** the waiting main button now has the approved outlined look (consultant); shift times stay on one
  line (consultant); the under-13 link carries every picked shift, up to 10 (Engineer); Undo from the child link starts
  where the event does; the ⓘ sits outside the field's label; "Remove your shifts" keeps items to bring; "Save and add
  another child" stops for a shift that needs a choice.
- **Severity 1, fixed:** age rules on submit as well as on leaving the box; the question error is announced; arrow keys
  in the who choices move without choosing; small code clean-ups.
- **Not changed:** the site-wide tagline footer and shift names that repeat the job name (both today's behavior).
- **For the owner to test on a real phone (Engineer 7):** Back from the first screen with a pick should stay on the page
  once before leaving (spec 2.10). Phone browsers can skip history entries made by a page, which can't be checked here.

## Differences from the approved mock-ups

Sample times differ (the stand-in server's data). "Text this to a parent" shows only where the phone can share; laptops
show "Copy link". Arrowing onto "No, for my child" moves the shift at once, with Undo (the child is created only on
"Next: your child").
