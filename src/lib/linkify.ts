// One shared rule for tappable links in organizers' text (owner row 12, build note B14): a thing's note, a list's or
// job's instructions, on the sign-up page and in the confirmation email. Only https:// addresses become links;
// http://, www., javascript:, and anything else stay plain text. Nothing here ever builds HTML from the text itself,
// except linkifyHtml, which escapes every character it doesn't write.

export type LinkPart = { text: string } | { href: string; label: string; site: string };

// An https:// address runs to the next space; trailing punctuation and closing brackets aren't part of it.
const ADDRESS = /https:\/\/[^\s<>"']+/gi;
const TRAILING = /[.,;:!?)\]}'"]+$/;

/** The text, split into plain parts and https:// links. */
export function linkParts(text: string): LinkPart[] {
  const parts: LinkPart[] = [];
  let at = 0;
  for (const m of text.matchAll(ADDRESS)) {
    const start = m.index ?? 0;
    let raw = m[0];
    // Trailing punctuation isn't part of the address, but a closing bracket that closes one inside it is
    // (https://en.wikipedia.org/wiki/Fry_(cooking)): only an unmatched one stays text.
    for (;;) {
      const tail = raw.match(TRAILING)?.[0];
      if (!tail) break;
      const last = raw.at(-1)!;
      const open = { ")": "(", "]": "[", "}": "{" }[last];
      if (open && raw.split(open).length - 1 >= raw.split(last).length - 1) break;
      raw = raw.slice(0, -1);
    }
    let url: URL | null = null;
    try {
      url = new URL(raw);
    } catch {
      url = null;
    }
    if (!url || url.protocol !== "https:" || !url.hostname.includes(".")) continue;
    if (start > at) parts.push({ text: text.slice(at, start) });
    const site = url.hostname.replace(/^www\./, "");
    const first = url.pathname.split("/").filter(Boolean)[0];
    const more = url.pathname.split("/").filter(Boolean).length > 1 || url.search || url.hash;
    parts.push({ href: url.href, label: `${site}${first ? `/${first}` : ""}${more ? "/…" : ""}`, site });
    at = start + raw.length;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts.length ? parts : [{ text }];
}

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** The same text for an HTML email: escaped, with each https:// address as a link (the same rel as the page). */
export function linkifyHtml(text: string): string {
  return linkParts(text)
    .map((p) =>
      "href" in p ? `<a href="${escape(p.href)}" target="_blank" rel="noopener noreferrer nofollow ugc">${escape(p.label)}</a>${p.label === p.site ? "" : ` (${escape(p.site)})`}` : escape(p.text),
    )
    .join("");
}

export const LINK_REL = "noopener noreferrer nofollow ugc";
