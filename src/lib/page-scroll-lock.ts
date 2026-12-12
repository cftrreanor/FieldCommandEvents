/**
 * Holds the page still behind an open drawer (issue 483). iOS Safari scrolls the page under a `<dialog>` even with
 * `overflow: hidden` on <body>, so the body is pinned in place (`position: fixed`, moved up by how far the page was
 * scrolled) and put back, at the same place, when the last drawer closes. Drawers open at the same time, or one right
 * after another, share one lock: each call adds one, and the function it returns takes that one off (once).
 */
let held = 0;
let saved: { y: number; style: string } | null = null;

export function lockPageScroll(): () => void {
  if (typeof document === "undefined") return () => {};
  held += 1;
  if (held === 1) {
    const body = document.body;
    const y = window.scrollY;
    // The scrollbar's width on a computer, so the page doesn't shift sideways when it goes.
    const bar = window.innerWidth - document.documentElement.clientWidth;
    saved = { y, style: body.getAttribute("style") ?? "" };
    body.style.position = "fixed";
    body.style.top = `-${y}px`;
    body.style.left = "0";
    body.style.right = "0";
    body.style.width = "100%";
    body.style.overflow = "hidden";
    if (bar > 0) body.style.paddingRight = `${(parseFloat(getComputedStyle(body).paddingRight) || 0) + bar}px`;
  }
  let done = false;
  return () => {
    if (done) return;
    done = true;
    held -= 1;
    if (held > 0 || !saved) return;
    const { y, style } = saved;
    saved = null;
    if (style) document.body.setAttribute("style", style);
    else document.body.removeAttribute("style");
    window.scrollTo({ top: y, left: 0, behavior: "instant" });
  };
}
