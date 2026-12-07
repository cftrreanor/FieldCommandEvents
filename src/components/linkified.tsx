import { LINK_REL, linkParts } from "@/lib/linkify";

/**
 * Organizers' text with its https:// addresses as links (B14): "allrecipes.com/recipe/…" then the site in brackets.
 * Inline, with padding above and below for a 45 px tap target. Never renders HTML from the text. Screen readers hear
 * the site once and that it opens in a new tab; a long label breaks only after a "/" or ".", never mid-word.
 */
export function Linkified({ text }: { text: string }) {
  return (
    <>
      {linkParts(text).map((p, i) =>
        "href" in p ? (
          <span key={i}>
            <a href={p.href} target="_blank" rel={LINK_REL} className="py-3.5 font-semibold text-brand underline underline-offset-4 dark:text-foreground">
              {p.label.split(/(?<=[/.])/).map((bit, j) => (
                <span key={j}>
                  {j > 0 && <wbr />}
                  {bit}
                </span>
              ))}
              <span className="sr-only">, opens in a new tab</span>
            </a>
            {/* The site once: left off when the link's words already are the site (L39). */}
            {p.label !== p.site && <span aria-hidden> ({p.site})</span>}
          </span>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}
