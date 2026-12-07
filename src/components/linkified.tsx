import { LINK_REL, linkParts } from "@/lib/linkify";

/**
 * Organizers' text with its https:// addresses as links (B14): "allrecipes.com/recipe/…" then the site in brackets.
 * Inline, with padding above and below for a 45 px tap target. Never renders HTML from the text.
 */
export function Linkified({ text }: { text: string }) {
  return (
    <>
      {linkParts(text).map((p, i) =>
        "href" in p ? (
          <span key={i}>
            <a href={p.href} target="_blank" rel={LINK_REL} className="py-3.5 font-semibold text-brand underline underline-offset-4 [overflow-wrap:anywhere] dark:text-foreground">
              {p.label}
            </a>{" "}
            ({p.site})
          </span>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}
